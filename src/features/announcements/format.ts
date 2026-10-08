import { UNIT_LABELS, type Unit } from '../../lib/types'
import { lagosTime, ticketDate } from '../../ui/format'
import type { Announcement } from './api'

export function audienceLabel(units: Unit[] | null): string {
  return units ? units.map((u) => UNIT_LABELS[u]).join(', ') : 'Everyone'
}

export function whenLabel(a: Announcement): string {
  const at = a.sent_at ?? a.send_at
  return `${ticketDate(new Date(at))} · ${lagosTime(at)}`
}

export function announcementWhatsapp(a: Announcement): string {
  const to = a.audience_units ? ` (${audienceLabel(a.audience_units)})` : ''
  return `📢 *RCF Media${to}: ${a.title}*\n\n${a.body}`
}
