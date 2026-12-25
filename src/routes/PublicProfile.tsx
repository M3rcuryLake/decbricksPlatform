import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { Avatar } from '@astryxdesign/core/Avatar'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Grid } from '@astryxdesign/core/Grid'
import { Heading } from '@astryxdesign/core/Heading'
import { Link } from '@astryxdesign/core/Link'
import { Section } from '@astryxdesign/core/Section'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { Token } from '@astryxdesign/core/Token'
import { SearchIcon } from '../components/EmptyIcons.tsx'
import { DetailPageSkeleton } from '../components/Skeletons.tsx'
import { VerifiedBadge } from '../components/VerifiedBadge.tsx'
import type { GlobalRole } from '../lib/authContext.ts'
import { supabase } from '../lib/supabase.ts'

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
      <Section maxWidth={960} variant="transparent" padding={0}>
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

  const academicDetails = [
    member.course,
    member.year ? `Year ${member.year}` : null,
    member.grad_year ? `Class of ${member.grad_year}` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const hasAcademic = Boolean(member.university || academicDetails)
  const hasLinks = Boolean(member.linkedin_url || member.github_url)
  const visibleSkills = member.skills ?? []
  const hasDetails = Boolean(
    member.bio || hasAcademic || hasLinks || member.achievements || visibleSkills.length > 0,
  )

  return (
    <Section maxWidth={960} variant="transparent" padding={0}>
      <VStack gap={6}>
        <Link href="/contributors" type="supporting">
          Back to contributors
        </Link>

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

        {hasDetails && (
          <Section padding={5}>
            <VStack gap={4}>
              {member.bio && (
                <VStack gap={1}>
                  <Heading level={2}>About</Heading>
                  <Text>{member.bio}</Text>
                </VStack>
              )}

              {member.bio && (hasAcademic || hasLinks) && <Divider />}

              {(hasAcademic || hasLinks) && (
                <Grid columns={{ minWidth: 220, max: 2 }} gap={4}>
                  {hasAcademic && (
                    <VStack gap={1}>
                      <Text type="label" color="secondary">
                        Academic
                      </Text>
                      {member.university && <Text>{member.university}</Text>}
                      {academicDetails && (
                        <Text type="supporting" color="secondary">
                          {academicDetails}
                        </Text>
                      )}
                    </VStack>
                  )}

                  {hasLinks && (
                    <VStack gap={1}>
                      <Text type="label" color="secondary">
                        Links
                      </Text>
                      <HStack gap={3} vAlign="center" wrap="wrap">
                        {member.linkedin_url && (
                          <Link href={member.linkedin_url} isExternalLink>
                            LinkedIn
                          </Link>
                        )}
                        {member.github_url && (
                          <HStack gap={1.5} vAlign="center">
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
                  )}
                </Grid>
              )}

              {member.achievements && (
                <>
                  {(member.bio || hasAcademic || hasLinks) && <Divider />}
                  <VStack gap={1}>
                    <Text type="label" color="secondary">
                      Achievements
                    </Text>
                    <Text>{member.achievements}</Text>
                  </VStack>
                </>
              )}

              {visibleSkills.length > 0 && (
                <>
                  {(member.bio || hasAcademic || hasLinks || member.achievements) && <Divider />}
                  <VStack gap={2}>
                    <Text type="label" color="secondary">
                      Skills
                    </Text>
                    <HStack gap={2} wrap="wrap">
                      {visibleSkills.map((skill) => (
                        <Token key={skill} label={skill} />
                      ))}
                    </HStack>
                  </VStack>
                </>
              )}
            </VStack>
          </Section>
        )}
      </VStack>
    </Section>
  )
}
