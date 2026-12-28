import { lazy, Suspense, type ComponentType } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'sonner'
import { env } from '@/lib/env'
import { queryClient } from '@/lib/queryClient'
import { AuthProvider } from '@/features/auth/AuthProvider'
import { ProtectedRoute } from '@/features/auth/ProtectedRoute'
import { AppLayout } from '@/layouts/AppLayout'
import { FullPageSpinner } from '@/components/LoadingState'
import { ConfigErrorPage } from '@/pages/ConfigErrorPage'
import { LoginPage } from '@/pages/LoginPage'
import { ResetPasswordPage } from '@/pages/ResetPasswordPage'
import { NotFoundPage } from '@/pages/NotFoundPage'

const named = <K extends string>(loader: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(async () => ({ default: (await loader())[name] }))

const DashboardPage = named(() => import('@/features/dashboard/DashboardPage'), 'DashboardPage')
const IncomePage = named(() => import('@/pages/TransactionsPage'), 'IncomePage')
const ExpensesPage = named(() => import('@/pages/TransactionsPage'), 'ExpensesPage')
const TransactionsPage = named(() => import('@/pages/TransactionsPage'), 'TransactionsPage')
const AccountsPage = named(() => import('@/features/accounts/AccountsPage'), 'AccountsPage')
const BudgetsPage = named(() => import('@/features/budgets/BudgetsPage'), 'BudgetsPage')
const SavingsPage = named(() => import('@/features/savings/SavingsPage'), 'SavingsPage')
const GoalsPage = named(() => import('@/features/goals/GoalsPage'), 'GoalsPage')
const PlannerPage = named(() => import('@/features/tasks/PlannerPage'), 'PlannerPage')
const HabitsPage = named(() => import('@/features/habits/HabitsPage'), 'HabitsPage')
const NotesPage = named(() => import('@/features/notes/NotesPage'), 'NotesPage')
const ReportsPage = named(() => import('@/features/reports/ReportsPage'), 'ReportsPage')
const SettingsPage = named(() => import('@/pages/SettingsPage'), 'SettingsPage')

export function App() {
  if (!env.ok) return <ConfigErrorPage problems={env.problems} />

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<FullPageSpinner />}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route index element={<DashboardPage />} />
                  <Route path="income" element={<IncomePage />} />
                  <Route path="expenses" element={<ExpensesPage />} />
                  <Route path="transactions" element={<TransactionsPage />} />
                  <Route path="accounts" element={<AccountsPage />} />
                  <Route path="budgets" element={<BudgetsPage />} />
                  <Route path="savings" element={<SavingsPage />} />
                  <Route path="goals" element={<GoalsPage />} />
                  <Route path="planner" element={<PlannerPage />} />
                  <Route path="habits" element={<HabitsPage />} />
                  <Route path="notes" element={<NotesPage />} />
                  <Route path="reports" element={<ReportsPage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
      <Toaster position="top-right" richColors closeButton />
    </QueryClientProvider>
  )
}
