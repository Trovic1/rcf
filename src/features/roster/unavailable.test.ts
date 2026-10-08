import { supabase } from '../../lib/supabase'
import { markUnavailable } from './attendanceApi'

const insert = vi.hoisted(() => vi.fn(async () => ({ data: null, error: null as unknown })))
vi.mock('../../lib/supabase', () => ({
  supabase: { from: vi.fn(() => ({ insert })), functions: { invoke: vi.fn(async () => ({ data: { sent: 2 }, error: null })) } },
}))

test("saying you can't make it tells the 500L", async () => {
  await markUnavailable('e1', 'm1', ' Exam ')
  expect(insert).toHaveBeenCalledWith({ event_id: 'e1', member_id: 'm1', reason: 'Exam' })
  expect(supabase.functions.invoke).toHaveBeenCalledWith('send-reminders', { body: { mode: 'unavailable', event_id: 'e1' } })
})

test('if saving fails, nobody is told', async () => {
  vi.mocked(supabase.functions.invoke).mockClear()
  insert.mockResolvedValueOnce({ data: null, error: { message: 'Only upcoming services' } })
  await expect(markUnavailable('e1', 'm1', 'Exam')).rejects.toThrow()
  expect(supabase.functions.invoke).not.toHaveBeenCalled()
})
