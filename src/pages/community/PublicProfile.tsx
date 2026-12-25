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
import { List, ListItem } from '@astryxdesign/core/List'
import { Section } from '@astryxdesign/core/Section'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { Token } from '@astryxdesign/core/Token'
import { SearchIcon } from '@/components/icons/EmptyIcons.tsx'
import { GitHubIcon, LinkedInIcon } from '@/components/icons/NavIcons.tsx'
import { DetailPageSkeleton } from '@/components/ui/Skeletons.tsx'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge.tsx'
import type { AvailabilityStatus, GlobalRole } from '@/lib/authContext.ts'
import { AVAILABILITY_META } from '@/lib/skillMatch.ts'
import { supabase } from '@/lib/supabase.ts'

type ContributorSummary = {
  completed_projects: number
  active_projects: number
  review_count: number
  avg_rating: number | null
  shipped_projects: Array<{ title: string; slug: string; role: string }>
}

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
  availability: AvailabilityStatus | null
  weekly_hours: number | null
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
  summary: ContributorSummary | null
  error: string | null
}

export default function PublicProfile() {
  const { handle } = useParams<{ handle: string }>()
  const [state, setState] = useState<FetchState>({
    handle: null,
    member: null,
    summary: null,
    error: null,
  })

  useEffect(() => {
    if (!handle) return

    let cancelled = false
    void Promise.all([
      supabase.rpc('search_directory', {
        p_handle: handle,
        p_limit: 1,
        p_offset: 0,
      }),
      supabase.rpc('get_contributor_summary', {
        p_handle: handle,
      }),
    ]).then(([dirRes, sumRes]) => {
      if (cancelled) return
      if (dirRes.error) {
        setState({ handle, member: null, summary: null, error: dirRes.error.message })
        return
      }
      const rows = (dirRes.data ?? []) as PublicMember[]
      const sumRow =
        !sumRes.error && Array.isArray(sumRes.data) && sumRes.data[0]
          ? (sumRes.data[0] as ContributorSummary)
          : null
      setState({
        handle,
        member: rows[0] ?? null,
        summary: sumRow
          ? {
              completed_projects: Number(sumRow.completed_projects ?? 0),
              active_projects: Number(sumRow.active_projects ?? 0),
              review_count: Number(sumRow.review_count ?? 0),
              avg_rating: sumRow.avg_rating !== null ? Number(sumRow.avg_rating) : null,
              shipped_projects: Array.isArray(sumRow.shipped_projects)
                ? sumRow.shipped_projects
                : [],
            }
          : null,
        error: null,
      })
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
  const summary = loading ? null : state.summary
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
  const hasSummary = Boolean(
    summary && (summary.completed_projects > 0 || summary.active_projects > 0 || summary.review_count > 0),
  )
  const hasLeft = Boolean(member.bio || visibleSkills.length > 0 || member.achievements || hasSummary)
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
                {member.availability && (
                  <Badge
                    variant={AVAILABILITY_META[member.availability].variant}
                    label={
                      member.weekly_hours !== null && member.weekly_hours !== undefined
                        ? `${AVAILABILITY_META[member.availability].label} · ${member.weekly_hours}h/wk`
                        : AVAILABILITY_META[member.availability].label
                    }
                  />
                )}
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

                {hasSummary && summary && (
                  <Card padding={5}>
                    <VStack gap={4}>
                      <Heading level={2}>Shipped track record</Heading>
                      <Grid columns={{ minWidth: 120, max: 3 }} gap={3}>
                        <VStack gap={0.5}>
                          <Text type="label" color="secondary">
                            Completed
                          </Text>
                          <Text className="kpi-value">{summary.completed_projects}</Text>
                        </VStack>
                        <VStack gap={0.5}>
                          <Text type="label" color="secondary">
                            Active builds
                          </Text>
                          <Text className="kpi-value">{summary.active_projects}</Text>
                        </VStack>
                        <VStack gap={0.5}>
                          <Text type="label" color="secondary">
                            Avg rating
                          </Text>
                          <Text className="kpi-value">
                            {summary.avg_rating !== null ? `${summary.avg_rating}/5` : '—'}
                          </Text>
                        </VStack>
                      </Grid>
                      {summary.shipped_projects.length > 0 && (
                        <>
                          <Divider />
                          <List hasDividers edge="flush">
                            {summary.shipped_projects.map((proj) => (
                              <ListItem
                                key={proj.slug}
                                label={
                                  <Link href={`/projects/${proj.slug}`} weight="semibold" color="primary">
                                    {proj.title}
                                  </Link>
                                }
                                endContent={<Badge variant="neutral" label={proj.role} />}
                              />
                            ))}
                          </List>
                        </>
                      )}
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
