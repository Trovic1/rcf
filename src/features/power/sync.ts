import { enqueue, flushQueue, loadQueue, pendingFor, QueueError, type QueuedOp } from '../../lib/offlineQueue'
import { PUSH_EVENT, type PushDetail } from '../../lib/pushEvents'
import { executeOp } from './api'

/**
 * Sends a log op now. Without internet it is kept on the phone and replayed later ('queued').
 * A duplicate means it already landed ('saved'). Anything else is thrown as a QueueError with a readable message.
 */
export async function submitOp(op: QueuedOp, memberId: string): Promise<'saved' | 'queued'> {
  const owned = { ...op, memberId }
  if (pendingFor(memberId) > 0) {
    // older entries are still waiting: go behind them so a stop can't overtake its own start
    enqueue(owned)
    const { rejected } = await flushQueue((o) => executeOp(o, memberId), localStorage, memberId)
    const mine = rejected.find((r) => r.op.id === op.id)
    if (mine) throw new QueueError('rejected', mine.message)
    return loadQueue().some((o) => o.id === op.id) ? 'queued' : 'saved'
  }
  try {
    await executeOp(owned, memberId)
    return 'saved'
  } catch (e) {
    const err = e instanceof QueueError ? e : new QueueError('network', (e as Error).message)
    if (err.kind === 'duplicate') return 'saved'
    if (err.kind === 'network') {
      enqueue(owned)
      return 'queued'
    }
    throw err
  }
}

/** Sends anything waiting on this phone (app opened, back online). Entries the server refuses are shown in the in-app banner. */
export async function syncPending(memberId: string): Promise<void> {
  if (pendingFor(memberId) === 0) return
  const { rejected } = await flushQueue((op) => executeOp(op, memberId), localStorage, memberId)
  for (const r of rejected) {
    const detail: PushDetail = { title: 'A power entry was not saved', body: r.message }
    window.dispatchEvent(new CustomEvent(PUSH_EVENT, { detail }))
  }
}
