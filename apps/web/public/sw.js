/* The offline cache contains only the static dashboard shell. */
const CACHE = 'nookline-shell-v2'

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const page = await fetch('/', { cache: 'reload' })
    if (page.ok) {
      const html = await page.clone().text()
      const resources = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), match => match[1])
      await cache.addAll([...new Set(resources)])
      await cache.put('/', page)
    }
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys()
    await Promise.all(names.filter(name => name.startsWith('nookline-shell-') && name !== CACHE)
      .map(name => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || request.method !== 'GET') return
  const shell = request.mode === 'navigate' && url.pathname === '/'
  const asset = url.pathname.startsWith('/assets/') ||
    ['/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'].includes(url.pathname)
  if (!shell && !asset) return
  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    if (asset) {
      const cached = await cache.match(request)
      if (cached) return cached
    }
    try {
      const response = await fetch(request)
      if (response.ok) await cache.put(request, response.clone()).catch(() => {})
      return response
    } catch {
      return await cache.match(request) ?? Response.error()
    }
  })())
})
