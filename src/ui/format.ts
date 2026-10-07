const LAGOS = 'Africa/Lagos'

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
