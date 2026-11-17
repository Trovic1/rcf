import { absenceDecisionMessage, dueReminders, dueSecondReminders, secondReminderMessage, dueStartReminders, longRunAlerts, longRunMessage, reminderMessage, startMessage, unavailableMessage, type ReminderEvent, type ReminderRule } from './reminders'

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
    expect(reminderMessage(sunday, { unit: 'sound', northgate: false }, new Date('2026-10-10T19:00:00Z'))).toEqual({
      title: 'Sound tomorrow · 06:40',
      body: "You're on Sound for Sunday Service tomorrow at 06:40.",
    })
  })
  it('sends Northgate people to Northgate on Sunday', () => {
    expect(reminderMessage(sunday, { unit: 'power', northgate: true }, new Date('2026-10-10T19:00:00Z')).body).toBe("You're at Northgate for Sunday Service tomorrow at 06:40.")
  })
  it('reminds 500L and unassigned members without a unit', () => {
    expect(reminderMessage(monday, null, new Date('2026-10-12T13:00:00Z'))).toEqual({
      title: 'Monday Service today · 18:00',
      body: 'Monday Service today at 18:00. Everyone is expected.',
    })
  })
  it('reminds everyone about the unit meeting', () => {
    const meeting: ReminderEvent = { id: 'm', kind: 'unit_meeting', starts_at: '2026-10-16T16:00:00Z' }
    expect(reminderMessage(meeting, { unit: 'sound', northgate: false }, new Date(Date.parse(meeting.starts_at) - 3600_000))).toEqual({
      title: 'Unit meeting today · 17:00',
      body: 'Unit meeting today at 17:00. All members are expected.',
    })
  })
})

describe('service starts now', () => {
  const sunday = { id: 'sun', kind: 'sunday_service' as const, starts_at: '2026-10-11T05:40:00Z' } // 06:40 Lagos

  test('goes out from the start time for half an hour, once', () => {
    expect(dueStartReminders([sunday], new Set(), new Date('2026-10-11T05:39:00Z'))).toEqual([])
    expect(dueStartReminders([sunday], new Set(), new Date('2026-10-11T05:40:00Z'))).toEqual([sunday])
    expect(dueStartReminders([sunday], new Set(), new Date('2026-10-11T06:05:00Z'))).toEqual([sunday])
    expect(dueStartReminders([sunday], new Set(), new Date('2026-10-11T06:11:00Z'))).toEqual([])
    expect(dueStartReminders([sunday], new Set(['sun']), new Date('2026-10-11T05:45:00Z'))).toEqual([])
  })

  test('says it is starting and where you are', () => {
    expect(startMessage(sunday, { unit: 'sound', northgate: false })).toEqual({
      title: 'Sunday Service starts now · 06:40',
      body: "Sunday Service is starting. You're on Sound.",
    })
    expect(startMessage({ ...sunday, kind: 'unit_meeting' }, null).title).toBe('Unit meeting starts now · 06:40')
  })
})

describe('generator on for 12+ hours', () => {
  const now = new Date('2026-10-11T20:00:00Z')
  const run = (started_at: string, extra: Record<string, string | null> = {}) => ({ id: started_at, started_at, stopped_at: null, long_run_alerted_at: null, ...extra })

  test('alerts once for an open run started 12 or more hours ago', () => {
    const long = run('2026-10-11T07:00:00Z')
    expect(longRunAlerts([long, run('2026-10-11T09:00:00Z')], now)).toEqual([long])
    expect(longRunAlerts([run('2026-10-11T07:00:00Z', { long_run_alerted_at: '2026-10-11T19:00:00Z' })], now)).toEqual([])
    expect(longRunAlerts([run('2026-10-11T07:00:00Z', { stopped_at: '2026-10-11T19:30:00Z' })], now)).toEqual([])
  })

  test('the message says how long and since when', () => {
    expect(longRunMessage('2026-10-11T07:00:00Z', now)).toEqual({
      title: 'Generator on for 13 hours',
      body: 'The generator has been running since 08:00 Sun 11 Oct. If it is not needed, switch it off and log the stop in OC-HUB.',
    })
  })
})

