/* ==========================================================================
   CampusBite Service Worker — sw.js
   Enables OS / mobile notification center alerts and click-to-open order tracking.
   ========================================================================== */
'use strict';

self.addEventListener('install', function (event) {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', function (event) {
  var data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'CampusBite Update', body: event.data ? event.data.text() : 'Your order has an update.' };
  }
  var title = data.title || 'CampusBite';
  var options = {
    body: data.body || 'Tap to view your CampusBite update.',
    icon: data.icon || 'assets/campusbite-c-icon.png',
    badge: data.badge || 'assets/campusbite-c-icon.png',
    tag: data.tag || ('cb-push-' + Date.now()),
    renotify: true,
    vibrate: [120, 60, 120],
    data: {
      notificationId: data.notificationId || '',
      orderId: data.orderId || '',
      token: data.token || ''
    }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var payload = (event.notification && event.notification.data) || {};
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (var i = 0; i < clientList.length; i++) {
        var client = clientList[i];
        if ('focus' in client) {
          client.postMessage({
            type: 'cb-notif-click',
            notificationId: payload.notificationId || '',
            orderId: payload.orderId || '',
            token: payload.token || ''
          });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        var qs = payload.orderId ? ('?order=' + encodeURIComponent(payload.orderId)) : '';
        return self.clients.openWindow('./index.html' + qs);
      }
    })
  );
});
