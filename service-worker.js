// Two separate caches, bumped independently — same pattern as the other apps.
var CORE_CACHE = "kids-clock-core-v1";
var ASSET_CACHE = "kids-clock-assets-v1";

var CORE_ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./manifest.json"
];

var STATIC_ASSETS = [
  "./icons/icon-120.png",
  "./icons/icon-152.png",
  "./icons/icon-167.png",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

var CORE_FILENAMES = ["index.html", "style.css", "app.js", "manifest.json"];

function isCoreFile(url) {
  if (url.pathname.endsWith("/")) return true;
  for (var i = 0; i < CORE_FILENAMES.length; i++) {
    if (url.pathname.endsWith("/" + CORE_FILENAMES[i])) return true;
  }
  return false;
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    Promise.all([
      caches.open(CORE_CACHE).then(function (cache) { return cache.addAll(CORE_ASSETS); }),
      caches.open(ASSET_CACHE).then(function (cache) { return cache.addAll(STATIC_ASSETS); })
    ])
  );
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  var keep = [CORE_CACHE, ASSET_CACHE];
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (key) { return keep.indexOf(key) === -1; })
            .map(function (key) { return caches.delete(key); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;

  var url = new URL(event.request.url);
  var isNavigation = event.request.mode === "navigate";

  if (isNavigation || isCoreFile(url)) {
    event.respondWith(
      fetch(event.request)
        .then(function (response) {
          if (response && response.status === 200) {
            var copy = response.clone();
            caches.open(CORE_CACHE).then(function (cache) { cache.put(event.request, copy); });
          }
          return response;
        })
        .catch(function () {
          return caches.match(event.request, { cacheName: CORE_CACHE }).then(function (cached) {
            return cached || caches.match("./index.html", { cacheName: CORE_CACHE });
          });
        })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request, { cacheName: ASSET_CACHE }).then(function (cached) {
      return cached || fetch(event.request).then(function (response) {
        if (response && response.status === 200) {
          var copy = response.clone();
          caches.open(ASSET_CACHE).then(function (cache) { cache.put(event.request, copy); });
        }
        return response;
      });
    })
  );
});
