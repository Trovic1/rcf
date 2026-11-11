// Pure logic for the pushes added in Nov 2026: birthdays, generator service due, the monthly power report,
// read-receipt nudges and fault reports. No imports, so it runs unchanged in Deno and in the Vitest tests.
// The power maths mirrors src/features/power/calc.ts (a parity test keeps them the same).

const HOUR = 3_600_000
const LAGOS_OFFSET = HOUR // Lagos is UTC+1 all year
const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export type Message = { title: string; body: string }

/** Lagos calendar parts for an instant. */
export function lagosParts(now: Date): { year: number; month: number; day: number; hour: number } {
  const d = new Date(now.getTime() + LAGOS_OFFSET)
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), hour: d.getUTCHours() }
}

function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
}

// ---------- Birthdays ----------

export interface BirthdayMember { id: string; full_name: string; birth_month: number | null; birth_day: number | null }

export const BIRTHDAY_HOUR = 7

/** Whose birthday it is today in Lagos. 29 February birthdays are celebrated on 28 February in other years. */
export function birthdaysToday<T extends BirthdayMember>(members: T[], now: Date): T[] {
  const { year, month, day } = lagosParts(now)
  return members.filter((m) => {
    if (m.birth_month == null || m.birth_day == null) return false
    if (m.birth_month === 2 && m.birth_day === 29 && !isLeapYear(year)) return month === 2 && day === 28
    return m.birth_month === month && m.birth_day === day
  })
}

/** Birthday pushes go out from 07:00 Lagos (and still go out later that day if a run was missed). */
export function birthdayTime(now: Date): boolean {
  return lagosParts(now).hour >= BIRTHDAY_HOUR
}

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || fullName
}

export function birthdayMessage(celebrant: Pick<BirthdayMember, 'full_name'>, toCelebrant: boolean): Message {
  const name = firstName(celebrant.full_name)
  return toCelebrant
    ? { title: `Happy birthday, ${name}! 🎉`, body: 'The whole media team is celebrating you today. Have a blessed year!' }
    : { title: `It's ${name}'s birthday 🎂`, body: `Wish ${celebrant.full_name.trim()} a happy birthday today!` }
}

// ---------- Generator service ----------

export interface Run { started_at: string; stopped_at: string | null }
export interface ServiceMark { id: string; done_at: string }

/** Hours of a run that fall inside [from, to). */
function hoursWithin(run: Run, from: number, to: number, now: Date): number {
  const start = Math.max(Date.parse(run.started_at), from)
  const end = Math.min(run.stopped_at ? Date.parse(run.stopped_at) : now.getTime(), to)
  return end > start ? (end - start) / HOUR : 0
}

/** Same rule as the Power screen: run hours since the last oil change or servicing. */
export function serviceDue(runs: Run[], lastService: ServiceMark | null, intervalHours: number, now: Date): { hoursSince: number; dueIn: number; overdue: boolean } {
  const from = lastService ? Date.parse(lastService.done_at) : -Infinity
  const hoursSince = round(runs.reduce((s, r) => s + hoursWithin(r, from, Infinity, now), 0), 1)
  const dueIn = round(intervalHours - hoursSince, 1)
  return { hoursSince, dueIn, overdue: dueIn < 0 }
}

/** Warn once at 10 hours to go, and once more when it goes overdue. */
export const SERVICE_SOON_HOURS = 10

export function serviceStage(dueIn: number): 'soon' | 'overdue' | null {
  if (dueIn < 0) return 'overdue'
  if (dueIn <= SERVICE_SOON_HOURS) return 'soon'
  return null
}

export function serviceMessage(stage: 'soon' | 'overdue', dueIn: number): Message {
  return stage === 'overdue'
    ? { title: 'Generator service overdue', body: `The generator is ${Math.abs(dueIn).toFixed(1)} hours past its service. Book an oil change/servicing, then log it in OC-HUB → Power.` }
    : { title: 'Generator service due soon', body: `About ${dueIn.toFixed(1)} running hours left before the generator's service. Plan the oil change/servicing and log it in OC-HUB → Power.` }
}

