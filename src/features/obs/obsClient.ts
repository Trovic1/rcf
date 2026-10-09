// JSON explicitly: the browser build is JSON already, Node would otherwise pick msgpack
import OBSWebSocket, { EventSubscription } from 'obs-websocket-js/json'
import { droppedPercent, isAudioInput, meterFromMul, wsUrl } from './format'

export type ObsStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'error'

export interface ObsInput {
  name: string
  muted: boolean
  /** 0..1 on a -60..0 dB scale */
  level: number
}

export interface ObsState {
  status: ObsStatus
  error: string | null
  /** top of the OBS scene list first */
  scenes: string[]
  program: string | null
  streaming: { active: boolean; startedAt: number | null }
  recording: { active: boolean; startedAt: number | null }
  inputs: ObsInput[]
  stats: { cpu: number; fps: number; dropped: number } | null
}

export interface ObsConfig {
  host: string
  port: number
  password: string
}

const INITIAL: ObsState = {
  status: 'idle',
  error: null,
  scenes: [],
  program: null,
  streaming: { active: false, startedAt: null },
  recording: { active: false, startedAt: null },
  inputs: [],
  stats: null,
}

const AUTH_FAILED = 4009
const MAX_RETRY_MS = 15_000
const POLL_MS = 2_000
// OBS answers in milliseconds on a LAN; this long without a reply means the link is dead even if the socket looks open
const REQUEST_TIMEOUT_MS = 5_000
const LOST = 'Lost connection to OBS. Reconnecting…'

class ObsTimeout extends Error {}

/** Talks to OBS Studio's WebSocket server (protocol v5): connects, reconnects, and keeps a live snapshot. */
export class ObsController {
  private state: ObsState = INITIAL
  private listeners = new Set<(s: ObsState) => void>()
  private socket: OBSWebSocket | null = null
  private config: ObsConfig | null = null
  private manual = false
  private retries = 0
  /** Reconnect only after this address has worked once; a first failure is a wrong address or OBS not ready. */
  private everConnected = false
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private pollTimer: ReturnType<typeof setInterval> | null = null
  private readonly retryBaseMs: number
  private readonly requestTimeoutMs: number
  private readonly pollMs: number

  constructor(opts: { retryBaseMs?: number; requestTimeoutMs?: number; pollMs?: number } = {}) {
    this.retryBaseMs = opts.retryBaseMs ?? 1000
    this.requestTimeoutMs = opts.requestTimeoutMs ?? REQUEST_TIMEOUT_MS
    this.pollMs = opts.pollMs ?? POLL_MS
  }

  getState = (): ObsState => this.state

