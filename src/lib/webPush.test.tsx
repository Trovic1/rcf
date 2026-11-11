import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { supabase } from './supabase'
import WebPushPrompt from '../ui/WebPushPrompt'
import { enableWebPush, forgetWebPush, isIos, syncWebPush, webPushState } from './webPush'

vi.mock('./supabase', () => {
  const del = { eq: vi.fn().mockResolvedValue({ error: null }) }
  return {
    supabase: {
      functions: { invoke: vi.fn().mockResolvedValue({ data: { publicKey: 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U' }, error: null }) },
      rpc: vi.fn().mockResolvedValue({ error: null }),
      from: vi.fn(() => ({ delete: vi.fn(() => del) })),
    },
  }
})

const sub = {
  endpoint: 'https://web.push.apple.com/abc',
  toJSON: () => ({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'P', auth: 'A' } }),
  unsubscribe: vi.fn().mockResolvedValue(true),
}

function browser({ permission = 'default', subscribed = false, ios = false, standalone = false, push = true }: {
  permission?: NotificationPermission; subscribed?: boolean; ios?: boolean; standalone?: boolean; push?: boolean
}) {
  const pushManager = { getSubscription: vi.fn().mockResolvedValue(subscribed ? sub : null), subscribe: vi.fn().mockResolvedValue(sub) }
  const reg = { pushManager }
  Object.defineProperty(navigator, 'userAgent', { value: ios ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)' : 'Mozilla/5.0 (Linux; Android 14)', configurable: true })
  Object.defineProperty(navigator, 'standalone', { value: standalone, configurable: true })
  if (push) {
    Object.defineProperty(navigator, 'serviceWorker', { value: { register: vi.fn().mockResolvedValue(reg), ready: Promise.resolve(reg), getRegistration: vi.fn().mockResolvedValue(reg) }, configurable: true })
    ;(window as unknown as Record<string, unknown>).PushManager = function PushManager() {}
    ;(window as unknown as Record<string, unknown>).Notification = { permission, requestPermission: vi.fn().mockResolvedValue('granted') }
  } else {
    delete (navigator as unknown as Record<string, unknown>).serviceWorker
    delete (window as unknown as Record<string, unknown>).PushManager
    delete (window as unknown as Record<string, unknown>).Notification
  }
  window.matchMedia = vi.fn().mockReturnValue({ matches: standalone }) as never
  return pushManager
}

beforeEach(() => {
  vi.mocked(supabase.rpc).mockClear()
  localStorage.clear()
})

test('knows when reminders are off, on, blocked, or need the Home Screen on iPhone', async () => {
  browser({ permission: 'default' })
  expect(await webPushState()).toBe('off')
  browser({ permission: 'granted', subscribed: true })
  expect(await webPushState()).toBe('on')
  browser({ permission: 'denied' })
  expect(await webPushState()).toBe('denied')
  browser({ ios: true, push: false })
  expect(await webPushState()).toBe('needs-install')
  browser({ push: false })
  expect(await webPushState()).toBe('unsupported')
  expect(isIos({ userAgent: 'x', platform: 'MacIntel', maxTouchPoints: 5 } as Navigator)).toBe(true)
})

test('turning on asks permission, subscribes with the server key, and links this phone to the member', async () => {
  const pm = browser({ permission: 'default' })
  expect(await enableWebPush()).toBe('on')
  expect(window.Notification.requestPermission).toHaveBeenCalled()
  expect(pm.subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }))
  expect(supabase.rpc).toHaveBeenCalledWith('claim_web_push', { p_endpoint: sub.endpoint, p_p256dh: 'P', p_auth: 'A' })
})

test('a refused permission is reported, nothing is subscribed', async () => {
  const pm = browser({ permission: 'default' })
  vi.mocked(window.Notification.requestPermission).mockResolvedValue('denied')
  expect(await enableWebPush()).toBe('denied')
  expect(pm.subscribe).not.toHaveBeenCalled()
})

test('each visit re-links an allowed browser; signing out unlinks and unsubscribes', async () => {
  browser({ permission: 'granted', subscribed: true })
  await syncWebPush()
  expect(supabase.rpc).toHaveBeenCalledWith('claim_web_push', expect.objectContaining({ p_endpoint: sub.endpoint }))
  await forgetWebPush()
  expect(supabase.from).toHaveBeenCalledWith('device_tokens')
  expect(sub.unsubscribe).toHaveBeenCalled()
  vi.mocked(supabase.rpc).mockClear()
  browser({ permission: 'default' })
  await syncWebPush()
  expect(supabase.rpc).not.toHaveBeenCalled() // never asks or subscribes on its own
})

test('the prompt offers to turn reminders on, and can be put off for a week', async () => {
  browser({ permission: 'default' })
  const { unmount } = render(<WebPushPrompt />)
  expect(await screen.findByRole('button', { name: 'Turn on reminders' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Not now' }))
  expect(screen.queryByRole('region', { name: 'Reminders on this phone' })).not.toBeInTheDocument()
  unmount()
  render(<WebPushPrompt />)
  await new Promise((r) => setTimeout(r, 10))
  expect(screen.queryByRole('region', { name: 'Reminders on this phone' })).not.toBeInTheDocument()
})

test('on an iPhone Safari tab the prompt explains Add to Home Screen', async () => {
  browser({ ios: true, push: false })
  render(<WebPushPrompt />)
  expect(await screen.findByText(/Add to Home Screen/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Turn on reminders' })).not.toBeInTheDocument()
})

test('nothing shows once reminders are on', async () => {
  browser({ permission: 'granted', subscribed: true })
  render(<WebPushPrompt />)
  await new Promise((r) => setTimeout(r, 10))
  expect(screen.queryByRole('region', { name: 'Reminders on this phone' })).not.toBeInTheDocument()
})
