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

export function enqueue(op: QueuedOp, storage: Storage = localStorage) {
  const queue = loadQueue(storage).filter((o) => o.id !== op.id)
  save([...queue, op], storage)
}

export interface FlushResult {
  sent: number
  rejected: Array<{ op: QueuedOp; message: string }>
}

/** Replays queued ops in order. Stops at the first network failure; drops and reports rejected ops. */
export async function flushQueue(execute: (op: QueuedOp) => Promise<void>, storage: Storage = localStorage): Promise<FlushResult> {
  const result: FlushResult = { sent: 0, rejected: [] }
  const attempted = new Set<string>()
  for (;;) {
    // re-read each time: entries can be queued while a flush is running
    const op = loadQueue(storage).find((o) => !attempted.has(o.id))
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
