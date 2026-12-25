import { Navigate, Outlet } from 'react-router'
import { useAuth } from '@/lib/authContext.ts'
import { AppShellSkeleton } from '@/components/ui/Skeletons.tsx'

// Signed in and active admin or exec_pm. Used by /admin/projects.
export function RequireStaff() {
  const { session, profile, loading } = useAuth()

  if (loading) return <AppShellSkeleton />
  if (!session) return <Navigate to="/login" replace />
  if (!profile) return <Navigate to="/status" replace />
  if (profile.status !== 'active' || (profile.global_role !== 'admin' && profile.global_role !== 'exec_pm')) {
    return <Navigate to="/status" replace />
  }
  return <Outlet />
}
