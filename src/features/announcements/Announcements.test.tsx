import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import * as api from './api'
import AnnouncementsFeed from './AnnouncementsFeed'
import AnnouncementsPage from './AnnouncementsPage'
import ComposeAnnouncement from './ComposeAnnouncement'

vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('../../lib/share', () => ({ shareText: vi.fn() }))
vi.mock('./api', () => ({
  fetchAnnouncements: vi.fn(), fetchReadIds: vi.fn(), markRead: vi.fn(),
  createAnnouncement: vi.fn(), sendNow: vi.fn(), deleteAnnouncement: vi.fn(),
  fetchReceipts: vi.fn().mockResolvedValue(new Map()), fetchMemberNames: vi.fn().mockResolvedValue({}), nudgeUnread: vi.fn(),
}))

const sent: api.Announcement = {
  id: 'a1', title: 'Rehearsal moved', body: 'Rehearsal is now 4pm on Saturday.', audience_units: null,
  send_at: '2026-10-07T10:00:00Z', sent_at: '2026-10-07T10:00:05Z', recipients: 12, created_by: 'ex', created_at: '2026-10-07T10:00:00Z',
}
const scheduled: api.Announcement = { ...sent, id: 'a2', title: 'Fuel money', send_at: '2031-01-01T09:00:00Z', sent_at: null, recipients: 0, audience_units: ['power'] }

function as(role: 'organizer' | 'executive') {
  vi.mocked(useAuth).mockReturnValue({ member: { id: role === 'organizer' ? 'me' : 'ex', role, status: 'approved' } } as never)
}

beforeEach(() => {
  vi.mocked(api.fetchAnnouncements).mockResolvedValue([scheduled, sent])
  vi.mocked(api.fetchReadIds).mockResolvedValue(new Set())
  vi.mocked(api.markRead).mockReset().mockResolvedValue()
  vi.mocked(api.createAnnouncement).mockReset()
  vi.mocked(api.sendNow).mockReset()
  vi.mocked(api.deleteAnnouncement).mockReset().mockResolvedValue()
  vi.mocked(api.fetchReceipts).mockReset().mockResolvedValue(new Map())
  vi.mocked(api.fetchMemberNames).mockReset().mockResolvedValue({})
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})

test('the Home feed shows sent announcements with an unread mark, and opening one marks it read', async () => {
  as('organizer')
  render(<MemoryRouter><AnnouncementsFeed /></MemoryRouter>)
  const item = await screen.findByRole('button', { name: /Rehearsal moved/ })
  expect(within(item).getByText('New')).toBeInTheDocument()
  expect(screen.queryByText('Fuel money')).not.toBeInTheDocument() // scheduled, not on Home
  await userEvent.click(item)
  expect(await screen.findByText('Rehearsal is now 4pm on Saturday.')).toBeInTheDocument()
  expect(api.markRead).toHaveBeenCalledWith('a1', 'me')
})

test('executives see scheduled announcements and can cancel them', async () => {
  as('executive')
  render(<MemoryRouter><AnnouncementsPage /></MemoryRouter>)
  const fuel = await screen.findByRole('article', { name: 'Fuel money' })
  expect(within(fuel).getByText('Scheduled')).toBeInTheDocument()
  expect(within(fuel).getByText(/Power/)).toBeInTheDocument()
  await userEvent.click(within(fuel).getByRole('button', { name: 'Cancel Fuel money' }))
  expect(api.deleteAnnouncement).toHaveBeenCalledWith('a2')
  const rehearsal = screen.getByRole('article', { name: 'Rehearsal moved' })
  expect(within(rehearsal).getByText(/12 phones/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'New announcement' })).toBeInTheDocument()
})

test('members do not get the compose button', async () => {
  as('organizer')
  render(<MemoryRouter><AnnouncementsPage /></MemoryRouter>)
  await screen.findByRole('article', { name: 'Rehearsal moved' })
  expect(screen.queryByRole('link', { name: 'New announcement' })).not.toBeInTheDocument()
})

function Landing() {
  return <p>List: {(useLocation().state as { flash?: string } | null)?.flash}</p>
}

function renderCompose() {
  as('executive')
  render(
    <MemoryRouter initialEntries={['/announcements/new']}>
      <Routes>
        <Route path="/announcements" element={<Landing />} />
        <Route path="/announcements/new" element={<ComposeAnnouncement />} />
      </Routes>
    </MemoryRouter>,
  )
}

test('sending now to chosen units pushes it straight away', async () => {
  vi.mocked(api.createAnnouncement).mockResolvedValue({ ...sent, id: 'new' })
  vi.mocked(api.sendNow).mockResolvedValue(5)
  renderCompose()
  await userEvent.type(screen.getByLabelText('Title'), 'Bring extension cables')
  await userEvent.type(screen.getByLabelText('Message'), 'Sound and Power, bring your cables on Sunday.')
  await userEvent.click(screen.getByRole('radio', { name: 'Chosen units' }))
  await userEvent.click(screen.getByRole('checkbox', { name: 'Sound' }))
  await userEvent.click(screen.getByRole('checkbox', { name: 'Power' }))
  await userEvent.click(screen.getByRole('button', { name: 'Send now' }))
  expect(api.createAnnouncement).toHaveBeenCalledWith(
    expect.objectContaining({ title: 'Bring extension cables', audience_units: ['sound', 'power'] }), 'ex',
  )
  expect(api.sendNow).toHaveBeenCalledWith('new')
  expect(await screen.findByText(/List: Sent to 5 phones/)).toBeInTheDocument()
})

