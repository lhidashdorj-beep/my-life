/** Query key roots. Mutations invalidate by root so every dependent view refreshes. */
export const qk = {
  profile: ['profile'] as const,
  accounts: ['accounts'] as const,
  categories: ['categories'] as const,
  transactions: ['transactions'] as const,
  recurring: ['recurring'] as const,
  reports: ['reports'] as const,
  budgets: ['budgets'] as const,
  savings: ['savings'] as const,
  goals: ['goals'] as const,
  tasks: ['tasks'] as const,
  reminders: ['reminders'] as const,
  habits: ['habits'] as const,
  notes: ['notes'] as const,
}

/** Everything whose numbers depend on transactions. */
export const FINANCE_KEYS = [qk.transactions, qk.accounts, qk.reports, qk.budgets, qk.savings, qk.recurring]
