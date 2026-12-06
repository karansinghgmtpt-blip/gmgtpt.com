/* GMG TRANSPORT LLC - Web Push Service Worker (FCM compatible) */

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload = {};
  try {
    payload = event.data.json();
  } catch {
    payload = {
      notification: {
        title: 'GMG Transport Update',
        body: event.data.text(),
      },
    };
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || 'GMG Transport LLC';
  const body = notif.body || data.body || 'You have a new booking update.';
  const bookingId = data.booking_id || '';
  const targetUrl =
    (payload.fcmOptions && payload.fcmOptions.link) ||
    data.click_action ||
    (bookingId ? `/customer/dashboard?bookingId=${encodeURIComponent(bookingId)}` : '/customer/dashboard');

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: notif.icon || '/favicon.svg',
      badge: '/favicon.svg',
      tag: bookingId ? `gmg-booking-${bookingId}-${data.type || 'update'}` : 'gmg-booking-update',
      data: {
        booking_id: bookingId,
        booking_ref: data.booking_ref || '',
        type: data.type || 'booking_status',
        url: targetUrl,
      },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const notifData = event.notification.data || {};
  const bookingId = notifData.booking_id;
  const targetPath =
    notifData.url ||
    (bookingId ? `/customer/dashboard?bookingId=${encodeURIComponent(bookingId)}` : '/customer/dashboard');

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      const targetUrl = new URL(targetPath, self.location.origin).href;
      for (const client of clientList) {
        if ('focus' in client && 'navigate' in client) {
          return client.navigate(targetUrl).then((navigated) => (navigated ? navigated.focus() : client.focus()));
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
