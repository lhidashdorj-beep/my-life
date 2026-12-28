import { AlertTriangle } from 'lucide-react'
import { Progress } from '@/components/ui/progress'
import { formatMoney, formatPercent } from '@/utils/format'
import { BUDGET_LEVEL_CLASSES, budgetStatus } from '@/utils/budget'
import { cn } from '@/lib/utils'
import type { BudgetProgressRow } from '@/types/database'

export function BudgetBar({ row, compact = false }: { row: BudgetProgressRow; compact?: boolean }) {
  const s = budgetStatus(row.amount, row.spent, row.alert_threshold)
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex min-w-0 items-center gap-2">
          <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
          <span className="truncate font-medium">{row.category_name}</span>
          {s.level !== 'ok' && <AlertTriangle className={cn('size-3.5 shrink-0', s.level === 'over' ? 'text-expense' : 'text-warning')} aria-label="Анхааруулга" />}
        </span>
        <span className="shrink-0 tabular-nums text-muted-foreground">
          {formatMoney(row.spent)} / {formatMoney(row.amount)}
        </span>
      </div>
      <Progress value={s.percent} indicatorClassName={BUDGET_LEVEL_CLASSES[s.level]} />
      {!compact && (
        <div className="flex justify-between text-xs">
          <span className={cn(s.level === 'over' ? 'text-expense' : s.level === 'warning' ? 'text-warning' : 'text-muted-foreground')}>
            {s.level === 'over'
              ? `Төсөв ${formatMoney(-s.remaining)}-өөр хэтэрсэн`
              : s.level === 'warning'
                ? `Анхаар: ${formatPercent(s.percent)} зарцуулсан`
                : `${formatPercent(s.percent)} зарцуулсан`}
          </span>
          <span className={cn('tabular-nums', s.remaining < 0 ? 'text-expense' : 'text-income')}>Үлдэгдэл: {formatMoney(s.remaining)}</span>
        </div>
      )}
    </div>
  )
}
