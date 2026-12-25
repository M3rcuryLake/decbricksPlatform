import { Navigate, Outlet } from 'react-router'
import { useAuth } from '../lib/authContext.ts'

function Loading() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--color-bg)] font-[var(--font-sans)] text-[var(--color-muted)]">
      Loading…
    </main>
  )
}

// Signed in and admin. Used by /admin/* routes.
// Non-admins (including active members) are redirected to /status.
export function RequireAdmin() {
  const { session, profile, loading } = useAuth()

  if (loading) return <Loading />
  if (!session) return <Navigate to="/login" replace />
  if (!profile) return <Navigate to="/status" replace />
  if (profile.status !== 'active' || profile.global_role !== 'admin') return <Navigate to="/status" replace />
  return <Outlet />
}
