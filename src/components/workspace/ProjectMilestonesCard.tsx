import { useCallback, useEffect, useState } from 'react'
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
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useToast } from '@astryxdesign/core/Toast'
import { ClipboardIcon } from '@/components/icons/EmptyIcons.tsx'
import { ListSkeleton } from '@/components/ui/Skeletons.tsx'
import { supabase } from '@/lib/supabase.ts'

export type MilestoneStatus = 'todo' | 'in_progress' | 'in_review' | 'done'

type MilestoneRow = {
  id: string
  project_id: string
  title: string
  description: string
  status: MilestoneStatus
  due_date: string | null
  assignee_id: string | null
  deliverable_url: string | null
  created_at: string
}

type TeamOption = {
  user_id: string
  handle: string | null
  full_name: string | null
}

const STATUS_META: Record<
  MilestoneStatus,
  { label: string; variant: 'neutral' | 'info' | 'warning' | 'success' }
> = {
  todo: { label: 'To do', variant: 'neutral' },
  in_progress: { label: 'In progress', variant: 'info' },
  in_review: { label: 'In review', variant: 'warning' },
  done: { label: 'Done', variant: 'success' },
}

const MANAGER_STATUS_OPTIONS = [
  { value: 'todo', label: 'To do' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'in_review', label: 'In review' },
  { value: 'done', label: 'Done' },
]

