/*
 * I AM NUTRITION service worker.
 * - Never caches /api: the app itself keeps the little it needs offline (lib/offline.ts), erased at logout.
 * - Static files (_next/static, icons, fonts): cache first, they are versioned by their name.
 * - Aujourd'hui and the Journal: the copy kept here first, at once, and a new one fetched behind it for the next time. These pages
 *   hold no personal data (the app loads it after), so the copy is the same for everyone. Put away at logout ("forget").
 * - Other pages: network first; without network, the offline page.
 * - Push: reminders sent by the API (neutral text, no health values), a tap opens the right page.
 */
const VERSION = "v4";
const STATIC = `iam-static-${VERSION}`;
const OFFLINE = "/hors-ligne";
/** Pages that work without network. */
const SHELL = ["/app", "/app/journal"];

/** Some names hold parentheses ("app/(site)/layout-….js"); a closing one with no opening is the end of a url(…) in the styles. */
const filesOf = (html) => [...new Set((html.match(/\/_next\/static\/[^"'\\\s<>]+/g) || []).map((f) => (f.includes("(") ? f : f.split(")")[0])))].sort();

/**
 * Keeps a page and the scripts, styles and fonts it names. The files first, the page last: a page kept here always has all its files,
 * even after a new version of the site took the old ones away. Tells the open pages when the version changed.
 */
async function warm(path) {
  const res = await fetch(path, { credentials: "same-origin" });
  const cache = await caches.open(STATIC);
  // Sent to the login page: the session is over, so is the copy.
  if (res.redirected) { await cache.delete(path); return; }
  if (!res.ok) return;
  const html = await res.clone().text();
  const files = filesOf(html);
  const got = await Promise.all(files.map(async (f) => {
    if (await cache.match(f)) return true;
    const r = await fetch(f).catch(() => null);
    if (r && r.ok) await cache.put(f, r);
    return !!(r && r.ok);
  }));
  if (got.includes(false)) return;
  const old = await cache.match(path);
  const changed = old && filesOf(await old.text()).join() !== files.join();
  await cache.put(path, res);
  if (changed) for (const c of await self.clients.matchAll({ type: "window" })) c.postMessage({ type: "new-version" });
}

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "warm") event.waitUntil(Promise.all(SHELL.map((p) => warm(p).catch(() => {}))));
  if (event.data && event.data.type === "forget") event.waitUntil(caches.open(STATIC).then((c) => Promise.all(SHELL.map((p) => c.delete(p)))));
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
    const path = url.pathname.replace(/\/$/, "") || "/";
    // The member area asks to "warm" its pages once open (components/app/Offline.tsx): that is what refreshes the copy, behind the page.
    event.respondWith(
      (SHELL.includes(path) ? caches.match(path) : Promise.resolve(undefined))
        .then((kept) => kept || fetch(req).catch(() => caches.match(OFFLINE).then((r) => r || Response.error()))),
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
