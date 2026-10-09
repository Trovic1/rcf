import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { shareText } from '../../lib/share'
import { lagosYearMonth } from '../../ui/format'
import * as api from './api'
import PowerSummaryPage from './PowerSummaryPage'

vi.mock('../../lib/share', () => ({ shareText: vi.fn(), shareFile: vi.fn() }))
vi.mock('./report', () => ({ buildPowerPdf: vi.fn() }))
vi.mock('./api', () => ({ fetchMonth: vi.fn(), fetchServiceInputs: vi.fn(), fetchSettings: vi.fn(), fetchMemberNames: vi.fn() }))

beforeEach(() => {
  vi.mocked(api.fetchMonth).mockResolvedValue({
    runs: [],
    fuel: [{ id: 'f', client_id: 'f', purchased_at: new Date().toISOString(), litres: 20, cost_naira: 24000, bought_by: 'u', receipt_path: null, created_by: 'u', created_at: '' }],
    maintenance: [],
  })
  vi.mocked(api.fetchServiceInputs).mockResolvedValue({ runs: [], maintenance: [] })
  vi.mocked(api.fetchSettings).mockResolvedValue({ service_interval_hours: 100, fuel_price_per_litre: null })
  vi.mocked(api.fetchMemberNames).mockResolvedValue({ u: 'Grace Ade' })
})

test('shows the month totals and shares them to WhatsApp', async () => {
  render(<MemoryRouter><PowerSummaryPage /></MemoryRouter>)
  const totals = await screen.findByRole('region', { name: 'Totals' })
  expect(within(totals).getAllByText('₦24,000').length).toBeGreaterThan(0)
  await userEvent.click(screen.getByRole('button', { name: 'Share to WhatsApp' }))
  expect(shareText).toHaveBeenCalledWith(expect.stringContaining('Total spent: ₦24,000'))
})

test('steps back to the previous month', async () => {
  render(<MemoryRouter><PowerSummaryPage /></MemoryRouter>)
  await screen.findByRole('region', { name: 'Totals' })
  await userEvent.click(screen.getByRole('button', { name: 'Previous month' }))
  const { year, month } = lagosYearMonth()
  const prev = month === 1 ? [year - 1, 12] : [year, month - 1]
  expect(api.fetchMonth).toHaveBeenLastCalledWith(prev[0], prev[1])
  expect(screen.getByRole('button', { name: 'Next month' })).toBeEnabled()
})

test('cannot go past the current month', async () => {
  render(<MemoryRouter><PowerSummaryPage /></MemoryRouter>)
  await screen.findByRole('region', { name: 'Totals' })
  expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled()
})

test('fuel litres and fuel cost each get their own field', async () => {
  render(<MemoryRouter><PowerSummaryPage /></MemoryRouter>)
  const totals = await screen.findByRole('region', { name: 'Totals' })
  expect(within(totals).getByText('Fuel cost').nextElementSibling).toHaveTextContent('₦24,000')
  expect(within(totals).getByText('Fuel').nextElementSibling).toHaveTextContent('20 L')
})

test("a month that fails to load can't be shared or downloaded with another month's figures", async () => {
  render(<MemoryRouter><PowerSummaryPage /></MemoryRouter>)
  await screen.findByRole('region', { name: 'Totals' })
  vi.mocked(api.fetchMonth).mockRejectedValueOnce(new Error('Failed to fetch'))
  await userEvent.click(screen.getByRole('button', { name: 'Previous month' }))
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Share to WhatsApp' })).toBeDisabled()
  expect(screen.getByRole('button', { name: /Download PDF/ })).toBeDisabled()
})
