/* Campus Life Service Worker — Versioned Static Asset Caching + Web Push
 * Strict Security Rule: Never cache API requests, auth endpoints,
 * version manifests, uploaded documents, admin pages, or any sensitive student/admin data.
 */

const APP_VERSION = '__SW_APP_VERSION__';
const APP_BUILD_ID = '__SW_BUILD_ID__';
const CACHE_PREFIX = 'campus-life-';
const STAMPED_CACHE = '__SW_CACHE_VERSION__';
const CACHE_VERSION = STAMPED_CACHE.startsWith('__SW_')
  ? 'campus-life-static-fallback'
  : STAMPED_CACHE;

const PRECACHE_ASSETS = [
  '/manifest.webmanifest',
  '/favicon.png',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-192x192.png',
  '/pwa-maskable-512x512.png',
];

const NEVER_CACHE_PATH_PREFIXES = [
  '/api/',
  '/admin',
  '/uploads/',
  '/sw.js',
  '/version.json',
  '/__cookie_check',
  '/_aistudio-iframe',
  '/src/',
  '/@vite/',
  '/@fs/',
  '/@react-refresh',
  '/@id/',
  '/node_modules/',
];

const NEVER_CACHE_HOSTS = [
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'fcm.googleapis.com',
  'fcmregistrations.googleapis.com',
  'firebase.googleapis.com',
  'accounts.google.com',
  'apis.google.com',
];

function isFontAsset(url) {
  return (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  );
}

function isMediaAsset(pathname) {
  return /\.(?:png|jpg|jpeg|webp|svg|ico|woff|woff2)$/i.test(pathname);
}

function isManifestAsset(pathname) {
  return pathname === '/manifest.webmanifest';
}

function isCodeAsset(pathname) {
  return pathname.startsWith('/assets/') && /\.(?:css|js)$/i.test(pathname);
}

function isBypassedRequest(request, url) {
  if (request.method !== 'GET') return true;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;

  // Never touch requests with Authorization headers (tokens/sessions)
  if (request.headers.has('authorization')) return true;

  // Never touch auth/identity hosts or Supabase/Firebase API hosts
  if (
    NEVER_CACHE_HOSTS.includes(url.hostname) ||
    url.hostname.endsWith('.supabase.co') ||
    url.hostname.endsWith('.firebaseio.com')
  ) {
    return true;
  }

  // Same-origin sensitive or dynamic paths (APIs, version manifest, admin routes, protected files, Vite dev source)
  if (url.origin === self.location.origin) {
    if (
      NEVER_CACHE_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
    ) {
      return true;
    }
  }

  return false;
}

