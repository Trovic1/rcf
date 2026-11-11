import { validateSignUp } from './validation'

const good = {
  fullName: '  Ada Obi ', phone: '0803 123 4567', unit: 'sound', level: '400',
  password: 'secret123', confirm: 'secret123',
}

test('valid 400L input is normalized with its unit', () => {
  const { values, errors } = validateSignUp(good)
  expect(errors).toEqual({})
  expect(values).toEqual({ fullName: 'Ada Obi', phone: '+2348031234567', unit: 'sound', level: 400, password: 'secret123', birthMonth: null, birthDay: null })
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

test('a birthday is optional; when given it must be a real date', () => {
  expect(validateSignUp({ ...good, birthMonth: '2', birthDay: '29' }).values).toMatchObject({ birthMonth: 2, birthDay: 29 })
  expect(validateSignUp({ ...good, birthMonth: '', birthDay: '' }).values).toMatchObject({ birthMonth: null, birthDay: null })
  const bad = validateSignUp({ ...good, birthMonth: '2', birthDay: '30' })
  expect(bad.values).toBeNull()
  expect(bad.errors.birthMonth).toBe("February doesn't have a day 30.")
  expect(validateSignUp({ ...good, birthMonth: '6', birthDay: '' }).errors.birthMonth).toBe('Pick both the day and the month, or leave both empty.')
})
