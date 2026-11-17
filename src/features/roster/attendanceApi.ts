import { supabase } from '../../lib/supabase'
import type { RosterEvent } from './types'

export type AttendanceStatus = 'present' | 'absent' | 'excused'

export interface AttendanceRow {
  event_id: string
  member_id: string
  status: 'absent' | 'excused'
  note: string | null
}

export type AbsenceStatus = 'pending' | 'accepted' | 'denied'

export interface Unavailability {
  event_id: string
  member_id: string
  reason: string
  /** An approver accepts or denies it; only accepted ones count as excused. */
  status?: AbsenceStatus
  decision_note?: string | null
}

export interface AbsenceRequest extends Unavailability {
  created_at: string
  event: RosterEvent
}

export interface TakenEvent extends RosterEvent {
  attendance_taken_at: string | null
  attendance_taken_by: string | null
}

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data
}

export async function fetchEvent(eventId: string): Promise<TakenEvent> {
  return check(await supabase.from('events').select('*').eq('id', eventId).single()) as TakenEvent
}

export async function fetchRegister(eventId: string): Promise<{ marks: AttendanceRow[]; unavailable: Unavailability[] }> {
  const [marks, unavailable] = await Promise.all([
    supabase.from('attendance').select('event_id, member_id, status, note').eq('event_id', eventId),
    // only accepted requests are excused; pending or denied ones are not
    supabase.from('unavailability').select('event_id, member_id, reason, status').eq('event_id', eventId).eq('status', 'accepted'),
  ])
  return { marks: check(marks) as AttendanceRow[], unavailable: check(unavailable) as Unavailability[] }
}

/** Replaces the register for an event (only absences and excused are stored) and marks it taken, in one transaction. */
export async function saveRegister(eventId: string, marks: Array<Omit<AttendanceRow, 'event_id'>>): Promise<void> {
  check(await supabase.rpc('save_register', { p_event: eventId, p_marks: marks }))
}

export async function fetchMyUnavailability(memberId: string, eventIds: string[]): Promise<Unavailability[]> {
  if (eventIds.length === 0) return []
  return check(
    await supabase.from('unavailability').select('event_id, member_id, reason, status, decision_note').eq('member_id', memberId).in('event_id', eventIds),
  ) as Unavailability[]
}

/** Asks to be excused from a service; the approvers are told (a failed push doesn't undo the request). */
export async function markUnavailable(eventId: string, memberId: string, reason: string): Promise<void> {
  check(await supabase.from('unavailability').insert({ event_id: eventId, member_id: memberId, reason: reason.trim() }))
  await supabase.functions.invoke('send-reminders', { body: { mode: 'unavailable', event_id: eventId } }).catch(() => {})
}

/** Approvers: requests still waiting for an answer, for services that haven't started, soonest first. */
export async function fetchPendingRequests(): Promise<AbsenceRequest[]> {
  const rows = check(
    await supabase.from('unavailability')
      .select('event_id, member_id, reason, status, created_at, events!inner(id, kind, starts_at, title, week_start)')
      .eq('status', 'pending').gt('events.starts_at', new Date().toISOString()),
  // each request has one event (many-to-one), which the API returns as an object
  ) as unknown as Array<Omit<AbsenceRequest, 'event'> & { events: RosterEvent }>
  return rows.map(({ events, ...r }) => ({ ...r, event: events }))
    .sort((a, b) => a.event.starts_at.localeCompare(b.event.starts_at))
}

/** An approver accepts or denies a request (with an optional note); the member is told. */
export async function decideAbsence(eventId: string, memberId: string, decision: 'accepted' | 'denied', note: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke('send-reminders', {
    body: { mode: 'absence-decision', event_id: eventId, member_id: memberId, decision, note },
  })
  const result = data as { error?: string } | null
  if (result?.error) throw new Error(result.error)
  if (error) {
    const body = await (error as { context?: Response }).context?.json?.().catch(() => null) as { error?: string } | null
    throw new Error(body?.error ?? 'Could not reach the server. Check your internet and try again.')
  }
}

export async function withdrawUnavailable(eventId: string, memberId: string): Promise<void> {
  check(await supabase.from('unavailability').delete().eq('event_id', eventId).eq('member_id', memberId))
}

export interface TallyRow {
  member_id: string
  absent: number
  excused: number
}

/** Absences and excused per member across events whose register was taken in [from, to). */
export async function fetchTally(from: string, to: string): Promise<{ events: number; rows: TallyRow[] }> {
  const events = check(
    await supabase.from('events').select('id').gte('starts_at', from).lt('starts_at', to).not('attendance_taken_at', 'is', null),
  ) as Array<{ id: string }>
  const ids = events.map((e) => e.id)
  if (ids.length === 0) return { events: 0, rows: [] }
  const marks = check(await supabase.from('attendance').select('member_id, status').in('event_id', ids)) as Array<Pick<AttendanceRow, 'member_id' | 'status'>>
  const byMember = new Map<string, TallyRow>()
  for (const m of marks) {
    const row = byMember.get(m.member_id) ?? { member_id: m.member_id, absent: 0, excused: 0 }
    row[m.status] += 1
    byMember.set(m.member_id, row)
  }
  return { events: ids.length, rows: [...byMember.values()] }
}
