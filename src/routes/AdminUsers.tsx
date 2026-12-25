import { useEffect, useState } from 'react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { List, ListItem } from '@astryxdesign/core/List'
import { Section } from '@astryxdesign/core/Section'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Table } from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useToast } from '@astryxdesign/core/Toast'
import { UsersIcon } from '../components/EmptyIcons.tsx'
import { TableSkeleton } from '../components/Skeletons.tsx'
import { validStatusTransitions } from '../lib/adminTransitions.ts'
import { useAuth, type GlobalRole } from '../lib/authContext.ts'
import type { AccountStatus } from '../lib/statusRouting.ts'
import { supabase } from '../lib/supabase.ts'

type ProfileRow = {
  id: string
  handle: string | null
  full_name: string | null
  avatar_url: string | null
  university: string | null
  course: string | null
  year: number | null
  status: AccountStatus
  global_role: GlobalRole
}

type ConfirmStatusTarget = {
  user: ProfileRow
  newStatus: AccountStatus
}

const STATUS_LABELS: Record<AccountStatus, string> = {
  onboarding: 'Onboarding',
  applied: 'Applied',
  active: 'Active',
  rejected: 'Rejected',
  suspended: 'Suspended',
}

const STATUS_VARIANTS: Record<AccountStatus, 'neutral' | 'info' | 'success' | 'error' | 'warning'> = {
  onboarding: 'neutral',
  applied: 'info',
  active: 'success',
  rejected: 'error',
  suspended: 'warning',
}

const ROLE_LABELS: Record<GlobalRole, string> = {
  contributor: 'Contributor',
  lead: 'Lead',
  exec_pm: 'EPM',
  admin: 'Admin',
}

const ROLE_OPTIONS: Array<{ value: GlobalRole; label: string }> = [
  { value: 'contributor', label: 'Contributor' },
  { value: 'lead', label: 'Lead' },
  { value: 'exec_pm', label: 'EPM' },
  { value: 'admin', label: 'Admin' },
]

