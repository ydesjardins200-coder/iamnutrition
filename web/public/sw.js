/*
 * I AM NUTRITION service worker.
 * - Never caches /api: the app itself keeps the little it needs offline (lib/offline.ts), erased at logout.
 * - Static files (_next/static, icons, fonts): cache first, they are versioned by their name.
 * - Aujourd'hui and the Journal: network first, the last copy without network. These pages hold no personal
 *   data (the app loads it after), so the copy is the same for everyone.
 * - Other pages: network first; without network, the offline page.
 * - Push: reminders sent by the API (neutral text, no health values), a tap opens the right page.
 */
const VERSION = "v3";
const STATIC = `iam-static-${VERSION}`;
const OFFLINE = "/hors-ligne";
/** Pages that work without network. */
const SHELL = ["/app", "/app/journal"];

/** Keeps a page and the scripts, styles and fonts it names, for the next time without network. */
async function warm(path) {
  const res = await fetch(path, { credentials: "same-origin" });
  if (!res.ok || res.redirected) return;
  const cache = await caches.open(STATIC);
  await cache.put(path, res.clone());
  const html = await res.text();
  const files = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) || [])];
  await Promise.all(files.map(async (f) => {
    if (await cache.match(f)) return;
    const r = await fetch(f).catch(() => null);
    if (r && r.ok) await cache.put(f, r);
  }));
}

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "warm") event.waitUntil(Promise.all(SHELL.map((p) => warm(p).catch(() => {}))));
});

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.addAll([OFFLINE, "/icons/icon-192.png", "/icon.svg"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("iam-") && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || /\.(woff2?|svg|png|webp|jpg)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(STATIC).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
    return;
  }

  if (req.mode === "navigate") {
    const shell = SHELL.includes(url.pathname.replace(/\/$/, "") || "/");
    event.respondWith(
      fetch(req).then((res) => {
        if (shell && res.ok && !res.redirected) { const copy = res.clone(); caches.open(STATIC).then((c) => c.put(url.pathname, copy)); }
        return res;
      }).catch(() => (shell ? caches.match(url.pathname) : Promise.resolve(undefined)).then((r) => r || caches.match(OFFLINE)).then((r) => r || Response.error())),
    );
  }
});

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(d.title || "I AM NUTRITION", {
    body: d.body || "",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: d.tag || undefined,
    data: { url: d.url || "/app" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/app", self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) if ("focus" in c) return c.navigate(url).then((w) => (w || c).focus());
    return self.clients.openWindow(url);
  }));
});
