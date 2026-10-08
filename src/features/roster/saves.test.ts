import { supabase } from '../../lib/supabase'
import { replaceAssignments } from './api'
import { saveRegister } from './attendanceApi'

vi.mock('../../lib/supabase', () => ({ supabase: { rpc: vi.fn(async () => ({ data: null, error: null })), from: vi.fn() } }))

// Each save is one database call, so a dropped connection can't leave half a register or half a roster.
test('a register is saved in one call', async () => {
  await saveRegister('e1', [{ member_id: 'a', status: 'absent', note: null }])
  expect(supabase.rpc).toHaveBeenCalledWith('save_register', { p_event: 'e1', p_marks: [{ member_id: 'a', status: 'absent', note: null }] })
  expect(supabase.from).not.toHaveBeenCalled()
})

test('a week is re-made in one call', async () => {
  await replaceAssignments('2026-10-04', [{ member_id: 'a', unit: 'sound', northgate: false }])
  expect(supabase.rpc).toHaveBeenCalledWith('replace_assignments', { p_week: '2026-10-04', p_rows: [{ member_id: 'a', unit: 'sound', northgate: false }] })
  expect(supabase.from).not.toHaveBeenCalled()
})

test('a refused save is reported', async () => {
  vi.mocked(supabase.rpc).mockResolvedValueOnce({ data: null, error: { message: 'new row violates row-level security policy' } } as never)
  await expect(saveRegister('e1', [])).rejects.toThrow(/row-level security/)
})
