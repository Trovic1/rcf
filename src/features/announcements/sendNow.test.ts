import { supabase } from '../../lib/supabase'
import { sendNow } from './api'

vi.mock('../../lib/supabase', () => ({ supabase: { functions: { invoke: vi.fn() } } }))
const reply = (data: unknown) => vi.mocked(supabase.functions.invoke).mockResolvedValueOnce({ data, error: null } as never)

test('reports how many phones it reached', async () => {
  reply({ recipients: 12, alreadySent: false, retrying: false })
  await expect(sendNow('a')).resolves.toBe(12)
})

test('if the scheduler got there first it says so instead of "Sent to 0 phones"', async () => {
  reply({ recipients: 0, alreadySent: true, retrying: false })
  await expect(sendNow('a')).rejects.toThrow(/already sent/i)
})

test('if some phones could not be reached it says it will retry within 5 minutes', async () => {
  reply({ recipients: 3, alreadySent: false, retrying: true })
  await expect(sendNow('a')).rejects.toThrow(/5 minutes/)
})

test('if the service is unreachable it says when it will go out', async () => {
  vi.mocked(supabase.functions.invoke).mockResolvedValueOnce({ data: null, error: new Error('fetch failed') } as never)
  await expect(sendNow('a')).rejects.toThrow(/within 5 minutes/)
})
