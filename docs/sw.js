// Bump this version whenever a cached file changes.
const CACHE_PREFIX = 'yankertime-';
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const APP_URL = new URL('./index.html', self.registration.scope).href;
const ASSETS = [
  './', './index.html', './style.css', './app.js', './clock.js',
  './fonts/Ubuntu-R.ttf', './fonts/Ubuntu-M.ttf',
  './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
].map(path => new URL(path, self.registration.scope).href);

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)));
});

// Let an open clock keep its existing version until all its windows close.
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(names => Promise.all(
    names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map(name => caches.delete(name)),
  )));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const navigation = request.mode === 'navigate';
  if (!navigation && !ASSETS.includes(request.url)) return;

  event.respondWith(caches.open(CACHE_NAME)
    .then(cache => cache.match(navigation ? APP_URL : request))
    .then(cached => cached || fetch(request)));
});
