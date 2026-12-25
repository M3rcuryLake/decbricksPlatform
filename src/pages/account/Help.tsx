import { Button } from '@astryxdesign/core/Button'
import { Divider } from '@astryxdesign/core/Divider'
import { Heading } from '@astryxdesign/core/Heading'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { Section } from '@astryxdesign/core/Section'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { DiscordIcon } from '@/components/icons/NavIcons.tsx'
import { LEGAL } from '@/lib/legal.ts'

const DISCORD_URL = 'https://discord.gg/decbricks'

const FAQ_ITEMS = [
  {
    q: 'How do I update my skills, bio, or resume?',
    a: 'Open Profile from the sidebar and select Edit profile. Your handle is locked after onboarding, while bio, academic details, links, skills, resume, and visibility settings can be updated anytime.',
  },
  {
    q: 'Who can see my resume?',
    a: 'Your resume is private by default. Only you, platform admins, and project leads/EPMs reviewing your applications can request a short-lived signed link, and every access is logged.',
  },
  {
    q: 'How do I connect GitHub, enable 2FA, or export my data?',
    a: 'Go to Settings to link or unlink GitHub/Google identities, set up an authenticator app (TOTP), download a JSON copy of your data, or permanently delete your account.',
  },
] as const

export default function Help() {
  return (
    <Section width="100%" variant="transparent" padding={0}>
      <VStack gap={6}>
        <VStack gap={1}>
          <Heading level={1}>Help</Heading>
          <Text color="secondary">
            Answers to common contributor questions and where to reach the Decbricks team.
          </Text>
        </VStack>

        <Section padding={5}>
          <VStack gap={3}>
            <Heading level={2}>Frequently asked questions</Heading>
            <List hasDividers edge="flush">
              {FAQ_ITEMS.map((item) => (
                <ListItem
                  key={item.q}
                  label={item.q}
                  description={<Text type="supporting" color="secondary">{item.a}</Text>}
                />
              ))}
            </List>
          </VStack>
        </Section>

        <Divider />

        <Section padding={5}>
          <VStack gap={3}>
            <Heading level={2}>Need more help?</Heading>
            <Text color="secondary">
              Ask in the Decbricks Discord server or review our platform policies.
            </Text>
            <HStack gap={3} vAlign="center" wrap="wrap">
              <Button
                label="Open Discord"
                variant="primary"
                icon={<DiscordIcon />}
                href={DISCORD_URL}
                target="_blank"
                rel="noopener noreferrer"
              />
              <Button label="Account settings" variant="secondary" href="/settings" />
              <Link href={LEGAL.termsUrl} isExternalLink>
                Terms of Service
              </Link>
              <Link href={LEGAL.privacyUrl} isExternalLink>
                Privacy Policy
              </Link>
            </HStack>
          </VStack>
        </Section>
      </VStack>
    </Section>
  )
}
