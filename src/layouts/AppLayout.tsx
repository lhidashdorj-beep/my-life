import { Suspense, useState } from 'react'
import { ListSkeleton } from '@/components/LoadingState'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { LogOut, Menu, Minus, Plus, Settings, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/features/auth/authContext'
import { QuickAddProvider } from '@/features/finance/QuickAddProvider'
import { useQuickAdd } from '@/features/finance/quickAddContext'
import { RemindersBell } from '@/features/tasks/RemindersBell'
import { useRecurringProcessor } from '@/features/finance/useRecurringProcessor'
import { Brand, Sidebar, SidebarNav } from './Sidebar'
import { NAV_ITEMS } from './nav'

function Topbar({ onMenu }: { onMenu: () => void }) {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const { open } = useQuickAdd()
  const current = NAV_ITEMS.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)))

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-white/85 px-3 backdrop-blur sm:px-6">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenu} aria-label="Цэс нээх">
        <Menu />
      </Button>
      <div className="min-w-0 flex-1 truncate text-sm font-medium text-slate-600 lg:hidden">{current?.label ?? 'MY LIFE'}</div>
      <div className="hidden flex-1 lg:block" />
      <Button variant="income" size="sm" onClick={() => open('income')} aria-label="Орлого нэмэх">
        <Plus /> <span className="hidden sm:inline">Орлого</span>
      </Button>
      <Button variant="expense" size="sm" onClick={() => open('expense')} aria-label="Зарлага нэмэх">
        <Minus /> <span className="hidden sm:inline">Зарлага</span>
      </Button>
      <RemindersBell />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Хэрэглэгчийн цэс">
            <UserRound />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="truncate">{user?.email}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => navigate('/settings')}>
            <Settings /> Тохиргоо
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => void signOut()}>
            <LogOut /> Гарах
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  )
}

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  useRecurringProcessor()

  return (
    <QuickAddProvider>
      <div className="flex min-h-dvh bg-white">
        <Sidebar />
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent className="gap-6 overflow-y-auto py-5" aria-describedby={undefined}>
            <SheetTitle className="sr-only">Цэс</SheetTitle>
            <Brand />
            <SidebarNav onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar onMenu={() => setMobileOpen(true)} />
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
            <Suspense fallback={<ListSkeleton rows={5} />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
      </div>
    </QuickAddProvider>
  )
}
