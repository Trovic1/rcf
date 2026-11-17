// Sends roster/meeting reminders, "starts now" pushes, the 12-hour generator alert, scheduled announcements,
// birthday pushes, generator service-due alerts and the monthly power report.
// Called every 5 minutes by pg_cron (x-cron-secret header). Signed-in members can also call it with
// { mode: 'test' } to test their phone, { mode: 'unavailable', event_id } after marking they can't make a
// service (asks the approvers, once), { mode: 'absence-decision', event_id, member_id, decision, note } for an
// approver, { mode: 'fault', id } after reporting a fault (tells executives/admins,
// once), and executives/admins with { mode: 'announce', id } to send one now or { mode: 'nudge', id } to
// remind those who haven't read it, or { mode: 'reset-password', member_id } for a forgotten password.
// { mode: 'vapid-key' } returns the public key the website subscribes with.
//
// Phones get pushes through Firebase (Android app) or Web Push (the website, e.g. on iPhone).
// Delivery rule: a job is claimed before sending so two runs can't both send it; if nothing at all got
// through (e.g. Google refused our key), the claim is released so the next run tries again.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { resetRefusal, tempPassword, type Role, type Status } from '../_shared/accounts.ts'
import {
  birthdayMessage, birthdaysToday, birthdayTime, canNudge, faultMessage, lagosMonthRange, lagosParts, monthTotals,
  monthlyReportMessage, nudgeMessage, reportMonthDue, serviceDue, serviceMessage, serviceStage, unreadRecipients,
  type BirthdayMember,
} from '../_shared/alerts.ts'
import { announcementPush, announcementRecipients, type Unit as AnnUnit } from '../_shared/announcements.ts'
import { createFcmSender } from '../_shared/fcm.ts'
import {
  absenceDecisionMessage, dueReminders, dueSecondReminders, dueStartReminders, longRunAlerts, longRunMessage, reminderMessage,
  secondReminderMessage, startMessage, unavailableMessage, type OpenRun, type ReminderEvent, type ReminderRule, type Unit,
} from '../_shared/reminders.ts'
import { createWebPushSender } from '../_shared/webpush.ts'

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
  // Web Push is optional: until the VAPID keys are set, website subscriptions are skipped (not counted as failures)
  const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY') ?? ''
  const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY') ?? ''
  const webPush = vapidPublic && vapidPrivate
    ? createWebPushSender({ publicKey: vapidPublic, privateKey: vapidPrivate, subject: Deno.env.get('VAPID_SUBJECT') || 'https://oc-hub-futa.vercel.app' })
    : null
  const body = await req.json().catch(() => ({})) as { mode?: string; id?: string; event_id?: string; member_id?: string; decision?: string; note?: string }

  if (body.mode === 'vapid-key') return json({ publicKey: vapidPublic || null })

  type Token = { token: string; member_id: string; platform: string; web_p256dh: string | null; web_auth: string | null }
  function sendOne(t: Token, msg: Message, data: Record<string, string>) {
    if (t.platform === 'web') return webPush!.send({ endpoint: t.token, p256dh: t.web_p256dh ?? '', auth: t.web_auth ?? '' }, { ...msg, data })
    return fcm.send(t.token, msg.title, msg.body, data)
  }

  /** Pushes to each member's phones, a batch at a time. Never throws: a failed send counts as failed. */
  async function tell(memberIds: string[], word: (memberId: string) => Message, data: Record<string, string>) {
    const result = { reached: [] as string[], failed: 0 }
    if (!memberIds.length) return result
    const { data: tokens } = await db.from('device_tokens').select('token, member_id, platform, web_p256dh, web_auth').in('member_id', memberIds)
    const jobs = ((tokens ?? []) as Token[])
      .filter((t) => t.platform !== 'web' || webPush)
      .map((t) => ({ ...t, msg: word(t.member_id) }))
    const dead: string[] = []
    const reached = new Set<string>()
    for (let i = 0; i < jobs.length; i += BATCH) {
      const batch = jobs.slice(i, i + BATCH)
      const outcomes = await Promise.allSettled(batch.map((j) => sendOne(j, j.msg, data)))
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
    if (!count) return json({ sent: 0, error: 'No phone registered yet. Open the Android app (or, on iPhone, the website added to your Home Screen) and allow notifications.' })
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
    // the approvers (chosen by admins with a switch) accept or deny it
    const { data: approvers } = await db.from('members').select('id').eq('status', 'approved').eq('approves_absences', true).neq('id', user.id)
    const msg = unavailableMessage(me.full_name, event as ReminderEvent, mark.reason)
    const { reached, failed } = await tell((approvers ?? []).map((m) => m.id), () => msg, { kind: 'unavailable', event_id: eventId })
    if (!reached.length && failed) await db.from('unavailable_notices').delete().eq('event_id', eventId).eq('member_id', user.id)
    return json({ sent: reached.length })
  }

  // An approver accepts or denies a "can't make it"; the member is told either way.
  if (body.mode === 'absence-decision') {
    const user = await signedInUser()
    if (!user) return json({ error: 'Sign in first.' }, 401)
    const { data: me } = await db.from('members').select('status, approves_absences').eq('id', user.id).single()
    if (!me || me.status !== 'approved' || !me.approves_absences) return json({ error: "Only the approvers can answer can't-make-it requests." }, 403)
    const decision = body.decision === 'accepted' || body.decision === 'denied' ? body.decision : null
    if (!decision) return json({ error: 'Accept or deny.' }, 400)
    if (body.member_id === user.id) return json({ error: 'Another approver has to answer your own request.' }, 403)
    const note = (body.note ?? '').trim().slice(0, 200) || null
    // only a request still waiting can be answered (the other approver may have answered already)
    const { data: decided } = await db.from('unavailability')
      .update({ status: decision, decided_by: user.id, decided_at: new Date().toISOString(), decision_note: note })
      .eq('event_id', body.event_id ?? '').eq('member_id', body.member_id ?? '').eq('status', 'pending')
      .select('event_id, member_id')
    if (!decided?.length) return json({ error: 'Already answered, or withdrawn.' }, 409)
    const { data: event } = await db.from('events').select('id, kind, starts_at, title').eq('id', body.event_id ?? '').single()
    const { reached } = event
      ? await tell([body.member_id ?? ''], () => absenceDecisionMessage(event as ReminderEvent, decision, note), { kind: 'absence', event_id: event.id })
      : { reached: [] as string[] }
    return json({ status: decision, told: reached.length > 0 })
  }

  if (body.mode === 'announce') {
    const user = await signedInUser()
    if (!user) return json({ error: 'Sign in first.' }, 401)
    const { data: me } = await db.from('members').select('role, status').eq('id', user.id).single()
    if (!me || me.status !== 'approved' || !['executive', 'admin'].includes(me.role)) return json({ error: 'Only executives and admins can send announcements.' }, 403)
    const sent = await sendAnnouncement(body.id ?? '')
    return json({ recipients: sent?.reached ?? 0, alreadySent: sent === null, retrying: sent?.retrying ?? false })
  }

  // An executive/admin reminds everyone who hasn't opened an announcement yet (once an hour at most).
  if (body.mode === 'nudge') {
    const user = await signedInUser()
    if (!user) return json({ error: 'Sign in first.' }, 401)
    const { data: me } = await db.from('members').select('role, status').eq('id', user.id).single()
    if (!me || me.status !== 'approved' || !['executive', 'admin'].includes(me.role)) return json({ error: 'Only executives and admins can send reminders.' }, 403)
    const id = body.id ?? ''
    const { data: a } = await db.from('announcements').select('id, title, sent_at, nudged_at').eq('id', id).maybeSingle()
    if (!a || !a.sent_at) return json({ error: "That announcement hasn't gone out yet." }, 404)
    const now = new Date()
    if (!canNudge(a.nudged_at, now)) return json({ error: 'A reminder already went out in the last hour.', nudgedAt: a.nudged_at }, 429)
    // claim: only one nudge per hour, even if two executives tap at once
    const since = new Date(now.getTime() - 3_600_000).toISOString()
    const { data: claimed } = await db.from('announcements').update({ nudged_at: now.toISOString() })
      .eq('id', id).or(`nudged_at.is.null,nudged_at.lte.${since}`).select('id')
    if (!claimed?.length) return json({ error: 'A reminder already went out in the last hour.' }, 429)
    const [{ data: recipients }, { data: reads }] = await Promise.all([
      db.from('announcement_recipients').select('member_id').eq('announcement_id', id),
      db.from('announcement_reads').select('member_id').eq('announcement_id', id),
    ])
    const unread = unreadRecipients((recipients ?? []).map((r) => r.member_id), (reads ?? []).map((r) => r.member_id))
    const msg = nudgeMessage(a.title)
    const { reached, failed } = await tell(unread, () => msg, { kind: 'announcement', announcement_id: id })
    // nobody left to remind, or nothing got through: give the hour back so they can try again
    const release = !reached.length && (failed > 0 || !unread.length)
    if (release) await db.from('announcements').update({ nudged_at: a.nudged_at }).eq('id', id)
    return json({ unread: unread.length, sent: reached.length, nudgedAt: release ? a.nudged_at : now.toISOString() })
  }

  // An admin (or an executive, for organizers) resets a member's forgotten password. The member gets a temporary
  // one from them (e.g. on WhatsApp) and the app makes them choose their own at the next sign-in.
  if (body.mode === 'reset-password') {
    const user = await signedInUser()
    if (!user) return json({ error: 'Sign in first.' }, 401)
    const [{ data: caller }, { data: target }] = await Promise.all([
      db.from('members').select('id, role, status').eq('id', user.id).maybeSingle(),
      db.from('members').select('id, role, status, full_name').eq('id', body.member_id ?? '').maybeSingle(),
    ])
    const refusal = resetRefusal(
      caller as { id: string; role: Role; status: Status } | null,
      target as { id: string; role: Role; status: Status } | null,
    )
    if (refusal) return json({ error: refusal }, 403)
    const password = tempPassword()
    const { error: resetError } = await db.auth.admin.updateUserById(target!.id, {
      password,
      user_metadata: { must_change_password: true },
    })
    if (resetError) return json({ error: `Could not reset the password: ${resetError.message}` }, 500)
    console.log('password reset', { by: user.id, for: target!.id })
    return json({ password })
  }

  // A member reported a fault: executives and admins hear about it, once.
  if (body.mode === 'fault') {
    const user = await signedInUser()
    if (!user) return json({ error: 'Sign in first.' }, 401)
    const id = body.id ?? ''
    const { data: fault } = await db.from('fault_reports').select('id, title, reported_by, equipment_id, admins_notified_at').eq('id', id).maybeSingle()
    if (!fault || fault.reported_by !== user.id) return json({ error: 'Nothing to tell.' }, 404)
    if (fault.admins_notified_at) return json({ sent: 0, alreadyTold: true })
    const { data: claimed } = await db.from('fault_reports').update({ admins_notified_at: new Date().toISOString() })
      .eq('id', id).is('admins_notified_at', null).select('id')
    if (!claimed?.length) return json({ sent: 0, alreadyTold: true })
    const [{ data: reporter }, { data: item }, { data: leaders }] = await Promise.all([
      db.from('members').select('full_name').eq('id', user.id).single(),
      fault.equipment_id ? db.from('equipment').select('name').eq('id', fault.equipment_id).maybeSingle() : Promise.resolve({ data: null }),
      db.from('members').select('id').eq('status', 'approved').in('role', ['executive', 'admin']).neq('id', user.id),
    ])
    const msg = faultMessage(reporter?.full_name ?? 'A member', fault.title, (item as { name: string } | null)?.name ?? null)
    const { reached, failed } = await tell((leaders ?? []).map((m) => m.id), () => msg, { kind: 'fault', fault_id: id })
    if (!reached.length && failed) await db.from('fault_reports').update({ admins_notified_at: null }).eq('id', id)
    return json({ sent: reached.length })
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
  async function remind(table: 'reminder_log' | 'reminder2_log' | 'start_reminder_log', event: ReminderEvent, word: (p: Posting) => Message, kind: string) {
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
  // Second reminder: N hours before the start (e.g. 13:00 for an 18:00 service), not at night.
  const { data: log2 } = await db.from('reminder2_log').select('event_id').in('event_id', eventIds)
  const remindedAgain = await part('reminders2', async () => {
    const out = []
    for (const event of dueSecondReminders(events as ReminderEvent[], (rules ?? []) as ReminderRule[], new Set((log2 ?? []).map((l) => l.event_id)), now)) {
      out.push(await remind('reminder2_log', event, (p) => secondReminderMessage(event, p, now), 'reminder'))
    }
    return out
  })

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

  const { data: leaderRows } = await db.from('members').select('id').eq('status', 'approved').in('role', ['executive', 'admin'])
  const leaders = (leaderRows ?? []).map((m) => m.id)

  // Birthdays: from 07:00 Lagos, everyone hears it's someone's birthday, and they get their own wish. Once a year.
  const birthdays = await part('birthdays', async () => {
    if (!birthdayTime(now)) return []
    const { data: members } = await db.from('members').select('id, full_name, birth_month, birth_day')
      .eq('status', 'approved').not('birth_month', 'is', null)
    const out: string[] = []
    const year = lagosParts(now).year
    for (const who of birthdaysToday((members ?? []) as BirthdayMember[], now)) {
      const { error: taken } = await db.from('birthday_log').insert({ member_id: who.id, year })
      if (taken) continue
      const { reached, failed } = await tell(everyone, (m) => birthdayMessage(who, m === who.id), { kind: 'birthday', member_id: who.id })
      if (!reached.length && failed) await db.from('birthday_log').delete().eq('member_id', who.id).eq('year', year)
      else {
        await db.from('birthday_log').update({ recipients: reached.length }).eq('member_id', who.id).eq('year', year)
        out.push(who.id)
      }
    }
    return out
  })

  // Generator service: executives/admins are warned at 10 running hours to go, and again when it's overdue.
  const serviced = await part('service', async () => {
    const [{ data: settings }, { data: lastRows }] = await Promise.all([
      db.from('settings').select('service_interval_hours').eq('id', 1).single(),
      db.from('maintenance').select('id, done_at').in('kind', ['oil_change', 'servicing']).order('done_at', { ascending: false }).limit(1),
    ])
    const last = (lastRows ?? [])[0] as { id: string; done_at: string } | undefined
    let runsQuery = db.from('generator_runs').select('started_at, stopped_at')
    if (last) runsQuery = runsQuery.or(`stopped_at.is.null,stopped_at.gt.${last.done_at}`)
    const { data: runs, error: runsError } = await runsQuery
    if (runsError) throw new Error(runsError.message)
    const due = serviceDue(runs ?? [], last ?? null, settings?.service_interval_hours ?? 100, now)
    const stage = serviceStage(due.dueIn)
    if (!stage) return null
    const cycle = last?.id ?? 'initial'
    const { error: taken } = await db.from('service_alert_log').insert({ cycle, stage })
    if (taken) return null
    const { reached, failed } = await tell(leaders, () => serviceMessage(stage, due.dueIn), { kind: 'service' })
    if (!reached.length && failed) {
      await db.from('service_alert_log').delete().eq('cycle', cycle).eq('stage', stage)
      return null
    }
    await db.from('service_alert_log').update({ recipients: reached.length }).eq('cycle', cycle).eq('stage', stage)
    return { stage, dueIn: due.dueIn, reached: reached.length }
  })

  // Monthly power report: on the 1st from 08:00 Lagos, executives/admins get last month's totals. Once a month.
  const reported = await part('report', async () => {
    const due = reportMonthDue(now)
    if (!due) return null
    const { error: taken } = await db.from('monthly_report_log').insert({ month: due.key })
    if (taken) return null
    try {
      const { start, end } = lagosMonthRange(due.year, due.month)
      const from = start.toISOString()
      const to = end.toISOString()
      const [runs, fuel, maint] = await Promise.all([
        db.from('generator_runs').select('started_at, stopped_at').lt('started_at', to).or(`stopped_at.is.null,stopped_at.gte.${from}`),
        db.from('fuel_purchases').select('purchased_at, litres, cost_naira').gte('purchased_at', from).lt('purchased_at', to),
        db.from('maintenance').select('done_at, cost_naira').gte('done_at', from).lt('done_at', to),
      ])
      const failedQuery = runs.error ?? fuel.error ?? maint.error
      if (failedQuery) throw new Error(failedQuery.message)
      const totals = monthTotals(runs.data ?? [], fuel.data ?? [], maint.data ?? [], due.year, due.month, now)
      const { reached, failed } = await tell(leaders, () => monthlyReportMessage(totals, due.year, due.month), { kind: 'report', month: due.key })
      if (!reached.length && failed) throw new Error('no phone reached')
      await db.from('monthly_report_log').update({ recipients: reached.length }).eq('month', due.key)
      return { month: due.key, reached: reached.length }
    } catch (e) {
      // give the month back so the next run tries again
      await db.from('monthly_report_log').delete().eq('month', due.key)
      throw e
    }
  })

  return json({ checked: events?.length ?? 0, reminded, remindedAgain, started, alerted, announced, birthdays, serviced, reported, problems }, problems.length ? 500 : 200)
})
