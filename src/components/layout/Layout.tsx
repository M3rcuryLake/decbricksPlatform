import { Outlet, useLocation } from 'react-router'
import { AppShell } from '@astryxdesign/core/AppShell'
import { Avatar } from '@astryxdesign/core/Avatar'
import { Badge } from '@astryxdesign/core/Badge'
import { Link } from '@astryxdesign/core/Link'
import { HStack, Stack } from '@astryxdesign/core/Stack'
import { Text } from '@astryxdesign/core/Text'
import { useAuth } from '@/lib/authContext.ts'
import { PageTransition } from '@/components/layout/PageTransition.tsx'
import Sidebar from '@/components/layout/Sidebar.tsx'
import { VerifiedBadge } from '@/components/ui/VerifiedBadge.tsx'

function routeBreadcrumb(pathname: string): { section: string; page: string } {
  if (pathname === '/') return { section: 'Workspace', page: 'Overview' }
  if (pathname === '/projects') return { section: 'Workspace', page: 'Projects' }
  if (pathname.startsWith('/projects/')) return { section: 'Workspace', page: 'Project detail' }
  if (pathname === '/my-projects') return { section: 'Workspace', page: 'My Projects' }
  if (pathname === '/contributors') return { section: 'Community', page: 'Contributors' }
  if (pathname.startsWith('/u/')) return { section: 'Community', page: 'Contributor profile' }
  if (pathname === '/notifications') return { section: 'Community', page: 'Notifications' }
  if (pathname === '/me') return { section: 'Your Space', page: 'Profile' }
  if (pathname === '/settings') return { section: 'Your Space', page: 'Settings' }
  if (pathname === '/help') return { section: 'Your Space', page: 'Help' }
  if (pathname === '/admin/users') return { section: 'Admin', page: 'Users' }
  if (pathname === '/admin/projects') return { section: 'Admin', page: 'Projects' }
  if (pathname === '/admin/audit') return { section: 'Admin', page: 'Audit Log' }
  return { section: 'Decbricks', page: 'Portal' }
}

function WorkspaceTopBar() {
  const { pathname } = useLocation()
  const { profile } = useAuth()
  const crumb = routeBreadcrumb(pathname)

  return (
    <HStack
      as="header"
      width="100%"
      height={52}
      hAlign="between"
      vAlign="center"
      className="workspace-topbar px-5 md:px-10"
    >
      <HStack gap={2} vAlign="center">
        <Text type="supporting" color="disabled">
          {crumb.section}
        </Text>
        <Text type="supporting" color="disabled">
          /
        </Text>
        <Text type="label" color="primary">
          {crumb.page}
        </Text>
      </HStack>

      {profile && (
        <HStack gap={3} vAlign="center">
          {profile.status === 'active' ? (
            <VerifiedBadge />
          ) : (
            <Badge variant="warning" label="Pending verification" />
          )}
          <Link href="/me" label="Open your profile">
            <HStack gap={2} vAlign="center">
              <Avatar
                src={profile.avatar_url ?? undefined}
                name={profile.full_name ?? profile.handle ?? 'Contributor'}
                size="xsm"
              />
              <Text type="supporting" color="secondary" className="hidden sm:inline">
                @{profile.handle ?? 'member'}
              </Text>
            </HStack>
          </Link>
        </HStack>
      )}
    </HStack>
  )
}

export default function Layout() {
  return (
    <AppShell
      sideNav={<Sidebar />}
      topNav={<WorkspaceTopBar />}
      contentPadding={0}
      height="fill"
      variant="wash"
    >
      <Stack className="px-6 py-8 pl-[260px] md:px-10 md:py-10 md:pl-[280px]">
        <PageTransition>
          <Outlet context={{}} />
        </PageTransition>
      </Stack>
    </AppShell>
  )
}
