// Sends roster/meeting reminders, "starts now" pushes, the 12-hour generator alert and scheduled announcements.
// Called every 5 minutes by pg_cron (x-cron-secret header). Signed-in members can also call it with
// { mode: 'test' } to test their phone, { mode: 'unavailable', event_id } after marking they can't make a
// service (tells every 500L), and executives/admins with { mode: 'announce', id } to send an announcement now.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { announcementPush, announcementRecipients, type Unit as AnnUnit } from '../_shared/announcements.ts'
import { createFcmSender } from '../_shared/fcm.ts'
import {
  dueReminders, dueStartReminders, longRunAlerts, longRunMessage, reminderMessage, startMessage, unavailableMessage,
  type OpenRun, type ReminderEvent, type ReminderRule, type Unit,
} from '../_shared/reminders.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const fcmKey = Deno.env.get('FCM_SERVICE_ACCOUNT_B64')
  if (!fcmKey) return json({ error: 'FCM_SERVICE_ACCOUNT_B64 is not set' }, 500)
  const fcm = createFcmSender(fcmKey)
  const body = await req.json().catch(() => ({})) as { mode?: string }

  async function sendTo(tokens: Array<{ token: string }>, title: string, text: string, data: Record<string, string>) {
    let sent = 0
    const dead: string[] = []
    for (const { token } of tokens) {
      const r = await fcm.send(token, title, text, data)
      if (r === 'ok') sent++
      if (r === 'invalid-token') dead.push(token)
    }
    if (dead.length) await db.from('device_tokens').delete().in('token', dead)
    return sent
  }

  // A member checking their phone receives notifications.
  if (body.mode === 'test') {
    const jwt = req.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
    const { data: { user } } = await db.auth.getUser(jwt)
    if (!user) return json({ error: 'Sign in first.' }, 401)
    const { data: tokens } = await db.from('device_tokens').select('token').eq('member_id', user.id)
    if (!tokens?.length) return json({ sent: 0, error: 'No phone registered yet. Open the app on your Android phone and allow notifications.' })
    const sent = await sendTo(tokens, 'OC-HUB', 'Notifications are working on this phone.', { kind: 'test' })
    return json({ sent })
  }

  // A member marked they can't make a service: every 500L hears about it.
  if (body.mode === 'unavailable') {
    const jwt = req.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
    const { data: { user } } = await db.auth.getUser(jwt)
    if (!user) return json({ error: 'Sign in first.' }, 401)
    const eventId = (body as { event_id?: string }).event_id ?? ''
    const [{ data: mark }, { data: me }, { data: event }] = await Promise.all([
      db.from('unavailability').select('reason').eq('event_id', eventId).eq('member_id', user.id).maybeSingle(),
      db.from('members').select('full_name').eq('id', user.id).single(),
      db.from('events').select('id, kind, starts_at').eq('id', eventId).single(),
    ])
    if (!mark || !me || !event) return json({ error: 'Nothing to tell.' }, 404)
    const { data: seniors } = await db.from('members').select('id').eq('status', 'approved').eq('level', 500).neq('id', user.id)
    const ids = (seniors ?? []).map((m) => m.id)
    const { data: tokens } = ids.length ? await db.from('device_tokens').select('token').in('member_id', ids) : { data: [] }
    const msg = unavailableMessage(me.full_name, event as ReminderEvent, mark.reason)
    const sent = await sendTo(tokens ?? [], msg.title, msg.body, { kind: 'unavailable', event_id: eventId })
    return json({ sent })
  }

  /** Sends one announcement if it is due and nobody has sent it yet. Returns recipients, or null if not claimed. */
  async function sendAnnouncement(id: string): Promise<number | null> {
    const { data: claimed } = await db.rpc('claim_announcement', { p_id: id })
    if (!claimed) return null
    try {
      return await pushAnnouncement(id)
    } catch (e) {
      // e.g. Google refused our key: hand it back to the next cron run instead of leaving it marked sent
      console.error('announcement push failed', id, e)
      await db.from('announcements').update({ sent_at: null }).eq('id', id)
      return null
    }
  }

  async function pushAnnouncement(id: string): Promise<number | null> {
    const { data: a } = await db.from('announcements').select('id, title, body, audience_units').eq('id', id).single()
    if (!a) return null
    const lagos = new Date(Date.now() + 3_600_000)
    lagos.setUTCDate(lagos.getUTCDate() - lagos.getUTCDay())
    const weekStart = lagos.toISOString().slice(0, 10)
    const [{ data: members }, { data: assignments }] = await Promise.all([
      db.from('members').select('id, unit').eq('status', 'approved'),
      db.from('roster_assignments').select('member_id, unit, roster_weeks!inner(status)').eq('week_start', weekStart).eq('roster_weeks.status', 'published'),
    ])
    const ids = announcementRecipients((members ?? []) as Array<{ id: string; unit: AnnUnit | null }>, (assignments ?? []) as Array<{ member_id: string; unit: AnnUnit | null }>, a.audience_units as AnnUnit[] | null)
    const { data: tokens } = ids.length ? await db.from('device_tokens').select('token, member_id').in('member_id', ids) : { data: [] }
    const push = announcementPush(a.title, a.body)
    let recipients = 0
    for (const memberId of ids) {
      const mine = (tokens ?? []).filter((t) => t.member_id === memberId)
      if (mine.length && (await sendTo(mine, push.title, push.body, { kind: 'announcement', announcement_id: a.id }))) recipients++
    }
    await db.from('announcements').update({ recipients }).eq('id', a.id)
    return recipients
  }

  // An executive pressing "Send now".
  if (body.mode === 'announce') {
    const jwt = req.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
    const { data: { user } } = await db.auth.getUser(jwt)
    if (!user) return json({ error: 'Sign in first.' }, 401)
    const { data: me } = await db.from('members').select('role, status').eq('id', user.id).single()
    if (!me || me.status !== 'approved' || !['executive', 'admin'].includes(me.role)) return json({ error: 'Only executives can send announcements.' }, 403)
    const recipients = await sendAnnouncement((body as { id?: string }).id ?? '')
    return json({ recipients: recipients ?? 0, alreadySent: recipients === null })
  }

  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return json({ error: 'Unauthorized' }, 401)

  // Scheduled announcements whose time has come.
  const { data: dueAnnouncements } = await db.from('announcements').select('id').is('sent_at', null).lte('send_at', new Date().toISOString())
  const announced: Array<{ id: string; recipients: number | null }> = []
  for (const a of dueAnnouncements ?? []) announced.push({ id: a.id, recipients: await sendAnnouncement(a.id) })

  const now = new Date()
  const horizon = new Date(now.getTime() + 2 * 86_400_000).toISOString()
  const justStarted = new Date(now.getTime() - 30 * 60_000).toISOString()
  const { data: events, error } = await db
    .from('events')
    .select('id, kind, starts_at, week_start, roster_weeks!inner(status)')
    .eq('roster_weeks.status', 'published')
    .gt('starts_at', justStarted)
    .lt('starts_at', horizon)
  if (error) return json({ error: error.message }, 500)
  const eventIds = (events ?? []).map((e) => e.id)

  const [{ data: rules }, { data: log }, { data: startLog }] = await Promise.all([
    db.from('reminder_rules').select('*'),
    db.from('reminder_log').select('event_id').in('event_id', eventIds),
    db.from('start_reminder_log').select('event_id').in('event_id', eventIds),
  ])

  type Posting = { unit: Unit | null; northgate: boolean } | null
  /** Pushes to every approved member with a phone, worded for where each one is posted. Returns members reached. */
  async function tellEveryone(event: ReminderEvent, word: (a: Posting) => { title: string; body: string }, kind: string) {
    const week = (events ?? []).find((e) => e.id === event.id)!.week_start as string
    const [{ data: members }, { data: assignments }] = await Promise.all([
      db.from('members').select('id').eq('status', 'approved'),
      db.from('roster_assignments').select('member_id, unit, northgate').eq('week_start', week),
    ])
    const ids = (members ?? []).map((m) => m.id)
    const { data: tokens } = await db.from('device_tokens').select('token, member_id').in('member_id', ids)
    let recipients = 0
    for (const memberId of ids) {
      const mine = (tokens ?? []).filter((t) => t.member_id === memberId)
      if (!mine.length) continue
      const a = (assignments ?? []).find((x) => x.member_id === memberId) as Posting | undefined
      const msg = word(a ?? null)
      if (await sendTo(mine, msg.title, msg.body, { kind, event_id: event.id })) recipients++
    }
    return recipients
  }

  // Advance reminders (the night before / the afternoon of).
  const results: Array<{ event: string; recipients: number }> = []
  for (const event of dueReminders(events as ReminderEvent[], (rules ?? []) as ReminderRule[], new Set((log ?? []).map((l) => l.event_id)), now)) {
    const rule = (rules as ReminderRule[]).find((r) => r.event_kind === event.kind)!
    // logged first (even if nobody is reached) so an overlapping run can't send it twice
    const { error: taken } = await db.from('reminder_log').insert({ event_id: event.id })
    if (taken) continue
    const recipients = await tellEveryone(event, (a) => reminderMessage(event, a, rule.days_before), 'reminder')
    await db.from('reminder_log').update({ recipients }).eq('event_id', event.id)
    results.push({ event: event.id, recipients })
  }

  // "Starts now", at the start time of each service and the unit meeting.
  const started: Array<{ event: string; recipients: number }> = []
  for (const event of dueStartReminders(events as ReminderEvent[], new Set((startLog ?? []).map((l) => l.event_id)), now)) {
    const { error: taken } = await db.from('start_reminder_log').insert({ event_id: event.id })
    if (taken) continue
    const recipients = await tellEveryone(event, (a) => startMessage(event, a), 'starts')
    await db.from('start_reminder_log').update({ recipients }).eq('event_id', event.id)
    started.push({ event: event.id, recipients })
  }

  // The generator left on for 12+ hours: everyone is told, once per run.
  const { data: openRuns } = await db.from('generator_runs').select('id, started_at, stopped_at, long_run_alerted_at')
    .is('stopped_at', null).is('long_run_alerted_at', null)
  const alerted: string[] = []
  for (const run of longRunAlerts((openRuns ?? []) as OpenRun[], now)) {
    const { data: claimed } = await db.from('generator_runs').update({ long_run_alerted_at: now.toISOString() })
      .eq('id', run.id).is('long_run_alerted_at', null).select('id')
    if (!claimed?.length) continue
    const { data: members } = await db.from('members').select('id').eq('status', 'approved')
    const { data: tokens } = await db.from('device_tokens').select('token').in('member_id', (members ?? []).map((m) => m.id))
    const msg = longRunMessage(run.started_at, now)
    await sendTo(tokens ?? [], msg.title, msg.body, { kind: 'generator' })
    alerted.push(run.id)
  }

  return json({ checked: events?.length ?? 0, sent: results, started, alerted, announced })
})
