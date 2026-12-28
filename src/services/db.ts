import { supabase } from '@/lib/supabase'

/** Postgrest responses: throw on error, return data otherwise. */
export function unwrap<T>(res: { data: T | null; error: unknown }): T {
  if (res.error) throw res.error
  return res.data as T
}

export type TableName =
  | 'accounts'
  | 'categories'
  | 'transactions'
  | 'recurring_transactions'
  | 'budgets'
  | 'savings_goals'
  | 'savings_entries'
  | 'goals'
  | 'goal_subtasks'
  | 'tasks'
  | 'reminders'
  | 'habits'
  | 'habit_logs'
  | 'notes'
  | 'profiles'

/** Simple CRUD on a user-owned table. user_id is filled in by the database default (auth.uid()). */
export function crud<Row extends { id: string }, Insert = Partial<Row>, Update = Partial<Row>>(table: TableName) {
  return {
    async create(values: Insert): Promise<Row> {
      return unwrap(await supabase.from(table).insert(values as never).select().single()) as Row
    },
    async update(id: string, values: Update): Promise<Row> {
      return unwrap(await supabase.from(table).update(values as never).eq('id', id).select().single()) as Row
    },
    async remove(id: string): Promise<void> {
      const { error } = await supabase.from(table).delete().eq('id', id)
      if (error) throw error
    },
  }
}

/** Fetch every row of a query, 1000 at a time (PostgREST caps responses at 1000 rows by default). */
export async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  pageSize = 1000,
): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += pageSize) {
    const res = await build(from, from + pageSize - 1)
    if (res.error) throw res.error
    const rows = res.data ?? []
    out.push(...rows)
    if (rows.length < pageSize) break
  }
  return out
}
