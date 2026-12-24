import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { AccountStatus } from './statusRouting.ts'
import { supabase } from './supabase.ts'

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
  global_role: 'student' | 'lead' | 'exec_pm' | 'admin'
  status: AccountStatus
  created_at: string
}

type AuthState = {
  session: Session | null
  profile: OwnProfile | null
  loading: boolean
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

type LoadedProfile = { userId: string; data: OwnProfile | null }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [sessionLoading, setSessionLoading] = useState(true)
  const [loadedProfile, setLoadedProfile] = useState<LoadedProfile | null>(null)

  useEffect(() => {
    // Fires once for the initial session (INITIAL_SESSION) and on every later change.
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setSessionLoading(false)
    })

    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id

  useEffect(() => {
    if (!userId) return

    let cancelled = false

    void supabase
      .from('profiles')
      .select(
        'id, handle, full_name, avatar_url, bio, university, course, year, grad_year, linkedin_url, github_url, achievements, global_role, status, created_at',
      )
      .eq('id', userId)
      .single()
      .then(({ data, error }) => {
        if (cancelled) return
        setLoadedProfile({ userId, data: error ? null : (data as OwnProfile) })
      })

    return () => {
      cancelled = true
    }
  }, [userId])

  const profile = loadedProfile && loadedProfile.userId === userId ? loadedProfile.data : null
  const loading = sessionLoading || (userId !== undefined && loadedProfile?.userId !== userId)

  async function signOut() {
    await supabase.auth.signOut()
  }

  async function refreshProfile() {
    if (!userId) return
    const { data, error } = await supabase
      .from('profiles')
      .select(
        'id, handle, full_name, avatar_url, bio, university, course, year, grad_year, linkedin_url, github_url, achievements, global_role, status, created_at',
      )
      .eq('id', userId)
      .single()
    setLoadedProfile({ userId, data: error ? null : (data as OwnProfile) })
  }

  return (
    <AuthContext.Provider value={{ session, profile, loading, signOut, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthState {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
