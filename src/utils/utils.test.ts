import { describe, expect, it } from 'vitest'
import { formatCompact, formatMoney, parseAmount, round2 } from './format'
import { formatDate, formatDateLong, nextOccurrence, weekRange } from './date'
import { completionRate, currentStreak, longestStreak, monthGrid, weekDays } from './habits'
import { csvCell, toCSV } from './csv'
import { computeAccountTotals, projectSavings } from './finance'
import { budgetStatus } from './budget'
import { passwordProblem } from './password'
import { checkEnv } from '@/lib/env'
import { sanitizeSearch } from '@/services/finance'
import { checkBackup } from '@/services/backup'
import { transactionSchema } from '@/features/finance/schemas'
import type { Account } from '@/types/database'

describe('money formatting', () => {
  it('formats MNT with the symbol after the amount', () => {
    expect(formatMoney(500000)).toBe('500,000₮')
    expect(formatMoney(1234567.5)).toBe('1,234,567.5₮')
    expect(formatMoney(-1200)).toBe('-1,200₮')
    expect(formatMoney(0)).toBe('0₮')
    expect(formatMoney(10, 'USD')).toBe('10$')
  })
  it('rounds away float artefacts', () => {
    expect(round2(0.1 + 0.2)).toBe(0.3)
    expect(formatMoney(0.1 + 0.2)).toBe('0.3₮')
  })
  it('compacts for chart axes', () => {
    expect(formatCompact(1_500_000)).toBe('1.5сая')
    expect(formatCompact(25_000)).toBe('25мянга')
  })
  it('parses typed amounts in common notations', () => {
    expect(parseAmount('500000')).toBe(500000)
    expect(parseAmount('500,000')).toBe(500000)
    expect(parseAmount('1 234 567,50')).toBe(1234567.5)
    expect(parseAmount('1.234.567,50')).toBe(1234567.5)
    expect(parseAmount('1,234,567.50')).toBe(1234567.5)
    expect(parseAmount('12,5')).toBe(12.5)
    expect(parseAmount('500 000₮')).toBe(500000)
    expect(parseAmount('abc')).toBeNaN()
    expect(parseAmount('')).toBeNaN()
    expect(parseAmount('1e5')).toBeNaN()
  })
})

describe('dates', () => {
  it('formats in Mongolian conventions', () => {
    expect(formatDate('2026-12-28')).toBe('2026.12.28')
    expect(formatDateLong('2026-12-28')).toBe('2026 оны 12-р сарын 28')
    expect(formatDate(null)).toBe('—')
  })
  it('computes monthly recurrence with month-end clamping', () => {
    expect(nextOccurrence('2026-01-31', 'monthly', 1, 31)).toBe('2026-02-28')
    expect(nextOccurrence('2026-02-28', 'monthly', 1, 31)).toBe('2026-03-31')
    expect(nextOccurrence('2028-01-31', 'monthly', 1, 31)).toBe('2028-02-29')
    expect(nextOccurrence('2026-12-15', 'monthly', 1, 15)).toBe('2027-01-15')
    expect(nextOccurrence('2026-12-28', 'weekly', 2)).toBe('2027-01-11')
    expect(nextOccurrence('2026-12-31', 'daily', 1)).toBe('2027-01-01')
    expect(nextOccurrence('2026-03-10', 'yearly', 1)).toBe('2027-03-10')
  })
  it('weeks start on Monday', () => {
    expect(weekRange(new Date(2026, 11, 28))).toEqual({ start: '2026-12-28', end: '2027-01-03' })
    expect(weekDays(new Date(2026, 11, 31))[0]).toBe('2026-12-28')
  })
})

describe('habit statistics', () => {
  const dates = ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-25', '2026-12-26', '2026-12-27']
  it('current streak survives until the day is over', () => {
    expect(currentStreak(dates, '2026-12-27')).toBe(3)
    expect(currentStreak(dates, '2026-12-28')).toBe(3) // today not checked yet
    expect(currentStreak(dates, '2026-12-29')).toBe(0)
    expect(currentStreak([...dates, '2026-12-28'], '2026-12-28')).toBe(4)
  })
  it('longest streak', () => {
    expect(longestStreak(dates)).toBe(3)
    expect(longestStreak([])).toBe(0)
    expect(longestStreak(['2026-12-31', '2027-01-01', '2027-01-02'])).toBe(3)
  })
  it('completion rate ignores days before the habit existed', () => {
    expect(completionRate(dates, '2026-12-20', '2026-12-27')).toBe(75)
    expect(completionRate(dates, '2026-12-01', '2026-12-27', '2026-12-25')).toBe(100)
  })
  it('builds a Monday-first month grid', () => {
    const g = monthGrid(2026, 11) // December 2026 starts on Tuesday
    expect(g[0][0]).toBeNull()
    expect(g[0][1]).toBe('2026-12-01')
    expect(g.flat().filter(Boolean)).toHaveLength(31)
  })
})

describe('csv', () => {
  it('quotes and neutralises formula injection', () => {
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)")
    expect(csvCell('+123')).toBe("'+123")
    expect(csvCell(-500)).toBe('-500')
    expect(csvCell(null)).toBe('')
  })
  it('adds a BOM and CRLF for Excel', () => {
    const csv = toCSV([{ a: 'Хоол', b: 1 }], [{ header: 'Нэр', value: (r) => r.a }, { header: 'Дүн', value: (r) => r.b }], true)
    expect(csv.startsWith('﻿Нэр,Дүн\r\nХоол,1\r\n')).toBe(true)
    expect(toCSV([], [{ header: 'x', value: () => 1 }])).toBe('x\n')
  })
})

