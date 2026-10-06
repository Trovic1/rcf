import { gateFor } from './gate'

const base = { loading: false, hasSession: true, error: false, member: { status: 'approved' as const } }

test('loading wins over everything', () => {
  expect(gateFor({ ...base, loading: true })).toBe('loading')
})
test('no session means signed out, even if a stale member is held', () => {
  expect(gateFor({ ...base, hasSession: false })).toBe('signed-out')
})
test('a failed profile fetch shows the error/retry gate', () => {
  expect(gateFor({ ...base, error: true, member: null })).toBe('error')
})
test('session with no member row', () => {
  expect(gateFor({ ...base, member: null })).toBe('no-profile')
})
test.each(['pending', 'deactivated', 'approved'] as const)('status %s maps to its gate', (status) => {
  expect(gateFor({ ...base, member: { status } })).toBe(status)
})
