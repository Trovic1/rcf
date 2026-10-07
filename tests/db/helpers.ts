import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { phoneToAuthEmail } from '../../src/lib/phone'

const url = process.env.SUPABASE_URL ?? ''
const anonKey = process.env.SUPABASE_ANON_KEY ?? ''
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''

export const dbTestsEnabled = Boolean(url && anonKey && serviceKey)

export const admin = dbTestsEnabled
  ? createClient(url, serviceKey, { auth: { persistSession: false } })
  : (null as unknown as SupabaseClient)

const PASSWORD = 'test-password-123'

export function randomPhone(): string {
  const digits = Array.from({ length: 8 }, () => Math.floor(Math.random() * 10)).join('')
  return `+23490${digits}`
}

export interface TestUser {
  id: string
  phone: string
  client: SupabaseClient
}

type Meta = { full_name: string; unit: string | null; level: number }

/** Creates the auth user only (no sign-in), through the same metadata contract the app uses. */
export async function createAuthUser(overrides: Partial<Meta> = {}) {
  const phone = randomPhone()
  const result = await admin.auth.admin.createUser({
    email: phoneToAuthEmail(phone),
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: 'Test Member', phone, unit: 'sound', level: 400, ...overrides },
  })
  return { phone, ...result }
}

/** Creates an auth user, then signs in as them. Defaults to a 400L Sound member. */
export async function createTestUser(overrides: Partial<Meta> = {}): Promise<TestUser> {
  const { phone, data, error } = await createAuthUser(overrides)
  if (error) throw error
  const client = createClient(url, anonKey, { auth: { persistSession: false } })
  const { error: signInError } = await client.auth.signInWithPassword({
    email: phoneToAuthEmail(phone),
    password: PASSWORD,
  })
  if (signInError) throw signInError
  return { id: data.user!.id, phone, client }
}

export async function setMember(id: string, patch: { role?: string; status?: string }) {
  const { error } = await admin.from('members').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteTestUsers(users: TestUser[]) {
  for (const u of users) {
    // deleting the auth user cascades to members; the guard is BEFORE UPDATE only, so it never blocks this
    await admin.auth.admin.deleteUser(u.id)
  }
}
