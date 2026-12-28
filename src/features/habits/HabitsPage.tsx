import { useState } from 'react'
import { z } from 'zod'
import { Archive, ArchiveRestore, CalendarDays, Check, ChevronLeft, ChevronRight, Flame, MoreHorizontal, Pencil, Plus, Repeat2, Trash2, Trophy } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { SimpleSelect } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { PageHeader } from '@/components/PageHeader'
import { EmptyState } from '@/components/EmptyState'
import { ErrorState, ListSkeleton, Spinner } from '@/components/LoadingState'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FormField } from '@/components/FormField'
import { ColorPicker } from '@/components/ColorPicker'
import { useZodForm } from '@/hooks/useZodForm'
import { useAppMutation } from '@/hooks/useCrudMutation'
import { habitsApi } from '@/services/planner'
import { qk } from '@/lib/queryKeys'
import { optionalText, requiredText } from '@/lib/validation'
import { addDays } from 'date-fns'
import { MONTHS_MN, WEEKDAYS_MN_SHORT, formatDate, fromISODate, todayISO, toISODate } from '@/utils/date'
import { completionRate, currentStreak, longestStreak, monthGrid, weekDays } from '@/utils/habits'
import { formatPercent } from '@/utils/format'
import { cn } from '@/lib/utils'
import type { Habit } from '@/types/database'
import { useHabitsData, useToggleHabit } from './useHabitsData'

const habitSchema = z.object({
  name: requiredText(100, 'Нэр'),
  description: optionalText(1000),
  color: z.string(),
  target_per_week: z.string().transform(Number).pipe(z.number().int().min(1).max(7)),
})

const SUGGESTIONS = ['Ном унших', 'Дасгал хийх', 'Эрт босох', 'Ус уух', 'Мөнгө хуримтлуулах']

function HabitDialog({ habit, onClose }: { habit: Habit | null; onClose: () => void }) {
  const { values, set, errors, submit } = useZodForm(habitSchema, {
    name: habit?.name ?? '',
    description: habit?.description ?? '',
    color: habit?.color ?? '#2563eb',
    target_per_week: String(habit?.target_per_week ?? 7),
  })
  const m = useAppMutation((d: z.output<typeof habitSchema>) => (habit ? habitsApi.update(habit.id, d) : habitsApi.create(d)), {
    invalidate: [qk.habits],
    success: habit ? 'Дадал шинэчлэгдлээ.' : 'Дадал нэмэгдлээ.',
    onSuccess: onClose,
  })
  return (
    <Dialog open onOpenChange={(o) => !o && !m.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{habit ? 'Дадал засах' : 'Шинэ дадал'}</DialogTitle>
        </DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={submit((d) => m.mutate(d))}>
          <FormField label="Нэр" error={errors.name} required>
            <Input value={values.name} maxLength={100} onChange={(e) => set('name', e.target.value)} autoFocus aria-invalid={!!errors.name} />
          </FormField>
          {!habit && (
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTIONS.map((s) => (
                <Button key={s} type="button" variant="outline" size="sm" onClick={() => set('name', s)}>{s}</Button>
              ))}
            </div>
          )}
          <FormField label="Тайлбар" error={errors.description}>
            <Textarea rows={2} maxLength={1000} value={values.description} onChange={(e) => set('description', e.target.value)} />
          </FormField>
          <FormField label="Долоо хоногийн зорилт">
            <SimpleSelect
              value={values.target_per_week}
              onValueChange={(v) => set('target_per_week', v)}
              options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: n === 7 ? 'Өдөр бүр' : `Долоо хоногт ${n} удаа` }))}
            />
          </FormField>
          <FormField label="Өнгө">
            <ColorPicker value={values.color} onChange={(c) => set('color', c)} />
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

