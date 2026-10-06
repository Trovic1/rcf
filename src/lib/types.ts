export const UNITS = ['sound', 'stage', 'multimedia', 'power'] as const
export type Unit = (typeof UNITS)[number]

export const LEVELS = [100, 200, 300, 400, 500] as const
export type Level = (typeof LEVELS)[number]

export type MemberRole = 'organizer' | 'executive'
export type MemberStatus = 'pending' | 'approved' | 'deactivated'

export interface Member {
  id: string
  full_name: string
  phone: string
  unit: Unit
  level: Level
  role: MemberRole
  status: MemberStatus
  created_at: string
}

export const UNIT_LABELS: Record<Unit, string> = {
  sound: 'Sound',
  stage: 'Stage',
  multimedia: 'Multimedia',
  power: 'Power',
}
