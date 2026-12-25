import { useAuth } from '../lib/authContext.ts'

export default function Help() {
  const { signOut } = useAuth()

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[var(--color-bg)] px-4 text-center font-[var(--font-sans)] text-[var(--color-text)]">
      <h1 className="text-2xl font-semibold">Helpdesk</h1>
      <p className="max-w-md text-sm text-[var(--color-muted)] mt-2">
        Need help? Reach out to the Decbricks team or check the FAQ.
      </p>
      <button onClick={() => void signOut()} className="text-sm underline mt-4">
        Sign out
      </button>
    </main>
  )
}
