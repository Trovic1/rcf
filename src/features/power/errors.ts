import { QueueError } from '../../lib/offlineQueue'

interface DbError { code?: string; message: string }

/** Turns a Supabase error into network / duplicate / rejected with a message a member can act on. */
export function classifyPowerError(e: DbError): QueueError {
  if (!e.code && /fetch|network|load failed/i.test(e.message)) return new QueueError('network', 'No internet connection.')
  if (e.code === '23505' && /one_open/.test(e.message)) return new QueueError('rejected', 'The generator is already running.')
  if (e.code === '23505' && /client_id/.test(e.message)) return new QueueError('duplicate', 'Already saved.')
  if (e.code === '42501') return new QueueError('rejected', 'Only admins and the Power unit can log power entries.')
  return new QueueError('rejected', e.message)
}
