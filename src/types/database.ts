// Row types mirroring supabase/migrations. Numeric columns arrive as JS numbers from PostgREST.

export type AccountType = 'cash' | 'bank' | 'savings' | 'other_asset' | 'liability'
export type TransactionType = 'income' | 'expense' | 'transfer'
export type CategoryType = 'income' | 'expense'
export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly'
export type Priority = 'low' | 'medium' | 'high'
export type GoalPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'long_term'
export type GoalStatus = 'not_started' | 'in_progress' | 'completed' | 'cancelled'
export type TaskStatus = 'todo' | 'in_progress' | 'done'
export type TaskPeriod = 'daily' | 'weekly' | 'monthly'
export type SavingsStatus = 'active' | 'completed' | 'archived'
export type SavingsEntryType = 'contribution' | 'withdrawal' | 'reversal'

interface Owned {
  id: string
  user_id: string
  created_at: string
}
interface Timestamped extends Owned {
  updated_at: string
}

export interface Profile {
  user_id: string
  full_name: string
  default_currency: string
  created_at: string
  updated_at: string
}

export interface Account extends Timestamped {
  name: string
  type: AccountType
  currency: string
  initial_balance: number
  current_balance: number
  description: string | null
  color: string
  is_archived: boolean
  sort_order: number
}

export interface Category extends Timestamped {
  name: string
  type: CategoryType
  color: string
  icon: string | null
  is_default: boolean
  is_archived: boolean
  sort_order: number
}

export interface Transaction extends Timestamped {
  type: TransactionType
  amount: number
  category_id: string | null
  account_id: string
  destination_account_id: string | null
  transaction_date: string
  description: string | null
  notes: string | null
  attachment_url: string | null
  recurring_id: string | null
}

export interface RecurringTransaction extends Timestamped {
  type: TransactionType
  amount: number
  category_id: string | null
  account_id: string
  destination_account_id: string | null
  description: string | null
  notes: string | null
  frequency: Frequency
  interval_count: number
  start_date: string
  end_date: string | null
  next_run_date: string
  anchor_day: number
  is_active: boolean
}

export interface SavingsGoal extends Timestamped {
  name: string
  target_amount: number
  current_amount: number
  start_date: string
  target_date: string | null
  description: string | null
  image_path: string | null
  color: string
  account_id: string | null
  status: SavingsStatus
}

export interface SavingsEntry extends Owned {
  goal_id: string
  entry_type: SavingsEntryType
  amount: number
  entry_date: string
  note: string | null
  account_id: string | null
  transaction_id: string | null
  reverses_entry_id: string | null
}

export interface Budget extends Timestamped {
  month: string
  category_id: string | null
  amount: number
  alert_threshold: number
  notes: string | null
}

export interface BudgetProgressRow {
  budget_id: string
  category_id: string | null
  category_name: string
  color: string
  amount: number
  spent: number
  alert_threshold: number
  notes: string | null
}

export interface Goal extends Timestamped {
  title: string
  description: string | null
  period: GoalPeriod
  start_date: string
  deadline: string | null
  priority: Priority
  status: GoalStatus
  progress: number
  completed_at: string | null
}

export interface GoalSubtask extends Timestamped {
  goal_id: string
  title: string
  is_done: boolean
  sort_order: number
}

export interface Task extends Timestamped {
  title: string
  description: string | null
  period: TaskPeriod
  due_date: string | null
  due_time: string | null
  priority: Priority
  status: TaskStatus
  goal_id: string | null
  completed_at: string | null
}

export interface Reminder extends Timestamped {
  title: string
  note: string | null
  remind_at: string
  task_id: string | null
  is_dismissed: boolean
}

export interface Habit extends Timestamped {
  name: string
  description: string | null
  color: string
  target_per_week: number
  is_archived: boolean
  sort_order: number
}

export interface HabitLog extends Owned {
  habit_id: string
  log_date: string
}

export interface Note extends Timestamped {
  title: string
  content: string
  category: string | null
  is_pinned: boolean
}

export interface SummaryRow {
  period: string
  income: number
  expense: number
  net: number
  tx_count: number
}

export interface CategoryBreakdownRow {
  category_id: string | null
  category_name: string
  color: string
  total: number
  tx_count: number
}
