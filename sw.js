/* TEKZAH متابعة — keeps the app itself on the phone (works with no internet). Data is NOT cached here (the app keeps it, encrypted). */
const CACHE = "tz-app-v27";
const FILES = ["./", "index.html", "app.css", "app.js", "manifest.webmanifest", "tz-icon-192.png", "tz-icon-512.png", "tz-apple-180.png", "tz-logo-light.png",
               "Cairo-Regular.ttf", "Cairo-Bold.ttf", "Cairo-ExtraBold.ttf"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;          // Supabase calls go straight to the network
  if (e.request.mode === "navigate" || /\.(js|css|html)$/.test(u.pathname) || u.pathname.endsWith("/")) {      // the app itself: newest from the net, the phone's copy when offline
    e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || caches.match("index.html"))));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => {          // fast: from the phone, refreshed in the background
    const net = fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
      .catch(() => hit || caches.match("index.html"));
    return hit || net;
  }));
});

/* phone notifications sent by the main PC (owner 2026-11-30) */
self.addEventListener("push", e => {
  let m = {}; try { m = e.data ? e.data.json() : {}; } catch (x) { m = { b: e.data ? e.data.text() : "" }; }
  try { if (self.navigator.setAppBadge) self.navigator.setAppBadge(m.c || 1); } catch (x) {}
  e.waitUntil(self.registration.showNotification(m.t || "TEKZAH — تحديثات جديدة", {
    body: m.b || "فيه تحديثات جديدة على البرنامج", icon: "tz-icon-192.png", badge: "tz-icon-192.png", tag: m.tag || "tz", renotify: true, dir: "rtl", lang: "ar", data: { url: "./" } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(ws => {
    for (const w of ws) if ("focus" in w) return w.focus();
    return self.clients.openWindow("./");
  }));
});
