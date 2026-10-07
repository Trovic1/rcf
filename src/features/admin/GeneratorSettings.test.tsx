import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fetchSettings, updateSettings } from '../power/api'
import GeneratorSettings from './GeneratorSettings'

vi.mock('../power/api', () => ({ fetchSettings: vi.fn(), updateSettings: vi.fn() }))

beforeEach(() => {
  vi.mocked(fetchSettings).mockResolvedValue({ service_interval_hours: 100, fuel_price_per_litre: 1200 })
  vi.mocked(updateSettings).mockImplementation(async (p) => ({ service_interval_hours: 100, fuel_price_per_litre: 1200, ...p }))
})

test('saves a new service interval and fuel price', async () => {
  render(<GeneratorSettings />)
  const interval = await screen.findByLabelText('Service every (hours)')
  await userEvent.clear(interval)
  await userEvent.type(interval, '150')
  const price = screen.getByLabelText('Fuel price per litre (₦)')
  await userEvent.clear(price)
  await userEvent.type(price, '1350')
  await userEvent.click(screen.getByRole('button', { name: 'Save settings' }))
  expect(updateSettings).toHaveBeenCalledWith({ service_interval_hours: 150, fuel_price_per_litre: 1350 })
  expect(await screen.findByText('Saved.')).toBeInTheDocument()
})

test('refuses an interval outside 10–2000 hours', async () => {
  render(<GeneratorSettings />)
  const interval = await screen.findByLabelText('Service every (hours)')
  await userEvent.clear(interval)
  await userEvent.type(interval, '5')
  await userEvent.click(screen.getByRole('button', { name: 'Save settings' }))
  expect(await screen.findByText('Use between 10 and 2000 hours.')).toBeInTheDocument()
  expect(updateSettings).not.toHaveBeenCalled()
})
