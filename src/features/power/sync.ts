import { enqueue, flushQueue, loadQueue, QueueError, type QueuedOp } from '../../lib/offlineQueue'
import { PUSH_EVENT, type PushDetail } from '../../lib/pushEvents'
import { executeOp } from './api'

/**
 * Sends a log op now. Without internet it is kept on the phone and replayed later ('queued').
 * A duplicate means it already landed ('saved'). Anything else is thrown as a QueueError with a readable message.
 */
export async function submitOp(op: QueuedOp, memberId: string): Promise<'saved' | 'queued'> {
  try {
    await executeOp(op, memberId)
    return 'saved'
  } catch (e) {
    const err = e instanceof QueueError ? e : new QueueError('network', (e as Error).message)
    if (err.kind === 'duplicate') return 'saved'
    if (err.kind === 'network') {
      enqueue(op)
      return 'queued'
    }
    throw err
  }
}

/** Sends anything waiting on this phone (app opened, back online). Entries the server refuses are shown in the in-app banner. */
export async function syncPending(memberId: string): Promise<void> {
  if (loadQueue().length === 0) return
  const { rejected } = await flushQueue((op) => executeOp(op, memberId))
  for (const r of rejected) {
    const detail: PushDetail = { title: 'A power entry was not saved', body: r.message }
    window.dispatchEvent(new CustomEvent(PUSH_EVENT, { detail }))
  }
}
