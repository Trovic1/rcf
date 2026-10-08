import { admin, createTestUser, dbTestsEnabled, deleteTestUsers, setMember, type TestUser } from './helpers'

describe.skipIf(!dbTestsEnabled)('attendance and unavailability rules', () => {
  const users: TestUser[] = []
  let organizer: TestUser
  let other: TestUser
  let executive: TestUser
  const week = '2031-04-06' // a Sunday
  let pastEvent: string
  let futureEvent: string

  beforeAll(async () => {
    organizer = await createTestUser({ full_name: 'Att Organizer', level: 200, unit: null })
    other = await createTestUser({ full_name: 'Att Other', level: 300, unit: null })
    executive = await createTestUser({ full_name: 'Att Executive', level: 500, unit: null })
    users.push(organizer, other, executive)
    for (const u of [organizer, other]) await setMember(u.id, { status: 'approved' })
    await setMember(executive.id, { status: 'approved', role: 'executive' })
    await admin.from('roster_weeks').delete().eq('week_start', week)
    await admin.from('roster_weeks').insert({ week_start: week, created_by: executive.id, status: 'published' })
    const { data } = await admin.from('events').insert([
      { week_start: week, kind: 'sunday_service', starts_at: '2020-01-05T05:40:00Z' },
      { week_start: week, kind: 'monday_service', starts_at: '2031-04-07T17:00:00Z' },
    ]).select('id, kind')
    pastEvent = data!.find((e) => e.kind === 'sunday_service')!.id
    futureEvent = data!.find((e) => e.kind === 'monday_service')!.id
  })

  afterAll(async () => {
    await admin.from('roster_weeks').delete().eq('week_start', week)
    await deleteTestUsers(users)
  })

  it('lets an executive mark absences and close the register', async () => {
    const mark = await executive.client.from('attendance').insert([
      { event_id: pastEvent, member_id: organizer.id, status: 'absent', marked_by: executive.id },
      { event_id: pastEvent, member_id: other.id, status: 'excused', note: 'Exam', marked_by: executive.id },
    ])
    expect(mark.error).toBeNull()
    const close = await executive.client.from('events')
      .update({ attendance_taken_at: new Date().toISOString(), attendance_taken_by: executive.id }).eq('id', pastEvent).select().single()
    expect(close.data?.attendance_taken_by).toBe(executive.id)
  })

  it('stops members marking attendance', async () => {
    const r = await organizer.client.from('attendance').insert({ event_id: pastEvent, member_id: organizer.id, status: 'excused', marked_by: organizer.id })
    expect(r.error).not.toBeNull()
  })

  it('shows members only their own record', async () => {
    const { data } = await organizer.client.from('attendance').select('member_id, status').eq('event_id', pastEvent)
    expect(data).toEqual([{ member_id: organizer.id, status: 'absent' }])
    const execView = await executive.client.from('attendance').select('member_id').eq('event_id', pastEvent)
    expect(execView.data).toHaveLength(2)
  })

  it('saves a whole register in one step, replacing the previous marks', async () => {
    const save = await executive.client.rpc('save_register', {
      p_event: pastEvent, p_marks: [{ member_id: other.id, status: 'absent', note: '' }],
    })
    expect(save.error).toBeNull()
    const { data } = await admin.from('attendance').select('member_id, status').eq('event_id', pastEvent)
    expect(data).toEqual([{ member_id: other.id, status: 'absent' }])
    const { data: event } = await admin.from('events').select('attendance_taken_by').eq('id', pastEvent).single()
    expect(event?.attendance_taken_by).toBe(executive.id)
  })

  it('refuses a register saved by a member, leaving the marks as they were', async () => {
    const save = await organizer.client.rpc('save_register', { p_event: pastEvent, p_marks: [] })
    expect(save.error).not.toBeNull()
    const { data } = await admin.from('attendance').select('member_id').eq('event_id', pastEvent)
    expect(data).toEqual([{ member_id: other.id }])
  })

  it('lets a member say they are unavailable for an upcoming event, not a past one', async () => {
    const future = await organizer.client.from('unavailability').insert({ event_id: futureEvent, member_id: organizer.id, reason: 'Exam' })
    expect(future.error).toBeNull()
    const past = await organizer.client.from('unavailability').insert({ event_id: pastEvent, member_id: organizer.id, reason: 'Late' })
    expect(past.error).not.toBeNull()
  })

  it('stops a member marking someone else unavailable', async () => {
    const r = await organizer.client.from('unavailability').insert({ event_id: futureEvent, member_id: other.id, reason: 'Sick' })
    expect(r.error).not.toBeNull()
  })

  it('shows unavailability to executives and the member, and lets the member withdraw it', async () => {
    const exec = await executive.client.from('unavailability').select('member_id, reason').eq('event_id', futureEvent)
    expect(exec.data).toEqual([{ member_id: organizer.id, reason: 'Exam' }])
    const peer = await other.client.from('unavailability').select('member_id').eq('event_id', futureEvent)
    expect(peer.data).toEqual([])
    await organizer.client.from('unavailability').delete().eq('event_id', futureEvent).eq('member_id', organizer.id)
    const after = await admin.from('unavailability').select('member_id').eq('event_id', futureEvent)
    expect(after.data).toEqual([])
  })
})
