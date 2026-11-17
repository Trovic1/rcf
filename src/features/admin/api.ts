import { supabase } from '../../lib/supabase'
import type { Member } from '../../lib/types'

export type MemberPatch = Partial<Pick<Member, 'role' | 'status' | 'unit' | 'approves_absences'>>

export async function listMembers(): Promise<Member[]> {
  const { data, error } = await supabase.from('members').select('*').order('full_name')
  if (error) throw new Error(error.message)
  return data as Member[]
}

export async function updateMember(id: string, patch: MemberPatch): Promise<Member> {
  const { data, error } = await supabase.from('members').update(patch).eq('id', id).select().single()
  if (error) throw new Error(error.message)
  return data as Member
}
