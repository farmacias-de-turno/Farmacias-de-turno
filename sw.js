// v19: cronograma de diciembre 2026 + 1/1/2027 y edición de fiestas.
// Cambiar este nombre fuerza a las apps instaladas a descargar todo de nuevo.
const CACHE_NAME = 'farmacia-v19';

// Todas las rutas son relativas: funcionan bajo /Farmacias-de-turno/ en GitHub Pages.
const PRECACHE = [
    './',
    './index.html',
    './script.js',
    './manifest.json',
    './img/logo-andresito.png',
    './img/redfarmako.png'
];

// HTML, script.js (cronograma) y manifest: network-first, así un celular que
// recupera conexión recibe el cronograma nuevo. Sin conexión, se usa la copia guardada.
const NETWORK_FIRST = /(\/|\.html|script\.js|manifest\.json)$/;

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache =>
            // cache: 'reload' evita que la caché HTTP del navegador entregue versiones viejas
            cache.addAll(PRECACHE.map(url => new Request(url, { cache: 'reload' })))
        )
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

function networkFirst(request) {
    // Una Request de navegación no admite opciones extra: se pide por URL.
    // 'no-cache' revalida con el servidor aunque la caché HTTP tenga una copia.
    return fetch(request.url, { cache: 'no-cache' })
        .then(response => {
            if (response.ok) {
                const copia = response.clone();
                caches.open(CACHE_NAME).then(cache => cache.put(request, copia));
            }
            return response;
        })
        .catch(() =>
            caches.match(request, { ignoreSearch: true }).then(guardada =>
                guardada || (request.mode === 'navigate' ? caches.match('./index.html') : undefined)
            )
        );
}

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    // Firestore, fuentes y CDNs: los maneja el navegador directamente.
    if (url.origin !== self.location.origin) return;

    if (request.mode === 'navigate' || NETWORK_FIRST.test(url.pathname)) {
        event.respondWith(networkFirst(request));
        return;
    }

    // Imágenes y demás estáticos: cache-first
    event.respondWith(
        caches.match(request).then(response => response || fetch(request))
    );
});
