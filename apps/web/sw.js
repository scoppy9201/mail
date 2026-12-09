// Ommicom Mail service worker: keeps the site usable with no internet connection.
//  - Site files (/assets/*) are cached on install and served from the cache first.
//  - Pages try the network, then fall back to the cached page.
//  - The block list (/api/v1/slots) is refreshed from the network when possible and kept for offline use.
// Previews and renders always go to the local server: they are never cached here.
const VERSION = 'ommicom-__VERSION__';
const ASSETS = '__ASSETS__';

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((key) => key.startsWith('ommicom-') && key !== VERSION).map((key) => caches.delete(key))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    if (request.method !== 'GET' || url.origin !== self.location.origin) {
        return;
    }

    if (url.pathname.startsWith('/assets/')) {
        event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request).then((response) => keep(request, response))));
    } else if (url.pathname === '/api/v1/slots') {
        event.respondWith(fetch(request).then((response) => keep(request, response)).catch(() => caches.match(request)));
    } else if (request.mode === 'navigate') {
        event.respondWith(fetch(request).catch(() => caches.match('/')));
    }
});

function keep(request, response) {
    if (response.ok) {
        const copy = response.clone();
        caches.open(VERSION).then((cache) => cache.put(request, copy));
    }

    return response;
}
