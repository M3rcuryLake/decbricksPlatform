import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { Link } from '@astryxdesign/core/Link'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { BrandMark } from '@/components/ui/BrandMark.tsx'
import {
  GitHubIcon,
  GoogleIcon,
  LayersIcon,
  ShieldNavIcon,
  UsersNavIcon,
} from '@/components/icons/NavIcons.tsx'
import { PageTransition } from '@/components/layout/PageTransition.tsx'
import { Turnstile } from '@/components/ui/Turnstile.tsx'
import { friendlyAuthError } from '@/lib/authErrors.ts'
import { LEGAL } from '@/lib/legal.ts'
import { sanitizeNextPath } from '@/lib/safeRedirect.ts'
import { supabase } from '@/lib/supabase.ts'

type SignInFunctionResponse = {
  session?: {
    access_token: string
    refresh_token: string
  }
}

function isFunctionUnavailable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const err = error as { name?: string; context?: unknown }
  if (err.name === 'FunctionsFetchError' || err.name === 'FunctionsRelayError') return true
  if (err.context instanceof Response && err.context.status === 404) return true
  return false
}

function isRateLimited(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const err = error as { context?: unknown }
  return err.context instanceof Response && err.context.status === 429
}

const CAPABILITY_FACTS = [
  {
    icon: LayersIcon,
    title: 'Vetted contributor cohort',
    description:
      'Complete onboarding to explore active builds immediately; earn Verified status to join project teams.',
  },
  {
    icon: ShieldNavIcon,
    title: 'Audited confidential briefs',
    description:
      'Client project briefs are isolated at the database layer and logged on every authorized read.',
  },
  {
    icon: UsersNavIcon,
    title: 'Direct team collaboration',
    description:
      'Work directly with Leads and Executive PMs across open engineering slots.',
  },
] as const

export default function Login() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const nextPath = sanitizeNextPath(searchParams.get('next'))

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onOAuth(provider: 'github' | 'google') {
    setError(null)
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: `${window.location.origin}${nextPath}`,
      },
    })
    if (oauthError) {
      setError(friendlyAuthError(oauthError))
    }
  }

  async function onSubmit(event: FormEvent<HTMLElement>) {
    event.preventDefault()
    const trimmed = identifier.trim()
    if (!trimmed || !password) {
      setError('Invalid credentials.')
      return
    }

    setBusy(true)
    setError(null)

    const { data, error: fnError } = await supabase.functions.invoke<SignInFunctionResponse>(
      'auth-sign-in',
      {
        body: {
          identifier: trimmed,
          password,
          captchaToken: captchaToken ?? undefined,
        },
      },
    )

    if (!fnError && data?.session?.access_token && data?.session?.refresh_token) {
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      })
      setBusy(false)
      if (sessionError) {
        setError('Invalid credentials.')
        return
      }
      navigate(nextPath, { replace: true })
      return
    }

    // Local dev fallback only when Edge Functions are not served and the identifier is an email.
    if (import.meta.env.DEV && fnError && isFunctionUnavailable(fnError) && trimmed.includes('@')) {
      const { error: fallbackError } = await supabase.auth.signInWithPassword({
        email: trimmed,
        password,
        options: { captchaToken: captchaToken ?? undefined },
      })
      setBusy(false)
      if (fallbackError) {
        setError('Invalid credentials.')
        return
      }
      navigate(nextPath, { replace: true })
      return
    }

    setBusy(false)
    if (isRateLimited(fnError)) {
      setError('Too many attempts. Wait a minute and try again.')
      return
    }
    setError('Invalid credentials.')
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
        <Stack
          width="100%"
          maxWidth={1080}
          className="mx-auto grid grid-cols-1 lg:grid-cols-[1.1fr_440px] gap-12 items-center"
        >
          <VStack gap={6} className="hidden lg:flex">
            <VStack gap={4} hAlign="start">
              <BrandMark />
              <Heading level={1}>Build with Decbricks.</Heading>
              <Text color="secondary">
                A private engineering workspace for vetted contributors, project leads, and
                executive PMs shipping client and internal builds.
              </Text>
            </VStack>

            <Divider />

            <VStack gap={4}>
              {CAPABILITY_FACTS.map((fact, index) => {
                const Icon = fact.icon
                return (
                  <VStack key={fact.title} gap={4}>
                    <HStack gap={3} vAlign="start">
                      <Text color="secondary" aria-hidden="true">
                        <Icon />
                      </Text>
                      <VStack gap={1}>
                        <Text weight="medium" color="primary">
                          {fact.title}
                        </Text>
                        <Text color="secondary" size="sm">
                          {fact.description}
                        </Text>
                      </VStack>
                    </HStack>
                    {index < CAPABILITY_FACTS.length - 1 && <Divider />}
                  </VStack>
                )
              })}
            </VStack>
          </VStack>

          <VStack gap={4} width="100%" maxWidth={440} className="mx-auto lg:mx-0">
            <HStack hAlign="center" className="lg:hidden">
              <BrandMark />
            </HStack>

            <Card padding={6} width="100%" className="auth-plate">
              <Stack gap={5}>
                <Stack gap={1}>
                  <Heading level={2}>Sign in</Heading>
                  <Text color="secondary" size="sm">
                    Sign in to the Decbricks contributor portal with your email or handle.
                  </Text>
                </Stack>

                <Stack as="form" onSubmit={onSubmit} gap={4}>
                  <TextInput
                    label="Email or handle"
                    value={identifier}
                    onChange={(value) => setIdentifier(value)}
                    autoComplete="username"
                    autoCapitalize="none"
                    placeholder="you@example.com or handle"
                    width="100%"
                  />

                  <TextInput
                    type="password"
                    label="Password"
                    value={password}
                    onChange={(value) => setPassword(value)}
                    autoComplete="current-password"
                    width="100%"
                  />

                  <Turnstile onToken={setCaptchaToken} />

                  {error && <Banner status="error" title={error} />}

                  <Button
                    type="submit"
                    variant="primary"
                    label={busy ? 'Signing in…' : 'Sign in'}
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

                <HStack hAlign="between" wrap="wrap" gap={2}>
                  <Text size="sm" color="secondary">
                    New here?{' '}
                    <Link href="/signup" size="sm">
                      Create an account
                    </Link>
                  </Text>
                  <Link href="/reset" size="sm">
                    Forgot password?
                  </Link>
                </HStack>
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
          </VStack>
        </Stack>
      </PageTransition>
    </Stack>
  )
}
