import { validateSignUp } from './validation'

const good = {
  fullName: '  Ada Obi ', phone: '0803 123 4567', unit: 'sound', level: '400',
  password: 'secret123', confirm: 'secret123',
  department: ' Computer Science ', dob: '2003-02-14', lodge: ' Grace Lodge ', gate: 'south',
}

test('valid 400L input is normalized with its unit', () => {
  const { values, errors } = validateSignUp(good)
  expect(errors).toEqual({})
  expect(values).toEqual({
    fullName: 'Ada Obi', phone: '+2348031234567', unit: 'sound', level: 400, password: 'secret123',
    department: 'Computer Science', dob: '2003-02-14', lodge: 'Grace Lodge', gate: 'south',
  })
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
  expect(Object.keys(errors).sort()).toEqual(['confirm', 'department', 'dob', 'fullName', 'gate', 'level', 'lodge', 'password', 'phone'])
})

test('bio-data is required: department, date of birth, location and gate', () => {
  const { values, errors } = validateSignUp({ ...good, department: '', dob: '', lodge: ' ', gate: '' })
  expect(values).toBeNull()
  expect(errors).toEqual({
    department: 'Enter your department.', dob: 'Enter your date of birth.',
    lodge: 'Enter your lodge or where you stay.', gate: 'Choose the gate you stay near.',
  })
  expect(validateSignUp({ ...good, gate: 'east' }).errors.gate).toBe('Choose the gate you stay near.')
  expect(validateSignUp({ ...good, dob: '2020-01-01' }).errors.dob).toBe('Check the year of your date of birth.')
})
