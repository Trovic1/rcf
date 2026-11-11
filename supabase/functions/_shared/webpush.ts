// Web Push sender (RFC 8291 "aes128gcm" encryption + RFC 8292 VAPID), Web Crypto only, so it runs in Deno
// (the edge function) and in Node (the tests) unchanged. Used for the website on iPhone and other browsers.

export type SendResult = 'ok' | 'invalid-token' | 'error'

export interface WebSubscription {
  endpoint: string
  /** The browser's public key, base64url (65-byte uncompressed P-256 point). */
  p256dh: string
  /** The browser's auth secret, base64url (16 bytes). */
  auth: string
}

export interface VapidKeys {
  /** base64url, 65-byte uncompressed P-256 public key (what the browser subscribes with). */
  publicKey: string
  /** base64url, 32-byte P-256 private scalar. */
  privateKey: string
  /** "mailto:someone@example.com" or an https URL, so push services can reach the sender. */
  subject: string
}

const enc = new TextEncoder()
/** Bytes backed by a plain ArrayBuffer (what Web Crypto and fetch accept). */
type Bytes = Uint8Array<ArrayBuffer>

export function b64urlEncode(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function b64urlDecode(text: string): Bytes {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4)
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

function concat(...parts: Uint8Array[]): Bytes {
  const out: Bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let i = 0
  for (const p of parts) {
    out.set(p, i)
    i += p.length
  }
  return out
}

async function hmac(key: Bytes, data: Bytes): Promise<Bytes> {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data))
}

/** HKDF (RFC 5869) with a single expand block, which is all Web Push needs (outputs of at most 32 bytes). */
async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const prk = await hmac(salt, ikm)
  return (await hmac(prk, concat(info, new Uint8Array([1])))).slice(0, length)
}

/**
 * Encrypts one push message for a browser (RFC 8291 / RFC 8188 aes128gcm, a single record).
 * `salt` and `serverKeys` can be passed in tests; normally fresh random ones are made.
 */
export async function encryptPayload(
  sub: Pick<WebSubscription, 'p256dh' | 'auth'>,
  payload: Uint8Array,
  opts: { salt?: Bytes; serverKeys?: CryptoKeyPair } = {},
): Promise<Bytes> {
  const uaPublic = b64urlDecode(sub.p256dh)
  const authSecret = b64urlDecode(sub.auth)
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error('Bad subscription key')
  if (authSecret.length < 16) throw new Error('Bad subscription auth secret')

  const serverKeys = opts.serverKeys ?? await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', serverKeys.publicKey))
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [])
  const ecdhSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, serverKeys.privateKey, 256))

  // RFC 8291 §3.4: combine the ECDH secret with the auth secret, bound to both public keys
  const keyInfo = concat(enc.encode('WebPush: info\0'), uaPublic, asPublic)
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32)
  const salt = opts.salt ?? crypto.getRandomValues(new Uint8Array(16))
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12)

  // one record: the payload, then the 0x02 "last record" delimiter
  const padded = concat(payload, new Uint8Array([2]))
  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt'])
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, padded))

  // header: salt (16) | record size (uint32, big-endian) | key id length (1) | key id (the server's public key)
  const recordSize = 4096
  const header: Bytes = new Uint8Array(16 + 4 + 1 + asPublic.length)
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, recordSize)
  header[20] = asPublic.length
  header.set(asPublic, 21)
  return concat(header, ciphertext)
}

/** The VAPID "Authorization" header value for a push service (RFC 8292), valid for 12 hours. */
export async function vapidAuthorization(endpoint: string, keys: VapidKeys, now: Date = new Date()): Promise<string> {
  const pub = b64urlDecode(keys.publicKey)
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('VAPID_PUBLIC_KEY is not a P-256 public key')
  const jwk: JsonWebKey = {
    kty: 'EC', crv: 'P-256', d: keys.privateKey, x: b64urlEncode(pub.slice(1, 33)), y: b64urlEncode(pub.slice(33, 65)), ext: true,
  }
  const signingKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const header = b64urlEncode(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = b64urlEncode(enc.encode(JSON.stringify({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now.getTime() / 1000) + 12 * 3600,
    sub: keys.subject,
  })))
  // Web Crypto's ECDSA signature is already the raw r||s form JWS expects
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signingKey, enc.encode(`${header}.${claims}`)))
  return `vapid t=${header}.${claims}.${b64urlEncode(signature)}, k=${keys.publicKey}`
}

/** 404 and 410 mean the browser unsubscribed or the subscription expired: forget it. */
export function classifyWebPushStatus(status: number): SendResult {
  if (status >= 200 && status < 300) return 'ok'
  if (status === 404 || status === 410) return 'invalid-token'
  return 'error'
}

export function createWebPushSender(keys: VapidKeys, fetchFn: typeof fetch = fetch) {
  return {
    async send(sub: WebSubscription, message: { title: string; body: string; data?: Record<string, string> }): Promise<SendResult> {
      try {
        const body = await encryptPayload(sub, enc.encode(JSON.stringify(message)))
        const res = await fetchFn(sub.endpoint, {
          method: 'POST',
          headers: {
            Authorization: await vapidAuthorization(sub.endpoint, keys),
            'Content-Encoding': 'aes128gcm',
            'Content-Type': 'application/octet-stream',
            TTL: String(24 * 3600),
            Urgency: 'high',
          },
          body,
        })
        if (!res.ok) console.error('web push failed', res.status, await res.text().catch(() => ''))
        return classifyWebPushStatus(res.status)
      } catch (e) {
        console.error('web push error', e)
        return 'error'
      }
    },
  }
}
