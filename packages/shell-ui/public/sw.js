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

const isTableSeparator = line =>
  line.includes("|") && line.includes("-") && /^[\s|:-]+$/.test(line);

const stripMarkdownLine = line => {
  const trimmed = line.trim();
  if (!trimmed) return "";
  if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) return "";
  if (/^\[[^\]]+\]:\s+\S+.*$/.test(trimmed)) return "";
  if (isTableSeparator(trimmed)) return "";
  let next = trimmed
    .replace(/^#{1,6}\s+/, "")
    .replace(/^(?:>\s?)+/, "")
    .replace(/^(?:[-*+]|\d+[.)])\s+/, "")
    .replace(/^\[[ xX]\]\s+/, "");
  if (next.startsWith("|") && next.endsWith("|")) {
    next = next
      .slice(1, -1)
      .split("|")
      .map(cell => cell.trim())
      .join(" ");
  }
  return next;
};

const plainText = (value, maxLength) => {
  if (typeof value !== "string") return "";
  const fencedFree = value
    .replace(/\r\n?/g, "\n")
    .replace(/```[^\n]*\n?([\s\S]*?)```/g, "$1")
    .replace(/~~~[^\n]*\n?([\s\S]*?)~~~/g, "$1");
  const htmlFree = fencedFree
    .replace(/<((?:https?|mailto):[^>]+)>/gi, "$1")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/?[a-z][^>]*>/gi, " ");
  const text = htmlFree
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1")
    .split("\n")
    .map(stripMarkdownLine)
    .filter(Boolean)
    .join("\n")
    .replace(/`+([^`]*)`+/g, "$1")
    .replace(/\*\*\*([^*\n]+)\*\*\*/g, "$1")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/gm, "$1$2")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/~~([^~\n]+)~~/g, "$1")
    .replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (maxLength && text.length > maxLength) {
    return `${text.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
  }
  return text;
};

const pushNotificationFor = data => ({
  title: plainText(data.title, 120) || "Shell",
  options: {
    body: plainText(data.body, 160) || "New activity in Shell",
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
