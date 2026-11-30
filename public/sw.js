// AEF Louange — Service Worker v3.0
// Notifications push + cache offline du shell (sûr après déploiement).
//
// Stratégie :
//  - Navigations (index.html) : NETWORK-FIRST → toujours la dernière version
//    déployée ; fallback cache uniquement hors ligne. Évite la page blanche /
//    le login cassé après un déploiement (cause des incidents 2026-06-14).
//  - Assets hashés (/assets/…) : CACHE-FIRST (le nom de fichier change à chaque
//    build, donc jamais périmé) avec repli réseau.
//  - Bump du CACHE_NAME → l'ancien cache est purgé à l'activation.

const CACHE_NAME = 'aef-v3';

// Shell minimal pré-caché pour le mode hors ligne.
const STATIC_ASSETS = ['/', '/manifest.json'];

// ── Install ───────────────────────────────────────────────────────────────────
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

// ── Activate — purge tous les caches d'une version précédente ──────────────────
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// ── Fetch ──────────────────────────────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Ne jamais intercepter une autre origine (API, fonts, etc.).
  if (url.origin !== self.location.origin) return;

  // Navigations (index.html) : network-first, fallback cache hors ligne.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          const cloned = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put('/', cloned));
          return response;
        })
        .catch(() => caches.match('/').then(c => c || caches.match(request)))
    );
    return;
  }

  // Assets hashés et statiques : cache-first, repli réseau.
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.endsWith('.js') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.woff2') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.ico')
  ) {
    event.respondWith(
      caches.match(request).then(cached => {
        if (cached) return cached;
        return fetch(request).then(response => {
          if (response.ok) {
            const cloned = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(request, cloned));
          }
          return response;
        });
      })
    );
    return;
  }

  // Tout le reste : réseau direct.
});

// ── Push — affiche la notification reçue ─────────────────────────────────────
self.addEventListener('push', (event) => {
  let data = {
    title: 'AEF Louange',
    body: 'Vous avez une nouvelle notification.',
    icon: '/favicon.svg',
    badge: '/favicon.svg',
    tag: 'aef-notif',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      data = { ...data, ...parsed };
    } catch {
      data.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon,
      badge: data.badge,
      tag: data.tag,
      renotify: true,
      data: data,
    })
  );
});

// ── Notification click — ouvre l'app ─────────────────────────────────────────
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
      const existing = clients.find(c => c.url.includes(self.location.origin));
      if (existing) {
        existing.focus();
        return existing.navigate(url);
      }
      return self.clients.openWindow(url);
    })
  );
});
