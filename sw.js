// Offline-Fähigkeit: App-Hülle vorab, taktische Zeichen beim ersten Abruf zwischenspeichern.
const CACHE = 'tz-schadenkonten-v2';
const HUELLE = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon.svg',
  'js/main.js', 'js/blatt.js', 'js/codec.js', 'js/export.js', 'js/speicher.js', 'js/zeichen.js',
  'vendor/jspdf.umd.min.js', 'vendor/qrcode.js',
  'fonts/roboto-slab-latin-400-normal.woff2', 'fonts/roboto-slab-latin-700-normal.woff2',
  'zeichen/index.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(HUELLE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // stale-while-revalidate
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const treffer = await c.match(req, { ignoreSearch: true });
      const netz = fetch(req).then((r) => {
        if (r.ok) c.put(req, r.clone());
        return r;
      }).catch(() => treffer);
      return treffer || netz;
    })
  );
});
