import { googleCalendarUrl, icsFile, type CalendarItem } from './calendar'
import { dutyCalendarItem, postLabel } from '../features/roster/dutyCalendar'
import type { RosterEvent } from '../features/roster/types'

const item: CalendarItem = {
  id: 'ev1', title: 'Sunday Service · Sound', details: "You're on Sound, then lunch; see you.",
  start: '2026-11-15T05:40:00.000Z', end: '2026-11-15T08:40:00.000Z',
}

test('Google Calendar link has the title, Lagos-independent UTC times and details', () => {
  const url = new URL(googleCalendarUrl(item))
  expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render')
  expect(url.searchParams.get('action')).toBe('TEMPLATE')
  expect(url.searchParams.get('text')).toBe('Sunday Service · Sound')
  expect(url.searchParams.get('dates')).toBe('20261115T054000Z/20261115T084000Z')
  expect(url.searchParams.get('details')).toBe(item.details)
})

test('.ics file is one event with an alert an hour before, CRLF lines and escaped text', () => {
  const ics = icsFile(item, new Date('2026-11-11T10:00:00Z'))
  expect(ics.split('\r\n')).toEqual(expect.arrayContaining([
    'BEGIN:VCALENDAR', 'UID:ev1@oc-hub', 'DTSTAMP:20261111T100000Z', 'DTSTART:20261115T054000Z', 'DTEND:20261115T084000Z',
    'SUMMARY:Sunday Service · Sound', "DESCRIPTION:You're on Sound\\, then lunch\\; see you.", 'TRIGGER:-PT1H', 'END:VCALENDAR',
  ]))
  expect(ics).not.toMatch(/[^\r]\n/)
})

describe('duties as calendar entries', () => {
  const sunday: RosterEvent = { id: 's', week_start: '2026-11-15', kind: 'sunday_service', starts_at: '2026-11-15T05:40:00.000Z' }
  const meeting: RosterEvent = { id: 'm', week_start: '2026-11-15', kind: 'unit_meeting', starts_at: '2026-11-20T16:00:00.000Z' }
  const special: RosterEvent = { id: 'x', week_start: '2026-11-15', kind: 'special_service', starts_at: '2026-11-17T17:00:00.000Z', title: 'Thanksgiving Service' }

  it('names the service and the post, 3 hours long', () => {
    expect(dutyCalendarItem(sunday, { unit: 'sound', northgate: false })).toEqual({
      id: 's', title: 'Sunday Service · Sound', details: "You're on Sound. From the OC-HUB roster.",
      start: '2026-11-15T05:40:00.000Z', end: '2026-11-15T08:40:00.000Z',
    })
  })
  it('sends Northgate people to Northgate on Sunday only', () => {
    expect(postLabel(sunday, { unit: 'power', northgate: true })).toBe('Northgate')
    expect(dutyCalendarItem(special, { unit: 'power', northgate: true }).title).toBe('Thanksgiving Service · Power')
  })
  it('the unit meeting is for everyone and 2 hours long', () => {
    const m = dutyCalendarItem(meeting, null)
    expect(m.title).toBe('Unit Meeting')
    expect(m.details).toBe('All members are expected. From the OC-HUB roster.')
    expect(m.end).toBe('2026-11-20T18:00:00.000Z')
  })
  it('500L serve in any unit', () => {
    expect(dutyCalendarItem(sunday, { unit: null, northgate: false }).title).toBe('Sunday Service · Any unit')
  })
})
