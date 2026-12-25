import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { AccountStatus } from './statusRouting.ts'

export type GlobalRole = 'contributor' | 'lead' | 'exec_pm' | 'admin'
export type AvailabilityStatus = 'available' | 'busy' | 'unavailable'

export type OwnProfile = {
  id: string
  handle: string | null
  full_name: string | null
  avatar_url: string | null
  bio: string | null
  university: string | null
  course: string | null
  year: number | null
  grad_year: number | null
  linkedin_url: string | null
  github_url: string | null
  achievements: string | null
  hidden_fields?: string[] | null
  directory_visible?: boolean
  availability?: AvailabilityStatus
  weekly_hours?: number | null
  status_reason?: string | null
  is_finance_admin?: boolean
  global_role: GlobalRole
  status: AccountStatus
  created_at: string
}

export type AuthState = {
  session: Session | null
  profile: OwnProfile | null
  loading: boolean
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

export const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
