// Network first, cache as the offline fallback: the app is always current when online
// and still opens with the last edition when there is no connection.
const CACHE = "windbrief-v35";
const SHELL = ["./", "app.css", "app.js", "stats.js", "stats.css", "world.json", "vendor/leaflet.js", "vendor/leaflet.css", "manifest.webmanifest", "icons/icon.svg", "fonts/newsreader-latin-wght-normal.woff2", "fonts/instrument-sans-latin-wght-normal.woff2"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.endsWith("/data/news.json")) {
    const key = url.origin + url.pathname;
    e.respondWith(fetch(e.request).then((res) => { if (res.ok) caches.open(CACHE).then((c) => c.put(key, res.clone())); return res; }).catch(() => caches.match(key)));
    return;
  }
  e.respondWith(fetch(e.request).then((res) => { if (res.ok) caches.open(CACHE).then((c) => c.put(e.request, res.clone())); return res; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
