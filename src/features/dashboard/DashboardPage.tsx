import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { subMonths } from 'date-fns'
import { ArrowDownCircle, ArrowRight, ArrowUpCircle, Check, CreditCard, Landmark, PiggyBank, Scale, Target, TrendingUp, Wallet } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { StatCard } from '@/components/StatCard'
import { Money } from '@/components/Money'
import { ErrorState, ListSkeleton } from '@/components/LoadingState'
import { IncomeExpenseChart } from '@/components/charts/IncomeExpenseChart'
import { CategoryDonut } from '@/components/charts/CategoryDonut'
import { useAccounts, useLookups } from '@/hooks/useReferenceData'
import { reportsApi, transactionsApi } from '@/services/finance'
import { goalsApi, tasksApi } from '@/services/planner'
import { useSavingsData } from '@/features/savings/useSavingsData'
import { useHabitsData, useToggleHabit } from '@/features/habits/useHabitsData'
import { BudgetBar } from '@/features/budgets/BudgetBar'
import { useAuth } from '@/features/auth/authContext'
import { qk } from '@/lib/queryKeys'
import { GOAL_PERIOD_LABELS, PRIORITY_LABELS } from '@/lib/labels'
import { computeAccountTotals } from '@/utils/finance'
import { formatMoney, formatPercent } from '@/utils/format'
import { firstOfMonthISO, formatDate, formatDateLong, formatMonthShort, monthRange, todayISO, weekdayLong } from '@/utils/date'
import { cn } from '@/lib/utils'

