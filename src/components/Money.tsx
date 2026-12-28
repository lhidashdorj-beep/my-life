import { formatMoney } from '@/utils/format'
import { cn } from '@/lib/utils'
import type { TransactionType } from '@/types/database'

/** Money amount; colour by sign or by transaction type (income green, expense red, transfer neutral). */
export function Money({
  value,
  currency = 'MNT',
  type,
  colored = false,
  signed = false,
  className,
}: {
  value: number
  currency?: string
  type?: TransactionType
  colored?: boolean
  signed?: boolean
  className?: string
}) {
  let color = ''
  let prefix = ''
  if (type === 'income') {
    color = 'text-income'
    prefix = signed ? '+' : ''
  } else if (type === 'expense') {
    color = 'text-expense'
    prefix = signed ? '−' : ''
  } else if (type === 'transfer') {
    color = 'text-slate-600'
  } else if (colored) {
    color = value > 0 ? 'text-income' : value < 0 ? 'text-expense' : ''
    prefix = signed && value > 0 ? '+' : ''
  }
  return <span className={cn('tabular-nums', (type || colored) && color, className)}>{prefix}{formatMoney(value, currency)}</span>
}
