// Push notifications on the website (iPhone after "Add to Home Screen", and other browsers).
// The Android app uses Firebase instead (src/lib/push.ts).
import { Capacitor } from '@capacitor/core'
import { supabase } from './supabase'

export type WebPushState =
  /** The Android app, or a browser without web push. */
  | 'unsupported'
  /** iPhone/iPad in a Safari tab: web push only works once added to the Home Screen. */
  | 'needs-install'
  | 'denied'
  | 'off'
  | 'on'

const SW_URL = '/sw.js'

export function isIos(nav: Navigator = navigator): boolean {
  return /iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
}

function isStandalone(): boolean {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches)
}

function supported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

/** Whether this browser can get reminders, and whether it already does. */
export async function webPushState(): Promise<WebPushState> {
  if (Capacitor.isNativePlatform()) return 'unsupported'
  if (!supported()) return isIos() && !isStandalone() ? 'needs-install' : 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  if (Notification.permission !== 'granted') return 'off'
  const reg = await navigator.serviceWorker.getRegistration(SW_URL)
  const sub = await reg?.pushManager.getSubscription()
  return sub ? 'on' : 'off'
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64url.length % 4)) % 4)
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

async function vapidKey(): Promise<string> {
  const { data, error } = await supabase.functions.invoke('send-reminders', { body: { mode: 'vapid-key' } })
  const key = (data as { publicKey?: string | null } | null)?.publicKey
  if (error || !key) throw new Error("Reminders on the website aren't set up yet. Ask an admin.")
  return key
}

/** Links this browser's push subscription to the signed-in member. */
async function claim(sub: PushSubscription): Promise<void> {
  const keys = sub.toJSON().keys ?? {}
  const { error } = await supabase.rpc('claim_web_push', { p_endpoint: sub.endpoint, p_p256dh: keys.p256dh ?? '', p_auth: keys.auth ?? '' })
  if (error) throw new Error(error.message)
}

async function subscribe(): Promise<PushSubscription> {
  const reg = await navigator.serviceWorker.register(SW_URL)
  await navigator.serviceWorker.ready
  const existing = await reg.pushManager.getSubscription()
  if (existing) return existing
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(await vapidKey()) })
}

/**
 * Asks for permission and turns reminders on. Must be called straight from a tap (iPhone only shows the
 * permission prompt then), which is why permission is asked before anything else is awaited.
 */
export async function enableWebPush(): Promise<WebPushState> {
  const permission = await Notification.requestPermission()
  if (permission === 'denied') return 'denied'
  if (permission !== 'granted') return 'off'
  await claim(await subscribe())
  return 'on'
}

/** On each visit: if reminders are allowed, make sure this browser is linked to whoever is signed in. */
export async function syncWebPush(): Promise<void> {
  if (Capacitor.isNativePlatform() || !supported() || Notification.permission !== 'granted') return
  await claim(await subscribe())
}

/** Before signing out: this browser stops getting the member's reminders. */
export async function forgetWebPush(): Promise<void> {
  if (Capacitor.isNativePlatform() || !supported()) return
  const reg = await navigator.serviceWorker.getRegistration(SW_URL)
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await supabase.from('device_tokens').delete().eq('token', sub.endpoint)
  await sub.unsubscribe()
}
