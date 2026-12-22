/* Digital Stock service worker (22-Dec-2026)
   - Pages and code of this site: network first (always fresh when online), copy kept for offline use.
   - version.json: never cached (the page reads it to show "มีเวอร์ชันใหม่").
   - Google Sheet / Apps Script / any other site not listed below: not touched at all (no cache).
   - Fonts and the QR / PDF / Excel libraries from the CDN: cached copy first, refreshed in the background.
   Change SW_VER only when this file changes. For normal updates change version.json (and the meta in index.html). */
const SW_VER = 'sw-20261222c';
const SHELL = ['./', 'index.html', 'sreq.js', 'tlabel.js', 'find.html', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
const CDN = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SW_VER).then(c => Promise.all(SHELL.map(u => c.add(new Request(u, {cache: 'reload'})).catch(() => {})))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== SW_VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (/\/version\.json$/.test(url.pathname)) return;          /* always straight from the network */
    e.respondWith(netFirst(req));
    return;
  }
  if (CDN.includes(url.hostname)) { e.respondWith(cdnFirst(req)); return; }
  /* everything else (script.google.com, googleusercontent.com, login pages ...) goes to the network as usual */
});

/* 22-Dec notifications: tap one = bring the open app to the front and show the page it is about */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const d = e.notification.data || {};
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(cs => {
    const c = cs.find(x => new URL(x.url).origin === location.origin);
    if (c) { if (d.k) c.postMessage({nt: d.k, q: d.q || ''}); return c.focus(); }
    return self.clients.openWindow('./#staff');
  }));
});

async function netFirst(req){
  const c = await caches.open(SW_VER);
  try {
    const res = await fetch(req, {cache: 'no-cache'});
    if (res.ok && res.type === 'basic') {
      /* keep one copy per file: pages under their path only (no ?query / #hash), code files replace older ?v= copies */
      const u = new URL(req.url), key = req.mode === 'navigate' ? u.origin + u.pathname : req;
      await c.delete(key, {ignoreSearch: true});
      await c.put(key, res.clone());
    }
    return res;
  } catch (err) {
    const hit = await c.match(req) || await c.match(req, {ignoreSearch: true});
    if (hit) return hit;
    if (req.mode === 'navigate') { const home = await c.match('index.html') || await c.match('./'); if (home) return home; }
    throw err;
  }
}
async function cdnFirst(req){
  const c = await caches.open(SW_VER);
  const hit = await c.match(req);
  const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}
