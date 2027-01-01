// BookMyDoc service worker. It makes the app installable, and keeps two screens
// working without internet: the front desk (/desk) and the doctor's Today
// (/doctor). Only those pages and the app's own files are kept, never an answer
// from the server about a patient; the lists those screens need are kept by the
// app itself and removed when someone signs out (see lib/offline/store).
const PAGES = "bmd-pages";
const FILES = "bmd-files";
// Names without a hash: always the fresh one when there is internet. Also in lib/offline/store.
const PICTURES = ["/logo.svg", "/landing/logo-mark.svg", "/landing/nav-language.svg"];
const MAX_FILES = 400;
const SLOW_MS = 6000;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Names carry a hash of their content, so a kept file is never out of date.
async function file(request) {
  const cache = await caches.open(FILES);
  const kept = await cache.match(request);
  if (kept) return kept;
  const res = await fetch(request);
  if (res.ok && res.type === "basic") {
    await cache.put(request, res.clone()).catch(() => {});
    const all = await cache.keys();
    if (all.length > MAX_FILES) await Promise.all(all.slice(0, all.length - MAX_FILES).map((k) => cache.delete(k)));
  }
  return res;
}

async function page(event, path) {
  const cache = await caches.open(PAGES);
  const fresh = fetch(event.request).then((res) => {
    if (res.ok && !res.redirected && res.type === "basic") event.waitUntil(cache.put(path, res.clone()).catch(() => {}));
    return res;
  });
  fresh.catch(() => {});
  const kept = await cache.match(path);
  if (!kept) return fresh.catch(() => noInternet());
  const slow = new Promise((done) => setTimeout(() => done(kept.clone()), SLOW_MS));
  return Promise.race([fresh.catch(() => kept.clone()), slow]);
}

const noInternet = (home) => new Response(
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>No internet</title>
<body style="margin:0;font:16px/1.5 system-ui,sans-serif;color:#171717;display:grid;min-height:100vh;place-items:center;text-align:center"><main style="padding:24px;max-width:360px">
<h1 style="font-size:22px;margin:0 0 8px">No internet</h1><p style="margin:0 0 4px;color:#5c5c5c">This page needs the internet. Try again when you're back online.</p><p lang="bn" style="margin:0 0 20px;color:#5c5c5c">এই পেজের জন্য ইন্টারনেট লাগবে। সংযোগ ফিরলে আবার চেষ্টা করুন।</p>
<p><a href="" style="color:#1f69e0;font-weight:600">Try again · আবার চেষ্টা করুন</a></p>${home ? `<p><a href="${home}" style="color:#1f69e0;font-weight:600">Open Today · আজকের তালিকা</a></p>` : ""}</main>`,
  { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } },
);

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/")) return event.respondWith(file(request));
  if (PICTURES.includes(url.pathname)) return event.respondWith(fetch(request).catch(async () => (await caches.match(url.pathname)) ?? Response.error()));
  if (request.mode !== "navigate") return;
  if (url.pathname === "/desk" || url.pathname === "/doctor") return event.respondWith(page(event, url.pathname));
  event.respondWith(fetch(request).catch(() => noInternet(url.pathname.startsWith("/doctor/") ? "/doctor" : "")));
});
