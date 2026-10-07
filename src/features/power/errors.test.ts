import { classifyPowerError } from './errors'

test('no response at all is a network problem', () => {
  expect(classifyPowerError({ message: 'TypeError: Failed to fetch' }).kind).toBe('network')
})

test('a repeated client id is a duplicate', () => {
  const e = classifyPowerError({ code: '23505', message: 'duplicate key value violates unique constraint "fuel_purchases_client_id_key"' })
  expect(e.kind).toBe('duplicate')
})

test('a second open run is rejected with a clear message', () => {
  const e = classifyPowerError({ code: '23505', message: 'duplicate key value violates unique constraint "generator_runs_one_open"' })
  expect(e.kind).toBe('rejected')
  expect(e.message).toBe('The generator is already running.')
})

test('a permission failure says who can log', () => {
  const e = classifyPowerError({ code: '42501', message: 'new row violates row-level security policy for table "fuel_purchases"' })
  expect(e.kind).toBe('rejected')
  expect(e.message).toBe('Only admins and the Power unit can log power entries.')
})

test('other errors pass their message through', () => {
  expect(classifyPowerError({ code: '23514', message: 'check failed' }).message).toBe('check failed')
})
