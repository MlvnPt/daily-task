// Kill-switch: the previous version of this file cached the app shell
// cache-first, which meant updates (like bugfixes) never reached phones
// that had already loaded the app once. This version removes that cache,
// unregisters itself, and reloads any open tab so everything goes back
// to loading fresh from the network.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
      await self.registration.unregister();
      const clientsList = await self.clients.matchAll({ type: "window" });
      clientsList.forEach((client) => client.navigate(client.url));
    })()
  );
});
