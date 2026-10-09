const LAGOS = 'Africa/Lagos'
// Lagos is UTC+1 all year (no daylight saving).
const LAGOS_OFFSET_MS = 3_600_000

/** "TUE 07 OCT" in Lagos time. */
export function ticketDate(d: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: LAGOS, weekday: 'short', day: '2-digit', month: 'short' }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return `${get('weekday')} ${get('day')} ${get('month')}`.toUpperCase()
}

/** "Oct 2026" in Lagos time. */
export function monthYear(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: LAGOS, month: 'short', year: 'numeric' }).format(new Date(iso))
}

/** "18:05" in Lagos time. */
export function lagosTime(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: LAGOS, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso))
}

/** Lagos calendar date key "2026-10-07", for grouping. */
export function lagosDayKey(iso: string): string {
  return new Date(Date.parse(iso) + LAGOS_OFFSET_MS).toISOString().slice(0, 10)
}

/** Current Lagos year and month (1-12). */
export function lagosYearMonth(d: Date = new Date()): { year: number; month: number } {
  const shifted = new Date(d.getTime() + LAGOS_OFFSET_MS)
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1 }
}

/** Value for <input type="datetime-local"> showing Lagos wall time. */
export function toLagosInput(d: Date = new Date()): string {
  return new Date(d.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 16)
}

/** Parses a datetime-local value as Lagos wall time. */
export function fromLagosInput(value: string): string {
  return new Date(Date.parse(`${value}:00Z`) - LAGOS_OFFSET_MS).toISOString()
}

/** "2:05" (hours:minutes) for an elapsed duration. */
export function elapsed(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000))
  return `${Math.floor(totalMinutes / 60)}:${String(totalMinutes % 60).padStart(2, '0')}`
}

/** "today", "tomorrow" or "in 3 days", by Lagos calendar date. */
export function relativeDay(iso: string, now: Date = new Date()): string {
  const days = Math.round((Date.parse(`${lagosDayKey(iso)}T00:00:00Z`) - Date.parse(`${lagosDayKey(now.toISOString())}T00:00:00Z`)) / 86_400_000)
  if (days <= 0) return 'today'
  if (days === 1) return 'tomorrow'
  return `in ${days} days`
}

/**
 * Checks a datetime-local value: empty or half-typed gives a message to show; so does a time more than a day
 * ahead when `noFuture` (a mistyped year would file the entry in a month no report shows).
 */
export function lagosInputProblem(value: string, opts: { noFuture?: boolean; mustBeFuture?: boolean } = {}): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}:00Z`))) return 'Pick the date and time.'
  const t = Date.parse(fromLagosInput(value))
  if (opts.noFuture && t > Date.now() + 86_400_000) return "That's in the future. Check the date."
  if (opts.mustBeFuture && t <= Date.now()) return 'Pick a time in the future.'
  return null
}
