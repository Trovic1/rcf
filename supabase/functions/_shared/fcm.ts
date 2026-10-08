// Firebase Cloud Messaging (HTTP v1) sender for Deno, authenticated with a service account.

interface ServiceAccount {
  project_id: string
  client_email: string
  private_key: string
  token_uri: string
}

export type SendResult = 'ok' | 'invalid-token' | 'error'

function base64url(data: ArrayBuffer | string): string {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data)
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function signingKey(pem: string): Promise<CryptoKey> {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '')
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0))
  return crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
}

/**
 * Only a token Google doesn't recognise means the phone is gone. INVALID_ARGUMENT is also what a
 * malformed message gets, and deleting tokens for that would unlink every phone at once.
 */
export function classifyFcmFailure(status: number, text: string): 'invalid-token' | 'error' {
  if (status === 404 || /UNREGISTERED|registration-token-not-registered/.test(text)) return 'invalid-token'
  if (/INVALID_ARGUMENT/.test(text) && /registration token/i.test(text)) return 'invalid-token'
  return 'error'
}

export function createFcmSender(serviceAccountBase64: string) {
  const sa = JSON.parse(atob(serviceAccountBase64)) as ServiceAccount
  let cached: { token: string; expires: number } | null = null

  async function accessToken(): Promise<string> {
    if (cached && cached.expires > Date.now() + 60_000) return cached.token
    const now = Math.floor(Date.now() / 1000)
    const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    const claims = base64url(JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: sa.token_uri,
      iat: now,
      exp: now + 3600,
    }))
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await signingKey(sa.private_key), new TextEncoder().encode(`${header}.${claims}`))
    const res = await fetch(sa.token_uri, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${header}.${claims}.${base64url(signature)}`,
      }),
    })
    if (!res.ok) throw new Error(`FCM auth failed: ${res.status} ${await res.text()}`)
    const json = await res.json() as { access_token: string; expires_in: number }
    cached = { token: json.access_token, expires: Date.now() + json.expires_in * 1000 }
    return cached.token
  }

  async function send(token: string, title: string, body: string, data: Record<string, string> = {}): Promise<SendResult> {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: {
          token,
          notification: { title, body },
          data,
          android: { priority: 'high', notification: { channel_id: 'reminders' } },
        },
      }),
    })
    if (res.ok) return 'ok'
    const text = await res.text()
    const result = classifyFcmFailure(res.status, text)
    if (result === 'error') console.error('FCM send failed', res.status, text)
    return result
  }

  return { send }
}
