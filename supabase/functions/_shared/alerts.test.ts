import { monthSummary, serviceStatus } from '../../../src/features/power/calc'
import type { GeneratorRun, Maintenance, PowerLog } from '../../../src/features/power/types'
import {
  birthdayMessage, birthdaysToday, birthdayTime, canNudge, faultMessage, monthTotals, monthlyReportMessage, nudgeMessage,
  reportMonthDue, serviceDue, serviceMessage, serviceStage, unreadRecipients,
} from './alerts'

const m = (id: string, full_name: string, birth_month: number | null, birth_day: number | null) => ({ id, full_name, birth_month, birth_day })

describe('birthdays', () => {
  const team = [m('a', 'Ada Obi', 11, 12), m('b', 'Bayo Ade', 2, 29), m('c', 'Chi Eze', null, null), m('d', 'Dayo Uba', 11, 13)]

  it("finds today's birthdays in Lagos time (23:30 UTC is already tomorrow)", () => {
    expect(birthdaysToday(team, new Date('2026-11-12T10:00:00Z')).map((x) => x.id)).toEqual(['a'])
    expect(birthdaysToday(team, new Date('2026-11-12T23:30:00Z')).map((x) => x.id)).toEqual(['d'])
  })
  it('celebrates 29 February on 28 February outside leap years, and on the 29th in them', () => {
    expect(birthdaysToday(team, new Date('2027-02-28T10:00:00Z')).map((x) => x.id)).toEqual(['b'])
    expect(birthdaysToday(team, new Date('2028-02-28T10:00:00Z'))).toEqual([])
    expect(birthdaysToday(team, new Date('2028-02-29T10:00:00Z')).map((x) => x.id)).toEqual(['b'])
  })
  it('goes out from 07:00 Lagos', () => {
    expect(birthdayTime(new Date('2026-11-12T05:59:00Z'))).toBe(false) // 06:59 Lagos
    expect(birthdayTime(new Date('2026-11-12T06:00:00Z'))).toBe(true)
  })
  it('wishes the celebrant and tells everyone else', () => {
    expect(birthdayMessage({ full_name: 'Ada Obi' }, true).title).toBe('Happy birthday, Ada! 🎉')
    expect(birthdayMessage({ full_name: 'Ada Obi' }, false)).toEqual({ title: "It's Ada's birthday 🎂", body: 'Wish Ada Obi a happy birthday today!' })
  })
})

const run = (id: string, started_at: string, stopped_at: string | null): GeneratorRun =>
  ({ id, client_id: id, started_at, stopped_at, started_by: 'x', stopped_by: null, notes: null, created_at: started_at })
const maint = (id: string, done_at: string, kind: Maintenance['kind'], cost: number): Maintenance =>
  ({ id, client_id: id, done_at, kind, cost_naira: cost, notes: null, created_by: 'x', created_at: done_at })

describe('generator service', () => {
  const runs = [
    run('r1', '2026-10-01T10:00:00Z', '2026-10-01T15:00:00Z'), // before the service: not counted
    run('r2', '2026-10-05T09:00:00Z', '2026-10-05T12:00:00Z'), // straddles the service at 10:00
    run('r3', '2026-10-20T16:00:00Z', null), // still running
  ]
  const service = maint('s1', '2026-10-05T10:00:00Z', 'servicing', 20000)
  const now = new Date('2026-10-21T00:00:00Z')

  it('counts exactly like the Power screen', () => {
    const screen = serviceStatus(runs, [service, maint('rep', '2026-10-10T00:00:00Z', 'repair', 5000)], 100, now)
    const server = serviceDue(runs, { id: 's1', done_at: service.done_at }, 100, now)
    expect(server).toEqual({ hoursSince: screen.hoursSince, dueIn: screen.dueIn, overdue: screen.overdue })
    expect(server.hoursSince).toBe(10) // 2 h of r2 + 8 h of r3
  })
  it('counts everything before the first service', () => {
    expect(serviceDue(runs, null, 100, now).hoursSince).toBe(serviceStatus(runs, [], 100, now).hoursSince)
  })
  it('warns at 10 hours to go, then when overdue', () => {
    expect(serviceStage(10.1)).toBeNull()
    expect(serviceStage(10)).toBe('soon')
    expect(serviceStage(0)).toBe('soon')
    expect(serviceStage(-0.1)).toBe('overdue')
    expect(serviceMessage('soon', 7.5).body).toContain('About 7.5 running hours left')
    expect(serviceMessage('overdue', -3.25).body).toContain('3.3 hours past')
  })
})

