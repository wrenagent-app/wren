/* Wren service worker: lets the app be installed and opened offline.
   Pages: network first, so a new release shows up on the next open; the cached copy is used only when offline.
   Images from this site: served from cache, refreshed in the background.
   Everything on other hosts (the Wren API, market data, wallets) is never cached here. */
const CACHE = 'wren-v1';
const SHELL = ['app.html', 'index.html', 'docs.html', 'manifest.webmanifest', 'brand/pwa-192.png', 'brand/wren-icon-192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname === '/') {
    e.respondWith(fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match(url.pathname === '/' ? 'index.html' : 'app.html'))));
    return;
  }
  if (/^\/(brand|theme)\//.test(url.pathname)) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(req).then((hit) => {
      const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; });
      return hit || net;
    })));
  }
});
