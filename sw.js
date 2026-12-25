/* Online Store PWA service worker.
   Network-first for HTML and same-origin static assets.
   Never intercept Firebase reserved endpoints or third-party requests. */
const CACHE_NAME = "online-store-pwa-v2";
const APP_SHELL = [
  "/",
  "/index.html",
  "/manifest.json",
  "/icons/icon-192.png",
  "/icons/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("online-store-pwa-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Keep Firebase Hosting reserved endpoints and admin pages out of this cache.
  if (url.pathname.startsWith("/__/") ||
      url.pathname === "/admin.html" ||
      url.pathname.startsWith("/api/")) return;

  // Do not cache dynamic or query-string requests (e.g. payment return URLs).
  if (url.search) return;

  const isNavigation = request.mode === "navigate";
  const isStaticAsset = /\.(?:css|js|png|jpg|jpeg|webp|svg|woff2?)$/i.test(url.pathname);

  if (!isNavigation && !isStaticAsset && url.pathname !== "/manifest.json") return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response && response.ok && response.type === "basic") {
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch (error) {
      const cached = await cache.match(request);
      if (cached) return cached;
      if (isNavigation) {
        return (await cache.match("/index.html")) || Response.error();
      }
      return Response.error();
    }
  })());
});
