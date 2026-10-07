import { FIXED_UNIT_LEVEL, UNITS, UNIT_LABELS, type Level, type Member, type Unit } from '../../lib/types'
import { lagosTime } from '../../ui/format'
import type { Assignment, RosterEvent } from './types'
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

/** Gentle checks on the Northgate team (max 4, usually one 500L, not 100L). */
export function northgateWarnings(
  picks: Array<Pick<Assignment, 'member_id' | 'northgate'>>,
  levels: Record<string, Level>,
  names: Record<string, string>,
): string[] {
  const team = picks.filter((p) => p.northgate).map((p) => p.member_id)
  const warnings: string[] = []
  if (team.length > 4) warnings.push('Northgate takes at most 4 people.')
  if (team.length > 0 && !team.some((id) => levels[id] === 500)) warnings.push('No 500L picked for Northgate.')
  for (const id of team) if (levels[id] === 100) warnings.push(`${names[id] ?? 'A member'} is 100L.`)
  return [...new Set(warnings)]
}

const UNIT_EMOJI: Record<Unit, string> = { sound: '🔊', stage: '🎤', multimedia: '🎥', power: '⚡' }

export function rosterWhatsapp(weekStart: string, assignments: Assignment[], names: Record<string, string>, events: RosterEvent[]): string {
  const at = (kind: RosterEvent['kind']) => {
    const e = events.find((x) => x.kind === kind)
    return e ? lagosTime(e.starts_at) : '—'
  }
  const name = (id: string) => names[id] ?? 'Member'
  const lines = [
    `📋 *RCF Media roster · ${weekLabel(weekStart)}*`,
    `Sun ${at('sunday_service')} · Mon ${at('monday_service')} · Wed ${at('wednesday_service')} · Unit meeting Fri ${at('unit_meeting')}`,
    '',
  ]
  for (const u of UNITS) {
    const people = assignments
      .filter((a) => a.unit === u)
      .map((a) => (a.northgate ? `${name(a.member_id)} (Mon, Wed)` : name(a.member_id)))
    lines.push(`${UNIT_EMOJI[u]} *${UNIT_LABELS[u]}:* ${people.length ? people.join(', ') : '—'}`)
  }
  const northgate = assignments.filter((a) => a.northgate).map((a) => name(a.member_id))
  if (northgate.length) lines.push('', `⛪ *Northgate (Sunday):* ${northgate.join(', ')}`)
  return lines.join('\n')
}
