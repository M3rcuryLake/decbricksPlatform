import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { Avatar } from '@astryxdesign/core/Avatar'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { Link } from '@astryxdesign/core/Link'
import { Section } from '@astryxdesign/core/Section'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { Token } from '@astryxdesign/core/Token'
import { SearchIcon } from '@/components/icons/EmptyIcons.tsx'
import { GitHubIcon, LinkedInIcon } from '@/components/icons/NavIcons.tsx'
import { DetailPageSkeleton } from '@/components/ui/Skeletons.tsx'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge.tsx'
import type { GlobalRole } from '@/lib/authContext.ts'
import { supabase } from '@/lib/supabase.ts'

type PublicMember = {
  id: string
  handle: string
  full_name: string | null
  avatar_url: string | null
  global_role: GlobalRole
  bio: string | null
  university: string | null
  course: string | null
  year: number | null
  grad_year: number | null
  linkedin_url: string | null
  github_url: string | null
  github_verified: boolean
  achievements: string | null
  skills: string[] | null
  created_at: string
  total_count: number
}

const ROLE_LABELS: Record<GlobalRole, string> = {
  contributor: 'Contributor',
  lead: 'Lead',
  exec_pm: 'EPM',
  admin: 'Admin',
}

function NotFoundCard() {
  return (
    <Section maxWidth={640} variant="transparent" padding={0}>
      <Card padding={6}>
        <EmptyState
          icon={<SearchIcon />}
          headingLevel={1}
          title="Profile not found"
          description="This contributor profile does not exist or is not listed in the directory."
          actions={<Button label="Back to contributors" variant="secondary" href="/contributors" />}
        />
      </Card>
    </Section>
  )
}

type FetchState = {
  handle: string | null
  member: PublicMember | null
  error: string | null
}

