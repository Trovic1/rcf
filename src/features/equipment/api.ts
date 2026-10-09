import { supabase } from '../../lib/supabase'
import type { Unit } from '../../lib/types'

export interface Equipment {
  id: string
  name: string
  /** The unit that looks after it; null = shared / general. */
  unit: Unit | null
  working: number
  needs_repair: number
  damaged: number
  notes: string | null
  updated_at: string
  updated_by: string | null
}

export interface EquipmentChange {
  id: string
  changed_by: string | null
  changed_at: string
  kind: 'added' | 'updated'
  working: number
  needs_repair: number
  damaged: number
  note: string | null
}

export type EquipmentInput = Pick<Equipment, 'name' | 'unit' | 'working' | 'needs_repair' | 'damaged' | 'notes'>

export const total = (e: Pick<Equipment, 'working' | 'needs_repair' | 'damaged'>) => e.working + e.needs_repair + e.damaged

function check<T>(result: { data: T; error: { code?: string; message: string } | null }): T {
  if (result.error) {
    if (result.error.code === '23505') throw new Error('There is already an item with that name.')
    throw new Error(result.error.message)
  }
  return result.data
}

export async function fetchEquipment(): Promise<Equipment[]> {
  return check(await supabase.from('equipment').select('*').order('name')) as Equipment[]
}

export async function fetchItem(id: string): Promise<{ item: Equipment; changes: EquipmentChange[] }> {
  const [item, changes] = await Promise.all([
    supabase.from('equipment').select('*').eq('id', id).single(),
    supabase.from('equipment_changes').select('*').eq('equipment_id', id).order('changed_at', { ascending: false }).limit(30),
  ])
  return { item: check(item) as Equipment, changes: check(changes) as EquipmentChange[] }
}

export async function addEquipment(input: EquipmentInput, memberId: string): Promise<Equipment> {
  return check(await supabase.from('equipment').insert({ ...input, created_by: memberId }).select().single()) as Equipment
}

export async function updateEquipment(id: string, patch: Partial<EquipmentInput>): Promise<Equipment> {
  return check(await supabase.from('equipment').update(patch).eq('id', id).select().single()) as Equipment
}

export async function deleteEquipment(id: string): Promise<void> {
  check(await supabase.from('equipment').delete().eq('id', id))
}

/** Problems with the form, by field; empty when it can be saved. */
export function validateEquipment(input: EquipmentInput): Partial<Record<'name' | 'counts', string>> {
  const errors: Partial<Record<'name' | 'counts', string>> = {}
  if (input.name.trim().length < 2) errors.name = 'Give it a name.'
  const counts = [input.working, input.needs_repair, input.damaged]
  if (counts.some((n) => !Number.isInteger(n) || n < 0)) errors.counts = 'Counts must be whole numbers, 0 or more.'
  else if (total(input) === 0) errors.counts = 'How many do we have? Add at least one.'
  return errors
}
