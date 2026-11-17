import { normalizeNigerianPhone } from '../../lib/phone'
import { biodataProblems, type Gate } from '../../lib/biodata'
import { FIXED_UNIT_LEVEL, LEVELS, UNITS, type Level, type Unit } from '../../lib/types'

export interface SignUpValues {
  fullName: string
  phone: string
  unit: string
  level: string
  password: string
  confirm: string
  /** Bio-data (required); the birthday comes from the date of birth. */
  department?: string
  dob?: string
  lodge?: string
  gate?: string
}

export interface SignUpInput {
  fullName: string
  phone: string
  unit: Unit | null
  level: Level
  password: string
  department: string
  dob: string
  lodge: string
  gate: Gate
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
  const bio = { department: v.department ?? '', dob: v.dob ?? '', lodge: v.lodge ?? '', gate: v.gate ?? '' }
  Object.assign(errors, biodataProblems(bio))

  const values: SignUpInput | null =
    Object.keys(errors).length === 0
      ? {
          fullName, phone: phone!, unit: needsUnit ? (v.unit as Unit) : null, level: level as Level, password: v.password,
          department: bio.department.trim(), dob: bio.dob, lodge: bio.lodge.trim(), gate: bio.gate as Gate,
        }
      : null
  return { values, errors }
}
