self.addEventListener('install', event => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    payload = { body: event.data ? event.data.text() : 'Ada pesanan baru.' };
  }

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const cashierWindowIsVisible = windows.some(client => {
      const url = String(client.url || '');
      const isCashierPath = url.includes('/kasir/') || url.includes('/kitchen/');
      return isCashierPath && client.visibilityState === 'visible';
    });

    if (cashierWindowIsVisible) return;

    const targetUrl = payload.url || '/kasir/dashboard';
    const previousNotifications = await self.registration.getNotifications({ tag: 'billion-coffee-new-order' });
    const previousIds = previousNotifications[0]?.data?.orderIds || [];
    const orderIds = [...new Set([...previousIds, ...(payload.orderId ? [Number(payload.orderId)] : [])])];
    const count = Math.max(1, orderIds.length);
    await self.registration.showNotification(`${count} pesanan baru masuk!`, {
      body: 'Buka Dashboard Pesanan untuk melihat pesanan terbaru.',
      icon: '/images/bilion-coffee-logo.png',
      badge: '/favicon.ico',
      tag: 'billion-coffee-new-order',
      renotify: true,
      requireInteraction: true,
      silent: false,
      vibrate: [250, 120, 250, 120, 400],
      data: { url: targetUrl, orderIds }
    });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || '/kasir/dashboard', self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) {
        await client.focus();
        if ('navigate' in client && client.url !== targetUrl) await client.navigate(targetUrl);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(targetUrl);
  })());
});

self.addEventListener('notificationclose', event => {
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    windows.forEach(client => client.postMessage({ type: 'DISMISS_NEW_ORDER_ALERT', orderIds: event.notification.data?.orderIds || [] }));
  })());
});
