// Imported by the generated service worker: shows squad alerts even when the app is closed.
self.addEventListener('push', (event) => {
  let data
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data?.text() }
  }
  // Always shown, even while the app is on screen: the in-app toast appears too, and the per-activity tag keeps
  // the open app and this push from showing the same activity twice.
  event.waitUntil(
    self.registration.showNotification(data.title || 'Squad update', {
      body: data.body || 'A friend made progress.',
      tag: data.tag || 'squad',
      icon: 'icon-192.png',
      badge: 'badge-96.png',
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) =>
      windows.length ? windows[0].focus() : self.clients.openWindow(self.registration.scope),
    ),
  )
})
