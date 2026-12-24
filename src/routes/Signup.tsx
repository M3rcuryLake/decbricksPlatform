import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { Turnstile } from '../components/Turnstile.tsx'
import { friendlyAuthError } from '../lib/authErrors.ts'
import { supabase } from '../lib/supabase.ts'

const inputClass =
  'rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]'

const oauthButtonClass =
  'flex w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none hover:bg-[#f3f4f6]'

function OAuthButton({ provider, label }: { provider: 'github' | 'google'; label: string }) {
  async function onClick() {
    const { error } = await supabase.auth.signInWithOAuth({ provider })
    if (error) {
      // signInWithOAuth redirects, so this only runs on error
      console.error('OAuth error:', error.message)
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={oauthButtonClass}
    >
      <span>{label}</span>
    </button>
  )
}

export default function Signup() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (password !== confirm) {
      setError('The two passwords do not match.')
      return
    }

    setBusy(true)
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        captchaToken: captchaToken ?? undefined,
      },
    })
    setBusy(false)

    if (signUpError) {
      setError(friendlyAuthError(signUpError))
      return
    }
    // With email confirmation on there is no session yet.
    if (data.session) {
      navigate('/')
      return
    }
    setSent(true)
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[var(--color-bg)] px-4 font-[var(--font-sans)] text-[var(--color-text)]">
      <form
        onSubmit={onSubmit}
        className="flex w-full max-w-sm flex-col gap-4 rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] p-6"
      >
        <h1 className="text-xl font-semibold">Create an account</h1>

        <OAuthButton provider="github" label="Continue with GitHub" />
        <OAuthButton provider="google" label="Continue with Google" />

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-[var(--color-border)]" />
          </div>
          <span className="relative flex justify-center px-2 text-xs text-[var(--color-muted)] bg-[var(--color-surface)]">
            Or sign up with email
          </span>
        </div>

        {sent ? (
          <>
            <p className="text-sm">
              Check your email: we sent a confirmation link to <strong>{email}</strong>. Open it, then sign in.
            </p>
            <p className="text-sm text-[var(--color-muted)]">
              <Link to="/login" className="underline">
                Back to sign in
              </Link>
            </p>
          </>
        ) : (
          <>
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

            <label className="flex flex-col gap-1 text-sm">
              Password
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

            <label className="flex flex-col gap-1 text-sm">
              Repeat password
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                className={inputClass}
              />
            </label>

            <Turnstile onToken={setCaptchaToken} />

            {error && (
              <p role="alert" className="text-sm text-[var(--color-danger)]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="rounded-[var(--radius-sm)] bg-[var(--color-primary)] px-3 py-2 text-sm font-medium text-[var(--color-primary-text)] disabled:opacity-60"
            >
              {busy ? 'Creating…' : 'Create account'}
            </button>

            <p className="text-sm text-[var(--color-muted)]">
              Already have an account?{' '}
              <Link to="/login" className="underline">
                Sign in
              </Link>
            </p>
          </>
        )}
      </form>
    </main>
  )
}
