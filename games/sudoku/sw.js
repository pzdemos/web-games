const CACHE = 'sudoku-v2';
const ASSETS = ['./', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (!res.ok) throw new Error('bad response ' + res.status);
        e.waitUntil(caches.open(CACHE).then((c) => c.put(req, res.clone())));
        return res;
      })
      .catch(() => {
        if (req.mode === 'navigate') return caches.match(req).then((hit) => hit || caches.match('./'));
        return caches.match(req);
      })
  );
});
