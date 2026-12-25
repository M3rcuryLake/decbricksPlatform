import { Navigate, Outlet } from 'react-router'
import { useAuth } from '@/lib/authContext.ts'
import { AppShellSkeleton } from '@/components/ui/Skeletons.tsx'

// Signed in and active admin. Used by /admin/* routes.
export function RequireAdmin() {
  const { session, profile, loading } = useAuth()

  if (loading) return <AppShellSkeleton />
  if (!session) return <Navigate to="/login" replace />
  if (!profile) return <Navigate to="/status" replace />
  if (profile.status !== 'active' || profile.global_role !== 'admin') {
    return <Navigate to="/status" replace />
  }
  return <Outlet />
}
