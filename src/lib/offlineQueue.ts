/**
 * Log entries made without internet are kept on the phone and replayed later.
 * Each op carries the entry's client id, so a replay that already landed is recognised as a duplicate.
 */
export interface QueuedOp {
  /** The entry's client_id. */
  id: string
  kind: 'start_run' | 'stop_run' | 'fuel' | 'maintenance'
  payload: Record<string, unknown>
  /** When the member actually tapped it. */
  queuedAt: string
  /** Who logged it: only sent while that member is signed in on this phone. */
  memberId?: string
}

export type QueueErrorKind = 'network' | 'duplicate' | 'rejected'

export class QueueError extends Error {
  constructor(public kind: QueueErrorKind, message: string) {
    super(message)
  }
}

const KEY = 'rcf.offlineQueue.v1'

export function loadQueue(storage: Storage = localStorage): QueuedOp[] {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(KEY) ?? '[]')
    return Array.isArray(parsed) ? (parsed as QueuedOp[]) : []
  } catch {
    return []
  }
}

function save(queue: QueuedOp[], storage: Storage) {
  storage.setItem(KEY, JSON.stringify(queue))
}

/** Tells open screens the queue changed (an entry was queued or sent). */
export const QUEUE_EVENT = 'rcf:queue'
function changed() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(QUEUE_EVENT))
}

export function enqueue(op: QueuedOp, storage: Storage = localStorage) {
  const queue = loadQueue(storage).filter((o) => o.id !== op.id)
  save([...queue, op], storage)
  changed()
}

const ownedBy = (op: QueuedOp, memberId?: string) => !memberId || !op.memberId || op.memberId === memberId

/** How many entries are waiting for this member. */
export function pendingFor(memberId: string, storage: Storage = localStorage): number {
  return loadQueue(storage).filter((o) => ownedBy(o, memberId)).length
}

export interface FlushResult {
  sent: number
  rejected: Array<{ op: QueuedOp; message: string }>
}

let running: Promise<FlushResult> | null = null

/**
 * Replays queued ops in order: only the given member's (and older unowned ones). Stops at the first network
 * failure; drops and reports rejected ops. Concurrent calls share one run so nothing is sent twice.
 */
export function flushQueue(execute: (op: QueuedOp) => Promise<void>, storage: Storage = localStorage, memberId?: string): Promise<FlushResult> {
  if (!running) {
    running = flush(execute, storage, memberId).finally(() => {
      running = null
      changed()
    })
  }
  return running
}

async function flush(execute: (op: QueuedOp) => Promise<void>, storage: Storage, memberId?: string): Promise<FlushResult> {
  const result: FlushResult = { sent: 0, rejected: [] }
  const attempted = new Set<string>()
  for (;;) {
    // re-read each time: entries can be queued while a flush is running
    const op = loadQueue(storage).find((o) => !attempted.has(o.id) && ownedBy(o, memberId))
    if (!op) break
    attempted.add(op.id)
    try {
      await execute(op)
      result.sent += 1
    } catch (e) {
      const kind = e instanceof QueueError ? e.kind : 'network'
      if (kind === 'network') break
      if (kind === 'duplicate') result.sent += 1
      else result.rejected.push({ op, message: (e as Error).message })
    }
    save(loadQueue(storage).filter((o) => o.id !== op.id), storage)
  }
  return result
}
