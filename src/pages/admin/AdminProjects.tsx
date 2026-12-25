import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { List, ListItem } from '@astryxdesign/core/List'
import { Section } from '@astryxdesign/core/Section'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Table } from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { TextArea } from '@astryxdesign/core/TextArea'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useToast } from '@astryxdesign/core/Toast'
import { Token } from '@astryxdesign/core/Token'
import { FolderIcon } from '@/components/icons/EmptyIcons.tsx'
import { TableSkeleton } from '@/components/ui/Skeletons.tsx'
import { useAuth } from '@/lib/authContext.ts'
import { supabase } from '@/lib/supabase.ts'

type ProjectStatus = 'draft' | 'open' | 'in_progress' | 'paused' | 'completed'
type ProjectRole = 'lead' | 'exec_pm' | 'member'

type ProjectRow = {
  id: string
  title: string
  slug: string
  status: ProjectStatus
  summary: string | null
  tech_stack: string[] | null
  member_slots: number
  created_by: string | null
  created_at: string
  updated_at: string | null
}

type TeamMemberRow = {
  project_id: string
  user_id: string
  role: ProjectRole
  handle: string | null
  full_name: string | null
  avatar_url?: string | null
}

type ContributorOption = {
  id: string
  handle: string | null
  full_name: string | null
}

const STATUS_LABELS: Record<ProjectStatus, string> = {
  draft: 'Draft',
  open: 'Open',
  in_progress: 'In progress',
  paused: 'Paused',
  completed: 'Completed',
}

const STATUS_VARIANTS: Record<ProjectStatus, 'neutral' | 'info' | 'success' | 'warning'> = {
  draft: 'neutral',
  open: 'info',
  in_progress: 'success',
  paused: 'warning',
  completed: 'neutral',
}

const STATUS_OPTIONS: Array<{ value: ProjectStatus; label: string }> = [
  { value: 'draft', label: 'Draft' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
]

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
}

function parseTechStack(raw: string): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const part of raw.split(',')) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(trimmed)
  }
  return result
}

function formatContributorLabel(c: { full_name: string | null; handle: string | null; id?: string; user_id?: string }): string {
  const handle = c.handle ? `@${c.handle}` : null
  if (c.full_name && handle) return `${c.full_name} (${handle})`
  if (handle) return handle
  if (c.full_name) return c.full_name
  const fallbackId = c.id ?? c.user_id ?? ''
  return fallbackId ? fallbackId.slice(0, 8) : 'Unknown'
}

type ProjectStatusFilter = 'all' | 'draft' | 'open' | 'in_progress' | 'completed'

const STATUS_FILTERS: Array<{ key: ProjectStatusFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'open', label: 'Open' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'completed', label: 'Completed' },
]

