import { supabase } from '../../lib/supabase'
import { normalizeNigerianPhone, phoneToAuthEmail } from '../../lib/phone'
import { friendlyAuthError } from './errors'
import type { SignUpInput } from './validation'

export async function signUp(input: SignUpInput): Promise<void> {
  const { error } = await supabase.auth.signUp({
    email: phoneToAuthEmail(input.phone),
    password: input.password,
    options: {
      data: {
        full_name: input.fullName, phone: input.phone, unit: input.unit, level: input.level,
        department: input.department, dob: input.dob, lodge: input.lodge, gate: input.gate,
      },
    },
  })
  if (error) throw new Error(friendlyAuthError(error.message))
}

export async function signIn(phone: string, password: string): Promise<void> {
  const normalized = normalizeNigerianPhone(phone)
  if (!normalized) throw new Error('Enter a valid Nigerian phone number, e.g. 0803 123 4567.')
  const { error } = await supabase.auth.signInWithPassword({ email: phoneToAuthEmail(normalized), password })
  if (error) throw new Error(friendlyAuthError(error.message))
}
