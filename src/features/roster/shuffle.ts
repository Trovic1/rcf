import { FIXED_UNIT_LEVEL, UNITS, UNIT_LABELS, type Level, type Member, type Unit } from '../../lib/types'
import { lagosTime } from '../../ui/format'
import { eventLabel, type Assignment, type RosterEvent } from './types'
import { weekLabel } from './weeks'

type RosterMember = Pick<Member, 'id' | 'level' | 'unit'>
export type DraftAssignment = Omit<Assignment, 'week_start'>

function shuffled<T>(items: T[], rng: () => number): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * A fresh week: 400L keep their fixed unit, 500L serve anywhere (no unit), and 100–300L are spread
 * evenly across the four units, never landing in the unit they had last week.
 */
export function shuffleWeek(members: RosterMember[], previous: Assignment[], rng: () => number = Math.random): DraftAssignment[] {
  const counts = new Map<Unit, number>(UNITS.map((u) => [u, 0]))
  const out: DraftAssignment[] = []

  for (const m of members) {
    if (m.level === FIXED_UNIT_LEVEL && m.unit) {
      out.push({ member_id: m.id, unit: m.unit, northgate: false })
      counts.set(m.unit, counts.get(m.unit)! + 1)
    } else if (m.level === 500) {
      out.push({ member_id: m.id, unit: null, northgate: false })
    }
  }

  const lastUnit = new Map(previous.map((p) => [p.member_id, p.unit]))
  const rotating = shuffled(members.filter((m) => m.level < FIXED_UNIT_LEVEL), rng)
  for (const m of rotating) {
    const allowed = UNITS.filter((u) => u !== lastUnit.get(m.id))
    // fewest people first; random order breaks ties
    const pick = shuffled(allowed, rng).sort((a, b) => counts.get(a)! - counts.get(b)!)[0]
    out.push({ member_id: m.id, unit: pick, northgate: false })
    counts.set(pick, counts.get(pick)! + 1)
  }
  return out
}

export const NORTHGATE_SIZE = 4
const NORTHGATE_PER_LEVEL = 2

/**
 * A random Northgate team: up to 4 people, always one 500L, at most 2 from any level, never 100L.
 * Whoever has been to Northgate least goes first (random among equals), so everyone gets a turn.
 */
export function pickNorthgate(members: RosterMember[], pastCounts: Record<string, number>, rng: () => number = Math.random): string[] {
  const order = shuffled(members.filter((m) => m.level !== 100), rng)
    .sort((a, b) => (pastCounts[a.id] ?? 0) - (pastCounts[b.id] ?? 0))
  const team: RosterMember[] = []
  const take = (m: RosterMember) => {
    if (team.length >= NORTHGATE_SIZE || team.includes(m)) return
    if (team.filter((t) => t.level === m.level).length >= NORTHGATE_PER_LEVEL) return
    team.push(m)
  }
  const senior = order.find((m) => m.level === 500)
  if (senior) take(senior)
  for (const m of order) take(m)
  return team.map((m) => m.id)
}

/** Gentle checks on the Northgate team (max 4, one 500L, at most 2 per level, not 100L). */
export function northgateWarnings(
  picks: Array<Pick<Assignment, 'member_id' | 'northgate'>>,
  levels: Record<string, Level>,
  names: Record<string, string>,
): string[] {
  const team = picks.filter((p) => p.northgate).map((p) => p.member_id)
  const warnings: string[] = []
  if (team.length > NORTHGATE_SIZE) warnings.push(`Northgate takes at most ${NORTHGATE_SIZE} people.`)
  if (team.length > 0 && !team.some((id) => levels[id] === 500)) warnings.push('No 500L picked for Northgate.')
  for (const level of new Set(team.map((id) => levels[id]))) {
    if (team.filter((id) => levels[id] === level).length > NORTHGATE_PER_LEVEL) warnings.push(`More than ${NORTHGATE_PER_LEVEL} from ${level}L at Northgate.`)
  }
  for (const id of team) if (levels[id] === 100) warnings.push(`${names[id] ?? 'A member'} is 100L.`)
  return [...new Set(warnings)]
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
/** "Tue" for an instant, in Lagos time (UTC+1). */
function lagosWeekday(iso: string): string {
  return WEEKDAYS[new Date(Date.parse(iso) + 3_600_000).getUTCDay()]
}

/** The days Northgate people serve in their unit ("Mon, Tue, Wed"): every service but Sunday's. */
export function northgateUnitDays(events: RosterEvent[]): string {
  const services = events
    .filter((e) => e.kind === 'monday_service' || e.kind === 'wednesday_service' || e.kind === 'special_service')
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  return [...new Set(services.map((e) => lagosWeekday(e.starts_at)))].join(', ')
}

const UNIT_EMOJI: Record<Unit, string> = { sound: '🔊', stage: '🎤', multimedia: '🎥', power: '⚡' }

export function rosterWhatsapp(weekStart: string, assignments: Assignment[], names: Record<string, string>, events: RosterEvent[]): string {
  const at = (kind: RosterEvent['kind']) => {
    const e = events.find((x) => x.kind === kind)
    return e ? lagosTime(e.starts_at) : '—'
  }
  const name = (id: string) => names[id] ?? 'Member'
  const specials = events.filter((e) => e.kind === 'special_service').sort((a, b) => a.starts_at.localeCompare(b.starts_at))
  const unitDays = northgateUnitDays(events)
  // only what's on this week (a service or the meeting can be removed)
  const has = (kind: RosterEvent['kind']) => events.some((e) => e.kind === kind)
  const regularTimes = [
    has('sunday_service') && `Sun ${at('sunday_service')}`,
    has('monday_service') && `Mon ${at('monday_service')}`,
    has('wednesday_service') && `Wed ${at('wednesday_service')}`,
    has('unit_meeting') && `Unit meeting Fri ${at('unit_meeting')}`,
  ].filter(Boolean).join(' · ')
  const lines = [
    `📋 *OC-HUB roster · ${weekLabel(weekStart)}*`,
    ...(regularTimes ? [regularTimes] : []),
    ...specials.map((e) => `✨ *${eventLabel(e)}:* ${lagosWeekday(e.starts_at)} ${lagosTime(e.starts_at)} (same units)`),
    '',
  ]
  for (const u of UNITS) {
    const people = assignments
      .filter((a) => a.unit === u)
      .map((a) => (a.northgate && unitDays ? `${name(a.member_id)} (${unitDays})` : name(a.member_id)))
    lines.push(`${UNIT_EMOJI[u]} *${UNIT_LABELS[u]}:* ${people.length ? people.join(', ') : '—'}`)
  }
  const northgate = assignments.filter((a) => a.northgate).map((a) => name(a.member_id))
  if (northgate.length) lines.push('', `⛪ *Northgate (Sunday):* ${northgate.join(', ')}`)
  return lines.join('\n')
}
