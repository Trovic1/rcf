import { deleteAnnouncement } from './api'

const db = vi.hoisted(() => ({ deleted: [] as unknown[], onlyUnsent: false }))
vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => ({
      delete: () => ({ eq: () => ({ is: (col: string, v: null) => { db.onlyUnsent = col === 'sent_at' && v === null; return { select: async () => ({ data: db.deleted, error: null }) } } }) }),
    }),
  },
}))

test('cancelling only removes an announcement that has not gone out', async () => {
  db.deleted = [{ id: 'a' }]
  await deleteAnnouncement('a')
  expect(db.onlyUnsent).toBe(true)
})

test('if it went out in the meantime, cancelling says so and removes nothing', async () => {
  db.deleted = []
  await expect(deleteAnnouncement('a')).rejects.toThrow(/already gone out/)
})
