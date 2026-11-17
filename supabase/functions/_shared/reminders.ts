// Pure reminder logic shared by the send-reminders edge function (Deno) and the unit tests (Vitest).
// No imports, so it runs unchanged in both.

export type EventKind = 'sunday_service' | 'monday_service' | 'wednesday_service' | 'unit_meeting' | 'special_service'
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
  /** Only special services have one (optional). */
  title?: string | null
}

const LAGOS_OFFSET = 3_600_000 // Lagos is UTC+1 all year
const DAY = 86_400_000

const EVENT_LABELS: Record<EventKind, string> = {
  sunday_service: 'Sunday Service',
  monday_service: 'Monday Service',
  wednesday_service: 'Wednesday Service',
  unit_meeting: 'Unit meeting',
  special_service: 'Special Service',
}

function eventLabel(event: ReminderEvent): string {
  return event.title?.trim() || EVENT_LABELS[event.kind]
}
const UNIT_LABELS: Record<Unit, string> = { sound: 'Sound', stage: 'Stage', multimedia: 'Multimedia', power: 'Power' }

function lagosDate(iso: string): string {
  return new Date(Date.parse(iso) + LAGOS_OFFSET).toISOString().slice(0, 10)
}

function lagosClock(iso: string): string {
  return new Date(Date.parse(iso) + LAGOS_OFFSET).toISOString().slice(11, 16)
}

const SPECIAL_LEAD = 3 * 3_600_000

/**
 * The instant a rule sends for an event: N days before, at the rule's Lagos time.
 * Special services and unit meetings can be at any hour, so theirs goes no later than 3 hours before the start.
 */
export function sendMoment(event: ReminderEvent, rule: ReminderRule): number {
  const day = Date.parse(`${lagosDate(event.starts_at)}T00:00:00Z`) - rule.days_before * DAY
  const [h, m] = rule.send_time.split(':').map(Number)
  const at = day + (h * 60 + m) * 60_000 - LAGOS_OFFSET
  // special services and unit meetings can be on any day and hour (a meeting moved to a Tuesday morning)
  return event.kind === 'special_service' || event.kind === 'unit_meeting' ? Math.min(at, Date.parse(event.starts_at) - SPECIAL_LEAD) : at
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
  now: Date,
): { title: string; body: string } {
  // from the moment it is actually sent, so a late reminder (published after midnight) still reads right
  const when = lagosDate(now.toISOString()) === lagosDate(event.starts_at) ? 'today' : 'tomorrow'
  const time = lagosClock(event.starts_at)
  const label = eventLabel(event)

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

const START_WINDOW = 30 * 60_000
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Sun 11 Oct" in Lagos time. */
function lagosDay(iso: string): string {
  const d = new Date(Date.parse(iso) + LAGOS_OFFSET)
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
}

/** Events that have just started (within the last half hour) and haven't had their "starts now" push. */
export function dueStartReminders(events: ReminderEvent[], sent: Set<string>, now: Date): ReminderEvent[] {
  const t = now.getTime()
  return events.filter((e) => {
    const start = Date.parse(e.starts_at)
    return !sent.has(e.id) && t >= start && t < start + START_WINDOW
  })
}

export function startMessage(
  event: ReminderEvent,
  assignment: { unit: Unit | null; northgate: boolean } | null,
): { title: string; body: string } {
  const label = eventLabel(event)
  const title = `${label} starts now · ${lagosClock(event.starts_at)}`
  if (event.kind === 'unit_meeting') return { title, body: 'The unit meeting is starting. All members are expected.' }
  if (assignment?.northgate && event.kind === 'sunday_service') return { title, body: `${label} is starting. You're at Northgate.` }
  if (assignment?.unit) return { title, body: `${label} is starting. You're on ${UNIT_LABELS[assignment.unit]}.` }
  return { title, body: `${label} is starting. Everyone is expected.` }
}

export interface OpenRun {
  id: string
  started_at: string
  stopped_at: string | null
  long_run_alerted_at: string | null
}

const LONG_RUN = 12 * 3_600_000

/** Generator runs still open after 12 hours that haven't been alerted yet. */
export function longRunAlerts<T extends OpenRun>(runs: T[], now: Date): T[] {
  return runs.filter((r) => !r.stopped_at && !r.long_run_alerted_at && now.getTime() - Date.parse(r.started_at) >= LONG_RUN)
}

export function longRunMessage(startedAt: string, now: Date): { title: string; body: string } {
  const hours = Math.floor((now.getTime() - Date.parse(startedAt)) / 3_600_000)
  return {
    title: `Generator on for ${hours} hours`,
    body: `The generator has been running since ${lagosClock(startedAt)} ${lagosDay(startedAt)}. If it is not needed, switch it off and log the stop in OC-HUB.`,
  }
}

/** Sent to every 500L when someone marks they can't make a service. */
export function unavailableMessage(name: string, event: ReminderEvent, reason: string): { title: string; body: string } {
  return {
    title: `${name} can't make it`,
    body: `${eventLabel(event)}, ${lagosDay(event.starts_at)} · ${lagosClock(event.starts_at)}. Reason: ${reason}`,
  }
}
