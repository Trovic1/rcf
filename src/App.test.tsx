import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import App from './App'
import { useAuth } from './lib/auth/AuthProvider'
import type { Member } from './lib/types'

vi.mock('./lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('./features/auth/api', () => ({ signIn: vi.fn(), signUp: vi.fn() }))
vi.mock('./features/roster/api', () => ({ fetchNextDuty: vi.fn().mockResolvedValue(null) }))
vi.mock('./features/announcements/AnnouncementsFeed', () => ({ default: () => null }))
vi.mock('./features/admin/GeneratorSettings', () => ({ default: () => null }))
vi.mock('./features/admin/api', () => ({ listMembers: vi.fn().mockResolvedValue([]), updateMember: vi.fn() }))

const member = (overrides: Partial<Member> = {}): Member => ({
  id: 'u1', full_name: 'Ada Obi', phone: '+2348031234567', unit: null, level: 200,
  role: 'organizer', status: 'approved', created_at: '2026-10-06T00:00:00Z',
  department: 'Physics', dob: '2004-05-01', lodge: 'Grace Lodge', gate: 'south', ...overrides,
})

function renderWith(state: { session?: object | null; member?: Member | null; loading?: boolean; error?: boolean }, path = '/') {
  vi.mocked(useAuth).mockReturnValue({
    session: (state.session === undefined ? {} : state.session) as never,
    member: state.member ?? null, loading: state.loading ?? false, error: state.error ?? false,
    refreshMember: vi.fn(), patchMember: vi.fn(), signOut: vi.fn(),
  })
  render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
}

test('signed out shows sign in', () => {
  renderWith({ session: null })
  expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
})

test('pending member sees the waiting screen', () => {
  renderWith({ member: member({ status: 'pending' }) })
  expect(screen.getByRole('heading', { name: 'Waiting for approval' })).toBeInTheDocument()
})

test('server unreachable shows a retry screen', () => {
  renderWith({ error: true })
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
})

test('organizer sees five tabs, including Equipment, and no Admin', () => {
  renderWith({ member: member() })
  for (const tab of ['Home', 'OBS', 'Power', 'Roster', 'Equipment']) expect(screen.getByRole('link', { name: tab })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
})

test('organizer visiting /admin is sent home', () => {
  renderWith({ member: member() }, '/admin')
  expect(screen.getByRole('heading', { name: /Home, Ada/ })).toBeInTheDocument()
})

test('an executive is also an admin and sees the Admin tab', () => {
  renderWith({ member: member({ role: 'executive' }) })
  expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument()
})

test('admin sees the Admin tab', () => {
  renderWith({ member: member({ role: 'admin' }) })
  expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument()
})

test('losing the connection shows an offline banner, and it clears when back', async () => {
  const { act } = await import('@testing-library/react')
  renderWith({ member: member() })
  const setOnline = (on: boolean) => act(() => {
    Object.defineProperty(navigator, 'onLine', { value: on, configurable: true })
    window.dispatchEvent(new Event(on ? 'online' : 'offline'))
  })
  setOnline(false)
  expect(screen.getByRole('status', { name: 'Offline' })).toHaveTextContent(/You're offline/)
  setOnline(true)
  expect(screen.queryByRole('status', { name: 'Offline' })).not.toBeInTheDocument()
})

test('an approved member without bio-data fills it in before using the app', () => {
  renderWith({ member: member({ department: null, dob: null, lodge: null, gate: null }) })
  expect(screen.getByRole('heading', { name: 'Complete your bio-data' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Home' })).not.toBeInTheDocument()
})
