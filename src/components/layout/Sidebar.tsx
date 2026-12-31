import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { Avatar } from '@astryxdesign/core/Avatar'
import { Badge } from '@astryxdesign/core/Badge'
import { Button } from '@astryxdesign/core/Button'
import { Link } from '@astryxdesign/core/Link'
import { SideNav, SideNavItem, SideNavSection } from '@astryxdesign/core/SideNav'
import { HStack, Stack, VStack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useAuth, type GlobalRole } from '@/lib/authContext.ts'
import { subscribeUnread } from '@/lib/notificationsSync.ts'
import { supabase } from '@/lib/supabase.ts'
import {
  AuditNavIcon,
  BellNavIcon,
  BriefcaseIcon,
  ChevronDownIcon,
  ChevronsUpDownIcon,
  DiscordIcon,
  HelpNavIcon,
  HomeIcon,
  LayersIcon,
  LogOutIcon,
  MessageSquareIcon,
  ShieldNavIcon,
  SlidersIcon,
  UserNavIcon,
  UsersNavIcon,
} from '@/components/icons/NavIcons.tsx'

const DISCORD_URL = 'https://discord.gg/decbricks'

const ROLE_SUBTITLE: Record<GlobalRole, string> = {
  contributor: 'Contributor Portal',
  lead: 'Project Lead Portal',
  exec_pm: 'Executive PM Portal',
  admin: 'Admin Workspace',
}

