export type BudgetLevel = 'ok' | 'warning' | 'over'

export interface BudgetStatus {
  percent: number
  remaining: number
  level: BudgetLevel
}

/** Spent vs limit → percent used, remaining (negative when over), and a warning level. */
export function budgetStatus(amount: number, spent: number, alertThreshold: number): BudgetStatus {
  const percent = amount > 0 ? (spent / amount) * 100 : 0
  const remaining = Math.round((amount - spent) * 100) / 100
  const level: BudgetLevel = spent > amount ? 'over' : percent >= alertThreshold ? 'warning' : 'ok'
  return { percent, remaining, level }
}

export const BUDGET_LEVEL_CLASSES: Record<BudgetLevel, string> = {
  ok: 'bg-income',
  warning: 'bg-warning',
  over: 'bg-expense',
}
