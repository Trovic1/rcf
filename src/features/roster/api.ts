import { supabase } from '../../lib/supabase'
import type { Member } from '../../lib/types'
import type { DraftAssignment } from './shuffle'
import type { Assignment, EventKind, RosterEvent, RosterWeek, ServiceTimes } from './types'
import { addDays } from './weeks'

export type RosterMember = Pick<Member, 'id' | 'full_name' | 'level' | 'unit' | 'role'>

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data
}

export interface WeekData {
  week: RosterWeek | null
  assignments: Assignment[]
  events: RosterEvent[]
}

export async function fetchWeek(weekStart: string): Promise<WeekData> {
  const [week, assignments, events] = await Promise.all([
    supabase.from('roster_weeks').select('*').eq('week_start', weekStart).maybeSingle(),
    supabase.from('roster_assignments').select('*').eq('week_start', weekStart),
    supabase.from('events').select('*').eq('week_start', weekStart).order('starts_at'),
  ])
  return {
    week: check(week) as RosterWeek | null,
    assignments: check(assignments) as Assignment[],
    events: check(events) as RosterEvent[],
  }
}

export async function fetchPreviousAssignments(weekStart: string): Promise<Assignment[]> {
  return check(await supabase.from('roster_assignments').select('*').eq('week_start', addDays(weekStart, -7))) as Assignment[]
}

/** How many times each member has been at Northgate in weeks before this one. */
export async function fetchNorthgateCounts(weekStart: string): Promise<Record<string, number>> {
  const rows = check(
    await supabase.from('roster_assignments').select('member_id').eq('northgate', true).lt('week_start', weekStart),
  ) as Array<Pick<Assignment, 'member_id'>>
  const counts: Record<string, number> = {}
  for (const r of rows) counts[r.member_id] = (counts[r.member_id] ?? 0) + 1
  return counts
}

/** Approved members who can be rostered. */
export async function fetchRosterMembers(): Promise<RosterMember[]> {
  return check(
    await supabase.from('members').select('id, full_name, level, unit, role').eq('status', 'approved').order('full_name'),
  ) as RosterMember[]
}

export async function fetchServiceTimes(): Promise<ServiceTimes> {
  return check(
    await supabase.from('settings').select('sunday_service_time, weekday_service_time, meeting_time, setup_time').eq('id', 1).single(),
  ) as ServiceTimes
}

export async function createDraftWeek(
  weekStart: string,
  createdBy: string,
  drafts: DraftAssignment[],
  events: Array<{ kind: EventKind; starts_at: string }>,
): Promise<void> {
  check(await supabase.from('roster_weeks').insert({ week_start: weekStart, created_by: createdBy }))
  try {
    if (drafts.length) check(await supabase.from('roster_assignments').insert(drafts.map((d) => ({ ...d, week_start: weekStart }))))
    check(await supabase.from('events').insert(events.map((e) => ({ ...e, week_start: weekStart }))))
  } catch (e) {
    await supabase.from('roster_weeks').delete().eq('week_start', weekStart)
    throw e
  }
}

/** Replaces every assignment in a week (used by Reshuffle). */
/** Swaps a week's assignments for new ones in one transaction. */
export async function replaceAssignments(weekStart: string, drafts: DraftAssignment[]): Promise<void> {
  check(await supabase.rpc('replace_assignments', { p_week: weekStart, p_rows: drafts }))
}

export async function updateAssignment(weekStart: string, memberId: string, patch: Partial<Pick<Assignment, 'unit' | 'northgate'>>): Promise<void> {
  check(await supabase.from('roster_assignments').update(patch).eq('week_start', weekStart).eq('member_id', memberId))
}

/** Adds a member who joined after the week was made. */
export async function addAssignment(weekStart: string, draft: DraftAssignment): Promise<void> {
  check(await supabase.from('roster_assignments').insert({ ...draft, week_start: weekStart }))
}

export async function setEventTime(eventId: string, startsAt: string): Promise<void> {
  check(await supabase.from('events').update({ starts_at: startsAt }).eq('id', eventId))
}

/** Adds an extra service (any day of the week); members serve in their unit for that week. */
export async function addSpecialService(weekStart: string, startsAt: string, title: string): Promise<void> {
  const name = title.trim()
  check(await supabase.from('events').insert({ week_start: weekStart, kind: 'special_service', starts_at: startsAt, title: name || null }))
}

/**
 * Removes a service or the unit meeting from its week (e.g. no meeting this Friday), with its attendance and
 * "can't make it" notes. Nobody is reminded about it any more.
 */
export async function deleteEvent(eventId: string): Promise<void> {
  const rows = check(await supabase.from('events').delete().eq('id', eventId).select('id')) as Array<{ id: string }>
  if (!rows.length) throw new Error('It could not be removed. Only executives and admins can change the roster.')
}

/** Puts a removed regular service (or the unit meeting) back into its week, at the usual time. */
export async function restoreEvent(weekStart: string, kind: EventKind, startsAt: string): Promise<void> {
  check(await supabase.from('events').insert({ week_start: weekStart, kind, starts_at: startsAt }))
}

export async function publishWeek(weekStart: string, memberId: string): Promise<void> {
  check(
    await supabase.from('roster_weeks')
      .update({ status: 'published', published_by: memberId, published_at: new Date().toISOString() })
      .eq('week_start', weekStart),
  )
}

export async function deleteWeek(weekStart: string): Promise<void> {
  check(await supabase.from('roster_weeks').delete().eq('week_start', weekStart))
}

export interface UpcomingDuty {
  event: RosterEvent
  assignment: Assignment | null
}

/** The next event that hasn't ended (services count as running for 3 hours), with my assignment for its week. */
export async function fetchNextDuty(memberId: string): Promise<UpcomingDuty | null> {
  const since = new Date(Date.now() - 3 * 3_600_000).toISOString()
  const events = check(
    await supabase.from('events').select('*, roster_weeks!inner(status)').eq('roster_weeks.status', 'published')
      .gte('starts_at', since).order('starts_at').limit(1),
  ) as RosterEvent[]
  const event = events[0]
  if (!event) return null
  if (!event.week_start) return { event, assignment: null }
  const rows = check(
    await supabase.from('roster_assignments').select('*').eq('week_start', event.week_start).eq('member_id', memberId),
  ) as Assignment[]
  return { event, assignment: rows[0] ?? null }
}
