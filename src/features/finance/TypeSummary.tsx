import { useQuery } from '@tanstack/react-query'
import { subMonths } from 'date-fns'
import { ArrowDownCircle, ArrowUpCircle, CalendarDays, TrendingUp } from 'lucide-react'
import { StatCard } from '@/components/StatCard'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { reportsApi } from '@/services/finance'
import { qk } from '@/lib/queryKeys'
import { formatMoney, formatPercent } from '@/utils/format'
import { monthRange, yearRange } from '@/utils/date'

/** Header stats for the Income / Expense pages, from real aggregates. */
export function TypeSummary({ type }: { type: 'income' | 'expense' }) {
  const now = new Date()
  const m = monthRange(now)
  const prev = monthRange(subMonths(now, 1))
  const y = yearRange(now)

  const summary = useQuery({
    queryKey: [...qk.reports, 'type-summary', type, m.start],
    queryFn: async () => {
      const [cur, last, year, cats] = await Promise.all([
        reportsApi.summary(m.start, m.end, 'month'),
        reportsApi.summary(prev.start, prev.end, 'month'),
        reportsApi.summary(y.start, y.end, 'year'),
        reportsApi.categories(m.start, m.end, type),
      ])
      return { cur: cur[0]?.[type] ?? 0, last: last[0]?.[type] ?? 0, year: year[0]?.[type] ?? 0, cats }
    },
  })

  const d = summary.data
  const change = d && d.last > 0 ? ((d.cur - d.last) / d.last) * 100 : null
  const Icon = type === 'income' ? ArrowDownCircle : ArrowUpCircle
  const tone = type === 'income' ? 'income' : 'expense'
  const total = d?.cats.reduce((s, c) => s + c.total, 0) ?? 0

  return (
    <div className="mb-6 grid gap-4 lg:grid-cols-3">
      <div className="grid gap-4 sm:grid-cols-3 lg:col-span-2 lg:grid-cols-3">
        <StatCard label="Энэ сар" value={formatMoney(d?.cur)} icon={Icon} tone={tone} loading={summary.isLoading} />
        <StatCard
          label="Өмнөх сар"
          value={formatMoney(d?.last)}
          icon={CalendarDays}
          tone="neutral"
          loading={summary.isLoading}
          hint={change !== null ? `Энэ сар ${change >= 0 ? '+' : ''}${formatPercent(change)}` : undefined}
        />
        <StatCard label="Энэ жил" value={formatMoney(d?.year)} icon={TrendingUp} tone="default" loading={summary.isLoading} />
      </div>
      <Card className="gap-3 py-4">
        <CardHeader>
          <CardTitle className="text-sm">Энэ сарын ангиллаар</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {!d?.cats.length ? (
            <p className="text-sm text-muted-foreground">Энэ сард бүртгэл алга.</p>
          ) : (
            d.cats.slice(0, 4).map((c) => (
              <div key={c.category_id ?? 'none'} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="truncate">{c.category_name}</span>
                  <span className="tabular-nums text-muted-foreground">{formatMoney(c.total)}</span>
                </div>
                <Progress value={total ? (c.total / total) * 100 : 0} className="h-1.5" indicatorClassName="bg-[var(--bar)]" style={{ ['--bar' as string]: c.color }} />
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  )
}
