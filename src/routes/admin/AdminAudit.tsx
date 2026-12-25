import { useCallback, useEffect, useState } from 'react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { Section } from '@astryxdesign/core/Section'
import { Selector } from '@astryxdesign/core/Selector'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Table } from '@astryxdesign/core/Table'
import { Text } from '@astryxdesign/core/Text'
import { supabase } from '../../lib/supabase.ts'

type AuditLogRow = {
  id: string
  actor_id: string | null
  action: string
  target_type: string | null
  target_id: string | null
  meta: Record<string, unknown> | null
  created_at: string
}

const ACTION_OPTIONS = [
  { value: 'all', label: 'All actions' },
  { value: 'account_approved', label: 'account_approved' },
  { value: 'account_rejected', label: 'account_rejected' },
  { value: 'account_suspended', label: 'account_suspended' },
  { value: 'account_reactivated', label: 'account_reactivated' },
  { value: 'role_changed', label: 'role_changed' },
  { value: 'project.created', label: 'project.created' },
  { value: 'brief.read', label: 'brief.read' },
  { value: 'brief.updated', label: 'brief.updated' },
  { value: 'resume.read', label: 'resume.read' },
]

function badgeVariantForAction(
  action: string,
): 'neutral' | 'info' | 'success' | 'warning' | 'error' {
  switch (action) {
    case 'account_approved':
    case 'account_reactivated':
    case 'project.created':
      return 'success'
    case 'account_rejected':
    case 'account_suspended':
      return 'error'
    case 'role_changed':
    case 'brief.updated':
      return 'warning'
    case 'brief.read':
    case 'resume.read':
      return 'info'
    default:
      return 'neutral'
  }
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function summarizeMeta(meta: Record<string, unknown> | null): string {
  if (!meta || Object.keys(meta).length === 0) return '—'
  try {
    return JSON.stringify(meta)
  } catch {
    return '—'
  }
}

export default function AdminAudit() {
  const [rows, setRows] = useState<AuditLogRow[]>([])
  const [actionFilter, setActionFilter] = useState<string>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchAuditLog = useCallback(async (action: string) => {
    let query = supabase
      .from('audit_log')
      .select('id, actor_id, action, target_type, target_id, meta, created_at')
      .order('created_at', { ascending: false })
      .limit(100)

    if (action !== 'all') {
      query = query.eq('action', action)
    }

    return query
  }, [])

  const refreshAuditLog = useCallback(
    async (action: string) => {
      setLoading(true)
      setError(null)
      try {
        const { data, error: fetchErr } = await fetchAuditLog(action)
        if (fetchErr) {
          setError(fetchErr.message)
          return
        }
        setRows((data ?? []) as AuditLogRow[])
      } finally {
        setLoading(false)
      }
    },
    [fetchAuditLog],
  )

  useEffect(() => {
    let cancelled = false
    void fetchAuditLog(actionFilter).then(({ data, error: fetchErr }) => {
      if (cancelled) return
      if (fetchErr) {
        setError(fetchErr.message)
      } else {
        setError(null)
        setRows((data ?? []) as AuditLogRow[])
      }
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [actionFilter, fetchAuditLog])

  const columns = [
    {
      key: 'created_at',
      header: 'Timestamp',
      renderCell: (row: AuditLogRow) => (
        <Text type="code" hasTabularNumbers textWrap="nowrap">
          {formatTimestamp(row.created_at)}
        </Text>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      renderCell: (row: AuditLogRow) => (
        <Badge variant={badgeVariantForAction(row.action)} label={row.action} />
      ),
    },
    {
      key: 'actor_id',
      header: 'Actor ID',
      renderCell: (row: AuditLogRow) => (
        <Text type="code" color="secondary" maxLines={1}>
          {row.actor_id ?? '—'}
        </Text>
      ),
    },
    {
      key: 'target',
      header: 'Target',
      renderCell: (row: AuditLogRow) => (
        <VStack gap={0.5}>
          <Text>{row.target_type ?? '—'}</Text>
          <Text type="code" color="secondary" maxLines={1}>
            {row.target_id ?? '—'}
          </Text>
        </VStack>
      ),
    },
    {
      key: 'meta',
      header: 'Meta',
      renderCell: (row: AuditLogRow) => (
        <Text type="code" color="secondary" maxLines={2}>
          {summarizeMeta(row.meta)}
        </Text>
      ),
    },
  ]

  return (
    <Section maxWidth={1280} variant="transparent" padding={0}>
      <VStack gap={6}>
        <HStack hAlign="between" vAlign="end" gap={4} wrap="wrap">
          <VStack gap={1}>
            <Heading level={1}>Audit log</Heading>
            <Text color="secondary">
              Latest 100 security and governance events recorded across accounts, roles, briefs, and
              resumes.
            </Text>
          </VStack>

          <HStack gap={2} vAlign="end">
            <Selector
              label="Action"
              width={240}
              value={actionFilter}
              options={ACTION_OPTIONS}
              onChange={(val) => {
                const next = val ?? 'all'
                setLoading(true)
                setActionFilter(next)
              }}
            />
            <Button
              label="Refresh"
              variant="secondary"
              isLoading={loading}
              onClick={() => void refreshAuditLog(actionFilter)}
            />
          </HStack>
        </HStack>

        {error && (
          <Banner status="error" title={error} isDismissable onDismiss={() => setError(null)} />
        )}

        {loading && rows.length === 0 ? (
          <Text color="secondary">Loading audit log…</Text>
        ) : (
          <Table
            data={rows}
            columns={columns}
            idKey="id"
            hasHover
            emptyState={
              <EmptyState
                title="No audit events"
                description="Matching audit entries will appear here as actions are recorded."
                isCompact
              />
            }
          />
        )}
      </VStack>
    </Section>
  )
}
