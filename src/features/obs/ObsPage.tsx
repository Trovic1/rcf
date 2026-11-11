import { useEffect, useState, type FormEvent } from 'react'
import { Capacitor } from '@capacitor/core'
import { Circle, Mic, MicOff, Plug, QrCode, Radio, Unplug, Video, WifiOff } from 'lucide-react'
import Coupon, { CouponField, CouponHead, Perforation } from '../../ui/Coupon'
import Field from '../../ui/Field'
import GetAppLink from '../../ui/GetAppLink'
import HoldButton from '../../ui/HoldButton'
import Stamp from '../../ui/Stamp'
import { timecode } from './format'
import { loadSavedConnection, obs, saveConnection, useObs } from './obsStore'
import { parseObsQr } from './obsQr'
import { canScan, scanQrCode } from './scanQr'

function useTick(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [active])
  return now
}

const STATUS_LABEL = { idle: 'Offline', connecting: 'Connecting…', connected: 'Connected', reconnecting: 'Reconnecting…', error: 'Offline' } as const

export default function ObsPage() {
  const s = useObs()
  const saved = loadSavedConnection()
  const [host, setHost] = useState(saved?.host ?? '')
  const [port, setPort] = useState(String(saved?.port ?? 4455))
  const [password, setPassword] = useState(saved?.password ?? '')
  const [actionError, setActionError] = useState<string | null>(null)
  const [scanNote, setScanNote] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const live = s.status === 'connected'
  const now = useTick(s.streaming.active || s.recording.active)
  // a secure (https) website can't open ws:// connections to the church laptop; the app and local builds can
  const blocked = typeof window !== 'undefined' && window.location.protocol === 'https:' && !Capacitor.isNativePlatform()

  // reconnect to the last OBS laptop when the tab opens
  useEffect(() => {
    const last = loadSavedConnection()
    if (last && obs.getState().status === 'idle' && !blocked) void obs.connect(last)
  }, [blocked])

  async function connect(e: FormEvent) {
    e.preventDefault()
    if (!host.trim()) return
    const config = { host: host.trim(), port: Number(port) || 4455, password }
    saveConnection(config)
    await obs.connect(config)
  }

  /** Scan the QR from OBS → Tools → WebSocket Server Settings → Show Connect Info, then connect straight away. */
  async function scan() {
    setScanNote(null)
    setScanning(true)
    try {
      const result = await scanQrCode()
      if (result.kind === 'cancelled') return
      if (result.kind === 'preparing') {
        setScanNote('Getting the scanner ready on this phone (needs internet once). Try again in a minute.')
        return
      }
      if (result.kind === 'unavailable') {
        setScanNote(`Can't scan here: ${result.message} Type the details instead.`)
        return
      }
      const config = parseObsQr(result.text)
      if (!config) {
        setScanNote("That isn't the OBS code. In OBS open Tools → WebSocket Server Settings → Show Connect Info, and scan the QR there.")
        return
      }
      setHost(config.host)
      setPort(String(config.port))
      setPassword(config.password)
      saveConnection(config)
      await obs.connect(config)
    } finally {
      setScanning(false)
    }
  }

  async function act(fn: () => Promise<void>) {
    setActionError(null)
    try {
      await fn()
    } catch (e) {
      setActionError((e as Error).message)
    }
  }

  if (blocked) {
    return (
      <div className="flex flex-col gap-5">
        <h1 className="px-1 text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">OBS</h1>
        <Coupon>
          <CouponHead><Video aria-hidden="true" size={14} strokeWidth={2.5} /> OBS remote</CouponHead>
          <p className="px-5 py-5 text-[0.95rem] text-ink-2 !pb-3">The OBS remote works in the OC-HUB Android app, on the church Wi-Fi. Browsers block it on the website.</p>
          <p className="px-5 pb-5"><GetAppLink /></p>
        </Coupon>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3 px-1">
        <h1 className="text-[1.65rem] font-extrabold leading-tight tracking-tight [font-stretch:90%]">OBS</h1>
        <span className={`caps pb-1 text-[0.75rem] ${live ? 'text-ok' : s.status === 'reconnecting' ? 'text-carbon' : 'text-ink-2'}`}>{STATUS_LABEL[s.status]}</span>
      </div>

      {s.status === 'reconnecting' ? (
        <div role="alert" className="flex items-start gap-3 rounded-lg bg-void px-4 py-3 text-white">
          <WifiOff aria-hidden="true" size={20} className="mt-0.5 shrink-0" />
          <p className="text-[0.95rem] leading-snug">
            <span className="block font-bold">Lost connection to OBS. Reconnecting…</span>
            Controls are paused until it's back. Check the OBS laptop is on the same Wi-Fi.
            {actionError && <span className="mt-1.5 block font-semibold">{actionError}</span>}
          </p>
        </div>
      ) : (s.error || actionError) && <p role="alert" className="rounded-lg bg-void/10 px-4 py-3 text-sm font-medium text-void">{actionError ?? s.error}</p>}

      {s.status === 'idle' || s.status === 'error' ? (
        <Coupon as="section" aria-label="Connect to OBS">
          <CouponHead><Plug aria-hidden="true" size={14} strokeWidth={2.5} /> Connect</CouponHead>
          <form onSubmit={connect} className="flex flex-col gap-4 px-5 pb-5 pt-4">
            {canScan() && (
              <>
                <button type="button" data-offline-ok className="btn btn-navy w-full" disabled={scanning} onClick={() => void scan()}>
                  <QrCode aria-hidden="true" size={18} strokeWidth={2.25} /> {scanning ? 'Scanning…' : 'Scan OBS QR code'}
                </button>
                <p className="-mt-2 text-sm text-ink-2">In OBS: Tools → WebSocket Server Settings → Show Connect Info. Or type the details below.</p>
                {scanNote && <p role="status" className="rounded-md bg-carbon-wash px-3 py-2 text-sm text-ink">{scanNote}</p>}
              </>
            )}
            <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
              <Field label="OBS laptop address" hint="e.g. 192.168.1.20">
                <input className="field-input tnum" inputMode="decimal" autoCapitalize="off" autoCorrect="off" value={host} onChange={(e) => setHost(e.target.value)} />
              </Field>
              <Field label="Port">
                <input className="field-input tnum" inputMode="numeric" value={port} onChange={(e) => setPort(e.target.value)} />
              </Field>
            </div>
            <Field label="Password" hint="From Tools → WebSocket Server Settings in OBS.">
              <input className="field-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <button data-offline-ok className="btn btn-primary w-full" disabled={!host.trim()}>Connect</button>
          </form>
        </Coupon>
      ) : (
        <>
          <Coupon as="section" aria-label="Live status">
            <CouponHead right={
              <button className="caps -my-2.5 flex min-h-11 items-center gap-1 text-[0.75rem] text-on-navy-2 hover:text-on-navy" onClick={() => obs.disconnect()}>
                <Unplug aria-hidden="true" size={13} /> Disconnect
              </button>
            }>
              <Radio aria-hidden="true" size={14} strokeWidth={2.5} /> {saved?.host ?? 'OBS'}
            </CouponHead>
            <div className="flex items-center justify-between gap-4 px-5 pb-4 pt-4">
              <div>
                <p className="caps text-[0.75rem] text-ink-2">Stream</p>
                <p className={`carbon text-[2.2rem] leading-none ${s.streaming.active ? '!text-void' : ''}`}>
                  {s.streaming.active && s.streaming.startedAt ? timecode(now - s.streaming.startedAt) : '00:00'}
                </p>
              </div>
              {s.streaming.active ? <Stamp label="Live" tone="void" press className="text-[1.05rem]" /> : <Stamp label="Off air" tone="navy" className="text-[0.85rem]" />}
            </div>
            <Perforation />
            <div className="grid grid-cols-4 gap-3 px-5 py-3">
              <CouponField label="Rec">
                <span className={`carbon flex items-center gap-1 text-[0.85rem] ${s.recording.active ? '!text-void' : ''}`}>
                  {s.recording.active && <Circle aria-hidden="true" size={9} fill="currentColor" />}
                  {s.recording.active && s.recording.startedAt ? timecode(now - s.recording.startedAt) : 'Off'}
                </span>
              </CouponField>
              <CouponField label="Dropped"><span className={`carbon text-[0.85rem] ${(s.stats?.dropped ?? 0) > 1 ? '!text-void' : ''}`}>{s.stats ? `${s.stats.dropped}%` : '—'}</span></CouponField>
              <CouponField label="CPU"><span className="carbon text-[0.85rem]">{s.stats ? `${Math.round(s.stats.cpu)}%` : '—'}</span></CouponField>
              <CouponField label="FPS"><span className="carbon text-[0.85rem]">{s.stats ? Math.round(s.stats.fps) : '—'}</span></CouponField>
            </div>
          </Coupon>

          <section aria-label="Scenes" className="flex flex-col gap-3">
            <h2 className="px-1 text-lg font-bold [font-stretch:90%]">Scenes</h2>
            <div className="grid grid-cols-2 gap-3">
              {s.scenes.map((scene) => {
                const onAir = scene === s.program
                return (
                  <button key={scene} aria-pressed={onAir} aria-label={onAir ? `${scene}, on air` : scene} disabled={!live}
                    onClick={() => !onAir && void act(() => obs.setScene(scene))}
                    className={`coupon flex min-h-20 flex-col items-start justify-between gap-2 px-4 py-3 text-left disabled:opacity-50 ${onAir ? '!bg-yellow text-navy' : ''}`}>
                    <span className="font-extrabold leading-tight [font-stretch:90%]">{scene}</span>
                    {onAir && <span className="tabcap caps bg-void text-white">On air</span>}
                  </button>
                )
              })}
            </div>
          </section>

          <section aria-label="Stream and record" className="flex flex-col gap-3">
            {s.streaming.active
              ? <HoldButton label="Hold to end stream" tone="danger" disabled={!live} onConfirm={() => void act(obs.stopStream)} icon={<Radio aria-hidden="true" size={17} />} />
              : <HoldButton label="Hold to go live" disabled={!live} onConfirm={() => void act(obs.startStream)} icon={<Radio aria-hidden="true" size={17} />} />}
            {s.recording.active
              ? <HoldButton label="Hold to stop recording" tone="navy" disabled={!live} onConfirm={() => void act(obs.stopRecord)} icon={<Circle aria-hidden="true" size={14} fill="currentColor" />} />
              : <HoldButton label="Hold to record" tone="navy" disabled={!live} onConfirm={() => void act(obs.startRecord)} icon={<Circle aria-hidden="true" size={14} />} />}
          </section>

          <Coupon as="section" aria-label="Audio">
            <CouponHead><Mic aria-hidden="true" size={14} strokeWidth={2.5} /> Audio</CouponHead>
            {s.inputs.length === 0 && <p className="px-5 py-4 text-sm text-ink-2">No audio sources found in OBS.</p>}
            <ul className="divide-y divide-dashed divide-rule">
              {s.inputs.map((input) => (
                <li key={input.name} className="flex items-center gap-3 px-4 py-3">
                  <button aria-label={input.muted ? `Unmute ${input.name}` : `Mute ${input.name}`} disabled={!live}
                    onClick={() => void act(() => obs.toggleMute(input.name))}
                    className={`grid size-11 shrink-0 place-items-center rounded-md disabled:opacity-50 ${input.muted ? 'bg-void text-white' : 'bg-stock text-ink'}`}>
                    {input.muted ? <MicOff aria-hidden="true" size={19} /> : <Mic aria-hidden="true" size={19} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-baseline justify-between gap-2">
                      <span className="truncate font-semibold">{input.name}</span>
                      {input.muted && <span className="caps shrink-0 text-[0.75rem] text-void">Muted</span>}
                    </p>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-stock" aria-hidden="true">
                      <div
                        className={`h-full w-full origin-left rounded-full ${input.level > 0.9 ? 'bg-void' : input.level > 0.75 ? 'bg-yellow' : 'bg-ok'}`}
                        style={{ transform: `scaleX(${input.level.toFixed(3)})`, transition: 'transform 90ms linear' }}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </Coupon>
        </>
      )}
    </div>
  )
}
