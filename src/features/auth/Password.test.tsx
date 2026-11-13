import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import App from '../../App'
import { useAuth } from '../../lib/auth/AuthProvider'
import type { Member } from '../../lib/types'
import AdminPage from '../admin/AdminPage'
import { listMembers } from '../admin/api'
import MyPassword from '../home/MyPassword'
import { changePassword, newPasswordProblem, resetMemberPassword } from './passwordApi'
import SignInPage from './SignInPage'

vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('./api', () => ({ signIn: vi.fn(), signUp: vi.fn() }))
vi.mock('../../lib/share', () => ({ shareText: vi.fn() }))
vi.mock('../admin/api', () => ({ listMembers: vi.fn(), updateMember: vi.fn() }))
vi.mock('../admin/GeneratorSettings', () => ({ default: () => null }))
vi.mock('./passwordApi', async (orig) => ({
  ...(await orig<typeof import('./passwordApi')>()),
  changePassword: vi.fn(), resetMemberPassword: vi.fn(),
}))

const member = (overrides: Partial<Member> = {}): Member => ({
  id: 'u1', full_name: 'Ada Obi', phone: '+2348031234567', unit: null, level: 200,
  role: 'organizer', status: 'approved', created_at: '2026-10-06T00:00:00Z', ...overrides,
})

beforeEach(() => {
  vi.mocked(changePassword).mockReset().mockResolvedValue()
  vi.mocked(resetMemberPassword).mockReset()
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

test('new passwords need 8+ characters and must match', () => {
  expect(newPasswordProblem('short', 'short')).toBe('Use at least 8 characters.')
  expect(newPasswordProblem('longenough', 'different1')).toBe('The two passwords do not match.')
  expect(newPasswordProblem('longenough', 'longenough')).toBeNull()
})

test('the sign-in page explains what to do about a forgotten password', async () => {
  render(<MemoryRouter><SignInPage /></MemoryRouter>)
  await userEvent.click(screen.getByRole('button', { name: 'Forgot password?' }))
  expect(screen.getByText(/Ask an admin or executive to reset it/)).toBeInTheDocument()
})

test('after an admin reset, the member must choose a new password before using the app', async () => {
  vi.mocked(useAuth).mockReturnValue({
    session: { user: { user_metadata: { must_change_password: true } } } as never, member: member(), loading: false, error: false,
    refreshMember: vi.fn(), patchMember: vi.fn(), signOut: vi.fn(),
  })
  render(<MemoryRouter><App /></MemoryRouter>)
  expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Home' })).not.toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('New password'), 'myNewPass1')
  await userEvent.type(screen.getByLabelText('Confirm new password'), 'myNewPass1')
  await userEvent.click(screen.getByRole('button', { name: 'Save and continue' }))
  expect(changePassword).toHaveBeenCalledWith('myNewPass1')
})

test('anyone can change their password from the Member pass', async () => {
  render(<MyPassword />)
  await userEvent.click(screen.getByRole('button', { name: 'Change' }))
  await userEvent.type(screen.getByLabelText('New password'), 'abc')
  await userEvent.type(screen.getByLabelText('Confirm new password'), 'abc')
  await userEvent.click(screen.getByRole('button', { name: 'Save new password' }))
  expect(await screen.findByText('Use at least 8 characters.')).toBeInTheDocument()
  expect(changePassword).not.toHaveBeenCalled()
  await userEvent.clear(screen.getByLabelText('New password'))
  await userEvent.clear(screen.getByLabelText('Confirm new password'))
  await userEvent.type(screen.getByLabelText('New password'), 'longerPass9')
  await userEvent.type(screen.getByLabelText('Confirm new password'), 'longerPass9')
  await userEvent.click(screen.getByRole('button', { name: 'Save new password' }))
  expect(changePassword).toHaveBeenCalledWith('longerPass9')
  expect(await screen.findByText('Changed')).toBeInTheDocument()
})

const admin = member({ id: 'ad', full_name: 'Tess Admin', role: 'admin', level: 500 })
const exec = member({ id: 'ex', full_name: 'Eze Exec', role: 'executive', level: 500 })
const org = member({ id: 'o1', full_name: 'Obi Okafor' })

test('an admin resets a member password and can send the temporary one on WhatsApp', async () => {
  vi.mocked(useAuth).mockReturnValue({ member: admin } as never)
  vi.mocked(listMembers).mockResolvedValue([admin, exec, org])
  vi.mocked(resetMemberPassword).mockResolvedValue('k7mq2-9xtbe')
  render(<AdminPage />)
  await userEvent.click(await screen.findByRole('button', { name: 'Reset password for Obi Okafor' }))
  expect(resetMemberPassword).toHaveBeenCalledWith('o1')
  const box = await screen.findByRole('status')
  expect(within(box).getByText('k7mq2-9xtbe')).toBeInTheDocument()
  expect(within(box).getByRole('button', { name: /Send on WhatsApp/ })).toBeInTheDocument()
  // admins can reset executives too, but not themselves
  expect(screen.getByRole('button', { name: 'Reset password for Eze Exec' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Reset password for Tess Admin' })).not.toBeInTheDocument()
})

test("an executive can only reset organizers' passwords", async () => {
  vi.mocked(useAuth).mockReturnValue({ member: exec } as never)
  vi.mocked(listMembers).mockResolvedValue([admin, exec, org])
  render(<AdminPage />)
  expect(await screen.findByRole('button', { name: 'Reset password for Obi Okafor' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Reset password for Tess Admin' })).not.toBeInTheDocument()
})