function isSafeToCache(response) {
  if (!response || response.status !== 200) return false;
  if (response.type !== 'basic' && response.type !== 'cors') return false;
  const cacheControl = (response.headers.get('cache-control') || '').toLowerCase();
  if (cacheControl.includes('no-store') || cacheControl.includes('private')) {
    return false;
  }
  return true;
}

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (data.type === 'GET_SW_VERSION') {
    const reply = {
      type: 'CAMPUS_SW_VERSION',
      version: APP_VERSION.startsWith('__SW_') ? null : APP_VERSION,
      buildId: APP_BUILD_ID.startsWith('__SW_') ? null : APP_BUILD_ID,
      cacheVersion: CACHE_VERSION,
    };
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage(reply);
    } else if (event.source && typeof event.source.postMessage === 'function') {
      event.source.postMessage(reply);
    }
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_ASSETS.map((assetUrl) =>
            cache.add(new Request(assetUrl, { cache: 'reload' })),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_VERSION)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim())
      .then(() =>
        self.clients
          .matchAll({ type: 'window', includeUncontrolled: true })
          .then((clientList) => {
            const payload = {
              type: 'CAMPUS_SW_ACTIVATED',
              version: APP_VERSION.startsWith('__SW_') ? null : APP_VERSION,
              buildId: APP_BUILD_ID.startsWith('__SW_') ? null : APP_BUILD_ID,
              cacheVersion: CACHE_VERSION,
            };
            for (const client of clientList) {
              client.postMessage(payload);
            }
          })
          .catch(() => {}),
      ),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (isBypassedRequest(request, url)) {
    return;
  }

  // Google Fonts: Cache-first for smooth standalone typography
  if (isFontAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (isSafeToCache(response)) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
    return;
  }

  // Ignore all other cross-origin requests
  if (url.origin !== self.location.origin) {
    return;
  }

  // Production content-hashed JS/CSS bundles: Cache-first within versioned cache
  // (Old versions are purged automatically on activate; hashed filenames are immutable)
  if (isCodeAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (isSafeToCache(response)) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }),
    );
    return;
  }

  // Web App Manifest: Network-first with cache fallback so updates apply without altering app identity
  if (isManifestAsset(url.pathname)) {
    event.respondWith(
      fetch(new Request(request.url, { cache: 'no-cache' }))
        .then((response) => {
          if (isSafeToCache(response)) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put('/manifest.webmanifest', copy));
          }
          return response;
        })
        .catch(() => caches.match('/manifest.webmanifest')),
    );
    return;
  }

  // Public same-origin images, icons, and fonts: Stale-while-revalidate
  if (isMediaAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const networkFetch = fetch(request)
          .then((response) => {
            if (isSafeToCache(response)) {
              const copy = response.clone();
              caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || networkFetch;
      }),
    );
    return;
  }

  // Navigation requests (non-admin): Network-first with manual redirect handling.
  // Returning a redirected response to a navigate request breaks Chrome/Android PWAs (ERR_FAILED),
  // so pass through opaqueredirect/3xx responses untouched and never cache redirected HTML.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-store', redirect: 'manual' })
        .then((response) => {
          if (
            response.type === 'opaqueredirect' ||
            response.redirected ||
            (response.status >= 300 && response.status < 400)
          ) {
            return response;
          }
          if (
            response &&
            response.status === 200 &&
            (response.headers.get('content-type') || '').includes('text/html')
          ) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put('/', copy)).catch(() => {});
          }
          return response;
        })
        .catch(() =>
          caches.match('/').then(
            (cached) =>
              cached ||
              new Response(
                '<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><meta name="theme-color" content="#1754D1"/><title>Campus Life — Offline</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;background:#F8FAFF;color:#102A66;padding:24px;text-align:center}div{max-width:340px;background:#fff;border:1px solid #DCE5F5;border-radius:20px;padding:28px 24px;box-shadow:0 10px 30px -15px rgba(16,42,102,.18)}h1{font-size:20px;margin:0 0 8px;color:#1754D1}p{font-size:14px;line-height:1.5;margin:0 0 18px;color:#4A608A}button{background:#1754D1;color:#fff;border:0;border-radius:999px;padding:10px 22px;font-weight:600;cursor:pointer}</style></head><body><div><h1>Campus Life</h1><p>You appear to be offline. Reconnect to the internet to load your latest study materials and account.</p><button onclick="location.reload()">Try Again</button></div></body></html>',
                {
                  status: 503,
                  headers: { 'Content-Type': 'text/html; charset=utf-8' },
                },
              ),
          ),
        ),
    );
  }
});

/* ───────────────────────────────────────────────────────────────────────────
 * Background Web Push & Firebase Cloud Messaging Handler
 * Works even when Campus Life is minimized or completely closed.
 * ─────────────────────────────────────────────────────────────────────────── */
function sanitizeInternalUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/notifications';
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || /[\r\n]/.test(trimmed)) {
    return '/notifications';
  }
  return trimmed;
}

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { notification: { title: 'Campus Life', body: event.data.text() } };
    }
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || 'Campus Life Alert';
  const body = notif.body || data.body || 'You have a new campus update.';
  const category = data.category || 'important_announcement';
  const priority = data.priority || 'normal';
  const isUrgent = priority === 'urgent' || category === 'urgent_alert';
  const dedupeKey = data.dedupeKey || notif.tag || `campus-alert-${Date.now()}`;
  const targetUrl = sanitizeInternalUrl(data.url || (payload.fcmOptions && payload.fcmOptions.link) || '/notifications');

  const options = {
    body,
    icon: notif.icon || '/pwa-192x192.png',
    badge: notif.badge || '/favicon.png',
    tag: dedupeKey,
    renotify: false, // Prevents duplicate sounds/vibrations for the same notification
    silent: false, // Respects device OS silent / Do Not Disturb settings automatically
    requireInteraction: isUrgent,
    vibrate: isUrgent ? [220, 100, 220, 100, 320] : [160, 80, 160],
    data: {
      url: targetUrl,
      category,
      priority,
      dedupeKey,
      announcementId: data.announcementId || null,
    },
    actions: [
      { action: 'open', title: 'Open' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  };

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      self.clients
        .matchAll({ type: 'window', includeUncontrolled: true })
        .then((clientList) => {
          for (const client of clientList) {
            client.postMessage({
              type: 'CAMPUS_PUSH_RECEIVED',
              payload: {
                title,
                body,
                url: targetUrl,
                category,
                priority,
                dedupeKey,
                announcementId: data.announcementId ? Number(data.announcementId) : null,
              },
            });
          }
        })
        .catch(() => {}),
    ]),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const targetPath = sanitizeInternalUrl(event.notification.data && event.notification.data.url);
  const fullTargetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url && client.url.startsWith(self.location.origin)) {
            if ('navigate' in client) {
              return client.navigate(fullTargetUrl).then(() => client.focus()).catch(() => client.focus());
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(fullTargetUrl);
        }
        return undefined;
      }),
  );
});

