import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { Avatar } from '@astryxdesign/core/Avatar'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Link } from '@astryxdesign/core/Link'
import { SideNav, SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav'
import { HStack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useAuth } from '../lib/authContext.ts'
import { subscribeUnread } from '../lib/notificationsSync.ts'
import { supabase } from '../lib/supabase.ts'
import {
  AuditNavIcon,
  BellNavIcon,
  BriefcaseIcon,
  HelpNavIcon,
  HomeIcon,
  LayersIcon,
  LogOutIcon,
  MessageSquareIcon,
  ShieldNavIcon,
  SlidersIcon,
  UserNavIcon,
  UsersNavIcon,
} from './NavIcons.tsx'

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
    <HStack paddingInline={3} paddingBlock={3} vAlign="center">
      <Link href="/" label="Decbricks home">
        <img
          src="/brand/decbricks-wordmark-white.svg"
          alt="Decbricks"
          width={118}
          height={22}
          className="h-5.5 w-auto"
        />
      </Link>
    </HStack>
  )

  const footer = (
    <VStack gap={2} className="sidebar-user-card pt-3">
      {profile && (
        <HStack gap={2} vAlign="center" hAlign="between" paddingInline={1}>
          <Link href="/me" label="Your profile" className="min-w-0 flex-1">
            <HStack gap={2} vAlign="center">
              <Avatar
                src={profile.avatar_url ?? undefined}
                name={profile.full_name ?? profile.handle ?? 'Contributor'}
                size="sm"
              />
              <VStack gap={0} className="min-w-0 flex-1">
                <Text type="label" color="primary" maxLines={1}>
                  {profile.full_name ?? profile.handle ?? 'Contributor'}
                </Text>
                <Text type="supporting" color="disabled" maxLines={1}>
                  @{profile.handle ?? 'member'}
                </Text>
              </VStack>
            </HStack>
          </Link>
          <Button
            label="Sign out"
            variant="ghost"
            size="sm"
            icon={<LogOutIcon />}
            isIconOnly
            onClick={() => void signOut()}
          />
        </HStack>
      )}
    </VStack>
  )

  return (
    <SideNav header={header} footer={footer}>
      <SideNavSection title="Workspace">
        <SideNavItem
          label="Home"
          href="/"
          icon={<HomeIcon />}
          isSelected={isSelected('/')}
        />
        <SideNavItem
          label="Projects"
          href="/projects"
          icon={<LayersIcon />}
          isSelected={isSelected('/projects')}
        />
        <SideNavItem
          label="My Projects"
          href="/my-projects"
          icon={<BriefcaseIcon />}
          isSelected={isSelected('/my-projects')}
        />
      </SideNavSection>

      <SideNavSection title="Community">
        <SideNavItem
          label="Contributors"
          href="/contributors"
          icon={<UsersNavIcon />}
          isSelected={isSelected('/contributors')}
        />
        <SideNavItem
          label="Notifications"
          href="/notifications"
          icon={<BellNavIcon />}
          isSelected={isSelected('/notifications')}
          endContent={unreadCount > 0 ? <Badge variant="info" label={unreadCount} /> : undefined}
        />
        <SideNavItem
          label="Discord"
          icon={<MessageSquareIcon />}
          onClick={() => window.open(DISCORD_URL, '_blank', 'noopener,noreferrer')}
          endContent={<Text type="supporting" color="disabled">↗</Text>}
        />
      </SideNavSection>

      <SideNavSection title="Your Space">
        <SideNavItem
          label="Profile"
          href="/me"
          icon={<UserNavIcon />}
          isSelected={isSelected('/me')}
        />
        <SideNavItem
          label="Settings"
          href="/settings"
          icon={<SlidersIcon />}
          isSelected={isSelected('/settings')}
        />
        <SideNavItem
          label="Help"
          href="/help"
          icon={<HelpNavIcon />}
          isSelected={isSelected('/help')}
        />
      </SideNavSection>

      {role === 'admin' && (
        <SideNavSection title="Admin">
          <SideNavItem
            label="Users"
            href="/admin/users"
            icon={<ShieldNavIcon />}
            isSelected={isSelected('/admin/users')}
          />
          <SideNavItem
            label="Admin Projects"
            href="/admin/projects"
            icon={<LayersIcon />}
            isSelected={isSelected('/admin/projects')}
          />
          <SideNavItem
            label="Audit Log"
            href="/admin/audit"
            icon={<AuditNavIcon />}
            isSelected={isSelected('/admin/audit')}
          />
        </SideNavSection>
      )}

      {role === 'exec_pm' && (
        <SideNavSection title="Staff">
          <SideNavItem
            label="Manage Projects"
            href="/admin/projects"
            icon={<LayersIcon />}
            isSelected={isSelected('/admin/projects')}
          />
        </SideNavSection>
      )}
    </SideNav>
  )
}
