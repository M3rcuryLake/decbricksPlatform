import { useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { Avatar } from '@astryxdesign/core/Avatar'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { Heading } from '@astryxdesign/core/Heading'
import { Link } from '@astryxdesign/core/Link'
import { Section } from '@astryxdesign/core/Section'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { Token } from '@astryxdesign/core/Token'
import { useAuth } from '../lib/authContext.ts'
import { supabase } from '../lib/supabase.ts'

type ProjectStatus = 'draft' | 'open' | 'in_progress' | 'paused' | 'completed'
type ProjectRole = 'lead' | 'exec_pm' | 'member'

type ProjectRow = {
  id: string
  title: string
  slug: string
  status: ProjectStatus
  summary: string
  tech_stack: string[]
  member_slots: number
  created_at: string
  updated_at: string
}

type TeamMemberRow = {
  project_id: string
  user_id: string
  role: ProjectRole
  handle: string | null
  full_name: string | null
  avatar_url: string | null
}

const STATUS_META: Record<
  ProjectStatus,
  { label: string; variant: 'neutral' | 'info' | 'success' | 'warning' }
> = {
  draft: { label: 'Draft', variant: 'neutral' },
  open: { label: 'Open', variant: 'success' },
  in_progress: { label: 'In progress', variant: 'info' },
  paused: { label: 'Paused', variant: 'warning' },
  completed: { label: 'Completed', variant: 'neutral' },
}

const ROLE_META: Record<ProjectRole, { label: string; variant: 'info' | 'purple' | 'neutral' }> = {
  lead: { label: 'Lead', variant: 'purple' },
  exec_pm: { label: 'EPM', variant: 'info' },
  member: { label: 'Member', variant: 'neutral' },
}

function NotFoundCard() {
  return (
    <Section maxWidth={640} variant="transparent" padding={0}>
      <Card padding={6}>
        <VStack gap={3}>
          <Heading level={1}>Project not found</Heading>
          <Text color="secondary">
            This project could not be found or is not available to your account.
          </Text>
          <HStack gap={2}>
            <Link href="/projects">Back to projects</Link>
          </HStack>
        </VStack>
      </Card>
    </Section>
  )
}

function RosterMemberRow({ member }: { member: TeamMemberRow }) {
  const roleMeta = ROLE_META[member.role]
  const displayName = member.full_name ?? (member.handle ? `@${member.handle}` : 'Member')

  return (
    <HStack gap={3} vAlign="center" hAlign="between" wrap="wrap">
      <HStack gap={3} vAlign="center">
        <Avatar src={member.avatar_url ?? undefined} name={displayName} size="sm" />
        <VStack gap={0.5}>
          {member.handle ? (
            <Link href={`/u/${member.handle}`} weight="semibold" color="primary">
              {member.full_name ?? `@${member.handle}`}
            </Link>
          ) : (
            <Text weight="semibold">{displayName}</Text>
          )}
          {member.handle && (
            <Text type="code" color="secondary">
              @{member.handle}
            </Text>
          )}
        </VStack>
      </HStack>
      <Badge variant={roleMeta.variant} label={roleMeta.label} />
    </HStack>
  )
}

type DetailState = {
  slug: string | null
  project: ProjectRow | null
  team: TeamMemberRow[]
  error: string | null
}

type BriefState = {
  projectId: string | null
  brief: string | null
  loading: boolean
  error: string | null
}

export default function ProjectDetail() {
  const { slug } = useParams<{ slug: string }>()
  const { profile } = useAuth()

  const [detail, setDetail] = useState<DetailState>({
    slug: null,
    project: null,
    team: [],
    error: null,
  })

  const [briefState, setBriefState] = useState<BriefState>({
    projectId: null,
    brief: null,
    loading: false,
    error: null,
  })

  useEffect(() => {
    if (!slug) return
    let cancelled = false

    void (async () => {
      const { data: projectData, error: projectError } = await supabase
        .from('projects')
        .select('id, title, slug, status, summary, tech_stack, member_slots, created_at, updated_at')
        .eq('slug', slug)
        .maybeSingle()

      if (cancelled) return

      if (projectError) {
        setDetail({ slug, project: null, team: [], error: projectError.message })
        return
      }

      if (!projectData) {
        setDetail({ slug, project: null, team: [], error: null })
        return
      }

      const project = projectData as ProjectRow
      const { data: teamData, error: teamError } = await supabase.rpc('list_project_team', {
        p_project_ids: [project.id],
      })

      if (cancelled) return

      if (teamError) {
        setDetail({ slug, project, team: [], error: teamError.message })
        return
      }

      setDetail({
        slug,
        project,
        team: (teamData ?? []) as TeamMemberRow[],
        error: null,
      })
    })()

    return () => {
      cancelled = true
    }
  }, [slug])

  const detailReady = Boolean(slug && detail.slug === slug)
  const project = detailReady ? detail.project : null
  const team = detailReady ? detail.team : []
  const isAdmin = profile?.global_role === 'admin'
  const isTeamMember = Boolean(
    profile?.id && team.some((member) => member.user_id === profile.id),
  )
  const canReadBrief = Boolean(project && (isAdmin || isTeamMember))

  useEffect(() => {
    if (!project || !canReadBrief) return
    let cancelled = false

    void (async () => {
      setBriefState({ projectId: project.id, brief: null, loading: true, error: null })
      const { data, error } = await supabase.rpc('get_project_brief', {
        p_project: project.id,
      })

      if (cancelled) return

      if (error) {
        setBriefState({ projectId: project.id, brief: null, loading: false, error: error.message })
        return
      }

      setBriefState({
        projectId: project.id,
        brief: typeof data === 'string' ? data : '',
        loading: false,
        error: null,
      })
    })()

    return () => {
      cancelled = true
    }
  }, [project, canReadBrief])

  if (!slug) {
    return <NotFoundCard />
  }

  if (!detailReady) {
    return (
      <Section maxWidth={960} variant="transparent" padding={0}>
        <Text color="secondary">Loading project…</Text>
      </Section>
    )
  }

  if (detail.error) {
    return (
      <Section maxWidth={960} variant="transparent" padding={0}>
        <VStack gap={4}>
          <Banner status="error" title="Could not load project" description={detail.error} />
          <Link href="/projects">Back to projects</Link>
        </VStack>
      </Section>
    )
  }

  if (!project) {
    return <NotFoundCard />
  }

  const statusMeta = STATUS_META[project.status]
  const leads = team.filter((m) => m.role === 'lead')
  const epms = team.filter((m) => m.role === 'exec_pm')
  const members = team.filter((m) => m.role === 'member')
  const openSlots = Math.max(0, project.member_slots - members.length)
  const techStack = project.tech_stack ?? []
  const briefLoaded = briefState.projectId === project.id && !briefState.loading

  return (
    <Section maxWidth={960} variant="transparent" padding={0}>
      <VStack gap={6}>
        <Link href="/projects" type="supporting">
          Back to projects
        </Link>

        <VStack gap={2}>
          <HStack gap={3} vAlign="center" wrap="wrap">
            <Heading level={1}>{project.title}</Heading>
            <Badge variant={statusMeta.variant} label={statusMeta.label} />
          </HStack>
          <HStack gap={3} vAlign="center" wrap="wrap">
            <Text type="code" color="secondary">
              {project.slug}
            </Text>
            <Text type="code" color="primary" hasTabularNumbers>
              {openSlots} / {project.member_slots} slots open
            </Text>
          </HStack>
        </VStack>

        <Section padding={5}>
          <VStack gap={4}>
            <VStack gap={1}>
              <Heading level={2}>Summary</Heading>
              <Text color={project.summary ? 'primary' : 'secondary'}>
                {project.summary || 'No public summary provided yet.'}
              </Text>
            </VStack>

            {techStack.length > 0 && (
              <>
                <Divider />
                <VStack gap={2}>
                  <Text type="label" color="secondary">
                    Tech stack
                  </Text>
                  <HStack gap={2} wrap="wrap">
                    {techStack.map((tech) => (
                      <Token key={tech} label={tech} />
                    ))}
                  </HStack>
                </VStack>
              </>
            )}
          </VStack>
        </Section>

        <Section padding={5}>
          <VStack gap={4}>
            <Heading level={2}>Project team</Heading>

            <VStack gap={3}>
              <VStack gap={2}>
                <Text type="label" color="secondary">
                  Lead
                </Text>
                {leads.length > 0 ? (
                  leads.map((m) => <RosterMemberRow key={m.user_id} member={m} />)
                ) : (
                  <Text type="supporting" color="disabled">
                    No Lead assigned
                  </Text>
                )}
              </VStack>

              <Divider />

              <VStack gap={2}>
                <Text type="label" color="secondary">
                  Executive PM
                </Text>
                {epms.length > 0 ? (
                  epms.map((m) => <RosterMemberRow key={m.user_id} member={m} />)
                ) : (
                  <Text type="supporting" color="disabled">
                    No EPM assigned
                  </Text>
                )}
              </VStack>

              <Divider />

              <VStack gap={2}>
                <Text type="label" color="secondary">
                  Members ({members.length} / {project.member_slots})
                </Text>
                {members.length > 0 ? (
                  <VStack gap={3}>
                    {members.map((m) => (
                      <RosterMemberRow key={m.user_id} member={m} />
                    ))}
                  </VStack>
                ) : (
                  <Text type="supporting" color="disabled">
                    No members allocated yet
                  </Text>
                )}
              </VStack>
            </VStack>
          </VStack>
        </Section>

        {canReadBrief ? (
          <Card padding={5}>
            <VStack gap={3}>
              <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                <Heading level={2}>Confidential Project Brief</Heading>
                <Badge variant="warning" label="Confidential · Audited" />
              </HStack>
              <Text type="supporting" color="secondary">
                Access to this confidential brief is restricted to assigned project members and
                administrators, and every read is recorded in the audit log.
              </Text>
              <Divider />
              {!briefLoaded ? (
                <Text color="secondary">Loading confidential brief…</Text>
              ) : briefState.error ? (
                <Banner
                  status="error"
                  title="Could not load confidential brief"
                  description={briefState.error}
                />
              ) : briefState.brief ? (
                <Text as="p" className="whitespace-pre-wrap">
                  {briefState.brief}
                </Text>
              ) : (
                <Text color="secondary">No confidential brief has been written yet.</Text>
              )}
            </VStack>
          </Card>
        ) : (
          <Card variant="muted" padding={5}>
            <VStack gap={1}>
              <Heading level={2}>Confidential Project Brief</Heading>
              <Text color="secondary">
                Confidential brief is available to assigned project members only.
              </Text>
            </VStack>
          </Card>
        )}
      </VStack>
    </Section>
  )
}
