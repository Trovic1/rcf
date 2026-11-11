import { normalizeNigerianPhone } from '../../lib/phone'
import { birthdayProblem } from '../../lib/birthday'
import { FIXED_UNIT_LEVEL, LEVELS, UNITS, type Level, type Unit } from '../../lib/types'

export interface SignUpValues {
  fullName: string
  phone: string
  unit: string
  level: string
  password: string
  confirm: string
  /** Optional birthday: both empty, or a real day and month. */
  birthMonth?: string
  birthDay?: string
}

export interface SignUpInput {
  fullName: string
  phone: string
  unit: Unit | null
  level: Level
  password: string
  birthMonth: number | null
  birthDay: number | null
}

export function validateSignUp(v: SignUpValues) {
  const errors: Partial<Record<keyof SignUpValues, string>> = {}
  const fullName = v.fullName.trim().replace(/\s+/g, ' ')
  const phone = normalizeNigerianPhone(v.phone)
  const level = Number(v.level)

  if (fullName.length < 2 || fullName.length > 80) errors.fullName = 'Enter your full name.'
  if (!phone) errors.phone = 'Enter a valid Nigerian phone number, e.g. 0803 123 4567.'
  const needsUnit = level === FIXED_UNIT_LEVEL
  if (needsUnit && !UNITS.includes(v.unit as Unit)) errors.unit = 'Choose your unit.'
  if (!LEVELS.includes(level as Level)) errors.level = 'Choose your level.'
  if (v.password.length < 8) errors.password = 'Password must be at least 8 characters.'
  if (v.confirm !== v.password) errors.confirm = 'Passwords do not match.'
  const birthday = birthdayProblem(v.birthMonth, v.birthDay)
  if (birthday) errors.birthMonth = birthday
  const hasBirthday = !!v.birthMonth && !!v.birthDay

  const values: SignUpInput | null =
    Object.keys(errors).length === 0
      ? {
          fullName, phone: phone!, unit: needsUnit ? (v.unit as Unit) : null, level: level as Level, password: v.password,
          birthMonth: hasBirthday ? Number(v.birthMonth) : null, birthDay: hasBirthday ? Number(v.birthDay) : null,
        }
      : null
  return { values, errors }
}
