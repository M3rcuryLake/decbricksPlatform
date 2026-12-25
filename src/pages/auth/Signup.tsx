import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { Link } from '@astryxdesign/core/Link'
import { HStack, Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { BrandMark } from '@/components/ui/BrandMark.tsx'
import { GitHubIcon, GoogleIcon } from '@/components/icons/NavIcons.tsx'
import { PageTransition } from '@/components/layout/PageTransition.tsx'
import { Turnstile } from '@/components/ui/Turnstile.tsx'
import { friendlyAuthError } from '@/lib/authErrors.ts'
import { LEGAL } from '@/lib/legal.ts'
import { supabase } from '@/lib/supabase.ts'

export default function Signup() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  async function onOAuth(provider: 'github' | 'google') {
    setError(null)
    const { error: oauthError } = await supabase.auth.signInWithOAuth({ provider })
    if (oauthError) {
      setError(friendlyAuthError(oauthError))
    }
  }

  async function onSubmit(event: FormEvent<HTMLElement>) {
    event.preventDefault()
    setError(null)

    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setError('Enter your email address.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('The two passwords do not match.')
      return
    }

    setBusy(true)
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: trimmedEmail,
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
    if (data.session) {
      navigate('/')
      return
    }
    setSent(true)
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
                <Heading level={1}>Create an account</Heading>
                <Text color="secondary" size="sm">
                  Apply to join the Decbricks contributor platform.
                </Text>
              </Stack>

              {sent ? (
                <Stack gap={4}>
                  <Banner
                    status="success"
                    title="Check your email"
                    description={`We sent a confirmation link to ${email.trim()}. Open it, then sign in.`}
                  />
                  <Link href="/login" size="sm">
                    Back to sign in
                  </Link>
                </Stack>
              ) : (
                <>
                  <Stack as="form" onSubmit={onSubmit} gap={4}>
                    <TextInput
                      type="email"
                      label="Email"
                      value={email}
                      onChange={(value) => setEmail(value)}
                      autoComplete="email"
                      placeholder="you@example.com"
                      width="100%"
                    />

                    <TextInput
                      type="password"
                      label="Password"
                      description="At least 8 characters."
                      value={password}
                      onChange={(value) => setPassword(value)}
                      autoComplete="new-password"
                      width="100%"
                    />

                    <TextInput
                      type="password"
                      label="Repeat password"
                      value={confirm}
                      onChange={(value) => setConfirm(value)}
                      autoComplete="new-password"
                      width="100%"
                    />

                    <Turnstile onToken={setCaptchaToken} />

                    {error && <Banner status="error" title={error} />}

                    <Button
                      type="submit"
                      variant="primary"
                      label={busy ? 'Creating…' : 'Create account'}
                      isLoading={busy}
                      width="100%"
                    />
                  </Stack>

                  <Divider label="Or continue with" />

                  <Grid columns={2} gap={3}>
                    <Button
                      type="button"
                      variant="secondary"
                      icon={<GitHubIcon />}
                      label="GitHub"
                      width="100%"
                      onClick={() => void onOAuth('github')}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      icon={<GoogleIcon />}
                      label="Google"
                      width="100%"
                      onClick={() => void onOAuth('google')}
                    />
                  </Grid>

                  <Text size="sm" color="secondary">
                    Already have an account?{' '}
                    <Link href="/login" size="sm">
                      Sign in
                    </Link>
                  </Text>
                </>
              )}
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
