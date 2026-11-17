// Bio-data: department, date of birth, and where the member stays (lodge/street + which gate it's near).
import type { Member } from './types'

export type Gate = 'south' | 'north' | 'west'
export const GATES: Gate[] = ['south', 'north', 'west']
export const GATE_LABELS: Record<Gate, string> = { south: 'South gate', north: 'North gate', west: 'West gate' }

export interface BiodataValues {
  department: string
  /** "YYYY-MM-DD" from a date input */
  dob: string
  lodge: string
  gate: string
}

export type BiodataErrors = Partial<Record<keyof BiodataValues, string>>

// the database accepts births from 1950 through 2014
const DOB_MIN = '1950-01-02'
const DOB_MAX = '2014-12-31'

export function biodataProblems(v: BiodataValues): BiodataErrors {
  const errors: BiodataErrors = {}
  const department = v.department.trim()
  if (department.length < 2) errors.department = 'Enter your department.'
  else if (department.length > 80) errors.department = 'Keep it under 80 characters.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.dob) || Number.isNaN(Date.parse(v.dob))) errors.dob = 'Enter your date of birth.'
  else if (v.dob < DOB_MIN || v.dob > DOB_MAX) errors.dob = 'Check the year of your date of birth.'
  const lodge = v.lodge.trim()
  if (lodge.length < 2) errors.lodge = 'Enter your lodge or where you stay.'
  else if (lodge.length > 80) errors.lodge = 'Keep it under 80 characters.'
  if (!GATES.includes(v.gate as Gate)) errors.gate = 'Choose the gate you stay near.'
  return errors
}

export function biodataComplete(m: Pick<Member, 'department' | 'dob' | 'lodge' | 'gate'> | null | undefined): boolean {
  return !!m && !!m.department && !!m.dob && !!m.lodge && !!m.gate
}

/** "14 February 2003" */
export function dobLabel(dob: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${dob}T12:00:00Z`))
}

/** "Grace Lodge · South gate" */
export function locationLabel(m: Pick<Member, 'lodge' | 'gate'>): string {
  return [m.lodge, m.gate ? GATE_LABELS[m.gate] : null].filter(Boolean).join(' · ')
}
