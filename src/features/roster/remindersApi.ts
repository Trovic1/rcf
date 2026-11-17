import { supabase } from '../../lib/supabase'
import type { EventKind, ServiceTimes } from './types'

export interface ReminderRule {
  event_kind: EventKind
  /** 0 = same day, 1 = the day before */
  days_before: number
  send_time: string
  enabled: boolean
  /** A second reminder this many hours before the start; null = none. */
  hours_before?: number | null
}

const ORDER: EventKind[] = ['sunday_service', 'monday_service', 'wednesday_service', 'special_service', 'unit_meeting', 'setup']

export async function fetchRules(): Promise<ReminderRule[]> {
  const { data, error } = await supabase.from('reminder_rules').select('*')
  if (error) throw new Error(error.message)
  return (data as ReminderRule[]).sort((a, b) => ORDER.indexOf(a.event_kind) - ORDER.indexOf(b.event_kind))
}

export async function updateRule(kind: EventKind, patch: Partial<Omit<ReminderRule, 'event_kind'>>): Promise<ReminderRule> {
  const { data, error } = await supabase.from('reminder_rules').update(patch).eq('event_kind', kind).select().single()
  if (error) throw new Error(error.message)
  return data as ReminderRule
}

/** A same-day reminder set at or after the start time would never be sent (reminders only go before the start). */
export function ruleProblem(rule: ReminderRule, times: ServiceTimes): string | null {
  // special services, meetings and setup can move; theirs also goes 3 hours before the start at the latest
  if (rule.days_before !== 0 || rule.event_kind === 'special_service' || rule.event_kind === 'unit_meeting' || rule.event_kind === 'setup') return null
  const start = (rule.event_kind === 'sunday_service' ? times.sunday_service_time
    : times.weekday_service_time).slice(0, 5)
  if (rule.send_time.slice(0, 5) < start) return null
  return `That's after the start (${start}), so it would never be sent. Pick an earlier time, or the day before.`
}
