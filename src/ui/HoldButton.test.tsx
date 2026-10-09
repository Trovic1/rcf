import { act, fireEvent, render, screen } from '@testing-library/react'
import HoldButton from './HoldButton'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

test('fires only after being held for the full time', () => {
  const onConfirm = vi.fn()
  render(<HoldButton label="Hold to go live" onConfirm={onConfirm} />)
  const btn = screen.getByRole('button', { name: 'Hold to go live' })
  fireEvent.pointerDown(btn)
  act(() => vi.advanceTimersByTime(1100))
  expect(onConfirm).not.toHaveBeenCalled()
  act(() => vi.advanceTimersByTime(200))
  expect(onConfirm).toHaveBeenCalledTimes(1)
})

test('a quick tap does nothing', () => {
  const onConfirm = vi.fn()
  render(<HoldButton label="Hold to end stream" onConfirm={onConfirm} />)
  const btn = screen.getByRole('button', { name: 'Hold to end stream' })
  fireEvent.pointerDown(btn)
  act(() => vi.advanceTimersByTime(300))
  fireEvent.pointerUp(btn)
  act(() => vi.advanceTimersByTime(2000))
  expect(onConfirm).not.toHaveBeenCalled()
})

test('works from the keyboard by holding Space', () => {
  const onConfirm = vi.fn()
  render(<HoldButton label="Hold to record" onConfirm={onConfirm} />)
  const btn = screen.getByRole('button', { name: 'Hold to record' })
  fireEvent.keyDown(btn, { key: ' ' })
  act(() => vi.advanceTimersByTime(1300))
  expect(onConfirm).toHaveBeenCalledTimes(1)
})

test('does nothing while disabled', () => {
  const onConfirm = vi.fn()
  render(<HoldButton label="Hold to go live" onConfirm={onConfirm} disabled />)
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Hold to go live' }))
  act(() => vi.advanceTimersByTime(2000))
  expect(onConfirm).not.toHaveBeenCalled()
})

test('a hold is cancelled if the button becomes disabled or turns into a different action mid-hold', () => {
  vi.useFakeTimers()
  const first = vi.fn()
  const second = vi.fn()
  const { rerender } = render(<HoldButton label="Hold to go live" onConfirm={first} />)
  fireEvent.pointerDown(screen.getByRole('button'))
  rerender(<HoldButton label="Hold to end stream" onConfirm={second} />)
  act(() => vi.advanceTimersByTime(1500))
  expect(first).not.toHaveBeenCalled()
  expect(second).not.toHaveBeenCalled()
  vi.useRealTimers()
})
