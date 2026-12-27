// network first, saved copy when offline
const C = 'chess-v1';
const FILES = ['./','index.html','style.css','app.js','engine.js','worker.js','manifest.webmanifest','icon-192.png',
  ...['a','z'].flatMap(t => [...'kqbnrp'].map(p => `img/${t}${p}.webp`))];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
