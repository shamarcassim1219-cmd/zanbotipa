// The web app on the home screen: opens also with a weak connection, and shows notifications.
// Always the newest files first; the saved copy is used only when there is no internet. Nothing private is saved here.
const CACHE = 'zanebot-2', FILES = ['/app', '/app.css', '/app.js', '/app-data.js', '/google-g.png', '/icon-192.png', '/fonts/inter-400.woff', '/fonts/inter-600.woff', '/fonts/inter-800.woff'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !FILES.includes(u.pathname)) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && !r.redirected) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(u.pathname, copy))); }
    return r;
  }).catch(() => caches.match(u.pathname).then((r) => r || Response.error())));
});
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* an empty push */ }
  e.waitUntil(self.registration.showNotification(d.title || 'Zanebot', { body: d.body || '', icon: '/icon-192.png', badge: '/favicon-96.png', data: { open: d.open || '' } }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
    const w = all.find((c) => new URL(c.url).pathname === '/app');
    return w ? w.focus() : self.clients.openWindow('/app');
  }));
});
