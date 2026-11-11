// @vitest-environment node
import { createECDH, createPublicKey, randomBytes, verify } from 'node:crypto'
// Mozilla's reference implementation of the encryption (used by the `web-push` npm package): an independent check
import ece from 'http_ece'
import { b64urlDecode, b64urlEncode, classifyWebPushStatus, createWebPushSender, encryptPayload, vapidAuthorization } from './webpush'

/** A browser's push subscription: its own key pair and auth secret. */
function browser() {
  const ecdh = createECDH('prime256v1')
  ecdh.generateKeys()
  const auth = randomBytes(16)
  return { ecdh, auth, sub: { endpoint: 'https://web.push.apple.com/QGuQ1', p256dh: b64urlEncode(ecdh.getPublicKey()), auth: b64urlEncode(auth) } }
}

/** VAPID keys made the way scripts/make-vapid-keys.mjs makes them. */
async function vapidKeys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey)
  const publicKey = b64urlEncode(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)))
  return { publicKey, privateKey: jwk.d!, subject: 'mailto:admin@example.com' }
}

test('a browser can decrypt the message (checked with the reference implementation)', async () => {
  const b = browser()
  const text = JSON.stringify({ title: 'Sunday Service · Sound', body: "You're on Sound tomorrow at 06:40. ✨" })
  const body = await encryptPayload(b.sub, new TextEncoder().encode(text))
  const plain = ece.decrypt(Buffer.from(body), { version: 'aes128gcm', privateKey: b.ecdh, authSecret: b.auth })
  expect(plain.toString('utf8')).toBe(text)
  // header: 16-byte salt, record size 4096, 65-byte sender key
  expect(new DataView(body.buffer, body.byteOffset).getUint32(16)).toBe(4096)
  expect(body[20]).toBe(65)
})

test('every message is encrypted fresh (new salt and key)', async () => {
  const b = browser()
  const one = await encryptPayload(b.sub, new TextEncoder().encode('hi'))
  const two = await encryptPayload(b.sub, new TextEncoder().encode('hi'))
  expect(b64urlEncode(one)).not.toBe(b64urlEncode(two))
})

test('rejects a broken subscription instead of sending garbage', async () => {
  await expect(encryptPayload({ p256dh: b64urlEncode(new Uint8Array(10)), auth: b64urlEncode(randomBytes(16)) }, new Uint8Array([1]))).rejects.toThrow('Bad subscription key')
})

test('the VAPID header is a valid ES256 token for the push service', async () => {
  const keys = await vapidKeys()
  const now = new Date('2026-11-11T12:00:00Z')
  const value = await vapidAuthorization('https://web.push.apple.com/QGuQ1/abc', keys, now)
  const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(value)!
  expect(k).toBe(keys.publicKey)
  const [h, c, s] = token.split('.')
  expect(JSON.parse(new TextDecoder().decode(b64urlDecode(h)))).toEqual({ typ: 'JWT', alg: 'ES256' })
  expect(JSON.parse(new TextDecoder().decode(b64urlDecode(c)))).toEqual({ aud: 'https://web.push.apple.com', exp: Math.floor(now.getTime() / 1000) + 12 * 3600, sub: 'mailto:admin@example.com' })
  const pub = b64urlDecode(keys.publicKey)
  const publicKey = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: b64urlEncode(pub.slice(1, 33)), y: b64urlEncode(pub.slice(33)) }, format: 'jwk' })
  expect(verify('sha256', Buffer.from(`${h}.${c}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(b64urlDecode(s)))).toBe(true)
})

test('sends with the right headers, and forgets subscriptions the push service says are gone', async () => {
  const b = browser()
  const keys = await vapidKeys()
  const calls: Array<{ url: string; init: RequestInit }> = []
  let status = 201
  const fake = (async (url: string, init: RequestInit) => {
    calls.push({ url, init })
    return new Response(null, { status })
  }) as unknown as typeof fetch
  const sender = createWebPushSender(keys, fake)
  expect(await sender.send(b.sub, { title: 'T', body: 'B', data: { kind: 'test' } })).toBe('ok')
  const headers = calls[0].init.headers as Record<string, string>
  expect(calls[0].url).toBe(b.sub.endpoint)
  expect(headers['Content-Encoding']).toBe('aes128gcm')
  expect(headers.TTL).toBe('86400')
  expect(headers.Authorization).toMatch(/^vapid t=.+, k=/)
  const plain = ece.decrypt(Buffer.from(calls[0].init.body as Uint8Array), { version: 'aes128gcm', privateKey: b.ecdh, authSecret: b.auth })
  expect(JSON.parse(plain.toString())).toEqual({ title: 'T', body: 'B', data: { kind: 'test' } })
  status = 410
  expect(await sender.send(b.sub, { title: 'T', body: 'B' })).toBe('invalid-token')
  status = 500
  expect(await sender.send(b.sub, { title: 'T', body: 'B' })).toBe('error')
  expect(classifyWebPushStatus(404)).toBe('invalid-token')
})
