import { act, render, screen } from '@testing-library/react'
import { AuthProvider, useAuth } from './AuthProvider'

const db = vi.hoisted(() => ({ result: { data: null as unknown, error: null as unknown } }))

vi.mock('../push', () => ({ forgetPushToken: vi.fn(async () => {}) }))
vi.mock('../supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: (event: string, s: unknown) => void) => {
        setTimeout(() => cb('INITIAL_SESSION', { user: { id: 'm1' } }), 0)
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
      signOut: vi.fn(async () => {}),
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => db.result }) }) }),
  },
}))

const ada = { id: 'm1', full_name: 'Ada Obi', phone: '+2348031234567', role: 'organizer', status: 'approved', level: 400, unit: 'power', created_at: '2026-10-01T00:00:00Z' }

function Probe() {
  const { member, error, loading } = useAuth()
  return <p>{loading ? 'loading' : error ? 'error' : member ? member.full_name : 'none'}</p>
}

beforeEach(() => localStorage.clear())

async function mount() {
  render(<AuthProvider><Probe /></AuthProvider>)
  await act(async () => { await new Promise((r) => setTimeout(r, 10)) })
}

test('opening the app without signal uses the member saved on this phone', async () => {
  db.result = { data: ada, error: null }
  await mount()
  expect(screen.getByText('Ada Obi')).toBeInTheDocument()

  document.body.innerHTML = ''
  db.result = { data: null, error: { message: 'TypeError: Failed to fetch' } }
  await mount()
  expect(screen.getByText('Ada Obi')).toBeInTheDocument()
})

test('without a saved member, no signal still shows the connection error', async () => {
  db.result = { data: null, error: { message: 'TypeError: Failed to fetch' } }
  await mount()
  expect(screen.getByText('error')).toBeInTheDocument()
})
