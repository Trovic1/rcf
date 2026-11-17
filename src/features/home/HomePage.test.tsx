import { render as rtlRender, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import userEvent from '@testing-library/user-event'
import { addToCalendar } from '../../lib/calendar'
import { useAuth } from '../../lib/auth/AuthProvider'
import type { Member } from '../../lib/types'
import { fetchNextDuty } from '../roster/api'
import HomePage from './HomePage'

vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('../roster/api', () => ({ fetchNextDuty: vi.fn() }))
vi.mock('../announcements/AnnouncementsFeed', () => ({ default: () => null }))
vi.mock('../../lib/calendar', () => ({ addToCalendar: vi.fn().mockResolvedValue(undefined) }))
vi.mock('./birthdaysApi', () => ({ fetchBirthdays: vi.fn().mockResolvedValue([]), saveMyBirthday: vi.fn() }))

const render = (ui: ReactElement) => rtlRender(<MemoryRouter>{ui}</MemoryRouter>)

const me: Member = {
  id: 'me', full_name: 'Ada Obi', phone: '+2348031234567', unit: null, level: 200,
  role: 'organizer', status: 'approved', created_at: '2026-10-01T00:00:00Z',
}

beforeEach(() => vi.mocked(useAuth).mockReturnValue({ member: me } as never))

// noon in Lagos, two calendar days from today (safe whenever the test runs)
const lagosToday = new Date(Date.now() + 3_600_000).toISOString().slice(0, 10)
const inTwoDays = new Date(Date.parse(`${lagosToday}T11:00:00Z`) + 2 * 86_400_000).toISOString()

test('shows the next service with my unit', async () => {
  vi.mocked(fetchNextDuty).mockResolvedValue({
    event: { id: 'e', week_start: '2026-10-04', kind: 'monday_service', starts_at: inTwoDays },
    assignment: { week_start: '2026-10-04', member_id: 'me', unit: 'stage', northgate: false },
  })
  render(<HomePage />)
  const duty = await screen.findByRole('article', { name: 'Next duty' })
  expect(await within(duty).findByText('Monday Service')).toBeInTheDocument()
  expect(within(duty).getByText('Stage')).toBeInTheDocument()
  expect(within(duty).getByText(/in 2 days/)).toBeInTheDocument()
})

test('a Northgate Sunday says Northgate', async () => {
  vi.mocked(fetchNextDuty).mockResolvedValue({
    event: { id: 'e', week_start: '2026-10-04', kind: 'sunday_service', starts_at: inTwoDays },
    assignment: { week_start: '2026-10-04', member_id: 'me', unit: 'power', northgate: true },
  })
  render(<HomePage />)
  expect(await screen.findByText('Northgate')).toBeInTheDocument()
})

test('the unit meeting is for everyone', async () => {
  vi.mocked(fetchNextDuty).mockResolvedValue({
    event: { id: 'e', week_start: '2026-10-04', kind: 'unit_meeting', starts_at: inTwoDays },
    assignment: { week_start: '2026-10-04', member_id: 'me', unit: 'power', northgate: false },
  })
  render(<HomePage />)
  expect(await screen.findByText('Everyone')).toBeInTheDocument()
})

test('with no published roster it waits', async () => {
  vi.mocked(fetchNextDuty).mockResolvedValue(null)
  render(<HomePage />)
  expect(await screen.findByText('Awaiting roster')).toBeInTheDocument()
})

test('without a connection it says so, instead of claiming the roster is not out', async () => {
  vi.mocked(fetchNextDuty).mockRejectedValue(new Error('TypeError: Failed to fetch'))
  render(<HomePage />)
  const duty = await screen.findByRole('article', { name: 'Next duty' })
  expect(await within(duty).findByText(/You're offline/)).toBeInTheDocument()
  expect(within(duty).queryByText('Awaiting roster')).not.toBeInTheDocument()
})

test('the next duty can be added to the calendar with my post', async () => {
  vi.mocked(fetchNextDuty).mockResolvedValue({
    event: { id: 'e', week_start: '2026-10-04', kind: 'monday_service', starts_at: inTwoDays },
    assignment: { week_start: '2026-10-04', member_id: 'me', unit: 'stage', northgate: false },
  })
  render(<HomePage />)
  const duty = await screen.findByRole('article', { name: 'Next duty' })
  await userEvent.click(await within(duty).findByRole('button', { name: 'Add to calendar' }))
  expect(addToCalendar).toHaveBeenCalledWith(expect.objectContaining({ id: 'e', title: 'Monday Service · Stage', start: inTwoDays }))
})
