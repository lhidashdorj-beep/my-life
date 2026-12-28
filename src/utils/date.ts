import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from 'date-fns'
import { mn } from 'date-fns/locale'

export const MONTHS_MN = [
  '1-р сар', '2-р сар', '3-р сар', '4-р сар', '5-р сар', '6-р сар',
  '7-р сар', '8-р сар', '9-р сар', '10-р сар', '11-р сар', '12-р сар',
]
export const WEEKDAYS_MN_SHORT = ['Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя', 'Ня'] // Monday-first
export const WEEKDAYS_MN = ['Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба', 'Ням']

/** Local calendar date as YYYY-MM-DD (never UTC-shifted). */
export function toISODate(d: Date): string {
  return format(d, 'yyyy-MM-dd')
}

export function todayISO(): string {
  return toISODate(new Date())
}

/** Parse a YYYY-MM-DD string as a local date. */
export function fromISODate(s: string): Date {
  return parseISO(s)
}

/** "2026.12.28" */
export function formatDate(s: string | Date | null | undefined): string {
  if (!s) return '—'
  const d = typeof s === 'string' ? parseISO(s) : s
  if (Number.isNaN(d.getTime())) return '—'
  return format(d, 'yyyy.MM.dd')
}

/** "2026 оны 12-р сарын 28" */
export function formatDateLong(s: string | Date): string {
  const d = typeof s === 'string' ? parseISO(s) : s
  return `${d.getFullYear()} оны ${d.getMonth() + 1}-р сарын ${d.getDate()}`
}

/** "2026.12.28 14:05" */
export function formatDateTime(s: string | Date | null | undefined): string {
  if (!s) return '—'
  const d = typeof s === 'string' ? parseISO(s) : s
  return format(d, 'yyyy.MM.dd HH:mm')
}

/** "2026 оны 12-р сар" */
export function formatMonthLong(s: string | Date): string {
  const d = typeof s === 'string' ? parseISO(s) : s
  return `${d.getFullYear()} оны ${MONTHS_MN[d.getMonth()]}`
}

/** "12-р сар" short label for charts. */
export function formatMonthShort(s: string | Date): string {
  const d = typeof s === 'string' ? parseISO(s) : s
  return MONTHS_MN[d.getMonth()]
}

export function weekdayLong(d: Date): string {
  return format(d, 'EEEE', { locale: mn })
}

export function monthRange(d: Date): { start: string; end: string } {
  return { start: toISODate(startOfMonth(d)), end: toISODate(endOfMonth(d)) }
}

export function weekRange(d: Date): { start: string; end: string } {
  return {
    start: toISODate(startOfWeek(d, { weekStartsOn: 1 })),
    end: toISODate(endOfWeek(d, { weekStartsOn: 1 })),
  }
}

export function yearRange(d: Date): { start: string; end: string } {
  return { start: toISODate(startOfYear(d)), end: toISODate(endOfYear(d)) }
}

export function firstOfMonthISO(d: Date): string {
  return toISODate(startOfMonth(d))
}

export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly'

/** Next occurrence for recurring schedules. Monthly keeps the anchor day, clamped to month end (Jan 31 → Feb 28 → Mar 31). */
export function nextOccurrence(current: string, frequency: Frequency, interval = 1, anchorDay?: number): string {
  const d = parseISO(current)
  switch (frequency) {
    case 'daily':
      return toISODate(addDays(d, interval))
    case 'weekly':
      return toISODate(addWeeks(d, interval))
    case 'monthly': {
      const next = addMonths(startOfMonth(d), interval)
      const day = Math.min(anchorDay ?? d.getDate(), endOfMonth(next).getDate())
      return toISODate(new Date(next.getFullYear(), next.getMonth(), day))
    }
    case 'yearly':
      return toISODate(addYears(d, interval))
  }
}

export function daysBetween(a: string, b: string): number {
  const ms = parseISO(b).getTime() - parseISO(a).getTime()
  return Math.round(ms / 86_400_000)
}
