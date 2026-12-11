/* Offline copy of the app. Every file is cached on first visit; afterwards the
   cached copy is served at once and refreshed from the network in the
   background, so a new version shows on the following visit. Bump VERSION
   when the file list changes. */
const VERSION = "ei-1.0.0";
const FILES = [
  "./", "index.html", "css/app.css",
  "js/core.js", "js/devices.js", "js/circuits.js", "js/draw.js", "js/app.js",
  "fonts/IBMPlexSans-Light.woff2", "fonts/IBMPlexSans-Regular.woff2", "fonts/IBMPlexSans-SemiBold.woff2",
  "fonts/IBMPlexMono-Regular.woff2", "fonts/IBMPlexMono-Medium.woff2",
  "icons/icon.svg", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png",
  "manifest.webmanifest",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("ei-") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      const fresh = fetch(e.request)
        .then((r) => {
          if (r.ok) cache.put(e.request, r.clone());
          return r;
        })
        .catch(() => hit);
      return hit || fresh;
    })
  );
});
