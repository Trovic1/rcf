import { admin, createTestUser, dbTestsEnabled, deleteTestUsers, setMember, type TestUser } from './helpers'

describe.skipIf(!dbTestsEnabled)('equipment log rules', () => {
  const users: TestUser[] = []
  let organizer: TestUser
  let adminUser: TestUser
  const name = `Test Mic ${Math.random().toString(36).slice(2, 7)}`

  beforeAll(async () => {
    organizer = await createTestUser({ full_name: 'Eq Organizer', level: 200, unit: null })
    adminUser = await createTestUser({ full_name: 'Eq Admin', unit: 'sound' })
    users.push(organizer, adminUser)
    await setMember(organizer.id, { status: 'approved' })
    await setMember(adminUser.id, { status: 'approved', role: 'admin' })
  })

  afterAll(async () => {
    await admin.from('equipment').delete().ilike('name', 'Test Mic %')
    await deleteTestUsers(users)
  })

  it('lets an admin add an item and records it in the history', async () => {
    const r = await adminUser.client.from('equipment')
      .insert({ name, unit: 'sound', working: 6, needs_repair: 1, damaged: 1, created_by: adminUser.id }).select().single()
    expect(r.error).toBeNull()
    const { data } = await admin.from('equipment_changes').select('kind, working, needs_repair, damaged, changed_by').eq('equipment_id', r.data!.id)
    expect(data).toEqual([{ kind: 'added', working: 6, needs_repair: 1, damaged: 1, changed_by: adminUser.id }])
  })

  it('records each change with who made it', async () => {
    const { data: item } = await admin.from('equipment').select('id').eq('name', name).single()
    await adminUser.client.from('equipment').update({ working: 5, needs_repair: 2, notes: 'One cable cut' }).eq('id', item!.id)
    const { data } = await organizer.client.from('equipment_changes').select('kind, working, needs_repair, note').eq('equipment_id', item!.id).order('changed_at')
    expect(data?.at(-1)).toEqual({ kind: 'updated', working: 5, needs_repair: 2, note: 'One cable cut' })
  })

  it('lets every approved member see the list, but not change it', async () => {
    const { data: seen } = await organizer.client.from('equipment').select('name').eq('name', name)
    expect(seen).toHaveLength(1)
    const add = await organizer.client.from('equipment').insert({ name: `${name} 2`, working: 1, created_by: organizer.id })
    expect(add.error).not.toBeNull()
    await organizer.client.from('equipment').update({ working: 0 }).eq('name', name)
    const { data } = await admin.from('equipment').select('working').eq('name', name).single()
    expect(data?.working).toBe(5)
  })

  it('refuses the same name twice and negative counts', async () => {
    const dup = await adminUser.client.from('equipment').insert({ name: name.toUpperCase(), working: 1, created_by: adminUser.id })
    expect(dup.error).not.toBeNull()
    const negative = await adminUser.client.from('equipment').insert({ name: `${name} neg`, working: -1, created_by: adminUser.id })
    expect(negative.error).not.toBeNull()
  })

  it('stores why the generator was put on', async () => {
    const r = await admin.from('generator_runs').select('reason').limit(1)
    expect(r.error).toBeNull()
  })
})
