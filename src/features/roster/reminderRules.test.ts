import { ruleProblem } from './remindersApi'

const times = { sunday_service_time: '06:40:00', weekday_service_time: '18:00:00', meeting_time: '17:00:00', setup_time: '15:00' }

test('a same-day reminder after the service starts would never go out, so it is refused', () => {
  expect(ruleProblem({ event_kind: 'sunday_service', days_before: 0, send_time: '20:00', enabled: true }, times)).toMatch(/06:40/)
  expect(ruleProblem({ event_kind: 'monday_service', days_before: 0, send_time: '18:30', enabled: true }, times)).toMatch(/18:00/)
})

test('the day before, or earlier the same day, is fine', () => {
  expect(ruleProblem({ event_kind: 'sunday_service', days_before: 1, send_time: '20:00', enabled: true }, times)).toBeNull()
  expect(ruleProblem({ event_kind: 'monday_service', days_before: 0, send_time: '14:00', enabled: true }, times)).toBeNull()
})

test('meetings, setup and special services can move, and are reminded 3 hours before at the latest, so no warning', () => {
  for (const kind of ['unit_meeting', 'setup', 'special_service'] as const) {
    expect(ruleProblem({ event_kind: kind, days_before: 0, send_time: '17:00', enabled: true }, times)).toBeNull()
  }
})