export default function PublicProfile() {
  const { handle } = useParams<{ handle: string }>()
  const [state, setState] = useState<FetchState>({
    handle: null,
    member: null,
    error: null,
  })

  useEffect(() => {
    if (!handle) return

    let cancelled = false
    void supabase
      .rpc('search_directory', {
        p_handle: handle,
        p_limit: 1,
        p_offset: 0,
      })
      .then(({ data, error: rpcError }) => {
        if (cancelled) return
        if (rpcError) {
          setState({ handle, member: null, error: rpcError.message })
          return
        }
        const rows = (data ?? []) as PublicMember[]
        setState({ handle, member: rows[0] ?? null, error: null })
      })

    return () => {
      cancelled = true
    }
  }, [handle])

  if (!handle) {
    return <NotFoundCard />
  }

  const loading = state.handle !== handle
  const member = loading ? null : state.member
  const error = loading ? null : state.error

  if (loading) {
    return <DetailPageSkeleton />
  }

  if (error) {
    return (
      <Section width="100%" variant="transparent" padding={0}>
        <VStack gap={4}>
          <Banner status="error" title="Could not load profile" description={error} />
          <Link href="/contributors">Back to contributors</Link>
        </VStack>
      </Section>
    )
  }

  // Zero handle-existence oracle: unknown, unlisted, inactive, and suspended all render this exact card.
  if (!member) {
    return <NotFoundCard />
  }

  const memberSince = new Date(member.created_at).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
  })

  const hasAcademic = Boolean(
    member.university || member.course || member.year || member.grad_year,
  )
  const hasLinks = Boolean(member.linkedin_url || member.github_url)
  const visibleSkills = member.skills ?? []
  const hasLeft = Boolean(member.bio || visibleSkills.length > 0 || member.achievements)
  const hasRight = Boolean(hasAcademic || hasLinks)

  return (
    <Section width="100%" variant="transparent" padding={0}>
      <VStack gap={8}>
        <Link href="/contributors" type="supporting">
          Back to contributors
        </Link>

        <Card padding={6}>
          <HStack gap={4} vAlign="center" wrap="wrap">
            <Avatar
              src={member.avatar_url ?? undefined}
              name={member.full_name ?? member.handle}
              size="lg"
            />
            <VStack gap={1}>
              <HStack gap={2} vAlign="center" wrap="wrap">
                <Heading level={1}>{member.full_name ?? member.handle}</Heading>
                <VerifiedBadge />
                <Badge variant="info" label={ROLE_LABELS[member.global_role]} />
              </HStack>
              <HStack gap={2} vAlign="center" wrap="wrap">
                <Text type="code" color="secondary">
                  @{member.handle}
                </Text>
                <Text type="supporting" color="secondary" hasTabularNumbers>
                  Member since {memberSince}
                </Text>
              </HStack>
            </VStack>
          </HStack>
        </Card>

        {(hasLeft || hasRight) && (
          <Stack
            className={
              hasLeft && hasRight
                ? 'grid grid-cols-1 lg:grid-cols-[1.6fr_1fr] gap-5 items-start'
                : 'grid grid-cols-1 gap-5 items-start'
            }
          >
            {hasLeft && (
              <VStack gap={5}>
                {member.bio && (
                  <Card padding={5}>
                    <VStack gap={2}>
                      <Heading level={2}>About</Heading>
                      <Text>{member.bio}</Text>
                    </VStack>
                  </Card>
                )}

                {visibleSkills.length > 0 && (
                  <Card padding={5}>
                    <VStack gap={3}>
                      <Heading level={2}>Skills</Heading>
                      <HStack gap={2} wrap="wrap">
                        {visibleSkills.map((skill) => (
                          <Token key={skill} label={skill} />
                        ))}
                      </HStack>
                    </VStack>
                  </Card>
                )}

                {member.achievements && (
                  <Card padding={5}>
                    <VStack gap={2}>
                      <Heading level={2}>Achievements</Heading>
                      <Text>{member.achievements}</Text>
                    </VStack>
                  </Card>
                )}
              </VStack>
            )}

            {hasRight && (
              <VStack gap={5}>
                {hasAcademic && (
                  <Card padding={5}>
                    <VStack gap={3}>
                      <Heading level={2}>Academic</Heading>
                      <VStack gap={2}>
                        {member.university && (
                          <VStack gap={0.5}>
                            <Text type="label" color="secondary">
                              University
                            </Text>
                            <Text>{member.university}</Text>
                          </VStack>
                        )}
                        {member.course && (
                          <VStack gap={0.5}>
                            <Text type="label" color="secondary">
                              Course
                            </Text>
                            <Text>{member.course}</Text>
                          </VStack>
                        )}
                        {(member.year || member.grad_year) && (
                          <HStack gap={4} wrap="wrap">
                            {member.year && (
                              <VStack gap={0.5}>
                                <Text type="label" color="secondary">
                                  Year
                                </Text>
                                <Text hasTabularNumbers>Year {member.year}</Text>
                              </VStack>
                            )}
                            {member.grad_year && (
                              <VStack gap={0.5}>
                                <Text type="label" color="secondary">
                                  Graduation year
                                </Text>
                                <Text hasTabularNumbers>{member.grad_year}</Text>
                              </VStack>
                            )}
                          </HStack>
                        )}
                      </VStack>
                    </VStack>
                  </Card>
                )}

                {hasLinks && (
                  <Card padding={5}>
                    <VStack gap={3}>
                      <Heading level={2}>Links</Heading>
                      <HStack gap={4} vAlign="center" wrap="wrap">
                        {member.linkedin_url && (
                          <HStack gap={1.5} vAlign="center">
                            <Text color="secondary">
                              <LinkedInIcon />
                            </Text>
                            <Link href={member.linkedin_url} isExternalLink>
                              LinkedIn
                            </Link>
                          </HStack>
                        )}
                        {member.github_url && (
                          <HStack gap={1.5} vAlign="center">
                            <Text color="secondary">
                              <GitHubIcon />
                            </Text>
                            <Link href={member.github_url} isExternalLink>
                              GitHub
                            </Link>
                            {member.github_verified && (
                              <Badge variant="success" label="Verified" />
                            )}
                          </HStack>
                        )}
                      </HStack>
                    </VStack>
                  </Card>
                )}
              </VStack>
            )}
          </Stack>
        )}
      </VStack>
    </Section>
  )
}
