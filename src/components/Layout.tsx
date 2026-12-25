import { Outlet } from 'react-router'
import { AppShell } from '@astryxdesign/core/AppShell'
import { PageTransition } from './PageTransition.tsx'
import Sidebar from './Sidebar.tsx'

export default function Layout() {
  return (
    <AppShell sideNav={<Sidebar />} contentPadding={5} height="fill" variant="surface">
      <PageTransition>
        <Outlet context={{}} />
      </PageTransition>
    </AppShell>
  )
}
