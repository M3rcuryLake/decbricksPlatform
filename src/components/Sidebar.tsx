import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Link } from '@astryxdesign/core/Link'
import { SideNav, SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav'
import { HStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useAuth } from '../lib/authContext.ts'
import { subscribeUnread } from '../lib/notificationsSync.ts'
import { supabase } from '../lib/supabase.ts'

const DISCORD_URL = 'https://discord.gg/decbricks'

export default function Sidebar() {
  const { profile, signOut } = useAuth()
  const location = useLocation()
  const [unreadCount, setUnreadCount] = useState(0)

  const userId = profile?.id
  const role = profile?.global_role

  useEffect(() => {
    if (!userId) return

    let cancelled = false
    void supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('read_at', null)
      .then(({ count, error }) => {
        if (cancelled) return
        if (!error && typeof count === 'number') {
          setUnreadCount(count)
        }
      })

    return () => {
      cancelled = true
    }
  }, [userId, location.pathname])

  useEffect(() => {
    return subscribeUnread((event) => {
      setUnreadCount((current) =>
        event.type === 'set' ? event.value : Math.max(0, current + event.value),
      )
    })
  }, [])

  const isSelected = (href: string) =>
    href === '/' ? location.pathname === '/' : location.pathname.startsWith(href)

  const header = (
    <HStack paddingInline={3} paddingBlock={2} vAlign="center">
      <Link href="/" label="Decbricks home">
        <img
          src="/brand/decbricks-wordmark-white.svg"
          alt="Decbricks"
          width={124}
          height={24}
          className="h-6 w-auto"
        />
      </Link>
    </HStack>
  )

  const footer = (
    <Button
      label="Sign out"
      variant="secondary"
      width="100%"
      onClick={() => void signOut()}
    />
  )

  return (
    <SideNav header={header} footer={footer}>
      <SideNavSection title="Workspace">
        <SideNavItem label="Home" href="/" isSelected={isSelected('/')} />
        <SideNavItem label="Projects" href="/projects" isSelected={isSelected('/projects')} />
        <SideNavItem label="My Projects" href="/my-projects" isSelected={isSelected('/my-projects')} />
      </SideNavSection>

      <SideNavSection title="Community">
        <SideNavItem
          label="Contributors"
          href="/contributors"
          isSelected={isSelected('/contributors')}
        />
        <SideNavItem
          label="Notifications"
          href="/notifications"
          isSelected={isSelected('/notifications')}
          endContent={unreadCount > 0 ? <Badge variant="info" label={unreadCount} /> : undefined}
        />
        <SideNavItem
          label="Discord"
          onClick={() => window.open(DISCORD_URL, '_blank', 'noopener,noreferrer')}
          endContent={<Text type="supporting">↗</Text>}
        />
      </SideNavSection>

      <SideNavSection title="Your Space">
        <SideNavItem label="Profile" href="/me" isSelected={isSelected('/me')} />
        <SideNavItem label="Settings" href="/settings" isSelected={isSelected('/settings')} />
        <SideNavItem label="Help" href="/help" isSelected={isSelected('/help')} />
      </SideNavSection>

      {role === 'admin' && (
        <SideNavSection title="Admin">
          <SideNavItem
            label="Users"
            href="/admin/users"
            isSelected={isSelected('/admin/users')}
          />
          <SideNavItem
            label="Admin Projects"
            href="/admin/projects"
            isSelected={isSelected('/admin/projects')}
          />
          <SideNavItem
            label="Audit Log"
            href="/admin/audit"
            isSelected={isSelected('/admin/audit')}
          />
        </SideNavSection>
      )}

      {role === 'exec_pm' && (
        <SideNavSection title="Staff">
          <SideNavItem
            label="Manage Projects"
            href="/admin/projects"
            isSelected={isSelected('/admin/projects')}
          />
        </SideNavSection>
      )}
    </SideNav>
  )
}
