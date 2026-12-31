/* =====================================================================
 * inti.js — lapisan data bersama: klien API, cache SWR, penggabung
 * permintaan, sesi, format, dan komponen kecil. Halaman tidak pernah
 * memanggil fetch langsung; selalu lewat Q() (baca) atau T() (tulis).
 * ===================================================================== */
(function (W, D) {
  'use strict';
  var CFG = W.CONFIG || {}, U = MR.U, Muat = MR.Muat, E = U.e;
  MR.Pref.awalan = 'cbt_'; MR.logo = 'assets/ikon-192.png';
  MR.UI.ikon = function (n) { return IK({ 'circle-check': 'check_circle', 'circle-x': 'cancel', 'triangle-alert': 'warning' }[n] || 'info'); }; MR.ikonTutup = IK('close');
  MR.UI.kosong = function (judul, sub, aksi, ikon) { return '<div class="kosong"><div class="stiker">' + IK(ikon || 'lightbulb') + '</div><b>' + E(judul || 'Belum ada data') + '</b>' + (sub ? '<p>' + E(sub) + '</p>' : '') + (aksi || '') + '</div>'; };

  /* ---------- penyimpanan aman (bisa ditolak peramban) ---------- */
  var Simpan = { ambil: function (k) { try { return JSON.parse(localStorage.getItem('cbt_' + k)); } catch (e) { return null; } }, taruh: function (k, v) { try { localStorage.setItem('cbt_' + k, JSON.stringify(v)); return true; } catch (e) { return false; } }, buang: function (k) { try { localStorage.removeItem('cbt_' + k); } catch (e) { } } };

  /* ---------- API ---------- */
  function ApiError(code, message, fields, info) { this.code = code || 'SERVER'; this.message = message || 'Terjadi kesalahan.'; this.fields = fields || null; this.info = info || {}; }
  ApiError.prototype = Object.create(Error.prototype);
  function jeda(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  var ULANG = /^(batch|publik\.|sesi\.(simpan|selesai|pastikan|mulai|hasil|pembahasan)|siswa\.(ujian|list|riwayat)|auth\.boot|guru\.list|soal\.(list|ambil)|ujian\.(list|ambil|langsung|pantau|kuras)|kartu\.|esai\.(daftar|nilai)|nilai\.|atur\.ambil|log\.|berkas\.lihat)/;   // aman diulang: hasilnya sama
  var API = {
    token: '', selisih: 0, lastMs: 0, putus: false, saatHabis: null,
    siap: function () { return CFG.GAS_API_URL && !/GANTI|XXXX/.test(CFG.GAS_API_URL); },
    now: function () { return Date.now() + this.selisih; },                                 // jam server
    panggil: function (action, payload, o) {
      o = o || {}; var self = this, p = Object.assign({}, payload || {}), req = { action: action, token: o.token || this.token, payload: p }; if (o.sesudah) p._sesudah = o.sesudah;
      if (!this.siap()) return Promise.reject(new ApiError('KONFIG', 'Aplikasi belum tersambung ke server. Isi alamat /exec di js/config.js.'));
      if (!o.diam) Muat.mulai();
      return this._kirim(req, o, 0).then(function (res) {
        if (!o.diam) Muat.selesai();
        if (res.now) self.selisih = Math.abs(res.now - Date.now() - self.selisih) > 1500 ? res.now - Date.now() : self.selisih;
        if (res.tokenBaru) { self.token = res.tokenBaru; if (W.Sesi) Sesi.token(res.tokenBaru); } self.lastMs = res.ms;
        if (!res.ok) { var er = res.error || {}; if (er.code === 'AUTH_REQUIRED' && self.saatHabis && !o.sendiri) self.saatHabis(er.message); throw new ApiError(er.code, er.message, er.fields, er.info); }
        if (o.tulis && (o.sesudah || !/^auth\./.test(action))) Data.setelahTulis(o.sesudah, res.sesudah);
        return o.lengkap ? res : res.data;
      }, function (er) { if (!o.diam) Muat.selesai(); throw er instanceof ApiError ? er : new ApiError('JARINGAN', 'Tidak dapat terhubung ke server.'); });
    },
    _kirim: function (req, o, coba) {
      var self = this, ctrl = W.AbortController ? new AbortController() : null, batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, o.batasMs || 45000), boleh = ULANG.test(req.action), maks = o.maksUlang == null ? 2 : o.maksUlang;
      return fetch(CFG.GAS_API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(req), redirect: 'follow', signal: ctrl ? ctrl.signal : undefined, keepalive: !!o.tahan })
        .then(function (r) { clearTimeout(batas); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
        .then(function (t) { try { return JSON.parse(t); } catch (e) { throw new Error('bukan JSON'); } })   // GAS penuh sesaat → halaman HTML → diulang
        .then(function (res) { self.putus = false; if (!res.ok && res.error && res.error.code === 'SERVER_BUSY' && coba < 3) return jeda(500 * (coba + 1) + Math.random() * 500).then(function () { return self._kirim(req, o, coba + 1); }); return res; },
          function (er) { clearTimeout(batas); if (boleh && coba < maks) return jeda(600 * (coba + 1) + Math.random() * 400).then(function () { return self._kirim(req, o, coba + 1); }); self.putus = true; throw new ApiError('JARINGAN', er && er.name === 'AbortError' ? 'Server lama merespons. Coba lagi.' : 'Tidak dapat terhubung ke server. Periksa internet Anda.'); });
    },
    hangatkan: function () { try { var t = +sessionStorage.getItem('cbt_h') || 0; if (!this.siap() || Date.now() - t < 240000) return; sessionStorage.setItem('cbt_h', Date.now()); fetch(CFG.GAS_API_URL + '?w=1', { mode: 'no-cors' }).catch(function () { }); } catch (e) { } }
  };

  /* ---------- Data: cache seketika + segarkan di latar + gabung per tik ---------- */
  function hash(d) { var s = JSON.stringify(d) || '', h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h; }
  var Data = {
    c: {}, jalan: {}, epoch: 0, antre: null, SEGAR: 30000, uid: 'x', dipakai: {},
    k: function (a, p) { return a + '|' + JSON.stringify(p || {}); },
    intip: function (a, p) { var e = this.c[this.k(a, p)]; return e ? e.d : null; },
    ambil: function (a, p, o) {
      o = o || {}; var k = this.k(a, p), e = this.c[k]; this.dipakai[k] = 1;
      if (e && !o.paksa && !e.tulis) { if (e.basi || Date.now() - e.t > (o.ttl == null ? this.SEGAR : o.ttl)) this._net(a, p, k, true); return Promise.resolve(e.d); }
      return this._net(a, p, k, false, o.paksa);
    },
    _net: function (a, p, k, latar, paksa) {
      var self = this, ep = this.epoch; if (this.jalan[k] && !paksa) return this.jalan[k];
      var pr = new Promise(function (ok, gagal) { if (!self.antre) { self.antre = []; setTimeout(function () { self._kirim(); }, 0); } self.antre.push({ a: a, p: paksa ? Object.assign({ _fresh: true }, p) : p, ok: ok, gagal: gagal, diam: latar }); })
        .then(function (d) { delete self.jalan[k]; if (ep !== self.epoch && latar) return d; var lama = self.c[k], h = hash(d); self.c[k] = { d: d, t: Date.now(), h: h }; self.simpan(); if (latar && lama && lama.h !== h && self.dipakai[k]) MR.Router.segarkanDiam(); return d; }, function (er) { delete self.jalan[k]; if (latar) return null; throw er; });
      this.jalan[k] = pr; return pr;
    },
    _kirim: function () {
      var q = this.antre; this.antre = null;
      while (q && q.length) (function (paket) {
        if (paket.length === 1) { var j = paket[0]; API.panggil(j.a, j.p, { diam: j.diam }).then(j.ok, j.gagal); return; }
        API.panggil('batch', { calls: paket.map(function (j) { return { action: j.a, payload: j.p }; }) }, { diam: paket.every(function (j) { return j.diam; }) }).then(function (h) {
          paket.forEach(function (j, i) { var r = h[i] || {}; if (r.tokenBaru) { API.token = r.tokenBaru; Sesi.token(r.tokenBaru); } if (r.ok) return j.ok(r.data); var er = r.error || {}; if (er.code === 'AUTH_REQUIRED' && API.saatHabis) API.saatHabis(er.message); j.gagal(new ApiError(er.code, er.message)); });
        }, function (er) { paket.forEach(function (j) { j.gagal(er); }); });
      })(q.splice(0, 10));
    },
    setelahTulis: function (minta, hasil) { this.epoch++; var c = this.c, self = this; Object.keys(c).forEach(function (k) { if (/^[a-z]+\.ambil|^nilai\.|^esai\.|^kartu\./.test(k)) delete c[k]; else c[k].basi = true; }); (hasil || []).forEach(function (r, i) { var q = minta && minta[i]; if (r && r.ok && q) self.taruh(q[0], q[1], r.data); }); this.simpan(); },
    taruh: function (a, p, d) { this.c[this.k(a, p)] = { d: d, t: Date.now(), h: hash(d) }; },
    ubah: function (a, p, fn) { var e = this.c[this.k(a, p)]; if (!e) return; e.d = fn(JSON.parse(JSON.stringify(e.d))) || e.d; e.h = hash(e.d); },
    prefetch: function (daftar, segera) { var self = this, f = function () { daftar.forEach(function (x) { var k = self.k(x[0], x[1]); if (!self.c[k] && !self.jalan[k]) self._net(x[0], x[1] || {}, k, true); }); }; if (segera) f(); else if (W.requestIdleCallback) requestIdleCallback(f, { timeout: 2500 }); else setTimeout(f, 700); },
    simpan: U.debounce(function () { try { var o = {}; Object.keys(Data.c).sort(function (a, b) { return Data.c[b].t - Data.c[a].t; }).slice(0, 30).forEach(function (k) { o[k] = Data.c[k]; }); sessionStorage.setItem('cbt_swr_' + Data.uid, JSON.stringify(o)); } catch (e) { } }, 1000),
    pulihkan: function () { try { var o = JSON.parse(sessionStorage.getItem('cbt_swr_' + this.uid) || '{}'); Object.keys(o).forEach(function (k) { o[k].basi = true; Data.c[k] = o[k]; }); } catch (e) { } },
    kosongkan: function () { this.c = {}; this.jalan = {}; this.epoch++; this.dipakai = {}; try { sessionStorage.removeItem('cbt_swr_' + this.uid); } catch (e) { } }
  };
  function Q(a, p, o) { return Data.ambil(a, p, o); }
  function T(a, p, o) { return API.panggil(a, p, Object.assign({ tulis: true }, o || {})); }
  /* TULIS OPTIMISTIS: layar berubah seketika, server menyusul di latar. Gagal → dikembalikan + pesan. */
  function Kilat(aksi, payload, o) {
    var foto = o.ubah.map(function (u) { var k = Data.k(u[0], u[1]), e = Data.c[k]; return [k, e ? { d: e.d, t: e.t, h: e.h } : null]; });
    o.ubah.forEach(function (u) { Data.ubah(u[0], u[1], u[2]); }); if (o.gambar !== false) MR.Router.tampilkan({ diam: true });
    return T(aksi, payload, { diam: true, sesudah: o.ubah.map(function (u) { return [u[0], u[1] || {}]; }).concat(o.ikut || []) }).then(function (r) { MR.Router.segarkanDiam(); return r; }, function (er) { foto.forEach(function (f) { if (f[1]) Data.c[f[0]] = f[1]; }); MR.Router.segarkanDiam(); MR.UI.toast(er.message, 'bahaya', { judul: o.gagal || 'Belum tersimpan', durasi: 7000 }); throw er; });
  }

  /* ---------- Format ---------- */
  var BLN = 'Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(' '), HARI = 'Minggu Senin Selasa Rabu Kamis Jumat Sabtu'.split(' ');
  var F = {
    zona: 7,
    tgl: function (s, pendek) { var m = String(s || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? +m[3] + ' ' + (pendek ? BLN[m[2] - 1].slice(0, 3) : BLN[m[2] - 1]) + ' ' + m[1] : '-'; },
    hari: function (s) { var m = String(s || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? HARI[new Date(Date.UTC(m[1], m[2] - 1, m[3])).getUTCDay()] + ', ' + F.tgl(s) : '-'; },
    iso: function (ms) { return new Date((ms || API.now()) + F.zona * 3600000).toISOString().slice(0, 19).replace('T', ' '); }, jam: function (ms) { return F.iso(ms).slice(11, 16).replace(':', '.'); }, hariIni: function () { return F.iso().slice(0, 10); },
    sisa: function (ms) { var s = Math.max(0, Math.floor(ms / 1000)), j = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), d = s % 60; return (j ? j + ':' : '') + (m < 10 ? '0' : '') + m + ':' + (d < 10 ? '0' : '') + d; },
    angka: function (n) { return n == null ? '–' : String(Math.round(n * 10) / 10).replace('.', ','); },
    inisial: function (n) { var p = String(n || '?').replace(/,.*$/, '').replace(/^(h|hj|bpk|ibu|pak|bu)\.?\s+/i, '').trim().split(/\s+/); return (p[0].charAt(0) + (p[1] ? p[1].charAt(0) : '')).toUpperCase(); },
    warna: function (n) { var h = 0; String(n).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) % 997; }); return 'c' + h % 5; },
    avatar: function (n) { return '<span class="avatar ' + F.warna(n) + '" aria-hidden="true">' + E(F.inisial(n)) + '</span>'; },
    /* teks soal: baris baru, ^pangkat, dan pecahan 3/4 tetap terbaca */
    soal: function (t) { return E(t).replace(/\n/g, '<br>'); }
  };
  F.mapelIkon = function (m) { m = String(m).toLowerCase(); return /matemat|hitung/.test(m) ? 'calculate' : /ipa|sains|alam/.test(m) ? 'science' : /inggris|arab|jawa|daerah/.test(m) ? 'language' : /pancasila|ppkn|ips|sosial/.test(m) ? 'public' : /agama|pai|fikih|quran|akidah/.test(m) ? 'mosque' : /pjok|jasmani|olahraga/.test(m) ? 'sports_soccer' : /seni|prakarya/.test(m) ? 'palette' : /informatika|tik|komputer/.test(m) ? 'computer' : 'menu_book'; };

  /* ---------- Media Drive/YouTube ---------- */
  var b64 = {};
  var Media = {
    url: function (m, lebar) { return 'https://lh3.googleusercontent.com/d/' + String(m).split(':')[1] + '=w' + (lebar || 1200); },
    gambar: function (m, alt, kls) { return /^data:/.test(m) ? '<img class="' + (kls || '') + '" src="' + E(m) + '" alt="' + E(alt || '') + '">' : '<img class="' + (kls || '') + '" data-media="' + E(String(m).split(':')[1]) + '" src="' + E(b64[m] || Media.url(m)) + '" alt="' + E(alt || '') + '" referrerpolicy="no-referrer">'; },
    html: function (m) {
      m = String(m || ''); var id = m.split(':')[1]; if (/^(gambar:|data:)/.test(m)) return Media.gambar(m, 'Gambar soal');
      if (m.indexOf('youtube:') === 0) return '<iframe src="https://www.youtube-nocookie.com/embed/' + E(id) + '?rel=0&playsinline=1&fs=0&disablekb=1&iv_load_policy=3" title="Video soal" allow="accelerometer; encrypted-media; gyroscope" loading="lazy" referrerpolicy="strict-origin-when-cross-origin"></iframe>';
      if (m.indexOf('drive:') === 0) return '<iframe src="https://drive.google.com/file/d/' + E(id) + '/preview" title="Video soal" loading="lazy"></iframe>'; return '';
    },
    siapkan: function (daftar) { daftar.forEach(function (m) { if (/^gambar:/.test(m)) { var i = new Image(); i.referrerPolicy = 'no-referrer'; i.src = Media.url(m); } }); }
  };
  /* gambar Drive ditolak kebijakan domain → minta lewat API, sekali per gambar */
  D.addEventListener('error', function (e) { var t = e.target; if (!t || t.tagName !== 'IMG' || !t.dataset.media || t.dataset.coba) return; t.dataset.coba = 1; API.panggil('berkas.lihat', { id: t.dataset.media }, { diam: true, sendiri: true }).then(function (r) { b64['gambar:' + t.dataset.media] = r.data; t.src = r.data; }).catch(function () { t.alt = 'Gambar tidak bisa dimuat'; }); }, true);

  /* ---------- Warna utama sekolah ---------- */
  var WARNA = { coral: ['Merah Coral', '#F4513B', '#D63C28', '#FFDAD4'], hijau: ['Hijau Daun', '#1F9D55', '#177A41', '#CFF3D8'], ungu: ['Ungu', '#7C4DFF', '#5E35D6', '#E4DAFF'], toska: ['Toska', '#0E8F9B', '#0B7580', '#CDF1F4'], jingga: ['Jingga', '#E8640C', '#B84E06', '#FFE0C9'], magenta: ['Magenta', '#D93A78', '#B72A60', '#FFD6E5'] };
  function pakaiWarna(k) { var w = WARNA[k] || WARNA.coral, s = D.documentElement.style; s.setProperty('--utama', w[1]); s.setProperty('--utama-tua', w[2]); s.setProperty('--utama-muda', w[3]); }

  /* ---------- Muat pustaka hanya saat dibutuhkan ---------- */
  var skrip = {}; function muatSkrip(u) { return skrip[u] || (skrip[u] = new Promise(function (ok, no) { var s = D.createElement('script'); s.src = u + '?v=' + (W.VERSI || '1'); s.onload = ok; s.onerror = function () { delete skrip[u]; no(new Error('Komponen gagal dimuat. Periksa internet.')); }; D.head.appendChild(s); })); }
  /* ---------- Pasang di HP ---------- */
  var tawaran = null; W.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); tawaran = e; MR.qsa('[data-pasang]').forEach(function (b) { b.hidden = false; }); });
  D.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-pasang]'); if (!b || !tawaran) return; tawaran.prompt(); tawaran.userChoice.then(function () { tawaran = null; b.hidden = true; }); });

  W.API = API; W.ApiError = ApiError; W.Data = Data; W.Q = Q; W.T = T; W.Kilat = Kilat; W.F = F; W.E = E; W.Simpan = Simpan; W.Media = Media; W.WARNA = WARNA; W.pakaiWarna = pakaiWarna; W.muatSkrip = muatSkrip; W.jeda = jeda; W.bisaPasang = function () { return !!tawaran; };
  W.bunyiTekan = function () { try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { } };
})(window, document);
