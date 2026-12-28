import { supabase } from '@/lib/supabase'
import type {
  Account,
  BudgetProgressRow,
  Category,
  CategoryBreakdownRow,
  RecurringTransaction,
  SummaryRow,
  Transaction,
  TransactionType,
} from '@/types/database'
import { crud, fetchAll, unwrap } from './db'

// ----------------------------------------------------------------- accounts
export type AccountInput = Pick<Account, 'name' | 'type' | 'currency' | 'initial_balance' | 'description' | 'color'> & { is_archived?: boolean }

export const accountsApi = {
  ...crud<Account, AccountInput, Partial<AccountInput>>('accounts'),
  async list(): Promise<Account[]> {
    return unwrap(await supabase.from('accounts').select('*').order('is_archived').order('sort_order').order('created_at')) as Account[]
  },
}

// --------------------------------------------------------------- categories
export type CategoryInput = Pick<Category, 'name' | 'type' | 'color'> & { icon?: string | null; is_archived?: boolean }

export const categoriesApi = {
  ...crud<Category, CategoryInput, Partial<CategoryInput>>('categories'),
  async list(): Promise<Category[]> {
    return unwrap(await supabase.from('categories').select('*').order('type').order('sort_order').order('name')) as Category[]
  },
}

// ------------------------------------------------------------- transactions
export type TransactionInput = Pick<
  Transaction,
  'type' | 'amount' | 'category_id' | 'account_id' | 'destination_account_id' | 'transaction_date' | 'description' | 'notes' | 'attachment_url'
>

export interface TransactionFilters {
  type?: TransactionType
  search?: string
  dateFrom?: string
  dateTo?: string
  categoryId?: string
  accountId?: string
}

/** Strip characters that have meaning inside a PostgREST or=() filter. */
export function sanitizeSearch(s: string): string {
  return s.replace(/[,()%*\\:"']/g, ' ').trim().slice(0, 100)
}

function applyFilters<Q extends { eq: (c: string, v: string) => Q; gte: (c: string, v: string) => Q; lte: (c: string, v: string) => Q; or: (f: string) => Q }>(
  q: Q,
  f: TransactionFilters,
): Q {
  if (f.type) q = q.eq('type', f.type)
  if (f.dateFrom) q = q.gte('transaction_date', f.dateFrom)
  if (f.dateTo) q = q.lte('transaction_date', f.dateTo)
  if (f.categoryId) q = q.eq('category_id', f.categoryId)
  if (f.accountId) q = q.or(`account_id.eq.${f.accountId},destination_account_id.eq.${f.accountId}`)
  const s = f.search ? sanitizeSearch(f.search) : ''
  if (s) q = q.or(`description.ilike.*${s}*,notes.ilike.*${s}*`)
  return q
}

export const transactionsApi = {
  ...crud<Transaction, TransactionInput, Partial<TransactionInput>>('transactions'),

  async page(f: TransactionFilters, page: number, pageSize: number): Promise<{ rows: Transaction[]; total: number }> {
    const from = (page - 1) * pageSize
    let q = supabase.from('transactions').select('*', { count: 'exact' })
    q = applyFilters(q, f)
    const res = await q
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1)
    if (res.error) throw res.error
    return { rows: (res.data ?? []) as Transaction[], total: res.count ?? 0 }
  },

  async all(f: TransactionFilters): Promise<Transaction[]> {
    return fetchAll<Transaction>((from, to) => {
      let q = supabase.from('transactions').select('*')
      q = applyFilters(q, f)
      return q.order('transaction_date', { ascending: false }).order('created_at', { ascending: false }).range(from, to) as never
    })
  },

  async recent(limit: number): Promise<Transaction[]> {
    return unwrap(
      await supabase.from('transactions').select('*').order('transaction_date', { ascending: false }).order('created_at', { ascending: false }).limit(limit),
    ) as Transaction[]
  },
}

// -------------------------------------------------------- recurring templates
export type RecurringInput = Pick<
  RecurringTransaction,
  | 'type'
  | 'amount'
  | 'category_id'
  | 'account_id'
  | 'destination_account_id'
  | 'description'
  | 'notes'
  | 'frequency'
  | 'interval_count'
  | 'start_date'
  | 'end_date'
  | 'next_run_date'
  | 'anchor_day'
  | 'is_active'
>

export const recurringApi = {
  ...crud<RecurringTransaction, RecurringInput, Partial<RecurringInput>>('recurring_transactions'),
  async list(): Promise<RecurringTransaction[]> {
    return unwrap(await supabase.from('recurring_transactions').select('*').order('is_active', { ascending: false }).order('next_run_date')) as RecurringTransaction[]
  },
  async process(today: string): Promise<number> {
    return unwrap(await supabase.rpc('process_recurring_transactions', { p_today: today })) as number
  },
}

// ------------------------------------------------------------------ reports
export const reportsApi = {
  async summary(start: string, end: string, group: 'day' | 'week' | 'month' | 'year', currency = 'MNT'): Promise<SummaryRow[]> {
    const rows = unwrap(await supabase.rpc('report_summary', { p_start: start, p_end: end, p_group: group, p_currency: currency })) as SummaryRow[]
    return rows.map((r) => ({ ...r, income: Number(r.income), expense: Number(r.expense), net: Number(r.net), tx_count: Number(r.tx_count) }))
  },
  async categories(start: string, end: string, type: 'income' | 'expense', currency = 'MNT'): Promise<CategoryBreakdownRow[]> {
    const rows = unwrap(
      await supabase.rpc('report_category_breakdown', { p_start: start, p_end: end, p_type: type, p_currency: currency }),
    ) as CategoryBreakdownRow[]
    return rows.map((r) => ({ ...r, total: Number(r.total), tx_count: Number(r.tx_count) }))
  },
  async budgetProgress(month: string, currency = 'MNT'): Promise<BudgetProgressRow[]> {
    const rows = unwrap(await supabase.rpc('budget_progress', { p_month: month, p_currency: currency })) as BudgetProgressRow[]
    return rows.map((r) => ({ ...r, amount: Number(r.amount), spent: Number(r.spent) }))
  },
  async recalculate(): Promise<number> {
    return unwrap(await supabase.rpc('recalculate_balances')) as number
  },
}
