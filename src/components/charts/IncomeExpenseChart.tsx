import { useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BarChart3, Table2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatCompact, formatMoney } from '@/utils/format'
import type { SummaryRow } from '@/types/database'
import { Legend, MoneyTooltip } from './ChartTooltip'
import { CHART_COLORS } from './chartColors'

/** Grouped income/expense bars with a net line on the same (money) axis, plus a table view. */
export function IncomeExpenseChart({ rows, labelOf, height = 280 }: { rows: SummaryRow[]; labelOf: (period: string) => string; height?: number }) {
  const [asTable, setAsTable] = useState(false)
  const data = rows.map((r) => ({ ...r, label: labelOf(r.period) }))
  const empty = rows.every((r) => r.income === 0 && r.expense === 0)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Legend
          items={[
            { label: 'Орлого', color: CHART_COLORS.income },
            { label: 'Зарлага', color: CHART_COLORS.expense },
            { label: 'Цэвэр урсгал', color: CHART_COLORS.net, line: true },
          ]}
        />
        <Button variant="ghost" size="sm" onClick={() => setAsTable((t) => !t)} aria-pressed={asTable}>
          {asTable ? <BarChart3 /> : <Table2 />} {asTable ? 'График' : 'Хүснэгт'}
        </Button>
      </div>
      {asTable ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Хугацаа</TableHead>
              <TableHead className="text-right">Орлого</TableHead>
              <TableHead className="text-right">Зарлага</TableHead>
              <TableHead className="text-right">Цэвэр</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((r) => (
              <TableRow key={r.period}>
                <TableCell>{r.label}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(r.income)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(r.expense)}</TableCell>
                <TableCell className={`text-right font-medium tabular-nums ${r.net < 0 ? 'text-expense' : 'text-income'}`}>{formatMoney(r.net)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : empty ? (
        <div className="flex items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground" style={{ height }}>
          Энэ хугацаанд орлого, зарлага бүртгэгдээгүй байна
        </div>
      ) : (
        <div style={{ height }} role="img" aria-label="Орлого ба зарлагын график">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2} barCategoryGap="28%">
              <CartesianGrid vertical={false} stroke={CHART_COLORS.grid} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: CHART_COLORS.axis }} />
              <YAxis tickFormatter={(v: number) => formatCompact(v)} tickLine={false} axisLine={false} width={64} tick={{ fontSize: 12, fill: CHART_COLORS.axis }} />
              <Tooltip content={<MoneyTooltip />} cursor={{ fill: 'rgba(148,163,184,0.12)' }} />
              <Bar dataKey="income" name="Орлого" fill={CHART_COLORS.income} radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Bar dataKey="expense" name="Зарлага" fill={CHART_COLORS.expense} radius={[4, 4, 0, 0]} maxBarSize={28} />
              <Line dataKey="net" name="Цэвэр урсгал" type="monotone" stroke={CHART_COLORS.net} strokeWidth={2} dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} activeDot={{ r: 5 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}
