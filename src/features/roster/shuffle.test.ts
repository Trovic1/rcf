import type { Level, Unit } from '../../lib/types'
import { northgateWarnings, rosterWhatsapp, shuffleWeek } from './shuffle'
import type { Assignment, RosterEvent } from './types'
import { addDays, weekEvents, weekLabel, weekStartFor } from './weeks'

/** Small deterministic RNG so tests are repeatable. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31
    return seed / 2 ** 31
  }
}

const m = (id: string, level: Level, unit: Unit | null = null) => ({ id, level, unit })

describe('weeks', () => {
  it('finds the Sunday that starts the Lagos week', () => {
    expect(weekStartFor(new Date('2026-10-07T12:00:00Z'))).toBe('2026-10-04') // Wednesday -> previous Sunday
    expect(weekStartFor(new Date('2026-10-04T05:00:00Z'))).toBe('2026-10-04') // Sunday morning
    expect(weekStartFor(new Date('2026-10-03T23:30:00Z'))).toBe('2026-10-04') // Saturday 23:30 UTC is already Sunday in Lagos
  })

  it('adds days across month ends', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01')
  })

  it('places the four events on Sunday, Monday, Wednesday and Friday in Lagos time', () => {
    const events = weekEvents('2026-10-04', { sunday_service_time: '06:40:00', weekday_service_time: '18:00:00', meeting_time: '17:00:00' }, '16:30')
    expect(events).toEqual([
      { kind: 'sunday_service', starts_at: '2026-10-04T05:40:00.000Z' },
      { kind: 'monday_service', starts_at: '2026-10-05T17:00:00.000Z' },
      { kind: 'wednesday_service', starts_at: '2026-10-07T17:00:00.000Z' },
      { kind: 'unit_meeting', starts_at: '2026-10-09T15:30:00.000Z' },
    ])
  })

  it('labels a week', () => {
    expect(weekLabel('2026-10-04')).toBe('Sun 4 – Wed 7 Oct')
    expect(weekLabel('2026-11-29')).toBe('Sun 29 Nov – Wed 2 Dec')
  })
})

describe('shuffleWeek', () => {
  const members = [
    m('fixed-sound', 400, 'sound'), m('fixed-power', 400, 'power'),
    m('senior', 500),
    ...Array.from({ length: 10 }, (_, i) => m(`r${i}`, ([200, 300] as Level[])[i % 2])),
  ]

  it('keeps 400L in their unit and leaves 500L free', () => {
    const out = shuffleWeek(members, [], seeded(1))
    expect(out.find((a) => a.member_id === 'fixed-sound')?.unit).toBe('sound')
    expect(out.find((a) => a.member_id === 'fixed-power')?.unit).toBe('power')
    expect(out.find((a) => a.member_id === 'senior')?.unit).toBeNull()
    expect(out).toHaveLength(members.length)
    expect(out.every((a) => a.northgate === false)).toBe(true)
  })

  it('spreads everyone evenly across the four units', () => {
    const out = shuffleWeek(members, [], seeded(2))
    const counts = ['sound', 'stage', 'multimedia', 'power'].map((u) => out.filter((a) => a.unit === u).length)
    // 2 fixed + 10 rotating = 12 people over 4 units
    expect(counts).toEqual([3, 3, 3, 3])
  })

  it('never gives a rotating member the same unit as last week', () => {
    const lastWeek: Assignment[] = shuffleWeek(members, [], seeded(3)).map((a) => ({ ...a, week_start: '2026-09-27' }))
    for (let seed = 10; seed < 30; seed++) {
      const out = shuffleWeek(members, lastWeek, seeded(seed))
      for (const a of out.filter((x) => x.member_id.startsWith('r'))) {
        expect(a.unit).not.toBe(lastWeek.find((p) => p.member_id === a.member_id)?.unit)
      }
    }
  })
})

describe('northgateWarnings', () => {
  const levels: Record<string, Level> = { a: 500, b: 300, c: 200, d: 100, e: 300 }
  const names = { a: 'Ade', b: 'Bola', c: 'Chi', d: 'Dayo', e: 'Efe' }
  const pick = (...ids: string[]) => ids.map((id) => ({ member_id: id, northgate: true }))

  it('is quiet for a good team', () => {
    expect(northgateWarnings(pick('a', 'b', 'c'), levels, names)).toEqual([])
  })
  it('flags too many, no 500L, and 100L', () => {
    expect(northgateWarnings(pick('b', 'c', 'd', 'e', 'b'), levels, names)).toEqual([
      'Northgate takes at most 4 people.',
      'No 500L picked for Northgate.',
      'Dayo is 100L.',
    ])
  })
})

test('rosterWhatsapp lists units, Northgate and times', () => {
  const assignments: Assignment[] = [
    { week_start: '2026-10-04', member_id: 'a', unit: 'sound', northgate: false },
    { week_start: '2026-10-04', member_id: 'b', unit: 'sound', northgate: false },
    { week_start: '2026-10-04', member_id: 'c', unit: 'power', northgate: true },
    { week_start: '2026-10-04', member_id: 'd', unit: null, northgate: true },
    { week_start: '2026-10-04', member_id: 'e', unit: null, northgate: false },
  ]
  const events: RosterEvent[] = weekEvents('2026-10-04', { sunday_service_time: '06:40', weekday_service_time: '18:00', meeting_time: '17:00' }, '17:00')
    .map((e, i) => ({ ...e, id: String(i), week_start: '2026-10-04' }))
  const text = rosterWhatsapp('2026-10-04', assignments, { a: 'Ada', b: 'Bayo', c: 'Chidi', d: 'Dami', e: 'Emeka' }, events)
  expect(text).toBe([
    '📋 *RCF Media roster · Sun 4 – Wed 7 Oct*',
    'Sun 06:40 · Mon 18:00 · Wed 18:00 · Unit meeting Fri 17:00',
    '',
    '🔊 *Sound:* Ada, Bayo',
    '🎤 *Stage:* —',
    '🎥 *Multimedia:* —',
    '⚡ *Power:* Chidi (Mon, Wed)',
    '',
    '⛪ *Northgate (Sunday):* Chidi, Dami',
  ].join('\n'))
})
