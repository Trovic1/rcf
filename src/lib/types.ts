export const UNITS = ['sound', 'stage', 'multimedia', 'power'] as const
export type Unit = (typeof UNITS)[number]

export const LEVELS = [100, 200, 300, 400, 500] as const
export type Level = (typeof LEVELS)[number]

export const ROLES = ['organizer', 'executive', 'admin'] as const
export type MemberRole = (typeof ROLES)[number]
export type MemberStatus = 'pending' | 'approved' | 'deactivated'

/** Every executive is an admin (not every admin is an executive): both get the admin tools. */
export function isAdmin(role: MemberRole | null | undefined): boolean {
  return role === 'admin' || role === 'executive'
}

export interface Member {
  id: string
  full_name: string
  phone: string
  /** Only 400L members have a fixed unit; 100-300L rotate weekly, 500L are not rostered. */
  unit: Unit | null
  level: Level
  role: MemberRole
  status: MemberStatus
  created_at: string
  /** Optional birthday (no year). */
  birth_month?: number | null
  birth_day?: number | null
  /** Answers "can't make it" requests (switched on by admins). */
  approves_absences?: boolean
  /** Bio-data */
  department?: string | null
  dob?: string | null
  lodge?: string | null
  gate?: 'south' | 'north' | 'west' | null
}

export const ROLE_LABELS: Record<MemberRole, string> = {
  organizer: 'Organizer',
  executive: 'Executive',
  admin: 'Admin',
}

/** Where a member serves: their fixed unit, or how they are placed. */
export function placementLabel(m: Pick<Member, 'unit' | 'level'>): string {
  if (m.unit) return UNIT_LABELS[m.unit]
  return m.level === 500 ? 'Any unit' : 'Rotates weekly'
}

export const FIXED_UNIT_LEVEL = 400

export const UNIT_LABELS: Record<Unit, string> = {
  sound: 'Sound',
  stage: 'Stage',
  multimedia: 'Multimedia',
  power: 'Power',
}