function MonthCalendarDialog({ habit, dates, onClose }: { habit: Habit; dates: Set<string>; onClose: () => void }) {
  const now = new Date()
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() })
  const toggle = useToggleHabit()
  const today = todayISO()
  const grid = monthGrid(ym.y, ym.m)
  const start = toISODate(new Date(ym.y, ym.m, 1))
  const end = toISODate(new Date(ym.y, ym.m + 1, 0))
  const doneThisMonth = Array.from(dates).filter((d) => d >= start && d <= end).length
  const shift = (delta: number) => setYm(({ y, m }) => ({ y: m + delta < 0 ? y - 1 : m + delta > 11 ? y + 1 : y, m: (m + delta + 12) % 12 }))

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{habit.name}</DialogTitle>
          <DialogDescription>Сарын календарь — өдөр дээр дарж тэмдэглэнэ</DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-between">
          <Button variant="outline" size="icon-sm" onClick={() => shift(-1)} aria-label="Өмнөх сар"><ChevronLeft /></Button>
          <span className="text-sm font-medium">{ym.y} оны {MONTHS_MN[ym.m]}</span>
          <Button variant="outline" size="icon-sm" onClick={() => shift(1)} aria-label="Дараах сар"><ChevronRight /></Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {WEEKDAYS_MN_SHORT.map((d) => (
            <div key={d} className="py-1 text-muted-foreground">{d}</div>
          ))}
          {grid.flat().map((d, i) =>
            d ? (
              <button
                key={d}
                type="button"
                disabled={d > today || toggle.isPending}
                onClick={() => toggle.mutate({ habitId: habit.id, date: d, done: dates.has(d) })}
                className={cn(
                  'aspect-square rounded-md text-sm transition disabled:cursor-not-allowed disabled:opacity-40',
                  dates.has(d) ? 'font-semibold text-white' : 'hover:bg-muted',
                  d === today && !dates.has(d) && 'ring-1 ring-primary',
                )}
                style={dates.has(d) ? { backgroundColor: habit.color } : undefined}
                aria-pressed={dates.has(d)}
                aria-label={formatDate(d)}
              >
                {Number(d.slice(8))}
              </button>
            ) : (
              <div key={`pad-${i}`} />
            ),
          )}
        </div>
        <p className="text-center text-sm text-muted-foreground">
          Энэ сард {doneThisMonth} өдөр · {formatPercent(completionRate(dates, start, end < today ? end : today, habit.created_at.slice(0, 10)))}
        </p>
      </DialogContent>
    </Dialog>
  )
}

