import { enqueue, loadQueue, QueueError } from '../../lib/offlineQueue'
import { PUSH_EVENT } from '../../lib/pushEvents'
import { executeOp } from './api'
import { syncPending } from './sync'

vi.mock('./api', () => ({ executeOp: vi.fn() }))

beforeEach(() => localStorage.clear())

const op = (id: string) => ({ id, kind: 'fuel' as const, payload: {}, queuedAt: '2026-10-08T10:00:00Z' })

test('entries waiting on the phone are sent when the app opens', async () => {
  enqueue(op('a'))
  vi.mocked(executeOp).mockResolvedValue()
  await syncPending('m1')
  expect(executeOp).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }), 'm1')
  expect(loadQueue()).toEqual([])
})

test('an entry the server refuses is announced, not dropped silently', async () => {
  enqueue(op('b'))
  vi.mocked(executeOp).mockRejectedValue(new QueueError('rejected', 'The generator is already running.'))
  const seen: string[] = []
  const onPush = (e: Event) => seen.push((e as CustomEvent<{ body: string }>).detail.body)
  window.addEventListener(PUSH_EVENT, onPush)
  await syncPending('m1')
  window.removeEventListener(PUSH_EVENT, onPush)
  expect(seen).toEqual(['The generator is already running.'])
})

test('a new action waits behind older ones still queued, so a stop never overtakes its start', async () => {
  const { submitOp } = await import('./sync')
  enqueue({ ...op('start'), kind: 'start_run', memberId: 'm1' })
  const order: string[] = []
  vi.mocked(executeOp).mockImplementation(async (o) => { order.push(o.id) })
  const outcome = await submitOp({ ...op('stop'), kind: 'stop_run' }, 'm1')
  expect(order).toEqual(['start', 'stop'])
  expect(outcome).toBe('saved')
})
