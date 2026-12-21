var CACHE = 'pichak-shell-v3';
var SHELL = [
  '/',
  '/manifest.webmanifest',
  '/static/vendor/zxing-reader.min.js?v=1',
  '/static/vendor/zxing_reader.wasm',
  '/static/vendor/html5-qrcode.min.js?v=4',
  '/static/icon-192.png',
  '/static/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(
        SHELL.map(function (url) {
          return cache.add(url).catch(function () {});
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  var url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.indexOf('/api/') === 0) return;
  e.respondWith(
    fetch(req).then(function (res) {
      if (res.ok && (req.mode === 'navigate' || SHELL.indexOf(url.pathname + url.search) !== -1)) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) {
          cache.put(req.mode === 'navigate' ? '/' : req, copy);
        });
      }
      return res;
    }).catch(function () {
      return caches.match(req.mode === 'navigate' ? '/' : req).then(function (hit) {
        return hit || new Response('اتصال اینترنت برقرار نیست؛ دوباره تلاش کنید.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      });
    })
  );
});
