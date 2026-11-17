import { supabase } from '../../lib/supabase'
import type { BiodataValues } from '../../lib/biodata'
import type { Member } from '../../lib/types'

/** Saves the signed-in member's own bio-data (members can't edit their member row directly). */
export async function saveMyBiodata(v: BiodataValues): Promise<Partial<Member>> {
  const patch = { department: v.department.trim(), dob: v.dob, lodge: v.lodge.trim(), gate: v.gate as Member['gate'] }
  const { error } = await supabase.rpc('set_my_biodata', { p_department: patch.department, p_dob: patch.dob, p_lodge: patch.lodge, p_gate: patch.gate })
  if (error) throw new Error(error.message)
  const [, month, day] = v.dob.split('-').map(Number)
  // the birthday follows the date of birth (the database does the same)
  return { ...patch, birth_month: month, birth_day: day }
}

/** Everyone approved, with bio-data, for the team directory. */
export async function fetchDirectory(): Promise<Member[]> {
  const { data, error } = await supabase.from('members').select('*').eq('status', 'approved').order('full_name')
  if (error) throw new Error(error.message)
  return data as Member[]
}
