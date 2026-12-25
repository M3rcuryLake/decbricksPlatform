import { useEffect, useMemo, useState } from 'react'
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
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Switch } from '@astryxdesign/core/Switch'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Token } from '@astryxdesign/core/Token'
import { FolderIcon } from '@/components/icons/EmptyIcons.tsx'
import { CardGridSkeleton } from '@/components/ui/Skeletons.tsx'
import { useAuth } from '@/lib/authContext.ts'
import { computeSkillMatch } from '@/lib/skillMatch.ts'
import { supabase } from '@/lib/supabase.ts'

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
}

type TeamMemberRow = {
  project_id: string
  user_id: string
  role: ProjectRole
  handle: string | null
  full_name: string | null
  avatar_url: string | null
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
]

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

export default function Projects() {
  const { profile } = useAuth()
  const [projects, setProjects] = useState<ProjectRow[]>([])
  const [teamByProject, setTeamByProject] = useState<Map<string, TeamMemberRow[]>>(new Map())
  const [mySkills, setMySkills] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [techFilter, setTechFilter] = useState('')
  const [openOnly, setOpenOnly] = useState(false)

  useEffect(() => {
    let cancelled = false

    void (async () => {
      setLoading(true)
      setError(null)

      const [projectsRes, teamRes, skillsRes] = await Promise.all([
        supabase
          .from('projects')
          .select('id, title, slug, status, summary, tech_stack, member_slots, created_at')
          .neq('status', 'draft')
          .order('created_at', { ascending: false }),
        supabase.rpc('list_project_team'),
        profile?.id
          ? supabase.from('profile_skills').select('skills(name)').eq('user_id', profile.id)
          : Promise.resolve({ data: null, error: null }),
      ])

      if (cancelled) return

      if (projectsRes.error) {
        setError(projectsRes.error.message)
        setProjects([])
        setTeamByProject(new Map())
        setLoading(false)
        return
      }

      if (teamRes.error) {
        setError(teamRes.error.message)
        setProjects([])
        setTeamByProject(new Map())
        setLoading(false)
        return
      }

      const grouped = new Map<string, TeamMemberRow[]>()
      for (const member of (teamRes.data ?? []) as TeamMemberRow[]) {
        const list = grouped.get(member.project_id)
        if (list) list.push(member)
        else grouped.set(member.project_id, [member])
      }

      if (Array.isArray(skillsRes.data)) {
        const names = (skillsRes.data as Array<{ skills: { name: string } | { name: string }[] | null }>)
          .map((row) => (Array.isArray(row.skills) ? row.skills[0]?.name : row.skills?.name))
          .filter((n): n is string => Boolean(n))
        setMySkills(names)
      }

      setProjects((projectsRes.data ?? []) as ProjectRow[])
      setTeamByProject(grouped)
      setLoading(false)
    })()

    return () => {
      cancelled = true
    }
  }, [profile?.id])

  const filteredProjects = useMemo(() => {
    const query = techFilter.trim().toLowerCase()

    return projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) {
        return false
      }

      if (query) {
        const hasMatch = (p.tech_stack ?? []).some((tech) => tech.toLowerCase().includes(query))
        if (!hasMatch) return false
      }

      if (openOnly) {
        const team = teamByProject.get(p.id) ?? []
        const memberCount = team.filter((m) => m.role === 'member').length
        const openSlots = Math.max(0, p.member_slots - memberCount)
        if (p.status !== 'open' || openSlots <= 0) return false
      }

      return true
    })
  }, [projects, teamByProject, statusFilter, techFilter, openOnly])

  const hasActiveFilters = statusFilter !== 'all' || techFilter.trim().length > 0 || openOnly

  function clearFilters() {
    setStatusFilter('all')
    setTechFilter('')
    setOpenOnly(false)
  }

  return (
    <Section width="100%" variant="transparent" padding={0}>
      <VStack gap={8}>
        <HStack gap={4} hAlign="between" vAlign="end" wrap="wrap">
          <VStack gap={1}>
            <Heading level={1}>Projects</Heading>
            <Text color="secondary">
              Explore active Decbricks builds, tech stacks, teams, and open contributor slots.
            </Text>
          </VStack>
          <HStack gap={3} vAlign="center" wrap="wrap">
            {!loading && !error && (
              <Text type="supporting" color="secondary" hasTabularNumbers>
                {filteredProjects.length} of {projects.length} shown
              </Text>
            )}
            <Button
              label="Clear filters"
              variant="secondary"
              size="sm"
              isDisabled={!hasActiveFilters}
              onClick={clearFilters}
            />
          </HStack>
        </HStack>

        <Card padding={4}>
          <Grid columns={{ minWidth: 220, max: 3 }} gap={4}>
            <Selector
              label="Status"
              value={statusFilter}
              options={STATUS_OPTIONS}
              onChange={(val) => setStatusFilter(val ?? 'all')}
            />
            <TextInput
              label="Tech stack"
              type="search"
              placeholder="e.g. React, Postgres, Python"
              value={techFilter}
              hasClear
              onChange={setTechFilter}
            />
            <VStack vAlign="end" paddingBlockEnd={2}>
              <Switch
                label="Open for applications only"
                value={openOnly}
                onChange={setOpenOnly}
              />
            </VStack>
          </Grid>
        </Card>

        {error && (
          <Banner status="error" title="Could not load projects" description={error} />
        )}

        {loading ? (
          <CardGridSkeleton count={6} />
        ) : !error && filteredProjects.length === 0 ? (
          <EmptyState
            icon={<FolderIcon />}
            title="No projects found"
            description={
              hasActiveFilters
                ? 'No projects match your current filters.'
                : 'No projects are currently published.'
            }
            actions={
              hasActiveFilters ? (
                <Button label="Clear filters" variant="secondary" onClick={clearFilters} />
              ) : (
                <Button label="Go to dashboard" variant="secondary" href="/" />
              )
            }
          />
        ) : !error ? (
          <Card
            variant="transparent"
            padding={0}
            className="block columns-1 gap-4 md:columns-2 xl:columns-3"
          >
            {filteredProjects.map((p) => {
              const team = teamByProject.get(p.id) ?? []
              const epm = team.find((m) => m.role === 'exec_pm')
              const allocatedMembers = team.filter((m) => m.role === 'member')
              const memberCount = allocatedMembers.length
              const openSlots = Math.max(0, p.member_slots - memberCount)
              const statusMeta = STATUS_META[p.status]
              const techStack = p.tech_stack ?? []
              const match = computeSkillMatch(techStack, mySkills)

              return (
                <Card key={p.id} padding={5} className="mb-4 break-inside-avoid card-interactive">
                  <VStack gap={3}>
                    <HStack gap={2} hAlign="between" vAlign="start" wrap="wrap">
                      <Link href={`/projects/${p.slug}`} weight="semibold" color="primary">
                        {p.title}
                      </Link>
                      <HStack gap={1.5} vAlign="center" wrap="wrap">
                        {match.matched > 0 && (
                          <Badge
                            variant="info"
                            label={`${match.matched}/${match.total} skill match`}
                          />
                        )}
                        <Badge variant={statusMeta.variant} label={statusMeta.label} />
                      </HStack>
                    </HStack>

                    {p.summary && (
                      <Text color="secondary" maxLines={3}>
                        {p.summary}
                      </Text>
                    )}

                    {techStack.length > 0 && (
                      <HStack gap={1.5} vAlign="center" wrap="wrap">
                        {techStack.slice(0, 4).map((tech) => (
                          <Token key={tech} label={tech} size="sm" />
                        ))}
                        {techStack.length > 4 && (
                          <Badge variant="neutral" label={`+${techStack.length - 4}`} />
                        )}
                      </HStack>
                    )}

                    <HStack gap={2} hAlign="between" vAlign="center">
                      <HStack className="slot-meter" aria-hidden>
                        {Array.from({ length: Math.max(0, p.member_slots) }, (_, idx) => (
                          <Stack
                            key={idx}
                            className={idx < memberCount ? 'slot-tick slot-tick-filled' : 'slot-tick'}
                          />
                        ))}
                      </HStack>
                      <Text type="code" color="secondary" hasTabularNumbers>
                        {openSlots}/{p.member_slots} open
                      </Text>
                    </HStack>

                    <Divider />

                    <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                      {epm || allocatedMembers.length > 0 ? (
                        <HStack gap={2} vAlign="center" wrap="wrap">
                          {epm &&
                            (epm.handle ? (
                              <Link href={`/u/${epm.handle}`} type="supporting">
                                EPM @{epm.handle}
                              </Link>
                            ) : (
                              <Text type="supporting" color="secondary">
                                EPM {epm.full_name ?? 'Assigned'}
                              </Text>
                            ))}
                          {allocatedMembers.slice(0, 3).map((member) =>
                            member.handle ? (
                              <Link
                                key={member.user_id}
                                href={`/u/${member.handle}`}
                                type="supporting"
                              >
                                @{member.handle}
                              </Link>
                            ) : (
                              <Text key={member.user_id} type="supporting" color="secondary">
                                {member.full_name ?? 'Member'}
                              </Text>
                            ),
                          )}
                          {allocatedMembers.length > 3 && (
                            <Text type="supporting" color="secondary" hasTabularNumbers>
                              +{allocatedMembers.length - 3}
                            </Text>
                          )}
                        </HStack>
                      ) : (
                        <Text type="supporting" color="disabled">
                          {p.status === 'open'
                            ? 'Open for team applications'
                            : 'Team pending assignment'}
                        </Text>
                      )}
                      <Link href={`/projects/${p.slug}`} type="supporting">
                        Details →
                      </Link>
                    </HStack>
                  </VStack>
                </Card>
              )
            })}
          </Card>
        ) : null}
      </VStack>
    </Section>
  )
}
