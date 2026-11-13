import { supabase } from '../../lib/supabase'
import { friendlyAuthError } from './errors'

export const MIN_PASSWORD = 8

export function newPasswordProblem(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`
  if (password !== confirm) return 'The two passwords do not match.'
  return null
}

/** Sets the signed-in member's own password, and clears "must change" after an admin reset. */
export async function changePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password, data: { must_change_password: false } })
  if (error) throw new Error(friendlyAuthError(error.message))
}

/** Admins/executives: gives a member a temporary password to send them. Returns it. */
export async function resetMemberPassword(memberId: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke('send-reminders', { body: { mode: 'reset-password', member_id: memberId } })
  const result = data as { password?: string; error?: string } | null
  if (result?.error) throw new Error(result.error)
  if (error) {
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null) as { error?: string } | null
    throw new Error(body?.error ?? 'Could not reach the server. Check your internet and try again.')
  }
  if (!result?.password) throw new Error('Could not reset the password. Try again.')
  return result.password
}
