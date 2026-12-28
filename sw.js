var CACHE_NAME = "dolce-notasi-v3";
var ASSETS = [
    "./",
    "./index.html",
    "./style.css",
    "./app.js",
    "./manual.html",
    "./manifest.json",
    "./icons/icon-192.png",
    "./icons/icon-512.png",
    "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap",
    "https://cdn.jsdelivr.net/npm/vexflow@3.0.9/releases/vexflow-min.js",
    "https://cdn.jsdelivr.net/npm/tone@14.7.77/build/Tone.js"
];

self.addEventListener("install", function (e) {
    e.waitUntil(
        caches.open(CACHE_NAME).then(function (cache) {
            return cache.addAll(ASSETS);
        })
    );
    self.skipWaiting();
});

self.addEventListener("activate", function (e) {
    e.waitUntil(
        caches.keys().then(function (names) {
            return Promise.all(
                names.filter(function (n) { return n !== CACHE_NAME; })
                     .map(function (n) { return caches.delete(n); })
            );
        })
    );
    self.clients.claim();
});

self.addEventListener("fetch", function (e) {
    if (e.request.url.indexOf("cdn.jsdelivr.net") !== -1 || e.request.url.indexOf("fonts.googleapis.com") !== -1) {
        e.respondWith(
            caches.match(e.request).then(function (cached) {
                return cached || fetch(e.request).then(function (resp) {
                    if (resp && resp.status === 200) {
                        var clone = resp.clone();
                        caches.open(CACHE_NAME).then(function (cache) {
                            cache.put(e.request, clone);
                        });
                    }
                    return resp;
                });
            }).catch(function () {
                return caches.match(e.request);
            })
        );
    } else {
        e.respondWith(
            fetch(e.request).then(function (resp) {
                if (resp && resp.status === 200) {
                    var clone = resp.clone();
                    caches.open(CACHE_NAME).then(function (cache) {
                        cache.put(e.request, clone);
                    });
                }
                return resp;
            }).catch(function () {
                return caches.match(e.request).then(function (cached) {
                    return cached || (e.request.destination === "document" ? caches.match("./index.html") : undefined);
                });
            })
        );
    }
});
