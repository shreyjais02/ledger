/* The Ledger - service worker: makes the app open offline.
   Strategy: app files = network first, fall back to cache. Supabase API calls are never cached. */
const CACHE = 'ledger-v1';
const FILES = ['./', 'index.html', 'css/style.css', 'js/config.js', 'js/core.js', 'js/ui.js', 'js/views.js', 'js/views2.js', 'js/app.js', 'manifest.json', 'icons/icon.svg', 'icons/icon-192.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (url.hostname.endsWith('supabase.co')) return;                   /* never cache data */
  const ours = url.origin === location.origin, lib = url.hostname === 'cdn.jsdelivr.net';
  if (!ours && !lib) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : undefined)))
  );
});
