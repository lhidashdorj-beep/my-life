import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { habitsApi } from '@/services/planner'
import { fetchAll } from '@/services/db'
import { qk } from '@/lib/queryKeys'
import type { HabitLog } from '@/types/database'

/** All habits plus every log (needed for longest-streak statistics). */
export function useHabitsData() {
  return useQuery({
    queryKey: [...qk.habits, 'all'],
    queryFn: async () => {
      const [habits, logs] = await Promise.all([
        habitsApi.list(),
        fetchAll<HabitLog>((from, to) => supabase.from('habit_logs').select('*').order('log_date').range(from, to) as never),
      ])
      const byHabit = new Map<string, Set<string>>()
      for (const l of logs) {
        if (!byHabit.has(l.habit_id)) byHabit.set(l.habit_id, new Set())
        byHabit.get(l.habit_id)!.add(l.log_date)
      }
      return { habits, byHabit }
    },
  })
}

type HabitsData = { habits: import('@/types/database').Habit[]; byHabit: Map<string, Set<string>> }

/** Check / uncheck a day with an optimistic update (rolled back on error). */
export function useToggleHabit() {
  const qc = useQueryClient()
  const key = [...qk.habits, 'all']
  return useMutation({
    mutationFn: ({ habitId, date, done }: { habitId: string; date: string; done: boolean }) =>
      done ? habitsApi.uncheck(habitId, date) : habitsApi.check(habitId, date),
    onMutate: async ({ habitId, date, done }) => {
      await qc.cancelQueries({ queryKey: key })
      const prev = qc.getQueryData<HabitsData>(key)
      if (prev) {
        const byHabit = new Map(prev.byHabit)
        const set = new Set(byHabit.get(habitId) ?? [])
        if (done) set.delete(date)
        else set.add(date)
        byHabit.set(habitId, set)
        qc.setQueryData<HabitsData>(key, { ...prev, byHabit })
      }
      return { prev }
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(key, ctx.prev)
      toast.error(errorMessage(err))
    },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.habits }),
  })
}
