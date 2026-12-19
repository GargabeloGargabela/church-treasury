const CACHE_NAME = 'church-treasury-v6';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './styles/app.css',
  './src/config/firebase-config.js',
  './src/state/store.js',
  './src/services/permissions.js',
  './src/app/constants.js',
  './src/app/helpers.js',
  './src/app/state.js',
  './src/app/access.js',
  './src/app/selectors.js',
  './src/app/ui-common.js',
  './src/app/render/core.js',
  './src/app/render/dashboard.js',
  './src/app/render/lists.js',
  './src/app/render/admin.js',
  './src/app/export.js',
  './src/app/firebase.js',
  './src/app/events/setup.js',
  './src/app/events/navigation.js',
  './src/app/events/modals.js',
  './src/app/events/owner.js',
  './src/app/events/trash.js',
  './src/app/events/services.js',
  './src/app/events/entries.js',
  './src/app/events/actions.js',
  './src/app/events/table-actions.js',
  './src/app/events/reports.js',
  './src/app/events/backup.js',
  './src/app/main.js',
  './src/app/pwa.js',
  'https://cdn.tailwindcss.com/3.4.17',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js'
];

const BYPASS_HOSTS = [
  'firestore.googleapis.com',
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firebaseinstallations.googleapis.com',
  'script.google.com',
  'script.googleusercontent.com'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.allSettled(CORE_ASSETS.map(url => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);

  // Never intercept or cache Firestore, Firebase Auth, or Google Apps Script API calls
  if (BYPASS_HOSTS.some(h => reqUrl.hostname === h || reqUrl.hostname.endsWith('.' + h))) {
    return;
  }

  const isSameOrigin = reqUrl.origin === self.location.origin;

  // Network-First for same-origin app shell (HTML, JS, CSS)
  if (isSameOrigin || event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then(resp => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          }
          return resp;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Stale-While-Revalidate for external CDN libraries
  event.respondWith(
    caches.match(event.request).then(cached => {
      const fetchPromise = fetch(event.request)
        .then(resp => {
          if (resp && (resp.status === 200 || resp.type === 'opaque')) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          }
          return resp;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
