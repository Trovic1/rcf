// Sends roster/meeting reminders, "starts now" pushes, the 12-hour generator alert and scheduled announcements.
// Called every 5 minutes by pg_cron (x-cron-secret header). Signed-in members can also call it with
// { mode: 'test' } to test their phone, { mode: 'unavailable', event_id } after marking they can't make a
// service (tells every 500L, once), and executives/admins with { mode: 'announce', id } to send one now.
//
// Delivery rule: a job is claimed before sending so two runs can't both send it; if nothing at all got
// through (e.g. Google refused our key), the claim is released so the next run tries again.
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
const BATCH = 10

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

type Message = { title: string; body: string }
type Posting = { unit: Unit | null; northgate: boolean } | null

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const fcmKey = Deno.env.get('FCM_SERVICE_ACCOUNT_B64')
  if (!fcmKey) return json({ error: 'FCM_SERVICE_ACCOUNT_B64 is not set' }, 500)
  const fcm = createFcmSender(fcmKey)
  const body = await req.json().catch(() => ({})) as { mode?: string; id?: string; event_id?: string }

  /** Pushes to each member's phones, a batch at a time. Never throws: a failed send counts as failed. */
  async function tell(memberIds: string[], word: (memberId: string) => Message, data: Record<string, string>) {
    const result = { reached: [] as string[], failed: 0 }
    if (!memberIds.length) return result
    const { data: tokens } = await db.from('device_tokens').select('token, member_id').in('member_id', memberIds)
    const jobs = (tokens ?? []).map((t) => ({ ...t, msg: word(t.member_id) }))
    const dead: string[] = []
    const reached = new Set<string>()
    for (let i = 0; i < jobs.length; i += BATCH) {
      const batch = jobs.slice(i, i + BATCH)
      const outcomes = await Promise.allSettled(batch.map((j) => fcm.send(j.token, j.msg.title, j.msg.body, data)))
      outcomes.forEach((o, k) => {
        if (o.status === 'fulfilled' && o.value === 'ok') reached.add(batch[k].member_id)
        else if (o.status === 'fulfilled' && o.value === 'invalid-token') dead.push(batch[k].token)
        else result.failed++
      })
    }
    if (dead.length) await db.from('device_tokens').delete().in('token', dead)
    result.reached = [...reached]
    return result
  }

  async function signedInUser() {
    const jwt = req.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
    const { data: { user } } = await db.auth.getUser(jwt)
    return user
  }

  /**
   * Sends one announcement if it is due and nobody else is sending it. Records who it is for, pushes only those
   * not yet pushed, and hands it back to the next run if any push failed. Returns members reached, or null.
   */
  async function sendAnnouncement(id: string): Promise<{ reached: number; retrying: boolean } | null> {
    const { data: claimed } = await db.rpc('claim_announcement', { p_id: id })
    if (!claimed) return null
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
    if (ids.length) {
      await db.from('announcement_recipients')
        .upsert(ids.map((m) => ({ announcement_id: id, member_id: m })), { onConflict: 'announcement_id,member_id', ignoreDuplicates: true })
    }
    const { data: waiting } = await db.from('announcement_recipients').select('member_id').eq('announcement_id', id).is('pushed_at', null)
    const push = announcementPush(a.title, a.body)
    const { reached, failed } = await tell((waiting ?? []).map((w) => w.member_id), () => push, { kind: 'announcement', announcement_id: id })
    if (reached.length) {
      await db.from('announcement_recipients').update({ pushed_at: new Date().toISOString() }).eq('announcement_id', id).in('member_id', reached)
    }
    const { count } = await db.from('announcement_recipients').select('member_id', { count: 'exact', head: true }).eq('announcement_id', id).not('pushed_at', 'is', null)
    await db.from('announcements').update({ recipients: count ?? reached.length }).eq('id', id)
    // some phones weren't reached because sending failed: the next run retries just those
    if (failed) await db.from('announcements').update({ sent_at: null }).eq('id', id)
    return { reached: count ?? reached.length, retrying: failed > 0 }
  }

  // A member checking their phone receives notifications.
  if (body.mode === 'test') {
    const user = await signedInUser()
    if (!user) return json({ error: 'Sign in first.' }, 401)
    const { count } = await db.from('device_tokens').select('token', { count: 'exact', head: true }).eq('member_id', user.id)
    if (!count) return json({ sent: 0, error: 'No phone registered yet. Open the app on your Android phone and allow notifications.' })
    const { reached } = await tell([user.id], () => ({ title: 'OC-HUB', body: 'Notifications are working on this phone.' }), { kind: 'test' })
    return json({ sent: reached.length })
  }

  // A member marked they can't make an upcoming service: every 500L hears about it, once.
  if (body.mode === 'unavailable') {
    const user = await signedInUser()
    if (!user) return json({ error: 'Sign in first.' }, 401)
    const eventId = body.event_id ?? ''
    const [{ data: mark }, { data: me }, { data: event }] = await Promise.all([
      db.from('unavailability').select('reason').eq('event_id', eventId).eq('member_id', user.id).maybeSingle(),
      db.from('members').select('full_name, status').eq('id', user.id).single(),
      db.from('events').select('id, kind, starts_at, title').eq('id', eventId).single(),
    ])
    if (!mark || !me || me.status !== 'approved' || !event || Date.parse(event.starts_at) <= Date.now()) return json({ error: 'Nothing to tell.' }, 404)
    const { error: told } = await db.from('unavailable_notices').insert({ event_id: eventId, member_id: user.id })
    if (told) return json({ sent: 0, alreadyTold: true })
    const { data: seniors } = await db.from('members').select('id').eq('status', 'approved').eq('level', 500).neq('id', user.id)
    const msg = unavailableMessage(me.full_name, event as ReminderEvent, mark.reason)
    const { reached, failed } = await tell((seniors ?? []).map((m) => m.id), () => msg, { kind: 'unavailable', event_id: eventId })
    if (!reached.length && failed) await db.from('unavailable_notices').delete().eq('event_id', eventId).eq('member_id', user.id)
    return json({ sent: reached.length })
  }

  if (body.mode === 'announce') {
    const user = await signedInUser()
    if (!user) return json({ error: 'Sign in first.' }, 401)
    const { data: me } = await db.from('members').select('role, status').eq('id', user.id).single()
    if (!me || me.status !== 'approved' || !['executive', 'admin'].includes(me.role)) return json({ error: 'Only executives and admins can send announcements.' }, 403)
    const sent = await sendAnnouncement(body.id ?? '')
    return json({ recipients: sent?.reached ?? 0, alreadySent: sent === null, retrying: sent?.retrying ?? false })
  }

  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return json({ error: 'Unauthorized' }, 401)

  const now = new Date()
  const problems: string[] = []
  /** Runs one part of the job; a failure is reported but doesn't stop the other parts. */
  async function part<T>(name: string, fn: () => Promise<T>): Promise<T | null> {
    try {
      return await fn()
    } catch (e) {
      console.error(name, e)
      problems.push(`${name}: ${(e as Error).message}`)
      return null
    }
  }

  // Scheduled announcements whose time has come.
  const announced = await part('announcements', async () => {
    const { data: due } = await db.from('announcements').select('id').is('sent_at', null).lte('send_at', now.toISOString())
    const out: Array<{ id: string; reached: number | null }> = []
    for (const a of due ?? []) out.push({ id: a.id, reached: (await sendAnnouncement(a.id))?.reached ?? null })
    return out
  })

  // Events from half an hour ago (for "starts now") to two days ahead (for advance reminders).
  const { data: events, error } = await db
    .from('events')
    .select('id, kind, starts_at, title, week_start, roster_weeks!inner(status)')
    .eq('roster_weeks.status', 'published')
    .gt('starts_at', new Date(now.getTime() - 30 * 60_000).toISOString())
    .lt('starts_at', new Date(now.getTime() + 2 * 86_400_000).toISOString())
  if (error) return json({ error: error.message }, 500)
  const eventIds = (events ?? []).map((e) => e.id)
  const [{ data: rules }, { data: log }, { data: startLog }, { data: approved }] = await Promise.all([
    db.from('reminder_rules').select('*'),
    db.from('reminder_log').select('event_id').in('event_id', eventIds),
    db.from('start_reminder_log').select('event_id').in('event_id', eventIds),
    db.from('members').select('id').eq('status', 'approved'),
  ])
  const everyone = (approved ?? []).map((m) => m.id)
  const postings = new Map<string, Map<string, Posting>>()
  async function postingsFor(week: string) {
    if (!postings.has(week)) {
      const { data } = await db.from('roster_assignments').select('member_id, unit, northgate').eq('week_start', week)
      postings.set(week, new Map((data ?? []).map((a) => [a.member_id, { unit: a.unit as Unit | null, northgate: a.northgate }])))
    }
    return postings.get(week)!
  }

  /** Claims an event in a log table, tells everyone worded for their post, and releases the claim if nothing got through. */
  async function remind(table: 'reminder_log' | 'start_reminder_log', event: ReminderEvent, word: (p: Posting) => Message, kind: string) {
    const { error: taken } = await db.from(table).insert({ event_id: event.id })
    if (taken) return null
    const week = (events ?? []).find((e) => e.id === event.id)!.week_start as string
    const posts = await postingsFor(week)
    const { reached, failed } = await tell(everyone, (m) => word(posts.get(m) ?? null), { kind, event_id: event.id })
    if (!reached.length && failed) await db.from(table).delete().eq('event_id', event.id)
    else await db.from(table).update({ recipients: reached.length }).eq('event_id', event.id)
    return { event: event.id, reached: reached.length }
  }

  // Advance reminders (the night before / the afternoon of).
  const reminded = await part('reminders', async () => {
    const out = []
    for (const event of dueReminders(events as ReminderEvent[], (rules ?? []) as ReminderRule[], new Set((log ?? []).map((l) => l.event_id)), now)) {
      out.push(await remind('reminder_log', event, (p) => reminderMessage(event, p, now), 'reminder'))
    }
    return out
  })

  // "Starts now", at the start time of each service and the unit meeting.
  const started = await part('starts', async () => {
    const out = []
    for (const event of dueStartReminders(events as ReminderEvent[], new Set((startLog ?? []).map((l) => l.event_id)), now)) {
      out.push(await remind('start_reminder_log', event, (p) => startMessage(event, p), 'starts'))
    }
    return out
  })

  // The generator left on for 12+ hours: everyone is told, once per run.
  const alerted = await part('generator', async () => {
    const { data: openRuns } = await db.from('generator_runs').select('id, started_at, stopped_at, long_run_alerted_at')
      .is('stopped_at', null).is('long_run_alerted_at', null)
    const out: string[] = []
    for (const run of longRunAlerts((openRuns ?? []) as OpenRun[], now)) {
      const { data: claimed } = await db.from('generator_runs').update({ long_run_alerted_at: now.toISOString() })
        .eq('id', run.id).is('long_run_alerted_at', null).select('id')
      if (!claimed?.length) continue
      const msg = longRunMessage(run.started_at, now)
      const { reached, failed } = await tell(everyone, () => msg, { kind: 'generator' })
      if (!reached.length && failed) await db.from('generator_runs').update({ long_run_alerted_at: null }).eq('id', run.id)
      else out.push(run.id)
    }
    return out
  })

  return json({ checked: events?.length ?? 0, reminded, started, alerted, announced, problems }, problems.length ? 500 : 200)
})
