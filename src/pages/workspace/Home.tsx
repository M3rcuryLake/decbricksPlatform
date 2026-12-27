import { Banner } from '@astryxdesign/core/Banner'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Heading } from '@astryxdesign/core/Heading'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Section } from '@astryxdesign/core/Section'
import { Text } from '@astryxdesign/core/Text'
import { BrandMark } from '@/components/ui/BrandMark.tsx'
import { useAuth } from '@/lib/authContext.ts'

export default function Home() {
  const { profile, signOut } = useAuth()

  if (!profile) {
    return (
      <Stack width="100%" className="min-h-[70vh] px-6 py-8 md:px-10 md:py-12">
        <Section variant="transparent" padding={0}>
          <VStack gap={8} maxWidth="720" className="mx-auto">
            <Heading level={1}>
              <BrandMark />
              <Text type="label" color="primary" weight="semibold">
                Decbricks Contributor Platform
              </Text>
            </Heading>
            <Text color="secondary">
              Interview-selected students keep a profile, find each other and get placed on client
              projects. Sign up to join the contributor portal.
            </Text>
            <HStack gap={2} wrap="wrap">
              <Button label="Sign in" variant="primary" onClick={() => window.location.assign('/login')} />
              <Button label="Sign up" variant="secondary" onClick={() => window.location.assign('/signup')} />
            </HStack>
            <Banner status="info" title="Portal coming soon">
              <Text>
                We are verifying the first cohort of contributors. Sign up now and we will notify you
                when project access opens.
              </Text>
            </Banner>
          </VStack>
        </Section>
      </Stack>
    )
  }

  return (
    <Stack width="100%" className="min-h-[70vh] px-6 py-8 md:px-10 md:py-12">
      <Section variant="transparent" padding={0}>
        <VStack gap={6} maxWidth="720" className="mx-auto">
          <Heading level={1}>Decbricks Contributor Platform</Heading>
          <Badge variant="info" label="Coming soon" />
          <Text color="secondary">
            Signed in as{' '}
            <Text type="code" color="primary">
              @{profile.handle ?? 'member'}
            </Text>
          </Text>
          <Button label="Sign out" variant="ghost" onClick={() => void signOut()} />
          <Banner status="info" title="Project access opening soon">
            <Text>
              Your account is {profile.status}. Project browsing, applications, and the contributor
              directory will be available shortly. We will email you when your profile is verified.
            </Text>
          </Banner>
        </VStack>
      </Section>
    </Stack>
  )
}
