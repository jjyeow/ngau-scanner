// Offline cache.
// - The page itself: network first, so a new version shows as soon as you're online; cached copy when offline.
// - Everything else (scripts, the AI engine, the card model): cache first - they never change under the same
//   name (Vite puts a hash in script names), so after the first visit nothing is downloaded again.
// Bump CACHE when the card model in public/model is replaced.
const CACHE = 'ngau-v3'
const CORE = ['/', '/manifest.webmanifest', '/icon.svg', '/model/cards.onnx', '/model/classes.json']

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(CACHE).then((cache) => Promise.allSettled(CORE.map((url) => cache.add(url)))))
    self.skipWaiting()
})

self.addEventListener('activate', (event) => {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))))
    self.clients.claim()
})

function remember(request, response) {
    if (response.ok) {
        const copy = response.clone()
        caches.open(CACHE).then((cache) => cache.put(request, copy))
    }
    return response
}

self.addEventListener('fetch', (event) => {
    const { request } = event
    if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return

    if (request.mode === 'navigate') {
        event.respondWith(fetch(request).then((response) => remember('/', response)).catch(() => caches.match('/')))
        return
    }

    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => remember(request, response))))
})