describe("can't make it", () => {
  const event = { id: 'e', kind: 'wednesday_service' as const, starts_at: '2026-10-14T17:00:00Z' }
  test('asks the approvers to accept or deny, saying who, which service and why', () => {
    expect(unavailableMessage('Ada Obi', event, 'Exam')).toEqual({
      title: "Ada Obi can't make it: accept or deny?",
      body: 'Wednesday Service, Wed 14 Oct · 18:00. Reason: Exam. Open OC-HUB to answer.',
    })
  })
  test('tells the member the answer, with the note if one was given', () => {
    expect(absenceDecisionMessage(event, 'accepted', null)).toEqual({
      title: 'Your request was accepted', body: "You're excused from Wednesday Service, Wed 14 Oct · 18:00.",
    })
    expect(absenceDecisionMessage(event, 'denied', ' We need you on Sound ')).toEqual({
      title: 'Your request was denied', body: "You're still expected at Wednesday Service, Wed 14 Oct · 18:00. Note: We need you on Sound",
    })
  })
})

test('a reminder that goes out after midnight says today, not tomorrow', () => {
  // week published at 00:30 Sunday for the 06:40 service
  expect(reminderMessage(sunday, { unit: 'sound', northgate: false }, new Date('2026-10-10T23:30:00Z')).title).toBe('Sound today · 06:40')
})

describe('special services', () => {
  const specialRules: ReminderRule[] = [...rules, { event_kind: 'special_service', days_before: 0, send_time: '14:00:00', enabled: true }]
  // Tue 10 Nov 2026, 18:00 Lagos
  const thanksgiving: ReminderEvent = { id: 'tg', kind: 'special_service', starts_at: '2026-11-10T17:00:00Z', title: 'Thanksgiving Service' }
  // Thu 12 Nov 2026, 10:00 Lagos: before the 14:00 rule
  const morning: ReminderEvent = { id: 'am', kind: 'special_service', starts_at: '2026-11-12T09:00:00Z', title: null }

  it('reminds at the rule time like other services', () => {
    expect(dueReminders([thanksgiving], specialRules, new Set(), new Date('2026-11-10T12:59:00Z'))).toEqual([])
    expect(dueReminders([thanksgiving], specialRules, new Set(), new Date('2026-11-10T13:00:00Z')).map((e) => e.id)).toEqual(['tg'])
  })

  it('reminds a morning special 3 hours before it starts, not never', () => {
    expect(dueReminders([morning], specialRules, new Set(), new Date('2026-11-12T05:59:00Z'))).toEqual([]) // 06:59 Lagos
    expect(dueReminders([morning], specialRules, new Set(), new Date('2026-11-12T06:00:00Z')).map((e) => e.id)).toEqual(['am']) // 07:00
  })

  it('uses its own name, or "Special Service", with the member\'s unit', () => {
    expect(reminderMessage(thanksgiving, { unit: 'stage', northgate: false }, new Date('2026-11-10T13:00:00Z'))).toEqual({
      title: 'Stage today · 18:00',
      body: "You're on Stage for Thanksgiving Service today at 18:00.",
    })
    expect(startMessage(morning, null).title).toBe('Special Service starts now · 10:00')
  })

  it('keeps Northgate people in their unit (Northgate is Sunday only)', () => {
    expect(reminderMessage(thanksgiving, { unit: 'power', northgate: true }, new Date('2026-11-10T13:00:00Z')).body)
      .toBe("You're on Power for Thanksgiving Service today at 18:00.")
  })
})

describe('unit meeting moved to another day', () => {
  const meetingRules: ReminderRule[] = [{ event_kind: 'unit_meeting', days_before: 0, send_time: '12:00:00', enabled: true }]
  it('a Friday 17:00 meeting still reminds at 12:00', () => {
    const fri: ReminderEvent = { id: 'f', kind: 'unit_meeting', starts_at: '2026-11-20T16:00:00Z' }
    expect(dueReminders([fri], meetingRules, new Set(), new Date('2026-11-20T10:59:00Z'))).toEqual([])
    expect(dueReminders([fri], meetingRules, new Set(), new Date('2026-11-20T11:00:00Z')).map((e) => e.id)).toEqual(['f'])
  })
  it('a Tuesday 10:00 meeting is reminded at 07:00, and worded as a meeting for everyone', () => {
    const tue: ReminderEvent = { id: 't', kind: 'unit_meeting', starts_at: '2026-11-17T09:00:00Z' }
    expect(dueReminders([tue], meetingRules, new Set(), new Date('2026-11-17T06:00:00Z')).map((e) => e.id)).toEqual(['t'])
    expect(reminderMessage(tue, { unit: 'sound', northgate: false }, new Date('2026-11-17T06:00:00Z'))).toEqual({
      title: 'Unit meeting today · 10:00', body: 'Unit meeting today at 10:00. All members are expected.',
    })
  })
})

