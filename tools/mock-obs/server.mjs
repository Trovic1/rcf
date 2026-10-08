// A stand-in for OBS Studio's built-in WebSocket server (obs-websocket protocol v5), for developing and
// testing the OC-HUB OBS remote without the church laptop.
//
//   node tools/mock-obs/server.mjs                     # no password, port 4455
//   node tools/mock-obs/server.mjs --password secret --port 4455
//
// Implements the parts the app uses: Hello/Identify (with real password auth), scenes, stream, record,
// input mute, stats, and the matching events including high-volume InputVolumeMeters.
import { createHash, randomBytes } from 'node:crypto'
import { networkInterfaces } from 'node:os'
import { WebSocketServer } from 'ws'

const OP = { Hello: 0, Identify: 1, Identified: 2, Reidentify: 3, Event: 5, Request: 6, RequestResponse: 7 }
const SUB = { Scenes: 1 << 2, Inputs: 1 << 3, Outputs: 1 << 6, InputVolumeMeters: 1 << 16 }

const sha256b64 = (s) => createHash('sha256').update(s).digest('base64')

export function startMockObs({ port = 4455, password = '', meterIntervalMs = 100, quiet = false } = {}) {
  let frozen = false
  const state = {
    scenes: ['Lyrics Fullscreen', 'Pulpit Close', 'Wide Shot', 'Countdown'],
    program: 'Countdown',
    stream: { active: false, startedAt: 0 },
    record: { active: false, startedAt: 0 },
    inputs: [
      { inputName: 'Pulpit Mic', inputKind: 'wasapi_input_capture', muted: false },
      { inputName: 'Mic/Aux', inputKind: 'wasapi_input_capture', muted: true },
      { inputName: 'Desktop Audio', inputKind: 'wasapi_output_capture', muted: false },
      { inputName: 'Camera 1', inputKind: 'dshow_input', muted: false },
      { inputName: 'Lyrics', inputKind: 'browser_source', muted: false },
    ],
    skipped: 0,
    total: 0,
  }
  const uuid = (name) => createHash('md5').update(name).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-')
  const timecode = (ms) => {
    const t = new Date(ms).toISOString()
    return `${t.slice(11, 19)}.${t.slice(20, 23)}`
  }
  const log = (...a) => quiet || console.log('[mock-obs]', ...a)

  const wss = new WebSocketServer({
    port,
    handleProtocols: (protocols) => (protocols.has('obswebsocket.json') ? 'obswebsocket.json' : false),
  })
  const clients = new Set()

  function send(ws, op, d) {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ op, d }))
  }
  function emit(eventType, eventData, intent) {
    for (const c of clients) if (c.identified && c.subs & intent) send(c.ws, OP.Event, { eventType, eventIntent: intent, eventData })
  }

  function outputStatus(o) {
    const duration = o.active ? Date.now() - o.startedAt : 0
    return { outputActive: o.active, outputTimecode: timecode(duration), outputDuration: duration }
  }

  const handlers = {
    GetVersion: () => ({
      obsVersion: '30.2.0', obsWebSocketVersion: '5.5.0', rpcVersion: 1, availableRequests: Object.keys(handlers),
      supportedImageFormats: ['png', 'jpg'], platform: 'windows', platformDescription: 'Mock OBS for OC-HUB',
    }),
    GetSceneList: () => ({
      currentProgramSceneName: state.program, currentProgramSceneUuid: uuid(state.program),
      currentPreviewSceneName: null, currentPreviewSceneUuid: null,
      // like OBS: index 0 is the bottom of the scene list, and the array is returned bottom-first
      scenes: state.scenes.map((sceneName, i) => ({ sceneIndex: state.scenes.length - 1 - i, sceneName, sceneUuid: uuid(sceneName) })).reverse(),
    }),
    SetCurrentProgramScene: ({ sceneName }) => {
      if (!state.scenes.includes(sceneName)) throw Object.assign(new Error(`No source was found by the name of \`${sceneName}\`.`), { code: 600 })
      state.program = sceneName
      emit('CurrentProgramSceneChanged', { sceneName, sceneUuid: uuid(sceneName) }, SUB.Scenes)
      log('program scene ->', sceneName)
    },
    GetStreamStatus: () => ({
      ...outputStatus(state.stream), outputReconnecting: false, outputCongestion: 0.02,
      outputBytes: state.stream.active ? Math.round((Date.now() - state.stream.startedAt) * 300) : 0,
      outputSkippedFrames: state.skipped, outputTotalFrames: state.total,
    }),
    StartStream: () => toggleOutput('stream', true),
    StopStream: () => toggleOutput('stream', false),
    GetRecordStatus: () => ({ ...outputStatus(state.record), outputPaused: false, outputBytes: 0 }),
    StartRecord: () => toggleOutput('record', true),
    StopRecord: () => toggleOutput('record', false),
    GetInputList: () => ({
      inputs: state.inputs.map((i) => ({ inputName: i.inputName, inputUuid: uuid(i.inputName), inputKind: i.inputKind, unversionedInputKind: i.inputKind })),
    }),
    GetInputMute: ({ inputName }) => ({ inputMuted: findInput(inputName).muted }),
    SetInputMute: ({ inputName, inputMuted }) => setMute(findInput(inputName), inputMuted),
    ToggleInputMute: ({ inputName }) => {
      const input = findInput(inputName)
      setMute(input, !input.muted)
      return { inputMuted: input.muted }
    },
    GetStats: () => ({
      cpuUsage: 7 + Math.random() * 6, memoryUsage: 512, availableDiskSpace: 120_000, activeFps: 30,
      averageFrameRenderTime: 2.1, renderSkippedFrames: 0, renderTotalFrames: state.total,
      outputSkippedFrames: state.skipped, outputTotalFrames: state.total,
      webSocketSessionIncomingMessages: 0, webSocketSessionOutgoingMessages: 0,
    }),
  }

  function findInput(name) {
    const input = state.inputs.find((i) => i.inputName === name)
    if (!input) throw Object.assign(new Error(`No source was found by the name of \`${name}\`.`), { code: 600 })
    return input
  }
  function setMute(input, muted) {
    input.muted = Boolean(muted)
    emit('InputMuteStateChanged', { inputName: input.inputName, inputUuid: uuid(input.inputName), inputMuted: input.muted }, SUB.Inputs)
    log(input.inputName, input.muted ? 'muted' : 'unmuted')
  }
  function toggleOutput(kind, on) {
    const o = state[kind]
    if (o.active === on) throw Object.assign(new Error(on ? 'Output is already running.' : 'Output is not running.'), { code: on ? 500 : 501 })
    const event = kind === 'stream' ? 'StreamStateChanged' : 'RecordStateChanged'
    emit(event, { outputActive: false, outputState: on ? 'OBS_WEBSOCKET_OUTPUT_STARTING' : 'OBS_WEBSOCKET_OUTPUT_STOPPING' }, SUB.Outputs)
    o.active = on
    o.startedAt = on ? Date.now() : 0
    if (kind === 'stream' && on) { state.skipped = 0; state.total = 0 }
    emit(event, { outputActive: on, outputState: on ? 'OBS_WEBSOCKET_OUTPUT_STARTED' : 'OBS_WEBSOCKET_OUTPUT_STOPPED', ...(kind === 'record' ? { outputPath: on ? null : 'C:/Videos/service.mkv' } : {}) }, SUB.Outputs)
    log(kind, on ? 'started' : 'stopped')
  }

  wss.on('connection', (ws) => {
    const client = { ws, identified: false, subs: 0, challenge: '', salt: '' }
    clients.add(client)
    const hello = { obsWebSocketVersion: '5.5.0', rpcVersion: 1 }
    if (password) {
      client.challenge = randomBytes(32).toString('base64')
      client.salt = randomBytes(32).toString('base64')
      hello.authentication = { challenge: client.challenge, salt: client.salt }
    }
    send(ws, OP.Hello, hello)

    ws.on('message', (raw) => {
      if (frozen) return // a half-dead link: the socket is open but nothing gets through
      let msg
      try { msg = JSON.parse(String(raw)) } catch { return ws.close(4002, 'Message decode error') }
      const { op, d } = msg
      if (op === OP.Identify) {
        if (password) {
          const expected = sha256b64(sha256b64(password + client.salt) + client.challenge)
          if (d?.authentication !== expected) return ws.close(4009, 'Authentication failed.')
        }
        client.identified = true
        client.subs = d?.eventSubscriptions ?? 0x7ff
        send(ws, OP.Identified, { negotiatedRpcVersion: 1 })
        log('client identified')
        return
      }
      if (!client.identified) return ws.close(4007, 'Not identified')
      if (op === OP.Reidentify) {
        client.subs = d?.eventSubscriptions ?? client.subs
        return send(ws, OP.Identified, { negotiatedRpcVersion: 1 })
      }
      if (op === OP.Request) {
        const handler = handlers[d.requestType]
        const base = { requestType: d.requestType, requestId: d.requestId }
        if (!handler) return send(ws, OP.RequestResponse, { ...base, requestStatus: { result: false, code: 204, comment: 'Your request type is not valid.' } })
        try {
          const responseData = handler(d.requestData ?? {})
          send(ws, OP.RequestResponse, { ...base, requestStatus: { result: true, code: 100 }, ...(responseData ? { responseData } : {}) })
        } catch (e) {
          send(ws, OP.RequestResponse, { ...base, requestStatus: { result: false, code: e.code ?? 500, comment: e.message } })
        }
      }
    })
    ws.on('close', () => clients.delete(client))
  })

  // frames tick and audio meters, as OBS would report them
  const tick = setInterval(() => {
    if (frozen) return
    if (state.stream.active) {
      state.total += 3
      if (Math.random() < 0.02) state.skipped += 1
    }
    const inputs = state.inputs
      .filter((i) => i.inputKind.includes('wasapi'))
      .map((i) => {
        const level = i.muted ? 0 : 0.05 + Math.random() * (i.inputName === 'Pulpit Mic' ? 0.6 : 0.3)
        return { inputName: i.inputName, inputUuid: uuid(i.inputName), inputLevelsMul: [[level, level * 1.1, level * 1.2], [level * 0.9, level, level * 1.1]] }
      })
    emit('InputVolumeMeters', { inputs }, SUB.InputVolumeMeters)
  }, meterIntervalMs)

  return {
    port,
    state,
    /** Stop answering and stop sending, without closing anything — what a silently dropped Wi-Fi looks like. */
    freeze: (on) => { frozen = on },
    close: () => new Promise((resolve) => { clearInterval(tick); for (const c of clients) c.ws.terminate(); wss.close(() => resolve()) }),
  }
}

// Run directly: node tools/mock-obs/server.mjs [--port 4455] [--password secret]
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`)
    return i > -1 ? process.argv[i + 1] : fallback
  }
  const port = Number(arg('port', 4455))
  const password = arg('password', '')
  startMockObs({ port, password })
  const ips = Object.values(networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address)
  console.log(`Mock OBS listening on port ${port}${password ? ' (password required)' : ' (no password)'}`)
  console.log(`Connect from this PC: localhost:${port}`)
  for (const ip of ips) console.log(`Connect from a phone on the same Wi-Fi: ${ip}:${port}`)
}
