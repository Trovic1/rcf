import { downscale } from '../../lib/photo'
import { supabase } from '../../lib/supabase'

export interface FaultReport {
  id: string
  reported_by: string
  equipment_id: string | null
  title: string
  details: string | null
  photo_path: string | null
  status: 'open' | 'fixed'
  fixed_by: string | null
  fixed_at: string | null
  created_at: string
}

export interface NewFault {
  title: string
  details: string
  equipment_id: string | null
  photo: File | null
}

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data
}

/** Open faults first (newest first), then the most recently fixed. */
export async function fetchFaults(): Promise<FaultReport[]> {
  const [open, fixed] = await Promise.all([
    supabase.from('fault_reports').select('*').eq('status', 'open').order('created_at', { ascending: false }),
    supabase.from('fault_reports').select('*').eq('status', 'fixed').order('fixed_at', { ascending: false }).limit(10),
  ])
  return [...(check(open) as FaultReport[]), ...(check(fixed) as FaultReport[])]
}

export function validateFault(input: Pick<NewFault, 'title' | 'details'>): Partial<Record<'title' | 'details', string>> {
  const errors: Partial<Record<'title' | 'details', string>> = {}
  const title = input.title.trim()
  if (title.length < 3) errors.title = "Say what's wrong, e.g. \"Channel 3 has no sound\"."
  else if (title.length > 80) errors.title = 'Keep it under 80 characters; put the rest in the details.'
  if (input.details.trim().length > 500) errors.details = 'Keep the details under 500 characters.'
  return errors
}

/**
 * Saves a fault (photo first, into the member's own folder), then asks the reminders service to tell the
 * executives and admins. The report is saved even if that push can't go out; `told` says whether it did.
 */
export async function reportFault(input: NewFault, memberId: string): Promise<{ id: string; told: boolean }> {
  const id = crypto.randomUUID()
  let photoPath: string | null = null
  if (input.photo) {
    const blob = await downscale(input.photo, 1280)
    photoPath = `${memberId}/${id}.jpg`
    const { error } = await supabase.storage.from('faults').upload(photoPath, blob, { contentType: 'image/jpeg', upsert: false })
    if (error) throw new Error(`Photo upload failed: ${error.message}`)
  }
  check(await supabase.from('fault_reports').insert({
    id, reported_by: memberId, equipment_id: input.equipment_id, title: input.title.trim(),
    details: input.details.trim() || null, photo_path: photoPath,
  }))
  const { data, error } = await supabase.functions.invoke('send-reminders', { body: { mode: 'fault', id } })
  const told = !error && ((data as { sent?: number; alreadyTold?: boolean } | null)?.sent ?? 0) > 0
  return { id, told }
}

export async function setFaultStatus(id: string, status: FaultReport['status']): Promise<void> {
  const rows = check(await supabase.from('fault_reports').update({ status }).eq('id', id).select('id')) as Array<{ id: string }>
  if (!rows.length) throw new Error('Only executives and admins can change this.')
}

export async function faultPhotoUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('faults').createSignedUrl(path, 600)
  if (error) throw new Error(error.message)
  return data.signedUrl
}
