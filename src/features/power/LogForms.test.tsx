import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import * as api from './api'
import FuelForm from './FuelForm'
import MaintenanceForm from './MaintenanceForm'
import { submitOp } from './sync'

vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('./sync', () => ({ submitOp: vi.fn() }))
vi.mock('./api', async (orig) => {
  const real = await orig<typeof import('./api')>()
  return { canLogPower: real.canLogPower, fetchMemberNames: vi.fn(), fetchSettings: vi.fn(), uploadReceipt: vi.fn(), fetchOnPowerDuty: vi.fn().mockResolvedValue(false) }
})

function PowerHome() {
  const location = useLocation()
  return <p>Power home: {(location.state as { flash?: string } | null)?.flash}</p>
}

function renderAt(path: string) {
  vi.mocked(useAuth).mockReturnValue({
    member: { id: 'me', full_name: 'Emeka Obi', role: 'organizer', unit: 'power', level: 400, status: 'approved' },
  } as never)
  vi.mocked(api.fetchMemberNames).mockResolvedValue({ me: 'Emeka Obi', u2: 'Grace Ade' })
  vi.mocked(api.fetchSettings).mockResolvedValue({ service_interval_hours: 100, fuel_price_per_litre: 1200 })
  vi.mocked(submitOp).mockReset().mockResolvedValue('saved')
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/power" element={<PowerHome />} />
        <Route path="/power/fuel" element={<FuelForm />} />
        <Route path="/power/maintenance" element={<MaintenanceForm />} />
      </Routes>
    </MemoryRouter>,
  )
}

test('litres fill in the cost from the fuel price, and the entry is saved', async () => {
  renderAt('/power/fuel')
  await userEvent.type(await screen.findByLabelText('Litres'), '20')
  expect(screen.getByLabelText('Cost (₦)')).toHaveValue(24000)
  await userEvent.click(screen.getByRole('button', { name: 'Save fuel' }))
  expect(submitOp).toHaveBeenCalledWith(
    expect.objectContaining({
      kind: 'fuel',
      payload: expect.objectContaining({ litres: 20, cost_naira: 24000, bought_by: 'me', receipt_path: null }),
    }),
    'me',
  )
  expect(await screen.findByText(/Power home: Fuel saved/)).toBeInTheDocument()
})

test('a typed cost is not overwritten by the litres', async () => {
  renderAt('/power/fuel')
  await userEvent.type(await screen.findByLabelText('Cost (₦)'), '25000')
  await userEvent.type(screen.getByLabelText('Litres'), '20')
  expect(screen.getByLabelText('Cost (₦)')).toHaveValue(25000)
})

test('zero litres is refused', async () => {
  renderAt('/power/fuel')
  await screen.findByLabelText('Litres')
  await userEvent.click(screen.getByRole('button', { name: 'Save fuel' }))
  expect(await screen.findByText('Enter the litres bought.')).toBeInTheDocument()
  expect(submitOp).not.toHaveBeenCalled()
})

test('offline saves say they are waiting to sync', async () => {
  renderAt('/power/fuel')
  vi.mocked(submitOp).mockResolvedValue('queued')
  await userEvent.type(await screen.findByLabelText('Litres'), '10')
  await userEvent.click(screen.getByRole('button', { name: 'Save fuel' }))
  expect(await screen.findByText(/waiting to sync/)).toBeInTheDocument()
})

test('maintenance is saved with its type, cost and notes', async () => {
  renderAt('/power/maintenance')
  await userEvent.selectOptions(await screen.findByLabelText('Type'), 'servicing')
  await userEvent.type(screen.getByLabelText('Cost (₦)'), '15000')
  await userEvent.type(screen.getByLabelText('Notes'), 'Changed filters')
  await userEvent.click(screen.getByRole('button', { name: 'Save maintenance' }))
  expect(submitOp).toHaveBeenCalledWith(
    expect.objectContaining({ kind: 'maintenance', payload: expect.objectContaining({ kind: 'servicing', cost_naira: 15000, notes: 'Changed filters' }) }),
    'me',
  )
})

test('a cleared date/time is asked for, nothing is saved and no photo is uploaded', async () => {
  renderAt('/power/fuel')
  await userEvent.type(await screen.findByLabelText('Litres'), '20')
  await userEvent.clear(screen.getByLabelText('When'))
  await userEvent.click(screen.getByRole('button', { name: 'Save fuel' }))
  expect(await screen.findByText('Pick the date and time.')).toBeInTheDocument()
  expect(submitOp).not.toHaveBeenCalled()
  expect(api.uploadReceipt).not.toHaveBeenCalled()
})

test('maintenance with a cleared date/time is asked for too', async () => {
  renderAt('/power/maintenance')
  await userEvent.clear(await screen.findByLabelText('When'))
  await userEvent.click(screen.getByRole('button', { name: /Save/ }))
  expect(await screen.findByText('Pick the date and time.')).toBeInTheDocument()
  expect(submitOp).not.toHaveBeenCalled()
})
