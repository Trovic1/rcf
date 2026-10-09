import { executeOp } from './api'

const db = vi.hoisted(() => ({ updated: [] as unknown[], run: null as null | { stopped_at: string | null } }))
vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => ({
      update: () => ({ eq: () => ({ is: () => ({ select: async () => ({ data: db.updated, error: null }) }) }) }),
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: db.run, error: null }) }) }),
    }),
  },
}))

const stop = { id: 's1', kind: 'stop_run' as const, payload: { run_client_id: 'r1', stopped_at: '2026-10-09T10:00:00Z' }, queuedAt: '' }

test('a stop that changed a row is saved', async () => {
  db.updated = [{ id: 'x' }]
  await expect(executeOp(stop, 'm1')).resolves.toBeUndefined()
})

test("a stop whose start hasn't reached the server waits and retries", async () => {
  db.updated = []; db.run = null
  await expect(executeOp(stop, 'm1')).rejects.toMatchObject({ kind: 'network' })
})

test('a run someone already stopped counts as done', async () => {
  db.updated = []; db.run = { stopped_at: '2026-10-09T09:59:00Z' }
  await expect(executeOp(stop, 'm1')).rejects.toMatchObject({ kind: 'duplicate' })
})

test('a run this phone may no longer stop is reported, not silently dropped', async () => {
  db.updated = []; db.run = { stopped_at: null }
  await expect(executeOp(stop, 'm1')).rejects.toMatchObject({ kind: 'rejected' })
})
