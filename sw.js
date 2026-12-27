// Bei neuen oder entfernten Dateien ASSETS anpassen und die Versionsnummer erhöhen.
// Geänderte Inhalte kommen auch ohne neue Versionsnummer an (Netzwerk zuerst).
const CACHE_PREFIX = 'vokabeltrainer-';
const CACHE_NAME = CACHE_PREFIX + 'v4';
const NETWORK_TIMEOUT_MS = 4000;

const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/bausteine.js',
  './js/db.js',
  './js/db-luecken.js',
  './js/leitner.js',
  './js/lernstand.js',
  './js/luecken.js',
  './js/quiz.js',
  './js/sprechen.js',
  './js/tippen.js',
  './js/ui.js',
  './js/ui-ueben.js',
  './japanisch/',
  './japanisch/index.html',
  './japanisch/manifest.json',
  './css/japanisch.css',
  './js/japanisch/app.js',
  './js/japanisch/db.js',
  './js/japanisch/import.js',
  './js/japanisch/phasen.js',
  './js/japanisch/schrift.js',
  './js/japanisch/ui.js',
  './data/luecken.json',
  './data/silben.json',
  './data/vokabeln.json',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// Install: Alle Assets frisch vom Server cachen
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })))
    )
  );
  self.skipWaiting();
});

// Activate: Alte Caches dieser App löschen
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Fetch: Netzwerk zuerst, offline oder bei langsamer Verbindung aus dem Cache
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  const network = fetch(request, { cache: 'no-cache' }).then(async (response) => {
    if (response.status === 200) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  });
  event.waitUntil(network.catch(() => {}));
  event.respondWith(networkFirst(request, network));
});

async function networkFirst(request, network) {
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS));
  const response = await Promise.race([network.catch(() => null), timeout]);
  if (response && response.ok) return response;

  const cached = await caches.match(request);
  return cached || network;
}
