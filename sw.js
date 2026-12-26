// Precache-all, cache-first service worker. Bump CACHE on every deploy —
// that's the entire update mechanism (new SW installs, old cache is dropped,
// change is live on the next launch).
const CACHE = 'barre-practice-v4';

const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './vendor/standalone.mjs',
  './js/app.js',
  './js/ui.js',
  './js/plan.js',
  './js/theory.js',
  './js/clips.js',
  './js/voicepacks.js',
  './js/settings.js',
  './js/engine.js',
  './js/platform.js',
  './js/views/Setup.js',
  './js/views/Practice.js',
  // Voice packs (keep in sync with js/voicepacks.js)
  './voices/am_fenrir.mp3',
  './voices/af_heart.mp3',
  './voices/am_fenrir_robot.mp3',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('barre-practice-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true })
      .then((hit) => hit || fetch(e.request))
  );
});
