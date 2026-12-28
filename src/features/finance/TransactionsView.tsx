import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ArrowLeftRight, Download, MoreHorizontal, Paperclip, Pencil, Plus, Repeat, Search, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState, ListSkeleton } from '@/components/LoadingState'
import { Money } from '@/components/Money'
import { Pagination } from '@/components/Pagination'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useLookups } from '@/hooks/useReferenceData'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { transactionsApi, type TransactionFilters } from '@/services/finance'
import { removeFile, signedUrl } from '@/services/storage'
import { FINANCE_KEYS, qk } from '@/lib/queryKeys'
import { errorMessage } from '@/lib/errors'
import { TRANSACTION_TYPE_LABELS } from '@/lib/labels'
import { formatDate, todayISO } from '@/utils/date'
import { downloadText } from '@/utils/csv'
import type { Transaction, TransactionType } from '@/types/database'
import { useQuickAdd } from './quickAddContext'
import { transactionsCsv } from './exportTransactions'

const PAGE_SIZE = 20

export function TransactionsView({ fixedType }: { fixedType?: TransactionType }) {
  const lookups = useLookups()
  const quick = useQuickAdd()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<TransactionFilters>({ type: fixedType })
  const [toDelete, setToDelete] = useState<Transaction | null>(null)
  const [exporting, setExporting] = useState(false)

  const effective: TransactionFilters = { ...filters, type: fixedType ?? filters.type, search }
  const query = useQuery({
    queryKey: [...qk.transactions, 'page', effective, page],
    queryFn: () => transactionsApi.page(effective, page, PAGE_SIZE),
    placeholderData: keepPreviousData,
  })

  const del = useAppMutation(
    async (tx: Transaction) => {
      await transactionsApi.remove(tx.id)
      await removeFile('attachments', tx.attachment_url)
    },
    { invalidate: FINANCE_KEYS, success: 'Гүйлгээ устгагдлаа. Дансны үлдэгдэл шинэчлэгдсэн.', onSuccess: () => setToDelete(null) },
  )

  function update(patch: Partial<TransactionFilters>) {
    setFilters((f) => ({ ...f, ...patch }))
    setPage(1)
  }

  const hasFilters = !!(search || filters.dateFrom || filters.dateTo || filters.categoryId || filters.accountId || (!fixedType && filters.type))

  async function openAttachment(path: string) {
    try {
      const url = await signedUrl('attachments', path, 120)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  async function exportCsv(excel: boolean) {
    setExporting(true)
    try {
      const rows = await transactionsApi.all(effective)
      downloadText(`guilgee-${todayISO()}${excel ? '-excel' : ''}.csv`, transactionsCsv(rows, lookups.accountById, lookups.categoryById, excel))
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setExporting(false)
    }
  }

  const categoryFilterOptions = [
    { value: 'all', label: 'Бүх ангилал' },
    ...(fixedType !== 'expense' ? lookups.categoryOptions('income').map((o) => ({ ...o, group: 'Орлого' })) : []),
    ...(fixedType !== 'income' ? lookups.categoryOptions('expense').map((o) => ({ ...o, group: 'Зарлага' })) : []),
  ]

  const rows = query.data?.rows ?? []

  function describe(t: Transaction) {
    if (t.type === 'transfer') {
      const from = lookups.accountById.get(t.account_id)?.name ?? '—'
      const to = t.destination_account_id ? (lookups.accountById.get(t.destination_account_id)?.name ?? '—') : '—'
      return `${from} → ${to}`
    }
    return t.category_id ? (lookups.categoryById.get(t.category_id)?.name ?? 'Ангилалгүй') : 'Ангилалгүй'
  }

  const rowActions = (t: Transaction) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Үйлдлүүд">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => quick.edit(t)}>
          <Pencil /> Засах
        </DropdownMenuItem>
        {t.attachment_url && (
          <DropdownMenuItem onSelect={() => void openAttachment(t.attachment_url!)}>
            <Paperclip /> Хавсралт харах
          </DropdownMenuItem>
        )}
        <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(t)}>
          <Trash2 /> Устгах
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <Card className="gap-4">
      <CardContent className="space-y-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Тайлбар, тэмдэглэлээр хайх…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(1)
              }}
              aria-label="Хайх"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={exporting} onClick={() => void exportCsv(false)}>
              <Download /> CSV
            </Button>
            <Button variant="outline" size="sm" disabled={exporting} onClick={() => void exportCsv(true)}>
              <Download /> Excel CSV
            </Button>
            <Button size="sm" onClick={() => quick.open(fixedType ?? 'expense')}>
              <Plus /> Нэмэх
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
          {!fixedType && (
            <SimpleSelect
              value={filters.type ?? 'all'}
              onValueChange={(v) => update({ type: v === 'all' ? undefined : (v as TransactionType), categoryId: undefined })}
              options={[{ value: 'all', label: 'Бүх төрөл' }, ...(['income', 'expense', 'transfer'] as const).map((t) => ({ value: t, label: TRANSACTION_TYPE_LABELS[t] }))]}
            />
          )}
          <SimpleSelect
            value={filters.categoryId ?? 'all'}
            onValueChange={(v) => update({ categoryId: v === 'all' ? undefined : v })}
            options={categoryFilterOptions}
          />
          <SimpleSelect
            value={filters.accountId ?? 'all'}
            onValueChange={(v) => update({ accountId: v === 'all' ? undefined : v })}
            options={[{ value: 'all', label: 'Бүх данс' }, ...lookups.accounts.map((a) => ({ value: a.id, label: a.name }))]}
          />
          <Input type="date" aria-label="Эхлэх огноо" value={filters.dateFrom ?? ''} onChange={(e) => update({ dateFrom: e.target.value || undefined })} />
          <Input type="date" aria-label="Дуусах огноо" value={filters.dateTo ?? ''} onChange={(e) => update({ dateTo: e.target.value || undefined })} />
        </div>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch('')
              setFilters({ type: fixedType })
              setPage(1)
            }}
          >
            <X /> Шүүлтүүр арилгах
          </Button>
        )}
      </CardContent>

      <CardContent>
        {query.isLoading || lookups.loading ? (
          <ListSkeleton rows={6} />
        ) : query.error ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={ArrowLeftRight}
            title={hasFilters ? 'Шүүлтүүрт тохирох гүйлгээ алга' : 'Гүйлгээ бүртгэгдээгүй байна'}
            description={hasFilters ? 'Шүүлтүүрээ өөрчилж үзнэ үү.' : 'Анхны гүйлгээгээ нэмж эхлээрэй.'}
            action={!hasFilters && <Button onClick={() => quick.open(fixedType ?? 'expense')}><Plus /> Гүйлгээ нэмэх</Button>}
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Огноо</TableHead>
                    <TableHead>Ангилал / Чиглэл</TableHead>
                    <TableHead>Тайлбар</TableHead>
                    <TableHead>Данс</TableHead>
                    <TableHead className="text-right">Дүн</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((t) => {
                    const acc = lookups.accountById.get(t.account_id)
                    const cat = t.category_id ? lookups.categoryById.get(t.category_id) : undefined
                    return (
                      <TableRow key={t.id}>
                        <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">{formatDate(t.transaction_date)}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: t.type === 'transfer' ? '#64748b' : (cat?.color ?? '#94a3b8') }} />
                            <span className="truncate">{describe(t)}</span>
                            {t.type === 'transfer' && <Badge variant="secondary">Шилжүүлэг</Badge>}
                          </div>
                        </TableCell>
                        <TableCell className="max-w-64">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate">{t.description || <span className="text-muted-foreground">—</span>}</span>
                            {t.recurring_id && <Repeat className="size-3.5 shrink-0 text-muted-foreground" aria-label="Давтагдах" />}
                            {t.attachment_url && <Paperclip className="size-3.5 shrink-0 text-muted-foreground" aria-label="Хавсралттай" />}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{acc?.name ?? '—'}</TableCell>
                        <TableCell className="text-right font-medium whitespace-nowrap">
                          <Money value={t.amount} type={t.type} signed currency={acc?.currency} />
                        </TableCell>
                        <TableCell>
                          {rowActions(t)}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
            {/* Mobile list */}
            <ul className="divide-y md:hidden">
              {rows.map((t) => {
                const acc = lookups.accountById.get(t.account_id)
                return (
                  <li key={t.id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 truncate text-sm font-medium">
                        {describe(t)}
                        {t.recurring_id && <Repeat className="size-3.5 text-muted-foreground" />}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {formatDate(t.transaction_date)} · {acc?.name}
                        {t.description ? ` · ${t.description}` : ''}
                      </div>
                    </div>
                    <Money value={t.amount} type={t.type} signed currency={acc?.currency} className="text-sm font-medium whitespace-nowrap" />
                    {rowActions(t)}
                  </li>
                )
              })}
            </ul>
            <Pagination page={page} pageSize={PAGE_SIZE} total={query.data?.total ?? 0} onPageChange={setPage} />
          </>
        )}
      </CardContent>

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Гүйлгээ устгах уу?"
        description="Устгасны дараа холбогдох дансны үлдэгдэл автоматаар засагдана. Энэ үйлдлийг буцаах боломжгүй."
        pending={del.isPending}
        onConfirm={() => toDelete && del.mutate(toDelete)}
      />
    </Card>
  )
}
