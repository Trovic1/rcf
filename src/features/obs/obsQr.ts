import type { ObsConfig } from './obsClient'

/**
 * Reads the QR code from OBS → Tools → WebSocket Server Settings → Show Connect Info:
 * "obsws://192.168.1.20:4455/password" (no "/password" when authentication is off).
 * The password is everything after the first "/" following the address, as OBS writes it.
 */
export function parseObsQr(text: string): ObsConfig | null {
  const m = /^obsws:\/\/([^/:\s]+)(?::(\d{1,5}))?(?:\/(.*))?$/i.exec(text.trim())
  if (!m) return null
  const port = m[2] ? Number(m[2]) : 4455
  if (port < 1 || port > 65535) return null
  return { host: m[1], port, password: m[3] ?? '' }
}
