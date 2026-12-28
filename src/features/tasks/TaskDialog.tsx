import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { SimpleSelect } from '@/components/ui/select'
import { FormField } from '@/components/FormField'
import { Spinner } from '@/components/LoadingState'
import { useZodForm } from '@/hooks/useZodForm'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { goalsApi, remindersApi, tasksApi } from '@/services/planner'
import { qk } from '@/lib/queryKeys'
import { PRIORITY_LABELS, TASK_PERIOD_LABELS, TASK_STATUS_LABELS, toOptions } from '@/lib/labels'
import { optionalDate, optionalId, optionalText, requiredText } from '@/lib/validation'
import type { Priority, Task, TaskPeriod, TaskStatus } from '@/types/database'

const taskSchema = z
  .object({
    title: requiredText(200, 'Гарчиг'),
    description: optionalText(5000),
    period: z.enum(['daily', 'weekly', 'monthly']),
    due_date: optionalDate,
    due_time: z
      .string()
      .refine((s) => s === '' || /^\d{2}:\d{2}$/.test(s), 'Цаг буруу.')
      .transform((s) => (s === '' ? null : s)),
    priority: z.enum(['low', 'medium', 'high']),
    status: z.enum(['todo', 'in_progress', 'done']),
    goal_id: optionalId,
    remind: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.remind && !v.due_date) ctx.addIssue({ code: 'custom', path: ['due_date'], message: 'Сануулга тавихын тулд огноо сонгоно уу.' })
  })

export function TaskDialog({ task, defaultDate, onClose }: { task: Task | null; defaultDate?: string; onClose: () => void }) {
  const goals = useQuery({ queryKey: [...qk.goals, 'list'], queryFn: goalsApi.list })
  const { values, set, errors, submit } = useZodForm(taskSchema, {
    title: task?.title ?? '',
    description: task?.description ?? '',
    period: task?.period ?? 'daily',
    due_date: task?.due_date ?? defaultDate ?? '',
    due_time: task?.due_time?.slice(0, 5) ?? '',
    priority: task?.priority ?? 'medium',
    status: task?.status ?? 'todo',
    goal_id: task?.goal_id ?? '',
    remind: false,
  })

  const m = useAppMutation(
    async (d: z.output<typeof taskSchema>) => {
      const { remind, ...payload } = d
      const saved = task ? await tasksApi.update(task.id, payload) : await tasksApi.create(payload)
      if (remind && d.due_date) {
        const at = new Date(`${d.due_date}T${d.due_time ?? '09:00'}:00`)
        await remindersApi.create({ title: d.title, note: d.description, remind_at: at.toISOString(), task_id: saved.id })
      }
      return saved
    },
    { invalidate: [qk.tasks, qk.reminders], success: task ? 'Ажил шинэчлэгдлээ.' : 'Ажил нэмэгдлээ.', onSuccess: onClose },
  )

  const goalOptions = [{ value: 'none', label: 'Холбохгүй' }, ...(goals.data ?? []).filter((g) => g.status !== 'cancelled' || g.id === task?.goal_id).map((g) => ({ value: g.id, label: g.title }))]

  return (
    <Dialog open onOpenChange={(o) => !o && !m.isPending && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{task ? 'Ажил засах' : 'Шинэ ажил'}</DialogTitle>
        </DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={submit((d) => m.mutate(d))}>
          <FormField label="Гарчиг" error={errors.title} required>
            <Input value={values.title} maxLength={200} onChange={(e) => set('title', e.target.value)} autoFocus aria-invalid={!!errors.title} />
          </FormField>
          <FormField label="Тайлбар" error={errors.description}>
            <Textarea rows={2} maxLength={5000} value={values.description} onChange={(e) => set('description', e.target.value)} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Огноо" error={errors.due_date}>
              <Input type="date" value={values.due_date} onChange={(e) => set('due_date', e.target.value)} />
            </FormField>
            <FormField label="Цаг" error={errors.due_time}>
              <Input type="time" value={values.due_time} onChange={(e) => set('due_time', e.target.value)} />
            </FormField>
            <FormField label="Төрөл">
              <SimpleSelect value={values.period} onValueChange={(v) => set('period', v as TaskPeriod)} options={toOptions(TASK_PERIOD_LABELS)} />
            </FormField>
            <FormField label="Ач холбогдол">
              <SimpleSelect value={values.priority} onValueChange={(v) => set('priority', v as Priority)} options={toOptions(PRIORITY_LABELS)} />
            </FormField>
            <FormField label="Төлөв">
              <SimpleSelect value={values.status} onValueChange={(v) => set('status', v as TaskStatus)} options={toOptions(TASK_STATUS_LABELS)} />
            </FormField>
            <FormField label="Зорилго">
              <SimpleSelect value={values.goal_id || 'none'} onValueChange={(v) => set('goal_id', v)} options={goalOptions} />
            </FormField>
          </div>
          <label className="flex items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3 text-sm">
            <span>
              Сануулга тавих
              <span className="block text-xs text-muted-foreground">Тухайн огноо, цагт (цаггүй бол 09:00) апп дотор сануулна.</span>
            </span>
            <Switch checked={values.remind} onCheckedChange={(c) => set('remind', c)} />
          </label>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>Болих</Button>
            <Button type="submit" disabled={m.isPending}>{m.isPending && <Spinner />} Хадгалах</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
