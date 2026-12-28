export interface CsvColumn<T> {
  header: string
  value: (row: T) => string | number | null | undefined
}

/** Quote a CSV cell and neutralise spreadsheet formula injection for text cells. */
export function csvCell(v: string | number | null | undefined): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : ''
  let s = String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  if (/[",\n\r;]/.test(s)) s = `"${s.replace(/"/g, '""')}"`
  return s
}

/**
 * Build CSV text. With excel=true the file starts with a UTF-8 BOM so Excel
 * shows Cyrillic correctly, and uses CRLF line endings.
 */
export function toCSV<T>(rows: T[], columns: CsvColumn<T>[], excel = false): string {
  const eol = excel ? '\r\n' : '\n'
  const lines = [columns.map((c) => csvCell(c.header)).join(',')]
  for (const r of rows) lines.push(columns.map((c) => csvCell(c.value(r))).join(','))
  return (excel ? '﻿' : '') + lines.join(eol) + eol
}

export function downloadText(filename: string, text: string, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([text], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
