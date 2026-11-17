import type { Level, Unit } from '../../lib/types'
import { northgateWarnings, pickNorthgate, rosterWhatsapp, shuffleWeek } from './shuffle'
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

  it('places the five events: Sunday, Monday, Wednesday, Friday meeting and Saturday setup, in Lagos time', () => {
    const events = weekEvents('2026-10-04', { sunday_service_time: '06:40:00', weekday_service_time: '18:00:00', meeting_time: '17:00:00', setup_time: '15:00' }, '16:30')
    expect(events).toEqual([
      { kind: 'sunday_service', starts_at: '2026-10-04T05:40:00.000Z' },
      { kind: 'monday_service', starts_at: '2026-10-05T17:00:00.000Z' },
      { kind: 'wednesday_service', starts_at: '2026-10-07T17:00:00.000Z' },
      { kind: 'unit_meeting', starts_at: '2026-10-09T15:30:00.000Z' },
      { kind: 'setup', starts_at: '2026-10-10T14:00:00.000Z' },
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
  const levels: Record<string, Level> = { a: 500, b: 300, c: 200, d: 100, e: 300, f: 500 }
  const names = { a: 'Ade', b: 'Bola', c: 'Chi', d: 'Dayo', e: 'Efe', f: 'Femi' }
  const pick = (...ids: string[]) => ids.map((id) => ({ member_id: id, northgate: true }))

  it('is quiet for a good team, including two from the same level', () => {
    expect(northgateWarnings(pick('a', 'b', 'c'), levels, names)).toEqual([])
    expect(northgateWarnings(pick('a', 'b', 'e'), levels, names)).toEqual([])
  })
  it('flags too many, no 500L, two 500L, and 100L', () => {
    expect(northgateWarnings(pick('b', 'c', 'd', 'e'), levels, names)).toEqual([
      'Northgate takes 3 people.',
      'No 500L picked for Northgate.',
      'Dayo is 100L.',
    ])
    expect(northgateWarnings(pick('a', 'f', 'b'), levels, names)).toEqual(['Northgate takes one 500L.'])
  })
})

describe('pickNorthgate', () => {
  const pool = [
    m('a1', 500), m('a2', 500), m('a3', 500),
    m('b1', 400, 'sound'), m('b2', 400, 'stage'), m('b3', 400, 'power'),
    m('c1', 300), m('c2', 300), m('c3', 300),
    m('d1', 200), m('d2', 200),
    m('e1', 100), m('e2', 100),
  ]
  const level = (id: string) => pool.find((p) => p.id === id)!.level

  it('picks 3: exactly one 500L and two from 200-400L, never 100L', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const team = pickNorthgate(pool, {}, seeded(seed))
      expect(team).toHaveLength(3)
      expect(new Set(team).size).toBe(3)
      expect(team.filter((id) => level(id) === 500)).toHaveLength(1)
      expect(team.some((id) => level(id) === 100)).toBe(false)
    }
  })

  it('without a 500L, takes three from 200-400L', () => {
    const team = pickNorthgate(pool.filter((p) => p.level !== 500), {}, seeded(2))
    expect(team).toHaveLength(3)
    expect(team.every((id) => [200, 300, 400].includes(level(id)))).toBe(true)
  })

  it('is random: different seeds give different teams', () => {
    const teams = new Set(Array.from({ length: 30 }, (_, i) => pickNorthgate(pool, {}, seeded(i + 1)).sort().join()))
    expect(teams.size).toBeGreaterThan(5)
  })

  it('gives everyone a turn before anyone goes twice', () => {
    const counts: Record<string, number> = {}
    const rng = seeded(7)
    // 3 seniors (one a week) and 8 others (two a week): within 4 weeks every other member has gone once
    for (let week = 0; week < 4; week++) for (const id of pickNorthgate(pool, counts, rng)) counts[id] = (counts[id] ?? 0) + 1
    for (const p of pool.filter((x) => x.level !== 100 && x.level !== 500)) expect(counts[p.id] ?? 0).toBeGreaterThanOrEqual(1)
    for (const p of pool.filter((x) => x.level === 500)) expect(counts[p.id] ?? 0).toBeGreaterThanOrEqual(1)
    expect(Math.max(...Object.values(counts))).toBeLessThanOrEqual(2)
  })

  it('prefers whoever has gone least', () => {
    const counts = { a1: 3, a2: 3, a3: 0, b1: 5, b2: 5, b3: 5, c1: 5, c2: 0, c3: 5, d1: 0, d2: 5 }
    const team = pickNorthgate(pool, counts, seeded(3))
    expect(team).toEqual(expect.arrayContaining(['a3', 'c2', 'd1']))
  })

  it('copes with a small pool', () => {
    expect(pickNorthgate([m('a1', 500), m('e1', 100)], {}, seeded(1))).toEqual(['a1'])
    expect(pickNorthgate([m('c1', 300), m('c2', 300), m('c3', 300)], {}, seeded(1))).toHaveLength(3) // same level is fine now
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
  const events: RosterEvent[] = weekEvents('2026-10-04', { sunday_service_time: '06:40', weekday_service_time: '18:00', meeting_time: '17:00', setup_time: '15:00' }, '17:00')
    .map((e, i) => ({ ...e, id: String(i), week_start: '2026-10-04' }))
  const text = rosterWhatsapp('2026-10-04', assignments, { a: 'Ada', b: 'Bayo', c: 'Chidi', d: 'Dami', e: 'Emeka' }, events)
  expect(text).toBe([
    '📋 *OC-HUB roster · Sun 4 – Wed 7 Oct*',
    'Sun 06:40 · Mon 18:00 · Wed 18:00 · Unit meeting Fri 17:00 · Setup Sat 15:00',
    '',
    '🔊 *Sound:* Ada, Bayo',
    '🎤 *Stage:* —',
    '🎥 *Multimedia:* —',
    '⚡ *Power:* Chidi (Mon, Wed)',
    '',
    '⛪ *Northgate (Sunday):* Chidi, Dami',
  ].join('\n'))
})

test('rosterWhatsapp lists special services, and Northgate people serve in their unit on those days', () => {
  const assignments: Assignment[] = [
    { week_start: '2026-11-08', member_id: 'a', unit: 'sound', northgate: false },
    { week_start: '2026-11-08', member_id: 'c', unit: 'power', northgate: true },
  ]
  const events: RosterEvent[] = [
    ...weekEvents('2026-11-08', { sunday_service_time: '06:40', weekday_service_time: '18:00', meeting_time: '17:00', setup_time: '15:00' }, '17:00')
      .map((e, i) => ({ ...e, id: String(i), week_start: '2026-11-08' })),
    { id: 'tg', week_start: '2026-11-08', kind: 'special_service', starts_at: '2026-11-10T17:00:00Z', title: 'Thanksgiving Service' },
  ]
  const text = rosterWhatsapp('2026-11-08', assignments, { a: 'Ada', c: 'Chidi' }, events)
  expect(text).toContain('✨ *Thanksgiving Service:* Tue 18:00 (same units)')
  expect(text).toContain('⚡ *Power:* Chidi (Mon, Tue, Wed)')
})

test('rosterWhatsapp leaves out a service or meeting removed this week', () => {
  const events: RosterEvent[] = weekEvents('2026-11-08', { sunday_service_time: '06:40', weekday_service_time: '18:00', meeting_time: '17:00', setup_time: '15:00' }, '17:00')
    .map((e, i) => ({ ...e, id: String(i), week_start: '2026-11-08' }))
    .filter((e) => e.kind !== 'unit_meeting' && e.kind !== 'monday_service' && e.kind !== 'setup')
  const text = rosterWhatsapp('2026-11-08', [], {}, events)
  expect(text.split('\n')[1]).toBe('Sun 06:40 · Wed 18:00')
})
