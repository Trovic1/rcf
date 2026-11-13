import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import UpdateBanner from './UpdateBanner'

const env = vi.hoisted(() => ({ native: true, build: 41, fetches: 0 }))
const release = { versionCode: 42, versionName: '1.0.42', url: 'https://x.supabase.co/storage/v1/object/public/releases/oc-hub.apk?v=42' }

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => env.native } }))
const inApp = vi.hoisted(() => ({ android: false, install: vi.fn() }))
vi.mock('../lib/inAppUpdate', () => ({ canUpdateInApp: () => inApp.android, downloadAndInstall: inApp.install }))
vi.mock('../lib/appUpdate', async (importActual) => ({
  ...(await importActual<typeof import('../lib/appUpdate')>()),
  get BUILD_NUMBER() { return env.build },
  fetchLatestRelease: vi.fn(async () => { env.fetches++; return release }),
}))

beforeEach(() => {
  Object.assign(env, { native: true, build: 41, fetches: 0 })
  inApp.android = false
  inApp.install.mockReset()
})

test('an older app offers the new version as a download', async () => {
  render(<UpdateBanner />)
  const link = await screen.findByRole('link', { name: /Download 1\.0\.42/ })
  expect(link).toHaveAttribute('href', release.url)
})

test('an up-to-date app shows nothing', async () => {
  env.build = 42
  render(<UpdateBanner />)
  await act(async () => {})
  expect(screen.queryByRole('link')).not.toBeInTheDocument()
})

test('the website never shows it', async () => {
  env.native = false
  render(<UpdateBanner />)
  await act(async () => {})
  expect(screen.queryByRole('link')).not.toBeInTheDocument()
  expect(env.fetches).toBe(0)
})

test('Later hides it', async () => {
  render(<UpdateBanner />)
  await screen.findByRole('link', { name: /Download/ })
  await userEvent.click(screen.getByRole('button', { name: 'Later' }))
  expect(screen.queryByRole('link')).not.toBeInTheDocument()
})

test('coming back to the app checks again', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  render(<UpdateBanner />)
  await screen.findByRole('link', { name: /Download/ })
  vi.setSystemTime(Date.now() + 31 * 60_000)
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')) })
  expect(env.fetches).toBe(2)
  vi.useRealTimers()
})

test('an app opened without signal checks again as soon as it is back, not 30 minutes later', async () => {
  const { fetchLatestRelease } = await import('../lib/appUpdate')
  vi.mocked(fetchLatestRelease).mockImplementationOnce(async () => { env.fetches++; return null }) // offline
  render(<UpdateBanner />)
  await act(async () => {})
  await act(async () => { window.dispatchEvent(new Event('online')) })
  expect(env.fetches).toBe(2)
  expect(await screen.findByRole('link', { name: /Download/ })).toBeInTheDocument()
})

test('on Android the update downloads inside the app, then Android asks to install it', async () => {
  inApp.android = true
  inApp.install.mockImplementation(async (_url: string, onProgress: (f: number) => void) => { onProgress(0.5) })
  render(<UpdateBanner />)
  await userEvent.click(await screen.findByRole('button', { name: /Update to 1\.0\.42/ }))
  expect(inApp.install).toHaveBeenCalledWith(release.url, expect.any(Function))
  expect(await screen.findByText('Tap Update on the next screen.')).toBeInTheDocument()
})

test('if the in-app update fails, the browser download link comes back', async () => {
  inApp.android = true
  inApp.install.mockRejectedValue(new Error('no space'))
  render(<UpdateBanner />)
  await userEvent.click(await screen.findByRole('button', { name: /Update to 1\.0\.42/ }))
  expect(await screen.findByRole('link', { name: /Download 1\.0\.42/ })).toHaveAttribute('href', release.url)
  expect(screen.getByText(/Couldn't update inside the app/)).toBeInTheDocument()
})
