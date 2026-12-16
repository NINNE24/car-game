// Офлайн-кеш: спершу мережа (в обхід кешу браузера, щоб оновлення з GitHub приходили одразу), без мережі — кеш.
const CACHE = 'motor-v3';
const ASSETS = ['./', './index.html', './manifest.webmanifest',
  './engines.js', './audio.js', './physics.js', './render.js', './world.js', './game.js',
  './icon-180.png', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => {
  // cache:'reload' — брати свіжі файли з сервера, а не старі з кешу браузера
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});
