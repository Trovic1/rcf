import { supabase } from '../../lib/supabase'
import type { WithBirthday } from '../../lib/birthday'

/** Approved members who have added a birthday. */
export async function fetchBirthdays(): Promise<WithBirthday[]> {
  const { data, error } = await supabase.from('members').select('id, full_name, birth_month, birth_day')
    .eq('status', 'approved').not('birth_month', 'is', null)
  if (error) throw new Error(error.message)
  return data as WithBirthday[]
}

/** Sets (or clears, with nulls) the signed-in member's own birthday. */
export async function saveMyBirthday(month: number | null, day: number | null): Promise<void> {
  const { error } = await supabase.rpc('set_my_birthday', { p_month: month, p_day: day })
  if (error) throw new Error(error.message.includes('members_birthday_valid') ? "That date doesn't exist." : error.message)
}
