import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import SignInPage from './SignInPage'
import { signIn } from './api'
import { APK_URL } from '../../lib/appUpdate'

vi.mock('./api', () => ({ signIn: vi.fn() }))
const latest = vi.hoisted(() => ({ release: null as null | { versionCode: number; versionName: string; url: string } }))
vi.mock('../../lib/appUpdate', async (orig) => ({
  ...(await orig<typeof import('../../lib/appUpdate')>()),
  fetchLatestRelease: vi.fn(async () => latest.release),
}))

function renderPage() {
  render(<MemoryRouter><SignInPage /></MemoryRouter>)
}

test('submits phone and password', async () => {
  vi.mocked(signIn).mockResolvedValue()
  renderPage()
  await userEvent.type(screen.getByLabelText('Phone number'), '0803 123 4567')
  await userEvent.type(screen.getByLabelText('Password'), 'secret123')
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(signIn).toHaveBeenCalledWith('0803 123 4567', 'secret123')
})

test('shows the error message when sign-in fails', async () => {
  vi.mocked(signIn).mockRejectedValue(new Error('Wrong phone number or password.'))
  renderPage()
  await userEvent.type(screen.getByLabelText('Phone number'), '08031234567')
  await userEvent.type(screen.getByLabelText('Password'), 'nope')
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Wrong phone number or password.')
})

test('on the website, Android users can download the app', () => {
  latest.release = null
  renderPage()
  expect(screen.getByRole('link', { name: 'Get the Android app' })).toHaveAttribute('href', APK_URL)
})

test('the download link names the file with its version once the newest version is known', async () => {
  const url = 'https://x.supabase.co/storage/v1/object/public/releases/oc-hub-2.0.65.apk?download=OC-HUB-2.0.65.apk'
  latest.release = { versionCode: 65, versionName: '2.0.65', url }
  renderPage()
  await waitFor(() => expect(screen.getByRole('link', { name: 'Get the Android app' })).toHaveAttribute('href', url))
})
