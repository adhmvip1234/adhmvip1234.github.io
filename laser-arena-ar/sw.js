/* LASER ARENA AR service worker — network-first so updates always land, cache as offline fallback */
const VERSION = 'laser-arena-20261216063540';
// Only the shell is precached; game modules are cached at runtime (network-first), so a new
// build is picked up on the next load instead of waiting for a cache expiry.
const ASSETS = [
  './', './index.html', './manifest.json', './css/style.css',
  './js/vendor/three.module.js', './icons/icon-192.png', './icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      .then((c) => Promise.all(ASSETS.map((a) => c.add(a).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => { const cp = res.clone(); caches.open(VERSION).then((c) => c.put('./index.html', cp)); return res; })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) { const cp = res.clone(); caches.open(VERSION).then((c) => c.put(req, cp)); }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