describe('account totals', () => {
  const acc = (type: Account['type'], bal: number, currency = 'MNT') => ({ type, current_balance: bal, currency }) as Account
  it('separates assets, savings and liabilities', () => {
    const t = computeAccountTotals([acc('cash', 100), acc('bank', 1000), acc('savings', 500), acc('other_asset', 2000), acc('liability', -800), acc('bank', 50, 'USD')])
    expect(t).toEqual({ cashAndBank: 1100, savings: 500, otherAssets: 2000, totalAssets: 3600, totalLiabilities: 800, netWorth: 2800, excludedForeign: 1 })
  })
  it('counts an overdrawn asset account as debt', () => {
    const t = computeAccountTotals([acc('bank', -300), acc('cash', 100)])
    expect(t.totalLiabilities).toBe(300)
    expect(t.netWorth).toBe(-200)
  })
})

describe('savings projection', () => {
  it('estimates completion from the average saving rate', () => {
    const p = projectSavings({ target_amount: 1000, current_amount: 100, start_date: '2026-12-01', target_date: '2027-12-01' }, [{ entry_date: '2026-12-01', amount: 100 }], '2026-12-10')
    expect(p.progress).toBe(10)
    expect(p.remaining).toBe(900)
    expect(p.estimatedDate).toBe('2027-03-10') // 10/day → 90 more days
    expect(p.onTrack).toBe(true)
  })
  it('handles no history and completed goals', () => {
    expect(projectSavings({ target_amount: 1000, current_amount: 0, start_date: '2026-12-01', target_date: null }, [], '2026-12-10').estimatedDate).toBeNull()
    expect(projectSavings({ target_amount: 1000, current_amount: 1000, start_date: '2026-12-01', target_date: null }, [{ entry_date: '2026-12-02', amount: 1000 }], '2026-12-10')).toMatchObject({ remaining: 0, onTrack: true })
  })
})

describe('budget status', () => {
  it('flags warning and overspending', () => {
    expect(budgetStatus(500000, 200000, 80)).toMatchObject({ level: 'ok', remaining: 300000 })
    expect(budgetStatus(500000, 420000, 80).level).toBe('warning')
    expect(budgetStatus(500000, 550000, 80)).toMatchObject({ level: 'over', remaining: -50000 })
  })
})

describe('security helpers', () => {
  const jwt = (role: string) => `x.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.y`
  it('refuses service-role and secret keys in the browser', () => {
    expect(checkEnv('https://abc.supabase.co', jwt('anon')).ok).toBe(true)
    expect(checkEnv('https://abc.supabase.co', 'sb_publishable_123').ok).toBe(true)
    expect(checkEnv('https://abc.supabase.co', jwt('service_role')).ok).toBe(false)
    expect(checkEnv('https://abc.supabase.co', 'sb_secret_123').ok).toBe(false)
    expect(checkEnv('', '').problems).toHaveLength(2)
    expect(checkEnv('http://evil.example.com', 'k').ok).toBe(false)
  })
  it('strips PostgREST filter syntax from search input', () => {
    expect(sanitizeSearch('a,b),or(id.eq.1')).toBe('a b  or id.eq.1')
    expect(sanitizeSearch('хоол')).toBe('хоол')
  })
  it('password policy', () => {
    expect(passwordProblem('short1', 'short1')).toMatch(/10/)
    expect(passwordProblem('longpassword', 'longpassword')).toMatch(/тоо/)
    expect(passwordProblem('longpassword1', 'other')).toMatch(/таарахгүй/)
    expect(passwordProblem('longpassword1', 'longpassword1')).toBeNull()
  })
  it('checks backup files', () => {
    expect(checkBackup({ format: 'my-life-backup', version: 1, accounts: [] })).toBeNull()
    expect(checkBackup({ format: 'x' })).toMatch(/биш/)
    expect(checkBackup({ format: 'my-life-backup', version: 1, accounts: {} })).toMatch(/accounts/)
  })
})

describe('transaction validation', () => {
  const base = {
    type: 'expense', amount: '45,000', account_id: '11111111-1111-4111-8111-111111111111', destination_account_id: '', category_id: '',
    transaction_date: '2026-12-28', description: '  Хоол ', notes: '', recurring: false, frequency: 'monthly', interval_count: '1', end_date: '',
  } as const
  it('parses a valid expense', () => {
    const r = transactionSchema.safeParse(base)
    expect(r.success && r.data).toMatchObject({ amount: 45000, description: 'Хоол', notes: null, category_id: null })
  })
  it('rejects zero/negative amounts and incomplete transfers', () => {
    expect(transactionSchema.safeParse({ ...base, amount: '0' }).success).toBe(false)
    expect(transactionSchema.safeParse({ ...base, amount: '-5' }).success).toBe(false)
    expect(transactionSchema.safeParse({ ...base, type: 'transfer' }).success).toBe(false)
    expect(transactionSchema.safeParse({ ...base, type: 'transfer', destination_account_id: base.account_id }).success).toBe(false)
  })
})
