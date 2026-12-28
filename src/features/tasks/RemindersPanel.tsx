import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { Bell, BellOff, Check, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState, ListSkeleton, Spinner } from '@/components/LoadingState'
import { FormField } from '@/components/FormField'
import { useZodForm } from '@/hooks/useZodForm'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { remindersApi } from '@/services/planner'
import { qk } from '@/lib/queryKeys'
import { optionalText, requiredText } from '@/lib/validation'
import { formatDateTime, todayISO } from '@/utils/date'
import { cn } from '@/lib/utils'
import type { Reminder } from '@/types/database'

const reminderSchema = z.object({
  title: requiredText(200, 'Гарчиг'),
  note: optionalText(1000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Огноо сонгоно уу.'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Цаг сонгоно уу.'),
})

function ReminderDialog({ onClose }: { onClose: () => void }) {
  const { values, set, errors, submit } = useZodForm(reminderSchema, { title: '', note: '', date: todayISO(), time: '09:00' })
  const m = useAppMutation(
    (d: z.output<typeof reminderSchema>) => remindersApi.create({ title: d.title, note: d.note, remind_at: new Date(`${d.date}T${d.time}:00`).toISOString(), task_id: null }),
    { invalidate: [qk.reminders], success: 'Сануулга нэмэгдлээ.', onSuccess: onClose },
  )
  return (
    <Dialog open onOpenChange={(o) => !o && !m.isPending && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Шинэ сануулга</DialogTitle></DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={submit((d) => m.mutate(d))}>
          <FormField label="Гарчиг" error={errors.title} required>
            <Input value={values.title} maxLength={200} onChange={(e) => set('title', e.target.value)} autoFocus />
          </FormField>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Огноо" error={errors.date} required>
              <Input type="date" value={values.date} onChange={(e) => set('date', e.target.value)} />
            </FormField>
            <FormField label="Цаг" error={errors.time} required>
              <Input type="time" value={values.time} onChange={(e) => set('time', e.target.value)} />
            </FormField>
          </div>
          <FormField label="Тэмдэглэл" error={errors.note}>
            <Input value={values.note} maxLength={1000} onChange={(e) => set('note', e.target.value)} />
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

export function RemindersPanel() {
  const query = useQuery({ queryKey: [...qk.reminders, 'all'], queryFn: remindersApi.list })
  const [adding, setAdding] = useState(false)
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() => ('Notification' in window ? Notification.permission : 'unsupported'))
  const dismiss = useAppMutation((r: Reminder) => remindersApi.update(r.id, { is_dismissed: !r.is_dismissed }), { invalidate: [qk.reminders] })
  const del = useAppMutation((r: Reminder) => remindersApi.remove(r.id), { invalidate: [qk.reminders], success: 'Сануулга устгагдлаа.' })
  const now = new Date().toISOString()

  async function enableNotifications() {
    if (!('Notification' in window)) return
    const p = await Notification.requestPermission()
    setPermission(p)
    if (p === 'granted') toast.success('Браузерын мэдэгдэл идэвхжлээ.')
    else toast.error('Мэдэгдэл зөвшөөрөгдсөнгүй. Браузерын тохиргооноос зөвшөөрнө үү.')
  }

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Сануулга</CardTitle>
          <CardDescription>Апп нээлттэй үед хугацаа нь болоход сануулна. Апп хаалттай үед push мэдэгдэл ирэхгүй.</CardDescription>
        </div>
        <div className="flex gap-2">
          {permission !== 'granted' && permission !== 'unsupported' && (
            <Button variant="outline" size="sm" onClick={() => void enableNotifications()}><Bell /> Мэдэгдэл асаах</Button>
          )}
          <Button size="sm" onClick={() => setAdding(true)}><Plus /> Нэмэх</Button>
        </div>
      </CardHeader>
      <CardContent>
        {query.isLoading ? (
          <ListSkeleton rows={3} />
        ) : query.error ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : !query.data?.length ? (
          <EmptyState icon={BellOff} title="Сануулга алга" description="Ажил нэмэхдээ эсвэл энд шууд сануулга тавина." />
        ) : (
          <ul className="divide-y">
            {query.data.map((r) => {
              const due = r.remind_at <= now
              return (
                <li key={r.id} className={cn('flex items-center gap-3 py-2.5', r.is_dismissed && 'opacity-60')}>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <span className={cn('truncate', r.is_dismissed && 'line-through')}>{r.title}</span>
                      {!r.is_dismissed && due && <Badge variant="warning">Хугацаа болсон</Badge>}
                      {r.task_id && <Badge variant="outline">Ажил</Badge>}
                    </div>
                    <div className="text-xs text-muted-foreground">{formatDateTime(r.remind_at)}{r.note ? ` · ${r.note}` : ''}</div>
                  </div>
                  <Button variant="ghost" size="icon-sm" onClick={() => dismiss.mutate(r)} aria-label={r.is_dismissed ? 'Сэргээх' : 'Дууссан'}>
                    {r.is_dismissed ? <RotateCcw /> : <Check />}
                  </Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => del.mutate(r)} aria-label="Устгах"><Trash2 /></Button>
                </li>
              )
            })}
          </ul>
        )}
      </CardContent>
      {adding && <ReminderDialog onClose={() => setAdding(false)} />}
    </Card>
  )
}
