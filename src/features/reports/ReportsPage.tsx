import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, Scale, ArrowDownCircle, ArrowUpCircle, Hash } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SimpleSelect } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { PageHeader } from '@/components/PageHeader'
import { StatCard } from '@/components/StatCard'
import { MonthPicker } from '@/components/MonthPicker'
import { ErrorState, ListSkeleton } from '@/components/LoadingState'
import { IncomeExpenseChart } from '@/components/charts/IncomeExpenseChart'
import { CategoryDonut } from '@/components/charts/CategoryDonut'
import { BudgetBar } from '@/features/budgets/BudgetBar'
import { useLookups } from '@/hooks/useReferenceData'
import { reportsApi, transactionsApi } from '@/services/finance'
import { savingsApi } from '@/services/budgets'
import { qk } from '@/lib/queryKeys'
import { errorMessage } from '@/lib/errors'
import { SAVINGS_ENTRY_LABELS, SAVINGS_STATUS_LABELS } from '@/lib/labels'
import { daysBetween, firstOfMonthISO, formatDate, formatMonthShort, fromISODate, monthRange, todayISO, yearRange } from '@/utils/date'
import { formatMoney, formatPercent } from '@/utils/format'
import { budgetStatus } from '@/utils/budget'
import { downloadText, toCSV } from '@/utils/csv'
import { transactionsCsv } from '@/features/finance/exportTransactions'
import type { CategoryBreakdownRow, SummaryRow } from '@/types/database'

type Mode = 'daily' | 'monthly' | 'annual' | 'custom'

function rangeFor(mode: Mode, day: string, month: string, year: number, from: string, to: string) {
  switch (mode) {
    case 'daily':
      return { start: day, end: day, group: 'day' as const, label: formatDate(day) }
    case 'monthly': {
      const r = monthRange(fromISODate(month))
      return { ...r, group: 'day' as const, label: `${month.slice(0, 7)}` }
    }
    case 'annual': {
      const r = yearRange(new Date(year, 0, 1))
      return { ...r, group: 'month' as const, label: `${year} он` }
    }
    case 'custom': {
      const ok = from && to && from <= to
      const start = ok ? from : to || from || todayISO()
      const end = ok ? to : start
      return { start, end, group: daysBetween(start, end) <= 62 ? ('day' as const) : ('month' as const), label: `${formatDate(start)}–${formatDate(end)}` }
    }
  }
}

function CategoryTable({ rows }: { rows: CategoryBreakdownRow[] }) {
  const total = rows.reduce((s, r) => s + r.total, 0)
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted-foreground">Бүртгэл алга</p>
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Ангилал</TableHead>
          <TableHead className="text-right">Гүйлгээ</TableHead>
          <TableHead className="text-right">Дүн</TableHead>
          <TableHead className="text-right">Хувь</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.category_id ?? 'none'}>
            <TableCell><span className="mr-2 inline-block size-2 rounded-full" style={{ backgroundColor: r.color }} />{r.category_name}</TableCell>
            <TableCell className="text-right tabular-nums">{r.tx_count}</TableCell>
            <TableCell className="text-right tabular-nums">{formatMoney(r.total)}</TableCell>
            <TableCell className="text-right tabular-nums text-muted-foreground">{formatPercent(total ? (r.total / total) * 100 : 0, 1)}</TableCell>
          </TableRow>
        ))}
        <TableRow className="font-semibold">
          <TableCell>Нийт</TableCell>
          <TableCell className="text-right tabular-nums">{rows.reduce((s, r) => s + r.tx_count, 0)}</TableCell>
          <TableCell className="text-right tabular-nums">{formatMoney(total)}</TableCell>
          <TableCell className="text-right">100%</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  )
}

function ExportButtons({ onCsv, onExcel }: { onCsv: () => void; onExcel: () => void }) {
  return (
    <div className="flex gap-2">
      <Button variant="outline" size="sm" onClick={onCsv}><Download /> CSV</Button>
      <Button variant="outline" size="sm" onClick={onExcel}><Download /> Excel CSV</Button>
    </div>
  )
}

