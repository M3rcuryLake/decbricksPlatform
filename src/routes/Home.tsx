import { useAuth } from '../lib/authContext.ts'

export default function Home() {
  const { profile, signOut } = useAuth()

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[var(--color-bg)] px-4 text-center font-[var(--font-sans)] text-[var(--color-text)]">
      <h1 className="text-2xl font-semibold">Decbricks Student Platform</h1>
      <p className="text-sm text-[var(--color-muted)]">
        Signed in as <span className="font-[var(--font-mono)]">@{profile?.handle ?? 'member'}</span> ·{' '}
        {profile?.global_role}
      </p>
      <button onClick={() => void signOut()} className="text-sm underline">
        Sign out
      </button>
    </main>
  )
}
