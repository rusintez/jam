const CACHE = "shell-pwa-__SHELL_BUILD_ID__";
const CORE = [
  "/",
  "/ui/",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(cache => cache.addAll(CORE))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

const isAssetPath = url => url.pathname.startsWith("/assets/");

const cacheableAsset = (url, response) => {
  if (!response || !response.ok) return false;
  if (!isAssetPath(url)) return true;
  const type = response.headers.get("content-type") || "";
  return !type.includes("text/html");
};

const cachePut = (request, response) => {
  const url = new URL(request.url);
  if (!cacheableAsset(url, response)) return;
  const copy = response.clone();
  caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => undefined);
};

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(response => {
          cachePut(request, response);
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return (
            (await caches.match(url.pathname.startsWith("/ui") ? "/ui/" : "/")) ||
            new Response("Offline", {
              status: 503,
              headers: { "content-type": "text/plain" },
            })
          );
        }),
    );
    return;
  }
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached && cacheableAsset(url, cached)) return cached;
      return fetch(request)
        .then(response => {
          if (
            url.pathname.startsWith("/assets/") ||
            url.pathname.startsWith("/icons/") ||
            url.pathname === "/manifest.webmanifest"
          ) {
            cachePut(request, response);
          }
          return response;
        })
        .catch(() => cached);
    }),
  );
});

const readPushPayload = event => {
  try {
    return event.data ? event.data.json() : {};
  } catch {
    return {};
  }
};

const notificationFallbackPath = data => {
  if (!data.workspaceId || !data.threadId) return "/";
  const base = `/a/${encodeURIComponent(data.workspaceId)}/threads/${encodeURIComponent(data.threadId)}`;
  if (!data.artifactId) return base;
  const params = new URLSearchParams();
  params.set("studio", "1");
  params.set("artifact", data.artifactId);
  if (data.versionId) params.set("studioVersion", data.versionId);
  if (data.commentId) params.set("comment", data.commentId);
  return `${base}?${params.toString()}`;
};

const notificationPathFor = data => {
  const url = data.url;
  if (typeof url !== "string") return notificationFallbackPath(data);
  if (!url.startsWith("/") || url.startsWith("//")) {
    return notificationFallbackPath(data);
  }
  return url;
};

const notificationData = (data, url) => ({
  url,
  workspaceId: data.workspaceId || null,
  threadId: data.threadId || null,
  artifactId: data.artifactId || null,
  versionId: data.versionId || null,
  commentId: data.commentId || null,
});

const pushNotificationFor = data => ({
  title: data.title || "Shell",
  options: {
    body: data.body || "New activity in Shell",
    tag: data.tag || "shell",
    renotify: true,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: notificationData(data, notificationPathFor(data)),
  },
});

self.addEventListener("push", event => {
  const notification = pushNotificationFor(readPushPayload(event));
  event.waitUntil(
    self.registration.showNotification(
      notification.title,
      notification.options,
    ),
  );
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const data = event.notification.data || {};
  const requested = new URL(notificationPathFor(data), self.location.origin);
  const target =
    requested.origin === self.location.origin
      ? requested.href
      : new URL("/", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        const url = new URL(client.url);
        if (url.origin !== self.location.origin) continue;
        if ("focus" in client) {
          await client.focus().catch(() => undefined);
        }
        if ("navigate" in client && client.navigate) {
          try {
            await client.navigate(target);
            return;
          } catch {
            // Fall back to opening a fresh window below.
          }
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(target);
    })(),
  );
});
