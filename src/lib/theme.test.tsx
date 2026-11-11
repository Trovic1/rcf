import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ThemeSwitch from '../ui/ThemeSwitch'
import { getThemePref, initTheme, resolveTheme, setThemePref } from './theme'

function mockSystemDark(dark: boolean) {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    matches: dark && q.includes('dark'), media: q, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })) as never
}

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
})

test('follows the phone until a theme is chosen', () => {
  mockSystemDark(true)
  initTheme()
  expect(getThemePref()).toBe('system')
  expect(document.documentElement.dataset.theme).toBe('dark')
  mockSystemDark(false)
  expect(resolveTheme()).toBe('light')
})

test('a chosen theme is remembered and applied; System forgets it', () => {
  mockSystemDark(false)
  setThemePref('dark')
  expect(localStorage.getItem('rcf.theme')).toBe('dark')
  expect(document.documentElement.dataset.theme).toBe('dark')
  setThemePref('system')
  expect(localStorage.getItem('rcf.theme')).toBeNull()
  expect(document.documentElement.dataset.theme).toBe('light')
})

test('the Appearance switch shows the choice and changes it', async () => {
  mockSystemDark(false)
  render(<ThemeSwitch />)
  expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'true')
  await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))
  expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')
  expect(document.documentElement.dataset.theme).toBe('dark')
  act(() => setThemePref('light'))
  expect(screen.getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true')
})
