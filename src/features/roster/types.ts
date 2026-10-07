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

export type EventKind = 'sunday_service' | 'monday_service' | 'wednesday_service' | 'unit_meeting'

export const EVENT_LABELS: Record<EventKind, string> = {
  sunday_service: 'Sunday Service',
  monday_service: 'Monday Service',
  wednesday_service: 'Wednesday Service',
  unit_meeting: 'Unit Meeting',
}

export interface RosterEvent {
  id: string
  week_start: string | null
  kind: EventKind
  starts_at: string
}

export interface ServiceTimes {
  sunday_service_time: string
  weekday_service_time: string
  meeting_time: string
}
