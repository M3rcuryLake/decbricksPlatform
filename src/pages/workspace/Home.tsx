import { useEffect, useState } from 'react'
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
import { Skeleton } from '@astryxdesign/core/Skeleton'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { Token } from '@astryxdesign/core/Token'
import { FolderIcon } from '@/components/icons/EmptyIcons.tsx'
import {
  BriefcaseIcon,
  HelpNavIcon,
  SlidersIcon,
  UserNavIcon,
  UsersNavIcon,
} from '@/components/icons/NavIcons.tsx'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge.tsx'
import { useAuth, type GlobalRole } from '@/lib/authContext.ts'
import { supabase } from '@/lib/supabase.ts'

type ProjectRole = 'lead' | 'exec_pm' | 'member'

type OpenProjectRow = {
  id: string
  title: string
  slug: string
  summary: string
  tech_stack: string[]
  member_slots: number
  created_at: string
}

type TeamMemberRow = {
  project_id: string
  role: ProjectRole
}

type DashboardData = {
  openProjects: OpenProjectRow[]
  openProjectsCount: number
  memberCountByProject: Map<string, number>
  assignmentsCount: number
  unreadCount: number
  pendingVerificationsCount: number
}

const ROLE_LABELS: Record<GlobalRole, string> = {
  contributor: 'Contributor',
  lead: 'Lead',
  exec_pm: 'EPM',
  admin: 'Admin',
}

const QUICK_ACTIONS = [
  { key: 'my-projects', label: 'My projects', href: '/my-projects', icon: BriefcaseIcon },
  { key: 'profile', label: 'Edit profile', href: '/me', icon: UserNavIcon },
  { key: 'contributors', label: 'Contributors', href: '/contributors', icon: UsersNavIcon },
  { key: 'settings', label: 'Settings', href: '/settings', icon: SlidersIcon },
  { key: 'help', label: 'Help', href: '/help', icon: HelpNavIcon },
] as const

const EMPTY_DASHBOARD: DashboardData = {
  openProjects: [],
  openProjectsCount: 0,
  memberCountByProject: new Map(),
  assignmentsCount: 0,
  unreadCount: 0,
  pendingVerificationsCount: 0,
}

