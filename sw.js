const CACHE_SHELL = 'mbtcg-shell-v303';
const CACHE_MEDIA = 'mbtcg-media-v252';

const PRECACHE_URLS = [
  './',
  './index.html',
  './catalogo_hidden_abilities.html',
  './manifest.webmanifest',
  './css/native_app.css?v=303',
  './data/apk_game_data.js',
  './data/i18n.js',
  './js/audio_engine.js',
  './js/state_manager.js',
  './js/vfx_engine.js',
  './js/battle_engine.js',
  './js/ui_app.js',
  './bg_menu.jpg',
  './midia/ui/icon_192.png',
  './midia/ui/icon_512.png',
  './midia/ui/splash_frozenshard.jpg',
  './midia/ui/logo_XL.png',
  './midia/ui/menu_play_button.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_SHELL).then((cache) => cache.addAll(PRECACHE_URLS).catch(() => { }))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_SHELL && k !== CACHE_MEDIA)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Cache-first for heavy static media (images, mp3s)
  if (url.pathname.includes('/midia/') || /\.(png|jpg|jpeg|webp|mp3)$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_MEDIA).then(async (cache) => {
        const cached = await cache.match(event.request);
        if (cached) return cached;
        const fresh = await fetch(event.request);
        if (fresh && fresh.status === 200) {
          cache.put(event.request, fresh.clone());
        }
        return fresh;
      })
    );
    return;
  }

  // Network-first with offline fallback for shell/code so updates apply immediately
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_SHELL).then((c) => c.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((r) => r || caches.match('./index.html')))
  );
});
