import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

const TONES = {
  default: 'bg-primary/10 text-primary',
  income: 'bg-income/10 text-income',
  expense: 'bg-expense/10 text-expense',
  warning: 'bg-warning/10 text-warning',
  neutral: 'bg-slate-100 text-slate-600',
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'default',
  hint,
  loading,
  valueClassName,
}: {
  label: string
  value: ReactNode
  icon: LucideIcon
  tone?: keyof typeof TONES
  hint?: ReactNode
  loading?: boolean
  valueClassName?: string
}) {
  return (
    <Card className="gap-3 px-5 py-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">{label}</span>
        <span className={cn('rounded-lg p-1.5', TONES[tone])}>
          <Icon className="size-4" />
        </span>
      </div>
      {loading ? (
        <Skeleton className="h-7 w-32" />
      ) : (
        <div className={cn('text-xl font-semibold tracking-tight tabular-nums sm:text-2xl', valueClassName)}>{value}</div>
      )}
      {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
    </Card>
  )
}
