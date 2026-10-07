import { admin, createTestUser, dbTestsEnabled, deleteTestUsers, setMember, type TestUser } from './helpers'

describe.skipIf(!dbTestsEnabled)('push tokens and reminder rules', () => {
  const users: TestUser[] = []
  let organizer: TestUser
  let other: TestUser
  let executive: TestUser

  beforeAll(async () => {
    organizer = await createTestUser({ full_name: 'Push Organizer', level: 200, unit: null })
    other = await createTestUser({ full_name: 'Push Other', level: 300, unit: null })
    executive = await createTestUser({ full_name: 'Push Executive', level: 500, unit: null })
    users.push(organizer, other, executive)
    for (const u of [organizer, other]) await setMember(u.id, { status: 'approved' })
    await setMember(executive.id, { status: 'approved', role: 'executive' })
  })

  afterAll(async () => {
    await admin.from('device_tokens').delete().in('member_id', users.map((u) => u.id))
    await deleteTestUsers(users)
  })

  it('lets a member register their own phone, and re-register it', async () => {
    const first = await organizer.client.from('device_tokens').upsert({ token: 'tok-organizer', member_id: organizer.id, platform: 'android' })
    expect(first.error).toBeNull()
    const again = await organizer.client.from('device_tokens').upsert({ token: 'tok-organizer', member_id: organizer.id, platform: 'android' })
    expect(again.error).toBeNull()
  })

  it('stops a member registering a phone for someone else, or reading others\' tokens', async () => {
    const r = await organizer.client.from('device_tokens').insert({ token: 'tok-spoof', member_id: other.id, platform: 'android' })
    expect(r.error).not.toBeNull()
    await other.client.from('device_tokens').upsert({ token: 'tok-other', member_id: other.id, platform: 'android' })
    const { data } = await organizer.client.from('device_tokens').select('token')
    expect(data?.map((d) => d.token)).toEqual(['tok-organizer'])
  })

  it('moves a phone to whoever signs in on it last', async () => {
    // same physical phone, new person signs in: the token row is reassigned
    const r = await other.client.rpc('claim_device_token', { p_token: 'tok-organizer', p_platform: 'android' })
    expect(r.error).toBeNull()
    const { data } = await admin.from('device_tokens').select('member_id').eq('token', 'tok-organizer').single()
    expect(data?.member_id).toBe(other.id)
  })

  it('ships default reminder rules everyone can read', async () => {
    const { data } = await organizer.client.from('reminder_rules').select('event_kind, days_before, send_time, enabled').order('event_kind')
    expect(data).toEqual([
      { event_kind: 'sunday_service', days_before: 1, send_time: '20:00:00', enabled: true },
      { event_kind: 'monday_service', days_before: 0, send_time: '14:00:00', enabled: true },
      { event_kind: 'wednesday_service', days_before: 0, send_time: '14:00:00', enabled: true },
      { event_kind: 'unit_meeting', days_before: 0, send_time: '12:00:00', enabled: true },
    ])
  })

  it('lets executives edit reminder rules, not organizers', async () => {
    const byOrganizer = await organizer.client.from('reminder_rules').update({ enabled: false }).eq('event_kind', 'monday_service').select()
    expect(byOrganizer.data).toEqual([])
    const byExec = await executive.client.from('reminder_rules').update({ send_time: '13:30' }).eq('event_kind', 'monday_service').select().single()
    expect(byExec.data?.send_time).toBe('13:30:00')
    await executive.client.from('reminder_rules').update({ send_time: '14:00' }).eq('event_kind', 'monday_service')
  })

  it('keeps the send log private to the server', async () => {
    const { data, error } = await executive.client.from('reminder_log').select('*')
    expect(error === null ? data : []).toEqual([])
  })
})
