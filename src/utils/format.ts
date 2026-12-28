const CURRENCY_SYMBOLS: Record<string, string> = { MNT: '₮', USD: '$', EUR: '€', CNY: '¥', RUB: '₽', KRW: '₩', JPY: '¥' }

/** Round half away from zero to 2 decimals, avoiding binary float artefacts. */
export function round2(n: number): number {
  return Math.sign(n) * Math.round((Math.abs(n) + Number.EPSILON) * 100) / 100
}

/** 1234567.5 → "1,234,567.5"; integers have no decimals. */
export function formatNumber(n: number | null | undefined, maxFractionDigits = 2): string {
  const v = round2(Number(n ?? 0))
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFractionDigits,
  }).format(v)
}

/** 500000 → "500,000₮", -1200 → "-1,200₮". Mongolian convention: symbol after the amount. */
export function formatMoney(n: number | null | undefined, currency = 'MNT'): string {
  const v = round2(Number(n ?? 0))
  const sym = CURRENCY_SYMBOLS[currency] ?? ` ${currency}`
  const sign = v < 0 ? '-' : ''
  return `${sign}${formatNumber(Math.abs(v))}${sym}`
}

/** Compact for chart axes: 1_500_000 → "1.5сая", 25_000 → "25мянга". */
export function formatCompact(n: number): string {
  const a = Math.abs(n)
  const s = n < 0 ? '-' : ''
  if (a >= 1_000_000_000) return `${s}${formatNumber(a / 1_000_000_000, 1)}тэрбум`
  if (a >= 1_000_000) return `${s}${formatNumber(a / 1_000_000, 1)}сая`
  if (a >= 1_000) return `${s}${formatNumber(a / 1_000, 0)}мянга`
  return `${s}${formatNumber(a, 0)}`
}

export function formatPercent(n: number, digits = 0): string {
  return `${Number.isFinite(n) ? n.toFixed(digits) : '0'}%`
}

/** Parse user-typed amounts: "1 234 567,50" / "1,234,567.50" / "500000". Returns NaN on garbage. */
export function parseAmount(input: string): number {
  const s = input.trim().replace(/[\s₮]/g, '')
  if (!s) return NaN
  let normalized = s
  // If both separators present, the last one is the decimal separator.
  const lastComma = s.lastIndexOf(',')
  const lastDot = s.lastIndexOf('.')
  if (lastComma > -1 && lastDot > -1) {
    normalized = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  } else if (lastComma > -1) {
    // "1,234,567" (grouping) vs "12,5" (decimal)
    normalized = /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.')
  }
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return NaN
  return Number(normalized)
}

export function clampPercent(n: number): number {
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(100, n))
}