export default function Sidebar() {
  const { profile, signOut } = useAuth()
  const location = useLocation()
  const [unreadCount, setUnreadCount] = useState(0)
  const [collapsed, setCollapsed] = useState(false)

  const userId = profile?.id
  const role = profile?.global_role
  const isVerified = profile?.status === 'active'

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

  // Discord-style server/workspace switcher header card (collapses cleanly to emblem tile).
  const header = collapsed ? (
    <HStack hAlign="center" paddingBlock={2}>
      <Link href="/" label="Decbricks home">
        <Stack className="discord-server-emblem">
          <Text type="label" color="primary" weight="bold">
            D
          </Text>
        </Stack>
      </Link>
    </HStack>
  ) : (
    <Stack paddingInline={2} paddingBlock={2} width="100%">
      <Link href="/" label="Decbricks home" className="block w-full">
        <HStack
          gap={3}
          vAlign="center"
          hAlign="between"
          padding={3}
          width="100%"
          className="discord-server-card"
        >
          <HStack gap={3} vAlign="center" className="min-w-0 flex-1">
            <Stack className="discord-server-emblem">
              <Text type="label" color="primary" weight="bold">
                D
              </Text>
            </Stack>
            <VStack gap={0} className="min-w-0 flex-1">
              <HStack gap={1.5} vAlign="center">
                <img
                  src="/brand/decbricks-wordmark-white.svg"
                  alt="Decbricks"
                  width={94}
                  height={18}
                  className="h-4.5 w-auto"
                />
                {isVerified && (
                  <Stack className="presence-dot" aria-label="Verified workspace member" />
                )}
              </HStack>
              <Text type="supporting" color="disabled" maxLines={1}>
                {role ? ROLE_SUBTITLE[role] : 'Contributor Portal'}
              </Text>
            </VStack>
          </HStack>
          <Text color="disabled">
            <ChevronsUpDownIcon />
          </Text>
        </HStack>
      </Link>
    </Stack>
  )

  // Discord-style docked bottom user bar with avatar, presence dot, settings gear & logout.
  const footer = collapsed ? (
    <VStack gap={2} hAlign="center" paddingBlock={2}>
      {profile && (
        <Link href="/me" label="Your profile">
          <Avatar
            src={profile.avatar_url ?? undefined}
            name={profile.full_name ?? profile.handle ?? 'Contributor'}
            size="sm"
          />
        </Link>
      )}
      <Button
        label="Sign out"
        variant="ghost"
        size="sm"
        icon={<LogOutIcon />}
        isIconOnly
        onClick={() => void signOut()}
      />
    </VStack>
  ) : (
    <Stack paddingInline={2} paddingBlock={2} width="100%">
      {profile && (
        <HStack
          gap={2}
          vAlign="center"
          hAlign="between"
          padding={2}
          width="100%"
          className="discord-user-dock"
        >
          <Link href="/me" label="Your profile" className="min-w-0 flex-1">
            <HStack gap={2} vAlign="center">
              <Stack className="relative shrink-0">
                <Avatar
                  src={profile.avatar_url ?? undefined}
                  name={profile.full_name ?? profile.handle ?? 'Contributor'}
                  size="sm"
                />
              </Stack>
              <VStack gap={0} className="min-w-0 flex-1">
                <HStack gap={1.5} vAlign="center">
                  <Text type="label" color="primary" maxLines={1}>
                    {profile.full_name ?? profile.handle ?? 'Contributor'}
                  </Text>
                  <Stack
                    className={isVerified ? 'presence-dot' : 'presence-dot presence-dot-pending'}
                  />
                </HStack>
                <Text type="supporting" color="disabled" maxLines={1}>
                  @{profile.handle ?? 'member'}
                </Text>
              </VStack>
            </HStack>
          </Link>
          <HStack gap={0.5} vAlign="center">
            <Button
              label="Settings"
              variant="ghost"
              size="sm"
              href="/settings"
              icon={<SlidersIcon />}
              isIconOnly
            />
            <Button
              label="Sign out"
              variant="ghost"
              size="sm"
              icon={<LogOutIcon />}
              isIconOnly
              onClick={() => void signOut()}
            />
          </HStack>
        </HStack>
      )}
    </Stack>
  )

  return (
    <SideNav
      header={header}
      footer={footer}
      collapsible={{
        isCollapsed: collapsed,
        onCollapsedChange: setCollapsed,
        hasButton: true,
        buttonLabel: collapsed ? 'Expand sidebar' : 'Collapse sidebar',
      }}
    >
      <SideNavSection title="General" endContent={<ChevronDownIcon />}>
        <SideNavItem
          label="Overview"
          href="/"
          size="lg"
          icon={<HomeIcon />}
          isSelected={isSelected('/')}
        />
        <SideNavItem
          label="Projects"
          href="/projects"
          size="lg"
          icon={<LayersIcon />}
          isSelected={isSelected('/projects')}
        />
        <SideNavItem
          label="My Projects"
          href="/my-projects"
          size="lg"
          icon={<BriefcaseIcon />}
          isSelected={isSelected('/my-projects')}
        />
      </SideNavSection>

      <SideNavSection title="Community" endContent={<ChevronDownIcon />}>
        <SideNavItem
          label="Contributors"
          href="/contributors"
          size="lg"
          icon={<UsersNavIcon />}
          isSelected={isSelected('/contributors')}
        />
        <SideNavItem
          label="Notifications"
          href="/notifications"
          size="lg"
          icon={<BellNavIcon />}
          isSelected={isSelected('/notifications')}
          endContent={unreadCount > 0 ? <Badge variant="info" label={unreadCount} /> : undefined}
        />
        <SideNavItem
          label="Discord"
          size="lg"
          icon={<DiscordIcon />}
          onClick={() => window.open(DISCORD_URL, '_blank', 'noopener,noreferrer')}
          endContent={<Text type="supporting" color="disabled">↗</Text>}
        />
        <SideNavItem
          label="Chat"
          href="/chat"
          size="lg"
          icon={<MessageSquareIcon />}
          isSelected={isSelected('/chat')}
        />
      </SideNavSection>

      <SideNavSection title="Account" endContent={<ChevronDownIcon />}>
        <SideNavItem
          label="Profile"
          href="/me"
          size="lg"
          icon={<UserNavIcon />}
          isSelected={isSelected('/me')}
        />
        <SideNavItem
          label="Settings"
          href="/settings"
          size="lg"
          icon={<SlidersIcon />}
          isSelected={isSelected('/settings')}
        />
        <SideNavItem
          label="Help"
          href="/help"
          size="lg"
          icon={<HelpNavIcon />}
          isSelected={isSelected('/help')}
        />
      </SideNavSection>

      {role === 'admin' && (
        <SideNavSection title="Administration" endContent={<ChevronDownIcon />}>
          <SideNavItem
            label="Users"
            href="/admin/users"
            size="lg"
            icon={<ShieldNavIcon />}
            isSelected={isSelected('/admin/users')}
          />
          <SideNavItem
            label="Admin Projects"
            href="/admin/projects"
            size="lg"
            icon={<LayersIcon />}
            isSelected={isSelected('/admin/projects')}
          />
          <SideNavItem
            label="Audit Log"
            href="/admin/audit"
            size="lg"
            icon={<AuditNavIcon />}
            isSelected={isSelected('/admin/audit')}
          />
        </SideNavSection>
      )}

      {role === 'exec_pm' && (
        <SideNavSection title="Staff" endContent={<ChevronDownIcon />}>
          <SideNavItem
            label="Manage Projects"
            href="/admin/projects"
            size="lg"
            icon={<LayersIcon />}
            isSelected={isSelected('/admin/projects')}
          />
        </SideNavSection>
      )}
    </SideNav>
  )
}
