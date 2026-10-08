// Sends roster/meeting reminders and scheduled announcements. Called every 15 minutes by pg_cron
// (x-cron-secret header). Signed-in members can also call it with { mode: 'test' } to test their phone,
// and executives with { mode: 'announce', id } to send an announcement immediately.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { announcementPush, announcementRecipients, type Unit as AnnUnit } from '../_shared/announcements.ts'
import { createFcmSender } from '../_shared/fcm.ts'
import { dueReminders, reminderMessage, type ReminderEvent, type ReminderRule, type Unit } from '../_shared/reminders.ts'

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
  const { data: events, error } = await db
    .from('events')
    .select('id, kind, starts_at, week_start, roster_weeks!inner(status)')
    .eq('roster_weeks.status', 'published')
    .gt('starts_at', now.toISOString())
    .lt('starts_at', horizon)
  if (error) return json({ error: error.message }, 500)

  const [{ data: rules }, { data: log }] = await Promise.all([
    db.from('reminder_rules').select('*'),
    db.from('reminder_log').select('event_id').in('event_id', (events ?? []).map((e) => e.id)),
  ])
  const due = dueReminders(events as ReminderEvent[], (rules ?? []) as ReminderRule[], new Set((log ?? []).map((l) => l.event_id)), now)

  const results: Array<{ event: string; recipients: number }> = []
  for (const event of due) {
    const week = (events ?? []).find((e) => e.id === event.id)!.week_start as string
    const rule = (rules as ReminderRule[]).find((r) => r.event_kind === event.kind)!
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
      const a = (assignments ?? []).find((x) => x.member_id === memberId) as { unit: Unit | null; northgate: boolean } | undefined
      const msg = reminderMessage(event, a ?? null, rule.days_before)
      if (await sendTo(mine, msg.title, msg.body, { kind: 'reminder', event_id: event.id })) recipients++
    }
    // log even with zero recipients so the reminder is never retried for this event
    await db.from('reminder_log').insert({ event_id: event.id, recipients })
    results.push({ event: event.id, recipients })
  }
  return json({ checked: events?.length ?? 0, sent: results, announced })
})
