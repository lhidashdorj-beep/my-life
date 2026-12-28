import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { addMonths } from 'date-fns'
import { z } from 'zod'
import { BarChart3, Copy, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { PageHeader } from '@/components/PageHeader'
import { MonthPicker } from '@/components/MonthPicker'
import { StatCard } from '@/components/StatCard'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState, ListSkeleton, Spinner } from '@/components/LoadingState'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FormField } from '@/components/FormField'
import { AmountInput } from '@/components/AmountInput'
import { useZodForm } from '@/hooks/useZodForm'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { useLookups } from '@/hooks/useReferenceData'
import { reportsApi } from '@/services/finance'
import { budgetsApi } from '@/services/budgets'
import { qk } from '@/lib/queryKeys'
import { optionalText, positiveAmount } from '@/lib/validation'
import { firstOfMonthISO, formatMonthLong, fromISODate } from '@/utils/date'
import { formatMoney, formatNumber } from '@/utils/format'
import { budgetStatus } from '@/utils/budget'
import type { BudgetProgressRow } from '@/types/database'
import { BudgetBar } from './BudgetBar'

const budgetSchema = z.object({
  category_id: z.string().min(1, 'Ангилал сонгоно уу.'),
  amount: positiveAmount,
  alert_threshold: z
    .string()
    .transform(Number)
    .pipe(z.number().int('Бүхэл тоо.').min(1, '1-100 хооронд.').max(100, '1-100 хооронд.')),
  notes: optionalText(500),
})

