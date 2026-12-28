import { Navigate, Outlet, useLocation } from 'react-router'
import { FullPageSpinner } from '@/components/LoadingState'
import { useAuth } from './authContext'

export function ProtectedRoute() {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageSpinner />
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <Outlet />
}
