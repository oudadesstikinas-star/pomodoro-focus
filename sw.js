const CACHE_NAME = 'pomodoro-focus-v160-audio-paths-20261119';

// Only a real, successful, same-origin-or-CDN response may be cached. Without
// this check a 404, a 500, or a captive-portal login page was treated as a
// success and written into the cache - and for the navigation route that meant
// an error page became the stored ./index.html and the offline shell from then
// on. Anyone who reloaded during a deploy blip or on hotel Wi-Fi ended up with
// a permanently broken installed app and no way to clear it.
function isCacheable(response) {
  return !!response &&
         response.ok &&                       // 2xx only
         response.status === 200 &&           // not a 206 partial
         response.type !== 'opaque' &&        // a no-cors response tells us nothing
         response.type !== 'opaqueredirect';
}
function cachePut(request, response) {
  if (!isCacheable(response)) return;
  const copy = response.clone();
  caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
}
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './default-profile-clock.svg',
  './photo-credits.html',
  './privacy.html',
  './terms.html',
  './photo-credits.json',
  './wallpapers/hieu-vu-minh-He8-FZl-o10-unsplash.jpg',
  './wallpapers/enrico-bet--Pg63JThyCg-unsplash.jpg',
  './wallpapers/peter-herrmann-aT88kga0g_M-unsplash.jpg',
  './wallpapers/giammarco-boscaro-xLhKkk2tKkA-unsplash.jpg',
  './wallpapers/wyxina-spider-web-8159315.jpg',
  './wallpapers/kanenori-night-view-8306605.jpg',
  './wallpapers/jonatan-pie-EOoa3D1N0xc-unsplash.jpg',
  './wallpapers/dimitri-kolpakov-H5WmMuArZyE-unsplash.jpg',
  './wallpapers/hanna-plants-DO8xdyjU3cY-unsplash.jpg',
  './wallpapers/nikita-kachanovsky-OVbeSXRk_9E-unsplash.jpg',
  // ASMR loops are small and precached so they play offline straight away.
  // Every other track is saved whole the first time it is played (see the
  // AUDIO_DIR branch in the fetch handler) and plays offline after that.
  './dark_ambient_loops/soft_rain_loop.ogg',
  './dark_ambient_loops/beach_birds.ogg',
  './dark_ambient_loops/fire_ambience.ogg'
];

// The Firebase SDK is three blocking <script> tags from gstatic. With no
// network they simply fail, window.firebase is never defined, and the app
// concludes nobody is signed in - so it demands a sign-in it cannot perform.
// These three files are immutable (the version is in the path), so caching
// them is safe and cache-first is the right policy. Everything else
// cross-origin is still left strictly alone: intercepting the live Auth and
// Firestore calls is what caused stale responses and phantom sign-outs.
const CDN_ASSETS = [
  'https://www.gstatic.com/firebasejs/10.12.5/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore-compat.js'
];
const AUDIO_DIR = '/dark_ambient_loops/';
const CDN_PREFIX = 'https://www.gstatic.com/firebasejs/';

self.addEventListener('install', event => {
  // Cache each asset on its own rather than with addAll(). addAll() rejects the
  // WHOLE install if a single file 404s, so one stale entry in the list above
  // (./pomodoro.html, which no longer exists) silently stopped the service
  // worker from ever installing - and with it, offline support. Now a missing
  // or renamed wallpaper costs only that one file.
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.all(ASSETS.concat(CDN_ASSETS).map(asset =>
        cache.add(asset).catch(() => {
          // Not fatal: the fetch handler will cache it on first real use.
        })
      ))
    ).then(() => self.skipWaiting())
  );
});

// Tapping a cheer notification must land you in the app, not on a blank tab.
// If the app is already open somewhere, focus that window rather than opening
// a second copy of a timer that is possibly mid-session.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    }).catch(() => {})
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  // Never touch cross-origin requests (Firebase Auth, Firestore, Google APIs,
  // etc). Letting the service worker intercept these was causing background
  // auth/token/Firestore calls to sometimes get served stale cached HTML
  // instead of a real network response, which looked like random sign-outs.
  // The pinned Firebase SDK files are the one cross-origin exception, and
  // they are cache-first: a version-stamped URL never changes, and having
  // them offline is the difference between the app knowing it is signed in
  // and asking for a sign-in it cannot complete.
  if (event.request.url.startsWith(CDN_PREFIX)) {
    event.respondWith(
      caches.match(event.request).then(cached => {
        if (cached) return cached;
        return fetch(event.request).then(response => {
          cachePut(event.request, response);
          return response;
        });
      })
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  const isNavigation = event.request.mode === 'navigate' ||
    (event.request.destination === '' && url.pathname.endsWith('.html'));

  if (isNavigation) {
    // Network-first for the app shell itself. A stale cache-first policy here
    // means every code fix (like this one) silently never reaches anyone who
    // already has the app installed/cached - they'd keep re-running whatever
    // buggy version they first loaded, indefinitely, with no way to tell.
    // Always try the network first so fixes land on next load; only fall back
    // to the cached copy if the network request actually fails (offline).
    event.respondWith(
      fetch(event.request)
        .then(response => {
          // A 404 or a portal page must never become the offline shell. If the
          // network answered with something unusable, serve the last good copy
          // instead of storing the bad one.
          if (!isCacheable(response)) {
            return caches.match(event.request)
              .then(cached => cached || caches.match('./index.html'))
              .then(cached => cached || response);
          }
          cachePut(event.request, response);
          return response;
        })
        .catch(() => caches.match(event.request).then(cached => cached || caches.match('./index.html')))
    );
    return;
  }

  // Sound loops. An <audio> element asks for a byte range and gets a 206
  // partial back, which isCacheable() rightly refuses - so a track was never
  // saved, however often it played. Fetch the whole file instead (a plain URL
  // carries no Range header), keep it, and answer with it; a full 200 is a
  // valid reply to a range request. Keyed by URL so later range requests hit.
  if (url.pathname.includes(AUDIO_DIR)) {
    event.respondWith(
      caches.match(url.href).then(cached => {
        if (cached) return cached;
        return fetch(url.href).then(response => {
          cachePut(url.href, response);
          return response;
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request)
        .then(response => {
          cachePut(event.request, response);
          return response;
        })
        .catch(() => Promise.reject('offline'));
    })
  );
});
