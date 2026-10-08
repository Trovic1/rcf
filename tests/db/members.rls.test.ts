import { phoneToAuthEmail } from '../../src/lib/phone'
import { admin, createAuthUser, createTestUser, dbTestsEnabled, deleteTestUsers, randomPhone, setMember, type TestUser } from './helpers'

describe.skipIf(!dbTestsEnabled)('members table rules', () => {
  const users: TestUser[] = []
  let pending: TestUser
  let organizer: TestUser
  let executive: TestUser
  let adminUser: TestUser
  let otherAdmins: string[] = []

  beforeAll(async () => {
    pending = await createTestUser({ full_name: 'Pending Person' })
    organizer = await createTestUser({ full_name: 'Approved Organizer' })
    executive = await createTestUser({ full_name: 'The Executive', level: 500, unit: null })
    adminUser = await createTestUser({ full_name: 'The Admin' })
    users.push(pending, organizer, executive, adminUser)
    await setMember(organizer.id, { status: 'approved' })
    await setMember(executive.id, { status: 'approved', role: 'executive' })
    await setMember(adminUser.id, { status: 'approved', role: 'admin' })
    // the "last admin" check needs our test admin to be the only one: set any seeded dev admins aside
    const { data } = await admin.from('members').select('id').eq('role', 'admin').eq('status', 'approved').neq('id', adminUser.id)
    otherAdmins = (data ?? []).map((r) => r.id)
    if (otherAdmins.length) await admin.from('members').update({ role: 'executive' }).in('id', otherAdmins)
  })

  afterAll(async () => {
    if (otherAdmins.length) await admin.from('members').update({ role: 'admin' }).in('id', otherAdmins)
    await deleteTestUsers(users)
  })

  it('creates a pending organizer row on sign-up', async () => {
    const { data } = await admin.from('members').select('*').eq('id', pending.id).single()
    expect(data).toMatchObject({ full_name: 'Pending Person', role: 'organizer', status: 'pending', unit: 'sound', level: 400 })
  })

  it('accepts a 200L sign-up with no unit', async () => {
    const u = await createTestUser({ full_name: 'Fresh Student', level: 200, unit: null })
    users.push(u)
    const { data } = await admin.from('members').select('unit, level').eq('id', u.id).single()
    expect(data).toEqual({ unit: null, level: 200 })
  })

  it('rejects a 400L sign-up without a unit, and a 200L sign-up with one', async () => {
    const noUnit = await createAuthUser({ level: 400, unit: null })
    const withUnit = await createAuthUser({ level: 200, unit: 'stage' })
    expect(noUnit.error).not.toBeNull()
    expect(withUnit.error).not.toBeNull()
  })

  it('rejects a sign-up whose phone does not match its login', async () => {
    // someone using the public key could otherwise sign up with any email and a real member's phone and name
    const victim = randomPhone()
    const { error } = await admin.auth.admin.createUser({
      email: phoneToAuthEmail(randomPhone()), password: 'test-password-123', email_confirm: true,
      user_metadata: { full_name: 'Impostor', phone: victim, unit: 'sound', level: 400 },
    })
    expect(error).not.toBeNull()
    const { data } = await admin.from('members').select('id').eq('phone', victim)
    expect(data).toEqual([])
  })

  it('lets a pending member read only their own row', async () => {
    const { data, error } = await pending.client.from('members').select('id')
    expect(error).toBeNull()
    expect(data?.map((r) => r.id)).toEqual([pending.id])
  })

  it('lets an approved organizer read all members', async () => {
    const { data } = await organizer.client.from('members').select('id')
    const ids = data?.map((r) => r.id) ?? []
    expect(ids).toEqual(expect.arrayContaining([pending.id, organizer.id, executive.id, adminUser.id]))
  })

  it('blocks organizers and executives from approving or promoting', async () => {
    await organizer.client.from('members').update({ status: 'approved' }).eq('id', pending.id)
    await organizer.client.from('members').update({ role: 'admin' }).eq('id', organizer.id)
    await executive.client.from('members').update({ status: 'approved' }).eq('id', pending.id)
    await executive.client.from('members').update({ role: 'admin' }).eq('id', executive.id)
    const { data } = await admin.from('members').select('id, role, status').in('id', [pending.id, organizer.id, executive.id])
    expect(data?.find((r) => r.id === pending.id)?.status).toBe('pending')
    expect(data?.find((r) => r.id === organizer.id)?.role).toBe('organizer')
    expect(data?.find((r) => r.id === executive.id)?.role).toBe('executive')
  })

  it('lets an admin approve a pending member and make someone an executive', async () => {
    const approve = await adminUser.client
      .from('members').update({ status: 'approved' }).eq('id', pending.id).select().single()
    expect(approve.error).toBeNull()
    expect(approve.data?.status).toBe('approved')
    const promote = await adminUser.client
      .from('members').update({ role: 'executive' }).eq('id', organizer.id).select().single()
    expect(promote.data?.role).toBe('executive')
  })

  it('refuses to demote or deactivate the last approved admin', async () => {
    const demote = await adminUser.client.from('members').update({ role: 'executive' }).eq('id', adminUser.id)
    expect(demote.error?.message).toContain('At least one approved admin is required')
    const deactivate = await adminUser.client.from('members').update({ status: 'deactivated' }).eq('id', adminUser.id)
    expect(deactivate.error?.message).toContain('At least one approved admin is required')
  })

  it('refuses to change a phone number', async () => {
    const { error } = await adminUser.client.from('members').update({ phone: '+2349000000000' }).eq('id', organizer.id)
    expect(error?.message).toContain('Phone number cannot be changed')
  })

  it('refuses to change a level, even for an admin', async () => {
    const { error } = await adminUser.client.from('members').update({ level: 300 }).eq('id', organizer.id)
    expect(error?.message).toContain('Level cannot be changed')
  })

  it('blocks a deactivated member from reading other members', async () => {
    await setMember(pending.id, { status: 'deactivated' })
    const { data } = await pending.client.from('members').select('id')
    expect(data?.map((r) => r.id)).toEqual([pending.id])
  })
})
