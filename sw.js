/* ZNK ile Dünyayı Geziyorum — çevrimdışı önbellek */
const VERSION = 'znk-v1';
const MAP_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json';
const CORE = [
  './', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'js/d3-array.min.js', 'js/d3-geo.min.js', 'js/app.js',
  'data/ulkeler.js',
  'data/avrupa.js', 'data/ortadogu.js', 'data/asya.js', 'data/afrika.js',
  'data/kuzeyamerika.js', 'data/guneyamerika.js', 'data/okyanusya.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(CORE);
    // Küre sınır haritası: ilk kurulumda bir kez indirilir (başarısız olursa kurulum yine tamamlanır)
    try {
      const r = await fetch(MAP_URL, { mode: 'cors' });
      if (r.ok) await cache.put(MAP_URL, r);
    } catch (_) {}
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && (new URL(req.url).origin === location.origin || req.url === MAP_URL)) cache.put(req, res.clone());
      return res;
    } catch (err) {
      if (req.mode === 'navigate') return (await cache.match('index.html')) || Response.error();
      return Response.error();
    }
  })());
});
