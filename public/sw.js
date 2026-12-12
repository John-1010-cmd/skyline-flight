// The build hashes the complete offline set, including this worker.
// A new version waits for user confirmation or for all old tabs to close.
const prefix = 'skyline-flight:' + self.registration.scope + ':'
const version = prefix + '__VERSION__'
const root = self.registration.scope
const assets = ['manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png']
const addresses = new Set(assets.map((path) => new URL(path, root).href))
self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version)
      const requests = [root, ...addresses].map((url) => new Request(url, { cache: 'reload' }))
      await cache.addAll(requests)
    })(),
  )
})
self.addEventListener('message', (event) => {
  if (event.data === 'activate') event.waitUntil(self.skipWaiting())
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(prefix) && name !== version) await caches.delete(name)
      }
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  url.search = ''
  url.hash = ''
  const page = event.request.mode === 'navigate' && (url.href === root || url.href === root + 'index.html')
  if (!page && !addresses.has(url.href)) return
  event.respondWith(
    (async () => {
      const cache = await caches.open(version)
      return (await cache.match(page ? root : url.href)) || fetch(event.request)
    })(),
  )
})
