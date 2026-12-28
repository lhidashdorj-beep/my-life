import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { formatMoney, formatPercent } from '@/utils/format'
import type { CategoryBreakdownRow } from '@/types/database'
import { MoneyTooltip } from './ChartTooltip'

const MAX_SLICES = 6

/**
 * Category share. Slices beyond the top 6 fold into "Бусад" (never generated hues).
 * The list beside the donut is the legend and the table view: name, amount, share.
 */
export function CategoryDonut({ rows, height = 220 }: { rows: CategoryBreakdownRow[]; height?: number }) {
  const total = rows.reduce((s, r) => s + r.total, 0)
  if (!rows.length || total === 0) {
    return <div className="flex items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground" style={{ height }}>Бүртгэл алга</div>
  }
  const top = rows.slice(0, MAX_SLICES)
  const rest = rows.slice(MAX_SLICES)
  const data = [
    ...top.map((r) => ({ name: r.category_name, value: r.total, color: r.color })),
    ...(rest.length ? [{ name: `Бусад (${rest.length})`, value: rest.reduce((s, r) => s + r.total, 0), color: '#94a3b8' }] : []),
  ]
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[minmax(0,180px)_1fr]">
      <div style={{ height: Math.min(height, 180) }} role="img" aria-label="Ангиллын харьцаа">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={1.5} stroke="#fff" strokeWidth={2} isAnimationActive={false}>
              {data.map((d) => <Cell key={d.name} fill={d.color} />)}
            </Pie>
            <Tooltip content={<MoneyTooltip />} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-1.5 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: d.color }} />
            <span className="min-w-0 flex-1 truncate">{d.name}</span>
            <span className="tabular-nums text-slate-900">{formatMoney(d.value)}</span>
            <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">{formatPercent((d.value / total) * 100)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
