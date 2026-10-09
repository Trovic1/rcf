const env = vi.hoisted(() => ({
  listeners: {} as Record<string, (arg: unknown) => unknown>,
  calls: [] as string[],
}))

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' } }))
vi.mock('@capacitor/push-notifications', () => ({
  PushNotifications: {
    checkPermissions: async () => ({ receive: 'granted' }),
    requestPermissions: async () => ({ receive: 'granted' }),
    createChannel: async () => {},
    addListener: async (name: string, fn: (arg: unknown) => unknown) => { env.listeners[name] = fn },
    register: async () => { env.calls.push('register'); await env.listeners.registration?.({ value: 'tok-1' }) },
  },
}))
const db = vi.hoisted(() => ({
  rpc: vi.fn(async () => ({ error: null })),
  eq: vi.fn(async () => ({ error: null })),
}))
vi.mock('./supabase', () => ({
  supabase: { rpc: db.rpc, from: vi.fn(() => ({ delete: () => ({ eq: db.eq }) })) },
}))

import { forgetPushToken, registerPush } from './push'

test('signing out unlinks this phone, and the next member to sign in claims it', async () => {
  await registerPush('m1')
  expect(db.rpc).toHaveBeenLastCalledWith('claim_device_token', { p_token: 'tok-1', p_platform: 'android' })

  await forgetPushToken()
  expect(db.eq).toHaveBeenCalledWith('token', 'tok-1')

  db.rpc.mockClear()
  await registerPush('m2') // the next member's shell mounts
  expect(db.rpc).toHaveBeenCalledWith('claim_device_token', { p_token: 'tok-1', p_platform: 'android' })
  expect(env.calls).toEqual(['register']) // listeners are set up once, not again
})