export function ReportsPage() {  const lookups = useLookups()
  const [mode, setMode] = useState<Mode>('monthly')
  const [day, setDay] = useState(todayISO())
  const [month, setMonth] = useState(firstOfMonthISO(new Date()))
  const [year, setYear] = useState(new Date().getFullYear())
  const [from, setFrom] = useState(firstOfMonthISO(new Date()))
  const [to, setTo] = useState(todayISO())
  const [tab, setTab] = useState('summary')

  const range = rangeFor(mode, day, month, year, from, to)
  const budgetMonth = mode === 'monthly' ? month : firstOfMonthISO(fromISODate(range.end))

  const data = useQuery({
    queryKey: [...qk.reports, 'page', range.start, range.end, range.group],
    queryFn: async () => {
      const [summary, income, expense] = await Promise.all([
        reportsApi.summary(range.start, range.end, range.group),
        reportsApi.categories(range.start, range.end, 'income'),
        reportsApi.categories(range.start, range.end, 'expense'),
      ])
      return { summary, income, expense }
    },
  })
  const budgets = useQuery({ queryKey: [...qk.budgets, budgetMonth], queryFn: () => reportsApi.budgetProgress(budgetMonth), enabled: tab === 'budget' })
  const savings = useQuery({
    queryKey: [...qk.savings, 'report'],
    queryFn: async () => ({ goals: await savingsApi.list(), entries: await savingsApi.entries() }),
    enabled: tab === 'savings',
  })

  const totals = (data.data?.summary ?? []).reduce((a, r) => ({ income: a.income + r.income, expense: a.expense + r.expense, count: a.count + r.tx_count }), { income: 0, expense: 0, count: 0 })
  const labelOf = (p: string) => (range.group === 'month' ? formatMonthShort(p) : p.slice(5).replace('-', '.'))
  const fileTag = `${range.start}_${range.end}`

  function exportSummary(excel: boolean) {
    const rows = data.data?.summary ?? []
    downloadText(
      `tailan-niit-${fileTag}${excel ? '-excel' : ''}.csv`,
      toCSV<SummaryRow>(rows, [
        { header: range.group === 'month' ? 'Сар' : 'Өдөр', value: (r) => r.period },
        { header: 'Орлого', value: (r) => r.income },
        { header: 'Зарлага', value: (r) => r.expense },
        { header: 'Цэвэр', value: (r) => r.net },
        { header: 'Гүйлгээний тоо', value: (r) => r.tx_count },
      ], excel),
    )
  }

  function exportCategories(kind: 'income' | 'expense' | 'both', excel: boolean) {
    const inc = (data.data?.income ?? []).map((r) => ({ ...r, kind: 'Орлого' }))
    const exp = (data.data?.expense ?? []).map((r) => ({ ...r, kind: 'Зарлага' }))
    const rows = kind === 'income' ? inc : kind === 'expense' ? exp : [...inc, ...exp]
    downloadText(
      `tailan-angilal-${kind}-${fileTag}${excel ? '-excel' : ''}.csv`,
      toCSV(rows, [
        { header: 'Төрөл', value: (r) => r.kind },
        { header: 'Ангилал', value: (r) => r.category_name },
        { header: 'Гүйлгээний тоо', value: (r) => r.tx_count },
        { header: 'Дүн', value: (r) => r.total },
      ], excel),
    )
  }

  async function exportTransactions(type: 'income' | 'expense' | undefined, excel: boolean) {
    try {
      const rows = await transactionsApi.all({ type, dateFrom: range.start, dateTo: range.end })
      downloadText(`guilgee-${type ?? 'buh'}-${fileTag}${excel ? '-excel' : ''}.csv`, transactionsCsv(rows, lookups.accountById, lookups.categoryById, excel))
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  function exportBudgets(excel: boolean) {
    downloadText(
      `tailan-tosov-${budgetMonth.slice(0, 7)}${excel ? '-excel' : ''}.csv`,
      toCSV(budgets.data ?? [], [
        { header: 'Ангилал', value: (r) => r.category_name },
        { header: 'Төсөв', value: (r) => r.amount },
        { header: 'Зарцуулсан', value: (r) => r.spent },
        { header: 'Үлдэгдэл', value: (r) => r.amount - r.spent },
        { header: 'Хувь', value: (r) => Math.round(budgetStatus(r.amount, r.spent, r.alert_threshold).percent * 10) / 10 },
      ], excel),
    )
  }

  function exportSavings(excel: boolean) {
    const goals = savings.data?.goals ?? []
    const byId = new Map(goals.map((g) => [g.id, g]))
    const entries = (savings.data?.entries ?? []).filter((e) => e.entry_date >= range.start && e.entry_date <= range.end)
    downloadText(
      `tailan-hurimtlal-${fileTag}${excel ? '-excel' : ''}.csv`,
      toCSV(entries, [
        { header: 'Огноо', value: (e) => e.entry_date },
        { header: 'Зорилго', value: (e) => byId.get(e.goal_id)?.name },
        { header: 'Төрөл', value: (e) => SAVINGS_ENTRY_LABELS[e.entry_type] },
        { header: 'Дүн', value: (e) => e.amount },
        { header: 'Тэмдэглэл', value: (e) => e.note },
      ], excel),
    )
  }


  const savingsEntriesInRange = (savings.data?.entries ?? []).filter((e) => e.entry_date >= range.start && e.entry_date <= range.end)

  return (
    <>
      <PageHeader title="Тайлан" description="Өдөр, сар, жилийн санхүүгийн тайлан. Шилжүүлэг орлого/зарлагад тооцогдохгүй." />

      <Card className="mb-6 py-4">
        <CardContent className="flex flex-col gap-3 md:flex-row md:items-center">
          <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
            <TabsList>
              <TabsTrigger value="daily">Өдөр</TabsTrigger>
              <TabsTrigger value="monthly">Сар</TabsTrigger>
              <TabsTrigger value="annual">Жил</TabsTrigger>
              <TabsTrigger value="custom">Муж</TabsTrigger>
            </TabsList>
          </Tabs>
          {mode === 'daily' && <Input type="date" className="w-44" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Өдөр" />}
          {mode === 'monthly' && <MonthPicker value={month} onChange={setMonth} />}
          {mode === 'annual' && (
            <SimpleSelect
              className="w-32"
              value={String(year)}
              onValueChange={(v) => setYear(Number(v))}
              options={Array.from({ length: 11 }, (_, i) => new Date().getFullYear() - 8 + i).map((y) => ({ value: String(y), label: `${y} он` }))}
            />
          )}
          {mode === 'custom' && (
            <div className="flex items-center gap-2">
              <Input type="date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Эхлэх" />
              <span className="text-muted-foreground">—</span>
              <Input type="date" className="w-40" value={to} min={from} onChange={(e) => setTo(e.target.value)} aria-label="Дуусах" />
            </div>
          )}
          <span className="text-sm text-muted-foreground md:ml-auto">{formatDate(range.start)} – {formatDate(range.end)}</span>
        </CardContent>
      </Card>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Орлого" value={formatMoney(totals.income)} icon={ArrowDownCircle} tone="income" loading={data.isLoading} />
        <StatCard label="Зарлага" value={formatMoney(totals.expense)} icon={ArrowUpCircle} tone="expense" loading={data.isLoading} />
        <StatCard label="Цэвэр урсгал" value={formatMoney(totals.income - totals.expense)} icon={Scale} tone={totals.income - totals.expense < 0 ? 'expense' : 'income'} loading={data.isLoading} hint={totals.income ? `Хадгалсан хувь: ${formatPercent(((totals.income - totals.expense) / totals.income) * 100)}` : undefined} />
        <StatCard label="Гүйлгээний тоо" value={totals.count} icon={Hash} tone="neutral" loading={data.isLoading} hint="Орлого ба зарлага" />
      </div>

      {data.error ? (
        <ErrorState error={data.error} onRetry={() => void data.refetch()} />
      ) : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="summary">Ерөнхий</TabsTrigger>
            <TabsTrigger value="income">Орлого</TabsTrigger>
            <TabsTrigger value="expense">Зарлага</TabsTrigger>
            <TabsTrigger value="category">Ангилал</TabsTrigger>
            <TabsTrigger value="savings">Хуримтлал</TabsTrigger>
            <TabsTrigger value="budget">Төсөв</TabsTrigger>
          </TabsList>

          <TabsContent value="summary">
            <Card>
              <CardHeader>
                <CardTitle>{range.group === 'month' ? 'Сараар' : 'Өдрөөр'}</CardTitle>
                <div className="flex flex-wrap gap-2">
                  <ExportButtons onCsv={() => exportSummary(false)} onExcel={() => exportSummary(true)} />
                  <Button variant="outline" size="sm" onClick={() => void exportTransactions(undefined, true)}><Download /> Бүх гүйлгээ</Button>
                </div>
              </CardHeader>
              <CardContent>{data.isLoading ? <ListSkeleton rows={5} /> : <IncomeExpenseChart rows={data.data!.summary} labelOf={labelOf} height={300} />}</CardContent>
            </Card>
          </TabsContent>

          {(['income', 'expense'] as const).map((kind) => (
            <TabsContent key={kind} value={kind}>
              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader><CardTitle>{kind === 'income' ? 'Орлого ангиллаар' : 'Зарлага ангиллаар'}</CardTitle></CardHeader>
                  <CardContent>{data.isLoading ? <ListSkeleton rows={4} /> : <CategoryDonut rows={data.data![kind]} />}</CardContent>
                </Card>
                <Card>
                  <CardHeader>
                    <CardTitle>Дэлгэрэнгүй</CardTitle>
                    <div className="flex flex-wrap gap-2">
                      <ExportButtons onCsv={() => exportCategories(kind, false)} onExcel={() => exportCategories(kind, true)} />
                      <Button variant="outline" size="sm" onClick={() => void exportTransactions(kind, true)}><Download /> Гүйлгээнүүд</Button>
                    </div>
                  </CardHeader>
                  <CardContent>{data.isLoading ? <ListSkeleton rows={4} /> : <CategoryTable rows={data.data![kind]} />}</CardContent>
                </Card>
              </div>
            </TabsContent>
          ))}

          <TabsContent value="category">
            <Card>
              <CardHeader>
                <CardTitle>Ангиллын тайлан</CardTitle>
                <ExportButtons onCsv={() => exportCategories('both', false)} onExcel={() => exportCategories('both', true)} />
              </CardHeader>
              <CardContent className="grid gap-6 lg:grid-cols-2">
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-income">Орлого</h3>
                  <CategoryTable rows={data.data?.income ?? []} />
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-expense">Зарлага</h3>
                  <CategoryTable rows={data.data?.expense ?? []} />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="savings">
            <Card>
              <CardHeader>
                <CardTitle>Хуримтлалын тайлан</CardTitle>
                <ExportButtons onCsv={() => exportSavings(false)} onExcel={() => exportSavings(true)} />
              </CardHeader>
              <CardContent>
                {savings.isLoading ? <ListSkeleton rows={4} /> : savings.error ? <ErrorState error={savings.error} /> : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Зорилго</TableHead>
                        <TableHead>Төлөв</TableHead>
                        <TableHead className="text-right">Энэ хугацаанд</TableHead>
                        <TableHead className="text-right">Нийт хуримтлал</TableHead>
                        <TableHead className="text-right">Зорилт</TableHead>
                        <TableHead className="text-right">Явц</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(savings.data?.goals ?? []).map((g) => {
                        const inRange = savingsEntriesInRange.filter((e) => e.goal_id === g.id).reduce((s, e) => s + Number(e.amount), 0)
                        return (
                          <TableRow key={g.id}>
                            <TableCell className="font-medium">{g.name}</TableCell>
                            <TableCell className="text-muted-foreground">{SAVINGS_STATUS_LABELS[g.status]}</TableCell>
                            <TableCell className={`text-right tabular-nums ${inRange < 0 ? 'text-expense' : ''}`}>{formatMoney(inRange)}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatMoney(g.current_amount)}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatMoney(g.target_amount)}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatPercent((Number(g.current_amount) / Number(g.target_amount)) * 100)}</TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="budget">
            <Card>
              <CardHeader>
                <CardTitle>Төсвийн тайлан — {budgetMonth.slice(0, 7)}</CardTitle>
                <ExportButtons onCsv={() => exportBudgets(false)} onExcel={() => exportBudgets(true)} />
              </CardHeader>
              <CardContent className="grid gap-5 md:grid-cols-2">
                {budgets.isLoading ? <ListSkeleton rows={3} /> : !budgets.data?.length ? <p className="text-sm text-muted-foreground">Энэ сард төсөв алга.</p> : budgets.data.map((b) => <BudgetBar key={b.budget_id} row={b} />)}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </>
  )
}
