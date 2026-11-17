import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import type { Member } from '../../lib/types'
import * as api from './api'
import * as att from './attendanceApi'
import { addToCalendar } from '../../lib/calendar'
import RosterPage from './RosterPage'
import type { Assignment, RosterEvent } from './types'
import { addDays, weekEvents, weekStartFor } from './weeks'

vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('../../lib/share', () => ({ shareText: vi.fn() }))
vi.mock('../../lib/calendar', () => ({ addToCalendar: vi.fn().mockResolvedValue(undefined) }))
vi.mock('./attendanceApi', () => ({ fetchMyUnavailability: vi.fn().mockResolvedValue([]), markUnavailable: vi.fn(), withdrawUnavailable: vi.fn() }))
vi.mock('./api', () => ({
  fetchWeek: vi.fn(), fetchPreviousAssignments: vi.fn(), fetchRosterMembers: vi.fn(), fetchServiceTimes: vi.fn(), fetchNorthgateCounts: vi.fn(),
  createDraftWeek: vi.fn(), replaceAssignments: vi.fn(), updateAssignment: vi.fn(), addAssignment: vi.fn(),
  setEventTime: vi.fn(), publishWeek: vi.fn(), deleteWeek: vi.fn(), addSpecialService: vi.fn(), deleteEvent: vi.fn(), restoreEvent: vi.fn(),
}))

const ws = weekStartFor()
const times = { sunday_service_time: '06:40:00', weekday_service_time: '18:00:00', meeting_time: '17:00:00', setup_time: '15:00' }
const events: RosterEvent[] = weekEvents(ws, times, '17:00').map((e, i) => ({ ...e, id: `e${i}`, week_start: ws }))

const members: api.RosterMember[] = [
  { id: 'me', full_name: 'Ada Obi', level: 200, unit: null, role: 'organizer' },
  { id: 'x1', full_name: 'Bayo Ade', level: 300, unit: null, role: 'organizer' },
  { id: 'x2', full_name: 'Tunde Ola', level: 400, unit: 'sound', role: 'organizer' },
  { id: 'ex', full_name: 'Ese Exec', level: 500, unit: null, role: 'executive' },
  { id: 'x3', full_name: 'Chi Eze', level: 200, unit: null, role: 'organizer' },
  { id: 'x4', full_name: 'Dayo Uba', level: 300, unit: null, role: 'organizer' },
]
const assignments: Assignment[] = [
  { week_start: ws, member_id: 'me', unit: 'sound', northgate: false },
  { week_start: ws, member_id: 'x1', unit: 'power', northgate: false },
  { week_start: ws, member_id: 'x2', unit: 'sound', northgate: false },
  { week_start: ws, member_id: 'ex', unit: null, northgate: false },
  { week_start: ws, member_id: 'x3', unit: 'stage', northgate: false },
  { week_start: ws, member_id: 'x4', unit: 'multimedia', northgate: false },
]

function setup(role: Member['role'], data: api.WeekData) {
  vi.mocked(useAuth).mockReturnValue({ member: { id: role === 'organizer' ? 'me' : 'ex', role, status: 'approved' } } as never)
  vi.mocked(api.fetchWeek).mockResolvedValue(data)
  vi.mocked(api.fetchPreviousAssignments).mockResolvedValue([])
  vi.mocked(api.fetchRosterMembers).mockResolvedValue(members)
  vi.mocked(api.fetchServiceTimes).mockResolvedValue(times)
  vi.mocked(api.fetchNorthgateCounts).mockResolvedValue({})
  for (const fn of [api.createDraftWeek, api.updateAssignment, api.publishWeek, api.replaceAssignments, api.setEventTime, api.addSpecialService, api.deleteEvent, api.restoreEvent]) {
    vi.mocked(fn).mockReset().mockResolvedValue()
  }
  render(<MemoryRouter><RosterPage /></MemoryRouter>)
}

const draft = { week: { week_start: ws, status: 'draft' as const, created_by: 'ex', published_by: null, published_at: null, created_at: '' }, assignments, events }
const published = { ...draft, week: { ...draft.week, status: 'published' as const } }

beforeEach(() => vi.spyOn(window, 'confirm').mockReturnValue(true))

