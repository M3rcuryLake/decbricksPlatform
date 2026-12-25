import type { ReactNode } from 'react'
import { useLocation } from 'react-router'
import { Stack } from '@astryxdesign/core/Stack'

export function PageTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <Stack key={pathname} width="100%" className="page-enter">
      {children}
    </Stack>
  )
}
