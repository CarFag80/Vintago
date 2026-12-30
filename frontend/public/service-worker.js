/* Vintago service worker.
 *
 * Strategy, deliberately conservative:
 * - App shell + hashed static assets (same origin): cache-first, refreshed
 *   in the background (stale-while-revalidate).
 * - Page navigations: network-first, falling back to the cached app shell
 *   when offline, so the installed app still opens without a connection.
 * - Everything else (map tiles, geocoding APIs,
 *   fonts, any cross-origin request, any non-GET request): network-only.
 *   The service worker never caches API responses or user data; photos and
 *   trips already live in the browser storage managed by the app itself.
 *
 * Updates: bump CACHE_VERSION when this file's logic changes. A new worker
 * activates immediately (skipWaiting + clients.claim) and deletes old
 * caches (including the obsolete vintago-dino-v1 model cache); the page does NOT force-reload, so an update never interrupts
 * someone mid-flow. New hashed assets are picked up on the next navigation
 * because navigations are network-first.
 */
const CACHE_VERSION = "v16";
const STATIC_CACHE = `vintago-static-${CACHE_VERSION}`;
const SHELL_URLS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(SHELL_URLS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("vintago-") && key !== STATIC_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isStaticAsset(url) {
  return (
    url.pathname.includes("/static/") ||
    /\.(?:js|css|png|jpg|jpeg|svg|webp|ico|woff2?)$/.test(url.pathname)
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Cross-origin (tiles, APIs, fonts, models): network-only, untouched.
  if (url.origin !== self.location.origin) return;

  // Navigations: fresh HTML when online, cached shell when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(STATIC_CACHE).then((cache) => cache.put("./index.html", copy));
          return response;
        })
        .catch(() =>
          caches
            .match("./index.html", { ignoreSearch: true })
            .then((cached) => cached || caches.match("./", { ignoreSearch: true })),
        ),
    );
    return;
  }

  // Same-origin static assets: cache-first with background refresh.
  if (isStaticAsset(url)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const refresh = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || refresh;
      }),
    );
  }
  // Any other same-origin GET: default network behaviour.
});
