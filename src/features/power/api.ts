import { supabase } from '../../lib/supabase'
import { QueueError, type QueuedOp } from '../../lib/offlineQueue'
import type { Member } from '../../lib/types'
import { isAdmin } from '../../lib/types'
import { monthRange } from './calc'
import { classifyPowerError } from './errors'
import { weekStartFor } from '../roster/weeks'
import type { FuelPurchase, GeneratorRun, Maintenance, MaintenanceKind, PowerLog, PowerSettings } from './types'

/** Admins, plus approved members whose fixed unit is Power (until the roster adds "Power duty this week"). */
export function canLogPower(m: Pick<Member, 'role' | 'unit' | 'status'> | null): boolean {
  return !!m && m.status === 'approved' && (isAdmin(m.role) || m.unit === 'power')
}

function check<T>(result: { data: T; error: { code?: string; message: string } | null }): T {
  if (result.error) throw classifyPowerError(result.error)
  return result.data
}

const DUTY_KEY = 'rcf.onPowerDuty.v1'

/** Is this member on Power in this week's published roster? Remembered on the phone for use without signal. */
export async function fetchOnPowerDuty(memberId: string): Promise<boolean> {
  const week = weekStartFor()
  try {
    const rows = check(
      await supabase.from('roster_assignments').select('member_id').eq('week_start', week).eq('member_id', memberId).eq('unit', 'power'),
    ) as Array<{ member_id: string }>
    localStorage.setItem(DUTY_KEY, JSON.stringify({ memberId, week, onDuty: rows.length > 0 }))
    return rows.length > 0
  } catch (e) {
    const saved = JSON.parse(localStorage.getItem(DUTY_KEY) ?? 'null') as { memberId: string; week: string; onDuty: boolean } | null
    if (saved?.memberId === memberId && saved.week === week) return saved.onDuty
    throw e
  }
}

export async function fetchMonth(year: number, month: number): Promise<PowerLog> {
  const { start, end } = monthRange(year, month)
  const from = start.toISOString()
  const to = end.toISOString()
  const [runs, fuel, maintenance] = await Promise.all([
    // runs overlapping the month: started before it ends and not stopped before it starts
    supabase.from('generator_runs').select('*').lt('started_at', to).or(`stopped_at.is.null,stopped_at.gte.${from}`).order('started_at', { ascending: false }),
    supabase.from('fuel_purchases').select('*').gte('purchased_at', from).lt('purchased_at', to).order('purchased_at', { ascending: false }),
    supabase.from('maintenance').select('*').gte('done_at', from).lt('done_at', to).order('done_at', { ascending: false }),
  ])
  return {
    runs: check(runs) as GeneratorRun[],
    fuel: check(fuel) as FuelPurchase[],
    maintenance: check(maintenance) as Maintenance[],
  }
}

/** The last oil change / servicing and every run since, for the service-due clock. */
export async function fetchServiceInputs(): Promise<{ runs: GeneratorRun[]; maintenance: Maintenance[] }> {
  const last = check(
    await supabase.from('maintenance').select('*').in('kind', ['oil_change', 'servicing']).order('done_at', { ascending: false }).limit(1),
  ) as Maintenance[]
  let runsQuery = supabase.from('generator_runs').select('*')
  if (last[0]) runsQuery = runsQuery.or(`stopped_at.is.null,stopped_at.gte.${last[0].done_at}`)
  const runs = check(await runsQuery) as GeneratorRun[]
  return { runs, maintenance: last }
}

export async function fetchOpenRun(): Promise<GeneratorRun | null> {
  const rows = check(await supabase.from('generator_runs').select('*').is('stopped_at', null).limit(1)) as GeneratorRun[]
  return rows[0] ?? null
}

export async function fetchMemberNames(): Promise<Record<string, string>> {
  const rows = check(await supabase.from('members').select('id, full_name')) as Array<Pick<Member, 'id' | 'full_name'>>
  return Object.fromEntries(rows.map((r) => [r.id, r.full_name]))
}

export async function fetchSettings(): Promise<PowerSettings> {
  return check(await supabase.from('settings').select('service_interval_hours, fuel_price_per_litre').eq('id', 1).single()) as PowerSettings
}

export async function updateSettings(patch: Partial<PowerSettings>): Promise<PowerSettings> {
  return check(
    await supabase.from('settings').update(patch).eq('id', 1).select('service_interval_hours, fuel_price_per_litre').single(),
  ) as PowerSettings
}

export interface FuelInput {
  client_id: string
  purchased_at: string
  litres: number
  cost_naira: number
  bought_by: string
  receipt_path: string | null
}

export interface MaintenanceInput {
  client_id: string
  done_at: string
  kind: MaintenanceKind
  cost_naira: number
  notes: string | null
}

/** Performs one log op against the database. Throws QueueError so the offline queue can decide what to do. */
export async function executeOp(op: QueuedOp, signedIn: string): Promise<void> {
  const p = op.payload
  const memberId = op.memberId ?? signedIn
  let result
  switch (op.kind) {
    case 'start_run':
      result = await supabase.from('generator_runs').insert({ client_id: op.id, started_at: p.started_at, started_by: memberId, reason: (p.reason as string | undefined) ?? null })
      break
    case 'stop_run': {
      result = await supabase.from('generator_runs')
        .update({ stopped_at: p.stopped_at, stopped_by: memberId })
        .eq('client_id', p.run_client_id as string).is('stopped_at', null).select('id')
      if (!result.error && !result.data?.length) await explainUnchangedStop(p.run_client_id as string)
      break
    }
    case 'fuel':
      result = await supabase.from('fuel_purchases').insert({ ...p, client_id: op.id, created_by: memberId })
      break
    case 'maintenance':
      result = await supabase.from('maintenance').insert({ ...p, client_id: op.id, created_by: memberId })
      break
  }
  if (result.error) throw classifyPowerError(result.error)
}

/** A stop changed nothing: find out why instead of pretending it was saved. */
async function explainUnchangedStop(runClientId: string): Promise<never | void> {
  const { data, error } = await supabase.from('generator_runs').select('stopped_at').eq('client_id', runClientId).maybeSingle()
  if (error) throw classifyPowerError(error)
  if (!data) throw new QueueError('network', 'The start of this run has not reached the server yet.')
  if (data.stopped_at) throw new QueueError('duplicate', 'Already stopped.')
  throw new QueueError('rejected', 'This phone can no longer stop the generator (your Power duty may have ended). Ask an admin to stop it.')
}

export async function deleteEntry(table: 'generator_runs' | 'fuel_purchases' | 'maintenance', id: string): Promise<void> {
  const { data, error } = await supabase.from(table).delete().eq('id', id).select('id')
  if (error) throw classifyPowerError(error)
  if (!data?.length) throw new Error('This entry can no longer be deleted. Entries lock 24 hours after they are logged.')
}

/** Shrinks a photo to at most 1280px on its long side as JPEG, then uploads it. Returns the storage path. */
export async function uploadReceipt(file: File, clientId: string): Promise<string> {
  const blob = await downscale(file, 1280)
  const path = `${clientId}.jpg`
  const { error } = await supabase.storage.from('receipts').upload(path, blob, { contentType: 'image/jpeg', upsert: false })
  if (error) throw new Error(`Receipt upload failed: ${error.message}`)
  return path
}

export async function receiptUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage.from('receipts').createSignedUrl(path, 600)
  if (error) throw new Error(error.message)
  return data.signedUrl
}

async function downscale(file: File, max: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not read the photo.'))), 'image/jpeg', 0.8),
  )
}