// ---------- Monthly power report ----------

export const REPORT_HOUR = 8

/** On the 1st of the month from 08:00 Lagos: the month just ended, as "YYYY-MM". Otherwise null. */
export function reportMonthDue(now: Date): { year: number; month: number; key: string } | null {
  const { year, month, day, hour } = lagosParts(now)
  if (day !== 1 || hour < REPORT_HOUR) return null
  const prev = month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 }
  return { ...prev, key: `${prev.year}-${String(prev.month).padStart(2, '0')}` }
}

/** The instants where a Lagos calendar month starts and ends. */
export function lagosMonthRange(year: number, month: number): { start: Date; end: Date } {
  return { start: new Date(Date.UTC(year, month - 1, 1) - LAGOS_OFFSET), end: new Date(Date.UTC(year, month, 1) - LAGOS_OFFSET) }
}

export interface MonthTotals { runHours: number; runCount: number; litres: number; fuelCost: number; maintenanceCost: number; totalCost: number }

export function monthTotals(
  runs: Run[],
  fuel: Array<{ purchased_at: string; litres: number | string; cost_naira: number | string }>,
  maintenance: Array<{ done_at: string; cost_naira: number | string }>,
  year: number, month: number, now: Date,
): MonthTotals {
  const { start, end } = lagosMonthRange(year, month)
  const from = start.getTime()
  const to = end.getTime()
  const inMonth = (iso: string) => {
    const t = Date.parse(iso)
    return t >= from && t < to
  }
  let hours = 0
  let runCount = 0
  for (const r of runs) {
    const h = hoursWithin(r, from, to, now)
    if (h > 0) {
      hours += h
      runCount += 1
    }
  }
  const f = fuel.filter((x) => inMonth(x.purchased_at))
  const litres = f.reduce((s, x) => s + Number(x.litres), 0)
  const fuelCost = f.reduce((s, x) => s + Number(x.cost_naira), 0)
  const maintenanceCost = maintenance.filter((m) => inMonth(m.done_at)).reduce((s, m) => s + Number(m.cost_naira), 0)
  return {
    runHours: round(hours), runCount, litres: round(litres), fuelCost: round(fuelCost),
    maintenanceCost: round(maintenanceCost), totalCost: round(fuelCost + maintenanceCost),
  }
}

function naira(n: number): string {
  return `₦${n.toLocaleString('en-NG', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`
}

export function monthlyReportMessage(t: MonthTotals, year: number, month: number): Message {
  return {
    title: `Power report · ${MONTHS[month - 1]} ${year}`,
    body: `Generator ${t.runHours.toFixed(1)} h over ${t.runCount} run${t.runCount === 1 ? '' : 's'} · Fuel ${t.litres} L (${naira(t.fuelCost)}) · `
      + `Maintenance ${naira(t.maintenanceCost)} · Total ${naira(t.totalCost)}. Open Power → Report to share the PDF.`,
  }
}

// ---------- Read receipts and faults ----------

/** One nudge per announcement per hour at most. */
export const NUDGE_GAP_MS = HOUR

export function canNudge(nudgedAt: string | null, now: Date): boolean {
  return !nudgedAt || now.getTime() - Date.parse(nudgedAt) >= NUDGE_GAP_MS
}

/** Members it was sent to who haven't opened it yet. */
export function unreadRecipients(recipients: string[], readers: string[]): string[] {
  const read = new Set(readers)
  return recipients.filter((m) => !read.has(m))
}

export function nudgeMessage(title: string): Message {
  return { title: `Please read: ${title}`, body: "You haven't opened this announcement yet. Tap to read it in OC-HUB." }
}

export function faultMessage(reporter: string, title: string, equipment: string | null): Message {
  return {
    title: `Fault reported: ${title}`,
    body: `${firstName(reporter)} reported a problem${equipment ? ` with ${equipment}` : ''}. Open OC-HUB → Equipment to see it.`,
  }
}
