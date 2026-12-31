/* sw.js — menyimpan berkas tampilan agar aplikasi terbuka seketika.
 * API Apps Script dan data TIDAK pernah disimpan di sini.
 * NAIKKAN VERSI setiap kali berkas frontend berubah. */
var AWALAN = 'cerdascbt-', VER = '1.0.0', VERSI = AWALAN + VER, V = '?v=' + VER;
var INTI = ['./', 'index.html', 'css/app.css' + V, 'css/siswa.css' + V, 'js/config.js' + V, 'js/ikon.js' + V, 'js/responsif.js' + V, 'js/inti.js' + V, 'js/ujian.js' + V, 'js/siswa.js' + V, 'vendor/jsqr.js' + V, 'fonts/fredoka.woff2', 'fonts/nunito.woff2', 'assets/ikon-192.png', 'manifest.webmanifest'];
var PANEL = ['guru.html', 'css/panel.css' + V, 'js/ikon-panel.js' + V, 'js/panel.js' + V, 'js/p-soal.js' + V, 'js/p-ujian.js' + V, 'js/p-data.js' + V, 'js/p-laporan.js' + V, 'js/p-atur.js' + V, 'js/excel.js' + V, 'vendor/qrcode.js' + V, 'fonts/nunito-sans.woff2', 'manifest-guru.webmanifest'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSI).then(function (c) { return c.addAll(INTI).then(function () { c.addAll(PANEL).catch(function () { }); }); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf(AWALAN) === 0 && k !== VERSI; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;                 // API GAS, gambar Drive, YouTube → langsung ke jaringan
  if (req.mode === 'navigate') {                                                      // halaman: jaringan dulu (maks. 2,5 dtk), lalu cadangan
    var nama = /guru\.html$/.test(url.pathname) ? 'guru.html' : 'index.html';
    e.respondWith(new Promise(function (ok) {
      var sudah = false, simpan = function () { return caches.match(nama); }, t = setTimeout(function () { simpan().then(function (h) { if (h && !sudah) { sudah = true; ok(h); } }); }, 2500);
      fetch(req).then(function (r) { clearTimeout(t); if (r.ok) { var k = r.clone(); caches.open(VERSI).then(function (c) { c.put(nama, k); }); } if (!sudah) { sudah = true; ok(r); } }, function () { clearTimeout(t); simpan().then(function (h) { if (!sudah) { sudah = true; ok(h || Response.error()); } }); });
    }));
    return;
  }
  if (/js\/config\.js$/.test(url.pathname)) {                                         // alamat server: selalu yang terbaru, cadangan hanya saat offline
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(function (r) { if (r.ok) { var k = r.clone(); caches.open(VERSI).then(function (c) { c.put(req, k); }); } return r; }).catch(function () { return caches.match(req); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {                               // aset: cache dulu, segarkan di belakang
    var net = fetch(req).then(function (r) { if (r && r.ok) { var k = r.clone(); caches.open(VERSI).then(function (c) { c.put(req, k); }); } return r; }).catch(function () { return hit; });
    return hit || net;
  }));
});