  subscribe = (fn: (s: ObsState) => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private set(patch: Partial<ObsState>) {
    this.state = { ...this.state, ...patch }
    for (const fn of this.listeners) fn(this.state)
  }

  async connect(config: ObsConfig): Promise<void> {
    this.disconnect()
    this.manual = false
    this.config = config
    this.retries = 0
    this.everConnected = false
    await this.attempt()
  }

  disconnect(): void {
    this.manual = true
    this.clearTimers()
    const s = this.socket
    this.socket = null
    if (s) void s.disconnect().catch(() => undefined)
    this.set({ ...INITIAL })
  }

  private clearTimers() {
    if (this.retryTimer) clearTimeout(this.retryTimer)
    if (this.pollTimer) clearInterval(this.pollTimer)
    this.retryTimer = null
    this.pollTimer = null
  }

  private async attempt(): Promise<void> {
    if (!this.config || this.manual) return
    this.set({ status: this.retries > 0 ? 'reconnecting' : 'connecting', error: null })
    const socket = new OBSWebSocket()
    this.socket = socket
    this.listen(socket)
    try {
      await this.timed(socket.connect(wsUrl(this.config.host, this.config.port), this.config.password || undefined, {
        rpcVersion: 1,
        eventSubscriptions: EventSubscription.All | EventSubscription.InputVolumeMeters,
      }))
    } catch (e) {
      if (socket !== this.socket) return
      const code = (e as { code?: number }).code
      if (code === AUTH_FAILED) {
        this.socket = null
        this.set({ ...INITIAL, status: 'error', error: 'Wrong OBS password. Check Tools → WebSocket Server Settings on the OBS laptop.' })
        return
      }
      this.socket = null
      void socket.disconnect().catch(() => undefined)
      this.lost()
      return
    }
    if (socket !== this.socket) return
    this.retries = 0
    this.everConnected = true
    try {
      await this.load()
    } catch {
      // a half-loaded session will be refreshed by the next poll or event
    }
    // the link may have dropped, or the user disconnected, while loading
    if (socket !== this.socket || this.manual) return
    this.clearTimers()
    this.set({ status: 'connected', error: null })
    this.pollTimer = setInterval(() => void this.poll(), this.pollMs)
  }

  /** A connection failed or dropped: reconnect if this address has worked before, otherwise say what to check. */
  private lost(reason?: string) {
    if (this.manual) return
    if (!this.everConnected) {
      this.clearTimers()
      const where = this.config ? `${this.config.host}:${this.config.port}` : 'that address'
      this.set({
        ...INITIAL,
        status: 'error',
        error: `Can't reach OBS at ${where}. Check the address, that OBS is open with the WebSocket server on, and that this phone is on the same Wi-Fi.`,
      })
      return
    }
    this.scheduleRetry(reason)
  }

  private scheduleRetry(reason?: string) {
    if (this.manual) return
    this.clearTimers()
    const delay = Math.min(this.retryBaseMs * 2 ** this.retries, MAX_RETRY_MS)
    this.retries += 1
    this.set({ status: 'reconnecting', error: reason ?? (this.retries > 2 ? `Can't reach OBS at ${this.config?.host}. Retrying…` : null) })
    this.retryTimer = setTimeout(() => void this.attempt(), delay)
  }

  private listen(socket: OBSWebSocket) {
    const mine = () => socket === this.socket
    socket.on('ConnectionClosed', (err) => {
      if (!mine() || this.manual || err.code === AUTH_FAILED) return
      this.socket = null
      this.lost()
    })
    socket.on('CurrentProgramSceneChanged', ({ sceneName }) => mine() && this.set({ program: sceneName }))
    socket.on('SceneListChanged', () => mine() && void this.loadScenes())
    socket.on('StreamStateChanged', ({ outputActive, outputState }) => {
      if (!mine() || !/STARTED|STOPPED/.test(outputState)) return
      this.set({ streaming: { active: outputActive, startedAt: outputActive ? Date.now() : null } })
    })
    socket.on('RecordStateChanged', ({ outputActive, outputState }) => {
      if (!mine() || !/STARTED|STOPPED/.test(outputState)) return
      this.set({ recording: { active: outputActive, startedAt: outputActive ? Date.now() : null } })
    })
    socket.on('InputMuteStateChanged', ({ inputName, inputMuted }) => {
      if (!mine()) return
      this.set({ inputs: this.state.inputs.map((i) => (i.name === inputName ? { ...i, muted: inputMuted } : i)) })
    })
    socket.on('InputVolumeMeters', ({ inputs }) => {
      if (!mine()) return
      const levels = new Map(
        (inputs as Array<{ inputName: string; inputLevelsMul: number[][] }>).map((i) => [
          i.inputName,
          meterFromMul(Math.max(0, ...i.inputLevelsMul.map((ch) => ch[0] ?? 0))),
        ]),
      )
      this.set({ inputs: this.state.inputs.map((i) => ({ ...i, level: i.muted ? 0 : (levels.get(i.name) ?? 0) })) })
    })
    socket.on('InputCreated', () => mine() && void this.loadInputs())
    socket.on('InputRemoved', () => mine() && void this.loadInputs())
    socket.on('InputNameChanged', () => mine() && void this.loadInputs())
  }

  private async load() {
    await Promise.all([this.loadScenes(), this.loadInputs(), this.poll()])
  }

  private async loadScenes() {
    const list = await this.socket!.call('GetSceneList')
    const scenes = [...(list.scenes as Array<{ sceneName: string; sceneIndex: number }>)]
      .sort((a, b) => b.sceneIndex - a.sceneIndex)
      .map((s) => s.sceneName)
    this.set({ scenes, program: list.currentProgramSceneName })
  }

  private async loadInputs() {
    const socket = this.socket!
    const { inputs } = await socket.call('GetInputList')
    const audio = (inputs as Array<{ inputName: string; inputKind: string }>).filter((i) => isAudioInput(i.inputKind))
    const withMute = await Promise.all(
      audio.map(async (i) => {
        const { inputMuted } = await socket.call('GetInputMute', { inputName: i.inputName })
        const previous = this.state.inputs.find((x) => x.name === i.inputName)
        return { name: i.inputName, muted: inputMuted, level: previous?.level ?? 0 }
      }),
    )
    this.set({ inputs: withMute })
  }

  private timed<T>(p: Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const t = setTimeout(() => reject(new ObsTimeout('OBS did not answer')), this.requestTimeoutMs)
      p.then((v) => { clearTimeout(t); resolve(v) }, (e) => { clearTimeout(t); reject(e) })
    })
  }

  /** The socket is open but OBS has gone quiet: drop it and reconnect, so nobody is fooled into thinking it's live. */
  private dropDeadLink(socket: OBSWebSocket) {
    if (socket !== this.socket) return
    this.socket = null
    void socket.disconnect().catch(() => {})
    this.lost(LOST)
  }

  private async poll() {
    const socket = this.socket
    if (!socket) return
    try {
      const [stream, record, stats] = await this.timed(Promise.all([socket.call('GetStreamStatus'), socket.call('GetRecordStatus'), socket.call('GetStats')]))
      this.set({
        streaming: { active: stream.outputActive, startedAt: stream.outputActive ? Date.now() - stream.outputDuration : null },
        recording: { active: record.outputActive, startedAt: record.outputActive ? Date.now() - record.outputDuration : null },
        stats: { cpu: stats.cpuUsage, fps: stats.activeFps, dropped: droppedPercent(stream.outputSkippedFrames, stream.outputTotalFrames) },
      })
    } catch (e) {
      if (e instanceof ObsTimeout) this.dropDeadLink(socket)
      // a closed socket is handled by the ConnectionClosed listener
    }
  }

  private async run<T>(fn: (s: OBSWebSocket) => Promise<T>): Promise<T> {
    const socket = this.socket
    if (!socket || this.state.status !== 'connected') throw new Error('Not connected to OBS.')
    try {
      return await this.timed(fn(socket))
    } catch (e) {
      if (e instanceof ObsTimeout) {
        this.dropDeadLink(socket)
        throw new Error('OBS did not respond, so that may not have happened. Reconnecting…')
      }
      throw new Error((e as Error).message || 'OBS refused that action.')
    }
  }

  setScene = (sceneName: string) => this.run((s) => s.call('SetCurrentProgramScene', { sceneName })).then(() => undefined)
  startStream = () => this.run((s) => s.call('StartStream')).then(() => undefined)
  stopStream = () => this.run((s) => s.call('StopStream')).then(() => undefined)
  startRecord = () => this.run((s) => s.call('StartRecord')).then(() => undefined)
  stopRecord = () => this.run((s) => s.call('StopRecord')).then(() => undefined)
  toggleMute = (inputName: string) => this.run((s) => s.call('ToggleInputMute', { inputName })).then(() => undefined)
}
