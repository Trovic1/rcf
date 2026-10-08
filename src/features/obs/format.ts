/** ws://host:port from what a member types: "192.168.1.20", "192.168.1.20:4455" or a full ws:// URL. */
export function wsUrl(host: string, port: number | string = 4455): string {
  const h = host.trim().replace(/\/+$/, '')
  if (/^wss?:\/\//i.test(h)) return h
  return /:\d+$/.test(h) ? `ws://${h}` : `ws://${h}:${port}`
}

/** "1:02:03" or "02:03" for a live duration in ms. */
export function timecode(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export function droppedPercent(skipped: number, total: number): number {
  return total > 0 ? Math.round((skipped / total) * 1000) / 10 : 0
}

/** OBS reports levels as linear multipliers; show them on a -60 dB … 0 dB scale as 0 … 1. */
export function meterFromMul(mul: number): number {
  if (!(mul > 0)) return 0
  const db = 20 * Math.log10(mul)
  return Math.min(1, Math.max(0, (db + 60) / 60))
}

/** Input kinds that carry audio and belong in the mixer. */
export function isAudioInput(kind: string): boolean {
  return /wasapi|pulse|coreaudio|alsa|jack|sndio|audio/i.test(kind)
}
