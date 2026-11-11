// Birthdays: day and month only. The same 29 February rule as the reminders service
// (supabase/functions/_shared/alerts.ts): celebrated on 28 February when the year isn't a leap year.

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
const DAY = 86_400_000
const LAGOS_OFFSET = 3_600_000

export function daysInMonth(month: number): number {
  return DAYS_IN_MONTH[month - 1] ?? 31
}

/** Both empty (no birthday) or a real day of that month. */
export function birthdayProblem(month: string | number | null | undefined, day: string | number | null | undefined): string | null {
  const m = month === '' || month == null ? null : Number(month)
  const d = day === '' || day == null ? null : Number(day)
  if (m == null && d == null) return null
  if (m == null || d == null) return 'Pick both the day and the month, or leave both empty.'
  if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(d) || d < 1 || d > daysInMonth(m)) return `${MONTH_NAMES[m - 1] ?? 'That month'} doesn't have a day ${d}.`
  return null
}

/** "12 November" */
export function birthdayLabel(month: number, day: number): string {
  return `${day} ${MONTH_NAMES[month - 1]}`
}

function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
}

/** The Lagos calendar date a birthday falls on in a given year (29 Feb → 28 Feb outside leap years). */
function celebratedOn(year: number, month: number, day: number): number {
  const d = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day
  return Date.UTC(year, month - 1, d)
}

export interface WithBirthday { id: string; full_name: string; birth_month: number | null; birth_day: number | null }

/** Birthdays from today (Lagos) through the next `days` days, soonest first, with how many days away. */
export function upcomingBirthdays<T extends WithBirthday>(members: T[], now: Date = new Date(), days = 7): Array<{ member: T; inDays: number }> {
  const lagos = new Date(now.getTime() + LAGOS_OFFSET)
  const today = Date.UTC(lagos.getUTCFullYear(), lagos.getUTCMonth(), lagos.getUTCDate())
  const out: Array<{ member: T; inDays: number }> = []
  for (const m of members) {
    if (m.birth_month == null || m.birth_day == null) continue
    let when = celebratedOn(lagos.getUTCFullYear(), m.birth_month, m.birth_day)
    if (when < today) when = celebratedOn(lagos.getUTCFullYear() + 1, m.birth_month, m.birth_day)
    const inDays = Math.round((when - today) / DAY)
    if (inDays <= days) out.push({ member: m, inDays })
  }
  return out.sort((a, b) => a.inDays - b.inDays || a.member.full_name.localeCompare(b.member.full_name))
}