describe('version 2: Saturday setup and a second reminder', () => {
  const v2: ReminderRule[] = [
    { event_kind: 'sunday_service', days_before: 1, send_time: '20:00:00', enabled: true, hours_before: 5 },
    { event_kind: 'monday_service', days_before: 0, send_time: '10:00:00', enabled: true, hours_before: 5 },
    { event_kind: 'setup', days_before: 0, send_time: '10:00:00', enabled: true, hours_before: 3 },
    { event_kind: 'wednesday_service', days_before: 0, send_time: '10:00:00', enabled: true, hours_before: null },
  ]
  const mon: ReminderEvent = { id: 'mon', kind: 'monday_service', starts_at: '2026-11-23T17:00:00Z' } // 18:00 Lagos
  const sat: ReminderEvent = { id: 'sat', kind: 'setup', starts_at: '2026-11-21T14:00:00Z' } // 15:00 Lagos
  const sun: ReminderEvent = { id: 'sun', kind: 'sunday_service', starts_at: '2026-11-22T05:40:00Z' } // 06:40 Lagos
  const wed: ReminderEvent = { id: 'wed', kind: 'wednesday_service', starts_at: '2026-11-25T17:00:00Z' }

  it('Monday 18:00: morning at 10:00, then again at 13:00', () => {
    expect(dueReminders([mon], v2, new Set(), new Date('2026-11-23T09:00:00Z')).map((e) => e.id)).toEqual(['mon'])
    expect(dueSecondReminders([mon], v2, new Set(), new Date('2026-11-23T11:59:00Z'))).toEqual([])
    expect(dueSecondReminders([mon], v2, new Set(), new Date('2026-11-23T12:00:00Z')).map((e) => e.id)).toEqual(['mon'])
    expect(dueSecondReminders([mon], v2, new Set(['mon']), new Date('2026-11-23T12:30:00Z'))).toEqual([])
  })

  it('Saturday setup 15:00: 10:00 and 12:00, worded for everyone', () => {
    expect(dueReminders([sat], v2, new Set(), new Date('2026-11-21T09:00:00Z')).map((e) => e.id)).toEqual(['sat'])
    expect(dueSecondReminders([sat], v2, new Set(), new Date('2026-11-21T11:00:00Z')).map((e) => e.id)).toEqual(['sat'])
    expect(secondReminderMessage(sat, { unit: 'sound', northgate: false }, new Date('2026-11-21T11:00:00Z'))).toEqual({
      title: 'Setup today · 15:00',
      body: "Starts in 3 hours. Setup for Sunday's service today at 15:00. All members are expected.",
    })
    expect(startMessage(sat, null).body).toBe("Setup for Sunday's service is starting. All members are expected.")
  })

  it('Sunday 06:40: no second reminder at 01:40 in the night', () => {
    expect(dueSecondReminders([sun], v2, new Set(), new Date('2026-11-22T01:00:00Z'))).toEqual([])
    expect(dueSecondReminders([sun], v2, new Set(), new Date('2026-11-22T05:00:00Z'))).toEqual([])
  })

  it('switched off when there is no "hours before"', () => {
    expect(dueSecondReminders([wed], v2, new Set(), new Date('2026-11-25T13:00:00Z'))).toEqual([])
  })

  it('no second reminder right after the first (a 12:00 event with a 10:00 morning reminder and 2 h before)', () => {
    const noon: ReminderEvent = { id: 'n', kind: 'monday_service', starts_at: '2026-11-23T11:00:00Z' } // 12:00 Lagos
    const rules: ReminderRule[] = [{ event_kind: 'monday_service', days_before: 0, send_time: '10:00:00', enabled: true, hours_before: 2 }]
    expect(dueSecondReminders([noon], rules, new Set(), new Date('2026-11-23T10:30:00Z'))).toEqual([])
  })

  it('a unit member is told their unit with how soon it starts', () => {
    expect(secondReminderMessage(mon, { unit: 'power', northgate: false }, new Date('2026-11-23T12:00:00Z')).body)
      .toBe("Starts in 5 hours. You're on Power for Monday Service today at 18:00.")
  })
})
