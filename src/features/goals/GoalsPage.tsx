import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { CalendarClock, MoreHorizontal, Pencil, Plus, Target, Trash2, X } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Progress } from '@/components/ui/progress'
import { SimpleSelect } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState, ListSkeleton, Spinner } from '@/components/LoadingState'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FormField } from '@/components/FormField'
import { useZodForm } from '@/hooks/useZodForm'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { goalsApi, subtasksApi } from '@/services/planner'
import { qk } from '@/lib/queryKeys'
import { GOAL_PERIOD_LABELS, GOAL_STATUS_LABELS, PRIORITY_LABELS, toOptions } from '@/lib/labels'
import { optionalDate, optionalText, percent, requiredDate, requiredText } from '@/lib/validation'
import { daysBetween, formatDate, todayISO } from '@/utils/date'
import { cn } from '@/lib/utils'
import type { Goal, GoalPeriod, GoalStatus, GoalSubtask, Priority } from '@/types/database'

const goalSchema = z
  .object({
    title: requiredText(200, 'Гарчиг'),
    description: optionalText(5000),
    period: z.enum(['daily', 'weekly', 'monthly', 'yearly', 'long_term']),
    start_date: requiredDate,
    deadline: optionalDate,
    priority: z.enum(['low', 'medium', 'high']),
    status: z.enum(['not_started', 'in_progress', 'completed', 'cancelled']),
    progress: percent,
  })
  .refine((v) => !v.deadline || v.deadline >= v.start_date, { path: ['deadline'], message: 'Дуусах хугацаа эхлэх огнооноос хойш байна.' })

const PRIORITY_VARIANT: Record<Priority, 'secondary' | 'warning' | 'destructive'> = { low: 'secondary', medium: 'warning', high: 'destructive' }