export function ProjectMilestonesCard({
  projectId,
  currentUserId,
  isManager,
  team,
}: {
  projectId: string
  currentUserId: string
  isManager: boolean
  team: TeamOption[]
}) {
  const showToast = useToast()
  const [rows, setRows] = useState<MilestoneRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [newTitle, setNewTitle] = useState('')
  const [newDueDate, setNewDueDate] = useState('')
  const [newAssigneeId, setNewAssigneeId] = useState<string>('')
  const [creating, setCreating] = useState(false)

  const [deliverableDrafts, setDeliverableDrafts] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)

  const loadMilestones = useCallback(async () => {
    const { data, error: fetchErr } = await supabase
      .from('project_milestones')
      .select('id, project_id, title, description, status, due_date, assignee_id, deliverable_url, created_at')
      .eq('project_id', projectId)
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true })

    if (fetchErr) {
      setError(fetchErr.message)
      setLoading(false)
      return
    }
    setError(null)
    setRows((data ?? []) as MilestoneRow[])
    setLoading(false)
  }, [projectId])

  useEffect(() => {
    let cancelled = false
    void supabase
      .from('project_milestones')
      .select('id, project_id, title, description, status, due_date, assignee_id, deliverable_url, created_at')
      .eq('project_id', projectId)
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true })
      .then(({ data, error: fetchErr }) => {
        if (cancelled) return
        if (fetchErr) {
          setError(fetchErr.message)
        } else {
          setError(null)
          setRows((data ?? []) as MilestoneRow[])
        }
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [projectId])

  const teamMap = new Map(team.map((m) => [m.user_id, m]))
  const assigneeOptions = [
    { value: '', label: 'Unassigned' },
    ...team.map((m) => ({
      value: m.user_id,
      label: m.full_name
        ? m.handle
          ? `${m.full_name} (@${m.handle})`
          : m.full_name
        : m.handle
          ? `@${m.handle}`
          : 'Member',
    })),
  ]

  async function handleCreate() {
    const title = newTitle.trim()
    if (title.length < 2) {
      setError('Milestone title must be at least 2 characters.')
      return
    }
    setError(null)
    setCreating(true)
    try {
      const { error: insErr } = await supabase.from('project_milestones').insert({
        project_id: projectId,
        title,
        due_date: newDueDate.trim() || null,
        assignee_id: newAssigneeId || null,
        created_by: currentUserId,
      })
      if (insErr) {
        setError(insErr.message)
        return
      }
      setNewTitle('')
      setNewDueDate('')
      setNewAssigneeId('')
      showToast({ body: `Added milestone "${title}"`, uniqueID: 'milestone-create' })
      await loadMilestones()
    } finally {
      setCreating(false)
    }
  }

  async function handleStatusChange(row: MilestoneRow, nextStatus: MilestoneStatus) {
    setError(null)
    setBusyId(row.id)
    const prev = rows
    setRows((list) => list.map((m) => (m.id === row.id ? { ...m, status: nextStatus } : m)))
    try {
      const { error: updErr } = await supabase
        .from('project_milestones')
        .update({ status: nextStatus })
        .eq('id', row.id)
      if (updErr) {
        setRows(prev)
        showToast({ body: updErr.message, type: 'error', uniqueID: 'milestone-upd' })
        return
      }
      showToast({
        body: `Marked "${row.title}" as ${STATUS_META[nextStatus].label}`,
        uniqueID: 'milestone-upd',
      })
    } finally {
      setBusyId(null)
    }
  }

  async function handleSubmitDeliverable(row: MilestoneRow) {
    const rawUrl = (deliverableDrafts[row.id] ?? row.deliverable_url ?? '').trim()
    if (!rawUrl.startsWith('https://')) {
      setError('Deliverable URL must start with https://')
      return
    }
    setError(null)
    setBusyId(row.id)
    try {
      const { error: updErr } = await supabase
        .from('project_milestones')
        .update({
          deliverable_url: rawUrl,
          status: 'in_review',
        })
        .eq('id', row.id)
      if (updErr) {
        showToast({ body: updErr.message, type: 'error', uniqueID: 'milestone-deliv' })
        return
      }
      showToast({ body: 'Deliverable submitted for review', uniqueID: 'milestone-deliv' })
      await loadMilestones()
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(row: MilestoneRow) {
    setError(null)
    setBusyId(row.id)
    const prev = rows
    setRows((list) => list.filter((m) => m.id !== row.id))
    try {
      const { error: delErr } = await supabase
        .from('project_milestones')
        .delete()
        .eq('id', row.id)
      if (delErr) {
        setRows(prev)
        showToast({ body: delErr.message, type: 'error', uniqueID: 'milestone-del' })
        return
      }
      showToast({ body: `Removed "${row.title}"`, uniqueID: 'milestone-del' })
    } finally {
      setBusyId(null)
    }
  }

  const doneCount = rows.filter((r) => r.status === 'done').length

  return (
    <Card padding={5}>
      <VStack gap={4}>
        <HStack gap={3} hAlign="between" vAlign="center" wrap="wrap">
          <VStack gap={0.5}>
            <Heading level={2}>Milestones & Deliverables</Heading>
            <Text type="supporting" color="secondary">
              Visible to assigned project team and administrators only.
            </Text>
          </VStack>
          {rows.length > 0 && (
            <HStack gap={3} vAlign="center">
              <HStack className="slot-meter" aria-hidden>
                {rows.map((r) => (
                  <Stack
                    key={r.id}
                    className={r.status === 'done' ? 'slot-tick slot-tick-filled' : 'slot-tick'}
                  />
                ))}
              </HStack>
              <Text type="code" color="secondary" hasTabularNumbers>
                {doneCount}/{rows.length} done
              </Text>
            </HStack>
          )}
        </HStack>

        {error && (
          <Banner status="error" title={error} isDismissable onDismiss={() => setError(null)} />
        )}

        {isManager && (
          <VStack gap={3}>
            <Grid columns={{ minWidth: 180, max: 3 }} gap={3}>
              <TextInput
                label="New milestone"
                placeholder="e.g. Auth API & RLS tests"
                value={newTitle}
                onChange={setNewTitle}
                onEnter={() => void handleCreate()}
              />
              <TextInput
                label="Due date"
                isOptional
                placeholder="YYYY-MM-DD"
                value={newDueDate}
                onChange={setNewDueDate}
              />
              <Selector
                label="Assignee"
                isOptional
                options={assigneeOptions}
                value={newAssigneeId}
                onChange={(v) => setNewAssigneeId(v ?? '')}
              />
            </Grid>
            <HStack>
              <Button
                label="Add milestone"
                size="sm"
                variant="primary"
                isLoading={creating}
                isDisabled={newTitle.trim().length < 2}
                onClick={() => void handleCreate()}
              />
            </HStack>
            <Divider />
          </VStack>
        )}

        {loading ? (
          <ListSkeleton rows={3} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<ClipboardIcon />}
            title="No milestones yet"
            description={
              isManager
                ? 'Add sprint milestones above to track team deliverables.'
                : 'Your Lead or EPM has not added project milestones yet.'
            }
            isCompact
          />
        ) : (
          <List hasDividers edge="flush">
            {rows.map((row) => {
              const meta = STATUS_META[row.status]
              const assignee = row.assignee_id ? teamMap.get(row.assignee_id) : undefined
              const isOwnAssigned = row.assignee_id === currentUserId
              const draftUrl = deliverableDrafts[row.id] ?? row.deliverable_url ?? ''

              return (
                <ListItem
                  key={row.id}
                  align="start"
                  label={
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      <Text weight="semibold">{row.title}</Text>
                      <Badge variant={meta.variant} label={meta.label} />
                    </HStack>
                  }
                  description={
                    <VStack gap={2}>
                      <HStack gap={3} wrap="wrap" vAlign="center">
                        <Text type="supporting" color="secondary">
                          {assignee
                            ? `Assigned to ${assignee.full_name ?? (assignee.handle ? `@${assignee.handle}` : 'Member')}`
                            : 'Unassigned'}
                        </Text>
                        {row.due_date && (
                          <Text type="code" color="secondary" hasTabularNumbers>
                            Due {row.due_date}
                          </Text>
                        )}
                        {row.deliverable_url && (
                          <Link href={row.deliverable_url} isExternalLink size="sm">
                            View deliverable ↗
                          </Link>
                        )}
                      </HStack>

                      {!isManager && isOwnAssigned && row.status !== 'done' && (
                        <HStack gap={2} vAlign="end" wrap="wrap">
                          <TextInput
                            label="Deliverable URL"
                            isLabelHidden
                            size="sm"
                            placeholder="https://github.com/..."
                            value={draftUrl}
                            onChange={(val) =>
                              setDeliverableDrafts((prev) => ({ ...prev, [row.id]: val }))
                            }
                          />
                          <Button
                            label="Submit for review"
                            size="sm"
                            variant="secondary"
                            isLoading={busyId === row.id}
                            onClick={() => void handleSubmitDeliverable(row)}
                          />
                        </HStack>
                      )}
                    </VStack>
                  }
                  endContent={
                    isManager ? (
                      <HStack gap={2} vAlign="center" wrap="wrap">
                        <Selector
                          label="Status"
                          isLabelHidden
                          size="sm"
                          width={140}
                          value={row.status}
                          options={MANAGER_STATUS_OPTIONS}
                          isDisabled={busyId === row.id}
                          onChange={(val) => {
                            if (val && val !== row.status) {
                              void handleStatusChange(row, val as MilestoneStatus)
                            }
                          }}
                        />
                        <Button
                          label="Remove"
                          size="sm"
                          variant="ghost"
                          isDisabled={busyId === row.id}
                          onClick={() => void handleDelete(row)}
                        />
                      </HStack>
                    ) : undefined
                  }
                />
              )
            })}
          </List>
        )}
      </VStack>
    </Card>
  )
}
