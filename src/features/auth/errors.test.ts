import { friendlyAuthError } from './errors'

test.each([
  ['User already registered', 'This phone number already has an account. Sign in instead.'],
  ['Invalid login credentials', 'Wrong phone number or password.'],
  ['Failed to fetch', 'Could not reach the server. Check your internet and try again.'],
  ['Database error saving new user', 'Could not create your profile. Check your details and try again.'],
])('maps "%s"', (raw, friendly) => {
  expect(friendlyAuthError(raw)).toBe(friendly)
})

test('passes unknown messages through', () => {
  expect(friendlyAuthError('Something odd')).toBe('Something odd')
})
