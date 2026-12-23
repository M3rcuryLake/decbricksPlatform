import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Turnstile } from '../components/Turnstile.tsx'
import { friendlyAuthError } from '../lib/authErrors.ts'
import { supabase } from '../lib/supabase.ts'

const inputClass =
  'rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]'

// Two modes: request a reset email, or set a new password when the recovery
// link has already produced a session.
export default function Reset() {
  const [mode, setMode] = useState<'request' | 'update'>('request')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) setMode('update')
    })
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setMode('update')
    })
    return () => data.subscription.unsubscribe()
  }, [])

  async function requestReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setMessage(null)

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset`,
      captchaToken: captchaToken ?? undefined,
    })

    setBusy(false)
    if (resetError) {
      setError(friendlyAuthError(resetError))
      return
    }
    setMessage('If that email has an account, a reset link is on its way. Check your inbox.')
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError(null)

    const { error: updateError } = await supabase.auth.updateUser({ password })
    if (updateError) {
      setBusy(false)
      setError(friendlyAuthError(updateError))
      return
    }

    await supabase.auth.signOut()
    window.history.replaceState(null, '', '/reset')
    setBusy(false)
    setMode('request')
    setMessage('Password updated. Sign in with your new password.')
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--color-bg)] px-4 font-[var(--font-sans)] text-[var(--color-text)]">
      <div className="flex w-full max-w-sm flex-col gap-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
        <h1 className="text-xl font-semibold">{mode === 'request' ? 'Reset password' : 'Set a new password'}</h1>

        {mode === 'request' ? (
          <form onSubmit={requestReset} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1 text-sm">
              Email
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className={inputClass}
              />
            </label>

            <Turnstile onToken={setCaptchaToken} />

            <button
              type="submit"
              disabled={busy}
              className="rounded-[var(--radius-sm)] bg-[var(--color-primary)] px-3 py-2 text-sm font-medium text-[var(--color-primary-text)] disabled:opacity-60"
            >
              {busy ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        ) : (
          <form onSubmit={updatePassword} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1 text-sm">
              New password
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className={inputClass}
              />
            </label>

            <button
              type="submit"
              disabled={busy}
              className="rounded-[var(--radius-sm)] bg-[var(--color-primary)] px-3 py-2 text-sm font-medium text-[var(--color-primary-text)] disabled:opacity-60"
            >
              {busy ? 'Saving…' : 'Save new password'}
            </button>
          </form>
        )}

        {error && (
          <p role="alert" className="text-sm text-[var(--color-danger)]">
            {error}
          </p>
        )}
        {message && <p className="text-sm text-[var(--color-success)]">{message}</p>}

        <p className="text-sm text-[var(--color-muted)]">
          <Link to="/login" className="underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  )
}
