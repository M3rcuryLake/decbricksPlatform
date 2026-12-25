import { Navigate, Outlet } from 'react-router'
import { useAuth } from '../lib/authContext.ts'
import { canAccessDashboard, destinationForStatus } from '../lib/statusRouting.ts'

// Re-exported for route configuration.
export { RequireAdmin } from './RequireAdmin.tsx'

function Loading() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--color-bg)] font-[var(--font-sans)] text-[var(--color-muted)]">
      Loading…
    </main>
  )
}

// Signed in, any account state. Used by /onboarding and /status.
export function RequireSession() {
  const { session, loading } = useAuth()

  if (loading) return <Loading />
  if (!session) return <Navigate to="/login" replace />
  return <Outlet />
}

// Signed in and allowed into the dashboard (verified or awaiting verification; suspended blocked).
export function RequireActive() {
  const { session, profile, loading } = useAuth()

  if (loading) return <Loading />
  if (!session) return <Navigate to="/login" replace />
  if (!profile) return <Navigate to="/status" replace />
  if (!canAccessDashboard(profile.status)) return <Navigate to={destinationForStatus(profile.status)} replace />
  return <Outlet />
}
