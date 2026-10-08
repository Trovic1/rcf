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

test('server hiccups and expired sessions are retried later, not thrown away', () => {
  expect(classifyPowerError({ code: 'PGRST301', message: 'JWT expired' }).kind).toBe('network')
  expect(classifyPowerError({ message: '<html>502 Bad Gateway</html>' }).kind).toBe('network')
  expect(classifyPowerError({ code: '57014', message: 'canceling statement due to statement timeout' }).kind).toBe('network')
})

test('a rule the database refuses is reported with its message', () => {
  expect(classifyPowerError({ code: 'P0001', message: 'You can only stop someone else\'s run' })).toMatchObject({ kind: 'rejected', message: 'You can only stop someone else\'s run' })
  expect(classifyPowerError({ code: '23514', message: 'violates check constraint' }).kind).toBe('rejected')
})
