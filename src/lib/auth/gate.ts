import type { Member } from '../types'

export type Gate = 'loading' | 'error' | 'signed-out' | 'no-profile' | 'pending' | 'deactivated' | 'approved'

export interface GateInput {
  loading: boolean
  hasSession: boolean
  error: boolean
  member: Pick<Member, 'status'> | null
}

export function gateFor({ loading, hasSession, error, member }: GateInput): Gate {
  if (loading) return 'loading'
  if (!hasSession) return 'signed-out'
  if (error) return 'error'
  if (!member) return 'no-profile'
  return member.status
}