export default function Home() {
  const { profile } = useAuth()
  const [data, setData] = useState<DashboardData>(EMPTY_DASHBOARD)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const userId = profile?.id
  const isAdmin = profile?.global_role === 'admin'
  const roleLabel = profile ? ROLE_LABELS[profile.global_role] : 'Contributor'
  const isVerified = profile?.status === 'active'

  useEffect(() => {
    if (!userId) return
    let cancelled = false

    void (async () => {
      setLoading(true)
      setError(null)

      const pendingQuery = isAdmin
        ? supabase
            .from('profiles')
            .select('id', { count: 'exact', head: true })
            .eq('status', 'applied')
        : Promise.resolve({ count: 0, error: null })

      const [projectsRes, teamRes, assignmentsRes, unreadRes, pendingRes] = await Promise.all([
        supabase
          .from('projects')
          .select('id, title, slug, summary, tech_stack, member_slots, created_at', {
            count: 'exact',
          })
          .eq('status', 'open')
          .order('created_at', { ascending: false })
          .limit(5),
        supabase.rpc('list_project_team'),
        supabase
          .from('project_members')
          .select('project_id', { count: 'exact', head: true })
          .eq('user_id', userId),
        supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .is('read_at', null),
        pendingQuery,
      ])

      if (cancelled) return

      const firstError =
        projectsRes.error ??
        teamRes.error ??
        assignmentsRes.error ??
        unreadRes.error ??
        pendingRes.error

      if (firstError) {
        setError(firstError.message)
      }

      const memberCounts = new Map<string, number>()
      for (const row of (teamRes.data ?? []) as TeamMemberRow[]) {
        if (row.role === 'member') {
          memberCounts.set(row.project_id, (memberCounts.get(row.project_id) ?? 0) + 1)
        }
      }

      setData({
        openProjects: (projectsRes.data ?? []) as OpenProjectRow[],
        openProjectsCount: projectsRes.count ?? 0,
        memberCountByProject: memberCounts,
        assignmentsCount: assignmentsRes.count ?? 0,
        unreadCount: unreadRes.count ?? 0,
        pendingVerificationsCount: pendingRes.count ?? 0,
      })
      setLoading(false)
    })()

    return () => {
      cancelled = true
    }
  }, [userId, isAdmin])

  const kpiItems = [
    {
      key: 'open-projects',
      label: 'Open projects',
      sublabel: 'Accepting applications',
      value: String(data.openProjectsCount),
      isAsync: true,
    },
    {
      key: 'assignments',
      label: 'Your assignments',
      sublabel: 'Active team builds',
      value: String(data.assignmentsCount),
      isAsync: true,
    },
    {
      key: 'unread',
      label: 'Unread notifications',
      sublabel: 'Inbox updates',
      value: String(data.unreadCount),
      isAsync: true,
    },
    isAdmin
      ? {
          key: 'pending-verifications',
          label: 'Pending verifications',
          sublabel: 'Awaiting admin review',
          value: String(data.pendingVerificationsCount),
          isAsync: true,
        }
      : {
          key: 'verification',
          label: 'Account status',
          sublabel: isVerified ? 'Eligible to apply' : 'Review in progress',
          value: isVerified ? 'Verified' : 'Pending',
          isAsync: false,
        },
  ]

  return (
    <Section width="100%" variant="transparent" padding={0}>
      <VStack gap={8}>
        <HStack gap={4} hAlign="between" vAlign="end" wrap="wrap">
          <VStack gap={2}>
            <HStack gap={2} vAlign="center" wrap="wrap">
              <Heading level={1}>
                {profile?.full_name
                  ? `Welcome back, ${profile.full_name}`
                  : 'Decbricks Contributor Platform'}
              </Heading>
              {isVerified ? (
                <VerifiedBadge />
              ) : (
                <Badge variant="neutral" label="Pending verification" />
              )}
              <Badge variant="info" label={roleLabel} />
            </HStack>
            <Text color="secondary">
              Signed in as{' '}
              <Text type="code" color="primary">
                @{profile?.handle ?? 'member'}
              </Text>
            </Text>
          </VStack>

          <Button label="Browse projects" variant="primary" href="/projects" />
        </HStack>

        {profile?.status === 'applied' && (
          <Banner
            status="info"
            title="Profile pending verification"
            description="You can explore the dashboard and browse projects now. Once an admin verifies your profile, you will get a Verified badge and can apply to open projects."
          />
        )}

        {profile?.status === 'rejected' && (
          <VStack gap={2} hAlign="start">
            <Banner
              status="warning"
              title="Verification needs an update"
              description={
                profile.status_reason
                  ? `Reviewer note: ${profile.status_reason} — Update your onboarding details and resubmit to unlock project applications.`
                  : 'Your previous submission was not verified yet. Update your onboarding details and resubmit to unlock project applications.'
              }
            />
            <Button label="Update onboarding" variant="secondary" href="/onboarding" />
          </VStack>
        )}

        {error && (
          <Banner
            status="error"
            title="Some workspace metrics could not load"
            description={error}
          />
        )}

        <Grid columns={{ minWidth: 220, max: 4 }} gap={4}>
          {kpiItems.map((item, index) => (
            <Card key={item.key} padding={5}>
              <VStack gap={2}>
                <Text type="label" color="secondary">
                  {item.label}
                </Text>
                {loading && item.isAsync ? (
                  <Skeleton width={72} height={36} radius={2} index={index} />
                ) : (
                  <Text color="primary" className="kpi-value" hasTabularNumbers>
                    {item.value}
                  </Text>
                )}
                <Text type="supporting" color="disabled">
                  {item.sublabel}
                </Text>
              </VStack>
            </Card>
          ))}
        </Grid>

        <Stack
          width="100%"
          className="grid grid-cols-1 lg:grid-cols-[1.65fr_1fr] gap-6 items-start"
        >
          <Card padding={6} width="100%">
            <VStack gap={4}>
              <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
                <Heading level={2}>Open builds</Heading>
                <Link href="/projects" size="sm">
                  View all projects
                </Link>
              </HStack>

              {loading ? (
                <VStack gap={4}>
                  {Array.from({ length: 3 }).map((_, i) => (
                    <VStack key={i} gap={3}>
                      <HStack gap={3} hAlign="between" vAlign="center">
                        <Skeleton width="48%" height={20} radius={2} index={i} />
                        <Skeleton width={96} height={16} radius={1} index={i} />
                      </HStack>
                      <Skeleton width="92%" height={14} radius={1} index={i + 1} />
                      <HStack gap={2}>
                        <Skeleton width={64} height={24} radius={2} index={i + 2} />
                        <Skeleton width={72} height={24} radius={2} index={i + 2} />
                      </HStack>
                      {i < 2 && <Divider />}
                    </VStack>
                  ))}
                </VStack>
              ) : data.openProjects.length === 0 ? (
                <EmptyState
                  icon={<FolderIcon />}
                  title="No open builds right now"
                  description="New client and internal builds will appear here as soon as slots open."
                  actions={<Button label="View all projects" variant="secondary" href="/projects" />}
                  isCompact
                />
              ) : (
                <VStack gap={4}>
                  {data.openProjects.map((project, index) => {
                    const memberCount = data.memberCountByProject.get(project.id) ?? 0
                    const openSlots = Math.max(0, project.member_slots - memberCount)
                    const techStack = (project.tech_stack ?? []).slice(0, 3)

                    return (
                      <VStack key={project.id} gap={4}>
                        <VStack gap={3}>
                          <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
                            <Link
                              href={`/projects/${project.slug}`}
                              weight="semibold"
                              color="primary"
                            >
                              {project.title}
                            </Link>
                            <HStack gap={2} vAlign="center">
                              <HStack className="slot-meter" aria-hidden>
                                {Array.from({ length: project.member_slots }).map((_, idx) => (
                                  <Stack
                                    key={idx}
                                    className={
                                      idx < memberCount
                                        ? 'slot-tick slot-tick-filled'
                                        : 'slot-tick'
                                    }
                                  />
                                ))}
                              </HStack>
                              <Text type="code" size="sm" color="secondary" hasTabularNumbers>
                                {openSlots}/{project.member_slots} open
                              </Text>
                            </HStack>
                          </HStack>

                          {project.summary && (
                            <Text color="secondary" maxLines={2}>
                              {project.summary}
                            </Text>
                          )}

                          <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                            {techStack.length > 0 ? (
                              <HStack gap={1.5} wrap="wrap">
                                {techStack.map((tech) => (
                                  <Token key={tech} label={tech} size="sm" />
                                ))}
                              </HStack>
                            ) : (
                              <Text type="supporting" color="disabled">
                                Open build
                              </Text>
                            )}
                            <Link href={`/projects/${project.slug}`} type="supporting">
                              View build →
                            </Link>
                          </HStack>
                        </VStack>
                        {index < data.openProjects.length - 1 && <Divider />}
                      </VStack>
                    )
                  })}
                </VStack>
              )}
            </VStack>
          </Card>

          <VStack gap={5} width="100%">
            {isAdmin && (
              <Card padding={6} width="100%">
                <VStack gap={4}>
                  <VStack gap={1.5}>
                    <HStack gap={2} hAlign="between" vAlign="center">
                      <Heading level={3}>Review queue</Heading>
                      {loading ? (
                        <Skeleton width={32} height={22} radius="rounded" index={0} />
                      ) : (
                        <Badge
                          variant={data.pendingVerificationsCount > 0 ? 'warning' : 'neutral'}
                          label={String(data.pendingVerificationsCount)}
                        />
                      )}
                    </HStack>
                    {loading ? (
                      <Skeleton width="84%" height={16} radius={1} index={1} />
                    ) : (
                      <Text color="secondary">
                        {data.pendingVerificationsCount === 0
                          ? 'All contributor applications have been reviewed.'
                          : data.pendingVerificationsCount === 1
                            ? '1 contributor application awaiting verification.'
                            : `${data.pendingVerificationsCount} contributor applications awaiting verification.`}
                      </Text>
                    )}
                  </VStack>

                  <HStack gap={2} wrap="wrap">
                    <Button
                      label="Review applications"
                      variant="primary"
                      size="sm"
                      href="/admin/users"
                    />
                    <Button label="Audit log" variant="secondary" size="sm" href="/admin/audit" />
                  </HStack>
                </VStack>
              </Card>
            )}

            <Card padding={6} width="100%">
              <VStack gap={3}>
                <Heading level={3}>Quick actions</Heading>
                <List hasDividers edge="flush">
                  {QUICK_ACTIONS.map((action) => {
                    const Icon = action.icon
                    return (
                      <ListItem
                        key={action.key}
                        itemKey={action.key}
                        label={action.label}
                        startContent={<Icon />}
                        href={action.href}
                      />
                    )
                  })}
                </List>
              </VStack>
            </Card>

            {profile && (
              <Card padding={6} width="100%">
                <VStack gap={3}>
                  <HStack gap={2} hAlign="between" vAlign="center">
                    <Heading level={3}>Contributor profile</Heading>
                    {isVerified ? (
                      <VerifiedBadge />
                    ) : (
                      <Badge variant="warning" label="Pending" />
                    )}
                  </HStack>
                  <Text color="secondary">
                    {profile.university
                      ? `${profile.university}${profile.course ? ` · ${profile.course}` : ''}`
                      : 'Complete your academic details and skills to stand out to project leads.'}
                  </Text>
                  <HStack gap={2} wrap="wrap">
                    <Button label="View profile" variant="secondary" size="sm" href="/me" />
                    <Button label="Account settings" variant="ghost" size="sm" href="/settings" />
                  </HStack>
                </VStack>
              </Card>
            )}
          </VStack>
        </Stack>
      </VStack>
    </Section>
  )
}
