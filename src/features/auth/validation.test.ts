import { validateSignUp } from './validation'

const good = {
  fullName: '  Ada Obi ', phone: '0803 123 4567', unit: 'sound', level: '200',
  password: 'secret123', confirm: 'secret123',
}

test('valid input is normalized', () => {
  const { values, errors } = validateSignUp(good)
  expect(errors).toEqual({})
  expect(values).toEqual({ fullName: 'Ada Obi', phone: '+2348031234567', unit: 'sound', level: 200, password: 'secret123' })
})

test('reports every problem at once', () => {
  const { values, errors } = validateSignUp({ fullName: 'A', phone: '123', unit: '', level: '', password: 'short', confirm: 'other' })
  expect(values).toBeNull()
  expect(Object.keys(errors).sort()).toEqual(['confirm', 'fullName', 'level', 'password', 'phone', 'unit'])
})
