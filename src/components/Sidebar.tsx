import { useLocation, useNavigate } from 'react-router'
import { useAuth } from '../lib/authContext.ts'

type NavItem = {
  label: string
  href: string
  external?: boolean
}

type NavGroup = {
  title: string
  items: NavItem[]
}

const sidebarItemClass =
  'flex w-full items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2 text-sm text-[var(--color-muted)] hover:bg-[#f3f4f6] hover:text-[var(--color-primary)]'

const sidebarItemActiveClass =
  'flex w-full items-center gap-3 rounded-[var(--radius-sm)] px-3 py-2 text-sm bg-[var(--color-primary)] text-[var(--color-primary-text)]'

const sidebarGroupTitleClass =
  'px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)]'

export default function Sidebar() {
  const { profile, signOut } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  const isActive = (href: string) => location.pathname === href

  const existingRoutes = new Set(['/', '/me', '/help', '/admin/users'])

const groups: NavGroup[] = [
  {
    title: 'Workspace',
    items: [
      { label: 'My Projects', href: '/my-projects' },
      { label: 'Notifications', href: '/notifications' },
      { label: 'Browse Projects', href: '/projects' },
    ].filter((item) => existingRoutes.has(item.href)),
  },
  {
    title: 'Community',
    items: [
      { label: 'Students', href: '/students' },
      { label: 'Discussions', href: 'https://discord.gg/decbricks', external: true },
    ].filter((item) => item.external || existingRoutes.has(item.href)),
  },
  {
    title: 'Your Space',
    items: [
      { label: 'Profile', href: '/me' },
      { label: 'Helpdesk', href: '/help' },
    ],
  },
]

if (profile?.global_role === 'admin') {
  groups.push({
    title: 'Admin',
    items: [{ label: 'Users', href: '/admin/users' }],
  })
}

// Hide groups with no visible items
const visibleGroups = groups.filter((g) => g.items.length > 0)

  return (
    <aside
      className="fixed inset-y-0 left-0 z-40 w-[260px] bg-[var(--color-surface)] border-r border-[var(--color-border)] flex flex-col h-dvh"
      aria-label="Main navigation"
    >
      <div className="flex items-center gap-3 px-4 py-4 border-b border-[var(--color-border)]">
        <span className="text-xl font-bold text-[var(--color-primary)]">D</span>
        <span className="text-sm font-semibold text-[var(--color-text)]">Decbricks</span>
      </div>

      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-2">
        {visibleGroups.map((group) => (
          <div key={group.title}>
            <p className={sidebarGroupTitleClass}>{group.title}</p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = isActive(item.href)
                return (
                  <button
                    key={item.label}
                    onClick={() => {
                      if (item.external) {
                        window.open(item.href, '_blank')
                      } else {
                        navigate(item.href)
                      }
                    }}
                    className={active ? sidebarItemActiveClass : sidebarItemClass}
                    title={item.external ? 'Opens in a new tab' : undefined}
                  >
                    {item.label}
                    {item.external && (
                      <span className="ml-auto text-[10px] text-[var(--color-muted)]">↗</span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-[var(--color-border)]">
        <button
          onClick={() => void signOut()}
          className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-muted)] hover:bg-[#fef2f2] hover:text-[var(--color-danger)]"
        >
          Sign out
        </button>
      </div>
    </aside>
  )
}
