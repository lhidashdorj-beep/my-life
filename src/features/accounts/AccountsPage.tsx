import { useState } from 'react'
import { Archive, ArchiveRestore, Banknote, Landmark, MoreHorizontal, Pencil, PiggyBank, Plus, Scale, Trash2, Wallet, CreditCard, Gem } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { PageHeader } from '@/components/PageHeader'
import { StatCard } from '@/components/StatCard'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState, ListSkeleton } from '@/components/LoadingState'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useAccounts } from '@/hooks/useReferenceData'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { accountsApi } from '@/services/finance'
import { FINANCE_KEYS } from '@/lib/queryKeys'
import { ACCOUNT_TYPE_LABELS } from '@/lib/labels'
import { formatMoney } from '@/utils/format'
import { computeAccountTotals } from '@/utils/finance'
import { cn } from '@/lib/utils'
import type { Account, AccountType } from '@/types/database'
import { AccountFormDialog } from './AccountFormDialog'

const TYPE_ICONS: Record<AccountType, typeof Wallet> = {
  cash: Banknote,
  bank: Landmark,
  savings: PiggyBank,
  other_asset: Gem,
  liability: CreditCard,
}
const TYPE_ORDER: AccountType[] = ['cash', 'bank', 'savings', 'other_asset', 'liability']

export function AccountsPage() {
  const accounts = useAccounts()
  const [dialog, setDialog] = useState<{ open: boolean; account: Account | null; key: number }>({ open: false, account: null, key: 0 })
  const [deleting, setDeleting] = useState<Account | null>(null)

  const archive = useAppMutation((a: Account) => accountsApi.update(a.id, { is_archived: !a.is_archived }), {
    invalidate: FINANCE_KEYS,
    success: (a) => (a.is_archived ? 'Данс архивлагдлаа.' : 'Данс сэргээгдлээ.'),
  })
  const del = useAppMutation((a: Account) => accountsApi.remove(a.id), {
    invalidate: FINANCE_KEYS,
    success: 'Данс устгагдлаа.',
    onSuccess: () => setDeleting(null),
  })

  const list = accounts.data ?? []
  const totals = computeAccountTotals(list)
  const openNew = () => setDialog((d) => ({ open: true, account: null, key: d.key + 1 }))

  return (
    <>
      <PageHeader
        title="Данс"
        description="Бэлэн мөнгө, банкны данс, хадгаламж, хөрөнгө болон зээлээ нэг дор."
        actions={<Button onClick={openNew}><Plus /> Данс нэмэх</Button>}
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Нийт хөрөнгө" value={formatMoney(totals.totalAssets)} icon={Wallet} loading={accounts.isLoading} />
        <StatCard label="Бэлэн ба банк" value={formatMoney(totals.cashAndBank)} icon={Landmark} tone="neutral" loading={accounts.isLoading} />
        <StatCard label="Өр төлбөр" value={formatMoney(totals.totalLiabilities)} icon={CreditCard} tone="expense" loading={accounts.isLoading} />
        <StatCard
          label="Цэвэр хөрөнгө"
          value={formatMoney(totals.netWorth)}
          icon={Scale}
          tone="income"
          loading={accounts.isLoading}
          hint={totals.excludedForeign ? `${totals.excludedForeign} гадаад валютын данс тооцоонд ороогүй` : 'Хөрөнгө − өр төлбөр'}
        />
      </div>

      {accounts.isLoading ? (
        <ListSkeleton rows={4} />
      ) : accounts.error ? (
        <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon={Wallet} title="Данс алга" description="Эхлээд бэлэн мөнгө эсвэл банкны дансаа нэмнэ үү." action={<Button onClick={openNew}><Plus /> Данс нэмэх</Button>} />
      ) : (
        <div className="space-y-6">
          {TYPE_ORDER.map((type) => {
            const items = list.filter((a) => a.type === type)
            if (!items.length) return null
            const Icon = TYPE_ICONS[type]
            return (
              <section key={type}>
                <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-600">
                  <Icon className="size-4" /> {ACCOUNT_TYPE_LABELS[type]}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {items.map((a) => {
                    const bal = Number(a.current_balance)
                    const shown = a.type === 'liability' ? -bal : bal
                    return (
                      <Card key={a.id} className={cn('gap-3 px-5 py-4', a.is_archived && 'opacity-60')}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: a.color }} />
                            <span className="truncate font-medium">{a.name}</span>
                            {a.is_archived && <Badge variant="secondary">Архив</Badge>}
                          </div>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-sm" aria-label="Үйлдлүүд"><MoreHorizontal /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => setDialog((d) => ({ open: true, account: a, key: d.key + 1 }))}>
                                <Pencil /> Засах
                              </DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => archive.mutate(a)}>
                                {a.is_archived ? <ArchiveRestore /> : <Archive />} {a.is_archived ? 'Сэргээх' : 'Архивлах'}
                              </DropdownMenuItem>
                              <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(a)}>
                                <Trash2 /> Устгах
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                        <div>
                          <div className={cn('text-2xl font-semibold tabular-nums', a.type === 'liability' ? 'text-expense' : bal < 0 && 'text-expense')}>
                            {formatMoney(shown, a.currency)}
                          </div>
                          <div className="mt-0.5 text-xs text-muted-foreground">
                            {a.type === 'liability' ? 'Үлдэгдэл өр' : 'Одоогийн үлдэгдэл'} · Эхний: {formatMoney(a.type === 'liability' ? -a.initial_balance : a.initial_balance, a.currency)}
                          </div>
                        </div>
                        {a.description && <p className="line-clamp-2 text-xs text-muted-foreground">{a.description}</p>}
                      </Card>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
      )}

      <Card className="mt-6 bg-muted/30 py-4 shadow-none">
        <CardContent className="text-xs leading-relaxed text-muted-foreground">
          Данс хооронд мөнгө шилжүүлэх, зээл төлөх, хадгаламж руу хийхдээ “Шилжүүлэг” төрлийн гүйлгээ ашиглана — энэ нь орлого, зарлагад тооцогдохгүй.
          Гүйлгээтэй дансыг устгах боломжгүй тул хэрэглэхээ больсон дансаа архивлана уу.
        </CardContent>
      </Card>

      <AccountFormDialog key={dialog.key} open={dialog.open} onOpenChange={(o) => setDialog((d) => ({ ...d, open: o }))} account={dialog.account} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`“${deleting?.name}” дансыг устгах уу?`}
        description="Зөвхөн гүйлгээгүй дансыг устгах боломжтой. Гүйлгээтэй бол архивлана уу."
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </>
  )
}
