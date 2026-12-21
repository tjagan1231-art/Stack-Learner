// Imported by the generated service worker: shows squad alerts even when the app is closed.
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data?.text() }
  }
  // Safari revokes push access if an alert is skipped, so only other browsers stay quiet while the app is on screen.
  const apple = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && !/Chrome|CriOS|Android|Edg/.test(navigator.userAgent)
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      if (!apple && windows.some((client) => client.visibilityState === 'visible')) return
      return self.registration.showNotification(data.title || 'Squad update', {
        body: data.body || 'A friend made progress.',
        tag: data.tag || 'squad',
        icon: 'icon-192.png',
        badge: 'icon-192.png',
      })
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
