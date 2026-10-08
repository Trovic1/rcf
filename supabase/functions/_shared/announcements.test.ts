import { announcementPush, announcementRecipients } from './announcements'

const members = [
  { id: 'fixedSound', unit: 'sound' as const },
  { id: 'fixedStage', unit: 'stage' as const },
  { id: 'rotating', unit: null },
  { id: 'senior', unit: null },
]
const assignments = [
  { member_id: 'rotating', unit: 'sound' as const },
  { member_id: 'senior', unit: null },
]

test('everyone gets an announcement with no units', () => {
  expect(announcementRecipients(members, assignments, null)).toEqual(['fixedSound', 'fixedStage', 'rotating', 'senior'])
})

test('a unit announcement reaches its 400L and whoever is in it this week', () => {
  expect(announcementRecipients(members, assignments, ['sound'])).toEqual(['fixedSound', 'rotating'])
})

test('several units combine without duplicates', () => {
  expect(announcementRecipients(members, assignments, ['sound', 'stage'])).toEqual(['fixedSound', 'fixedStage', 'rotating'])
})

test('push text keeps long messages short', () => {
  const push = announcementPush('Rehearsal moved', 'x'.repeat(300))
  expect(push.title).toBe('📢 Rehearsal moved')
  expect(push.body).toHaveLength(180)
  expect(push.body.endsWith('…')).toBe(true)
  expect(announcementPush('Hi', 'Short').body).toBe('Short')
})
