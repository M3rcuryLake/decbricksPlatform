import { Navigate } from 'react-router'
import { useAuth } from '../lib/auth.tsx'
import { destinationForStatus } from '../lib/statusRouting.ts'

// Placeholder: the real form arrives with T1.7.
export default function Onboarding() {
  const { profile, signOut } = useAuth()

  if (profile && profile.status !== 'onboarding' && profile.status !== 'rejected') {
    return <Navigate to={destinationForStatus(profile.status)} replace />
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[var(--color-bg)] px-4 text-center font-[var(--font-sans)] text-[var(--color-text)]">
      <h1 className="text-xl font-semibold">Complete your profile</h1>
      <p className="max-w-md text-sm text-[var(--color-muted)]">
        Your account exists. The onboarding form is not built yet.
      </p>
      <button onClick={() => void signOut()} className="text-sm underline">
        Sign out
      </button>
    </main>
  )
}
