// OC-HUB service worker: only shows push notifications (duty reminders, announcements, alerts) on the website,
// e.g. on iPhone after "Add to Home Screen". It does not cache anything, so the site always loads fresh.

// where a tap on each kind of notification should open
const PAGES = {
  announcement: '/announcements',
  reminder: '/roster',
  starts: '/roster',
  unavailable: '/roster',
  generator: '/power',
  service: '/power',
  report: '/power/summary',
  fault: '/equipment',
  birthday: '/',
}

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let msg = { title: 'OC-HUB', body: '', data: {} }
  try {
    msg = { ...msg, ...event.data.json() }
  } catch {
    if (event.data) msg.body = event.data.text()
  }
  // iPhone requires every push to show a notification
  event.waitUntil(self.registration.showNotification(msg.title, {
    body: msg.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: msg.data || {},
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = PAGES[(event.notification.data || {}).kind] || '/'
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const open = windows.find((w) => new URL(w.url).origin === self.location.origin)
    if (open) {
      await open.focus()
      if ('navigate' in open) await open.navigate(path).catch(() => {})
      return
    }
    await self.clients.openWindow(path)
  })())
})
