const CACHE_NAME = 'wishsplit-v23';
const APP_SHELL = [
  './',
  './index.html',
  './css/styles.css',
  './js/app.js',
  './js/supabase.js',
  './js/ui.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];
const CDNS = ['cdn.tailwindcss.com', 'cdn.jsdelivr.net'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(APP_SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (key) {
          return key.startsWith('wishsplit-') && key !== CACHE_NAME ? caches.delete(key) : null;
        }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return; // jamais de cache pour POST/PATCH/DELETE/RPC

  const url = new URL(request.url);
  // Les réponses /rest/v1/ dépendent du profil : les mettre en cache exposerait les réservations.
  const cacheable = url.pathname.includes('/storage/v1/object/public/') || CDNS.includes(url.host);
  if (url.pathname.includes('/rest/v1/')) {
    event.respondWith(fetch(request));
    return;
  }

  event.respondWith(
    fetch(request)
      .then(function (response) {
        if (response.ok && cacheable) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      })
      .catch(function () { return caches.match(request); })
  );
});
