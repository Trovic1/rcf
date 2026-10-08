import { admin, createTestUser, dbTestsEnabled, deleteTestUsers, setMember, type TestUser } from './helpers'

describe.skipIf(!dbTestsEnabled)('announcement rules', () => {
  const users: TestUser[] = []
  let soundMember: TestUser // 400L, fixed unit Sound
  let stageMember: TestUser // 400L, fixed unit Stage
  let executive: TestUser
  const ids: string[] = []

  beforeAll(async () => {
    soundMember = await createTestUser({ full_name: 'Ann Sound', unit: 'sound' })
    stageMember = await createTestUser({ full_name: 'Ann Stage', unit: 'stage' })
    executive = await createTestUser({ full_name: 'Ann Exec', level: 500, unit: null })
    users.push(soundMember, stageMember, executive)
    for (const u of [soundMember, stageMember]) await setMember(u.id, { status: 'approved' })
    await setMember(executive.id, { status: 'approved', role: 'executive' })
  })

  afterAll(async () => {
    await admin.from('announcements').delete().in('id', ids)
    await deleteTestUsers(users)
  })

  async function post(fields: Record<string, unknown>) {
    const r = await executive.client.from('announcements')
      .insert({ title: `Test notice ${Math.random().toString(36).slice(2, 8)}`, body: 'Hello team', created_by: executive.id, ...fields }).select().single()
    if (r.data) ids.push(r.data.id)
    return r
  }

  it('lets an executive post and organizers not', async () => {
    expect((await post({ send_at: new Date().toISOString() })).error).toBeNull()
    const denied = await soundMember.client.from('announcements')
      .insert({ title: 'Sneaky', body: 'x', created_by: soundMember.id, send_at: new Date().toISOString() })
    expect(denied.error).not.toBeNull()
  })

  it('refuses the same announcement twice within ten minutes, but allows an edited one', async () => {
    const first = await post({ title: 'Rehearsal moved', body: 'Saturday 4pm' })
    expect(first.error).toBeNull()
    const again = await post({ title: 'Rehearsal moved', body: 'Saturday 4pm' })
    expect(again.error?.message).toContain('already sent')
    const edited = await post({ title: 'Rehearsal moved', body: 'Saturday 5pm' })
    expect(edited.error).toBeNull()
  })

  it('hides unsent announcements from members but not executives', async () => {
    const draft = await post({ title: 'Scheduled one', send_at: '2031-01-01T10:00:00Z' })
    const member = await soundMember.client.from('announcements').select('id').eq('id', draft.data!.id)
    expect(member.data).toEqual([])
    const exec = await executive.client.from('announcements').select('id').eq('id', draft.data!.id)
    expect(exec.data).toHaveLength(1)
  })

  it('shows a sent unit announcement only to that unit', async () => {
    const r = await post({ title: 'Sound only', audience_units: ['sound'], send_at: new Date().toISOString() })
    await admin.from('announcements').update({ sent_at: new Date().toISOString() }).eq('id', r.data!.id)
    const sound = await soundMember.client.from('announcements').select('id').eq('id', r.data!.id)
    const stage = await stageMember.client.from('announcements').select('id').eq('id', r.data!.id)
    expect(sound.data).toHaveLength(1)
    expect(stage.data).toEqual([])
  })

  it('claims a send exactly once', async () => {
    const r = await post({ title: 'Claim me', send_at: new Date().toISOString() })
    const first = await admin.rpc('claim_announcement', { p_id: r.data!.id })
    const second = await admin.rpc('claim_announcement', { p_id: r.data!.id })
    expect(first.data).toBe(true)
    expect(second.data).toBe(false)
  })

  it('records my own reads only', async () => {
    const r = await post({ title: 'Read me', send_at: new Date().toISOString() })
    await admin.from('announcements').update({ sent_at: new Date().toISOString() }).eq('id', r.data!.id)
    const mine = await soundMember.client.from('announcement_reads').upsert({ announcement_id: r.data!.id, member_id: soundMember.id })
    expect(mine.error).toBeNull()
    const spoof = await soundMember.client.from('announcement_reads').insert({ announcement_id: r.data!.id, member_id: stageMember.id })
    expect(spoof.error).not.toBeNull()
  })
})
