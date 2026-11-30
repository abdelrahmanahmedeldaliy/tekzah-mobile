/* TEKZAH متابعة — keeps the app itself on the phone (works with no internet). Data is NOT cached here (the app keeps it, encrypted). */
const CACHE = "tz-app-v1";
const FILES = ["./", "index.html", "app.css", "app.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-180.png",
               "fonts/Cairo-Regular.ttf", "fonts/Cairo-Bold.ttf", "fonts/Cairo-ExtraBold.ttf"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;          // Supabase calls go straight to the network
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => {          // fast: from the phone, refreshed in the background
    const net = fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
      .catch(() => hit || caches.match("index.html"));
    return hit || net;
  }));
});
