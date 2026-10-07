import { supabase } from '../../lib/supabase'
import type { RosterEvent } from './types'

export type AttendanceStatus = 'present' | 'absent' | 'excused'

export interface AttendanceRow {
  event_id: string
  member_id: string
  status: 'absent' | 'excused'
  note: string | null
}

export interface Unavailability {
  event_id: string
  member_id: string
  reason: string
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
    supabase.from('unavailability').select('event_id, member_id, reason').eq('event_id', eventId),
  ])
  return { marks: check(marks) as AttendanceRow[], unavailable: check(unavailable) as Unavailability[] }
}

/** Replaces the register for an event (only absences and excused are stored) and marks it taken. */
export async function saveRegister(eventId: string, marks: Array<Omit<AttendanceRow, 'event_id'>>, markedBy: string): Promise<void> {
  check(await supabase.from('attendance').delete().eq('event_id', eventId))
  if (marks.length) {
    check(await supabase.from('attendance').insert(marks.map((m) => ({ ...m, event_id: eventId, marked_by: markedBy }))))
  }
  check(
    await supabase.from('events').update({ attendance_taken_at: new Date().toISOString(), attendance_taken_by: markedBy }).eq('id', eventId),
  )
}

export async function fetchMyUnavailability(memberId: string, eventIds: string[]): Promise<Unavailability[]> {
  if (eventIds.length === 0) return []
  return check(
    await supabase.from('unavailability').select('event_id, member_id, reason').eq('member_id', memberId).in('event_id', eventIds),
  ) as Unavailability[]
}

export async function markUnavailable(eventId: string, memberId: string, reason: string): Promise<void> {
  check(await supabase.from('unavailability').insert({ event_id: eventId, member_id: memberId, reason: reason.trim() }))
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
