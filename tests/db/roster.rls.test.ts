import { randomUUID } from 'node:crypto'
import { admin, createTestUser, dbTestsEnabled, deleteTestUsers, setMember, type TestUser } from './helpers'

/** Sunday (YYYY-MM-DD) of the current Lagos week. */
function currentWeekStart(): string {
  const lagos = new Date(Date.now() + 3_600_000)
  lagos.setUTCDate(lagos.getUTCDate() - lagos.getUTCDay())
  return lagos.toISOString().slice(0, 10)
}

describe.skipIf(!dbTestsEnabled)('roster rules', () => {
  const users: TestUser[] = []
  let organizer: TestUser
  let executive: TestUser
  const futureWeek = '2031-03-02' // a Sunday, far from real data
  const thisWeek = currentWeekStart()

  beforeAll(async () => {
    organizer = await createTestUser({ full_name: 'Rota Organizer', level: 200, unit: null })
    executive = await createTestUser({ full_name: 'Rota Executive', level: 500, unit: null })
    users.push(organizer, executive)
    await setMember(organizer.id, { status: 'approved' })
    await setMember(executive.id, { status: 'approved', role: 'executive' })
    await admin.from('roster_weeks').delete().in('week_start', [futureWeek, thisWeek])
  })

  afterAll(async () => {
    await admin.from('roster_weeks').delete().in('week_start', [futureWeek, thisWeek])
    await admin.from('fuel_purchases').delete().eq('created_by', organizer.id)
    await deleteTestUsers(users)
  })

  it('lets an executive create a draft week with assignments and events', async () => {
    const week = await executive.client.from('roster_weeks').insert({ week_start: futureWeek, created_by: executive.id }).select().single()
    expect(week.error).toBeNull()
    expect(week.data?.status).toBe('draft')
    const a = await executive.client.from('roster_assignments').insert({ week_start: futureWeek, member_id: organizer.id, unit: 'sound' })
    expect(a.error).toBeNull()
    const e = await executive.client.from('events').insert({ week_start: futureWeek, kind: 'sunday_service', starts_at: `${futureWeek}T05:40:00Z` })
    expect(e.error).toBeNull()
  })

  it('re-makes the assignments of a week in one step', async () => {
    const r = await executive.client.rpc('replace_assignments', {
      p_week: futureWeek, p_rows: [{ member_id: organizer.id, unit: 'sound', northgate: false }],
    })
    expect(r.error).toBeNull()
    const { data } = await admin.from('roster_assignments').select('member_id, unit, northgate').eq('week_start', futureWeek)
    expect(data).toEqual([{ member_id: organizer.id, unit: 'sound', northgate: false }])
  })

  it('hides a draft week from organizers', async () => {
    const weeks = await organizer.client.from('roster_weeks').select('*').eq('week_start', futureWeek)
    const assignments = await organizer.client.from('roster_assignments').select('*').eq('week_start', futureWeek)
    const events = await organizer.client.from('events').select('*').eq('week_start', futureWeek)
    expect(weeks.data).toEqual([])
    expect(assignments.data).toEqual([])
    expect(events.data).toEqual([])
  })

  it('blocks organizers from changing the roster', async () => {
    const insert = await organizer.client.from('roster_weeks').insert({ week_start: '2031-03-09', created_by: organizer.id })
    expect(insert.error).not.toBeNull()
    await organizer.client.from('roster_assignments').update({ unit: 'power' }).eq('week_start', futureWeek).eq('member_id', organizer.id)
    const { data } = await admin.from('roster_assignments').select('unit').eq('week_start', futureWeek).eq('member_id', organizer.id).single()
    expect(data?.unit).toBe('sound')
  })

  it('shows a published week to everyone approved', async () => {
    await executive.client.from('roster_weeks')
      .update({ status: 'published', published_by: executive.id, published_at: new Date().toISOString() }).eq('week_start', futureWeek)
    const weeks = await organizer.client.from('roster_weeks').select('status').eq('week_start', futureWeek).single()
    const assignments = await organizer.client.from('roster_assignments').select('unit').eq('week_start', futureWeek)
    const events = await organizer.client.from('events').select('kind').eq('week_start', futureWeek)
    expect(weeks.data?.status).toBe('published')
    expect(assignments.data).toEqual([{ unit: 'sound' }])
    expect(events.data).toEqual([{ kind: 'sunday_service' }])
  })

  it('only accepts weeks that start on a Sunday', async () => {
    const monday = await executive.client.from('roster_weeks').insert({ week_start: '2031-03-10', created_by: executive.id })
    expect(monday.error).not.toBeNull()
  })

  it('deleting a week removes its assignments and events', async () => {
    await executive.client.from('roster_weeks').delete().eq('week_start', futureWeek)
    const { data } = await admin.from('roster_assignments').select('member_id').eq('week_start', futureWeek)
    expect(data).toEqual([])
  })

  it('lets whoever is on Power this week log fuel, only once published', async () => {
    const fuel = () => ({
      client_id: randomUUID(), purchased_at: new Date().toISOString(), litres: 5, cost_naira: 6000, bought_by: organizer.id, created_by: organizer.id,
    })
    await executive.client.from('roster_weeks').insert({ week_start: thisWeek, created_by: executive.id })
    await executive.client.from('roster_assignments').insert({ week_start: thisWeek, member_id: organizer.id, unit: 'power' })
    expect((await organizer.client.from('fuel_purchases').insert(fuel())).error).not.toBeNull() // still a draft
    await executive.client.from('roster_weeks').update({ status: 'published', published_by: executive.id }).eq('week_start', thisWeek)
    expect((await organizer.client.from('fuel_purchases').insert(fuel())).error).toBeNull()
  })

  it('stores the Sunday, weekday and meeting times in settings', async () => {
    const { data } = await organizer.client.from('settings').select('sunday_service_time, weekday_service_time, meeting_time').eq('id', 1).single()
    expect(data).toEqual({ sunday_service_time: '06:40:00', weekday_service_time: '18:00:00', meeting_time: '17:00:00' })
  })
})