test('members are told a draft is not published yet', async () => {
  setup('organizer', { week: null, assignments: [], events: [] })
  expect(await screen.findByText(/hasn't been published yet/)).toBeInTheDocument()
})

test('members see their unit, the week\'s times and the team', async () => {
  setup('organizer', published)
  const mine = await screen.findByRole('region', { name: 'My post' })
  expect(within(mine).getByText('Sound')).toBeInTheDocument()
  expect(within(mine).getByText('06:40')).toBeInTheDocument()
  expect(within(mine).getByText('17:00')).toBeInTheDocument()
  const team = screen.getByRole('region', { name: 'Team' })
  expect(within(team).getByText(/Bayo Ade/)).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Manage roster' })).not.toBeInTheDocument()
})

test('an executive creates the week from a shuffle with its five events', async () => {
  setup('executive', { week: null, assignments: [], events: [] })
  await userEvent.click(await screen.findByRole('button', { name: 'Create this week\'s roster' }))
  expect(api.createDraftWeek).toHaveBeenCalledWith(ws, 'ex', expect.any(Array), expect.any(Array))
  const [, , drafts, evs] = vi.mocked(api.createDraftWeek).mock.calls[0]
  expect(drafts).toHaveLength(members.length)
  expect(drafts.find((d) => d.member_id === 'x2')?.unit).toBe('sound')
  expect(evs.map((e) => e.kind)).toEqual(['sunday_service', 'monday_service', 'wednesday_service', 'unit_meeting', 'setup'])
  const northgate = drafts.filter((d) => d.northgate).map((d) => d.member_id)
  expect(northgate).toHaveLength(3)
  expect(northgate).toContain('ex') // the only 500L
})

test('an executive picks a new random Northgate team for the week', async () => {
  setup('executive', draft)
  const manage = await screen.findByRole('region', { name: 'Manage roster' })
  await userEvent.click(within(manage).getByRole('button', { name: /New Northgate team/ }))
  const [week, drafts] = vi.mocked(api.replaceAssignments).mock.calls.at(-1)!
  expect(week).toBe(ws)
  expect(drafts).toHaveLength(assignments.length)
  expect(drafts.filter((d) => d.northgate).map((d) => d.member_id)).toContain('ex')
})

test('an executive edits a unit and publishes the draft', async () => {
  setup('executive', draft)
  const manage = await screen.findByRole('region', { name: 'Manage roster' })
  await userEvent.selectOptions(within(manage).getByRole('combobox', { name: 'Unit for Ada Obi' }), 'stage')
  expect(api.updateAssignment).toHaveBeenCalledWith(ws, 'me', { unit: 'stage' })
  await userEvent.click(within(manage).getByRole('button', { name: 'Publish' }))
  expect(api.publishWeek).toHaveBeenCalledWith(ws, 'ex')
})

test('Northgate picks warn when there is no 500L', async () => {
  setup('executive', draft)
  const manage = await screen.findByRole('region', { name: 'Manage roster' })
  // after saving, the reload returns Bayo at Northgate
  vi.mocked(api.fetchWeek).mockResolvedValue({ ...draft, assignments: assignments.map((a) => (a.member_id === 'x1' ? { ...a, northgate: true } : a)) })
  await userEvent.click(within(manage).getByRole('checkbox', { name: 'Northgate: Bayo Ade' }))
  expect(api.updateAssignment).toHaveBeenCalledWith(ws, 'x1', { northgate: true })
  expect(await within(manage).findByText('No 500L picked for Northgate.')).toBeInTheDocument()
})

test('a member says they cannot make an upcoming service', async () => {
  const future = events.map((e) => ({ ...e, starts_at: new Date(Date.now() + 86_400_000).toISOString() }))
  setup('organizer', { ...published, events: future })
  vi.mocked(att.markUnavailable).mockResolvedValue()
  const mine = await screen.findByRole('region', { name: 'My post' })
  await userEvent.click(within(mine).getAllByRole('button', { name: /Can't make it/ })[0])
  await userEvent.type(within(mine).getByRole('textbox', { name: 'Reason' }), 'Exam')
  await userEvent.click(within(mine).getByRole('button', { name: 'Send' }))
  expect(att.markUnavailable).toHaveBeenCalledWith(future[0].id, 'me', 'Exam')
})

test('executives get a register link for each event', async () => {
  setup('executive', published)
  const mine = await screen.findByRole('region', { name: 'My post' })
  expect(within(mine).getAllByRole('link', { name: /Register/ })).toHaveLength(5)
  expect(screen.getByRole('link', { name: 'Attendance record' })).toBeInTheDocument()
})

test('deleting a published week warns that its attendance goes too', async () => {
  vi.mocked(window.confirm).mockReturnValue(false)
  setup('executive', published)
  await userEvent.click(await screen.findByRole('button', { name: /Delete week/ }))
  expect(window.confirm).toHaveBeenCalledWith(expect.stringMatching(/already published[\s\S]*attendance/i))
  expect(api.deleteWeek).not.toHaveBeenCalled()
})

test('reshuffling a published week warns that everyone\'s posts change', async () => {
  vi.mocked(window.confirm).mockReturnValue(false)
  setup('executive', published)
  await userEvent.click(await screen.findByRole('button', { name: /Reshuffle/ }))
  expect(window.confirm).toHaveBeenCalledWith(expect.stringMatching(/already published[\s\S]*posts will change/i))
  expect(api.replaceAssignments).not.toHaveBeenCalled()
})

test('a week that fails to load shows nothing from the previous week (so nothing acts on the wrong week)', async () => {
  setup('executive', published)
  await screen.findByRole('region', { name: 'Team' })
  vi.mocked(api.fetchWeek).mockRejectedValueOnce(new Error('Failed to fetch'))
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/Failed to fetch/)
  expect(screen.queryByRole('region', { name: 'Team' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Delete week/ })).not.toBeInTheDocument()
})

test('a slow answer for an earlier week cannot replace the week on screen', async () => {
  setup('organizer', published)
  await screen.findByRole('region', { name: 'Team' })
  let releaseSlow: (v: api.WeekData) => void = () => {}
  const slow = new Promise<api.WeekData>((r) => { releaseSlow = r })
  const otherTeam = { ...published, assignments: [] }
  vi.mocked(api.fetchWeek).mockReturnValueOnce(slow).mockResolvedValueOnce(published)
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }))
  await userEvent.click(screen.getByRole('button', { name: 'Next week' }))
  await screen.findByRole('region', { name: 'My post' })
  const { act } = await import('@testing-library/react')
  await act(async () => { releaseSlow(otherTeam) })
  expect(within(screen.getByRole('region', { name: 'Team' })).getByText(/Bayo Ade/)).toBeInTheDocument() // still the latest week's team
})

test('an admin adds a named special service on any day of the week', async () => {
  setup('admin', published)
  await userEvent.click(await screen.findByRole('button', { name: 'Add a special service or meeting' }))
  const form = screen.getByRole('form', { name: 'Add to this week' })
  const tuesday = addDays(ws, 2)
  await userEvent.selectOptions(within(form).getByRole('combobox'), tuesday)
  await userEvent.type(within(form).getByPlaceholderText('Special Service'), 'Thanksgiving Service')
  await userEvent.click(within(form).getByRole('button', { name: 'Add service' }))
  // starts at the usual weekday time (18:00 Lagos = 17:00 UTC)
  expect(api.addSpecialService).toHaveBeenCalledWith(ws, `${tuesday}T17:00:00.000Z`, 'Thanksgiving Service')
})

test('special services show for everyone with their name, and Northgate people serve in their unit that day', async () => {
  const special: RosterEvent = { id: 'sp', week_start: ws, kind: 'special_service', starts_at: `${addDays(ws, 2)}T17:00:00.000Z`, title: 'Thanksgiving Service' }
  const withSpecial = { ...published, events: [...events, special].sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
    assignments: assignments.map((a) => (a.member_id === 'x1' ? { ...a, northgate: true } : a)) }
  setup('organizer', withSpecial)
  const mine = await screen.findByRole('region', { name: 'My post' })
  expect(within(mine).getByText('Thanksgiving Service')).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Team' })).getByText(/Bayo Ade \(Mon, Tue, Wed\)/)).toBeInTheDocument()
})

test('an admin removes a special service', async () => {
  const special: RosterEvent = { id: 'sp', week_start: ws, kind: 'special_service', starts_at: `${addDays(ws, 2)}T17:00:00.000Z`, title: null }
  setup('admin', { ...published, events: [...events, special] })
  await userEvent.click(await screen.findByRole('button', { name: 'Remove Special Service' }))
  expect(api.deleteEvent).toHaveBeenCalledWith('sp')
})

test('a member adds an upcoming service to their calendar with their unit', async () => {
  const future = events.map((e) => ({ ...e, starts_at: new Date(Date.now() + 86_400_000).toISOString() }))
  setup('organizer', { ...published, events: future })
  const mine = await screen.findByRole('region', { name: 'My post' })
  await userEvent.click(within(mine).getByRole('button', { name: 'Add Sunday Service to calendar' }))
  expect(addToCalendar).toHaveBeenCalledWith(expect.objectContaining({ id: future[0].id, title: 'Sunday Service · Sound' }))
})

test('an admin removes the unit meeting for a week, with a warning, and can add it back', async () => {
  setup('admin', published)
  const card = await screen.findByRole('region', { name: "This week's services" })
  await userEvent.click(within(card).getByRole('button', { name: 'Remove Unit Meeting' }))
  expect(window.confirm).toHaveBeenCalledWith(expect.stringMatching(/disappears from everyone's roster/))
  expect(api.deleteEvent).toHaveBeenCalledWith(events.find((e) => e.kind === 'unit_meeting')!.id)
})

test('a removed service can be put back at its usual time', async () => {
  setup('admin', { ...published, events: events.filter((e) => e.kind !== 'monday_service') })
  const card = await screen.findByRole('region', { name: "This week's services" })
  await userEvent.click(within(card).getByRole('button', { name: 'Add back Monday Service' }))
  expect(api.restoreEvent).toHaveBeenCalledWith(ws, 'monday_service', events.find((e) => e.kind === 'monday_service')!.starts_at)
})

test('cancelling the warning removes nothing', async () => {
  setup('admin', published)
  vi.mocked(window.confirm).mockReturnValue(false)
  const card = await screen.findByRole('region', { name: "This week's services" })
  await userEvent.click(within(card).getByRole('button', { name: 'Remove Sunday Service' }))
  expect(api.deleteEvent).not.toHaveBeenCalled()
})

test('organizers cannot remove services', async () => {
  setup('organizer', published)
  await screen.findByRole('region', { name: 'My post' })
  expect(screen.queryByRole('region', { name: "This week's services" })).not.toBeInTheDocument()
})

test('a unit meeting on another day moves this week\'s meeting (no second meeting, no duties)', async () => {
  setup('admin', published)
  await userEvent.click(await screen.findByRole('button', { name: 'Add a special service or meeting' }))
  const form = screen.getByRole('form', { name: 'Add to this week' })
  await userEvent.click(within(form).getByRole('radio', { name: 'Unit meeting' }))
  expect(within(form).queryByPlaceholderText('Special Service')).not.toBeInTheDocument()
  const tuesday = addDays(ws, 2)
  await userEvent.selectOptions(within(form).getByRole('combobox'), tuesday)
  await userEvent.click(within(form).getByRole('button', { name: 'Save meeting' }))
  expect(window.confirm).toHaveBeenCalledWith(expect.stringMatching(/^Move this week's unit meeting from /))
  // the meeting's usual time (17:00 Lagos = 16:00 UTC), now on Tuesday
  expect(api.setEventTime).toHaveBeenCalledWith(events.find((e) => e.kind === 'unit_meeting')!.id, `${tuesday}T16:00:00.000Z`)
  expect(api.addSpecialService).not.toHaveBeenCalled()
})

test('a unit meeting is added as a meeting when the week has none', async () => {
  setup('admin', { ...published, events: events.filter((e) => e.kind !== 'unit_meeting') })
  await userEvent.click(await screen.findByRole('button', { name: 'Add a special service or meeting' }))
  const form = screen.getByRole('form', { name: 'Add to this week' })
  await userEvent.click(within(form).getByRole('radio', { name: 'Unit meeting' }))
  const tuesday = addDays(ws, 2)
  await userEvent.selectOptions(within(form).getByRole('combobox'), tuesday)
  await userEvent.click(within(form).getByRole('button', { name: 'Save meeting' }))
  expect(api.restoreEvent).toHaveBeenCalledWith(ws, 'unit_meeting', `${tuesday}T16:00:00.000Z`)
})
