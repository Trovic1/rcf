import type { Announcement } from './api'
import { announcementWhatsapp } from './format'

const base = { id: 'a1', title: 'Rehearsal moved', body: 'Saturday 4pm instead.', send_at: '2026-10-08T12:00:00Z', sent_at: '2026-10-08T12:00:00Z' } as Announcement

test('the WhatsApp copy is headed with the app name and audience', () => {
  expect(announcementWhatsapp({ ...base, audience_units: null })).toBe('📢 *OC-HUB: Rehearsal moved*\n\nSaturday 4pm instead.')
  expect(announcementWhatsapp({ ...base, audience_units: ['sound'] })).toBe('📢 *OC-HUB (Sound): Rehearsal moved*\n\nSaturday 4pm instead.')
})
