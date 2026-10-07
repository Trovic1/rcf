import { validateSignUp } from './validation'

const good = {
  fullName: '  Ada Obi ', phone: '0803 123 4567', unit: 'sound', level: '400',
  password: 'secret123', confirm: 'secret123',
}

test('valid 400L input is normalized with its unit', () => {
  const { values, errors } = validateSignUp(good)
  expect(errors).toEqual({})
  expect(values).toEqual({ fullName: 'Ada Obi', phone: '+2348031234567', unit: 'sound', level: 400, password: 'secret123' })
})

test('400L must choose a unit', () => {
  const { values, errors } = validateSignUp({ ...good, unit: '' })
  expect(values).toBeNull()
  expect(errors.unit).toBe('Choose your unit.')
})

test.each(['100', '200', '300', '500'])('%sL needs no unit, and a stale choice is dropped', (level) => {
  const { values, errors } = validateSignUp({ ...good, level, unit: 'stage' })
  expect(errors).toEqual({})
  expect(values?.unit).toBeNull()
  expect(values?.level).toBe(Number(level))
})

test('reports every problem at once', () => {
  const { values, errors } = validateSignUp({ fullName: 'A', phone: '123', unit: '', level: '', password: 'short', confirm: 'other' })
  expect(values).toBeNull()
  expect(Object.keys(errors).sort()).toEqual(['confirm', 'fullName', 'level', 'password', 'phone'])
})
