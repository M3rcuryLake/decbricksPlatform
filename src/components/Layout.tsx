import { Outlet } from 'react-router'
import { AppShell } from '@astryxdesign/core/AppShell'
import Sidebar from './Sidebar.tsx'

export default function Layout() {
  return (
    <AppShell sideNav={<Sidebar />} contentPadding={6} height="fill" variant="surface">
      <Outlet context={{}} />
    </AppShell>
  )
}
