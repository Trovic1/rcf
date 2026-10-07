import { enqueue, QueueError, type QueuedOp } from '../../lib/offlineQueue'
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
