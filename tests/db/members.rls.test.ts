import { admin, createTestUser, dbTestsEnabled, deleteTestUsers, setMember, type TestUser } from './helpers'

describe.skipIf(!dbTestsEnabled)('members table rules', () => {
  const users: TestUser[] = []
  let pending: TestUser
  let organizer: TestUser
  let exec: TestUser

  beforeAll(async () => {
    pending = await createTestUser({ full_name: 'Pending Person' })
    organizer = await createTestUser({ full_name: 'Approved Organizer' })
    exec = await createTestUser({ full_name: 'The Executive', level: 400 })
    users.push(pending, organizer, exec)
    await setMember(organizer.id, { status: 'approved' })
    await setMember(exec.id, { status: 'approved', role: 'executive' })
  })

  afterAll(async () => {
    await deleteTestUsers(users)
  })

  it('creates a pending organizer row on sign-up', async () => {
    const { data } = await admin.from('members').select('*').eq('id', pending.id).single()
    expect(data).toMatchObject({ full_name: 'Pending Person', role: 'organizer', status: 'pending', unit: 'sound', level: 200 })
  })

  it('lets a pending member read only their own row', async () => {
    const { data, error } = await pending.client.from('members').select('id')
    expect(error).toBeNull()
    expect(data?.map((r) => r.id)).toEqual([pending.id])
  })

  it('lets an approved organizer read all members', async () => {
    const { data } = await organizer.client.from('members').select('id')
    const ids = data?.map((r) => r.id) ?? []
    expect(ids).toEqual(expect.arrayContaining([pending.id, organizer.id, exec.id]))
  })

  it('blocks an organizer from approving someone or promoting themselves', async () => {
    await organizer.client.from('members').update({ status: 'approved' }).eq('id', pending.id)
    await organizer.client.from('members').update({ role: 'executive' }).eq('id', organizer.id)
    const { data } = await admin.from('members').select('id, role, status').in('id', [pending.id, organizer.id])
    expect(data?.find((r) => r.id === pending.id)?.status).toBe('pending')
    expect(data?.find((r) => r.id === organizer.id)?.role).toBe('organizer')
  })

  it('lets an executive approve a pending member', async () => {
    const { data, error } = await exec.client
      .from('members').update({ status: 'approved' }).eq('id', pending.id).select().single()
    expect(error).toBeNull()
    expect(data?.status).toBe('approved')
  })

  it('refuses to demote or deactivate the last approved executive', async () => {
    const demote = await exec.client.from('members').update({ role: 'organizer' }).eq('id', exec.id)
    expect(demote.error?.message).toContain('At least one approved executive is required')
    const deactivate = await exec.client.from('members').update({ status: 'deactivated' }).eq('id', exec.id)
    expect(deactivate.error?.message).toContain('At least one approved executive is required')
  })

  it('refuses to change a phone number', async () => {
    const { error } = await exec.client.from('members').update({ phone: '+2349000000000' }).eq('id', organizer.id)
    expect(error?.message).toContain('Phone number cannot be changed')
  })

  it('blocks a deactivated member from reading other members', async () => {
    await setMember(organizer.id, { status: 'deactivated' })
    const { data } = await organizer.client.from('members').select('id')
    expect(data?.map((r) => r.id)).toEqual([organizer.id])
  })
})
