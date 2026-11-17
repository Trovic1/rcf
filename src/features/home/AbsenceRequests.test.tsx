import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useAuth } from '../../lib/auth/AuthProvider'
import type { Member } from '../../lib/types'
import AdminPage from '../admin/AdminPage'
import { listMembers, updateMember } from '../admin/api'
import { decideAbsence, fetchPendingRequests, type AbsenceRequest } from '../roster/attendanceApi'
import EventRow from '../roster/EventRow'
import AbsenceRequests from './AbsenceRequests'

vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('../admin/api', () => ({ listMembers: vi.fn(), updateMember: vi.fn() }))
vi.mock('../admin/GeneratorSettings', () => ({ default: () => null }))
vi.mock('../roster/attendanceApi', () => ({
  fetchPendingRequests: vi.fn(), decideAbsence: vi.fn(), markUnavailable: vi.fn(), withdrawUnavailable: vi.fn(),
}))

const soon = new Date(Date.now() + 86_400_000).toISOString()
const request: AbsenceRequest = {
  event_id: 'e1', member_id: 'o1', reason: 'Exam that evening', status: 'pending', created_at: '',
  event: { id: 'e1', week_start: '2026-11-15', kind: 'monday_service', starts_at: soon },
}
const m = (o: Partial<Member>): Member => ({
  id: 'x', full_name: 'X', phone: '+2348031234567', unit: null, level: 200, role: 'organizer', status: 'approved', created_at: '', ...o,
})

beforeEach(() => {
  vi.mocked(listMembers).mockResolvedValue([m({ id: 'o1', full_name: 'Obi Okafor' })])
  vi.mocked(fetchPendingRequests).mockResolvedValue([request])
  vi.mocked(decideAbsence).mockReset().mockResolvedValue()
})

test('an approver sees the request and accepts it', async () => {
  render(<AbsenceRequests />)
  const card = await screen.findByRole('region', { name: "Can't-make-it requests" })
  expect(await within(card).findByText('Obi Okafor')).toBeInTheDocument()
  expect(within(card).getByText('Reason: Exam that evening')).toBeInTheDocument()
  await userEvent.click(within(card).getByRole('button', { name: "Accept Obi Okafor's request" }))
  expect(decideAbsence).toHaveBeenCalledWith('e1', 'o1', 'accepted', '')
})

test('an approver denies it with a note', async () => {
  render(<AbsenceRequests />)
  const card = await screen.findByRole('region', { name: "Can't-make-it requests" })
  await userEvent.click(await within(card).findByRole('button', { name: "Deny Obi Okafor's request" }))
  await userEvent.type(within(card).getByLabelText('Note for Obi Okafor'), 'We need you on Sound')
  await userEvent.click(within(card).getByRole('button', { name: 'Deny' }))
  expect(decideAbsence).toHaveBeenCalledWith('e1', 'o1', 'denied', 'We need you on Sound')
})

test('nothing shows when no request is waiting', async () => {
  vi.mocked(fetchPendingRequests).mockResolvedValue([])
  render(<AbsenceRequests />)
  await new Promise((r) => setTimeout(r, 10))
  expect(screen.queryByRole('region', { name: "Can't-make-it requests" })).not.toBeInTheDocument()
})

test('the member sees whether their request is waiting, accepted or denied', () => {
  const ev = request.event
  const row = (u: Parameters<typeof EventRow>[0]['unavailable']) =>
    render(<ul><EventRow event={ev} memberId="o1" isExec={false} unavailable={u} onChange={() => {}} /></ul>)
  const a = row({ event_id: 'e1', member_id: 'o1', reason: 'Exam', status: 'pending' })
  expect(screen.getByText("Can't make it: waiting for approval")).toBeInTheDocument()
  a.unmount()
  const b = row({ event_id: 'e1', member_id: 'o1', reason: 'Exam', status: 'accepted' })
  expect(screen.getByText('Excused ✓')).toBeInTheDocument()
  b.unmount()
  row({ event_id: 'e1', member_id: 'o1', reason: 'Exam', status: 'denied', decision_note: 'We need you' })
  expect(screen.getByText('Request denied: you are still expected')).toBeInTheDocument()
  expect(screen.getByText('Note: We need you')).toBeInTheDocument()
})

test('admins choose the approvers with a switch on each member', async () => {
  const admin = m({ id: 'ad', full_name: 'Tess Admin', role: 'admin', level: 500 })
  const gideon = m({ id: 'g1', full_name: 'Arinze Gideon', level: 400, unit: 'sound' })
  vi.mocked(useAuth).mockReturnValue({ member: admin } as never)
  vi.mocked(listMembers).mockResolvedValue([admin, gideon])
  vi.mocked(updateMember).mockResolvedValue({ ...gideon, approves_absences: true })
  render(<AdminPage />)
  await userEvent.click(await screen.findByRole('checkbox', { name: "Arinze Gideon approves can't-make-it requests" }))
  expect(updateMember).toHaveBeenCalledWith('g1', { approves_absences: true })
})
