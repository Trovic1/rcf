// Integration: the real OBS client against the mock OBS server over a real WebSocket.
import { startMockObs } from '../../../tools/mock-obs/server.mjs'
import { ObsController, type ObsState } from './obsClient'

const PORT = 4499
let mock: Awaited<ReturnType<typeof startMockObs>>

const until = (obs: ObsController, test: (s: ObsState) => boolean, ms = 5000) =>
  new Promise<ObsState>((resolve, reject) => {
    const done = (s: ObsState) => test(s) && (clearTimeout(timer), off(), resolve(s))
    const off = obs.subscribe(done)
    const timer = setTimeout(() => { off(); reject(new Error(`timed out; last state ${JSON.stringify(obs.getState())}`)) }, ms)
    done(obs.getState())
  })

beforeEach(() => {
  mock = startMockObs({ port: PORT, password: 'secret', meterIntervalMs: 50, quiet: true })
})
afterEach(async () => {
  await mock.close()
})

test('connects with the password and loads scenes, program and audio inputs', async () => {
  const obs = new ObsController()
  await obs.connect({ host: 'localhost', port: PORT, password: 'secret' })
  const s = await until(obs, (x) => x.status === 'connected' && x.inputs.length > 0)
  expect(s.scenes).toEqual(['Lyrics Fullscreen', 'Pulpit Close', 'Wide Shot', 'Countdown']) // top of the OBS list first
  expect(s.program).toBe('Countdown')
  expect(s.inputs.map((i) => [i.name, i.muted])).toEqual([['Pulpit Mic', false], ['Mic/Aux', true], ['Desktop Audio', false]])
  obs.disconnect()
})

test('a wrong password is reported and not retried', async () => {
  const obs = new ObsController()
  await obs.connect({ host: 'localhost', port: PORT, password: 'nope' })
  const s = await until(obs, (x) => x.status === 'error')
  expect(s.error).toMatch(/password/i)
})

test('switching scenes, muting and going live update from OBS events', async () => {
  const obs = new ObsController()
  await obs.connect({ host: 'localhost', port: PORT, password: 'secret' })
  await until(obs, (x) => x.status === 'connected' && x.inputs.length > 0)

  await obs.setScene('Pulpit Close')
  await until(obs, (x) => x.program === 'Pulpit Close')
  expect(mock.state.program).toBe('Pulpit Close')

  await obs.toggleMute('Pulpit Mic')
  await until(obs, (x) => x.inputs.find((i) => i.name === 'Pulpit Mic')?.muted === true)

  await obs.startStream()
  const live = await until(obs, (x) => x.streaming.active)
  expect(live.streaming.startedAt).not.toBeNull()
  await obs.stopStream()
  await until(obs, (x) => !x.streaming.active)

  await obs.startRecord()
  await until(obs, (x) => x.recording.active)
  obs.disconnect()
})

test('live audio levels arrive from the meters', async () => {
  const obs = new ObsController()
  await obs.connect({ host: 'localhost', port: PORT, password: 'secret' })
  const s = await until(obs, (x) => (x.inputs.find((i) => i.name === 'Pulpit Mic')?.level ?? 0) > 0)
  expect(s.inputs.find((i) => i.name === 'Mic/Aux')?.level).toBe(0) // muted
  obs.disconnect()
})

test('reconnects by itself when OBS restarts', async () => {
  const obs = new ObsController({ retryBaseMs: 100 })
  await obs.connect({ host: 'localhost', port: PORT, password: 'secret' })
  await until(obs, (x) => x.status === 'connected')
  await mock.close()
  await until(obs, (x) => x.status === 'reconnecting')
  mock = startMockObs({ port: PORT, password: 'secret', meterIntervalMs: 50, quiet: true })
  await until(obs, (x) => x.status === 'connected', 8000)
  obs.disconnect()
})

test('notices when OBS stops answering on a half-dead Wi-Fi link, and recovers', async () => {
  const obs = new ObsController({ retryBaseMs: 100, requestTimeoutMs: 400, pollMs: 200 })
  await obs.connect({ host: 'localhost', port: PORT, password: 'secret' })
  await until(obs, (x) => x.status === 'connected')
  mock.freeze(true) // the socket stays open but nothing comes back, as when Wi-Fi silently drops
  const lost = await until(obs, (x) => x.status === 'reconnecting', 4000)
  expect(lost.error).toMatch(/Lost connection to OBS/)
  mock.freeze(false)
  await until(obs, (x) => x.status === 'connected', 8000)
  obs.disconnect()
})

test('a first connection to a wrong address says so plainly and stops, instead of "reconnecting" forever', async () => {
  const obs = new ObsController({ retryBaseMs: 100 })
  await obs.connect({ host: 'localhost', port: 4497, password: 'secret' }) // nothing listens here
  const s = await until(obs, (x) => x.status === 'error' || x.status === 'reconnecting', 5000)
  expect(s.status).toBe('error')
  expect(s.error).toMatch(/Can't reach OBS at localhost:4497/)
})
