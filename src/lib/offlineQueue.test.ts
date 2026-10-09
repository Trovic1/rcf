import { enqueue, flushQueue, loadQueue, pendingFor, QueueError, type QueuedOp } from './offlineQueue'

function memoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
    clear: () => data.clear(),
    key: (i) => [...data.keys()][i] ?? null,
    get length() { return data.size },
  }
}

const op = (id: string, kind: QueuedOp['kind'] = 'fuel'): QueuedOp => ({ id, kind, payload: { n: id }, queuedAt: '2026-10-07T10:00:00Z' })

test('enqueue keeps order and survives a reload', () => {
  const s = memoryStorage()
  enqueue(op('a'), s)
  enqueue(op('b'), s)
  expect(loadQueue(s).map((o) => o.id)).toEqual(['a', 'b'])
})

test('enqueueing the same client id twice keeps one copy', () => {
  const s = memoryStorage()
  enqueue(op('a'), s)
  enqueue(op('a'), s)
  expect(loadQueue(s)).toHaveLength(1)
})

test('flush sends everything in order and empties the queue', async () => {
  const s = memoryStorage()
  enqueue(op('a'), s)
  enqueue(op('b'), s)
  const sent: string[] = []
  const result = await flushQueue(async (o) => void sent.push(o.id), s)
  expect(sent).toEqual(['a', 'b'])
  expect(result).toEqual({ sent: 2, rejected: [] })
  expect(loadQueue(s)).toEqual([])
})

test('a duplicate counts as already sent', async () => {
  const s = memoryStorage()
  enqueue(op('a'), s)
  const result = await flushQueue(async () => { throw new QueueError('duplicate', 'already saved') }, s)
  expect(result.sent).toBe(1)
  expect(loadQueue(s)).toEqual([])
})

test('a network failure stops the flush and keeps the rest for later', async () => {
  const s = memoryStorage()
  enqueue(op('a'), s)
  enqueue(op('b'), s)
  enqueue(op('c'), s)
  const result = await flushQueue(async (o) => {
    if (o.id === 'b') throw new QueueError('network', 'offline')
  }, s)
  expect(result.sent).toBe(1)
  expect(loadQueue(s).map((o) => o.id)).toEqual(['b', 'c'])
})

test('a rejected entry is dropped and reported, the rest still go', async () => {
  const s = memoryStorage()
  enqueue(op('a'), s)
  enqueue(op('b'), s)
  const result = await flushQueue(async (o) => {
    if (o.id === 'a') throw new QueueError('rejected', 'Already started by Emeka')
  }, s)
  expect(result).toEqual({ sent: 1, rejected: [{ op: op('a'), message: 'Already started by Emeka' }] })
  expect(loadQueue(s)).toEqual([])
})

test('a corrupted store reads as empty', () => {
  const s = memoryStorage()
  s.setItem('rcf.offlineQueue.v1', '{not json')
  expect(loadQueue(s)).toEqual([])
})

test('an entry queued while a flush is running is not lost', async () => {
  const storage = memoryStorage()
  enqueue(op('a'), storage)
  const sent: string[] = []
  await flushQueue(async (o) => {
    // the member taps Stop on a weak signal mid-flush, and it falls back to the queue
    if (o.id === 'a') enqueue(op('late', 'stop_run'), storage)
    sent.push(o.id)
  }, storage)
  // either sent in this flush or still waiting — never silently dropped
  expect([...sent, ...loadQueue(storage).map((o) => o.id)]).toContain('late')
})

test("a flush only sends the signed-in member's own entries; others wait for their owner", async () => {
  const storage = memoryStorage()
  enqueue({ ...op('a'), memberId: 'ada' }, storage)
  enqueue({ ...op('b'), memberId: 'bayo' }, storage)
  const sent: string[] = []
  await flushQueue(async (o) => { sent.push(o.id) }, storage, 'bayo')
  expect(sent).toEqual(['b'])
  expect(loadQueue(storage).map((o) => o.id)).toEqual(['a'])
  expect(pendingFor('ada', storage)).toBe(1)
  expect(pendingFor('bayo', storage)).toBe(0)
})

test('two flushes at once share one run, so nothing is sent twice', async () => {
  const storage = memoryStorage()
  enqueue(op('a'), storage)
  let calls = 0
  const execute = async () => { calls++; await new Promise((r) => setTimeout(r, 20)) }
  await Promise.all([flushQueue(execute, storage), flushQueue(execute, storage)])
  expect(calls).toBe(1)
})
