import type { Account, SavingsEntry, SavingsGoal } from '@/types/database'
import { round2 } from './format'
import { daysBetween, toISODate } from './date'
import { addDays } from 'date-fns'

export interface AccountTotals {
  /** Cash + bank balances. */
  cashAndBank: number
  /** Savings-account balances. */
  savings: number
  /** Other assets (property, car…). */
  otherAssets: number
  /** Sum of positive asset balances (cash, bank, savings, other). */
  totalAssets: number
  /** Amount owed, as a positive number. */
  totalLiabilities: number
  /** Assets − liabilities. */
  netWorth: number
  /** Accounts in other currencies are excluded from the totals above. */
  excludedForeign: number
}

/**
 * Totals in the base currency (MNT). Liability accounts carry negative balances
 * (money owed); an asset account that is overdrawn counts toward liabilities.
 */
export function computeAccountTotals(accounts: Account[], base = 'MNT'): AccountTotals {
  let cashAndBank = 0
  let savings = 0
  let otherAssets = 0
  let liabilities = 0
  let excludedForeign = 0
  for (const a of accounts) {
    if (a.currency !== base) {
      excludedForeign++
      continue
    }
    const b = Number(a.current_balance)
    if (a.type === 'liability') {
      liabilities += b < 0 ? -b : 0
      // a liability with a positive balance (overpaid) is treated as an asset
      if (b > 0) otherAssets += b
      continue
    }
    if (b < 0) {
      liabilities += -b
      continue
    }
    if (a.type === 'cash' || a.type === 'bank') cashAndBank += b
    else if (a.type === 'savings') savings += b
    else otherAssets += b
  }
  const totalAssets = cashAndBank + savings + otherAssets
  return {
    cashAndBank: round2(cashAndBank),
    savings: round2(savings),
    otherAssets: round2(otherAssets),
    totalAssets: round2(totalAssets),
    totalLiabilities: round2(liabilities),
    netWorth: round2(totalAssets - liabilities),
    excludedForeign,
  }
}

export interface SavingsProjection {
  progress: number
  remaining: number
  /** Average net saving per day since the start date (null if not enough history). */
  dailyRate: number | null
  /** Estimated completion date (YYYY-MM-DD), null if unknown / no progress. */
  estimatedDate: string | null
  /** Amount needed per month to hit target_date, if set and in the future. */
  monthlyNeeded: number | null
  onTrack: boolean | null
}

export function projectSavings(goal: Pick<SavingsGoal, 'target_amount' | 'current_amount' | 'start_date' | 'target_date'>, entries: Pick<SavingsEntry, 'entry_date' | 'amount'>[], today: string): SavingsProjection {
  const target = Number(goal.target_amount)
  const current = Number(goal.current_amount)
  const remaining = round2(Math.max(0, target - current))
  const progress = target > 0 ? Math.min(100, (current / target) * 100) : 0

  const firstEntry = entries.reduce<string | null>((min, e) => (min === null || e.entry_date < min ? e.entry_date : min), null)
  const since = [goal.start_date, firstEntry].filter(Boolean).sort()[0] as string
  const days = Math.max(1, daysBetween(since, today) + 1)
  const dailyRate = current > 0 && entries.length > 0 ? current / days : null

  let estimatedDate: string | null = null
  if (remaining === 0) estimatedDate = today
  else if (dailyRate && dailyRate > 0) estimatedDate = toISODate(addDays(new Date(`${today}T00:00:00`), Math.ceil(remaining / dailyRate)))

  let monthlyNeeded: number | null = null
  let onTrack: boolean | null = null
  if (goal.target_date && remaining > 0) {
    const daysLeft = daysBetween(today, goal.target_date)
    if (daysLeft > 0) monthlyNeeded = round2(remaining / Math.max(1, daysLeft / 30.4375))
    onTrack = estimatedDate ? estimatedDate <= goal.target_date : false
  } else if (remaining === 0) {
    onTrack = true
  }
  return { progress, remaining, dailyRate, estimatedDate, monthlyNeeded, onTrack }
}
