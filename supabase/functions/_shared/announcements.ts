// Pure announcement logic shared by the edge function (Deno) and the unit tests (Vitest). No imports.

export type Unit = 'sound' | 'stage' | 'multimedia' | 'power'

/** Member ids an announcement goes to: everyone, or members whose fixed or this-week unit is in `units`. */
export function announcementRecipients(
  members: Array<{ id: string; unit: Unit | null }>,
  assignments: Array<{ member_id: string; unit: Unit | null }>,
  units: Unit[] | null,
): string[] {
  if (!units) return members.map((m) => m.id)
  const thisWeek = new Map(assignments.map((a) => [a.member_id, a.unit]))
  return members
    .filter((m) => (m.unit && units.includes(m.unit)) || units.includes(thisWeek.get(m.id) as Unit))
    .map((m) => m.id)
}

export function announcementPush(title: string, body: string): { title: string; body: string } {
  const text = body.replace(/\s+/g, ' ').trim()
  return { title: `📢 ${title.trim()}`, body: text.length > 180 ? `${text.slice(0, 179)}…` : text }
}
