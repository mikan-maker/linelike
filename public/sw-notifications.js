/* Custom notification & App Badge handlers imported by Workbox service worker */
const SW_BADGE_CACHE_NAME = 'talkroom-sw-badge-v1';
const SW_BADGE_CACHE_KEY = '/__talkroom_sw_badge_count__';

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

async function readPersistedBadgeCount() {
  if (typeof caches === 'undefined') return 0;
  try {
    const cache = await caches.open(SW_BADGE_CACHE_NAME);
    const res = await cache.match(SW_BADGE_CACHE_KEY);
    if (!res) return 0;
    const data = await res.json();
    const n = Number(data && data.count);
    return Number.isFinite(n) ? Math.max(0, Math.min(999, Math.floor(n))) : 0;
  } catch {
    return 0;
  }
}

async function writePersistedBadgeCount(count) {
  const safeCount = Math.max(0, Math.min(999, Math.floor(Number(count) || 0)));
  if (typeof caches === 'undefined') return safeCount;
  try {
    const cache = await caches.open(SW_BADGE_CACHE_NAME);
    await cache.put(
      SW_BADGE_CACHE_KEY,
      new Response(JSON.stringify({ count: safeCount, updatedAt: Date.now() }), {
        headers: { 'Content-Type': 'application/json' },
      })
    );
  } catch {
    // Ignore cache storage error
  }
  return safeCount;
}

async function applySwBadgeCount(rawCount) {
  const count = Math.max(0, Math.min(999, Math.floor(Number(rawCount) || 0)));
  const target =
    self.navigator && typeof self.navigator.setAppBadge === 'function'
      ? self.navigator
      : self.registration && typeof self.registration.setAppBadge === 'function'
        ? self.registration
        : null;
  if (!target) return false;
  try {
    if (count > 0 && typeof target.setAppBadge === 'function') {
      await target.setAppBadge(count);
      return true;
    }
    if (count <= 0 && typeof target.clearAppBadge === 'function') {
      await target.clearAppBadge();
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || !data.type) return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'UPDATE_APP_BADGE') {
    event.waitUntil(
      (async () => {
        const safeCount = await writePersistedBadgeCount(data.count);
        if (data.applyNativeBadge === true) {
          await applySwBadgeCount(safeCount);
        }
      })()
    );
  }
});

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { title: '新着メッセージ', body: event.data.text() };
    }
  }

  const title = payload.title || '新着メッセージ';
  const baseTag = payload.tag || 'chat-message';
  const options = {
    body: payload.body || '新しいメッセージが届きました',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: `${baseTag}_${Date.now()}`,
    renotify: true,
    data: {
      roomId: payload.roomId || '',
      roomName: payload.roomName || '',
      roomType: payload.roomType || 'dm',
      url: payload.url || '/',
    },
  };

  event.waitUntil(
    (async () => {
      let nextBadge = null;
      if (payload.badgeMode === 'increment') {
        const prev = await readPersistedBadgeCount();
        nextBadge = Math.min(999, prev + 1);
        await writePersistedBadgeCount(nextBadge);
      } else if (typeof payload.badgeCount === 'number') {
        nextBadge = Math.max(0, Math.min(999, Math.floor(payload.badgeCount)));
        await writePersistedBadgeCount(nextBadge);
      }

      const tasks = [self.registration.showNotification(title, options)];
      if (typeof nextBadge === 'number') {
        tasks.push(applySwBadgeCount(nextBadge));
      }
      await Promise.all(tasks);
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = data.url || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            if (data.roomId) {
              client.postMessage({
                type: 'OPEN_ROOM_FROM_NOTIFICATION',
                roomId: data.roomId,
                roomName: data.roomName || '',
                roomType: data.roomType || 'dm',
              });
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
