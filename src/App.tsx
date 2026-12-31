import { forwardRef, lazy, Suspense, type ComponentProps } from 'react'
import { BrowserRouter, Link as RRLink, Navigate, Route, Routes } from 'react-router'
import { LinkProvider } from '@astryxdesign/core/Link'
import { RequireActive, RequireAdmin, RequireSession } from '@/components/guards/guards.tsx'
import { RequireStaff } from '@/components/guards/RequireStaff.tsx'
import Layout from '@/components/layout/Layout.tsx'
import { AppShellSkeleton } from '@/components/ui/Skeletons.tsx'
import { AuthProvider } from '@/lib/auth.tsx'

const Login = lazy(() => import('@/pages/auth/Login.tsx'))
const Signup = lazy(() => import('@/pages/auth/Signup.tsx'))
const Reset = lazy(() => import('@/pages/auth/Reset.tsx'))
const Onboarding = lazy(() => import('@/pages/onboarding/Onboarding.tsx'))
const Status = lazy(() => import('@/pages/onboarding/Status.tsx'))
const Home = lazy(() => import('@/pages/workspace/Home.tsx'))
const Projects = lazy(() => import('@/pages/workspace/Projects.tsx'))
const ProjectDetail = lazy(() => import('@/pages/workspace/ProjectDetail.tsx'))
const MyProjects = lazy(() => import('@/pages/workspace/MyProjects.tsx'))
const Contributors = lazy(() => import('@/pages/community/Contributors.tsx'))
const PublicProfile = lazy(() => import('@/pages/community/PublicProfile.tsx'))
const Notifications = lazy(() => import('@/pages/community/Notifications.tsx'))
const Profile = lazy(() => import('@/pages/account/Profile.tsx'))
const Settings = lazy(() => import('@/pages/account/Settings.tsx'))
const Help = lazy(() => import('@/pages/account/Help.tsx'))
const AdminUsers = lazy(() => import('@/pages/admin/AdminUsers.tsx'))
const AdminProjects = lazy(() => import('@/pages/admin/AdminProjects.tsx'))
const AdminAudit = lazy(() => import('@/pages/admin/AdminAudit.tsx'))
const Chat = lazy(() => import('@/pages/chat/Chat.tsx'))

const RouterLink = forwardRef<
  HTMLAnchorElement,
  Omit<ComponentProps<'a'>, 'href' | 'to'> & { href?: string; to?: string }
>(function RouterLink({ href = '/', to, ...props }, ref) {
  const path = href || to || '/'
  if (/^(https?:|mailto:|tel:)/.test(path)) {
    return <a ref={ref} href={path} {...props} />
  }
  return <RRLink ref={ref} to={path} {...props} />
})

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <LinkProvider component={RouterLink}>
          <Suspense fallback={<AppShellSkeleton />}>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              <Route path="/reset" element={<Reset />} />

              <Route path="/" element={<Home />} />

              <Route element={<RequireSession />}>
                <Route path="/onboarding" element={<Onboarding />} />
                <Route path="/status" element={<Status />} />
              </Route>

              <Route element={<RequireActive />}>
                <Route element={<Layout />}>
                  <Route path="/contributors" element={<Contributors />} />
                  <Route path="/u/:handle" element={<PublicProfile />} />
                  <Route path="/projects" element={<Projects />} />
                  <Route path="/projects/:slug" element={<ProjectDetail />} />
                  <Route path="/my-projects" element={<MyProjects />} />
                  <Route path="/notifications" element={<Notifications />} />
                  <Route path="/me" element={<Profile />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="/help" element={<Help />} />
                  <Route element={<RequireStaff />}>
                    <Route path="/admin/projects" element={<AdminProjects />} />
                  </Route>
                  <Route element={<RequireAdmin />}>
                    <Route path="/admin/users" element={<AdminUsers />} />
                    <Route path="/admin/audit" element={<AdminAudit />} />
                  </Route>
                </Route>
                <Route path="/chat" element={<Chat />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </LinkProvider>
      </BrowserRouter>
    </AuthProvider>
  )
}
