import { useEffect, useState } from 'react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Divider } from '@astryxdesign/core/Divider'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { Link } from '@astryxdesign/core/Link'
import { Section } from '@astryxdesign/core/Section'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { ClipboardIcon, FolderIcon } from '@/components/icons/EmptyIcons.tsx'
import { ListSkeleton } from '@/components/ui/Skeletons.tsx'
import { useAuth } from '@/lib/authContext.ts'
import { supabase } from '@/lib/supabase.ts'

type ProjectStatus = 'draft' | 'open' | 'in_progress' | 'paused' | 'completed'
type ProjectRole = 'lead' | 'exec_pm' | 'member'
type ApplicationStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn'

type JoinedProject = {
  id: string
  title: string
  slug: string
  status: ProjectStatus
  summary: string
}

type MembershipRow = {
  project_id: string
  role: ProjectRole
  joined_at: string
  projects: JoinedProject | JoinedProject[] | null
}

type ApplicationRow = {
  id: string
  project_id: string
  status: ApplicationStatus
  note: string
  created_at: string
  decided_at: string | null
  projects: Pick<JoinedProject, 'id' | 'title' | 'slug' | 'status'> | Pick<JoinedProject, 'id' | 'title' | 'slug' | 'status'>[] | null
}

const PROJECT_STATUS_META: Record<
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

const APP_STATUS_META: Record<
  ApplicationStatus,
  { label: string; variant: 'neutral' | 'info' | 'success' | 'warning' | 'error' }
> = {
  pending: { label: 'Pending', variant: 'warning' },
  accepted: { label: 'Accepted', variant: 'success' },
  rejected: { label: 'Rejected', variant: 'error' },
  withdrawn: { label: 'Withdrawn', variant: 'neutral' },
}

function unwrapSingle<T>(value: T | T[] | null): T | null {
  if (!value) return null
  return Array.isArray(value) ? (value[0] ?? null) : value
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export default function MyProjects() {
  const { profile } = useAuth()
  const [memberships, setMemberships] = useState<MembershipRow[]>([])
  const [applications, setApplications] = useState<ApplicationRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!profile?.id) return
    let cancelled = false

    void (async () => {
      setLoading(true)
      setError(null)

      const memberQuery = supabase
        .from('project_members')
        .select('project_id, role, joined_at, projects ( id, title, slug, status, summary )')
        .eq('user_id', profile.id)
        .order('joined_at', { ascending: false })

      // Applications table is introduced in M4; gracefully resolve empty if not migrated yet.
      const applicationsQuery = supabase
        .from('applications')
        .select('id, project_id, status, note, created_at, decided_at, projects ( id, title, slug, status )')
        .eq('user_id', profile.id)
        .order('created_at', { ascending: false })

      const [memberRes, appRes] = await Promise.all([memberQuery, applicationsQuery])

      if (cancelled) return

      if (memberRes.error) {
        setError(memberRes.error.message)
        setMemberships([])
        setApplications([])
        setLoading(false)
        return
      }

      setMemberships((memberRes.data ?? []) as MembershipRow[])
      setApplications(appRes.error ? [] : ((appRes.data ?? []) as ApplicationRow[]))
      setLoading(false)
    })()

    return () => {
      cancelled = true
    }
  }, [profile?.id])

  const validMemberships = memberships.filter((m) => unwrapSingle(m.projects) !== null)

  return (
    <Section width="100%" variant="transparent" padding={0}>
      <VStack gap={8}>
        <HStack gap={4} hAlign="between" vAlign="end" wrap="wrap">
          <VStack gap={1}>
            <Heading level={1}>My projects</Heading>
            <Text color="secondary">
              Track projects you are assigned to and applications you have submitted.
            </Text>
          </VStack>
          <Button label="Browse projects" variant="secondary" size="sm" href="/projects" />
        </HStack>

        {error && (
          <Banner status="error" title="Could not load your projects" description={error} />
        )}

        {loading ? (
          <ListSkeleton rows={4} />
        ) : !error ? (
          <VStack gap={6}>
            <Section padding={5}>
              <VStack gap={4}>
                <Heading level={2}>Assigned projects</Heading>

                {validMemberships.length === 0 ? (
                  <EmptyState
                    icon={<FolderIcon />}
                    title="No assigned projects yet"
                    description="You are not currently assigned to any Decbricks projects."
                    actions={<Button label="Browse projects" variant="primary" href="/projects" />}
                    isCompact
                  />
                ) : (
                  <VStack gap={3}>
                    {validMemberships.map((row) => {
                      const project = unwrapSingle(row.projects)
                      if (!project) return null
                      const roleMeta = ROLE_META[row.role]
                      const statusMeta = PROJECT_STATUS_META[project.status]

                      return (
                        <Card key={row.project_id} padding={4}>
                          <VStack gap={2}>
                            <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
                              <Link href={`/projects/${project.slug}`} weight="semibold" color="primary">
                                {project.title}
                              </Link>
                              <HStack gap={2} vAlign="center" wrap="wrap">
                                <Badge variant={roleMeta.variant} label={roleMeta.label} />
                                <Badge variant={statusMeta.variant} label={statusMeta.label} />
                              </HStack>
                            </HStack>
                            {project.summary && (
                              <Text color="secondary" maxLines={2}>
                                {project.summary}
                              </Text>
                            )}
                            <Text type="supporting" color="disabled" hasTabularNumbers>
                              Joined {formatDate(row.joined_at)}
                            </Text>
                          </VStack>
                        </Card>
                      )
                    })}
                  </VStack>
                )}
              </VStack>
            </Section>

            <Divider />

            <Section padding={5}>
              <VStack gap={4}>
                <Heading level={2}>My applications</Heading>

                {applications.length === 0 ? (
                  <EmptyState
                    icon={<ClipboardIcon />}
                    title="No applications yet"
                    description="Project applications you submit will appear here."
                    actions={<Button label="Browse projects" variant="secondary" href="/projects" />}
                    isCompact
                  />
                ) : (
                  <VStack gap={3}>
                    {applications.map((app) => {
                      const project = unwrapSingle(app.projects)
                      const appMeta = APP_STATUS_META[app.status]

                      return (
                        <Card key={app.id} padding={4}>
                          <VStack gap={2}>
                            <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
                              {project ? (
                                <Link href={`/projects/${project.slug}`} weight="semibold" color="primary">
                                  {project.title}
                                </Link>
                              ) : (
                                <Text weight="semibold">Project</Text>
                              )}
                              <Badge variant={appMeta.variant} label={appMeta.label} />
                            </HStack>
                            {app.note && (
                              <Text color="secondary" maxLines={2}>
                                {app.note}
                              </Text>
                            )}
                            <Text type="supporting" color="disabled" hasTabularNumbers>
                              Submitted {formatDate(app.created_at)}
                            </Text>
                          </VStack>
                        </Card>
                      )
                    })}
                  </VStack>
                )}
              </VStack>
            </Section>
          </VStack>
        ) : null}
      </VStack>
    </Section>
  )
}
