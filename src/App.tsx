import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { RequireActive, RequireAdmin, RequireSession } from './components/guards.tsx'
import { AuthProvider } from './lib/auth.tsx'
import AdminUsers from './routes/AdminUsers.tsx'
import Home from './routes/Home.tsx'
import Login from './routes/Login.tsx'
import Onboarding from './routes/Onboarding.tsx'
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
            <Route path="/" element={<Home />} />
          </Route>

          <Route element={<RequireAdmin />}>
            <Route path="/admin/users" element={<AdminUsers />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
