import { fetchOnPowerDuty } from './api'

const db = vi.hoisted(() => ({ result: { data: [] as unknown, error: null as unknown } }))
vi.mock('../../lib/supabase', () => ({
  supabase: { from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ eq: async () => db.result }) }) }) }) },
}))

beforeEach(() => localStorage.clear())
const offline = { data: null, error: { message: 'TypeError: Failed to fetch' } }

test("this week's Power duty is remembered for when there's no signal", async () => {
  db.result = { data: [{ member_id: 'm1' }], error: null }
  expect(await fetchOnPowerDuty('m1')).toBe(true)
  db.result = offline
  expect(await fetchOnPowerDuty('m1')).toBe(true)
})

test('with nothing remembered for this member, no signal still fails', async () => {
  db.result = { data: [{ member_id: 'm1' }], error: null }
  await fetchOnPowerDuty('m1')
  db.result = offline
  await expect(fetchOnPowerDuty('m2')).rejects.toBeTruthy()
})

test('executives log power like any admin', async () => {
  const { canLogPower } = await import('./api')
  expect(canLogPower({ role: 'executive', unit: null, status: 'approved' })).toBe(true)
  expect(canLogPower({ role: 'organizer', unit: null, status: 'approved' })).toBe(false)
})
