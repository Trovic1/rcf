import { birthdaysToday } from '../../supabase/functions/_shared/alerts'
import { birthdayLabel, birthdayProblem, upcomingBirthdays } from './birthday'

const m = (id: string, birth_month: number | null, birth_day: number | null) => ({ id, full_name: `Member ${id}`, birth_month, birth_day })

test('a birthday is optional, but must be a real day', () => {
  expect(birthdayProblem('', '')).toBeNull()
  expect(birthdayProblem(null, null)).toBeNull()
  expect(birthdayProblem('2', '29')).toBeNull()
  expect(birthdayProblem('2', '30')).toBe("February doesn't have a day 30.")
  expect(birthdayProblem('4', '31')).toBe("April doesn't have a day 31.")
  expect(birthdayProblem('5', '')).toBe('Pick both the day and the month, or leave both empty.')
  expect(birthdayLabel(11, 12)).toBe('12 November')
})

test('upcoming birthdays: today first, then the next 7 days, across the new year', () => {
  const team = [m('a', 12, 30), m('b', 1, 2), m('c', 1, 10), m('d', null, null), m('e', 12, 28)]
  const now = new Date('2026-12-28T10:00:00Z')
  expect(upcomingBirthdays(team, now).map((x) => [x.member.id, x.inDays])).toEqual([['e', 0], ['a', 2], ['b', 5]])
})

test('29 February shows on 28 February outside leap years, like the push', () => {
  const team = [m('leap', 2, 29)]
  const now = new Date('2027-02-28T10:00:00Z')
  expect(upcomingBirthdays(team, now)[0]).toMatchObject({ inDays: 0 })
  expect(birthdaysToday(team, now).map((x) => x.id)).toEqual(['leap'])
})

test("Lagos midnight: 23:30 UTC on the 11th is already the 12th", () => {
  expect(upcomingBirthdays([m('a', 11, 12)], new Date('2026-11-11T23:30:00Z'))[0].inDays).toBe(0)
})
