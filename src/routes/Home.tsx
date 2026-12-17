import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.ts'

type Status = 'checking…' | 'connected' | 'unreachable'

export default function Home() {
  const [status, setStatus] = useState<Status>('checking…')

  useEffect(() => {
    let cancelled = false

    void (async () => {
      // A local call first: proves the client is configured and the session store works.
      const { error } = await supabase.auth.getSession()
      let next: Status = 'unreachable'
      if (!error) {
        // A network call to the local stack proves the app can actually reach it.
        try {
          const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/health`, {
            headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
          })
          next = res.ok ? 'connected' : 'unreachable'
        } catch {
          next = 'unreachable'
        }
      }
      if (!cancelled) setStatus(next)
    })()

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-2 bg-[var(--color-bg)] font-[var(--font-sans)] text-[var(--color-text)]">
      <h1 className="text-2xl font-semibold">Decbricks Student Platform</h1>
      <p className="text-sm text-[var(--color-muted)]">Placeholder route from the T0.1 scaffold.</p>
      <p className="text-sm">
        Supabase: <span className="font-[var(--font-mono)]">{status}</span>
      </p>
    </main>
  )
}
