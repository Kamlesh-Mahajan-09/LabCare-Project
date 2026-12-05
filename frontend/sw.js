// ============================================================
// LabCare - Service worker (offline inspection support)
// Caches the inspection page shell so it can open without a
// network after the first visit, and passes API calls through
// when online. Pending reports live in IndexedDB (see inspect.js).
// ============================================================
const CACHE = 'labcare-cache-v1';
const SHELL = ['inspect.html', 'css/style.css', 'css/login.css', 'css/responsive.css', 'js/api.js', 'js/auth.js', 'js/app.js', 'js/inspect.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // API: network first, no caching of data.
  if (url.pathname.startsWith('/api/')) return;
  // Page shell: cache first, then network fallback.
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      if (res.ok && e.request.method === 'GET') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match('inspect.html')))
  );
});
