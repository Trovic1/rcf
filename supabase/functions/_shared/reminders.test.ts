import { dueReminders, reminderMessage, type ReminderEvent, type ReminderRule } from './reminders'

const rules: ReminderRule[] = [
  { event_kind: 'sunday_service', days_before: 1, send_time: '20:00:00', enabled: true },
  { event_kind: 'monday_service', days_before: 0, send_time: '14:00:00', enabled: true },
  { event_kind: 'wednesday_service', days_before: 0, send_time: '14:00:00', enabled: false },
  { event_kind: 'unit_meeting', days_before: 0, send_time: '12:00:00', enabled: true },
]
const sunday: ReminderEvent = { id: 'sun', kind: 'sunday_service', starts_at: '2026-10-11T05:40:00Z' } // Sun 06:40 Lagos
const monday: ReminderEvent = { id: 'mon', kind: 'monday_service', starts_at: '2026-10-12T17:00:00Z' } // Mon 18:00
const wednesday: ReminderEvent = { id: 'wed', kind: 'wednesday_service', starts_at: '2026-10-14T17:00:00Z' }
const events = [sunday, monday, wednesday]

describe('dueReminders', () => {
  it('sends the Sunday reminder from Saturday 20:00 Lagos', () => {
    expect(dueReminders(events, rules, new Set(), new Date('2026-10-10T18:59:00Z'))).toEqual([]) // Sat 19:59
    expect(dueReminders(events, rules, new Set(), new Date('2026-10-10T19:00:00Z')).map((e) => e.id)).toEqual(['sun'])
  })

  it('catches up if the scheduler missed the exact time, until the service starts', () => {
    expect(dueReminders(events, rules, new Set(), new Date('2026-10-11T05:00:00Z')).map((e) => e.id)).toEqual(['sun'])
    expect(dueReminders(events, rules, new Set(), new Date('2026-10-11T05:41:00Z'))).toEqual([])
  })

  it('never sends twice', () => {
    expect(dueReminders(events, rules, new Set(['sun']), new Date('2026-10-10T19:30:00Z'))).toEqual([])
  })

  it('sends Monday at 14:00 the same day', () => {
    expect(dueReminders(events, rules, new Set(['sun']), new Date('2026-10-12T13:00:00Z')).map((e) => e.id)).toEqual(['mon'])
  })

  it('skips switched-off rules', () => {
    expect(dueReminders(events, rules, new Set(['sun', 'mon']), new Date('2026-10-14T13:30:00Z'))).toEqual([])
  })
})

describe('reminderMessage', () => {
  it('tells a rostered member their unit', () => {
    expect(reminderMessage(sunday, { unit: 'sound', northgate: false }, 1)).toEqual({
      title: 'Sound tomorrow · 06:40',
      body: "You're on Sound for Sunday Service tomorrow at 06:40.",
    })
  })
  it('sends Northgate people to Northgate on Sunday', () => {
    expect(reminderMessage(sunday, { unit: 'power', northgate: true }, 1).body).toBe("You're at Northgate for Sunday Service tomorrow at 06:40.")
  })
  it('reminds 500L and unassigned members without a unit', () => {
    expect(reminderMessage(monday, null, 0)).toEqual({
      title: 'Monday Service today · 18:00',
      body: 'Monday Service today at 18:00. Everyone is expected.',
    })
  })
  it('reminds everyone about the unit meeting', () => {
    const meeting: ReminderEvent = { id: 'm', kind: 'unit_meeting', starts_at: '2026-10-16T16:00:00Z' }
    expect(reminderMessage(meeting, { unit: 'sound', northgate: false }, 0)).toEqual({
      title: 'Unit meeting today · 17:00',
      body: 'Unit meeting today at 17:00. All members are expected.',
    })
  })
})
