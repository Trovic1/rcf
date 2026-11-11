import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import * as api from './api'
import EquipmentPage from './EquipmentPage'
import FaultReportPage from './FaultReportPage'
import * as faults from './faultsApi'

vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('../admin/api', () => ({ listMembers: vi.fn().mockResolvedValue([{ id: 'me', full_name: 'Obi Okafor' }, { id: 'ad', full_name: 'Tess Admin' }]) }))
vi.mock('./api', async (orig) => ({ ...(await orig<typeof import('./api')>()), fetchEquipment: vi.fn() }))
vi.mock('./faultsApi', async (orig) => ({
  ...(await orig<typeof import('./faultsApi')>()),
  fetchFaults: vi.fn(), reportFault: vi.fn(), setFaultStatus: vi.fn(), faultPhotoUrl: vi.fn(),
}))

const mixer: api.Equipment = { id: 'mx', name: 'Mixer', unit: 'sound', working: 1, needs_repair: 0, damaged: 0, notes: null, updated_at: '2026-10-09T10:00:00Z', updated_by: 'ad' }
const openFault: faults.FaultReport = {
  id: 'f1', reported_by: 'me', equipment_id: 'mx', title: 'Channel 3 dead', details: 'No sound since Sunday', photo_path: 'me/f1.jpg',
  status: 'open', fixed_by: null, fixed_at: null, created_at: '2026-11-10T17:00:00Z',
}

function as(role: 'organizer' | 'admin') {
  vi.mocked(useAuth).mockReturnValue({ member: { id: role === 'admin' ? 'ad' : 'me', role, status: 'approved' } } as never)
}
function Landing() {
  return <p>Equipment: {(useLocation().state as { flash?: string } | null)?.flash}</p>
}
function renderAt(path: string, list = <EquipmentPage />) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/equipment" element={list} />
        <Route path="/equipment/fault" element={<FaultReportPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.mocked(api.fetchEquipment).mockResolvedValue([mixer])
  vi.mocked(faults.fetchFaults).mockResolvedValue([openFault])
  vi.mocked(faults.reportFault).mockReset()
  vi.mocked(faults.setFaultStatus).mockReset().mockResolvedValue()
})

test('any member reports a fault with the equipment picked, and hears the executives were told', async () => {
  as('organizer')
  vi.mocked(faults.reportFault).mockResolvedValue({ id: 'f2', told: true })
  renderAt('/equipment/fault', <Landing />)
  await screen.findByRole('option', { name: 'Mixer (Sound)' })
  await userEvent.selectOptions(screen.getByLabelText('Equipment'), 'mx')
  await userEvent.type(screen.getByLabelText("What's wrong"), 'Fader 2 crackles')
  await userEvent.click(screen.getByRole('button', { name: 'Report fault' }))
  expect(faults.reportFault).toHaveBeenCalledWith({ title: 'Fader 2 crackles', details: '', equipment_id: 'mx', photo: null }, 'me')
  expect(await screen.findByText(/Fault reported. The executives have been told./)).toBeInTheDocument()
})

test('a fault needs a short description of what is wrong', async () => {
  as('organizer')
  renderAt('/equipment/fault')
  await userEvent.type(screen.getByLabelText("What's wrong"), 'x')
  await userEvent.click(screen.getByRole('button', { name: 'Report fault' }))
  expect(await screen.findByText(/Say what's wrong/)).toBeInTheDocument()
  expect(faults.reportFault).not.toHaveBeenCalled()
})

test('everyone sees open faults; organizers cannot mark them fixed', async () => {
  as('organizer')
  renderAt('/equipment')
  const list = await screen.findByRole('region', { name: 'Faults' })
  expect(await within(list).findByText('Channel 3 dead')).toBeInTheDocument()
  expect(await within(list).findByText(/Mixer · Obi Okafor/)).toBeInTheDocument()
  expect(within(list).queryByRole('button', { name: /Mark .* fixed/ })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Report a fault' })).toBeInTheDocument()
})

test('an admin marks a fault fixed', async () => {
  as('admin')
  renderAt('/equipment')
  const list = await screen.findByRole('region', { name: 'Faults' })
  await userEvent.click(await within(list).findByRole('button', { name: 'Mark Channel 3 dead fixed' }))
  expect(faults.setFaultStatus).toHaveBeenCalledWith('f1', 'fixed')
})

test('validation keeps titles short and details under 500', () => {
  expect(faults.validateFault({ title: 'ok!', details: '' })).toEqual({})
  expect(faults.validateFault({ title: 'x'.repeat(81), details: '' }).title).toMatch(/under 80/)
  expect(faults.validateFault({ title: 'Bulb gone', details: 'y'.repeat(501) }).details).toMatch(/500/)
})