function GoalDialog({ goal, hasSubtasks, onClose }: { goal: Goal | null; hasSubtasks: boolean; onClose: () => void }) {
  const { values, set, errors, submit } = useZodForm(goalSchema, {
    title: goal?.title ?? '',
    description: goal?.description ?? '',
    period: goal?.period ?? 'monthly',
    start_date: goal?.start_date ?? todayISO(),
    deadline: goal?.deadline ?? '',
    priority: goal?.priority ?? 'medium',
    status: goal?.status ?? 'not_started',
    progress: String(goal?.progress ?? 0),
  })
  const m = useAppMutation((d: z.output<typeof goalSchema>) => (goal ? goalsApi.update(goal.id, d) : goalsApi.create(d)), {
    invalidate: [qk.goals],
    success: goal ? 'Зорилго шинэчлэгдлээ.' : 'Зорилго нэмэгдлээ.',
    onSuccess: onClose,
  })
  return (
    <Dialog open onOpenChange={(o) => !o && !m.isPending && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{goal ? 'Зорилго засах' : 'Шинэ зорилго'}</DialogTitle>
        </DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={submit((d) => m.mutate(d))}>
          <FormField label="Гарчиг" error={errors.title} required>
            <Input value={values.title} maxLength={200} onChange={(e) => set('title', e.target.value)} autoFocus aria-invalid={!!errors.title} />
          </FormField>
          <FormField label="Тайлбар" error={errors.description}>
            <Textarea rows={3} maxLength={5000} value={values.description} onChange={(e) => set('description', e.target.value)} />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField label="Хугацаа">
              <SimpleSelect value={values.period} onValueChange={(v) => set('period', v as GoalPeriod)} options={toOptions(GOAL_PERIOD_LABELS)} />
            </FormField>
            <FormField label="Ач холбогдол">
              <SimpleSelect value={values.priority} onValueChange={(v) => set('priority', v as Priority)} options={toOptions(PRIORITY_LABELS)} />
            </FormField>
            <FormField label="Төлөв">
              <SimpleSelect value={values.status} onValueChange={(v) => set('status', v as GoalStatus)} options={toOptions(GOAL_STATUS_LABELS)} />
            </FormField>
            <FormField label="Эхлэх огноо" error={errors.start_date} required>
              <Input type="date" value={values.start_date} onChange={(e) => set('start_date', e.target.value)} />
            </FormField>
            <FormField label="Дуусах хугацаа" error={errors.deadline}>
              <Input type="date" min={values.start_date} value={values.deadline} onChange={(e) => set('deadline', e.target.value)} />
            </FormField>
            <FormField label="Явц (%)" error={errors.progress} hint={hasSubtasks ? 'Дэд даалгавраас автоматаар' : undefined}>
              <Input type="number" min={0} max={100} value={values.progress} disabled={hasSubtasks} onChange={(e) => set('progress', e.target.value)} />
            </FormField>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>Болих</Button>
            <Button type="submit" disabled={m.isPending}>{m.isPending && <Spinner />} Хадгалах</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function SubtaskList({ goal, subtasks }: { goal: Goal; subtasks: GoalSubtask[] }) {
  const [title, setTitle] = useState('')
  const add = useAppMutation((t: string) => subtasksApi.create({ goal_id: goal.id, title: t, sort_order: subtasks.length }), {
    invalidate: [qk.goals],
    onSuccess: () => setTitle(''),
  })
  const toggle = useAppMutation((s: GoalSubtask) => subtasksApi.update(s.id, { is_done: !s.is_done }), { invalidate: [qk.goals] })
  const remove = useAppMutation((s: GoalSubtask) => subtasksApi.remove(s.id), { invalidate: [qk.goals] })

  return (
    <div className="space-y-1.5">
      {subtasks.map((s) => (
        <div key={s.id} className="group flex items-center gap-2 text-sm">
          <Checkbox checked={s.is_done} onCheckedChange={() => toggle.mutate(s)} aria-label={s.title} />
          <span className={cn('flex-1 truncate', s.is_done && 'text-muted-foreground line-through')}>{s.title}</span>
          <button type="button" className="rounded p-0.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted focus:opacity-100" onClick={() => remove.mutate(s)} aria-label="Дэд даалгавар устгах">
            <X className="size-3.5" />
          </button>
        </div>
      ))}
      <form
        className="flex gap-2 pt-1"
        onSubmit={(e) => {
          e.preventDefault()
          const t = title.trim()
          if (t && t.length <= 200) add.mutate(t)
        }}
      >
        <Input className="h-8 text-xs" placeholder="Дэд даалгавар нэмэх…" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
        <Button type="submit" size="icon-sm" variant="outline" disabled={!title.trim() || add.isPending} aria-label="Нэмэх">
          <Plus />
        </Button>
      </form>
    </div>
  )
}

export function GoalsPage() {
  const query = useQuery({
    queryKey: [...qk.goals, 'all'],
    queryFn: async () => {
      const [goals, subtasks] = await Promise.all([goalsApi.list(), subtasksApi.list()])
      return { goals, subtasks }
    },
  })
  const [period, setPeriod] = useState<'all' | GoalPeriod>('all')
  const [status, setStatus] = useState<'active' | GoalStatus | 'all'>('active')
  const [dialog, setDialog] = useState<{ goal: Goal | null } | null>(null)
  const [deleting, setDeleting] = useState<Goal | null>(null)
  const del = useAppMutation((g: Goal) => goalsApi.remove(g.id), { invalidate: [qk.goals, qk.tasks], success: 'Зорилго устгагдлаа.', onSuccess: () => setDeleting(null) })

  const today = todayISO()
  const goals = (query.data?.goals ?? []).filter(
    (g) => (period === 'all' || g.period === period) && (status === 'all' || (status === 'active' ? g.status === 'not_started' || g.status === 'in_progress' : g.status === status)),
  )
  const subtasksOf = (id: string) => (query.data?.subtasks ?? []).filter((s) => s.goal_id === id)

  return (
    <>
      <PageHeader title="Миний зорилго" description="Өдөр, долоо хоног, сар, жил болон урт хугацааны зорилгууд." actions={<Button onClick={() => setDialog({ goal: null })}><Plus /> Зорилго нэмэх</Button>} />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={period} onValueChange={(v) => setPeriod(v as typeof period)}>
          <TabsList>
            <TabsTrigger value="all">Бүгд</TabsTrigger>
            {(Object.keys(GOAL_PERIOD_LABELS) as GoalPeriod[]).map((p) => (
              <TabsTrigger key={p} value={p}>{GOAL_PERIOD_LABELS[p]}</TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <SimpleSelect
          className="sm:w-48"
          value={status}
          onValueChange={(v) => setStatus(v as typeof status)}
          options={[{ value: 'active', label: 'Идэвхтэй' }, ...toOptions(GOAL_STATUS_LABELS), { value: 'all', label: 'Бүх төлөв' }]}
        />
      </div>

      {query.isLoading ? (
        <ListSkeleton rows={4} />
      ) : query.error ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : goals.length === 0 ? (
        <EmptyState icon={Target} title="Зорилго алга" description="Том зорилгоо жижиг алхмуудад хувааж, явцаа хянаарай." action={<Button onClick={() => setDialog({ goal: null })}><Plus /> Зорилго нэмэх</Button>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((g) => {
            const subs = subtasksOf(g.id)
            const daysLeft = g.deadline ? daysBetween(today, g.deadline) : null
            const overdue = daysLeft !== null && daysLeft < 0 && g.status !== 'completed' && g.status !== 'cancelled'
            return (
              <Card key={g.id} className="gap-3 px-5 py-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className={cn('font-semibold', g.status === 'completed' && 'text-muted-foreground line-through')}>{g.title}</h3>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      <Badge variant="outline">{GOAL_PERIOD_LABELS[g.period]}</Badge>
                      <Badge variant={PRIORITY_VARIANT[g.priority]}>{PRIORITY_LABELS[g.priority]}</Badge>
                      <Badge variant={g.status === 'completed' ? 'success' : g.status === 'cancelled' ? 'secondary' : 'default'}>{GOAL_STATUS_LABELS[g.status]}</Badge>
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label="Үйлдлүүд"><MoreHorizontal /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => setDialog({ goal: g })}><Pencil /> Засах</DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(g)}><Trash2 /> Устгах</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                {g.description && <p className="line-clamp-3 text-sm text-muted-foreground">{g.description}</p>}
                <div>
                  <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                    <span>Явц{subs.length ? ` · ${subs.filter((s) => s.is_done).length}/${subs.length}` : ''}</span>
                    <span className="tabular-nums">{g.progress}%</span>
                  </div>
                  <Progress value={g.progress} indicatorClassName={g.status === 'completed' ? 'bg-income' : undefined} />
                </div>
                {g.deadline && (
                  <div className={cn('flex items-center gap-1.5 text-xs', overdue ? 'text-expense' : 'text-muted-foreground')}>
                    <CalendarClock className="size-3.5" />
                    {formatDate(g.deadline)}
                    {daysLeft !== null && g.status !== 'completed' && g.status !== 'cancelled' && (overdue ? ` · ${-daysLeft} хоног хэтэрсэн` : ` · ${daysLeft} хоног үлдсэн`)}
                  </div>
                )}
                <SubtaskList goal={g} subtasks={subs} />
              </Card>
            )
          })}
        </div>
      )}

      {dialog && <GoalDialog goal={dialog.goal} hasSubtasks={dialog.goal ? subtasksOf(dialog.goal.id).length > 0 : false} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`“${deleting?.title}” зорилгыг устгах уу?`}
        description="Дэд даалгаврууд хамт устна. Холбоотой ажлууд зорилгогүй болно."
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </>
  )
}
