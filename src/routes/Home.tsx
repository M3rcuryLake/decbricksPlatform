import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { Section } from '@astryxdesign/core/Section'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useAuth, type GlobalRole } from '../lib/authContext.ts'

const ROLE_LABELS: Record<GlobalRole, string> = {
  contributor: 'Contributor',
  lead: 'Lead',
  exec_pm: 'EPM',
  admin: 'Admin',
}

export default function Home() {
  const { profile } = useAuth()
  const roleLabel = profile ? ROLE_LABELS[profile.global_role] : 'Contributor'

  return (
    <Section maxWidth={1080} variant="transparent" padding={0}>
      <VStack gap={6}>
        <VStack gap={2}>
          <HStack gap={2} vAlign="center" wrap="wrap">
            <Heading level={1}>
              {profile?.full_name ? `Welcome back, ${profile.full_name}` : 'Decbricks Contributor Platform'}
            </Heading>
            <Badge variant="info" label={roleLabel} />
          </HStack>
          <Text color="secondary">
            Signed in as{' '}
            <Text type="code" color="primary">
              @{profile?.handle ?? 'member'}
            </Text>
          </Text>
        </VStack>

        <Grid columns={{ minWidth: 260, max: 3 }} gap={4}>
          <Card padding={5}>
            <VStack gap={3}>
              <Heading level={3}>Projects</Heading>
              <Text color="secondary">
                Browse active Decbricks client and internal builds accepting contributors.
              </Text>
              <HStack gap={2}>
                <Button label="Browse projects" variant="primary" href="/projects" />
                <Button label="My projects" variant="secondary" href="/my-projects" />
              </HStack>
            </VStack>
          </Card>

          <Card padding={5}>
            <VStack gap={3}>
              <Heading level={3}>Your profile</Heading>
              <Text color="secondary">
                Keep your skills, links, resume, and directory visibility up to date.
              </Text>
              <HStack gap={2}>
                <Button label="View profile" variant="secondary" href="/me" />
                <Button label="Settings" variant="ghost" href="/settings" />
              </HStack>
            </VStack>
          </Card>

          <Card padding={5}>
            <VStack gap={3}>
              <Heading level={3}>Community</Heading>
              <Text color="secondary">
                Find fellow contributors, check notifications, or join the Discord workspace.
              </Text>
              <HStack gap={2}>
                <Button label="Contributors" variant="secondary" href="/contributors" />
                <Button label="Notifications" variant="ghost" href="/notifications" />
              </HStack>
            </VStack>
          </Card>
        </Grid>

        {profile?.global_role === 'admin' && (
          <Card padding={5}>
            <HStack gap={4} hAlign="between" vAlign="center" wrap="wrap">
              <VStack gap={1}>
                <Heading level={3}>Admin console</Heading>
                <Text color="secondary">
                  Review pending applications, manage roles, and inspect audit logs.
                </Text>
              </VStack>
              <HStack gap={2}>
                <Button label="Manage users" variant="primary" href="/admin/users" />
                <Button label="Audit log" variant="secondary" href="/admin/audit" />
              </HStack>
            </HStack>
          </Card>
        )}
      </VStack>
    </Section>
  )
}
