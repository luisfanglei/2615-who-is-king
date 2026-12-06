const CACHE_NAME = "class-break-clash-v1.0.9";
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css?v=1.0.9",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./assets/xiaowei-anime-hero.svg",
  "./config.js",
  "./src/game.js?v=1.0.9",
  "./src/engine.js?v=1.0.9",
  "./src/characters.js?v=1.0.9",
  "./src/network.js?v=1.0.9",
  "./src/sprites.js?v=1.0.9"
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
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).pathname.startsWith("/ws")) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match("./index.html")))
  );
});
