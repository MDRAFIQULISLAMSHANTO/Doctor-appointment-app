// BookMyDoc service worker. It only makes the app installable; it caches
// nothing, so patient data never sits in a cache and every page is fresh.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {
  // Network as normal.
});
