// The cache name and asset list are filled in at build time (webpack.config.js).
const CACHE_NAME = "daftar-__REVISION__";
const CORE_ASSETS = __ASSETS__;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .catch((error) => console.warn("Pre-cache failed:", error))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Stale-while-revalidate for static files. API responses are never cached.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  const isPage = request.mode === "navigate";
  // Clean URLs ("/projects") are served from the built "projects.html".
  const page = isPage && url.pathname !== "/" && !url.pathname.endsWith(".html") ? "." + url.pathname + ".html" : null;

  event.respondWith(
    caches.match(request, { ignoreSearch: isPage })
      .then((hit) => hit || (page ? caches.match(page) : undefined))
      .then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached || (isPage ? caches.match("./") : Response.error()));
        return cached || network;
      })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => "focus" in client);
      return open ? open.focus() : self.clients.openWindow("./");
    })
  );
});

// The push message is empty: ask our server (with the session cookie) what is due.
self.addEventListener("push", (event) => {
  const show = (title, options) => self.registration.showNotification(title, {
    icon: "./icons/icon-192.png", dir: "rtl", lang: "ar", ...options,
  });
  const fallback = () => show("دفتر", { body: "لديك تذكير. افتح التطبيق.", tag: "daftar" });

  event.waitUntil(
    fetch("/api/push", { credentials: "include", cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        if (!data.success || !data.reminders.length) return fallback();
        return Promise.all(data.reminders.map((r) => show(r.title, { body: r.body, tag: r.ref })));
      })
      .catch(fallback)
  );
});
