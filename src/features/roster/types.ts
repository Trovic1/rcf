import type { Unit } from '../../lib/types'

export type RosterStatus = 'draft' | 'published'

export interface RosterWeek {
  week_start: string
  status: RosterStatus
  created_by: string
  published_by: string | null
  published_at: string | null
  created_at: string
}

export interface Assignment {
  week_start: string
  member_id: string
  /** null for 500L, who serve anywhere */
  unit: Unit | null
  /** at Northgate for that Sunday instead of their unit */
  northgate: boolean
}

export type EventKind = 'sunday_service' | 'monday_service' | 'wednesday_service' | 'unit_meeting' | 'special_service' | 'setup'

export const EVENT_LABELS: Record<EventKind, string> = {
  sunday_service: 'Sunday Service',
  monday_service: 'Monday Service',
  wednesday_service: 'Wednesday Service',
  unit_meeting: 'Unit Meeting',
  special_service: 'Special Service',
  setup: 'Setup',
}

/** Events everyone attends, with no units or duties (unit meeting, Saturday setup). */
export function forEveryone(kind: EventKind): boolean {
  return kind === 'unit_meeting' || kind === 'setup'
}

/** The event's name: a special service's own title, else its kind's label. */
export function eventLabel(event: { kind: EventKind; title?: string | null }): string {
  return event.title?.trim() || EVENT_LABELS[event.kind]
}

export interface RosterEvent {
  id: string
  week_start: string | null
  kind: EventKind
  starts_at: string
  /** Only special services have one (optional). */
  title?: string | null
}

export interface ServiceTimes {
  sunday_service_time: string
  weekday_service_time: string
  meeting_time: string
  /** Saturday setup for Sunday's service. */
  setup_time: string
}
