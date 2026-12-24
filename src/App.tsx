import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { RequireActive, RequireSession } from './components/guards.tsx'
import Layout from './components/Layout.tsx'
import { AuthProvider } from './lib/auth.tsx'
import AdminUsers from './routes/AdminUsers.tsx'
import Home from './routes/Home.tsx'
import Help from './routes/Help.tsx'
import Login from './routes/Login.tsx'
import Onboarding from './routes/Onboarding.tsx'
import Profile from './routes/Profile.tsx'
import Reset from './routes/Reset.tsx'
import Signup from './routes/Signup.tsx'
import Status from './routes/Status.tsx'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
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
              <Route path="/me" element={<Profile />} />
              <Route path="/help" element={<Help />} />
              <Route path="/admin/users" element={<AdminUsers />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
