// v2 (varredura 6): nome novo purga o cache antigo no activate,
// incluindo o ícone genérico "M" e o shell anterior.
const CACHE = "clinica-app-shell-v2";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      ),
  );

  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (
    request.method !== "GET" ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match("./"),
      ),
    );

    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached;
      }

      return fetch(request).then((response) => {
        if (
          response.ok &&
          response.type === "basic"
        ) {
          const clone = response.clone();

          caches.open(CACHE).then((cache) => {
            cache.put(request, clone);
          });
        }

        return response;
      });
    }),
  );
});
