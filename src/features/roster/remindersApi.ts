import { supabase } from '../../lib/supabase'
import type { EventKind } from './types'

export interface ReminderRule {
  event_kind: EventKind
  /** 0 = same day, 1 = the day before */
  days_before: number
  send_time: string
  enabled: boolean
}

const ORDER: EventKind[] = ['sunday_service', 'monday_service', 'wednesday_service', 'unit_meeting']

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
