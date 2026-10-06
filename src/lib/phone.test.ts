import { formatPhone, normalizeNigerianPhone, phoneToAuthEmail } from './phone'

describe('normalizeNigerianPhone', () => {
  it.each([
    ['08031234567', '+2348031234567'],
    ['0803 123 4567', '+2348031234567'],
    ['0803-123-4567', '+2348031234567'],
    ['+2348031234567', '+2348031234567'],
    ['+234 803 123 4567', '+2348031234567'],
    ['2348031234567', '+2348031234567'],
    ['07061234567', '+2347061234567'],
    ['09121234567', '+2349121234567'],
  ])('normalizes %s', (input, expected) => {
    expect(normalizeNigerianPhone(input)).toBe(expected)
  })

  it.each(['', '0803123456', '080312345678', '01234567890', '+44 7911 123456', 'abc', '0803123456a'])(
    'rejects %s',
    (input) => {
      expect(normalizeNigerianPhone(input)).toBeNull()
    },
  )
})

test('phoneToAuthEmail drops the plus sign', () => {
  expect(phoneToAuthEmail('+2348031234567')).toBe('2348031234567@phone.rcfmedia.app')
})

test('formatPhone shows local format', () => {
  expect(formatPhone('+2348031234567')).toBe('0803 123 4567')
})
