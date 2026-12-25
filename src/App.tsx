import { forwardRef, type ComponentProps } from 'react'
import { BrowserRouter, Link as RRLink, Navigate, Route, Routes } from 'react-router'
import { LinkProvider } from '@astryxdesign/core/Link'
import { RequireActive, RequireAdmin, RequireSession } from './components/guards.tsx'
import Layout from './components/Layout.tsx'
import { RequireStaff } from './components/RequireStaff.tsx'
import { AuthProvider } from './lib/auth.tsx'
import AdminAudit from './routes/admin/AdminAudit.tsx'
import AdminProjects from './routes/admin/AdminProjects.tsx'
import AdminUsers from './routes/AdminUsers.tsx'
import Contributors from './routes/Contributors.tsx'
import Help from './routes/Help.tsx'
import Home from './routes/Home.tsx'
import Login from './routes/Login.tsx'
import MyProjects from './routes/MyProjects.tsx'
import Notifications from './routes/Notifications.tsx'
import Onboarding from './routes/Onboarding.tsx'
import Profile from './routes/Profile.tsx'
import ProjectDetail from './routes/ProjectDetail.tsx'
import Projects from './routes/Projects.tsx'
import PublicProfile from './routes/PublicProfile.tsx'
import Reset from './routes/Reset.tsx'
import Settings from './routes/Settings.tsx'
import Signup from './routes/Signup.tsx'
import Status from './routes/Status.tsx'

const RouterLink = forwardRef<
  HTMLAnchorElement,
  Omit<ComponentProps<'a'>, 'href'> & { href?: string }
>(function RouterLink({ href = '/', ...props }, ref) {
  if (/^(https?:|mailto:|tel:)/.test(href)) {
    return <a ref={ref} href={href} {...props} />
  }
  return <RRLink ref={ref} to={href} {...props} />
})

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <LinkProvider component={RouterLink}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/reset" element={<Reset />} />

            <Route element={<RequireSession />}>
              <Route path="/onboarding" element={<Onboarding />} />
              <Route path="/status" element={<Status />} />
            </Route>

            <Route element={<RequireActive />}>
              <Route element={<Layout />}>
                <Route path="/" element={<Home />} />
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
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </LinkProvider>
      </BrowserRouter>
    </AuthProvider>
  )
}