describe('monthly report', () => {
  it('is due on the 1st from 08:00 Lagos, for the month just ended', () => {
    expect(reportMonthDue(new Date('2026-12-01T06:59:00Z'))).toBeNull() // 07:59 Lagos
    expect(reportMonthDue(new Date('2026-12-01T07:00:00Z'))).toEqual({ year: 2026, month: 11, key: '2026-11' })
    expect(reportMonthDue(new Date('2027-01-01T12:00:00Z'))).toEqual({ year: 2026, month: 12, key: '2026-12' })
    expect(reportMonthDue(new Date('2026-12-02T09:00:00Z'))).toBeNull()
    // 23:30 UTC on 30 Nov is already 1 Dec 00:30 in Lagos: too early
    expect(reportMonthDue(new Date('2026-11-30T23:30:00Z'))).toBeNull()
  })

  it('adds up the month exactly like the Power screen', () => {
    const log: PowerLog = {
      runs: [run('r1', '2026-10-31T22:00:00Z', '2026-11-01T02:00:00Z'), run('r2', '2026-11-10T17:00:00Z', '2026-11-10T20:30:00Z'), run('r3', '2026-11-30T22:00:00Z', '2026-12-01T01:00:00Z')],
      fuel: [
        { id: 'f1', client_id: 'f1', purchased_at: '2026-11-03T10:00:00Z', litres: 25, cost_naira: 25000, bought_by: 'x', receipt_path: null, created_by: 'x', created_at: '' },
        { id: 'f2', client_id: 'f2', purchased_at: '2026-10-31T23:30:00Z', litres: 10.5, cost_naira: 10500.5, bought_by: 'x', receipt_path: null, created_by: 'x', created_at: '' },
      ],
      maintenance: [maint('m1', '2026-11-20T10:00:00Z', 'repair', 7000), maint('m2', '2026-12-01T00:30:00Z', 'oil_change', 9000)],
    }
    const now = new Date('2026-12-01T09:00:00Z')
    const screen = monthSummary(log, 2026, 11, now)
    // the database returns numerics as strings
    const fuelAsStrings = log.fuel.map((f) => ({ ...f, litres: String(f.litres), cost_naira: String(f.cost_naira) }))
    expect(monthTotals(log.runs, fuelAsStrings, log.maintenance, 2026, 11, now)).toEqual(screen)
    expect(screen.litres).toBe(35.5) // f2 is 1 Nov 00:30 in Lagos
  })

  it('reads well as a push', () => {
    const msg = monthlyReportMessage({ runHours: 42.5, runCount: 12, litres: 120, fuelCost: 96000, maintenanceCost: 15000, totalCost: 111000 }, 2026, 11)
    expect(msg.title).toBe('Power report · November 2026')
    expect(msg.body).toBe('Generator 42.5 h over 12 runs · Fuel 120 L (₦96,000) · Maintenance ₦15,000 · Total ₦111,000. Open Power → Report to share the PDF.')
  })
})

describe('read-receipt nudges and faults', () => {
  it('nudges only those who have not read it, at most once an hour', () => {
    expect(unreadRecipients(['a', 'b', 'c'], ['b'])).toEqual(['a', 'c'])
    const now = new Date('2026-11-11T12:00:00Z')
    expect(canNudge(null, now)).toBe(true)
    expect(canNudge('2026-11-11T11:01:00Z', now)).toBe(false)
    expect(canNudge('2026-11-11T11:00:00Z', now)).toBe(true)
    expect(nudgeMessage('Rehearsal Friday').title).toBe('Please read: Rehearsal Friday')
  })
  it('tells admins what broke and who reported it', () => {
    expect(faultMessage('Obi Okafor', 'Channel 3 dead', 'Mixer')).toEqual({
      title: 'Fault reported: Channel 3 dead',
      body: 'Obi reported a problem with Mixer. Open OC-HUB → Equipment to see it.',
    })
    expect(faultMessage('Obi', 'Bulb gone', null).body).toBe('Obi reported a problem. Open OC-HUB → Equipment to see it.')
  })
})
