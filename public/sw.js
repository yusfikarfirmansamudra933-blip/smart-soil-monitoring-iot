/**
 * Progressive Web App (PWA) Service Worker — Smart Soil Monitoring IoT
 * Menyimpan cache aset statis App Shell sambil menjaga integritas data telemetri:
 * Endpoint `/api/*` selalu Network-First tanpa pernah menyajikan data lama sebagai real-time.
 */

// ─── Cache Configuration ────────────────────────────────────────────────────

const CACHE_NAME = "smart-soil-iot-v10";
const APP_SHELL = [
  "/",
  "/manifest.json",
  "/icon-192.svg",
  "/icon-512.svg",
  "/logo-smk-teknik-pal.png",
];

// ─── Lifecycle: Install ─────────────────────────────────────────────────────

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

// ─── Lifecycle: Activate & Old Cache Cleanup ────────────────────────────────

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key.startsWith("smart-soil-iot-") && key !== CACHE_NAME) {
            return caches.delete(key);
          }
          return undefined;
        })
      )
    )
  );
  self.clients.claim();
});

// ─── Fetch Strategy ─────────────────────────────────────────────────────────
// PENTING: Jangan pernah menyajikan cache telemetri API sebagai data real-time palsu.
// Endpoint `/api/*` wajib Network-Only dan mengembalikan status offline 503 secara jelas.

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(event.request).catch(
        () =>
          new Response(
            JSON.stringify({
              error: "network_offline",
              offline: true,
              message: "Perangkat Anda sedang offline. Data real-time tidak tersedia.",
            }),
            {
              status: 503,
              headers: { "Content-Type": "application/json" },
            }
          )
      )
    );
    return;
  }

  if (
    event.request.method !== "GET" ||
    url.origin !== self.location.origin ||
    event.request.headers.has("Authorization") ||
    url.search ||
    !(APP_SHELL.includes(url.pathname) || url.pathname.startsWith("/_next/static/"))
  )
    return;

  event.respondWith(
    fetch(event.request)
      .then(async (response) => {
        if (
          response.ok &&
          !response.redirected &&
          !/private|no-store/i.test(response.headers.get("Cache-Control") || "")
        ) {
          try {
            await (await caches.open(CACHE_NAME)).put(event.request, response.clone());
          } catch {
            /* Cache penuh tidak boleh menggagalkan request. */
          }
        }
        return response;
      })
      .catch(() =>
        caches
          .open(CACHE_NAME)
          .then((cache) => cache.match(event.request))
          .then((hit) => hit || Response.error())
      )
  );
});
