import { supabase } from '@/lib/supabase'
import type { Goal, GoalSubtask, Habit, Note, Reminder, Task } from '@/types/database'
import { crud, unwrap } from './db'

// -------------------------------------------------------------------- goals
export type GoalInput = Pick<Goal, 'title' | 'description' | 'period' | 'start_date' | 'deadline' | 'priority' | 'status' | 'progress'>

export const goalsApi = {
  ...crud<Goal, GoalInput, Partial<GoalInput>>('goals'),
  async list(): Promise<Goal[]> {
    return unwrap(await supabase.from('goals').select('*').order('created_at', { ascending: false })) as Goal[]
  },
}

export const subtasksApi = {
  ...crud<GoalSubtask, Pick<GoalSubtask, 'goal_id' | 'title' | 'sort_order'>, Partial<Pick<GoalSubtask, 'title' | 'is_done' | 'sort_order'>>>('goal_subtasks'),
  async list(): Promise<GoalSubtask[]> {
    return unwrap(await supabase.from('goal_subtasks').select('*').order('sort_order').order('created_at')) as GoalSubtask[]
  },
}

// -------------------------------------------------------------------- tasks
export type TaskInput = Pick<Task, 'title' | 'description' | 'period' | 'due_date' | 'due_time' | 'priority' | 'status' | 'goal_id'>

export const tasksApi = {
  ...crud<Task, TaskInput, Partial<TaskInput>>('tasks'),
  async list(): Promise<Task[]> {
    return unwrap(await supabase.from('tasks').select('*').order('due_date', { ascending: true, nullsFirst: false }).order('created_at')) as Task[]
  },
  async range(start: string, end: string): Promise<Task[]> {
    return unwrap(await supabase.from('tasks').select('*').gte('due_date', start).lte('due_date', end).order('due_date').order('due_time', { nullsFirst: true })) as Task[]
  },
  async upcoming(limit: number): Promise<Task[]> {
    return unwrap(
      await supabase.from('tasks').select('*').neq('status', 'done').order('due_date', { ascending: true, nullsFirst: false }).order('priority').limit(limit),
    ) as Task[]
  },
}

// ---------------------------------------------------------------- reminders
export type ReminderInput = Pick<Reminder, 'title' | 'note' | 'remind_at' | 'task_id'>

export const remindersApi = {
  ...crud<Reminder, ReminderInput, Partial<ReminderInput & { is_dismissed: boolean }>>('reminders'),
  async list(): Promise<Reminder[]> {
    return unwrap(await supabase.from('reminders').select('*').order('is_dismissed').order('remind_at')) as Reminder[]
  },
  async active(): Promise<Reminder[]> {
    return unwrap(await supabase.from('reminders').select('*').eq('is_dismissed', false).order('remind_at')) as Reminder[]
  },
}

// ------------------------------------------------------------------- habits
export type HabitInput = Pick<Habit, 'name' | 'description' | 'color' | 'target_per_week'> & { is_archived?: boolean }

export const habitsApi = {
  ...crud<Habit, HabitInput, Partial<HabitInput>>('habits'),
  async list(): Promise<Habit[]> {
    return unwrap(await supabase.from('habits').select('*').order('is_archived').order('sort_order').order('created_at')) as Habit[]
  },
  async check(habitId: string, date: string): Promise<void> {
    const { error } = await supabase.from('habit_logs').insert({ habit_id: habitId, log_date: date })
    if (error && error.code !== '23505') throw error
  },
  async uncheck(habitId: string, date: string): Promise<void> {
    const { error } = await supabase.from('habit_logs').delete().eq('habit_id', habitId).eq('log_date', date)
    if (error) throw error
  },
}

// -------------------------------------------------------------------- notes
export type NoteInput = Pick<Note, 'title' | 'content' | 'category' | 'is_pinned'>

export const notesApi = {
  ...crud<Note, NoteInput, Partial<NoteInput>>('notes'),
  async list(): Promise<Note[]> {
    return unwrap(await supabase.from('notes').select('*').order('is_pinned', { ascending: false }).order('updated_at', { ascending: false })) as Note[]
  },
}
