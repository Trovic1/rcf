import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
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
  /** Applies a change the member just saved (e.g. their birthday) without reloading the app. */
  patchMember: (patch: Partial<Member>) => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

// The member row is kept on the phone so the app still opens (and power can be logged offline)
// when it is started without signal. The database re-checks everything when entries sync.
const MEMBER_KEY = 'rcf.member.v1'

function savedMember(id: string): Member | null {
  try {
    const m = JSON.parse(localStorage.getItem(MEMBER_KEY) ?? 'null') as Member | null
    return m?.id === id ? m : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [member, setMember] = useState<Member | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  // which user the shown member belongs to, and a counter so a slow lookup can't overwrite a newer one
  const loadedFor = useRef<string | null>(null)
  const latest = useRef(0)

  const loadMember = useCallback(async (s: Session | null) => {
    const ticket = ++latest.current
    if (!s) {
      loadedFor.current = null
      localStorage.removeItem(MEMBER_KEY)
      setMember(null)
      setError(false)
      return
    }
    const { data, error: fetchError } = await supabase.from('members').select('*').eq('id', s.user.id).maybeSingle()
    if (ticket !== latest.current) return
    loadedFor.current = s.user.id
    if (fetchError) {
      const saved = savedMember(s.user.id)
      setError(!saved)
      setMember(saved)
      return
    }
    if (data) localStorage.setItem(MEMBER_KEY, JSON.stringify(data))
    else localStorage.removeItem(MEMBER_KEY)
    setError(false)
    setMember((data as Member | null) ?? null)
  }, [])

  useEffect(() => {
    // Fires INITIAL_SESSION immediately, then SIGNED_IN / SIGNED_OUT / TOKEN_REFRESHED.
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') return
      // Supabase repeats SIGNED_IN every time the app comes back to the foreground: same person, nothing to reload
      if (event === 'SIGNED_IN' && s && s.user.id === loadedFor.current) return
      setLoading(true)
      // Supabase advises not awaiting other supabase calls inside this callback.
      setTimeout(async () => {
        const ticket = latest.current + 1
        await loadMember(s)
        if (ticket === latest.current) setLoading(false)
      }, 0)
    })
    return () => data.subscription.unsubscribe()
  }, [loadMember])

  const refreshMember = useCallback(async () => {
    setLoading(true)
    await loadMember(session)
    setLoading(false)
  }, [loadMember, session])

  const patchMember = useCallback((patch: Partial<Member>) => {
    setMember((m) => {
      if (!m) return m
      const next = { ...m, ...patch }
      try {
        localStorage.setItem(MEMBER_KEY, JSON.stringify(next))
      } catch {
        // the saved copy is only for opening offline
      }
      return next
    })
  }, [])

  const signOut = useCallback(async () => {
    // while still signed in, so row security lets the phone's token be removed
    await forgetPushToken().catch(() => {})
    await supabase.auth.signOut()
  }, [])

  return (
    <AuthContext.Provider value={{ session, member, loading, error, refreshMember, patchMember, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
