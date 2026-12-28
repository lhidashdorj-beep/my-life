import {
  ArrowDownCircle,
  ArrowLeftRight,
  ArrowUpCircle,
  BarChart3,
  CalendarCheck,
  LayoutDashboard,
  ListChecks,
  NotebookPen,
  PiggyBank,
  Repeat2,
  Settings,
  Target,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Хянах самбар', icon: LayoutDashboard },
  { to: '/income', label: 'Орлого', icon: ArrowDownCircle },
  { to: '/expenses', label: 'Зарлага', icon: ArrowUpCircle },
  { to: '/transactions', label: 'Гүйлгээ', icon: ArrowLeftRight },
  { to: '/accounts', label: 'Данс', icon: Wallet },
  { to: '/budgets', label: 'Төсөв', icon: BarChart3 },
  { to: '/savings', label: 'Хуримтлал', icon: PiggyBank },
  { to: '/goals', label: 'Миний зорилго', icon: Target },
  { to: '/planner', label: 'Төлөвлөгөө', icon: ListChecks },
  { to: '/habits', label: 'Дадал зуршил', icon: Repeat2 },
  { to: '/notes', label: 'Тэмдэглэл', icon: NotebookPen },
  { to: '/reports', label: 'Тайлан', icon: CalendarCheck },
  { to: '/settings', label: 'Тохиргоо', icon: Settings },
]
