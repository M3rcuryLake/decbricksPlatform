import { useEffect, useState } from 'react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { Heading } from '@astryxdesign/core/Heading'
import { Link } from '@astryxdesign/core/Link'
import { List, ListItem } from '@astryxdesign/core/List'
import { Section } from '@astryxdesign/core/Section'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useAuth } from '../lib/authContext.ts'
import { supabase } from '../lib/supabase.ts'

type NotificationRow = {
  id: string
  type: string
  payload: Record<string, unknown> | null
  read_at: string | null
  emailed_at: string | null
  created_at: string
}

function getNotificationDisplay(
  type: string,
  payload: Record<string, unknown> | null,
): { title: string; href: string } {
  switch (type) {
    case 'account_approved':
      return { title: 'Your profile was approved', href: '/' }
    case 'account_rejected':
      return { title: 'Profile review update', href: '/onboarding' }
    case 'account_submitted':
      return { title: 'New contributor application submitted', href: '/admin/users' }
    case 'application_decided': {
      const accepted =
        typeof payload === 'object' && payload !== null && payload.accepted === true
      return {
        title: accepted
          ? 'Your project application was accepted'
          : 'Update on your project application',
        href: '/my-projects',
      }
    }
    case 'project_opened':
      return { title: 'A project is open for applications', href: '/projects' }
    default:
      return { title: 'Platform notification', href: '/' }
  }
}

function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export default function Notifications() {
  const { profile } = useAuth()
  const [notifications, setNotifications] = useState<NotificationRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [markingId, setMarkingId] = useState<string | null>(null)
  const [markingAll, setMarkingAll] = useState(false)

  useEffect(() => {
    if (!profile?.id) return
    let cancelled = false

    void (async () => {
      setLoading(true)
      setError(null)

      const { data, error: queryError } = await supabase
        .from('notifications')
        .select('id, type, payload, read_at, emailed_at, created_at')
        .order('created_at', { ascending: false })
        .limit(50)

      if (cancelled) return

      if (queryError) {
        setError(queryError.message)
        setNotifications([])
        setLoading(false)
        return
      }

      setNotifications((data ?? []) as NotificationRow[])
      setLoading(false)
    })()

    return () => {
      cancelled = true
    }
  }, [profile?.id])

  const unreadCount = notifications.filter((n) => n.read_at === null).length

  async function handleMarkRead(id: string) {
    setActionError(null)
    setMarkingId(id)
    const readAt = new Date().toISOString()

    const { error: updateError } = await supabase
      .from('notifications')
      .update({ read_at: readAt })
      .eq('id', id)

    setMarkingId(null)

    if (updateError) {
      setActionError(updateError.message)
      return
    }

    setNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read_at: readAt } : item)),
    )
  }

  async function handleMarkAllRead() {
    setActionError(null)
    setMarkingAll(true)
    const readAt = new Date().toISOString()

    const { error: updateError } = await supabase
      .from('notifications')
      .update({ read_at: readAt })
      .is('read_at', null)

    setMarkingAll(false)

    if (updateError) {
      setActionError(updateError.message)
      return
    }

    setNotifications((prev) =>
      prev.map((item) => (item.read_at === null ? { ...item, read_at: readAt } : item)),
    )
  }

  return (
    <Section maxWidth={1080} variant="transparent" padding={0}>
      <VStack gap={6}>
        <HStack gap={4} hAlign="between" vAlign="end" wrap="wrap">
          <VStack gap={1}>
            <Heading level={1}>Notifications</Heading>
            <Text color="secondary">
              Updates on your contributor profile, project applications, and open projects.
            </Text>
          </VStack>
          {unreadCount > 0 && (
            <Button
              label="Mark all read"
              variant="secondary"
              size="sm"
              isLoading={markingAll}
              isDisabled={markingId !== null}
              onClick={() => void handleMarkAllRead()}
            />
          )}
        </HStack>

        {error && (
          <Banner status="error" title="Could not load notifications" description={error} />
        )}

        {actionError && (
          <Banner
            status="error"
            title="Could not update notification"
            description={actionError}
            isDismissable
            onDismiss={() => setActionError(null)}
          />
        )}

        {loading ? (
          <Text color="secondary">Loading notifications…</Text>
        ) : !error ? (
          <Section padding={5}>
            {notifications.length === 0 ? (
              <EmptyState
                title="No notifications yet"
                description="Account updates and project activity will appear here."
                isCompact
              />
            ) : (
              <List hasDividers edge="flush">
                {notifications.map((n) => {
                  const display = getNotificationDisplay(n.type, n.payload)
                  const isUnread = n.read_at === null

                  return (
                    <ListItem
                      key={n.id}
                      itemKey={n.id}
                      label={
                        <HStack gap={2} vAlign="center" wrap="wrap">
                          <Link
                            href={display.href}
                            weight={isUnread ? 'semibold' : 'normal'}
                            color="primary"
                          >
                            {display.title}
                          </Link>
                          {isUnread && <Badge variant="info" label="Unread" />}
                        </HStack>
                      }
                      description={
                        <Text type="supporting" color="disabled" hasTabularNumbers>
                          {formatTimestamp(n.created_at)}
                        </Text>
                      }
                      endContent={
                        isUnread ? (
                          <Button
                            label="Mark read"
                            variant="ghost"
                            size="sm"
                            isLoading={markingId === n.id}
                            isDisabled={markingAll}
                            onClick={() => void handleMarkRead(n.id)}
                          />
                        ) : undefined
                      }
                    />
                  )
                })}
              </List>
            )}
          </Section>
        ) : null}
      </VStack>
    </Section>
  )
}
