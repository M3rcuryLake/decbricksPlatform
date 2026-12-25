import { useEffect, useState, type FormEvent } from 'react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Heading } from '@astryxdesign/core/Heading'
import { Link } from '@astryxdesign/core/Link'
import { HStack, Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { BrandMark } from '@/components/ui/BrandMark.tsx'
import { PageTransition } from '@/components/layout/PageTransition.tsx'
import { Turnstile } from '@/components/ui/Turnstile.tsx'
import { friendlyAuthError } from '@/lib/authErrors.ts'
import { LEGAL } from '@/lib/legal.ts'
import { supabase } from '@/lib/supabase.ts'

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

  async function requestReset(event: FormEvent<HTMLElement>) {
    event.preventDefault()
    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError('Enter your email address.')
      return
    }

    setBusy(true)
    setError(null)
    setMessage(null)

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(trimmedEmail, {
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

  async function updatePassword(event: FormEvent<HTMLElement>) {
    event.preventDefault()
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }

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
    setPassword('')
    setMode('request')
    setMessage('Password updated. Sign in with your new password.')
  }

  return (
    <Stack
      as="main"
      minHeight="100dvh"
      hAlign="center"
      vAlign="center"
      paddingInline={5}
      paddingBlock={8}
      className="auth-canvas"
    >
      <PageTransition>
        <Stack width="100%" maxWidth={440} gap={5} hAlign="center" className="mx-auto">
          <BrandMark />

          <Card padding={6} width="100%" className="auth-plate">
            <Stack gap={5}>
              <Stack gap={1}>
                <Heading level={1}>
                  {mode === 'request' ? 'Reset password' : 'Set a new password'}
                </Heading>
                <Text color="secondary" size="sm">
                  {mode === 'request'
                    ? 'Enter your email and we will send a password reset link.'
                    : 'Choose a new password with at least 8 characters.'}
                </Text>
              </Stack>

              {mode === 'request' ? (
                <Stack as="form" onSubmit={requestReset} gap={4}>
                  <TextInput
                    type="email"
                    label="Email"
                    value={email}
                    onChange={(value) => setEmail(value)}
                    autoComplete="email"
                    placeholder="you@example.com"
                    width="100%"
                  />

                  <Turnstile onToken={setCaptchaToken} />

                  <Button
                    type="submit"
                    variant="primary"
                    label={busy ? 'Sending…' : 'Send reset link'}
                    isLoading={busy}
                    width="100%"
                  />
                </Stack>
              ) : (
                <Stack as="form" onSubmit={updatePassword} gap={4}>
                  <TextInput
                    type="password"
                    label="New password"
                    description="At least 8 characters."
                    value={password}
                    onChange={(value) => setPassword(value)}
                    autoComplete="new-password"
                    width="100%"
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    label={busy ? 'Saving…' : 'Save new password'}
                    isLoading={busy}
                    width="100%"
                  />
                </Stack>
              )}

              {error && <Banner status="error" title={error} />}
              {message && <Banner status="success" title={message} />}

              <Link href="/login" size="sm">
                Back to sign in
              </Link>
            </Stack>
          </Card>

          <HStack hAlign="center" gap={4} wrap="wrap">
            <Link href={LEGAL.termsUrl} isExternalLink size="sm" color="secondary">
              Terms of Service
            </Link>
            <Link href={LEGAL.privacyUrl} isExternalLink size="sm" color="secondary">
              Privacy Policy
            </Link>
          </HStack>
        </Stack>
      </PageTransition>
    </Stack>
  )
}
