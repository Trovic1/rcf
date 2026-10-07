import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AdminPage from './AdminPage'
import { listMembers, updateMember } from './api'
import { useAuth } from '../../lib/auth/AuthProvider'
import type { Member } from '../../lib/types'

vi.mock('./api', () => ({ listMembers: vi.fn(), updateMember: vi.fn() }))
vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))

const m = (o: Partial<Member>): Member => ({
  id: 'x', full_name: 'X', phone: '+2348031234567', unit: null, level: 200,
  role: 'organizer', status: 'approved', created_at: '2026-10-06T00:00:00Z', ...o,
})

const me = m({ id: 'me', full_name: 'Aniekan Victory', role: 'admin', level: 400, unit: 'multimedia' })
const newbie = m({ id: 'p1', full_name: 'New Person', status: 'pending' })
const organizer = m({ id: 'o1', full_name: 'Ada Obi' })
const fourHundred = m({ id: 'f1', full_name: 'Tunde Ade', level: 400, unit: 'sound' })

beforeEach(() => {
  vi.mocked(useAuth).mockReturnValue({ member: me } as never)
  vi.mocked(listMembers).mockResolvedValue([me, newbie, organizer, fourHundred])
  vi.mocked(updateMember).mockReset()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

test('approving a pending sign-up moves them into the members list', async () => {
  vi.mocked(updateMember).mockResolvedValue({ ...newbie, status: 'approved' })
  render(<AdminPage />)
  const pending = await screen.findByRole('region', { name: 'Pending sign-ups' })
  await userEvent.click(within(pending).getByRole('button', { name: 'Approve New Person' }))
  expect(updateMember).toHaveBeenCalledWith('p1', { status: 'approved' })
  expect(await within(screen.getByRole('region', { name: 'Members' })).findByText('New Person')).toBeInTheDocument()
})

test('an admin cannot change their own role or deactivate themselves', async () => {
  render(<AdminPage />)
  const members = await screen.findByRole('region', { name: 'Members' })
  expect(within(members).queryByRole('combobox', { name: 'Role for Aniekan Victory' })).not.toBeInTheDocument()
  expect(within(members).queryByRole('button', { name: 'Deactivate Aniekan Victory' })).not.toBeInTheDocument()
  expect(within(members).getByRole('button', { name: 'Deactivate Ada Obi' })).toBeInTheDocument()
})

test('choosing a role asks first, then saves it', async () => {
  vi.mocked(updateMember).mockResolvedValue({ ...organizer, role: 'executive' })
  render(<AdminPage />)
  const members = await screen.findByRole('region', { name: 'Members' })
  await userEvent.selectOptions(within(members).getByRole('combobox', { name: 'Role for Ada Obi' }), 'executive')
  expect(window.confirm).toHaveBeenCalled()
  expect(updateMember).toHaveBeenCalledWith('o1', { role: 'executive' })
})

test('only 400L members get a unit picker; others show their placement', async () => {
  render(<AdminPage />)
  const members = await screen.findByRole('region', { name: 'Members' })
  expect(within(members).getByRole('combobox', { name: 'Unit for Tunde Ade' })).toBeInTheDocument()
  expect(within(members).queryByRole('combobox', { name: 'Unit for Ada Obi' })).not.toBeInTheDocument()
  expect(within(members).getAllByText('Rotates weekly').length).toBeGreaterThan(0)
})

test('moving a member off 400L clears their unit, moving onto 400L assigns one', async () => {
  vi.mocked(updateMember).mockImplementation(async (id, patch) => ({ ...(id === 'f1' ? fourHundred : organizer), ...patch }))
  render(<AdminPage />)
  const members = await screen.findByRole('region', { name: 'Members' })
  await userEvent.selectOptions(within(members).getByRole('combobox', { name: 'Level for Tunde Ade' }), '500')
  expect(updateMember).toHaveBeenCalledWith('f1', { level: 500, unit: null })
  await userEvent.selectOptions(within(members).getByRole('combobox', { name: 'Level for Ada Obi' }), '400')
  expect(updateMember).toHaveBeenCalledWith('o1', { level: 400, unit: 'sound' })
})

test('shows the server error when an update is refused', async () => {
  vi.mocked(updateMember).mockRejectedValue(new Error('At least one approved admin is required'))
  render(<AdminPage />)
  const members = await screen.findByRole('region', { name: 'Members' })
  await userEvent.click(within(members).getByRole('button', { name: 'Deactivate Ada Obi' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('At least one approved admin is required')
})
