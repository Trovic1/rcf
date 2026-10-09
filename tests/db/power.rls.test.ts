import { randomUUID } from 'node:crypto'
import { admin, createTestUser, dbTestsEnabled, deleteTestUsers, setMember, type TestUser } from './helpers'

describe.skipIf(!dbTestsEnabled)('power log rules', () => {
  const users: TestUser[] = []
  let organizer: TestUser // approved, 200L, no unit
  let powerMember: TestUser // approved, 400L power
  let adminUser: TestUser

  beforeAll(async () => {
    organizer = await createTestUser({ full_name: 'Plain Organizer', level: 200, unit: null })
    powerMember = await createTestUser({ full_name: 'Power Person', unit: 'power' })
    adminUser = await createTestUser({ full_name: 'Power Admin', unit: 'sound' })
    users.push(organizer, powerMember, adminUser)
    await setMember(organizer.id, { status: 'approved' })
    await setMember(powerMember.id, { status: 'approved' })
    await setMember(adminUser.id, { status: 'approved', role: 'admin' })
    // start from a clean slate: no open run left by earlier runs
    await admin.from('generator_runs').update({ stopped_at: new Date().toISOString() }).is('stopped_at', null)
  })

  afterAll(async () => {
    const ids = users.map((u) => u.id)
    await admin.from('generator_runs').delete().in('started_by', ids)
    await admin.from('fuel_purchases').delete().in('created_by', ids)
    await admin.from('maintenance').delete().in('created_by', ids)
    await deleteTestUsers(users)
  })

  const run = (by: TestUser) => ({ client_id: randomUUID(), started_at: new Date().toISOString(), started_by: by.id })
  const fuel = (by: TestUser) => ({
    client_id: randomUUID(), purchased_at: new Date().toISOString(), litres: 20, cost_naira: 24000, bought_by: by.id, created_by: by.id,
  })

  it('stops an organizer outside the Power unit from logging', async () => {
    const r = await organizer.client.from('generator_runs').insert(run(organizer))
    const f = await organizer.client.from('fuel_purchases').insert(fuel(organizer))
    expect(r.error).not.toBeNull()
    expect(f.error).not.toBeNull()
  })

  it('lets a Power unit member start and stop the generator', async () => {
    const start = await powerMember.client.from('generator_runs').insert(run(powerMember)).select().single()
    expect(start.error).toBeNull()
    const stop = await powerMember.client.from('generator_runs')
      .update({ stopped_at: new Date().toISOString(), stopped_by: powerMember.id })
      .eq('id', start.data!.id).select().single()
    expect(stop.error).toBeNull()
    expect(stop.data?.stopped_by).toBe(powerMember.id)
  })

  it('lets an executive log power like an admin', async () => {
    const exec = await createTestUser({ full_name: 'Power Executive', level: 500, unit: null })
    users.push(exec)
    await setMember(exec.id, { status: 'approved', role: 'executive' })
    const r = await exec.client.from('fuel_purchases').insert(fuel(exec)).select().single()
    expect(r.error).toBeNull()
  })

  it('allows only one open run at a time', async () => {
    const first = await powerMember.client.from('generator_runs').insert(run(powerMember)).select().single()
    expect(first.error).toBeNull()
    const second = await adminUser.client.from('generator_runs').insert(run(adminUser))
    expect(second.error?.code).toBe('23505')
    // an admin may stop someone else's open run
    const stop = await adminUser.client.from('generator_runs')
      .update({ stopped_at: new Date().toISOString(), stopped_by: adminUser.id }).eq('id', first.data!.id).select().single()
    expect(stop.error).toBeNull()
  })

  it('replays with the same client_id are rejected as duplicates', async () => {
    const entry = fuel(powerMember)
    await powerMember.client.from('fuel_purchases').insert(entry)
    const again = await powerMember.client.from('fuel_purchases').insert(entry)
    expect(again.error?.code).toBe('23505')
  })

  it('lets everyone approved read the log', async () => {
    const { data, error } = await organizer.client.from('fuel_purchases').select('id').in('created_by', [powerMember.id])
    expect(error).toBeNull()
    expect(data!.length).toBeGreaterThan(0)
  })

  it('lets a logger edit their own fresh entry, but not someone else\'s', async () => {
    const mine = await powerMember.client.from('fuel_purchases').insert(fuel(powerMember)).select().single()
    const edit = await powerMember.client.from('fuel_purchases').update({ litres: 25 }).eq('id', mine.data!.id).select().single()
    expect(edit.data?.litres).toBe(25)
    const adminsEntry = await adminUser.client.from('fuel_purchases').insert(fuel(adminUser)).select().single()
    const sneaky = await powerMember.client.from('fuel_purchases').update({ litres: 1 }).eq('id', adminsEntry.data!.id).select()
    expect(sneaky.data).toEqual([])
  })

  it('locks a logger out of their own entry after 24 hours, but not an admin', async () => {
    const old = fuel(powerMember)
    const { data } = await admin.from('fuel_purchases')
      .insert({ ...old, created_at: new Date(Date.now() - 25 * 3600_000).toISOString() }).select().single()
    const late = await powerMember.client.from('fuel_purchases').update({ litres: 9 }).eq('id', data!.id).select()
    expect(late.data).toEqual([])
    const byAdmin = await adminUser.client.from('fuel_purchases').update({ litres: 9 }).eq('id', data!.id).select().single()
    expect(byAdmin.data?.litres).toBe(9)
  })

  it('stops a logger rewriting who made an entry or when, to dodge the 24-hour lock', async () => {
    const mine = await powerMember.client.from('fuel_purchases').insert(fuel(powerMember)).select().single()
    const future = await powerMember.client.from('fuel_purchases').update({ created_at: '2099-01-01T00:00:00Z' }).eq('id', mine.data!.id).select()
    expect(future.error).not.toBeNull()
    const blame = await powerMember.client.from('fuel_purchases').update({ created_by: adminUser.id }).eq('id', mine.data!.id).select()
    expect(blame.error).not.toBeNull()
  })

  it('lets another logger stop an open run, but not rewrite when or by whom it started', async () => {
    await admin.from('generator_runs').update({ stopped_at: new Date().toISOString() }).is('stopped_at', null)
    const open = await adminUser.client.from('generator_runs').insert(run(adminUser)).select().single()
    const rewrite = await powerMember.client.from('generator_runs')
      .update({ started_at: new Date(Date.now() - 48 * 3600_000).toISOString() }).eq('id', open.data!.id).select()
    expect(rewrite.error).not.toBeNull()
    const wrongStopper = await powerMember.client.from('generator_runs')
      .update({ stopped_at: new Date().toISOString(), stopped_by: adminUser.id }).eq('id', open.data!.id).select()
    expect(wrongStopper.error).not.toBeNull()
    const stop = await powerMember.client.from('generator_runs')
      .update({ stopped_at: new Date().toISOString(), stopped_by: powerMember.id }).eq('id', open.data!.id).select().single()
    expect(stop.data?.stopped_by).toBe(powerMember.id)
  })

  it('fixes times from phones with wrong clocks: a stop before the start becomes the start, a future start becomes now', async () => {
    await admin.from('generator_runs').update({ stopped_at: new Date().toISOString() }).is('stopped_at', null)
    const future = new Date(Date.now() + 3 * 3600_000).toISOString()
    const started = await powerMember.client.from('generator_runs').insert({ ...run(powerMember), started_at: future }).select().single()
    expect(Date.parse(started.data!.started_at)).toBeLessThan(Date.now() + 5 * 60_000)
    const early = new Date(Date.parse(started.data!.started_at) - 10 * 60_000).toISOString()
    const stopped = await powerMember.client.from('generator_runs').update({ stopped_at: early, stopped_by: powerMember.id })
      .eq('id', started.data!.id).select().single()
    expect(stopped.error).toBeNull()
    expect(stopped.data!.stopped_at).toBe(stopped.data!.started_at)
  })

  it('locks the start time of your own run after 24 hours, even while it is still running', async () => {
    await admin.from('generator_runs').update({ stopped_at: new Date().toISOString() }).is('stopped_at', null)
    const { data } = await admin.from('generator_runs')
      .insert({ ...run(powerMember), started_at: new Date(Date.now() - 30 * 3600_000).toISOString(), created_at: new Date(Date.now() - 30 * 3600_000).toISOString() })
      .select().single()
    const rewrite = await powerMember.client.from('generator_runs').update({ started_at: new Date().toISOString() }).eq('id', data!.id).select()
    expect(rewrite.error).not.toBeNull()
    const stop = await powerMember.client.from('generator_runs').update({ stopped_at: new Date().toISOString(), stopped_by: powerMember.id }).eq('id', data!.id).select().single()
    expect(stop.error).toBeNull()
  })

  it('records maintenance for loggers only', async () => {
    const entry = { client_id: randomUUID(), done_at: new Date().toISOString(), kind: 'oil_change', cost_naira: 8000, created_by: powerMember.id }
    expect((await powerMember.client.from('maintenance').insert(entry)).error).toBeNull()
    const denied = await organizer.client.from('maintenance').insert({ ...entry, client_id: randomUUID(), created_by: organizer.id })
    expect(denied.error).not.toBeNull()
  })

  it('lets only admins change generator settings', async () => {
    const byOrganizer = await organizer.client.from('settings').update({ service_interval_hours: 1 }).eq('id', 1).select()
    expect(byOrganizer.data).toEqual([])
    const byAdmin = await adminUser.client.from('settings').update({ service_interval_hours: 120 }).eq('id', 1).select().single()
    expect(byAdmin.data?.service_interval_hours).toBe(120)
    await adminUser.client.from('settings').update({ service_interval_hours: 100 }).eq('id', 1)
  })
})
