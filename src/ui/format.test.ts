import { elapsed, fromLagosInput, lagosDayKey, lagosTime, lagosYearMonth, toLagosInput } from './format'

test('Lagos wall time round-trips through datetime-local', () => {
  const d = new Date('2026-10-07T17:05:00Z')
  expect(toLagosInput(d)).toBe('2026-10-07T18:05')
  expect(fromLagosInput('2026-10-07T18:05')).toBe('2026-10-07T17:05:00.000Z')
})

test('a late-night UTC time belongs to the next Lagos day', () => {
  expect(lagosDayKey('2026-10-07T23:30:00Z')).toBe('2026-10-08')
  expect(lagosTime('2026-10-07T23:30:00Z')).toBe('00:30')
  expect(lagosYearMonth(new Date('2026-10-31T23:30:00Z'))).toEqual({ year: 2026, month: 11 })
})

test('elapsed shows hours and minutes', () => {
  expect(elapsed(125 * 60_000)).toBe('2:05')
  expect(elapsed(-5)).toBe('0:00')
})
