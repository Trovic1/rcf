import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import { sendTestNotification } from '../../lib/push'
import RemindersPage from './RemindersPage'
import { fetchRules, updateRule } from './remindersApi'

vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('../../lib/push', () => ({ sendTestNotification: vi.fn() }))
vi.mock('./remindersApi', async (orig) => ({ ...(await orig<typeof import('./remindersApi')>()), fetchRules: vi.fn(), updateRule: vi.fn() }))
vi.mock('./api', () => ({ fetchServiceTimes: vi.fn().mockResolvedValue({ sunday_service_time: '06:40:00', weekday_service_time: '18:00:00', meeting_time: '17:00:00', setup_time: '15:00' }) }))

const rules = [
  { event_kind: 'sunday_service' as const, days_before: 1, send_time: '20:00:00', enabled: true },
  { event_kind: 'monday_service' as const, days_before: 0, send_time: '14:00:00', enabled: true },
  { event_kind: 'wednesday_service' as const, days_before: 0, send_time: '14:00:00', enabled: true },
  { event_kind: 'unit_meeting' as const, days_before: 0, send_time: '12:00:00', enabled: true },
]

function setup(role: 'organizer' | 'executive') {
  vi.mocked(useAuth).mockReturnValue({ member: { id: 'me', role, status: 'approved' } } as never)
  vi.mocked(fetchRules).mockResolvedValue(rules)
  vi.mocked(updateRule).mockReset().mockImplementation(async (kind, patch) => ({ ...rules.find((r) => r.event_kind === kind)!, ...patch }))
  render(<MemoryRouter><RemindersPage /></MemoryRouter>)
}

test('executives see and change when each reminder goes out', async () => {
  setup('executive')
  const sunday = await screen.findByRole('group', { name: 'Sunday Service reminder' })
  expect(within(sunday).getByRole('combobox', { name: 'When' })).toHaveValue('1')
  expect(within(sunday).getByLabelText('Time')).toHaveValue('20:00')
  const monday = screen.getByRole('group', { name: 'Monday Service reminder' })
  await userEvent.selectOptions(within(monday).getByRole('combobox', { name: 'When' }), '1')
  expect(updateRule).toHaveBeenCalledWith('monday_service', { days_before: 1 })
  await userEvent.click(within(screen.getByRole('group', { name: 'Unit Meeting reminder' })).getByRole('checkbox', { name: 'On' }))
  expect(updateRule).toHaveBeenCalledWith('unit_meeting', { enabled: false })
})

test('organizers can read the schedule but not change it', async () => {
  setup('organizer')
  const sunday = await screen.findByRole('group', { name: 'Sunday Service reminder' })
  expect(within(sunday).getByRole('combobox', { name: 'When' })).toBeDisabled()
})

test('anyone can send themselves a test notification', async () => {
  setup('organizer')
  vi.mocked(sendTestNotification).mockResolvedValue('Sent. Check your notifications.')
  await userEvent.click(await screen.findByRole('button', { name: 'Send me a test notification' }))
  expect(await screen.findByText('Sent. Check your notifications.')).toBeInTheDocument()
})

test('a same-day Sunday reminder at 20:00 is refused with the reason, not saved to never fire', async () => {
  setup('executive')
  const sunday = await screen.findByRole('group', { name: 'Sunday Service reminder' })
  await userEvent.selectOptions(within(sunday).getByRole('combobox', { name: 'When' }), '0')
  expect(await screen.findByRole('alert')).toHaveTextContent(/after the start \(06:40\)/)
  expect(updateRule).not.toHaveBeenCalled()
  expect(within(sunday).getByRole('combobox', { name: 'When' })).toHaveValue('1')
})
