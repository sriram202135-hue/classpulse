/* ClassPulse Service Worker Push Extension */

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {
    title: 'ClassPulse Update',
    body: 'New task, Google Form, or schedule update posted.',
    url: '/',
    tag: 'classpulse-push',
  };

  try {
    const parsed = event.data.json();
    payload = {
      title: typeof parsed.title === 'string' && parsed.title ? parsed.title : payload.title,
      body: typeof parsed.body === 'string' && parsed.body ? parsed.body : payload.body,
      url: typeof parsed.url === 'string' && parsed.url.startsWith('/') ? parsed.url : '/',
      tag: typeof parsed.tag === 'string' && parsed.tag ? parsed.tag : payload.tag,
    };
  } catch {
    const text = event.data.text();
    if (text) payload.body = text.slice(0, 160);
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: payload.tag,
      renotify: true,
      data: { url: payload.url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
