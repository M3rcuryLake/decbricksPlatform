import { Navigate, Outlet } from 'react-router'
import { useAuth } from '../lib/authContext.ts'

function Loading() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--color-bg)] font-[var(--font-sans)] text-[var(--color-muted)]">
      Loading…
    </main>
  )
}

// Signed in, active, and staff (admin or exec_pm).
// Unauthenticated users go to /login; all others go to /status.
export function RequireStaff() {
  const { session, profile, loading } = useAuth()

  if (loading) return <Loading />
  if (!session) return <Navigate to="/login" replace />
  if (!profile) return <Navigate to="/status" replace />
  if (profile.status !== 'active') return <Navigate to="/status" replace />
  if (profile.global_role !== 'admin' && profile.global_role !== 'exec_pm') {
    return <Navigate to="/status" replace />
  }
  return <Outlet />
}
