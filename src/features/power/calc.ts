import type { GeneratorRun, Maintenance, PowerLog } from './types'

const HOUR = 3_600_000
// Lagos is UTC+1 all year (no daylight saving).
const LAGOS_OFFSET = HOUR

const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp

export function runHours(run: GeneratorRun, now: Date = new Date()): number {
  const end = run.stopped_at ? Date.parse(run.stopped_at) : now.getTime()
  return round((end - Date.parse(run.started_at)) / HOUR)
}

/** Hours of a run that fall inside [from, to). */
function hoursWithin(run: GeneratorRun, from: number, to: number, now: Date): number {
  const start = Math.max(Date.parse(run.started_at), from)
  const end = Math.min(run.stopped_at ? Date.parse(run.stopped_at) : now.getTime(), to)
  return end > start ? (end - start) / HOUR : 0
}

/** The instants where a Lagos calendar month starts and ends. Month is 1-12. */
export function monthRange(year: number, month: number): { start: Date; end: Date } {
  return {
    start: new Date(Date.UTC(year, month - 1, 1) - LAGOS_OFFSET),
    end: new Date(Date.UTC(year, month, 1) - LAGOS_OFFSET),
  }
}

export interface MonthSummary {
  runHours: number
  runCount: number
  litres: number
  fuelCost: number
  maintenanceCost: number
  totalCost: number
}

export function monthSummary(log: PowerLog, year: number, month: number, now: Date = new Date()): MonthSummary {
  const { start, end } = monthRange(year, month)
  const from = start.getTime()
  const to = end.getTime()
  const inMonth = (iso: string) => {
    const t = Date.parse(iso)
    return t >= from && t < to
  }

  let hours = 0
  let runCount = 0
  for (const r of log.runs) {
    const h = hoursWithin(r, from, to, now)
    if (h > 0) {
      hours += h
      runCount += 1
    }
  }
  const fuel = log.fuel.filter((f) => inMonth(f.purchased_at))
  const litres = fuel.reduce((s, f) => s + Number(f.litres), 0)
  const fuelCost = fuel.reduce((s, f) => s + Number(f.cost_naira), 0)
  const maintenanceCost = log.maintenance.filter((m) => inMonth(m.done_at)).reduce((s, m) => s + Number(m.cost_naira), 0)

  return {
    runHours: round(hours),
    runCount,
    litres: round(litres),
    fuelCost: round(fuelCost),
    maintenanceCost: round(maintenanceCost),
    totalCost: round(fuelCost + maintenanceCost),
  }
}

export interface ServiceStatus {
  hoursSince: number
  dueIn: number
  overdue: boolean
  lastServiceAt: string | null
}

/** Run hours since the last oil change or servicing (repairs don't reset the clock). */
export function serviceStatus(runs: GeneratorRun[], maintenance: Maintenance[], intervalHours: number, now: Date = new Date()): ServiceStatus {
  const last = maintenance
    .filter((m) => m.kind === 'oil_change' || m.kind === 'servicing')
    .sort((a, b) => Date.parse(b.done_at) - Date.parse(a.done_at))[0]
  const from = last ? Date.parse(last.done_at) : -Infinity
  const hoursSince = round(runs.reduce((s, r) => s + hoursWithin(r, from, Infinity, now), 0), 1)
  const dueIn = round(intervalHours - hoursSince, 1)
  return { hoursSince, dueIn, overdue: dueIn < 0, lastServiceAt: last?.done_at ?? null }
}

export function formatNaira(n: number): string {
  const whole = Number.isInteger(n)
  return `₦${n.toLocaleString('en-NG', { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 })}`
}

export function formatHours(h: number): string {
  return h.toFixed(1)
}

export function monthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, 15)))
}

export function whatsappSummary(s: MonthSummary, year: number, month: number, service: ServiceStatus): string {
  const lines = [
    `⚡ *RCF Media · Power report – ${monthLabel(year, month)}*`,
    `Generator: ${formatHours(s.runHours)} h over ${s.runCount} run${s.runCount === 1 ? '' : 's'}`,
    `Fuel: ${s.litres} L · ${formatNaira(s.fuelCost)}`,
    `Maintenance: ${formatNaira(s.maintenanceCost)}`,
    `*Total spent: ${formatNaira(s.totalCost)}*`,
    service.overdue
      ? `Service overdue by ${formatHours(-service.dueIn)} h`
      : `Next service due in ${formatHours(service.dueIn)} h`,
  ]
  return lines.join('\n')
}
