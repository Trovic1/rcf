import { Capacitor } from '@capacitor/core'
import { PUSH_EVENT, type PushDetail } from './pushEvents'
import { supabase } from './supabase'

let setUp = false
let token: string | null = null

function claim(value: string) {
  return supabase.rpc('claim_device_token', { p_token: value, p_platform: Capacitor.getPlatform() })
}

/** On the Android app: ask for notification permission and link this phone to the signed-in member. */
export async function registerPush(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return
  if (setUp) {
    // a different member signed in on this phone: link it to them
    if (token) await claim(token)
    return
  }
  setUp = true
  const { PushNotifications } = await import('@capacitor/push-notifications')

  let perm = await PushNotifications.checkPermissions()
  if (perm.receive === 'prompt') perm = await PushNotifications.requestPermissions()
  if (perm.receive !== 'granted') return

  await PushNotifications.createChannel({
    id: 'reminders',
    name: 'Duty reminders',
    description: 'Roster, meeting and announcement reminders',
    importance: 4,
    visibility: 1,
  })
  await PushNotifications.addListener('registration', async ({ value }) => {
    token = value
    await claim(value)
  })
  await PushNotifications.addListener('registrationError', (e) => console.error('Push registration failed', e))
  // Android hands notifications to the app instead of the shade while it is open: show them in-app.
  await PushNotifications.addListener('pushNotificationReceived', (n) => {
    const detail: PushDetail = { title: n.title ?? 'OC-HUB', body: n.body ?? '' }
    window.dispatchEvent(new CustomEvent(PUSH_EVENT, { detail }))
  })
  await PushNotifications.register()
}

/** Before signing out: stop this phone receiving the member's reminders and announcements. */
export async function forgetPushToken(): Promise<void> {
  if (token) await supabase.from('device_tokens').delete().eq('token', token)
}

/** Sends a test notification to the signed-in member's phones. */
export async function sendTestNotification(): Promise<string> {
  const { data, error } = await supabase.functions.invoke('send-reminders', { body: { mode: 'test' } })
  if (error) return 'Could not reach the reminder service. Check your internet.'
  const result = data as { sent?: number; error?: string }
  if (result.error) return result.error
  return result.sent ? 'Sent. Check your notifications.' : 'Nothing was delivered. Reopen the app on your phone and allow notifications.'
}
