import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { useAuth } from '../../lib/auth/AuthProvider'
import { QueueError } from '../../lib/offlineQueue'
import type { Member } from '../../lib/types'
import * as api from './api'
import PowerPage from './PowerPage'
import type { GeneratorRun } from './types'

vi.mock('../../lib/auth/AuthProvider', () => ({ useAuth: vi.fn() }))
vi.mock('./api', async (orig) => {
  const real = await orig<typeof import('./api')>()
  return {
    canLogPower: real.canLogPower,
    fetchMonth: vi.fn(),
    fetchServiceInputs: vi.fn(),
    fetchOpenRun: vi.fn(),
    fetchMemberNames: vi.fn(),
    fetchSettings: vi.fn(),
    executeOp: vi.fn(),
    deleteEntry: vi.fn(),
    fetchOnPowerDuty: vi.fn(),
  }
})

const member = (o: Partial<Member>): Member => ({
  id: 'me', full_name: 'Emeka Obi', phone: '+2348031234567', unit: 'power', level: 400,
  role: 'organizer', status: 'approved', created_at: '2026-10-01T00:00:00Z', ...o,
})

const openRun: GeneratorRun = {
  id: 'r1', client_id: 'c1', started_at: new Date(Date.now() - 90 * 60_000).toISOString(), stopped_at: null,
  started_by: 'u2', stopped_by: null, notes: null, created_at: new Date().toISOString(),
}

function setup(me: Member, opts: { open?: GeneratorRun | null; onDuty?: boolean } = {}) {
  vi.mocked(useAuth).mockReturnValue({ member: me } as never)
  const now = new Date()
  vi.mocked(api.fetchMonth).mockResolvedValue({
    runs: opts.open ? [opts.open] : [],
    fuel: [{
      id: 'f1', client_id: 'cf1', purchased_at: now.toISOString(), litres: 30.5, cost_naira: 36600, bought_by: 'u2',
      receipt_path: null, created_by: 'u2', created_at: now.toISOString(),
    }],
    maintenance: [],
  })
  vi.mocked(api.fetchServiceInputs).mockResolvedValue({ runs: [], maintenance: [] })
  vi.mocked(api.fetchOpenRun).mockResolvedValue(opts.open ?? null)
  vi.mocked(api.fetchMemberNames).mockResolvedValue({ me: me.full_name, u2: 'Grace Ade' })
  vi.mocked(api.fetchSettings).mockResolvedValue({ service_interval_hours: 100, fuel_price_per_litre: 1200 })
  vi.mocked(api.executeOp).mockReset().mockResolvedValue()
  vi.mocked(api.fetchOnPowerDuty).mockResolvedValue(opts.onDuty ?? false)
  localStorage.clear()
  render(<MemoryRouter><PowerPage /></MemoryRouter>)
}

beforeEach(() => vi.spyOn(window, 'confirm').mockReturnValue(true))

async function startFor(reason: string) {
  await userEvent.click(await screen.findByRole('button', { name: 'Start generator' }))
  await userEvent.click(screen.getByRole('button', { name: reason }))
  await userEvent.click(screen.getByRole('button', { name: 'Start generator now' }))
}

test('members who cannot log see the log read-only', async () => {
  setup(member({ unit: null, level: 200 }))
  expect(await screen.findByText(/Only admins and the Power unit can log/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Start generator' })).not.toBeInTheDocument()
})

test('a Power member starts the generator', async () => {
  setup(member({}))
  await screen.findByRole('button', { name: 'Start generator' })
  vi.mocked(api.fetchOpenRun).mockResolvedValue({ ...openRun, started_by: 'me' }) // what the server returns after the start
  await startFor('Service')
  expect(api.executeOp).toHaveBeenCalledWith(expect.objectContaining({ kind: 'start_run' }), 'me')
  expect(await screen.findByRole('button', { name: 'Stop generator' })).toBeInTheDocument()
})

test('stopping asks first and names who started it', async () => {
  setup(member({}), { open: openRun })
  const status = await screen.findByRole('region', { name: 'Generator' })
  expect(within(status).getByText(/Started by Grace Ade/)).toBeInTheDocument()
  await userEvent.click(within(status).getByRole('button', { name: 'Stop generator' }))
  expect(window.confirm).toHaveBeenCalled()
  expect(api.executeOp).toHaveBeenCalledWith(expect.objectContaining({ kind: 'stop_run', payload: expect.objectContaining({ run_client_id: 'c1' }) }), 'me')
})

test('without internet the start is kept on the phone', async () => {
  setup(member({}))
  vi.mocked(api.executeOp).mockRejectedValue(new QueueError('network', 'No internet connection.'))
  await startFor('Service')
  expect(await screen.findByText(/1 entry waiting to sync/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Stop generator' })).toBeInTheDocument()
})

test('a rejected start shows why', async () => {
  setup(member({}))
  vi.mocked(api.executeOp).mockRejectedValue(new QueueError('rejected', 'The generator is already running.'))
  await startFor('Service')
  expect(await screen.findByRole('alert')).toHaveTextContent('The generator is already running.')
})

test('shows this month\'s totals and the timeline', async () => {
  setup(member({}))
  const month = await screen.findByRole('region', { name: 'This month' })
  expect(within(month).getByText('₦36,600')).toBeInTheDocument()
  expect(within(month).getByText('30.5')).toBeInTheDocument()
  const log = screen.getByRole('region', { name: 'Log' })
  expect(within(log).getByText(/Grace Ade/)).toBeInTheDocument()
})

test('whoever is on Power duty this week can log', async () => {
  setup(member({ unit: null, level: 200 }), { onDuty: true })
  expect(await screen.findByRole('button', { name: 'Start generator' })).toBeInTheDocument()
})

test('starting asks why: a quick pick, saved with the run', async () => {
  setup(member({}))
  await userEvent.click(await screen.findByRole('button', { name: 'Start generator' }))
  const go = screen.getByRole('button', { name: 'Start generator now' })
  expect(go).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Rehearsal' }))
  await userEvent.click(go)
  expect(api.executeOp).toHaveBeenCalledWith(expect.objectContaining({ kind: 'start_run', payload: expect.objectContaining({ reason: 'Rehearsal' }) }), 'me')
})

test('any other reason can be typed', async () => {
  setup(member({}))
  await userEvent.click(await screen.findByRole('button', { name: 'Start generator' }))
  await userEvent.type(screen.getByLabelText('Or type the reason'), 'Wedding programme')
  await userEvent.click(screen.getByRole('button', { name: 'Start generator now' }))
  expect(api.executeOp).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ reason: 'Wedding programme' }) }), 'me')
})

test('a running generator shows what it was put on for', async () => {
  setup(member({}), { open: { ...openRun, reason: 'Rehearsal' } })
  const status = await screen.findByRole('region', { name: 'Generator' })
  expect(within(status).getByText(/For Rehearsal/)).toBeInTheDocument()
})
