import type { EventKind, ServiceTimes } from './types'

const DAY = 86_400_000
// Lagos is UTC+1 all year (no daylight saving).
const LAGOS_OFFSET = 3_600_000

/** The Sunday (YYYY-MM-DD) that starts the Lagos week containing `d`. */
export function weekStartFor(d: Date = new Date()): string {
  const lagos = new Date(d.getTime() + LAGOS_OFFSET)
  lagos.setUTCDate(lagos.getUTCDate() - lagos.getUTCDay())
  return lagos.toISOString().slice(0, 10)
}

export function addDays(ymd: string, days: number): string {
  return new Date(Date.parse(`${ymd}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10)
}

/** ISO instant for a Lagos wall-clock date and "HH:MM[:SS]" time. */
export function lagosInstant(ymd: string, time: string): string {
  return new Date(Date.parse(`${ymd}T${time.slice(0, 5)}:00Z`) - LAGOS_OFFSET).toISOString()
}

/** The week's events: Sunday, Monday and Wednesday services, the Friday unit meeting and Saturday setup. */
export function weekEvents(weekStart: string, times: ServiceTimes, meetingTime: string): Array<{ kind: EventKind; starts_at: string }> {
  return [
    { kind: 'sunday_service', starts_at: lagosInstant(weekStart, times.sunday_service_time) },
    { kind: 'monday_service', starts_at: lagosInstant(addDays(weekStart, 1), times.weekday_service_time) },
    { kind: 'wednesday_service', starts_at: lagosInstant(addDays(weekStart, 3), times.weekday_service_time) },
    { kind: 'unit_meeting', starts_at: lagosInstant(addDays(weekStart, 5), meetingTime) },
    { kind: 'setup', starts_at: lagosInstant(addDays(weekStart, 6), times.setup_time ?? '15:00') },
  ]
}

/** "Sun 4 – Wed 7 Oct", or "Sun 29 Nov – Wed 2 Dec" across months. */
export function weekLabel(weekStart: string): string {
  const sun = new Date(`${weekStart}T12:00:00Z`)
  const wed = new Date(`${addDays(weekStart, 3)}T12:00:00Z`)
  const month = (d: Date) => d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })
  const sameMonth = month(sun) === month(wed)
  return `Sun ${sun.getUTCDate()}${sameMonth ? '' : ` ${month(sun)}`} – Wed ${wed.getUTCDate()} ${month(wed)}`
}
