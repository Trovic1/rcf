import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { forgetPushToken } from '../push'
import { supabase } from '../supabase'
import type { Member } from '../types'

interface AuthState {
  session: Session | null
  member: Member | null
  loading: boolean
  error: boolean
  refreshMember: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [member, setMember] = useState<Member | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const loadMember = useCallback(async (s: Session | null) => {
    if (!s) {
      setMember(null)
      setError(false)
      return
    }
    const { data, error: fetchError } = await supabase.from('members').select('*').eq('id', s.user.id).maybeSingle()
    setError(Boolean(fetchError))
    setMember((data as Member | null) ?? null)
  }, [])

  useEffect(() => {
    // Fires INITIAL_SESSION immediately, then SIGNED_IN / SIGNED_OUT / TOKEN_REFRESHED.
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') return
      setLoading(true)
      // Supabase advises not awaiting other supabase calls inside this callback.
      setTimeout(async () => {
        await loadMember(s)
        setLoading(false)
      }, 0)
    })
    return () => data.subscription.unsubscribe()
  }, [loadMember])

  const refreshMember = useCallback(async () => {
    setLoading(true)
    await loadMember(session)
    setLoading(false)
  }, [loadMember, session])

  const signOut = useCallback(async () => {
    // while still signed in, so row security lets the phone's token be removed
    await forgetPushToken().catch(() => {})
    await supabase.auth.signOut()
  }, [])

  return (
    <AuthContext.Provider value={{ session, member, loading, error, refreshMember, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
