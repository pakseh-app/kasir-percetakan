/* PSkasir service worker — offline + auto update.
   Naikkan VERSION setiap rilis supaya browser mendeteksi update. */
var VERSION = "2027.01.02-1";
var CACHE = "pskasir-" + VERSION;
var RUNTIME = "pskasir-runtime-" + VERSION;
var SHELL = ["./", "./index.html", "./manifest.webmanifest",
             "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", function (event) {
  /* Unduh app shell versi baru di latar. TIDAK skipWaiting sendiri:
     halaman lama tetap jalan sampai pengguna menekan Terapkan update. */
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL.map(function (u) {
        return new Request(u, { cache: "reload" });
      }));
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key.indexOf("pskasir-") === 0 && key !== CACHE && key !== RUNTIME)
          return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.pathname.indexOf("__pskasir_ping") >= 0) return; /* deteksi online */

  /* Navigasi: online ambil yang terbaru (sekalian perbarui cache),
     offline pakai salinan tersimpan. */
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) {
          cache.put("./index.html", copy);
        });
        return res;
      }).catch(function () {
        return caches.match("./index.html", { ignoreSearch: true });
      })
    );
    return;
  }

  /* File aplikasi sendiri: cache dulu, perbarui di latar. */
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then(function (hit) {
        var net = fetch(req).then(function (res) {
          if (res && res.ok) {
            var copy = res.clone();
            caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
          }
          return res;
        }).catch(function () { return hit; });
        return hit || net;
      })
    );
    return;
  }

  /* Font Google dll: simpan sesudah pertama kali termuat, offline tetap ada. */
  event.respondWith(
    caches.open(RUNTIME).then(function (cache) {
      return cache.match(req).then(function (hit) {
        var net = fetch(req).then(function (res) {
          if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
          return res;
        }).catch(function () { return hit; });
        return hit || net;
      });
    })
  );
});
