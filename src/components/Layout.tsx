import { Outlet } from 'react-router'
import Sidebar from './Sidebar.tsx'

export default function Layout() {
  return (
    <div className="flex h-dvh bg-[var(--color-bg)] font-[var(--font-sans)] text-[var(--color-text)]">
      <Sidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        <Outlet context={{}} />
      </main>
    </div>
  )
}
