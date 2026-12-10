// Offline support for the installed app. Status data (.json) is always fetched
// fresh and only falls back to the last copy when there's no connection.
const CACHE = "sce-status-v7";
const SHELL = ["/", "/index.html", "/manifest.webmanifest", "/icons/icon-192.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(u.pathname === "/" ? "/" : u.pathname, copy)); }
    return r;
  }).catch(() => caches.match(u.pathname === "/" ? "/" : u.pathname)));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(clients.matchAll({type: "window", includeUncontrolled: true}).then(list => {
    for (const c of list) { if ("focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return clients.openWindow(url);
  }));
});

// Closed-app alerts: the push carries no data, so fetch what changed.
const PUSH_API = "https://sce-status-timer.mguerrero1022.workers.dev";
self.addEventListener("push", e => {
  e.waitUntil((async () => {
    let list = [];
    try {
      const sub = await self.registration.pushManager.getSubscription();
      const r = await fetch(PUSH_API + "/latest?ep=" + encodeURIComponent(sub ? sub.endpoint : ""), {cache: "no-store"});
      list = (await r.json()).events || [];
    } catch (err) {}
    if (!list.length) list = [{k: "x", kind: "degraded", title: "SCE status changed", body: "Open the app to see what changed."}];
    await Promise.all(list.slice(0, 4).map(ev => self.registration.showNotification(ev.title, {
      body: ev.body, tag: "sce:" + ev.k, renotify: true, icon: "icons/icon-192.png", badge: "icons/icon-192.png",
      requireInteraction: ev.kind === "outage", vibrate: ev.kind === "healthy" ? [100] : [300, 150, 300, 150, 300],
      data: {url: "/#" + (ev.k.startsWith("o:") ? "offices" : ev.k.startsWith("p:") ? ev.k.slice(2) : "overview")}
    })));
  })());
});
