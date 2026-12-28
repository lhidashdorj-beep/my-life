import type {
  AccountType,
  Frequency,
  GoalPeriod,
  GoalStatus,
  Priority,
  SavingsEntryType,
  SavingsStatus,
  TaskPeriod,
  TaskStatus,
  TransactionType,
} from '@/types/database'

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: 'Бэлэн мөнгө',
  bank: 'Банкны данс',
  savings: 'Хадгаламжийн данс',
  other_asset: 'Бусад хөрөнгө',
  liability: 'Зээл / өр төлбөр',
}

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  income: 'Орлого',
  expense: 'Зарлага',
  transfer: 'Шилжүүлэг',
}

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  daily: 'Өдөр бүр',
  weekly: 'Долоо хоног бүр',
  monthly: 'Сар бүр',
  yearly: 'Жил бүр',
}

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Бага',
  medium: 'Дунд',
  high: 'Өндөр',
}

export const GOAL_PERIOD_LABELS: Record<GoalPeriod, string> = {
  daily: 'Өдрийн',
  weekly: 'Долоо хоногийн',
  monthly: 'Сарын',
  yearly: 'Жилийн',
  long_term: 'Урт хугацааны',
}

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  not_started: 'Эхлээгүй',
  in_progress: 'Хийгдэж байна',
  completed: 'Дууссан',
  cancelled: 'Цуцалсан',
}

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'Хийх',
  in_progress: 'Хийгдэж байна',
  done: 'Дууссан',
}

export const TASK_PERIOD_LABELS: Record<TaskPeriod, string> = {
  daily: 'Өдрийн',
  weekly: 'Долоо хоногийн',
  monthly: 'Сарын',
}

export const SAVINGS_STATUS_LABELS: Record<SavingsStatus, string> = {
  active: 'Идэвхтэй',
  completed: 'Биелсэн',
  archived: 'Архивласан',
}

export const SAVINGS_ENTRY_LABELS: Record<SavingsEntryType, string> = {
  contribution: 'Хуримтлуулсан',
  withdrawal: 'Гаргасан',
  reversal: 'Буцаалт',
}

export const CURRENCIES = ['MNT', 'USD', 'EUR', 'CNY', 'RUB', 'KRW', 'JPY'] as const

export const COLOR_PALETTE = [
  '#2563eb', '#16a34a', '#dc2626', '#ea580c', '#d97706', '#65a30d',
  '#0d9488', '#0891b2', '#7c3aed', '#db2777', '#64748b', '#0f172a',
]

export function toOptions<T extends string>(labels: Record<T, string>) {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }))
}
