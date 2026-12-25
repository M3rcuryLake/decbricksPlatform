import { Navigate, Outlet } from 'react-router'
import { useAuth } from '@/lib/authContext.ts'
import { canAccessDashboard, destinationForStatus } from '@/lib/statusRouting.ts'
import { AppShellSkeleton } from '@/components/ui/Skeletons.tsx'

export { RequireAdmin } from '@/components/guards/RequireAdmin.tsx'

// Signed in, any account state. Used by /onboarding and /status.
export function RequireSession() {
  const { session, loading } = useAuth()

  if (loading) return <AppShellSkeleton />
  if (!session) return <Navigate to="/login" replace />
  return <Outlet />
}

// Signed in and allowed into the dashboard (verified or awaiting verification; suspended blocked).
export function RequireActive() {
  const { session, profile, loading } = useAuth()

  if (loading) return <AppShellSkeleton />
  if (!session) return <Navigate to="/login" replace />
  if (!profile) return <Navigate to="/status" replace />
  if (!canAccessDashboard(profile.status)) {
    return <Navigate to={destinationForStatus(profile.status)} replace />
  }
  return <Outlet />
}
