import { fetchNextDuty } from './api'

const calls = vi.hoisted(() => ({ selects: [] as string[], eqs: [] as Array<[string, unknown]> }))
vi.mock('../../lib/supabase', () => {
  const chain: Record<string, unknown> = {}
  const self = () => chain
  Object.assign(chain, {
    select: (cols: string) => { calls.selects.push(cols); return chain },
    eq: (col: string, v: unknown) => { calls.eqs.push([col, v]); return chain },
    gte: self, order: self,
    limit: async () => ({ data: [], error: null }),
  })
  return { supabase: { from: () => chain } }
})

test("Home's next duty only comes from published weeks, even for executives who can see drafts", async () => {
  await fetchNextDuty('m1')
  expect(calls.selects[0]).toContain('roster_weeks!inner')
  expect(calls.eqs).toContainEqual(['roster_weeks.status', 'published'])
})