test('a scheduled announcement is saved for later, not sent', async () => {
  vi.mocked(api.createAnnouncement).mockResolvedValue({ ...scheduled, id: 'later' })
  renderCompose()
  await userEvent.type(screen.getByLabelText('Title'), 'Fuel money')
  await userEvent.type(screen.getByLabelText('Message'), 'Contribute by Friday.')
  await userEvent.click(screen.getByRole('radio', { name: 'Schedule' }))
  await userEvent.clear(screen.getByLabelText('Send at'))
  await userEvent.type(screen.getByLabelText('Send at'), '2031-01-01T10:00')
  await userEvent.click(screen.getByRole('button', { name: 'Schedule' }))
  expect(api.createAnnouncement).toHaveBeenCalledWith(expect.objectContaining({ audience_units: null, send_at: '2031-01-01T09:00:00.000Z' }), 'ex')
  expect(api.sendNow).not.toHaveBeenCalled()
  expect(await screen.findByText(/List: Scheduled/)).toBeInTheDocument()
})

test('a title and message are required, and units must be picked', async () => {
  renderCompose()
  await userEvent.click(screen.getByRole('radio', { name: 'Chosen units' }))
  await userEvent.click(screen.getByRole('button', { name: 'Send now' }))
  expect(await screen.findByText('Give it a short title.')).toBeInTheDocument()
  expect(screen.getByText('Write the message.')).toBeInTheDocument()
  expect(screen.getByText('Pick at least one unit.')).toBeInTheDocument()
  expect(api.createAnnouncement).not.toHaveBeenCalled()
})

async function fillAndSend() {
  renderCompose()
  await userEvent.type(screen.getByLabelText('Title'), 'Bring extension cables')
  await userEvent.type(screen.getByLabelText('Message'), 'Bring your cables on Sunday.')
  await userEvent.click(screen.getByRole('button', { name: 'Send now' }))
}

test('"send now" leaves the time to the server, so a phone with the wrong clock cannot delay it', async () => {
  vi.mocked(api.createAnnouncement).mockResolvedValue({ ...sent, id: 'new' })
  vi.mocked(api.sendNow).mockResolvedValue(5)
  await fillAndSend()
  expect(vi.mocked(api.createAnnouncement).mock.calls[0][0]).not.toHaveProperty('send_at')
})

test('once saved, a failed push does not invite a second tap: it says it will go out shortly', async () => {
  vi.mocked(api.createAnnouncement).mockResolvedValue({ ...sent, id: 'new' })
  vi.mocked(api.sendNow).mockRejectedValue(new Error('Saved, but could not reach the notification service. It will go out within 15 minutes.'))
  await fillAndSend()
  expect(await screen.findByText(/List: Saved, but could not reach/)).toBeInTheDocument()
})

test('the same announcement twice is refused with a clear message', async () => {
  vi.mocked(api.createAnnouncement).mockRejectedValue(new Error('This announcement was already sent a few minutes ago'))
  await fillAndSend()
  expect(await screen.findByRole('alert')).toHaveTextContent('already sent a few minutes ago')
})

test('a cleared schedule time is asked for instead of doing nothing', async () => {
  renderCompose()
  await userEvent.type(screen.getByLabelText('Title'), 'Rehearsal')
  await userEvent.type(screen.getByLabelText('Message'), 'Saturday 4pm')
  await userEvent.click(screen.getByRole('radio', { name: /Later|Schedule/ }))
  await userEvent.clear(screen.getByLabelText('Send at'))
  await userEvent.click(screen.getByRole('button', { name: /Schedule/ }))
  expect(await screen.findByText('Pick the date and time.')).toBeInTheDocument()
  expect(api.createAnnouncement).not.toHaveBeenCalled()
})

test('executives see who has read it, and remind the rest', async () => {
  as('executive')
  vi.mocked(api.fetchReceipts).mockResolvedValue(new Map([['a1', { recipients: ['m1', 'm2', 'm3'], readers: ['m2'] }]]))
  vi.mocked(api.fetchMemberNames).mockResolvedValue({ m1: 'Ada Obi', m2: 'Bayo Ade', m3: 'Chi Eze' })
  vi.mocked(api.nudgeUnread).mockResolvedValue({ sent: 2, unread: 2, nudgedAt: new Date().toISOString() })
  render(<MemoryRouter><AnnouncementsPage /></MemoryRouter>)
  const rehearsal = await screen.findByRole('article', { name: 'Rehearsal moved' })
  const toggle = await within(rehearsal).findByRole('button', { name: /Read by 1 of 3/ })
  await userEvent.click(toggle)
  expect(within(rehearsal).getByText('Ada Obi, Chi Eze')).toBeInTheDocument()
  await userEvent.click(within(rehearsal).getByRole('button', { name: 'Remind 2' }))
  expect(api.nudgeUnread).toHaveBeenCalledWith('a1')
  expect(await within(rehearsal).findByText('Reminded 2 members.')).toBeInTheDocument()
  // once reminded, the button waits an hour
  expect(within(rehearsal).getByRole('button', { name: 'Remind 2' })).toBeDisabled()
})

test('organizers never see read receipts', async () => {
  as('organizer')
  render(<MemoryRouter><AnnouncementsPage /></MemoryRouter>)
  await screen.findByRole('article', { name: 'Rehearsal moved' })
  expect(screen.queryByRole('button', { name: /Read by/ })).not.toBeInTheDocument()
  expect(api.fetchReceipts).not.toHaveBeenCalled()
})

test('if read receipts cannot load, the list still shows without an error', async () => {
  as('executive')
  vi.mocked(api.fetchReceipts).mockRejectedValue(new Error('offline'))
  render(<MemoryRouter><AnnouncementsPage /></MemoryRouter>)
  const rehearsal = await screen.findByRole('article', { name: 'Rehearsal moved' })
  expect(await within(rehearsal).findByText(/12 phones/)).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