export function HabitsPage() {
  const query = useHabitsData()
  const toggle = useToggleHabit()
  const [weekOffset, setWeekOffset] = useState(0)
  const [dialog, setDialog] = useState<{ habit: Habit | null } | null>(null)
  const [calendar, setCalendar] = useState<Habit | null>(null)
  const [deleting, setDeleting] = useState<Habit | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  const archive = useAppMutation((h: Habit) => habitsApi.update(h.id, { is_archived: !h.is_archived }), { invalidate: [qk.habits] })
  const del = useAppMutation((h: Habit) => habitsApi.remove(h.id), { invalidate: [qk.habits], success: 'Дадал устгагдлаа.', onSuccess: () => setDeleting(null) })

  const today = todayISO()
  const week = weekDays(new Date(), weekOffset)
  const habits = (query.data?.habits ?? []).filter((h) => h.is_archived === showArchived)
  const archivedCount = (query.data?.habits ?? []).filter((h) => h.is_archived).length
  const datesOf = (id: string) => query.data?.byHabit.get(id) ?? new Set<string>()
  const active = (query.data?.habits ?? []).filter((h) => !h.is_archived)
  const doneToday = active.filter((h) => datesOf(h.id).has(today)).length
  const monthAgo = toISODate(addDays(fromISODate(today), -29))

  return (
    <>
      <PageHeader title="Дадал зуршил" description="Өдөр бүрийн жижиг алхам — том өөрчлөлт." actions={<Button onClick={() => setDialog({ habit: null })}><Plus /> Дадал нэмэх</Button>} />

      {active.length > 0 && (
        <Card className="mb-6 gap-2 px-5 py-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">Өнөөдөр</span>
            <span className="text-muted-foreground tabular-nums">{doneToday} / {active.length}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-income transition-all" style={{ width: `${active.length ? (doneToday / active.length) * 100 : 0}%` }} />
          </div>
        </Card>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon-sm" onClick={() => setWeekOffset((w) => w - 1)} aria-label="Өмнөх долоо хоног"><ChevronLeft /></Button>
          <span className="min-w-44 text-center text-sm font-medium">{formatDate(week[0])} – {formatDate(week[6])}</span>
          <Button variant="outline" size="icon-sm" onClick={() => setWeekOffset((w) => w + 1)} disabled={weekOffset >= 0} aria-label="Дараах долоо хоног"><ChevronRight /></Button>
          {weekOffset !== 0 && <Button variant="ghost" size="sm" onClick={() => setWeekOffset(0)}>Энэ долоо хоног</Button>}
        </div>
        {archivedCount > 0 && (
          <Button variant="ghost" size="sm" onClick={() => setShowArchived((s) => !s)}>{showArchived ? 'Идэвхтэй дадлууд' : `Архивласан (${archivedCount})`}</Button>
        )}
      </div>

      {query.isLoading ? (
        <ListSkeleton rows={4} />
      ) : query.error ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : habits.length === 0 ? (
        <EmptyState icon={Repeat2} title={showArchived ? 'Архивласан дадал алга' : 'Дадал алга'} description="Жишээ: Ном унших, Дасгал хийх, Эрт босох, Ус уух, Мөнгө хуримтлуулах" action={!showArchived && <Button onClick={() => setDialog({ habit: null })}><Plus /> Дадал нэмэх</Button>} />
      ) : (
        <div className="space-y-3">
          {habits.map((h) => {
            const dates = datesOf(h.id)
            const weekDone = week.filter((d) => dates.has(d)).length
            return (
              <Card key={h.id} className="gap-3 px-4 py-4 sm:px-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                  <div className="flex min-w-0 items-start gap-3 lg:w-64">
                    <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: h.color }} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{h.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {h.target_per_week === 7 ? 'Өдөр бүр' : `Долоо хоногт ${h.target_per_week}`} · энэ 7 хоногт {weekDone}/{h.target_per_week}
                      </div>
                    </div>
                  </div>
                  <div className="grid flex-1 grid-cols-7 gap-1.5">
                    {week.map((d, i) => {
                      const done = dates.has(d)
                      const future = d > today
                      return (
                        <button
                          key={d}
                          type="button"
                          disabled={future || h.is_archived}
                          onClick={() => toggle.mutate({ habitId: h.id, date: d, done })}
                          className={cn(
                            'flex flex-col items-center gap-0.5 rounded-lg border py-1.5 text-xs transition disabled:cursor-not-allowed disabled:opacity-40',
                            done ? 'border-transparent text-white' : 'hover:bg-muted',
                            d === today && !done && 'border-primary',
                          )}
                          style={done ? { backgroundColor: h.color } : undefined}
                          aria-pressed={done}
                          aria-label={`${h.name} — ${formatDate(d)}`}
                        >
                          <span className={cn(done ? 'text-white/80' : 'text-muted-foreground')}>{WEEKDAYS_MN_SHORT[i]}</span>
                          {done ? <Check className="size-4" /> : <span className="font-medium">{Number(d.slice(8))}</span>}
                        </button>
                      )
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-4 lg:w-60 lg:justify-end">
                    <div className="flex gap-4 text-xs">
                      <div className="flex items-center gap-1" title="Одоогийн цуврал"><Flame className="size-4 text-warning" /><span className="font-semibold tabular-nums">{currentStreak(dates, today)}</span></div>
                      <div className="flex items-center gap-1" title="Хамгийн урт цуврал"><Trophy className="size-4 text-primary" /><span className="font-semibold tabular-nums">{longestStreak(dates)}</span></div>
                      <div title="Сүүлийн 30 хоног" className="tabular-nums text-muted-foreground">{formatPercent(completionRate(dates, monthAgo, today, h.created_at.slice(0, 10)))}</div>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label="Үйлдлүүд"><MoreHorizontal /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setCalendar(h)}><CalendarDays /> Сарын календарь</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setDialog({ habit: h })}><Pencil /> Засах</DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => archive.mutate(h)}>{h.is_archived ? <ArchiveRestore /> : <Archive />} {h.is_archived ? 'Сэргээх' : 'Архивлах'}</DropdownMenuItem>
                        <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(h)}><Trash2 /> Устгах</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {active.length > 0 && !showArchived && (
        <Card className="mt-6">
          <CardHeader><CardTitle>Статистик (сүүлийн 30 хоног)</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {active.map((h) => {
              const dates = datesOf(h.id)
              const rate = completionRate(dates, monthAgo, today, h.created_at.slice(0, 10))
              return (
                <div key={h.id} className="space-y-1">
                  <div className="flex justify-between text-sm"><span className="truncate">{h.name}</span><span className="tabular-nums text-muted-foreground">{formatPercent(rate)}</span></div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full" style={{ width: `${rate}%`, backgroundColor: h.color }} /></div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {dialog && <HabitDialog habit={dialog.habit} onClose={() => setDialog(null)} />}
      {calendar && <MonthCalendarDialog habit={calendar} dates={datesOf(calendar.id)} onClose={() => setCalendar(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`“${deleting?.name}” дадлыг устгах уу?`}
        description="Бүх тэмдэглэл, статистик хамт устна. Хадгалах бол архивлана уу."
        pending={del.isPending}
        onConfirm={() => deleting && del.mutate(deleting)}
      />
    </>
  )
}
