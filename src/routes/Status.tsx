import { Link, Navigate } from 'react-router'
import { useAuth } from '../lib/authContext.ts'

const COPY = {
  applied: {
    title: 'Waiting for approval',
    body: 'Your profile was submitted. An admin will review it and you will get an email when it is decided.',
  },
  rejected: {
    title: 'Your profile was not approved',
    body: 'You can update your profile and submit it again.',
  },
  suspended: {
    title: 'Account suspended',
    body: 'Your account is suspended. Contact the Decbricks team if you think this is a mistake.',
  },
} as const

export default function Status() {
  const { profile, session, signOut } = useAuth()

  if (!profile) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[var(--color-bg)] px-4 font-[var(--font-sans)] text-[var(--color-text)]">
        <h1 className="text-xl font-semibold">We could not load your profile</h1>
        <p className="text-sm text-[var(--color-muted)]">Try signing out and in again.</p>
        <button onClick={() => void signOut()} className="text-sm underline">
          Sign out
        </button>
      </main>
    )
  }

  if (profile.status === 'active') return <Navigate to="/" replace />
  if (profile.status === 'onboarding') return <Navigate to="/onboarding" replace />

  const copy = COPY[profile.status]

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[var(--color-bg)] px-4 text-center font-[var(--font-sans)] text-[var(--color-text)]">
      <h1 className="text-xl font-semibold">{copy.title}</h1>
      <p className="max-w-md text-sm text-[var(--color-muted)]">{copy.body}</p>

      {profile.status === 'rejected' && (
        <Link to="/onboarding" className="text-sm underline">
          Edit my profile
        </Link>
      )}

      <p className="text-xs text-[var(--color-muted)]">Signed in as {session?.user.email}</p>
      <button onClick={() => void signOut()} className="text-sm underline">
        Sign out
      </button>
    </main>
  )
}