export default function AdminProjects() {
  const { profile } = useAuth()
  const showToast = useToast()

  const [projects, setProjects] = useState<ProjectRow[]>([])
  const [teamByProject, setTeamByProject] = useState<Record<string, TeamMemberRow[]>>({})
  const [contributors, setContributors] = useState<ContributorOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<ProjectStatusFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')

  // New project dialog state
  const [createOpen, setCreateOpen] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newSlug, setNewSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [newSummary, setNewSummary] = useState('')
  const [newTechStack, setNewTechStack] = useState('')
  const [newSlots, setNewSlots] = useState('3')
  const [newBrief, setNewBrief] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  // Edit project dialog state
  const [editProject, setEditProject] = useState<ProjectRow | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editStatus, setEditStatus] = useState<ProjectStatus>('draft')
  const [editSummary, setEditSummary] = useState('')
  const [editTechStack, setEditTechStack] = useState('')
  const [editSlots, setEditSlots] = useState('3')
  const [editLeadId, setEditLeadId] = useState<string | null>(null)
  const [editEpmId, setEditEpmId] = useState<string | null>(null)
  const [notifyMatchingOnSave, setNotifyMatchingOnSave] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  // Confidential brief dialog state (loaded only when opened)
  const [briefProject, setBriefProject] = useState<ProjectRow | null>(null)
  const [briefText, setBriefText] = useState('')
  const [briefLoading, setBriefLoading] = useState(false)
  const [briefSaving, setBriefSaving] = useState(false)
  const [briefError, setBriefError] = useState<string | null>(null)

  const fetchProjectsAndTeam = useCallback(async () => {
    const { data: projectData, error: projectErr } = await supabase
      .from('projects')
      .select(
        'id, title, slug, status, summary, tech_stack, member_slots, created_by, created_at, updated_at',
      )
      .order('created_at', { ascending: false })

    if (projectErr) {
      return { projects: null as ProjectRow[] | null, grouped: null, error: projectErr.message }
    }

    const list = (projectData ?? []) as ProjectRow[]

    const grouped: Record<string, TeamMemberRow[]> = {}
    if (list.length > 0) {
      const { data: teamRows, error: teamErr } = await supabase.rpc('list_project_team', {
        p_project_ids: list.map((proj) => proj.id),
      })
      if (teamErr) {
        return { projects: list, grouped, error: teamErr.message }
      }
      if (Array.isArray(teamRows)) {
        for (const row of teamRows as TeamMemberRow[]) {
          if (!grouped[row.project_id]) grouped[row.project_id] = []
          grouped[row.project_id].push(row)
        }
      }
    }

    return { projects: list, grouped, error: null as string | null }
  }, [])

  const loadProjectsAndTeam = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchProjectsAndTeam()
      if (result.error) {
        setError(result.error)
        return
      }
      setProjects(result.projects ?? [])
      setTeamByProject(result.grouped ?? {})
    } finally {
      setLoading(false)
    }
  }, [fetchProjectsAndTeam])

  useEffect(() => {
    let cancelled = false
    void fetchProjectsAndTeam().then((result) => {
      if (cancelled) return
      if (result.error) {
        setError(result.error)
      } else {
        setProjects(result.projects ?? [])
        setTeamByProject(result.grouped ?? {})
      }
      setLoading(false)
    })

    const loadActiveContributors = async () => {
      if (profile?.global_role === 'admin') {
        const { data } = await supabase
          .from('profiles')
          .select('id, handle, full_name')
          .eq('status', 'active')
          .order('full_name', { ascending: true })
        if (!cancelled && Array.isArray(data)) {
          setContributors(data as ContributorOption[])
          return
        }
      }

      const { data } = await supabase.rpc('search_directory', { p_limit: 100 })
      if (!cancelled && Array.isArray(data)) {
        setContributors(
          (data as Array<{ id: string; handle: string | null; full_name: string | null }>).map(
            (row) => ({
              id: row.id,
              handle: row.handle,
              full_name: row.full_name,
            }),
          ),
        )
      }
    }

    void loadActiveContributors()
    return () => {
      cancelled = true
    }
  }, [fetchProjectsAndTeam, profile?.global_role])

  function resetCreateForm() {
    setNewTitle('')
    setNewSlug('')
    setSlugTouched(false)
    setNewSummary('')
    setNewTechStack('')
    setNewSlots('3')
    setNewBrief('')
    setCreateError(null)
  }

  function openCreateDialog() {
    resetCreateForm()
    setCreateOpen(true)
  }

  function handleTitleChange(val: string) {
    setNewTitle(val)
    if (!slugTouched) {
      setNewSlug(slugify(val))
    }
  }

  async function handleCreateProject() {
    setCreateError(null)
    const trimmedTitle = newTitle.trim()
    const trimmedSlug = newSlug.trim()
    const trimmedSlots = newSlots.trim()
    const parsedSlots = /^\d+$/.test(trimmedSlots) ? Number.parseInt(trimmedSlots, 10) : Number.NaN

    if (trimmedTitle.length < 2 || trimmedTitle.length > 140) {
      setCreateError('Project title must be between 2 and 140 characters.')
      return
    }
    if (!/^[a-z0-9][a-z0-9-]{1,78}[a-z0-9]$/.test(trimmedSlug)) {
      setCreateError('Slug must be 3–80 chars using lowercase letters, numbers, and hyphens.')
      return
    }
    if (!Number.isInteger(parsedSlots) || parsedSlots < 1 || parsedSlots > 10) {
      setCreateError('Member slots must be a whole number between 1 and 10.')
      return
    }

    setCreating(true)
    try {
      const { error: rpcErr } = await supabase.rpc('create_project', {
        p_title: trimmedTitle,
        p_slug: trimmedSlug,
        p_summary: newSummary.trim(),
        p_tech_stack: parseTechStack(newTechStack),
        p_member_slots: parsedSlots,
        p_brief: newBrief.trim(),
      })

      if (rpcErr) {
        setCreateError(rpcErr.message)
        showToast({ body: rpcErr.message, type: 'error', uniqueID: 'admin-project-err' })
        return
      }

      setCreateOpen(false)
      resetCreateForm()
      showToast({ body: `Created project "${trimmedTitle}".`, uniqueID: 'admin-project-ok' })
      await loadProjectsAndTeam()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not create project.'
      setCreateError(message)
      showToast({ body: message, type: 'error', uniqueID: 'admin-project-err' })
    } finally {
      setCreating(false)
    }
  }

  function openEditDialog(project: ProjectRow) {
    const team = teamByProject[project.id] ?? []
    const currentLead = team.find((m) => m.role === 'lead')
    const currentEpm = team.find((m) => m.role === 'exec_pm')

    setEditProject(project)
    setEditTitle(project.title)
    setEditStatus(project.status)
    setEditSummary(project.summary ?? '')
    setEditTechStack((project.tech_stack ?? []).join(', '))
    setEditSlots(String(project.member_slots))
    setEditLeadId(currentLead?.user_id ?? null)
    setEditEpmId(currentEpm?.user_id ?? null)
    setNotifyMatchingOnSave(false)
    setEditError(null)
  }

  async function handleSaveEdit() {
    if (!editProject) return
    setEditError(null)

    const trimmedTitle = editTitle.trim()
    const trimmedSlots = editSlots.trim()
    const parsedSlots = /^\d+$/.test(trimmedSlots) ? Number.parseInt(trimmedSlots, 10) : Number.NaN
    const team = teamByProject[editProject.id] ?? []
    const memberCount = team.filter((m) => m.role === 'member').length

    if (trimmedTitle.length < 2 || trimmedTitle.length > 140) {
      setEditError('Project title must be between 2 and 140 characters.')
      return
    }
    if (!Number.isInteger(parsedSlots) || parsedSlots < 1 || parsedSlots > 10) {
      setEditError('Member slots must be a whole number between 1 and 10.')
      return
    }
    if (parsedSlots < memberCount) {
      setEditError(
        `Member slots cannot be lower than current allocated members (${memberCount}).`,
      )
      return
    }
    if (editLeadId && editEpmId && editLeadId === editEpmId) {
      setEditError('Lead and EPM must be different contributors.')
      return
    }

    setSavingEdit(true)
    try {
      const { error: updateErr } = await supabase
        .from('projects')
        .update({
          title: trimmedTitle,
          status: editStatus,
          summary: editSummary.trim(),
          tech_stack: parseTechStack(editTechStack),
          member_slots: parsedSlots,
        })
        .eq('id', editProject.id)

      if (updateErr) {
        setEditError(updateErr.message)
        showToast({ body: updateErr.message, type: 'error', uniqueID: 'admin-project-err' })
        return
      }

      const currentLeadId = team.find((m) => m.role === 'lead')?.user_id ?? null
      const currentEpmId = team.find((m) => m.role === 'exec_pm')?.user_id ?? null

      // Remove old Lead / EPM rows before inserting replacements to avoid role collisions.
      if (currentLeadId && currentLeadId !== editLeadId) {
        const { error: delLeadErr } = await supabase
          .from('project_members')
          .delete()
          .eq('project_id', editProject.id)
          .eq('user_id', currentLeadId)
          .eq('role', 'lead')
        if (delLeadErr) {
          setEditError(delLeadErr.message)
          showToast({ body: delLeadErr.message, type: 'error', uniqueID: 'admin-project-err' })
          return
        }
      }

      if (currentEpmId && currentEpmId !== editEpmId) {
        const { error: delEpmErr } = await supabase
          .from('project_members')
          .delete()
          .eq('project_id', editProject.id)
          .eq('user_id', currentEpmId)
          .eq('role', 'exec_pm')
        if (delEpmErr) {
          setEditError(delEpmErr.message)
          showToast({ body: delEpmErr.message, type: 'error', uniqueID: 'admin-project-err' })
          return
        }
      }

      if (editLeadId && editLeadId !== currentLeadId) {
        const { error: upsertLeadErr } = await supabase
          .from('project_members')
          .upsert(
            { project_id: editProject.id, user_id: editLeadId, role: 'lead' },
            { onConflict: 'project_id,user_id' },
          )
        if (upsertLeadErr) {
          setEditError(upsertLeadErr.message)
          showToast({ body: upsertLeadErr.message, type: 'error', uniqueID: 'admin-project-err' })
          return
        }
      }

      if (editEpmId && editEpmId !== currentEpmId) {
        const { error: upsertEpmErr } = await supabase
          .from('project_members')
          .upsert(
            { project_id: editProject.id, user_id: editEpmId, role: 'exec_pm' },
            { onConflict: 'project_id,user_id' },
          )
        if (upsertEpmErr) {
          setEditError(upsertEpmErr.message)
          showToast({ body: upsertEpmErr.message, type: 'error', uniqueID: 'admin-project-err' })
          return
        }
      }

      if (editStatus === 'open' && notifyMatchingOnSave) {
        const { data: notifiedCount, error: notifyErr } = await supabase.rpc(
          'notify_project_opened',
          { p_project: editProject.id },
        )
        if (notifyErr) {
          showToast({ body: notifyErr.message, type: 'error', uniqueID: 'admin-project-notify' })
        } else {
          const count = Number(notifiedCount ?? 0)
          showToast({
            body:
              count > 0
                ? `Updated "${trimmedTitle}" and notified ${count} matching contributors.`
                : `Updated "${trimmedTitle}" (no new matching contributors to notify).`,
            uniqueID: 'admin-project-ok',
          })
          setEditProject(null)
          await loadProjectsAndTeam()
          return
        }
      }

      setEditProject(null)
      showToast({ body: `Updated project "${trimmedTitle}".`, uniqueID: 'admin-project-ok' })
      await loadProjectsAndTeam()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not update project.'
      setEditError(message)
      showToast({ body: message, type: 'error', uniqueID: 'admin-project-err' })
    } finally {
      setSavingEdit(false)
    }
  }

  async function openBriefDialog(project: ProjectRow) {
    setBriefProject(project)
    setBriefText('')
    setBriefError(null)
    setBriefLoading(true)
    try {
      const { data, error: rpcErr } = await supabase.rpc('get_project_brief', {
        p_project: project.id,
      })
      if (rpcErr) {
        setBriefError(rpcErr.message)
        return
      }
      setBriefText(typeof data === 'string' ? data : '')
    } finally {
      setBriefLoading(false)
    }
  }

  function closeBriefDialog() {
    setBriefProject(null)
    setBriefText('')
    setBriefError(null)
  }

  async function handleSaveBrief() {
    if (!briefProject) return
    setBriefError(null)
    setBriefSaving(true)
    try {
      const { error: rpcErr } = await supabase.rpc('save_project_brief', {
        p_project: briefProject.id,
        p_brief: briefText,
      })
      if (rpcErr) {
        setBriefError(rpcErr.message)
        showToast({ body: rpcErr.message, type: 'error', uniqueID: 'admin-brief-err' })
        return
      }
      const savedTitle = briefProject.title
      closeBriefDialog()
      showToast({
        body: `Saved confidential brief for "${savedTitle}".`,
        uniqueID: 'admin-brief-ok',
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not save brief.'
      setBriefError(message)
      showToast({ body: message, type: 'error', uniqueID: 'admin-brief-err' })
    } finally {
      setBriefSaving(false)
    }
  }

  const contributorOptions = useMemo(() => {
    const byId = new Map<string, ContributorOption>()
    for (const c of contributors) {
      byId.set(c.id, c)
    }
    if (editProject) {
      for (const m of teamByProject[editProject.id] ?? []) {
        if (!byId.has(m.user_id)) {
          byId.set(m.user_id, { id: m.user_id, handle: m.handle, full_name: m.full_name })
        }
      }
    }
    return Array.from(byId.values()).map((c) => ({
      value: c.id,
      label: formatContributorLabel(c),
    }))
  }, [contributors, editProject, teamByProject])

  const columns = [
    {
      key: 'title',
      header: 'Project',
      renderCell: (project: ProjectRow) => (
        <VStack gap={0.5}>
          <Text weight="medium">{project.title}</Text>
          <Text type="code" color="secondary">
            /{project.slug}
          </Text>
          {project.summary && (
            <Text type="supporting" color="secondary" maxLines={2}>
              {project.summary}
            </Text>
          )}
        </VStack>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      renderCell: (project: ProjectRow) => (
        <Badge variant={STATUS_VARIANTS[project.status]} label={STATUS_LABELS[project.status]} />
      ),
    },
    {
      key: 'tech_stack',
      header: 'Stack',
      renderCell: (project: ProjectRow) => {
        const stack = project.tech_stack ?? []
        if (stack.length === 0) return <Text color="secondary">—</Text>
        return (
          <HStack gap={1} wrap="wrap">
            {stack.map((tech) => (
              <Token key={tech} label={tech} size="sm" />
            ))}
          </HStack>
        )
      },
    },
    {
      key: 'slots',
      header: 'Slots',
      renderCell: (project: ProjectRow) => {
        const team = teamByProject[project.id] ?? []
        const memberCount = team.filter((m) => m.role === 'member').length
        return (
          <Text type="code" hasTabularNumbers>
            {memberCount} / {project.member_slots}
          </Text>
        )
      },
    },
    {
      key: 'team',
      header: 'Lead & EPM',
      renderCell: (project: ProjectRow) => {
        const team = teamByProject[project.id] ?? []
        const lead = team.find((m) => m.role === 'lead')
        const epm = team.find((m) => m.role === 'exec_pm')
        return (
          <VStack gap={0.5}>
            <Text type="supporting">
              Lead: {lead ? formatContributorLabel(lead) : 'Unassigned'}
            </Text>
            <Text type="supporting" color="secondary">
              EPM: {epm ? formatContributorLabel(epm) : 'Unassigned'}
            </Text>
          </VStack>
        )
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'end' as const,
      renderCell: (project: ProjectRow) => (
        <HStack gap={2} hAlign="end">
          <Button
            label="Edit"
            size="sm"
            variant="secondary"
            onClick={() => openEditDialog(project)}
          />
          <Button
            label="Edit brief"
            size="sm"
            variant="ghost"
            onClick={() => void openBriefDialog(project)}
          />
        </HStack>
      ),
    },
  ]

  const statusCounts = useMemo(() => {
    const counts: Record<ProjectStatusFilter, number> = {
      all: projects.length,
      draft: 0,
      open: 0,
      in_progress: 0,
      completed: 0,
    }
    for (const project of projects) {
      if (project.status === 'draft') counts.draft += 1
      else if (project.status === 'open') counts.open += 1
      else if (project.status === 'in_progress') counts.in_progress += 1
      else if (project.status === 'completed') counts.completed += 1
    }
    return counts
  }, [projects])

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return projects.filter((project) => {
      if (statusFilter !== 'all' && project.status !== statusFilter) return false
      if (!q) return true
      const haystack = [
        project.title,
        project.slug,
        project.summary,
        ...(project.tech_stack ?? []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [projects, statusFilter, searchQuery])

  const hasActiveFilters = statusFilter !== 'all' || searchQuery.trim().length > 0

  const editMemberCount = editProject
    ? (teamByProject[editProject.id] ?? []).filter((m) => m.role === 'member').length
    : 0

  const emptyState = (
    <EmptyState
      icon={<FolderIcon />}
      title={hasActiveFilters ? 'No matching projects' : 'No projects yet'}
      description={
        hasActiveFilters
          ? 'Try adjusting the status filter or search query.'
          : 'Create a project to start assigning a Lead, EPM, and contributors.'
      }
      actions={
        hasActiveFilters ? (
          <Button
            label="Clear filters"
            size="sm"
            variant="secondary"
            onClick={() => {
              setStatusFilter('all')
              setSearchQuery('')
            }}
          />
        ) : (
          <Button label="New project" variant="primary" onClick={openCreateDialog} />
        )
      }
      isCompact
    />
  )

  return (
    <Section width="100%" variant="transparent" padding={0}>
      <VStack gap={8}>
        <HStack hAlign="between" vAlign="end" gap={4} wrap="wrap">
          <VStack gap={1}>
            <Heading level={1}>Projects</Heading>
            <Text color="secondary">
              Create projects, manage status and member slots, assign Lead and EPM, and maintain
              confidential briefs.
            </Text>
          </VStack>
          <Button label="New project" variant="primary" onClick={openCreateDialog} />
        </HStack>

        <Card padding={4}>
          <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
            <HStack gap={1.5} wrap="wrap">
              {STATUS_FILTERS.map(({ key, label }) => (
                <Button
                  key={key}
                  label={`${label} (${statusCounts[key]})`}
                  size="sm"
                  variant={statusFilter === key ? 'primary' : 'secondary'}
                  onClick={() => setStatusFilter(key)}
                />
              ))}
            </HStack>
            <TextInput
              label="Search projects"
              isLabelHidden
              type="search"
              size="sm"
              width={280}
              placeholder="Search title, slug, or tech stack"
              value={searchQuery}
              onChange={setSearchQuery}
              hasClear
              startIcon="search"
            />
          </HStack>
        </Card>

        {error && (
          <Banner status="error" title={error} isDismissable onDismiss={() => setError(null)} />
        )}

        {loading ? (
          <TableSkeleton rows={5} />
        ) : (
          <>
            <Stack className="hidden md:flex" width="100%">
              <Card padding={0} width="100%" className="overflow-hidden">
                <Table
                  data={filteredProjects}
                  columns={columns}
                  idKey="id"
                  hasHover
                  emptyState={emptyState}
                />
              </Card>
            </Stack>

            <Stack className="flex md:hidden" width="100%">
              {filteredProjects.length === 0 ? (
                <Card padding={5} width="100%">
                  {emptyState}
                </Card>
              ) : (
                <Card padding={3} width="100%">
                  <List hasDividers edge="flush">
                    {filteredProjects.map((project) => {
                      const team = teamByProject[project.id] ?? []
                      const memberCount = team.filter((m) => m.role === 'member').length

                      return (
                        <ListItem
                          key={project.id}
                          itemKey={project.id}
                          align="start"
                          label={
                            <HStack gap={2} hAlign="between" vAlign="start" wrap="wrap">
                              <VStack gap={0.5}>
                                <Text weight="medium">{project.title}</Text>
                                <Text type="code" color="secondary" className="break-all">
                                  /{project.slug}
                                </Text>
                              </VStack>
                              <Badge
                                variant={STATUS_VARIANTS[project.status]}
                                label={STATUS_LABELS[project.status]}
                              />
                            </HStack>
                          }
                          description={
                            <VStack gap={2} width="100%">
                              <Text type="supporting" color="secondary" hasTabularNumbers>
                                Slots: {memberCount} / {project.member_slots}
                              </Text>
                              <HStack gap={2} wrap="wrap">
                                <Button
                                  label="Edit"
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => openEditDialog(project)}
                                />
                                <Button
                                  label="Edit brief"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => void openBriefDialog(project)}
                                />
                              </HStack>
                            </VStack>
                          }
                        />
                      )
                    })}
                  </List>
                </Card>
              )}
            </Stack>
          </>
        )}
      </VStack>

      <Dialog
        isOpen={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open)
          if (!open) resetCreateForm()
        }}
        purpose="form"
        width={580}
        padding={5}
      >
        <VStack gap={4}>
          <DialogHeader
            title="New project"
            onOpenChange={(open) => {
              setCreateOpen(open)
              if (!open) resetCreateForm()
            }}
          />

          {createError && <Banner status="error" title={createError} />}

          <TextInput
            label="Title"
            isRequired
            value={newTitle}
            onChange={handleTitleChange}
            placeholder="e.g. Payments Reconciliation Engine"
          />

          <TextInput
            label="Slug"
            isRequired
            value={newSlug}
            onChange={(val) => {
              setSlugTouched(true)
              setNewSlug(val)
            }}
            description="URL identifier (lowercase letters, numbers, and hyphens)."
            placeholder="payments-reconciliation-engine"
          />

          <TextArea
            label="Public summary"
            isOptional
            value={newSummary}
            onChange={setNewSummary}
            rows={3}
            placeholder="Non-confidential overview visible to active contributors."
          />

          <HStack gap={3}>
            <TextInput
              label="Tech stack"
              isOptional
              width="100%"
              value={newTechStack}
              onChange={setNewTechStack}
              placeholder="React, TypeScript, Supabase"
              description="Comma-separated technologies."
            />
            <TextInput
              label="Member slots"
              isRequired
              inputMode="numeric"
              width={140}
              value={newSlots}
              onChange={setNewSlots}
              description="1 to 10."
            />
          </HStack>

          <TextArea
            label="Confidential brief"
            isOptional
            value={newBrief}
            onChange={setNewBrief}
            rows={5}
            description="Stored in the protected brief vault. Accessible only to assigned team members and admins."
            placeholder="Architecture notes, client constraints, repository access instructions…"
          />

          <HStack gap={2} hAlign="end">
            <Button
              label="Cancel"
              variant="secondary"
              isDisabled={creating}
              onClick={() => {
                setCreateOpen(false)
                resetCreateForm()
              }}
            />
            <Button
              label="Create project"
              variant="primary"
              isLoading={creating}
              onClick={() => void handleCreateProject()}
            />
          </HStack>
        </VStack>
      </Dialog>

      <Dialog
        isOpen={editProject !== null}
        onOpenChange={(open) => {
          if (!open) {
            setEditProject(null)
            setEditError(null)
          }
        }}
        purpose="form"
        width={580}
        padding={5}
      >
        {editProject && (
          <VStack gap={4}>
            <DialogHeader
              title={`Edit ${editProject.title}`}
              onOpenChange={(open) => {
                if (!open) {
                  setEditProject(null)
                  setEditError(null)
                }
              }}
            />

            {editError && <Banner status="error" title={editError} />}

            <TextInput
              label="Title"
              isRequired
              value={editTitle}
              onChange={setEditTitle}
            />

            <HStack gap={3}>
              <Selector
                label="Status"
                width="100%"
                value={editStatus}
                options={STATUS_OPTIONS}
                onChange={(val) => {
                  if (val) {
                    const nextStatus = val as ProjectStatus
                    setEditStatus(nextStatus)
                    if (editProject.status === 'draft' && nextStatus === 'open') {
                      setNotifyMatchingOnSave(true)
                    }
                  }
                }}
              />
              <TextInput
                label="Member slots"
                isRequired
                inputMode="numeric"
                width={160}
                value={editSlots}
                onChange={setEditSlots}
                description={`Min ${Math.max(1, editMemberCount)}, max 10.`}
              />
            </HStack>

            <TextArea
              label="Public summary"
              isOptional
              value={editSummary}
              onChange={setEditSummary}
              rows={3}
            />

            <TextInput
              label="Tech stack"
              isOptional
              value={editTechStack}
              onChange={setEditTechStack}
              placeholder="React, TypeScript, Supabase"
              description="Comma-separated technologies."
            />

            <HStack gap={3}>
              <Selector
                label="Project Lead"
                width="100%"
                hasSearch
                hasClear
                placeholder="Unassigned"
                value={editLeadId}
                options={contributorOptions}
                onChange={setEditLeadId}
              />
              <Selector
                label="Executive PM (EPM)"
                width="100%"
                hasSearch
                hasClear
                placeholder="Unassigned"
                value={editEpmId}
                options={contributorOptions}
                onChange={setEditEpmId}
              />
            </HStack>

            {editStatus === 'open' && (
              <CheckboxInput
                label="Notify matching verified contributors"
                description="Sends an in-app project_opened notification (title + link only) to opted-in active contributors matching the tech stack."
                value={notifyMatchingOnSave}
                onChange={setNotifyMatchingOnSave}
              />
            )}

            <HStack gap={2} hAlign="end">
              <Button
                label="Cancel"
                variant="secondary"
                isDisabled={savingEdit}
                onClick={() => {
                  setEditProject(null)
                  setEditError(null)
                }}
              />
              <Button
                label="Save changes"
                variant="primary"
                isLoading={savingEdit}
                onClick={() => void handleSaveEdit()}
              />
            </HStack>
          </VStack>
        )}
      </Dialog>

      <Dialog
        isOpen={briefProject !== null}
        onOpenChange={(open) => {
          if (!open) closeBriefDialog()
        }}
        purpose="form"
        width={640}
        padding={5}
      >
        {briefProject && (
          <VStack gap={4}>
            <DialogHeader
              title={`Confidential brief · ${briefProject.title}`}
              onOpenChange={(open) => {
                if (!open) closeBriefDialog()
              }}
            />

            <Banner
              status="info"
              title="Audited vault"
              description="Opening and saving this brief writes an entry to the admin audit log."
            />

            {briefError && <Banner status="error" title={briefError} />}

            <TextArea
              label="Brief"
              value={briefText}
              onChange={setBriefText}
              rows={10}
              isLoading={briefLoading}
              isDisabled={briefLoading || briefSaving}
              placeholder="Enter confidential project brief…"
            />

            {editStatus === 'open' && (
              <CheckboxInput
                label="Notify matching verified contributors"
                description="Sends an in-app project_opened notification (title + link only) to opted-in active contributors matching the tech stack."
                value={notifyMatchingOnSave}
                onChange={setNotifyMatchingOnSave}
              />
            )}

            <HStack gap={2} hAlign="end">
              <Button
                label="Cancel"
                variant="secondary"
                isDisabled={briefSaving}
                onClick={closeBriefDialog}
              />
              <Button
                label="Save brief"
                variant="primary"
                isLoading={briefSaving}
                isDisabled={briefLoading}
                onClick={() => void handleSaveBrief()}
              />
            </HStack>
          </VStack>
        )}
      </Dialog>
    </Section>
  )
}
