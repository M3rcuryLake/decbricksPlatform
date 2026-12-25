import { Navigate } from 'react-router'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { Heading } from '@astryxdesign/core/Heading'
import { HStack, Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { BrandMark } from '@/components/ui/BrandMark.tsx'
import { useAuth } from '@/lib/authContext.ts'

const COPY = {
  applied: {
    badgeLabel: 'Under review',
    badgeVariant: 'info',
    title: 'Waiting for approval',
    body: 'Your profile was submitted. An admin will review it and you will get an email when a decision is made.',
  },
  rejected: {
    badgeLabel: 'Action required',
    badgeVariant: 'warning',
    title: 'Your profile was not approved',
    body: 'You can update your profile details and submit it again for review.',
  },
  suspended: {
    badgeLabel: 'Suspended',
    badgeVariant: 'error',
    title: 'Account suspended',
    body: 'Your account is suspended. Contact the Decbricks team if you think this is a mistake.',
  },
} as const

export default function Status() {
  const { profile, session, signOut } = useAuth()

  if (!profile) {
    return (
      <Stack as="main" minHeight="100dvh" hAlign="center" vAlign="center" padding={4} gap={6}>
        <Stack width="100%" maxWidth={480} gap={5} hAlign="center">
          <BrandMark />
          <Card padding={6} width="100%">
            <Stack gap={4}>
              <Heading level={1}>We could not load your profile</Heading>
              <Text color="secondary" size="sm">
                Try signing out and signing in again.
              </Text>
              <Button variant="secondary" label="Sign out" onClick={() => void signOut()} />
            </Stack>
          </Card>
        </Stack>
      </Stack>
    )
  }

  if (profile.status === 'active') return <Navigate to="/" replace />
  if (profile.status === 'onboarding') return <Navigate to="/onboarding" replace />

  const copy = COPY[profile.status]

  return (
    <Stack as="main" minHeight="100dvh" hAlign="center" vAlign="center" padding={4} gap={6}>
      <Stack width="100%" maxWidth={480} gap={5} hAlign="center">
        <BrandMark />

        <Card padding={6} width="100%">
          <Stack gap={4}>
            <HStack>
              <Badge variant={copy.badgeVariant} label={copy.badgeLabel} />
            </HStack>

            <Stack gap={2}>
              <Heading level={1}>{copy.title}</Heading>
              <Text color="secondary" size="sm">
                {copy.body}
              </Text>
            </Stack>

            {profile.status === 'rejected' && (
              <Button
                variant="primary"
                label="Edit and resubmit profile"
                href="/onboarding"
                width="100%"
              />
            )}

            <Divider />

            <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
              <Text size="sm" color="secondary">
                Signed in as {session?.user.email ?? 'member'}
              </Text>
              <Button variant="ghost" size="sm" label="Sign out" onClick={() => void signOut()} />
            </HStack>
          </Stack>
        </Card>
      </Stack>
    </Stack>
  )
}
