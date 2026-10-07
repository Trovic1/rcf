import { formatHours, formatNaira, monthLabel, monthRange, monthSummary, runHours, serviceStatus, whatsappSummary } from './calc'
import type { FuelPurchase, GeneratorRun, Maintenance } from './types'

const run = (started_at: string, stopped_at: string | null): GeneratorRun => ({
  id: started_at, client_id: started_at, started_at, stopped_at, started_by: 'u', stopped_by: null, notes: null, created_at: started_at,
})
const fuel = (purchased_at: string, litres: number, cost_naira: number): FuelPurchase => ({
  id: purchased_at, client_id: purchased_at, purchased_at, litres, cost_naira, bought_by: 'u', receipt_path: null, created_by: 'u', created_at: purchased_at,
})
const maint = (done_at: string, kind: Maintenance['kind'], cost_naira = 0): Maintenance => ({
  id: done_at, client_id: done_at, done_at, kind, cost_naira, notes: null, created_by: 'u', created_at: done_at,
})

describe('runHours', () => {
  it('measures a closed run', () => {
    expect(runHours(run('2026-10-05T07:00:00Z', '2026-10-05T10:30:00Z'))).toBe(3.5)
  })
  it('counts an open run up to now', () => {
    expect(runHours(run('2026-10-05T07:00:00Z', null), new Date('2026-10-05T08:15:00Z'))).toBe(1.25)
  })
})

describe('monthRange (Lagos, UTC+1)', () => {
  it('starts at local midnight on the 1st', () => {
    const { start, end } = monthRange(2026, 10)
    expect(start.toISOString()).toBe('2026-09-30T23:00:00.000Z')
    expect(end.toISOString()).toBe('2026-10-31T23:00:00.000Z')
  })
})

describe('monthSummary', () => {
  const log = {
    runs: [
      run('2026-10-05T07:00:00Z', '2026-10-05T10:00:00Z'), // 3h in October
      run('2026-09-30T21:00:00Z', '2026-10-01T01:00:00Z'), // crosses Lagos midnight at 23:00Z: 2h Oct
      run('2026-09-10T07:00:00Z', '2026-09-10T09:00:00Z'), // September only
    ],
    fuel: [fuel('2026-10-03T10:00:00Z', 20, 24000), fuel('2026-10-12T10:00:00Z', 10.5, 12600), fuel('2026-09-03T10:00:00Z', 50, 50000)],
    maintenance: [maint('2026-10-20T10:00:00Z', 'oil_change', 8000), maint('2026-09-20T10:00:00Z', 'repair', 3000)],
  }

  it('totals only what falls inside the month, clipping runs at the boundary', () => {
    expect(monthSummary(log, 2026, 10, new Date('2026-10-31T12:00:00Z'))).toEqual({
      runHours: 5, runCount: 2, litres: 30.5, fuelCost: 36600, maintenanceCost: 8000, totalCost: 44600,
    })
  })

  it('is all zeros for an empty month', () => {
    expect(monthSummary({ runs: [], fuel: [], maintenance: [] }, 2026, 11)).toEqual({
      runHours: 0, runCount: 0, litres: 0, fuelCost: 0, maintenanceCost: 0, totalCost: 0,
    })
  })
})

describe('serviceStatus', () => {
  const now = new Date('2026-10-30T12:00:00Z')
  it('counts hours since the last oil change or servicing, ignoring repairs', () => {
    const s = serviceStatus(
      [run('2026-10-01T00:00:00Z', '2026-10-01T10:00:00Z'), run('2026-10-10T00:00:00Z', '2026-10-10T06:00:00Z')],
      [maint('2026-10-05T00:00:00Z', 'servicing'), maint('2026-10-08T00:00:00Z', 'repair')],
      100,
      now,
    )
    expect(s).toEqual({ hoursSince: 6, dueIn: 94, overdue: false, lastServiceAt: '2026-10-05T00:00:00Z' })
  })
  it('is overdue past the interval and counts all hours when never serviced', () => {
    const s = serviceStatus([run('2026-10-01T00:00:00Z', '2026-10-06T00:00:00Z')], [], 100, now)
    expect(s).toEqual({ hoursSince: 120, dueIn: -20, overdue: true, lastServiceAt: null })
  })
})

test('formatNaira groups thousands and drops .00', () => {
  expect(formatNaira(24000)).toBe('₦24,000')
  expect(formatNaira(1250.5)).toBe('₦1,250.50')
  expect(formatNaira(0)).toBe('₦0')
})

test('formatHours keeps one decimal', () => {
  expect(formatHours(3)).toBe('3.0')
  expect(formatHours(1.25)).toBe('1.3')
})

test('monthLabel', () => {
  expect(monthLabel(2026, 10)).toBe('October 2026')
})

test('whatsappSummary reads as a plain report', () => {
  const text = whatsappSummary(
    { runHours: 5, runCount: 2, litres: 30.5, fuelCost: 36600, maintenanceCost: 8000, totalCost: 44600 },
    2026, 10,
    { hoursSince: 6, dueIn: 94, overdue: false, lastServiceAt: '2026-10-05T00:00:00Z' },
  )
  expect(text).toBe([
    '⚡ *RCF Media · Power report – October 2026*',
    'Generator: 5.0 h over 2 runs',
    'Fuel: 30.5 L · ₦36,600',
    'Maintenance: ₦8,000',
    '*Total spent: ₦44,600*',
    'Next service due in 94.0 h',
  ].join('\n'))
})
