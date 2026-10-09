const env = vi.hoisted(() => ({ check: 'prompt-with-rationale', request: 'granted', asked: 0, registered: 0 }))

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' } }))
vi.mock('@capacitor/push-notifications', () => ({
  PushNotifications: {
    checkPermissions: async () => ({ receive: env.check }),
    requestPermissions: async () => { env.asked++; return { receive: env.request } },
    createChannel: async () => {},
    addListener: async () => {},
    register: async () => { env.registered++ },
  },
}))
vi.mock('./supabase', () => ({ supabase: { rpc: vi.fn(async () => ({ error: null })), from: vi.fn() } }))

beforeEach(() => { vi.resetModules(); Object.assign(env, { asked: 0, registered: 0 }) })

test('after one "Don\'t allow", Android 13 reports prompt-with-rationale: the app asks again', async () => {
  Object.assign(env, { check: 'prompt-with-rationale', request: 'granted' })
  const { registerPush } = await import('./push')
  await registerPush('m1')
  expect(env.asked).toBe(1)
  expect(env.registered).toBe(1)
})

test('a refusal is not remembered for the rest of the session: allowing it later in Settings works', async () => {
  Object.assign(env, { check: 'denied', request: 'denied' })
  const { registerPush } = await import('./push')
  await registerPush('m1')
  expect(env.registered).toBe(0)
  env.check = 'granted' // turned on in Android Settings, then back to the app
  await registerPush('m1')
  expect(env.registered).toBe(1)
})
