import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, ListChecks, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { SimpleSelect } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState, ListSkeleton } from '@/components/LoadingState'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { tasksApi } from '@/services/planner'
import { qk } from '@/lib/queryKeys'
import { PRIORITY_LABELS, TASK_PERIOD_LABELS, TASK_STATUS_LABELS } from '@/lib/labels'
import { MONTHS_MN, WEEKDAYS_MN_SHORT, formatDate, todayISO, weekRange } from '@/utils/date'
import { monthGrid } from '@/utils/habits'
import { cn } from '@/lib/utils'
import type { Priority, Task, TaskPeriod } from '@/types/database'
import { TaskDialog } from './TaskDialog'
import { RemindersPanel } from './RemindersPanel'

const PRIORITY_DOT: Record<Priority, string> = { low: 'bg-slate-400', medium: 'bg-warning', high: 'bg-expense' }

function TaskRow({ task, onEdit, onDelete, onToggle }: { task: Task; onEdit: () => void; onDelete: () => void; onToggle: () => void }) {
  const today = todayISO()
  const overdue = task.status !== 'done' && task.due_date && task.due_date < today
  return (
    <li className="flex items-center gap-3 py-2.5">
      <Checkbox checked={task.status === 'done'} onCheckedChange={onToggle} aria-label={`${task.title} — дууссан`} />
      <button type="button" className="min-w-0 flex-1 text-left" onClick={onEdit}>
        <div className={cn('flex items-center gap-2 text-sm font-medium', task.status === 'done' && 'text-muted-foreground line-through')}>
          <span className={cn('size-1.5 shrink-0 rounded-full', PRIORITY_DOT[task.priority])} aria-label={PRIORITY_LABELS[task.priority]} />
          <span className="truncate">{task.title}</span>
          {task.status === 'in_progress' && <Badge variant="default">{TASK_STATUS_LABELS.in_progress}</Badge>}
        </div>
        <div className={cn('text-xs', overdue ? 'text-expense' : 'text-muted-foreground')}>
          {TASK_PERIOD_LABELS[task.period]}
          {task.due_date ? ` · ${formatDate(task.due_date)}` : ''}
          {task.due_time ? ` ${task.due_time.slice(0, 5)}` : ''}
          {overdue ? ' · хугацаа хэтэрсэн' : ''}
        </div>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Үйлдлүүд"><MoreHorizontal /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onEdit}><Pencil /> Засах</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={onDelete}><Trash2 /> Устгах</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

export function PlannerPage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') ?? 'tasks'
  const query = useQuery({ queryKey: [...qk.tasks, 'all'], queryFn: tasksApi.list })
  const [dialog, setDialog] = useState<{ task: Task | null; date?: string } | null>(null)
  const [deleting, setDeleting] = useState<Task | null>(null)
  const [period, setPeriod] = useState<'all' | TaskPeriod>('all')
  const [showDone, setShowDone] = useState(false)
  const now = new Date()
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() })

  const toggle = useAppMutation((t: Task) => tasksApi.update(t.id, { status: t.status === 'done' ? 'todo' : 'done' }), { invalidate: [qk.tasks] })
  const del = useAppMutation((t: Task) => tasksApi.remove(t.id), { invalidate: [qk.tasks, qk.reminders], success: 'Ажил устгагдлаа.', onSuccess: () => setDeleting(null) })

  const today = todayISO()
  const week = weekRange(now)
  const all = (query.data ?? []).filter((t) => period === 'all' || t.period === period)
  const open = all.filter((t) => t.status !== 'done')
  const groups: { title: string; items: Task[] }[] = [
    { title: 'Хугацаа хэтэрсэн', items: open.filter((t) => t.due_date && t.due_date < today) },
    { title: 'Өнөөдөр', items: open.filter((t) => t.due_date === today) },
    { title: 'Энэ долоо хоног', items: open.filter((t) => t.due_date && t.due_date > today && t.due_date <= week.end) },
    { title: 'Дараа', items: open.filter((t) => t.due_date && t.due_date > week.end) },
    { title: 'Огноогүй', items: open.filter((t) => !t.due_date) },
  ]
  if (showDone) groups.push({ title: 'Дууссан', items: all.filter((t) => t.status === 'done') })

  const grid = monthGrid(ym.y, ym.m)
  const shift = (delta: number) => setYm(({ y, m }) => ({ y: m + delta < 0 ? y - 1 : m + delta > 11 ? y + 1 : y, m: (m + delta + 12) % 12 }))
  const tasksOn = (d: string) => (query.data ?? []).filter((t) => t.due_date === d)

  const row = (t: Task) => <TaskRow key={t.id} task={t} onEdit={() => setDialog({ task: t })} onDelete={() => setDeleting(t)} onToggle={() => toggle.mutate(t)} />

  return (
    <>
      <PageHeader title="Төлөвлөгөө" description="Өдөр, долоо хоног, сарын ажлууд, календарь болон сануулга." actions={<Button onClick={() => setDialog({ task: null, date: today })}><Plus /> Ажил нэмэх</Button>} />
      <Tabs value={tab} onValueChange={(v) => setParams(v === 'tasks' ? {} : { tab: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="tasks">Ажлууд</TabsTrigger>
          <TabsTrigger value="calendar">Календарь</TabsTrigger>
          <TabsTrigger value="reminders">Сануулга</TabsTrigger>
        </TabsList>

        <TabsContent value="tasks">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <SimpleSelect
              className="w-48"
              value={period}
              onValueChange={(v) => setPeriod(v as typeof period)}
              options={[{ value: 'all', label: 'Бүх төрөл' }, ...(Object.keys(TASK_PERIOD_LABELS) as TaskPeriod[]).map((p) => ({ value: p, label: TASK_PERIOD_LABELS[p] }))]}
            />
            <Button variant="ghost" size="sm" onClick={() => setShowDone((s) => !s)}>{showDone ? 'Дууссаныг нуух' : 'Дууссаныг харуулах'}</Button>
          </div>
          {query.isLoading ? (
            <ListSkeleton rows={5} />
          ) : query.error ? (
            <ErrorState error={query.error} onRetry={() => void query.refetch()} />
          ) : groups.every((g) => g.items.length === 0) ? (
            <EmptyState icon={ListChecks} title="Ажил алга" description="Өнөөдрийн хийх ажлаа нэмж эхлээрэй." action={<Button onClick={() => setDialog({ task: null, date: today })}><Plus /> Ажил нэмэх</Button>} />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {groups.filter((g) => g.items.length).map((g) => (
                <Card key={g.title} className="gap-2 py-4">
                  <CardContent>
                    <h3 className={cn('mb-1 text-sm font-semibold', g.title === 'Хугацаа хэтэрсэн' && 'text-expense')}>
                      {g.title} <span className="font-normal text-muted-foreground">({g.items.length})</span>
                    </h3>
                    <ul className="divide-y">{g.items.map(row)}</ul>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="calendar">
          <Card className="py-4">
            <CardContent>
              <div className="mb-3 flex items-center justify-between">
                <Button variant="outline" size="icon-sm" onClick={() => shift(-1)} aria-label="Өмнөх сар"><ChevronLeft /></Button>
                <span className="font-medium">{ym.y} оны {MONTHS_MN[ym.m]}</span>
                <Button variant="outline" size="icon-sm" onClick={() => shift(1)} aria-label="Дараах сар"><ChevronRight /></Button>
              </div>
              <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border bg-border text-xs">
                {WEEKDAYS_MN_SHORT.map((d) => (
                  <div key={d} className="bg-muted/60 py-1.5 text-center font-medium text-muted-foreground">{d}</div>
                ))}
                {grid.flat().map((d, i) => {
                  if (!d) return <div key={`p${i}`} className="min-h-20 bg-muted/20 sm:min-h-24" />
                  const items = tasksOn(d)
                  return (
                    <div key={d} className={cn('group min-h-20 bg-white p-1 sm:min-h-24 sm:p-1.5', d === today && 'bg-accent/60')}>
                      <div className="flex items-center justify-between">
                        <span className={cn('flex size-6 items-center justify-center rounded-full text-xs', d === today && 'bg-primary font-semibold text-white')}>{Number(d.slice(8))}</span>
                        <button type="button" className="rounded p-0.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:bg-muted focus:opacity-100" onClick={() => setDialog({ task: null, date: d })} aria-label={`${formatDate(d)} ажил нэмэх`}>
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                      <div className="mt-0.5 space-y-0.5">
                        {items.slice(0, 3).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setDialog({ task: t })}
                            className={cn('block w-full truncate rounded px-1 py-0.5 text-left text-[11px]', t.status === 'done' ? 'bg-muted text-muted-foreground line-through' : 'bg-primary/10 text-primary')}
                          >
                            {t.due_time ? `${t.due_time.slice(0, 5)} ` : ''}{t.title}
                          </button>
                        ))}
                        {items.length > 3 && <div className="px-1 text-[11px] text-muted-foreground">+{items.length - 3}</div>}
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reminders">
          <RemindersPanel />
        </TabsContent>
      </Tabs>

      {dialog && <TaskDialog task={dialog.task} defaultDate={dialog.date} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`“${deleting?.title}” ажлыг устгах уу?`}
        description="Холбоотой сануулгууд хамт устна."
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </>
  )
}
