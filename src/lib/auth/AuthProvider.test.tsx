import { cleanup, render, screen } from '@testing-library/react'
import { AuthProvider, useAuth } from './AuthProvider'

const db = vi.hoisted(() => ({ result: { data: null as unknown, error: null as unknown }, fetches: 0, emit: null as null | ((event: string, s: unknown) => void) }))

vi.mock('../push', () => ({ forgetPushToken: vi.fn(async () => {}) }))
vi.mock('../supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: (event: string, s: unknown) => void) => {
        db.emit = cb
        setTimeout(() => cb('INITIAL_SESSION', { user: { id: 'm1' } }), 0)
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
      signOut: vi.fn(async () => {}),
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => { db.fetches++; return db.result } }) }) }),
  },
}))

const ada = { id: 'm1', full_name: 'Ada Obi', phone: '+2348031234567', role: 'organizer', status: 'approved', level: 400, unit: 'power', created_at: '2026-10-01T00:00:00Z' }

function Probe() {
  const { member, error, loading } = useAuth()
  return <p>{loading ? 'loading' : error ? 'error' : member ? member.full_name : 'none'}</p>
}

beforeEach(() => { localStorage.clear(); db.fetches = 0 })

function mount() {
  render(<AuthProvider><Probe /></AuthProvider>)
}

test('opening the app without signal uses the member saved on this phone', async () => {
  db.result = { data: ada, error: null }
  mount()
  expect(await screen.findByText('Ada Obi')).toBeInTheDocument()

  cleanup()
  db.result = { data: null, error: { message: 'TypeError: Failed to fetch' } }
  mount()
  expect(await screen.findByText('Ada Obi')).toBeInTheDocument()
})

test('without a saved member, no signal still shows the connection error', async () => {
  db.result = { data: null, error: { message: 'TypeError: Failed to fetch' } }
  mount()
  expect(await screen.findByText('error')).toBeInTheDocument()
})

test('coming back to the app (Supabase repeats SIGNED_IN) does not reload the screen', async () => {
  db.result = { data: ada, error: null }
  mount()
  expect(await screen.findByText('Ada Obi')).toBeInTheDocument()
  const { act } = await import('@testing-library/react')
  await act(async () => { db.emit!('SIGNED_IN', { user: { id: 'm1' } }); await new Promise((r) => setTimeout(r, 10)) })
  expect(screen.getByText('Ada Obi')).toBeInTheDocument()
  expect(screen.queryByText('loading')).not.toBeInTheDocument()
  expect(db.fetches).toBe(1)
})