function WidgetHeader({ title, to }: { title: string; to: string }) {
  return (
    <CardHeader className="items-center">
      <CardTitle>{title}</CardTitle>
      <Button variant="ghost" size="sm" asChild>
        <Link to={to}>Бүгд <ArrowRight /></Link>
      </Button>
    </CardHeader>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-4 text-center text-sm text-muted-foreground">{children}</p>
}

export function DashboardPage() {
  const { user } = useAuth()
  const now = new Date()
  const today = todayISO()
  const month = monthRange(now)
  const sixStart = firstOfMonthISO(subMonths(now, 5))

  const accounts = useAccounts()
  const lookups = useLookups()
  const savings = useSavingsData()
  const habits = useHabitsData()
  const toggleHabit = useToggleHabit()

  const finance = useQuery({
    queryKey: [...qk.reports, 'dashboard', month.start],
    queryFn: async () => {
      const [six, cats] = await Promise.all([reportsApi.summary(sixStart, month.end, 'month'), reportsApi.categories(month.start, month.end, 'expense')])
      return { six, cats }
    },
  })
  const recent = useQuery({ queryKey: [...qk.transactions, 'recent'], queryFn: () => transactionsApi.recent(6) })
  const budgets = useQuery({ queryKey: [...qk.budgets, month.start], queryFn: () => reportsApi.budgetProgress(month.start) })
  const tasks = useQuery({ queryKey: [...qk.tasks, 'upcoming'], queryFn: () => tasksApi.upcoming(6) })
  const goals = useQuery({ queryKey: [...qk.goals, 'list'], queryFn: goalsApi.list })

  const totals = computeAccountTotals(accounts.data ?? [])
  const current = finance.data?.six.at(-1)
  const activeSavings = (savings.data?.goals ?? []).filter((g) => g.status !== 'archived')
  const saved = activeSavings.reduce((s, g) => s + Number(g.current_amount), 0)
  const target = activeSavings.reduce((s, g) => s + Number(g.target_amount), 0)
  const activeHabits = (habits.data?.habits ?? []).filter((h) => !h.is_archived)
  const activeGoals = (goals.data ?? []).filter((g) => g.status === 'in_progress' || g.status === 'not_started').slice(0, 4)
  const name = user?.user_metadata?.full_name as string | undefined

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Сайн байна уу{name ? `, ${name}` : ''}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{formatDateLong(now)}, {weekdayLong(now)}</p>
      </div>

      {accounts.error && <div className="mb-4"><ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} /></div>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Нийт хөрөнгө" value={formatMoney(totals.totalAssets)} icon={Wallet} loading={accounts.isLoading} hint={`Цэвэр хөрөнгө: ${formatMoney(totals.netWorth)}`} />
        <StatCard label="Нийт дансны үлдэгдэл" value={formatMoney(totals.cashAndBank)} icon={Landmark} tone="neutral" loading={accounts.isLoading} hint="Бэлэн мөнгө ба банкны данс" />
        <StatCard label="Нийт хадгаламж" value={formatMoney(totals.savings)} icon={PiggyBank} tone="income" loading={accounts.isLoading} hint="Хадгаламжийн данснууд" />
        <StatCard label="Нийт өр төлбөр" value={formatMoney(totals.totalLiabilities)} icon={CreditCard} tone="expense" loading={accounts.isLoading} />
        <StatCard label="Энэ сарын орлого" value={formatMoney(current?.income)} icon={ArrowDownCircle} tone="income" loading={finance.isLoading} valueClassName="text-income" />
        <StatCard label="Энэ сарын зарлага" value={formatMoney(current?.expense)} icon={ArrowUpCircle} tone="expense" loading={finance.isLoading} valueClassName="text-expense" />
        <StatCard
          label="Цэвэр мөнгөн урсгал"
          value={<Money value={current?.net ?? 0} colored signed />}
          icon={Scale}
          tone={(current?.net ?? 0) < 0 ? 'expense' : 'income'}
          loading={finance.isLoading}
          hint="Орлого − зарлага (шилжүүлэг ороогүй)"
        />
        <StatCard
          label="Хуримтлалын зорилгын явц"
          value={formatPercent(target ? (saved / target) * 100 : 0)}
          icon={Target}
          loading={savings.isLoading}
          hint={target ? `${formatMoney(saved)} / ${formatMoney(target)}` : 'Зорилго алга'}
        />
      </div>
      {totals.excludedForeign > 0 && <p className="mt-2 text-xs text-muted-foreground">{totals.excludedForeign} гадаад валютын данс нийт дүнд ороогүй.</p>}

      <div className="mt-6 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader><CardTitle>Сүүлийн 6 сарын орлого ба зарлага</CardTitle></CardHeader>
          <CardContent>
            {finance.isLoading ? <ListSkeleton rows={4} /> : finance.error ? <ErrorState error={finance.error} onRetry={() => void finance.refetch()} /> : <IncomeExpenseChart rows={finance.data!.six} labelOf={formatMonthShort} />}
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Энэ сарын зарлага ангиллаар</CardTitle></CardHeader>
          <CardContent>{finance.isLoading ? <ListSkeleton rows={4} /> : <CategoryDonut rows={finance.data?.cats ?? []} />}</CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <WidgetHeader title="Сүүлийн гүйлгээ" to="/transactions" />
          <CardContent>
            {recent.isLoading ? <ListSkeleton rows={4} /> : !recent.data?.length ? <Empty>Гүйлгээ алга</Empty> : (
              <ul className="divide-y">
                {recent.data.map((t) => {
                  const acc = lookups.accountById.get(t.account_id)
                  const label = t.type === 'transfer'
                    ? `${acc?.name ?? ''} → ${t.destination_account_id ? lookups.accountById.get(t.destination_account_id)?.name ?? '' : ''}`
                    : t.category_id ? lookups.categoryById.get(t.category_id)?.name ?? 'Ангилалгүй' : 'Ангилалгүй'
                  return (
                    <li key={t.id} className="flex items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">{t.description || label}</div>
                        <div className="truncate text-xs text-muted-foreground">{formatDate(t.transaction_date)} · {label}</div>
                      </div>
                      <Money value={t.amount} type={t.type} signed currency={acc?.currency} className="text-sm font-medium" />
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <WidgetHeader title="Сарын төсөв" to="/budgets" />
          <CardContent className="space-y-4">
            {budgets.isLoading ? <ListSkeleton rows={3} /> : !budgets.data?.length ? <Empty>Энэ сард төсөв тогтоогоогүй</Empty> : budgets.data.slice(0, 5).map((b) => <BudgetBar key={b.budget_id} row={b} compact />)}
          </CardContent>
        </Card>

        <Card>
          <WidgetHeader title="Хуримтлалын явц" to="/savings" />
          <CardContent className="space-y-3">
            {savings.isLoading ? <ListSkeleton rows={3} /> : !activeSavings.length ? <Empty>Хуримтлалын зорилго алга</Empty> : activeSavings.slice(0, 5).map((g) => {
              const pct = Number(g.target_amount) ? (Number(g.current_amount) / Number(g.target_amount)) * 100 : 0
              return (
                <div key={g.id} className="space-y-1">
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="truncate">{g.name}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{formatMoney(g.current_amount)} / {formatMoney(g.target_amount)}</span>
                  </div>
                  <Progress value={pct} indicatorClassName="bg-[var(--bar)]" style={{ ['--bar' as string]: g.color }} />
                </div>
              )
            })}
          </CardContent>
        </Card>

        <Card>
          <WidgetHeader title="Өнөөдрийн дадал" to="/habits" />
          <CardContent>
            {habits.isLoading ? <ListSkeleton rows={3} /> : !activeHabits.length ? <Empty>Дадал алга</Empty> : (
              <ul className="space-y-1.5">
                {activeHabits.map((h) => {
                  const done = habits.data?.byHabit.get(h.id)?.has(today) ?? false
                  return (
                    <li key={h.id}>
                      <button
                        type="button"
                        onClick={() => toggleHabit.mutate({ habitId: h.id, date: today, done })}
                        className={cn('flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition hover:bg-muted', done && 'bg-income/5')}
                        aria-pressed={done}
                      >
                        <span className={cn('flex size-5 items-center justify-center rounded-full border-2')} style={{ borderColor: h.color, backgroundColor: done ? h.color : undefined }}>
                          {done && <Check className="size-3 text-white" strokeWidth={3} />}
                        </span>
                        <span className={cn('flex-1 truncate', done && 'text-muted-foreground line-through')}>{h.name}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <WidgetHeader title="Удахгүй хийх ажил" to="/planner" />
          <CardContent>
            {tasks.isLoading ? <ListSkeleton rows={3} /> : !tasks.data?.length ? <Empty>Хийх ажил алга</Empty> : (
              <ul className="divide-y">
                {tasks.data.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{t.title}</span>
                    <Badge variant={t.priority === 'high' ? 'destructive' : t.priority === 'medium' ? 'warning' : 'secondary'}>{PRIORITY_LABELS[t.priority]}</Badge>
                    <span className={cn('w-20 text-right text-xs tabular-nums', t.due_date && t.due_date < today ? 'text-expense' : 'text-muted-foreground')}>{t.due_date ? formatDate(t.due_date) : '—'}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <WidgetHeader title="Идэвхтэй зорилго" to="/goals" />
          <CardContent>
            {goals.isLoading ? <ListSkeleton rows={2} /> : !activeGoals.length ? <Empty>Идэвхтэй зорилго алга</Empty> : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {activeGoals.map((g) => (
                  <div key={g.id} className="space-y-1.5 rounded-lg border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium">{g.title}</span>
                      <TrendingUp className="size-4 shrink-0 text-muted-foreground" />
                    </div>
                    <div className="text-xs text-muted-foreground">{GOAL_PERIOD_LABELS[g.period]}{g.deadline ? ` · ${formatDate(g.deadline)}` : ''}</div>
                    <Progress value={g.progress} />
                    <div className="text-right text-xs tabular-nums text-muted-foreground">{g.progress}%</div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
