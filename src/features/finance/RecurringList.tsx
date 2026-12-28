import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { Pause, Pencil, Play, Plus, Repeat, Trash2 } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState, ListSkeleton, Spinner } from '@/components/LoadingState'
import { Money } from '@/components/Money'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FormField } from '@/components/FormField'
import { AmountInput } from '@/components/AmountInput'
import { useLookups } from '@/hooks/useReferenceData'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { useZodForm } from '@/hooks/useZodForm'
import { recurringApi } from '@/services/finance'
import { qk } from '@/lib/queryKeys'
import { FREQUENCY_LABELS, TRANSACTION_TYPE_LABELS } from '@/lib/labels'
import { optionalDate, optionalText, positiveAmount } from '@/lib/validation'
import { formatDate, nextOccurrence, todayISO } from '@/utils/date'
import { formatNumber } from '@/utils/format'
import type { RecurringTransaction } from '@/types/database'
import { useQuickAdd } from './quickAddContext'

const editSchema = z.object({ amount: positiveAmount, description: optionalText(200), end_date: optionalDate })

function EditRecurringDialog({ item, onClose }: { item: RecurringTransaction; onClose: () => void }) {
  const { values, set, errors, setErrors, submit } = useZodForm(editSchema, {
    amount: formatNumber(item.amount),
    description: item.description ?? '',
    end_date: item.end_date ?? '',
  })
  const m = useAppMutation((d: z.output<typeof editSchema>) => recurringApi.update(item.id, d), {
    invalidate: [qk.recurring],
    success: 'Давтагдах гүйлгээ шинэчлэгдлээ. Өмнө үүссэн гүйлгээнүүд өөрчлөгдөхгүй.',
    onSuccess: onClose,
  })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Давтагдах гүйлгээ засах</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={submit((d) => {
            if (d.end_date && d.end_date < item.start_date) {
              setErrors({ end_date: 'Дуусах огноо эхэлсэн огнооноос өмнө байж болохгүй.' })
              return
            }
            m.mutate(d)
          })}
        >
          <FormField label="Дүн" error={errors.amount} required>
            <AmountInput value={values.amount} onChange={(v) => set('amount', v)} invalid={!!errors.amount} />
          </FormField>
          <FormField label="Тайлбар" error={errors.description}>
            <Input value={values.description} maxLength={200} onChange={(e) => set('description', e.target.value)} />
          </FormField>
          <FormField label="Дуусах огноо" error={errors.end_date} hint={`Эхэлсэн: ${formatDate(item.start_date)}`}>
            <Input type="date" min={item.start_date} value={values.end_date} onChange={(e) => set('end_date', e.target.value)} />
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

export function RecurringList() {
  const lookups = useLookups()
  const quick = useQuickAdd()
  const query = useQuery({ queryKey: qk.recurring, queryFn: recurringApi.list })
  const [editing, setEditing] = useState<RecurringTransaction | null>(null)
  const [deleting, setDeleting] = useState<RecurringTransaction | null>(null)

  const toggle = useAppMutation(
    (r: RecurringTransaction) => {
      if (r.is_active) return recurringApi.update(r.id, { is_active: false })
      // Resuming skips the occurrences missed while paused (no back-filling).
      const today = todayISO()
      let next = r.next_run_date
      for (let i = 0; next < today && i < 5000; i++) next = nextOccurrence(next, r.frequency, r.interval_count, r.anchor_day)
      return recurringApi.update(r.id, { is_active: true, next_run_date: next })
    },
    {
    invalidate: [qk.recurring],
    success: (r) => (r.is_active ? 'Идэвхжүүллээ.' : 'Түр зогсоолоо.'),
  })
  const del = useAppMutation((r: RecurringTransaction) => recurringApi.remove(r.id), {
    invalidate: [qk.recurring],
    success: 'Давтагдах гүйлгээ устгагдлаа. Өмнө үүссэн гүйлгээнүүд хэвээр үлдэнэ.',
    onSuccess: () => setDeleting(null),
  })

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Давтагдах гүйлгээ</CardTitle>
          <CardDescription>Цалин, түрээс, интернэт зэрэг тогтмол гүйлгээ хугацаа нь болоход автоматаар бүртгэгдэнэ.</CardDescription>
        </div>
        <Button size="sm" onClick={() => quick.open('expense')}>
          <Plus /> Нэмэх
        </Button>
      </CardHeader>
      <CardContent>
        {query.isLoading ? (
          <ListSkeleton rows={3} />
        ) : query.error ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : !query.data?.length ? (
          <EmptyState icon={Repeat} title="Давтагдах гүйлгээ алга" description="Гүйлгээ нэмэх цонхонд “Давтагдах гүйлгээ”-г асааж үүсгэнэ." />
        ) : (
          <ul className="divide-y">
            {query.data.map((r) => {
              const acc = lookups.accountById.get(r.account_id)
              const cat = r.category_id ? lookups.categoryById.get(r.category_id) : undefined
              const interval = r.interval_count > 1 ? `${r.interval_count} ${FREQUENCY_LABELS[r.frequency].replace(' бүр', '')} тутам` : FREQUENCY_LABELS[r.frequency]
              return (
                <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      {r.description || cat?.name || TRANSACTION_TYPE_LABELS[r.type]}
                      {!r.is_active && <Badge variant="secondary">Зогссон</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {interval} · {acc?.name}
                      {r.is_active ? ` · Дараагийнх: ${formatDate(r.next_run_date)}` : ''}
                      {r.end_date ? ` · Дуусах: ${formatDate(r.end_date)}` : ''}
                    </div>
                  </div>
                  <Money value={r.amount} type={r.type} signed className="text-sm font-medium" currency={acc?.currency} />
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon-sm" aria-label={r.is_active ? 'Түр зогсоох' : 'Идэвхжүүлэх'} onClick={() => toggle.mutate(r)} disabled={toggle.isPending}>
                      {r.is_active ? <Pause /> : <Play />}
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Засах" onClick={() => setEditing(r)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon-sm" aria-label="Устгах" onClick={() => setDeleting(r)}>
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
      {editing && <EditRecurringDialog item={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Давтагдах гүйлгээг устгах уу?"
        description="Цаашид шинэ гүйлгээ үүсэхгүй. Өмнө үүссэн гүйлгээнүүд устахгүй."
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </Card>
  )
}