function BudgetDialog({ month, row, used, onClose }: { month: string; row: BudgetProgressRow | null; used: Set<string>; onClose: () => void }) {
  const lookups = useLookups()
  const { values, set, errors, submit } = useZodForm(budgetSchema, {
    category_id: row ? (row.category_id ?? 'overall') : '',
    amount: row ? formatNumber(row.amount) : '',
    alert_threshold: String(row?.alert_threshold ?? 80),
    notes: row?.notes ?? '',
  })
  const m = useAppMutation(
    (d: z.output<typeof budgetSchema>) => {
      const payload = { month, category_id: d.category_id === 'overall' ? null : d.category_id, amount: d.amount, alert_threshold: d.alert_threshold, notes: d.notes }
      return row ? budgetsApi.update(row.budget_id, payload) : budgetsApi.create(payload)
    },
    { invalidate: [qk.budgets], success: row ? 'Төсөв шинэчлэгдлээ.' : 'Төсөв нэмэгдлээ.', onSuccess: onClose },
  )
  const options = [
    { value: 'overall', label: 'Нийт сарын төсөв (бүх зарлага)' },
    ...lookups.categoryOptions('expense', row?.category_id).map((o) => ({ ...o, group: 'Зарлагын ангилал' })),
  ].filter((o) => !used.has(o.value) || o.value === (row?.category_id ?? (row ? 'overall' : '')))

  return (
    <Dialog open onOpenChange={(o) => !o && !m.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{row ? 'Төсөв засах' : 'Төсөв нэмэх'}</DialogTitle>
          <DialogDescription>{formatMonthLong(month)}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={submit((d) => m.mutate(d))}>
          <FormField label="Ангилал" error={errors.category_id} required>
            <SimpleSelect value={values.category_id} onValueChange={(v) => set('category_id', v)} options={options} disabled={!!row} invalid={!!errors.category_id} />
          </FormField>
          <FormField label="Төсвийн хэмжээ" error={errors.amount} required>
            <AmountInput value={values.amount} onChange={(v) => set('amount', v)} invalid={!!errors.amount} placeholder="500,000" />
          </FormField>
          <FormField label="Анхааруулах босго (%)" error={errors.alert_threshold} hint="Зарцуулалт энэ хувьд хүрэхэд шар өнгөөр анхааруулна.">
            <Input type="number" min={1} max={100} value={values.alert_threshold} onChange={(e) => set('alert_threshold', e.target.value)} />
          </FormField>
          <FormField label="Тэмдэглэл" error={errors.notes}>
            <Input value={values.notes} maxLength={500} onChange={(e) => set('notes', e.target.value)} />
          </FormField>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>Болих</Button>
            <Button type="submit" disabled={m.isPending}>{m.isPending && <Spinner />} Хадгалах</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function BudgetsPage() {
  const [month, setMonth] = useState(() => firstOfMonthISO(new Date()))
  const [dialog, setDialog] = useState<{ row: BudgetProgressRow | null } | null>(null)
  const [deleting, setDeleting] = useState<BudgetProgressRow | null>(null)
  const query = useQuery({ queryKey: [...qk.budgets, month], queryFn: () => reportsApi.budgetProgress(month) })

  const prevMonth = firstOfMonthISO(addMonths(fromISODate(month), -1))
  const copy = useAppMutation(() => budgetsApi.copy(prevMonth, month), {
    invalidate: [qk.budgets],
    success: (n) => (n > 0 ? `Өмнөх сараас ${n} төсөв хуулагдлаа.` : 'Хуулах шинэ төсөв олдсонгүй.'),
  })
  const del = useAppMutation((r: BudgetProgressRow) => budgetsApi.remove(r.budget_id), {
    invalidate: [qk.budgets],
    success: 'Төсөв устгагдлаа.',
    onSuccess: () => setDeleting(null),
  })

  const rows = query.data ?? []
  const overall = rows.find((r) => r.category_id === null)
  const categoryRows = rows.filter((r) => r.category_id !== null)
  const catBudgetTotal = categoryRows.reduce((s, r) => s + r.amount, 0)
  const catSpentTotal = categoryRows.reduce((s, r) => s + r.spent, 0)
  const warnings = rows.filter((r) => budgetStatus(r.amount, r.spent, r.alert_threshold).level !== 'ok')
  const used = new Set(rows.map((r) => r.category_id ?? 'overall'))

  const rowMenu = (r: BudgetProgressRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Үйлдлүүд"><MoreHorizontal /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => setDialog({ row: r })}><Pencil /> Засах</DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(r)}><Trash2 /> Устгах</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    <>
      <PageHeader
        title="Төсөв"
        description="Сарын болон ангиллын төсөв, бодит зарцуулалт, үлдэгдэл."
        actions={
          <>
            <Button variant="outline" onClick={() => copy.mutate(undefined)} disabled={copy.isPending}>
              <Copy /> Өмнөх сараас хуулах
            </Button>
            <Button onClick={() => setDialog({ row: null })}><Plus /> Төсөв нэмэх</Button>
          </>
        }
      />
      <div className="mb-4">
        <MonthPicker value={month} onChange={setMonth} />
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Ангиллын төсөв" value={formatMoney(catBudgetTotal)} icon={BarChart3} loading={query.isLoading} />
        <StatCard label="Зарцуулсан" value={formatMoney(catSpentTotal)} icon={BarChart3} tone="expense" loading={query.isLoading} />
        <StatCard
          label="Үлдэгдэл"
          value={formatMoney(catBudgetTotal - catSpentTotal)}
          icon={BarChart3}
          tone={catBudgetTotal - catSpentTotal < 0 ? 'expense' : 'income'}
          loading={query.isLoading}
          hint={warnings.length ? `${warnings.length} төсөв анхааруулгатай` : undefined}
        />
      </div>

      {query.isLoading ? (
        <ListSkeleton rows={4} />
      ) : query.error ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="Энэ сард төсөв тогтоогоогүй байна"
          description="Жишээ: Хоол хүнс — 500,000₮. Өмнөх сарын төсвөө хуулж болно."
          action={<Button onClick={() => setDialog({ row: null })}><Plus /> Төсөв нэмэх</Button>}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {overall && (
            <Card className="lg:col-span-3">
              <CardHeader>
                <div>
                  <CardTitle>Нийт сарын төсөв</CardTitle>
                  <CardDescription>Бүх зарлагын ангиллыг хамарна</CardDescription>
                </div>
                {rowMenu(overall)}
              </CardHeader>
              <CardContent>
                <BudgetBar row={overall} />
              </CardContent>
            </Card>
          )}
          {categoryRows.length > 0 && (
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle>Ангиллын төсөв</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-x-8 gap-y-5 md:grid-cols-2">
                {categoryRows.map((r) => (
                  <div key={r.budget_id} className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <BudgetBar row={r} />
                    </div>
                    {rowMenu(r)}
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {dialog && <BudgetDialog month={month} row={dialog.row} used={used} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Төсөв устгах уу?"
        description={deleting ? `${deleting.category_name} — ${formatMonthLong(month)}` : undefined}
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </>
  )
}