export default function AdminUsers() {
  const { profile } = useAuth()
  const showToast = useToast()

  const [users, setUsers] = useState<ProfileRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<ConfirmStatusTarget | null>(null)
  const [reason, setReason] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [resumeLoadingId, setResumeLoadingId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void supabase
      .from('profiles')
      .select('id, handle, full_name, avatar_url, university, course, year, status, global_role')
      .order('created_at', { ascending: false })
      .then(({ data, error: fetchError }) => {
        if (cancelled) return
        if (fetchError) {
          setError(fetchError.message)
          setLoading(false)
          return
        }
        setUsers((data ?? []) as ProfileRow[])
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function applyStatusChange(
    targetUser: ProfileRow,
    newStatus: AccountStatus,
    statusReason: string | null,
  ) {
    const previousUsers = users
    setError(null)
    setBusyId(targetUser.id)
    setUsers((prev) =>
      prev.map((u) => (u.id === targetUser.id ? { ...u, status: newStatus } : u)),
    )
    try {
      const { data: notificationId, error: rpcError } = await supabase.rpc('admin_set_status', {
        target_user: targetUser.id,
        new_status: newStatus,
        reason: statusReason,
      })
      if (rpcError) {
        setUsers(previousUsers)
        showToast({ body: rpcError.message, type: 'error', uniqueID: 'admin-user-err' })
        return
      }

      showToast({
        body: `Updated ${targetUser.handle ? `@${targetUser.handle}` : targetUser.full_name ?? 'user'} to ${STATUS_LABELS[newStatus]}.`,
        uniqueID: 'admin-user-ok',
      })

      if (typeof notificationId === 'string' && notificationId.length > 0) {
        try {
          await supabase.functions.invoke('send-email', {
            body: { notification_id: notificationId },
          })
        } catch {
          // Best-effort email notification; status change already committed.
        }
      }
    } catch (err) {
      setUsers(previousUsers)
      showToast({
        body: err instanceof Error ? err.message : 'Could not update account status.',
        type: 'error',
        uniqueID: 'admin-user-err',
      })
    } finally {
      setBusyId(null)
    }
  }

  async function changeRole(targetUser: ProfileRow, newRole: GlobalRole) {
    if (newRole === targetUser.global_role) return
    const previousUsers = users
    setError(null)
    setBusyId(targetUser.id)
    setUsers((prev) =>
      prev.map((u) => (u.id === targetUser.id ? { ...u, global_role: newRole } : u)),
    )
    try {
      const { error: rpcError } = await supabase.rpc('admin_set_role', {
        target_user: targetUser.id,
        new_role: newRole,
      })
      if (rpcError) {
        setUsers(previousUsers)
        showToast({ body: rpcError.message, type: 'error', uniqueID: 'admin-user-err' })
        return
      }
      showToast({
        body: `Changed role of ${targetUser.handle ? `@${targetUser.handle}` : targetUser.full_name ?? 'user'} to ${ROLE_LABELS[newRole]}.`,
        uniqueID: 'admin-user-ok',
      })
    } catch (err) {
      setUsers(previousUsers)
      showToast({
        body: err instanceof Error ? err.message : 'Could not change role.',
        type: 'error',
        uniqueID: 'admin-user-err',
      })
    } finally {
      setBusyId(null)
    }
  }

  async function handleViewResume(user: ProfileRow) {
    setError(null)
    setResumeLoadingId(user.id)
    try {
      const { data, error: fnError } = await supabase.functions.invoke<{ url?: string }>(
        'sign-resume-url',
        { body: { owner_id: user.id } },
      )
      if (fnError || !data?.url) {
        setError('Could not open resume. The user may not have uploaded one yet.')
        return
      }
      window.open(data.url, '_blank', 'noopener,noreferrer')
    } catch {
      setError('Could not open resume.')
    } finally {
      setResumeLoadingId(null)
    }
  }

  function handleStatusSelect(user: ProfileRow, nextValue: string | null) {
    if (!nextValue || nextValue === user.status) return
    const nextStatus = nextValue as AccountStatus
    if (nextStatus === 'rejected' || nextStatus === 'suspended') {
      setReason('')
      setConfirmTarget({ user, newStatus: nextStatus })
      return
    }
    void applyStatusChange(user, nextStatus, null)
  }

  async function handleConfirmStatus() {
    if (!confirmTarget) return
    const { user, newStatus } = confirmTarget
    const trimmed = reason.trim() || null
    setConfirmTarget(null)
    setReason('')
    await applyStatusChange(user, newStatus, trimmed)
  }

  const columns = [
    {
      key: 'handle',
      header: 'Contributor',
      renderCell: (user: ProfileRow) => (
        <VStack gap={0.5}>
          <Text weight="medium">{user.full_name ?? 'Unnamed'}</Text>
          <Text type="code" color="secondary">
            {user.handle ? `@${user.handle}` : '—'}
          </Text>
        </VStack>
      ),
    },
    {
      key: 'university',
      header: 'Academic',
      renderCell: (user: ProfileRow) => (
        <VStack gap={0.5}>
          <Text>{user.university ?? '—'}</Text>
          <Text type="supporting" color="secondary">
            {[user.course, user.year ? `Year ${user.year}` : null].filter(Boolean).join(' · ') || '—'}
          </Text>
        </VStack>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      renderCell: (user: ProfileRow) => (
        <Badge variant={STATUS_VARIANTS[user.status]} label={STATUS_LABELS[user.status]} />
      ),
    },
    {
      key: 'actions',
      header: 'Status transition',
      renderCell: (user: ProfileRow) => {
        const transitions = validStatusTransitions(user.status)
        const isSelf = user.id === profile?.id
        const options = [
          { value: user.status, label: STATUS_LABELS[user.status] },
          ...transitions.map((next) => ({ value: next, label: STATUS_LABELS[next] })),
        ]
        return (
          <Selector
            label={`Change status for ${user.handle ?? user.id}`}
            isLabelHidden
            size="sm"
            value={user.status}
            options={options}
            isDisabled={transitions.length === 0 || isSelf || busyId === user.id}
            onChange={(val) => handleStatusSelect(user, val)}
          />
        )
      },
    },
    {
      key: 'global_role',
      header: 'Role',
      renderCell: (user: ProfileRow) => {
        const isSelf = user.id === profile?.id
        return (
          <Selector
            label={`Change role for ${user.handle ?? user.id}`}
            isLabelHidden
            size="sm"
            value={user.global_role}
            options={ROLE_OPTIONS}
            isDisabled={isSelf || busyId === user.id}
            onChange={(val) => {
              if (val) void changeRole(user, val as GlobalRole)
            }}
          />
        )
      },
    },
    {
      key: 'resume',
      header: 'Resume',
      align: 'end' as const,
      renderCell: (user: ProfileRow) => (
        <Button
          label="View resume"
          size="sm"
          variant="ghost"
          isLoading={resumeLoadingId === user.id}
          onClick={() => void handleViewResume(user)}
        />
      ),
    },
  ]

  const confirmNeedsReason =
    confirmTarget?.newStatus === 'rejected' || confirmTarget?.newStatus === 'suspended'

  const emptyState = (
    <EmptyState
      icon={<UsersIcon />}
      title="No users found"
      description="Contributor accounts will appear here after sign-up."
      isCompact
    />
  )

  return (
    <Section maxWidth={1280} variant="transparent" padding={0}>
      <VStack gap={6}>
        <VStack gap={1}>
          <Heading level={1}>Users</Heading>
          <Text color="secondary">
            Review contributor applications, manage account status, and assign global roles.
          </Text>
        </VStack>

        {error && (
          <Banner
            status="error"
            title={error}
            isDismissable
            onDismiss={() => setError(null)}
          />
        )}

        {loading ? (
          <TableSkeleton rows={6} />
        ) : (
          <>
            <Stack className="hidden md:flex" width="100%">
              <Table
                data={users}
                columns={columns}
                idKey="id"
                hasHover
                emptyState={emptyState}
              />
            </Stack>

            <Stack className="flex md:hidden" width="100%">
              {users.length === 0 ? (
                <Section padding={5}>{emptyState}</Section>
              ) : (
                <Section padding={3}>
                  <List hasDividers edge="flush">
                    {users.map((user) => {
                      const transitions = validStatusTransitions(user.status)
                      const isSelf = user.id === profile?.id
                      const statusOptions = [
                        { value: user.status, label: STATUS_LABELS[user.status] },
                        ...transitions.map((next) => ({
                          value: next,
                          label: STATUS_LABELS[next],
                        })),
                      ]
                      const academicSummary = [
                        user.university,
                        user.course,
                        user.year ? `Year ${user.year}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')

                      return (
                        <ListItem
                          key={user.id}
                          itemKey={user.id}
                          align="start"
                          label={
                            <HStack gap={2} hAlign="between" vAlign="start" wrap="wrap">
                              <VStack gap={0.5}>
                                <Text weight="medium">{user.full_name ?? 'Unnamed'}</Text>
                                <Text type="code" color="secondary" className="break-all">
                                  {user.handle ? `@${user.handle}` : '—'}
                                </Text>
                              </VStack>
                              <HStack gap={1.5} wrap="wrap">
                                <Badge
                                  variant={STATUS_VARIANTS[user.status]}
                                  label={STATUS_LABELS[user.status]}
                                />
                                <Badge
                                  variant="neutral"
                                  label={ROLE_LABELS[user.global_role]}
                                />
                              </HStack>
                            </HStack>
                          }
                          description={
                            <VStack gap={2} width="100%">
                              {academicSummary && (
                                <Text type="supporting" color="secondary">
                                  {academicSummary}
                                </Text>
                              )}
                              <Selector
                                label="Status"
                                size="sm"
                                width="100%"
                                value={user.status}
                                options={statusOptions}
                                isDisabled={
                                  transitions.length === 0 || isSelf || busyId === user.id
                                }
                                onChange={(val) => handleStatusSelect(user, val)}
                              />
                              <Selector
                                label="Role"
                                size="sm"
                                width="100%"
                                value={user.global_role}
                                options={ROLE_OPTIONS}
                                isDisabled={isSelf || busyId === user.id}
                                onChange={(val) => {
                                  if (val) void changeRole(user, val as GlobalRole)
                                }}
                              />
                              <HStack hAlign="start">
                                <Button
                                  label="View resume"
                                  size="sm"
                                  variant="ghost"
                                  isLoading={resumeLoadingId === user.id}
                                  onClick={() => void handleViewResume(user)}
                                />
                              </HStack>
                            </VStack>
                          }
                        />
                      )
                    })}
                  </List>
                </Section>
              )}
            </Stack>
          </>
        )}
      </VStack>

      <Dialog
        isOpen={confirmTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmTarget(null)
            setReason('')
          }
        }}
        purpose="form"
        width={460}
        padding={5}
      >
        {confirmTarget && (
          <VStack gap={4}>
            <DialogHeader
              title="Confirm status change"
              onOpenChange={(open) => {
                if (!open) {
                  setConfirmTarget(null)
                  setReason('')
                }
              }}
            />

            <Text>
              Change{' '}
              <strong>
                {confirmTarget.user.handle
                  ? `@${confirmTarget.user.handle}`
                  : confirmTarget.user.full_name ?? confirmTarget.user.id.slice(0, 8)}
              </strong>{' '}
              to <strong>{STATUS_LABELS[confirmTarget.newStatus]}</strong>?
            </Text>

            {confirmNeedsReason && (
              <TextInput
                label="Reason"
                isOptional
                value={reason}
                onChange={setReason}
                placeholder="Optional note recorded in the audit log"
              />
            )}

            <HStack gap={2} hAlign="end">
              <Button
                label="Cancel"
                variant="secondary"
                onClick={() => {
                  setConfirmTarget(null)
                  setReason('')
                }}
              />
              <Button
                label="Confirm"
                variant={
                  confirmTarget.newStatus === 'rejected' || confirmTarget.newStatus === 'suspended'
                    ? 'destructive'
                    : 'primary'
                }
                onClick={() => void handleConfirmStatus()}
              />
            </HStack>
          </VStack>
        )}
      </Dialog>
    </Section>
  )
}
