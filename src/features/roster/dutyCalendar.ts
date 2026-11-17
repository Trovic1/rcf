import type { CalendarItem } from '../../lib/calendar'
import { UNIT_LABELS } from '../../lib/types'
import { eventLabel, forEveryone, type Assignment, type RosterEvent } from './types'

const HOUR = 3_600_000

/** Where a member serves at an event: "Sound", "Northgate", "Any unit", "Everyone", or null when not on the roster. */
export function postLabel(event: Pick<RosterEvent, 'kind'>, assignment: Pick<Assignment, 'unit' | 'northgate'> | null | undefined): string | null {
  if (forEveryone(event.kind)) return 'Everyone'
  if (!assignment) return null
  // Northgate is Sunday only; on the other services they serve in their unit
  if (event.kind === 'sunday_service' && assignment.northgate) return 'Northgate'
  return assignment.unit ? UNIT_LABELS[assignment.unit] : 'Any unit'
}

/** A duty as a calendar entry: "Sunday Service · Sound", 3 hours long (2 for the unit meeting). */
export function dutyCalendarItem(event: RosterEvent, assignment: Pick<Assignment, 'unit' | 'northgate'> | null | undefined): CalendarItem {
  const label = eventLabel(event)
  const post = postLabel(event, assignment)
  const title = post && post !== 'Everyone' ? `${label} · ${post}` : label
  const where = post === 'Everyone' || !post ? 'All members are expected.'
    : post === 'Northgate' ? "You're at Northgate."
    : post === 'Any unit' ? 'You can serve in any unit.'
    : `You're on ${post}.`
  const start = event.starts_at
  const end = new Date(Date.parse(start) + (forEveryone(event.kind) ? 2 : 3) * HOUR).toISOString()
  return { id: event.id, title, details: `${where} From the OC-HUB roster.`, start, end }
}
