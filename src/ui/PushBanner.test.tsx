import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PUSH_EVENT } from '../lib/pushEvents'
import PushBanner from './PushBanner'

test('a notification that arrives while the app is open shows as a banner', async () => {
  render(<PushBanner />)
  act(() => {
    window.dispatchEvent(new CustomEvent(PUSH_EVENT, { detail: { title: 'Sound tomorrow · 06:40', body: "You're on Sound for Sunday Service." } }))
  })
  const banner = screen.getByRole('status')
  expect(banner).toHaveTextContent('Sound tomorrow · 06:40')
  expect(banner).toHaveTextContent("You're on Sound for Sunday Service.")
  await userEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }))
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

test('it hides itself after a few seconds', () => {
  vi.useFakeTimers()
  render(<PushBanner />)
  act(() => {
    window.dispatchEvent(new CustomEvent(PUSH_EVENT, { detail: { title: 'Hi', body: 'There' } }))
  })
  expect(screen.getByRole('status')).toBeInTheDocument()
  act(() => vi.advanceTimersByTime(8000))
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
  vi.useRealTimers()
})
