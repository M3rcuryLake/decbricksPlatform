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
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Switch } from '@astryxdesign/core/Switch'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { Token } from '@astryxdesign/core/Token'
import { FolderIcon } from '../components/EmptyIcons.tsx'
import { CardGridSkeleton } from '../components/Skeletons.tsx'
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
  const [projects, setProjects] = useState<ProjectRow[]>([])
  const [teamByProject, setTeamByProject] = useState<Map<string, TeamMemberRow[]>>(new Map())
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

      const [projectsRes, teamRes] = await Promise.all([
        supabase
          .from('projects')
          .select('id, title, slug, status, summary, tech_stack, member_slots, created_at')
          .neq('status', 'draft')
          .order('created_at', { ascending: false }),
        supabase.rpc('list_project_team'),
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

      setProjects((projectsRes.data ?? []) as ProjectRow[])
      setTeamByProject(grouped)
      setLoading(false)
    })()

    return () => {
      cancelled = true
    }
  }, [])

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
    <Section maxWidth={1280} variant="transparent" padding={0}>
      <VStack gap={6}>
        <HStack gap={4} hAlign="between" vAlign="end" wrap="wrap">
          <VStack gap={1}>
            <Heading level={1}>Projects</Heading>
            <Text color="secondary">
              Explore active Decbricks builds, tech stacks, teams, and open contributor slots.
            </Text>
          </VStack>
          <Button
            label="Clear filters"
            variant="secondary"
            size="sm"
            isDisabled={!hasActiveFilters}
            onClick={clearFilters}
          />
        </HStack>

        <Section padding={4}>
          <VStack gap={4}>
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
              <VStack vAlign="end">
                <Switch
                  label="Open for applications only"
                  value={openOnly}
                  onChange={setOpenOnly}
                />
              </VStack>
            </Grid>
          </VStack>
        </Section>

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

              return (
                <Card key={p.id} padding={5} className="mb-4 break-inside-avoid">
                  <VStack gap={3}>
                    <HStack gap={2} hAlign="between" vAlign="start" wrap="wrap">
                      <Link href={`/projects/${p.slug}`} weight="semibold" color="primary">
                        {p.title}
                      </Link>
                      <Badge variant={statusMeta.variant} label={statusMeta.label} />
                    </HStack>

                    {p.summary && (
                      <Text color="secondary" maxLines={4}>
                        {p.summary}
                      </Text>
                    )}

                    {techStack.length > 0 && (
                      <HStack gap={1.5} wrap="wrap">
                        {techStack.map((tech) => (
                          <Token key={tech} label={tech} size="sm" />
                        ))}
                      </HStack>
                    )}

                    <Divider />

                    <VStack gap={2}>
                      <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                        <Text type="label" color="secondary">
                          Slots
                        </Text>
                        <Text type="code" color="primary" hasTabularNumbers>
                          {openSlots} / {p.member_slots} slots open
                        </Text>
                      </HStack>

                      <HStack gap={2} hAlign="between" vAlign="center" wrap="wrap">
                        <Text type="label" color="secondary">
                          EPM
                        </Text>
                        {epm ? (
                          epm.handle ? (
                            <Link href={`/u/${epm.handle}`} type="supporting">
                              {epm.full_name ? `${epm.full_name} (@${epm.handle})` : `@${epm.handle}`}
                            </Link>
                          ) : (
                            <Text type="supporting" color="primary">
                              {epm.full_name ?? 'Assigned'}
                            </Text>
                          )
                        ) : (
                          <Text type="supporting" color="disabled">
                            Unassigned
                          </Text>
                        )}
                      </HStack>

                      <VStack gap={1}>
                        <Text type="label" color="secondary">
                          Team members
                        </Text>
                        {allocatedMembers.length > 0 ? (
                          <HStack gap={2} wrap="wrap">
                            {allocatedMembers.map((member) =>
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
                          </HStack>
                        ) : (
                          <Text type="supporting" color="disabled">
                            No members allocated yet
                          </Text>
                        )}
                      </VStack>
                    </VStack>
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
