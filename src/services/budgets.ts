import { supabase } from '@/lib/supabase'
import type { Budget, SavingsEntry, SavingsGoal } from '@/types/database'
import { crud, unwrap } from './db'

export type BudgetInput = Pick<Budget, 'month' | 'category_id' | 'amount' | 'alert_threshold' | 'notes'>

export const budgetsApi = {
  ...crud<Budget, BudgetInput, Partial<BudgetInput>>('budgets'),
  async copy(fromMonth: string, toMonth: string): Promise<number> {
    return unwrap(await supabase.rpc('copy_budgets', { p_from_month: fromMonth, p_to_month: toMonth })) as number
  },
}

export type SavingsGoalInput = Pick<SavingsGoal, 'name' | 'target_amount' | 'start_date' | 'target_date' | 'description' | 'image_path' | 'color' | 'account_id'> & {
  status?: SavingsGoal['status']
}

export const savingsApi = {
  ...crud<SavingsGoal, SavingsGoalInput, Partial<SavingsGoalInput>>('savings_goals'),
  async list(): Promise<SavingsGoal[]> {
    return unwrap(await supabase.from('savings_goals').select('*').order('status').order('created_at')) as SavingsGoal[]
  },
  async entries(): Promise<SavingsEntry[]> {
    return unwrap(await supabase.from('savings_entries').select('*').order('created_at', { ascending: false }).limit(5000)) as SavingsEntry[]
  },
  async addEntry(args: { goalId: string; amount: number; date: string; accountId: string | null; note: string | null }): Promise<string> {
    return unwrap(
      await supabase.rpc('add_savings_entry', {
        p_goal_id: args.goalId,
        p_amount: args.amount,
        p_entry_date: args.date,
        p_account_id: args.accountId,
        p_note: args.note,
      }),
    ) as string
  },
  async reverseEntry(entryId: string, reason: string | null): Promise<string> {
    return unwrap(await supabase.rpc('reverse_savings_entry', { p_entry_id: entryId, p_reason: reason })) as string
  },
}
