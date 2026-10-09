import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import * as api from './api'
import * as att from './attendanceApi'
import AttendancePage from './AttendancePage'
import AttendanceRecordPage from './AttendanceRecordPage'

vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('./api', () => ({ fetchRosterMembers: vi.fn(), fetchWeek: vi.fn() }))
vi.mock('./attendanceApi', () => ({ fetchEvent: vi.fn(), fetchRegister: vi.fn(), saveRegister: vi.fn(), fetchTally: vi.fn() }))

const members: api.RosterMember[] = [
  { id: 'a', full_name: 'Ada Obi', level: 200, unit: null, role: 'organizer' },
  { id: 'b', full_name: 'Bayo Ade', level: 300, unit: null, role: 'organizer' },
  { id: 'c', full_name: 'Chi Eze', level: 400, unit: 'sound', role: 'organizer' },
]

beforeEach(() => {
  vi.mocked(useAuth).mockReturnValue({ member: { id: 'ex', role: 'executive', status: 'approved' } } as never)
  vi.mocked(api.fetchRosterMembers).mockResolvedValue(members)
  vi.mocked(api.fetchWeek).mockResolvedValue({ week: null, assignments: [], events: [] })
  vi.mocked(att.fetchEvent).mockResolvedValue({
    id: 'e1', week_start: '2026-10-04', kind: 'monday_service', starts_at: '2026-10-05T17:00:00Z', attendance_taken_at: null, attendance_taken_by: null,
  })
  vi.mocked(att.fetchRegister).mockResolvedValue({ marks: [], unavailable: [{ event_id: 'e1', member_id: 'b', reason: 'Exam' }] })
  vi.mocked(att.saveRegister).mockReset().mockResolvedValue()
})

function renderRegister() {
  render(
    <MemoryRouter initialEntries={['/roster/attendance/e1']}>
      <Routes><Route path="/roster/attendance/:eventId" element={<AttendancePage />} /></Routes>
    </MemoryRouter>,
  )
}

test('everyone starts present, and members who sent a reason start excused', async () => {
  renderRegister()
  const ada = await screen.findByRole('group', { name: 'Ada Obi' })
  expect(within(ada).getByRole('radio', { name: 'Present' })).toBeChecked()
  const bayo = screen.getByRole('group', { name: 'Bayo Ade' })
  expect(within(bayo).getByRole('radio', { name: 'Excused' })).toBeChecked()
  expect(within(bayo).getByRole('textbox', { name: 'Reason for Bayo Ade' })).toHaveValue('Exam')
})

test('saving stores only the misses', async () => {
  renderRegister()
  await userEvent.click(within(await screen.findByRole('group', { name: 'Ada Obi' })).getByRole('radio', { name: 'Absent' }))
  await userEvent.click(screen.getByRole('button', { name: 'Save register' }))
  expect(att.saveRegister).toHaveBeenCalledWith('e1', [
    { member_id: 'a', status: 'absent', note: null },
    { member_id: 'b', status: 'excused', note: 'Exam' },
  ])
  expect(await screen.findByText('Taken')).toBeInTheDocument()
})

test('the record page totals absences per member', async () => {
  vi.mocked(att.fetchTally).mockResolvedValue({ events: 6, rows: [{ member_id: 'a', absent: 2, excused: 1 }] })
  render(<MemoryRouter><AttendanceRecordPage /></MemoryRouter>)
  const ada = await screen.findByRole('row', { name: /Ada Obi/ })
  expect(within(ada).getByText('2')).toBeInTheDocument()
  expect(within(ada).getByText('1')).toBeInTheDocument()
  expect(screen.getByRole('row', { name: /Chi Eze/ })).toHaveTextContent('0')
  expect(screen.getByText(/6 registers taken/)).toBeInTheDocument()
})

test('reopening a register that was taken keeps people marked Present as Present', async () => {
  vi.mocked(att.fetchEvent).mockResolvedValue({
    id: 'e1', week_start: '2026-10-04', kind: 'monday_service', starts_at: '2026-10-05T17:00:00Z', attendance_taken_at: '2026-10-05T19:00:00Z', attendance_taken_by: 'ex',
  })
  renderRegister() // Bayo said "can't make it" but came, and was marked Present (no row)
  const bayo = await screen.findByRole('group', { name: 'Bayo Ade' })
  expect(within(bayo).getByRole('radio', { name: 'Present' })).toBeChecked()
})

test('switching someone from Excused to Absent does not save their hidden excuse as a note', async () => {
  renderRegister()
  await userEvent.click(within(await screen.findByRole('group', { name: 'Bayo Ade' })).getByRole('radio', { name: 'Absent' }))
  await userEvent.click(screen.getByRole('button', { name: 'Save register' }))
  expect(att.saveRegister).toHaveBeenCalledWith('e1', [{ member_id: 'b', status: 'absent', note: null }])
})
