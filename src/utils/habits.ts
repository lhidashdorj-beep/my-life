import { addDays, parseISO } from 'date-fns'
import { toISODate } from './date'

function prevDay(iso: string): string {
  return toISODate(addDays(parseISO(iso), -1))
}

/**
 * Consecutive completed days ending today. If today is not checked yet the streak
 * is still alive when yesterday was completed (the day isn't over).
 */
export function currentStreak(dates: Iterable<string>, today: string): number {
  const set = new Set(dates)
  let day = set.has(today) ? today : prevDay(today)
  let n = 0
  while (set.has(day)) {
    n++
    day = prevDay(day)
  }
  return n
}

export function longestStreak(dates: Iterable<string>): number {
  const sorted = Array.from(new Set(dates)).sort()
  let best = 0
  let run = 0
  let prev: string | null = null
  for (const d of sorted) {
    run = prev !== null && prevDay(d) === prev ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

/** Percentage of days in [start, end] that are checked, ignoring days before `since`. */
export function completionRate(dates: Iterable<string>, start: string, end: string, since?: string): number {
  const set = new Set(dates)
  const from = since && since > start ? since : start
  if (from > end) return 0
  let total = 0
  let done = 0
  for (let d = from; d <= end; d = toISODate(addDays(parseISO(d), 1))) {
    total++
    if (set.has(d)) done++
  }
  return total ? (done / total) * 100 : 0
}

/** The 7 ISO dates of the week (Monday-first) containing `anchor`, shifted by `offsetWeeks`. */
export function weekDays(anchor: Date, offsetWeeks = 0): string[] {
  const d = addDays(anchor, offsetWeeks * 7)
  const dow = (d.getDay() + 6) % 7 // Monday = 0
  const monday = addDays(d, -dow)
  return Array.from({ length: 7 }, (_, i) => toISODate(addDays(monday, i)))
}

/** Calendar grid for a month: weeks of 7 ISO dates (Monday-first), null for padding days. */
export function monthGrid(year: number, month0: number): (string | null)[][] {
  const first = new Date(year, month0, 1)
  const daysInMonth = new Date(year, month0 + 1, 0).getDate()
  const pad = (first.getDay() + 6) % 7
  const cells: (string | null)[] = Array.from({ length: pad }, () => null)
  for (let day = 1; day <= daysInMonth; day++) cells.push(toISODate(new Date(year, month0, day)))
  while (cells.length % 7) cells.push(null)
  const weeks: (string | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return weeks
}
