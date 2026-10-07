// Pure reminder logic shared by the send-reminders edge function (Deno) and the unit tests (Vitest).
// No imports, so it runs unchanged in both.

export type EventKind = 'sunday_service' | 'monday_service' | 'wednesday_service' | 'unit_meeting'
export type Unit = 'sound' | 'stage' | 'multimedia' | 'power'

export interface ReminderRule {
  event_kind: EventKind
  days_before: number
  send_time: string
  enabled: boolean
}

export interface ReminderEvent {
  id: string
  kind: EventKind
  starts_at: string
}

const LAGOS_OFFSET = 3_600_000 // Lagos is UTC+1 all year
const DAY = 86_400_000

const EVENT_LABELS: Record<EventKind, string> = {
  sunday_service: 'Sunday Service',
  monday_service: 'Monday Service',
  wednesday_service: 'Wednesday Service',
  unit_meeting: 'Unit meeting',
}
const UNIT_LABELS: Record<Unit, string> = { sound: 'Sound', stage: 'Stage', multimedia: 'Multimedia', power: 'Power' }

function lagosDate(iso: string): string {
  return new Date(Date.parse(iso) + LAGOS_OFFSET).toISOString().slice(0, 10)
}

function lagosClock(iso: string): string {
  return new Date(Date.parse(iso) + LAGOS_OFFSET).toISOString().slice(11, 16)
}

/** The instant a rule sends for an event: N days before, at the rule's Lagos time. */
export function sendMoment(event: ReminderEvent, rule: ReminderRule): number {
  const day = Date.parse(`${lagosDate(event.starts_at)}T00:00:00Z`) - rule.days_before * DAY
  const [h, m] = rule.send_time.split(':').map(Number)
  return day + (h * 60 + m) * 60_000 - LAGOS_OFFSET
}

/** Events whose reminder is due now: rule on, send time reached, event not started, not yet sent. */
export function dueReminders(events: ReminderEvent[], rules: ReminderRule[], sent: Set<string>, now: Date): ReminderEvent[] {
  const t = now.getTime()
  return events.filter((e) => {
    const rule = rules.find((r) => r.event_kind === e.kind)
    return !!rule && rule.enabled && !sent.has(e.id) && t >= sendMoment(e, rule) && t < Date.parse(e.starts_at)
  })
}

export function reminderMessage(
  event: ReminderEvent,
  assignment: { unit: Unit | null; northgate: boolean } | null,
  daysBefore: number,
): { title: string; body: string } {
  const when = daysBefore === 1 ? 'tomorrow' : 'today'
  const time = lagosClock(event.starts_at)
  const label = EVENT_LABELS[event.kind]

  if (event.kind === 'unit_meeting') {
    return { title: `Unit meeting ${when} · ${time}`, body: `Unit meeting ${when} at ${time}. All members are expected.` }
  }
  if (assignment?.northgate && event.kind === 'sunday_service') {
    return { title: `Northgate ${when} · ${time}`, body: `You're at Northgate for ${label} ${when} at ${time}.` }
  }
  if (assignment?.unit) {
    const unit = UNIT_LABELS[assignment.unit]
    return { title: `${unit} ${when} · ${time}`, body: `You're on ${unit} for ${label} ${when} at ${time}.` }
  }
  return { title: `${label} ${when} · ${time}`, body: `${label} ${when} at ${time}. Everyone is expected.` }
}
