import { formatMoney } from '@/utils/format'

interface TooltipEntry {
  name?: string | number
  value?: number | string | (number | string)[]
  color?: string
  dataKey?: string | number
  payload?: Record<string, unknown>
}

/** Shared tooltip: text stays in text inks; a colour swatch carries identity. */
export function MoneyTooltip({ active, payload, label, labelFormatter }: { active?: boolean; payload?: TooltipEntry[]; label?: string | number; labelFormatter?: (l: string) => string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border bg-white px-3 py-2 text-xs shadow-lg">
      {label !== undefined && <div className="mb-1 font-medium text-slate-900">{labelFormatter ? labelFormatter(String(label)) : label}</div>}
      <div className="space-y-0.5">
        {payload.map((p) => (
          <div key={String(p.dataKey ?? p.name)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600">
              <span className="size-2 rounded-sm" style={{ backgroundColor: p.color }} />
              {p.name}
            </span>
            <span className="font-medium text-slate-900 tabular-nums">{formatMoney(Number(p.value))}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Legend({ items }: { items: { label: string; color: string; line?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-slate-600">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          {i.line ? <span className="h-0.5 w-3 rounded" style={{ backgroundColor: i.color }} /> : <span className="size-2.5 rounded-sm" style={{ backgroundColor: i.color }} />}
          {i.label}
        </span>
      ))}
    </div>
  )
}
