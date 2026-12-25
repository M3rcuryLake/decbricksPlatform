import { useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AuthContext, type OwnProfile } from './authContext.ts'
import { supabase } from './supabase.ts'

type LoadedProfile = { userId: string; data: OwnProfile | null }

const PROFILE_SELECT =
  'id, handle, full_name, avatar_url, bio, university, course, year, grad_year, linkedin_url, github_url, achievements, hidden_fields, directory_visible, availability, weekly_hours, status_reason, global_role, status, created_at'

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
      .select(PROFILE_SELECT)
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
      .select(PROFILE_SELECT)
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
