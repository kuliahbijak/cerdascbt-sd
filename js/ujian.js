/* =====================================================================
 * ujian.js — mesin pengerjaan soal di perangkat siswa.
 * Pindah nomor & menjawab = 0 panggilan server. Jawaban ditulis ke
 * perangkat seketika, lalu dikirim berkelompok tiap ±10 detik. Bila sinyal
 * putus atau HP mati, siswa lanjut dari nomor terakhir dengan waktu server.
 * ===================================================================== */
(function (W, D) {
  'use strict';
  var qs = MR.qs, qsa = MR.qsa, X = null, app, me, token, tSimpan = null, tJam = null, kunciLayar = null, bicara = false;
  var KIRIM_MS = 9000, DETAK_MS = 30000;
  var TIPE = { TEKS: 'Pilihan Ganda', GAMBAR: 'Pilihan Ganda', VIDEO: 'Soal Video', PGK: 'Pilihan Ganda Kompleks', BENAR_SALAH: 'Benar / Salah', MENJODOHKAN: 'Menjodohkan', ISIAN: 'Isian Singkat', ESAI: 'Esai' }, WARNA_JODOH = ['#1C7436', '#1E5FD8', '#D63C28', '#8B3FD9', '#B87800', '#0B7580', '#C2316B', '#444'];
  function kosong(a) { return a == null || a === '' || (typeof a === 'object' && !Object.keys(a).length) || (typeof a === 'string' && !a.trim()); }
  function kunciSimpan(u) { return 'uj_' + me.id + '_' + (u || X.u.id); }

  /* ---------- Simpan di perangkat ---------- */
  function simpanLokal() { if (X) Simpan.taruh(kunciSimpan(), { t: Date.now(), u: X.u, soal: X.soal, mulai: X.mulai, batas: X.batas, bukti: X.bukti, jw: X.jw, rg: X.rg, i: X.i, lg: X.lg, buka: X.buka, sls: X.sls, kotor: X.kotor }); }
  var simpanNanti = MR.U.debounce(simpanLokal, 250);
  function berubah() { X.kotor = true; simpanNanti(); jadwal(); }

  /* ---------- Buka / pulihkan ---------- */
  function buka(r, siswa, tk) {
    me = siswa; token = tk; app = qs('#app'); var lokal = Simpan.ambil('uj_' + me.id + '_' + r.u.id), jw = r.jw || {}, sama = lokal && lokal.mulai === r.mulai;
    X = { u: r.u, soal: r.soal, mulai: r.mulai, batas: r.batas, bukti: r.bukti, jw: jw, rg: r.rg || [], i: Math.min(r.soal.length, Math.max(1, r.no || 1)) - 1, lg: r.lg || [], buka: r.buka || 0, kotor: false, sls: 0 };
    if (sama && (lokal.kotor || Object.keys(lokal.jw).length >= Object.keys(jw).length)) { X.jw = lokal.jw; X.rg = lokal.rg; X.i = Math.min(lokal.i, r.soal.length - 1); if (lokal.lg.length > X.lg.length) X.lg = lokal.lg; X.kotor = true; }   // jawaban di perangkat lebih baru
    simpanLokal(); tampil();
  }
  function pulihkan(siswa, tk) {                                                      // aplikasi dibuka lagi (HP mati / halaman dimuat ulang)
    me = siswa; token = tk; app = qs('#app'); var l = null; try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf('cbt_uj_' + me.id + '_') === 0) { var x = JSON.parse(localStorage.getItem(k)); if (x && x.soal && (!l || x.t > l.t)) l = x; } }); } catch (e) { }
    if (!l) return false; if (Date.now() - l.t > 12 * 3600000) { Simpan.buang('uj_' + me.id + '_' + l.u.id); return false; }
    X = { u: l.u, soal: l.soal, mulai: l.mulai, batas: l.batas, bukti: l.bukti, jw: l.jw, rg: l.rg, i: l.i, lg: l.lg, buka: l.buka || 0, kotor: true, sls: l.sls || 0 };
    if (X.sls) { layarKirim(); kumpulkan(); return true; } tampil(); jadwal(300); return true;
  }
  function tampil() {
    pasang(); var rapat = X.soal.length > 34;
    app.innerHTML = '<div class="ujian' + (X.u.salin ? ' salin' : '') + '"><header class="kepala-biru"><div class="dalam"><span class="nomor" id="nomor"></span><div class="tumbuh judul-ujian"><b class="potong-2">' + E(X.u.nama) + '</b></div><span class="jam" id="jam" role="timer">' + IK('timer') + '<span>--:--</span></span></div></header>' +
      '<div class="kemajuan"><div class="dalam"><div class="baris antara"><span class="tebal" id="posisi"></span><button class="btn btn-peta" data-u="peta">' + IK('apps') + '<span id="terjawab"></span></button></div><div class="ruas' + (rapat ? ' rapat' : '') + '" id="ruas" aria-hidden="true">' + X.soal.map(function () { return '<i></i>'; }).join('') + '</div></div></div>' +
      '<div class="isi-soal" id="soal"></div><nav class="nav-soal"><div><button class="btn sblm" data-u="sblm">' + IK('arrow_back') + 'Sebelumnya</button><button class="btn kuning" data-u="ragu" aria-pressed="false">' + IK('flag') + 'Ragu-ragu</button><button class="btn primer" data-u="lnjt" id="lnjt"></button></div></nav></div>';
    Media.siapkan(X.soal.map(function (s) { return s.media; })); gambar(); jam(); clearInterval(tJam); tJam = setInterval(jam, 1000);
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (k) { kunciLayar = k; }).catch(function () { }); } catch (e) { }     // layar tidak mati sendiri
    if (terkunci()) layarTerkunci(); else if (X.u.fs && bisaPenuh() && !D.fullscreenElement && !D.webkitFullscreenElement) layarLanjut();
  }

  /* ---------- Gambar soal ---------- */
  function warnaRuas() { var n = 0; qsa('#ruas i').forEach(function (e, i) { var s = X.soal[i], a = !kosong(X.jw[s.id]); if (a) n++; e.className = i === X.i ? 'kini' : X.rg.indexOf(s.id) >= 0 ? 'ragu' : a ? 'jawab' : ''; }); qs('#terjawab').textContent = 'Peta Soal · ' + n + '/' + X.soal.length; }
  function gambar() {
    diamkan(); var s = X.soal[X.i], ragu = X.rg.indexOf(s.id) >= 0, akhir = X.i === X.soal.length - 1; qs('#nomor').textContent = X.i + 1; qs('#posisi').textContent = 'Soal ' + (X.i + 1) + ' dari ' + X.soal.length;
    qs('#soal').innerHTML = '<section class="kartu kotak-soal pudar"><div class="baris antara"><span class="lencana w-biru">' + TIPE[s.tipe] + '</span>' + (X.u.tts && W.speechSynthesis ? '<button class="btn btn-suara" data-u="suara" aria-label="Bacakan soal">' + IK('volume_up') + '</button>' : '') + '</div>' + (s.media ? '<div class="media">' + Media.html(s.media) + '</div>' : '') + (s.tipe === 'PGK' ? '<div style="margin-top:14px"><span class="lencana w-kuningt">' + IK('check_circle') + 'Pilih lebih dari satu ya!</span></div>' : '') + '<div class="teks-soal">' + F.soal(s.teks) + '</div></section><div class="pudar" id="jawab">' + htmlJawab(s) + '</div>';
    qs('[data-u=sblm]').disabled = X.i === 0; var r = qs('[data-u=ragu]'); r.classList.toggle('aktif', ragu); r.setAttribute('aria-pressed', ragu); qs('#lnjt').innerHTML = akhir ? IK('task_alt') + 'Selesai' : IK('arrow_forward') + 'Selanjutnya'; qs('#lnjt').className = 'btn ' + (akhir ? 'hijau' : 'primer');
    warnaRuas(); W.scrollTo(0, 0); if (s.tipe === 'MENJODOHKAN') { garis(); setTimeout(garis, 320); }
  }
  function htmlJawab(s) {
    var a = X.jw[s.id];
    if (s.tipe === 'BENAR_SALAH') return '<div class="bs' + (a ? ' ada' : '') + '" role="radiogroup"><button class="btn b' + (a === 'B' ? ' dipilih' : '') + '" role="radio" aria-checked="' + (a === 'B') + '" data-u="bs" data-v="B">' + IK('check_circle') + 'BENAR</button><button class="btn s' + (a === 'S' ? ' dipilih' : '') + '" role="radio" aria-checked="' + (a === 'S') + '" data-u="bs" data-v="S">' + IK('cancel') + 'SALAH</button></div>';
    if (s.tipe === 'ISIAN') return '<div class="isian fld"><label for="inIsi" class="tebal" style="font-size:18px">Tulis jawabanmu di sini</label><input class="inp" id="inIsi" data-ketik maxlength="200" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" value="' + E(a || '') + '"></div>';
    if (s.tipe === 'ESAI') return '<div class="esai"><textarea class="inp" data-ketik maxlength="1500" placeholder="Tulis jawabanmu di sini…" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="Jawaban esai">' + E(a || '') + '</textarea><span class="lencana w-krem" id="kata">' + kata(a) + ' kata</span></div>';
    if (s.tipe === 'MENJODOHKAN') return '<div class="jodoh" id="jodoh"><div class="kiri">' + s.kiri.map(function (k) { return '<button class="btn" data-u="kiri" data-i="' + k.i + '">' + E(k.t) + '</button>'; }).join('') + '</div><div class="kanan">' + s.kanan.map(function (k) { return '<button class="btn" data-u="kanan" data-i="' + k.i + '">' + E(k.t) + '</button>'; }).join('') + '</div><svg aria-hidden="true"></svg></div><p class="tengah tebal" style="margin-top:16px">Ketuk kotak kiri, lalu ketuk pasangannya di kanan 😊</p>';
    var banyak = s.tipe === 'PGK', pendek = s.opsi.every(function (o) { return o.t.length < 34; }) && s.opsi.length === 4;
    return '<div class="opsi' + (pendek ? ' dua' : '') + '" role="' + (banyak ? 'group' : 'radiogroup') + '">' + s.opsi.map(function (o, i) { var p = banyak ? (a || []).indexOf(o.i) >= 0 : a === o.i; return '<button class="btn' + (p ? ' dipilih' : '') + '" role="' + (banyak ? 'checkbox' : 'radio') + '" aria-checked="' + p + '" data-u="' + (banyak ? 'cek' : 'pilih') + '" data-v="' + o.i + '">' + (banyak ? '<span class="kotak-cek">' + IK('check') + '</span>' : '<span class="hrf">' + 'ABCDEF'[i] + '</span>') + '<span>' + E(o.t) + '</span>' + (banyak ? '' : IK('check_circle', 'sudah')) + '</button>'; }).join('') + '</div>';
  }
  function kata(t) { return String(t || '').trim() ? String(t).trim().split(/\s+/).length : 0; }
  function setJawab(v) { var s = X.soal[X.i]; if (kosong(v)) delete X.jw[s.id]; else X.jw[s.id] = v; warnaRuas(); berubah(); }
  function pindah(i) { X.i = Math.max(0, Math.min(X.soal.length - 1, i)); gambar(); simpanNanti(); }

  /* ---------- Menjodohkan: ketuk-ketuk atau tarik garis ---------- */
  var kiriPilih = null, tarik = null;
  function garis(ujung) {
    var j = qs('#jodoh'); if (!j) return; var b = j.getBoundingClientRect(), s = X.soal[X.i], a = X.jw[s.id] || {}, p = '', titik = function (e, kanan) { var r = e.getBoundingClientRect(); return [(kanan ? r.left - 4 : r.right + 4) - b.left, r.top + r.height / 2 - b.top]; };
    qsa('.btn', j).forEach(function (e) { e.style.removeProperty('--w2'); });
    s.kiri.forEach(function (k, n) { var v = a[k.i]; if (!v) return; var e1 = qs('.kiri [data-i="' + k.i + '"]', j), e2 = qs('.kanan [data-i="' + v + '"]', j); if (!e1 || !e2) return; var w = WARNA_JODOH[n % 8], x = titik(e1), y = titik(e2, 1), m = (x[0] + y[0]) / 2; e1.style.setProperty('--w2', w); e2.style.setProperty('--w2', w); p += '<path stroke="' + w + '" d="M' + x + 'C' + m + ',' + x[1] + ' ' + m + ',' + y[1] + ' ' + y + '"/>'; });
    if (ujung) { var t = titik(ujung.el); p += '<path stroke="#111" stroke-dasharray="2 14" d="M' + t + 'L' + (ujung.x - b.left) + ',' + (ujung.y - b.top) + '"/>'; } qs('svg', j).innerHTML = p;
  }
  function sambung(kiri, kanan) { var s = X.soal[X.i], a = Object.assign({}, X.jw[s.id] || {}); if (s.kanan.length >= s.kiri.length) Object.keys(a).forEach(function (k) { if (a[k] === kanan) delete a[k]; }); a[kiri] = kanan; kiriPilih = null; qsa('.jodoh .pilih').forEach(function (e) { e.classList.remove('pilih'); }); setJawab(a); garis(); bunyiTekan(); }
  function pilihKiri(t) { var i = t.dataset.i, s = X.soal[X.i], a = Object.assign({}, X.jw[s.id] || {}), sama = kiriPilih === i; qsa('.jodoh .pilih').forEach(function (e) { e.classList.remove('pilih'); }); if (sama) { kiriPilih = null; if (a[i]) { delete a[i]; setJawab(a); garis(); } return; } kiriPilih = i; t.classList.add('pilih'); }
  D.addEventListener('pointerdown', function (e) { if (!X) return; var t = e.target.closest && e.target.closest('.jodoh .kiri .btn'); if (t) tarik = { el: t, x: e.clientX, y: e.clientY, gerak: false }; });
  D.addEventListener('pointermove', function (e) { if (!tarik) return; if (!tarik.gerak && Math.hypot(e.clientX - tarik.x, e.clientY - tarik.y) < 14) return; tarik.gerak = true; garis({ el: tarik.el, x: e.clientX, y: e.clientY }); });
  D.addEventListener('pointerup', function (e) { if (!tarik) return; var t = tarik; tarik = null; if (!t.gerak) return; var k = D.elementFromPoint(e.clientX, e.clientY), r = k && k.closest && k.closest('.jodoh .kanan .btn'); abaikanKlik = Date.now(); if (r) sambung(t.el.dataset.i, r.dataset.i); else garis(); }); D.addEventListener('pointercancel', function () { if (tarik) { tarik = null; garis(); } });
  var abaikanKlik = 0; W.addEventListener('resize', MR.U.debounce(function () { if (X) garis(); }, 120));

  /* ---------- Bacakan soal (suara bawaan perangkat) ---------- */
  function diamkan() { bicara = false; try { W.speechSynthesis && speechSynthesis.cancel(); } catch (e) { } var b = qs('.btn-suara'); if (b) { b.classList.remove('bunyi'); b.innerHTML = IK('volume_up'); } }
  function bacakan() {
    if (bicara) return diamkan(); var s = X.soal[X.i], ing = /inggris/i.test(X.u.mapel), t = [s.teks.replace(/…|\.{3,}|_{2,}/g, ' titik titik ').replace(/ × /g, ' dikali ').replace(/ [:÷] /g, ' dibagi ').replace(/²/g, ' persegi').replace(/³/g, ' kubik')]; if (s.opsi) s.opsi.forEach(function (o, i) { t.push((s.tipe === 'PGK' ? '' : 'Pilihan ' + 'ABCDEF'[i] + '. ') + o.t); }); if (s.kiri) t.push('Kiri: ' + s.kiri.map(function (k) { return k.t; }).join(', '), 'Kanan: ' + s.kanan.map(function (k) { return k.t; }).join(', ')); if (s.tipe === 'BENAR_SALAH') t.push('Benar, atau salah?');
    speechSynthesis.cancel(); bicara = true; var b = qs('.btn-suara'); b.classList.add('bunyi'); b.innerHTML = IK('stop_circle'); var sv = speechSynthesis.getVoices().filter(function (v) { return v.lang.toLowerCase().replace('_', '-').indexOf(ing ? 'en' : 'id') === 0; })[0];
    t.forEach(function (k, i) { var u = new SpeechSynthesisUtterance(k); u.lang = ing ? 'en-US' : 'id-ID'; if (sv) u.voice = sv; u.rate = .88; if (i === t.length - 1) u.onend = diamkan; u.onerror = function (e) { if (e.error !== 'interrupted' && e.error !== 'canceled') diamkan(); }; speechSynthesis.speak(u); });
  }

  /* ---------- Waktu (jam server) ---------- */
  function jam() { if (!X) return; var s = X.batas - API.now(), e = qs('#jam'); if (!e) return; e.lastChild.textContent = F.sisa(s); e.classList.toggle('genting', s < 300000); if (s < 300000 && s > 298500) MR.UI.toast('Waktumu tinggal 5 menit. Tetap tenang ya 😊', 'warn'); if (s <= 0 && !X.sls) selesai(true); }

  /* ---------- Kirim ke server di latar ---------- */
  var mengirim = false, gagalKe = 0;
  function jadwal(ms) { if (ms != null) { clearTimeout(tSimpan); tSimpan = null; } if (!tSimpan) tSimpan = setTimeout(kirim, ms != null ? ms : KIRIM_MS + Math.random() * 2500); }
  function isi() { return { u: X.u.id, jw: X.jw, rg: X.rg, no: X.i + 1, lg: X.lg }; }
  function sinyal(ada) { var e = qs('.sinyal'); if (ada) { if (e) e.remove(); return; } if (!e && qs('#soal')) { e = D.createElement('div'); e.className = 'sinyal'; e.innerHTML = IK('wifi_off') + 'Sinyalnya lagi lemah. Jawabanmu sudah aman tersimpan, kok 😊'; qs('#soal').appendChild(e); } }
  function kirim(tahan) {
    clearTimeout(tSimpan); tSimpan = null; if (!X || X.sls || mengirim) return Promise.resolve(); mengirim = true; X.kotor = false; var id = X.u.id;
    return API.panggil('sesi.simpan', isi(), { diam: true, sendiri: true, token: token, maksUlang: 0, batasMs: 25000, tahan: tahan === true }).then(function (r) {
      mengirim = false; gagalKe = 0; if (!X || X.u.id !== id) return; sinyal(true); terima(r); simpanNanti(); jadwal(X.kotor ? KIRIM_MS : DETAK_MS + Math.random() * 6000);
    }, function (er) {
      mengirim = false; if (!X || X.u.id !== id) return; X.kotor = true; simpanNanti();
      if (er.code === 'SESI_HILANG' || (er.code === 'AUTH_REQUIRED' && !gagalKe)) { gagalKe++; return sambungUlang(); } if (er.code === 'PERANGKAT_LAIN') return pindahPerangkat(); if (er.code === 'DIULANG') return diulang();
      gagalKe++; if (gagalKe > 1) sinyal(false); jadwal(Math.min(30000, 4000 * gagalKe) + Math.random() * 2000);
    });
  }
  function terima(r) {
    if (r.batas > X.batas + 5000) MR.UI.toast('Gurumu menambah waktu ' + Math.round((r.batas - X.batas) / 60000) + ' menit.', 'ok'); X.batas = r.batas;
    if (r.hasil) return tuntas(r.hasil); if (r.kuras) API.panggil('sesi.pastikan', { u: X.u.id }, { diam: true, sendiri: true, token: token, maksUlang: 0 }).catch(function () { });
    if (r.buka > X.buka) { X.buka = r.buka; if (qs('.penuh.merah')) bebas(); }
  }
  function sambungUlang() { return API.panggil('sesi.mulai', { u: X.u.id, bukti: X.bukti }, { diam: true, sendiri: true, token: token }).then(function (r) { if (!X) return; X.batas = r.batas; X.bukti = r.bukti; gagalKe = 0; jadwal(200); }, function (er) { if (!X) return; if (er.code === 'SUDAH_SELESAI') return tuntas(er.info.hasil); if (er.code === 'PERANGKAT_LAIN') return pindahPerangkat(); if (er.code === 'AUTH_REQUIRED') return tutupPaksa('Masuk lagi ya', 'Jawabanmu aman di perangkat ini. Pindai kartumu untuk melanjutkan.'); sinyal(false); jadwal(8000); }); }
  W.addEventListener('online', function () { if (X && !X.sls) jadwal(300); else if (X) kumpulkan(); });

  /* ---------- Pengamanan ---------- */
  function terkunci() { return X.lg.length >= X.u.bl * (1 + X.buka); }
  function bisaPenuh() { var e = D.documentElement; return !!(e.requestFullscreen || e.webkitRequestFullscreen) && (D.fullscreenEnabled !== false || D.webkitFullscreenEnabled); }
  function layarPenuh() { try { var e = D.documentElement, p = e.requestFullscreen ? e.requestFullscreen({ navigationUI: 'hide' }) : e.webkitRequestFullscreen && e.webkitRequestFullscreen(); if (p && p.catch) p.catch(function () { }); } catch (x) { } }
  function keluarPenuh() { try { if (D.fullscreenElement && D.exitFullscreen) D.exitFullscreen().catch(function () { }); else if (D.webkitFullscreenElement) D.webkitExitFullscreen(); } catch (e) { } }
  var terakhir = 0, tBlur = null, pergi = false;                       // pergi = halaman sedang dimuat ulang (bukan pelanggaran)
  function langgar(j) { if (!X || X.sls || pergi || terkunci() || Date.now() - terakhir < 2500 || qs('.penuh')) return; terakhir = Date.now(); X.lg.push([API.now(), j]); X.kotor = true; simpanLokal(); diamkan(); jadwal(D.hidden ? 0 : 200); if (terkunci()) layarTerkunci(); else layarPeringatan(); }
  function saatTersembunyi() { if (D.hidden) { if (X && !X.sls) { langgar('PINDAH_TAB'); simpanLokal(); if (X.kotor) kirim(true); } } else if (X && !X.sls) { jadwal(400); if (!kunciLayar || kunciLayar.released) try { navigator.wakeLock && navigator.wakeLock.request('screen').then(function (k) { kunciLayar = k; }).catch(function () { }); } catch (e) { } } }
  function saatPenuh() { if (X && X.u.fs && !D.fullscreenElement && !D.webkitFullscreenElement) langgar('KELUAR_FULLSCREEN'); }
  function saatBlur() { clearTimeout(tBlur); tBlur = setTimeout(function () { if (!X || D.hidden || D.hasFocus()) return; if (D.activeElement && D.activeElement.tagName === 'IFRAME') return; langgar('PINDAH_TAB'); }, 1500); }     // layar terbagi / jendela lain; memutar video soal tidak dihitung
  function tolak(e) { if (!X || !X.u.salin) return; if (/INPUT|TEXTAREA/.test((e.target || {}).tagName) && e.type !== 'contextmenu' && e.type !== 'paste' && e.type !== 'drop') return; e.preventDefault(); }
  function tolakTombol(e) { if (!X || !X.u.salin) return; var k = String(e.key || '').toLowerCase(); if (k === 'f12' || k === 'printscreen' || ((e.ctrlKey || e.metaKey) && 'cvxpsuf'.indexOf(k) >= 0 && k.length === 1) || ((e.ctrlKey || e.metaKey) && e.shiftKey && 'ijc'.indexOf(k) >= 0)) { e.preventDefault(); e.stopPropagation(); } }
  function saatMundur() { if (X) history.pushState({ u: 1 }, ''); }
  var terpasang = false;
  function pasang() { if (terpasang) return; terpasang = true; D.addEventListener('visibilitychange', saatTersembunyi); D.addEventListener('fullscreenchange', saatPenuh); D.addEventListener('webkitfullscreenchange', saatPenuh); W.addEventListener('blur', saatBlur); W.addEventListener('focus', function () { clearTimeout(tBlur); });['contextmenu', 'copy', 'cut', 'paste', 'dragstart', 'drop'].forEach(function (n) { D.addEventListener(n, tolak); }); D.addEventListener('keydown', tolakTombol, true); history.pushState({ u: 1 }, ''); W.addEventListener('popstate', saatMundur); W.addEventListener('beforeunload', function () { pergi = true; setTimeout(function () { pergi = false; }, 3000); }); W.addEventListener('pagehide', function () { pergi = true; if (X) simpanLokal(); }); W.addEventListener('pageshow', function () { pergi = false; }); }

  /* ---------- Layar penuh: peringatan, terkunci, lanjut ---------- */
  var GEMBOK = '<svg viewBox="0 0 120 120" width="130" height="130"><path d="M38 56V40a22 22 0 0 1 44 0v16" fill="none" stroke="#111" stroke-width="17"/><path d="M38 56V40a22 22 0 0 1 44 0v16" fill="none" stroke="#C9CFD6" stroke-width="9"/><path d="M22 74c-10-2-14-10-10-16M98 74c10-2 14-10 10-16" fill="none" stroke="#111" stroke-width="5" stroke-linecap="round"/><rect x="24" y="52" width="72" height="56" rx="16" fill="#FFC93C" stroke="#111" stroke-width="4"/><circle cx="46" cy="76" r="5"/><circle cx="74" cy="76" r="5"/><path d="M50 88q10 9 20 0" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/><circle cx="38" cy="86" r="4.500" fill="#FF8FB1"/><circle cx="82" cy="86" r="4.500" fill="#FF8FB1"/></svg>';
  var BINTANG = '<svg viewBox="0 0 120 120" width="136" height="136"><path d="m60 12 14 29 32 5-23 23 5 32-28-15-28 15 5-32-23-23 32-5z" fill="#FF8FB1" stroke="#111" stroke-width="4" stroke-linejoin="round"/><circle cx="50" cy="58" r="4.500"/><circle cx="70" cy="58" r="4.500"/><path d="M51 69q9 8 18 0" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"/></svg>';
  function penuh(kls, html) { tutupPenuh(); var e = D.createElement('div'); e.className = 'penuh ' + kls; e.setAttribute('role', 'alertdialog'); e.setAttribute('aria-modal', 'true'); e.innerHTML = '<div>' + html + '</div>'; D.body.appendChild(e); return e; }
  function tutupPenuh() { qsa('.penuh').forEach(function (e) { e.remove(); }); clearInterval(tCek); }
  function lanjutkan() { if (X.u.fs && bisaPenuh()) layarPenuh(); terakhir = Date.now(); tutupPenuh(); }
  function layarPeringatan() { var ke = X.lg.length - X.buka * X.u.bl, sisa = X.u.bl - ke; penuh('kuning', '<div class="stiker-svg">' + BINTANG + '</div><span class="lencana">Peringatan ' + ke + ' dari ' + X.u.bl + '</span><h1>Ayo kembali ke halaman ujian ya 😊</h1><p class="tebal" style="font-size:18px">Jangan buka aplikasi atau halaman lain. ' + (sisa === 1 ? 'Sekali lagi, ujianmu akan terkunci.' : '') + '</p><button class="btn biru lebar raksasa">' + IK('arrow_back') + 'Kembali Mengerjakan</button>').querySelector('button').onclick = lanjutkan; }
  function layarLanjut() { penuh('krem', '<div class="stiker-svg">' + BINTANG + '</div><h1>Lanjutkan ujianmu</h1><p style="font-size:18px">Jawabanmu masih ada. Sekarang kamu di soal nomor ' + (X.i + 1) + '.</p><button class="btn hijau lebar raksasa">' + IK('rocket_launch') + 'Lanjut</button>').querySelector('button').onclick = lanjutkan; }
  var tCek = null, pinP = '';
  function layarTerkunci(pesan) {
    pinP = ''; var k = ''; for (var i = 0; i < 6; i++) k += '<i></i>';
    var e = penuh('merah', '<div class="stiker-svg">' + GEMBOK + '</div><h1>Panggil Gurumu Ya</h1><span class="lencana" style="font-size:16px">' + IK('verified_user') + 'Jawabanmu aman tersimpan</span><section class="kartu pad tumpuk" style="gap:14px;width:100%;color:var(--tinta)"><div class="baris antara"><h2 class="baris">' + IK('key') + 'PIN Pengawas</h2><span class="lencana w-krem">6 angka</span></div><div class="pin6">' + k + '<input inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" aria-label="PIN Pengawas"></div><p class="tebal merah-t" id="psPin" ' + (pesan ? '' : 'hidden') + '>' + E(pesan || '') + '</p><button class="btn biru lebar" id="bkPin">' + IK('lock_open') + 'Buka Kunci</button></section>'), inp = qs('input', e), b = qs('#bkPin', e);
    var lukis = function () { inp.value = inp.value.replace(/\D/g, ''); qsa('.pin6 i', e).forEach(function (x, i) { x.textContent = i < inp.value.length ? '●' : ''; x.classList.toggle('kini', i === inp.value.length); }); }; inp.oninput = lukis; lukis();
    b.onclick = function () { if (inp.value.length < 6) { inp.focus(); return; } MR.UI.kerja(b, function () { return API.panggil('sesi.buka', { u: X.u.id, pin: inp.value, lg: X.lg }, { token: token, sendiri: true }).then(function (r) { X.buka = r.buka; simpanLokal(); bebas(); }, function (er) { inp.value = ''; lukis(); var p = qs('#psPin', e); p.hidden = false; p.textContent = er.message; }); }); };
    inp.onkeydown = function (ev) { if (ev.key === 'Enter') b.click(); }; clearInterval(tCek); tCek = setInterval(function () { if (!mengirim) kirim(); }, 5000);     // guru juga bisa membuka dari layar pantau
  }
  function bebas() { tutupPenuh(); if (X.u.fs && bisaPenuh()) layarLanjut(); MR.UI.toast('Kuncinya sudah dibuka. Semangat! 😊', 'ok'); }
  function tutupPaksa(j, t) { var id = X.u.id; berhenti(); penuh('krem', '<div class="stiker-svg">' + BINTANG + '</div><h1>' + j + '</h1><p style="font-size:18px">' + t + '</p><button class="btn biru lebar raksasa">Oke</button>').querySelector('button').onclick = function () { tutupPenuh(); W.Siswa.keluar(); }; return id; }
  function pindahPerangkat() { tutupPaksa('Dibuka di perangkat lain', 'Ujianmu sedang dikerjakan di perangkat lain. Kalau itu bukan kamu, panggil gurumu ya.'); }
  function diulang() { Simpan.buang(kunciSimpan()); berhenti(); tutupPenuh(); MR.UI.toast('Gurumu meminta ujian ini diulang dari awal.', 'warn', { durasi: 7000 }); W.Siswa.beranda(); }

  /* ---------- Peta soal ---------- */
  function peta() {
    var lap = D.createElement('div'), e = D.createElement('div'); lap.className = 'lapis'; e.className = 'peta'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-label', 'Peta nomor soal');
    e.innerHTML = '<div class="pegangan"></div><div class="baris antara atas"><div><h2 style="font-size:26px">Peta Nomor Soal</h2><p>Ketuk nomor untuk langsung ke soalnya</p></div><button class="btn ikon krem" data-tutup aria-label="Tutup" style="border-radius:50%">' + IK('close') + '</button></div><div class="baris bungkus"><span class="lencana" style="background:var(--hijau);color:#fff">Terjawab</span><span class="lencana w-kuningt">Ragu-ragu</span><span class="lencana" style="background:var(--abu)">Kosong</span></div><div class="grid-no">' + X.soal.map(function (s, i) { return '<button class="btn no-btn ' + (X.rg.indexOf(s.id) >= 0 ? 'ragu' : kosong(X.jw[s.id]) ? '' : 'jawab') + (i === X.i ? ' kini' : '') + '" data-no="' + i + '">' + (i + 1) + '</button>'; }).join('') + '</div><button class="btn primer lebar" style="min-height:66px;font-size:21px" data-selesai>' + IK('task_alt') + 'Selesai Ujian</button>';
    D.body.appendChild(lap); D.body.appendChild(e); requestAnimationFrame(function () { void e.offsetWidth; lap.classList.add('buka'); e.classList.add('buka'); }); var kini = qs('.kini', e); if (kini) kini.scrollIntoView({ block: 'nearest' });
    var tutup = function () { lap.classList.remove('buka'); e.classList.remove('buka'); setTimeout(function () { lap.remove(); e.remove(); }, 280); }; lap.onclick = tutup;
    e.onclick = function (ev) { var n = ev.target.closest('[data-no]'); if (n) { pindah(+n.dataset.no); tutup(); } else if (ev.target.closest('[data-tutup]')) tutup(); else if (ev.target.closest('[data-selesai]')) { tutup(); tanya(); } };
  }

  /* ---------- Kumpulkan ---------- */
  function tanya() {
    var n = X.soal.filter(function (s) { return !kosong(X.jw[s.id]); }).length, r = X.rg.length, k = X.soal.length - n; diamkan();
    var m = MR.UI.modal({ judul: 'Sudah selesai?', sempit: true, isi: '<div class="tumpuk" style="gap:14px"><p style="font-size:18px">' + (k ? 'Masih ada <b>' + k + ' soal kosong</b>. Yakin mau dikumpulkan?' : r ? 'Semua sudah dijawab, tapi ada yang masih ragu-ragu.' : 'Hebat, semua soal sudah kamu jawab!') + '</p><div class="baris bungkus"><span class="lencana w-hijau">' + n + ' terjawab</span>' + (r ? '<span class="lencana w-kuningt">' + r + ' ragu-ragu</span>' : '') + (k ? '<span class="lencana" style="background:var(--abu)">' + k + ' kosong</span>' : '') + '</div></div>', kaki: '<button class="btn" data-tutup>Periksa Lagi</button><button class="btn primer" data-ya>Ya, Selesai</button>' });
    m.el.querySelector('[data-ya]').onclick = function () { m.tutup(); selesai(false); };
  }
  function layarKirim(ket) { clearInterval(tJam); penuh('biru', '<div class="stiker-svg">' + BINTANG + '</div><h1>' + (ket ? 'Jawabanmu aman 😊' : 'Mengumpulkan jawabanmu…') + '</h1><p style="font-size:18px" class="tebal">' + (ket || 'Tunggu sebentar ya, jangan ditutup dulu.') + '</p><div class="pin-titik tunggu"><i></i><i></i><i></i></div>'); }
  function selesai(habis) { if (!X || X.sls) return; diamkan(); MR.UI.tutupSemua(); X.sls = Math.min(API.now(), X.batas); X.kotor = true; simpanLokal(); layarKirim(); if (habis) MR.UI.toast('Waktunya habis. Jawabanmu dikumpulkan.', 'warn'); kumpulkan(); }
  var tKumpul = null;
  function kumpulkan() {
    clearTimeout(tKumpul); if (!X || !X.sls) return; var p = isi(); p.sls = X.sls;
    API.panggil('sesi.selesai', p, { diam: true, sendiri: true, token: token }).then(function (r) { tuntas(r.hasil, true); }, function (er) {
      if (!X) return; if (er.code === 'TERKUNCI') { X.sls = 0; tampil(); return layarTerkunci(); } if (er.code === 'PERANGKAT_LAIN') return pindahPerangkat(); if (er.code === 'DIULANG') return diulang();
      if (er.code === 'SESI_HILANG') return API.panggil('sesi.mulai', { u: X.u.id, bukti: X.bukti }, { diam: true, sendiri: true, token: token }).then(function () { kumpulkan(); }, function (e2) { if (e2.code === 'SUDAH_SELESAI') tuntas(e2.info.hasil); else ulangi(); });
      if (er.code === 'AUTH_REQUIRED') return tutupPaksa('Masuk lagi ya', 'Jawabanmu aman di perangkat ini. Pindai kartumu untuk mengirimnya.'); ulangi();
    });
    function ulangi() { layarKirim('Menunggu sinyal untuk mengirim. Biarkan halaman ini terbuka ya.'); tKumpul = setTimeout(kumpulkan, 6000); }
  }
  function berhenti() { clearInterval(tJam); clearTimeout(tSimpan); clearTimeout(tKumpul); tSimpan = null; clearInterval(tCek); diamkan(); X = null; keluarPenuh(); try { if (kunciLayar) kunciLayar.release(); } catch (e) { } kunciLayar = null; }
  function tuntas(h, baru) {
    var u = { id: X.u.id, nama: X.u.nama }, kunci = kunciSimpan(), tk = token; berhenti(); tutupPenuh(); W.Siswa.hasil(u, h, true);
    (function pastikan(ke) { API.panggil('sesi.pastikan', { u: u.id }, { diam: true, sendiri: true, token: tk }).then(function (r) { if (!r.tersimpan) throw 0; Simpan.buang(kunci); W.Siswa.tersimpan(); }).catch(function () { if (ke < 20) setTimeout(function () { pastikan(ke + 1); }, 3000 + ke * 2000); else Simpan.buang(kunci); }); })(0);   // data di perangkat baru dihapus setelah masuk Sheets
  }

  /* ---------- Ketukan ---------- */
  var AKSI = {
    sblm: function () { pindah(X.i - 1); }, lnjt: function () { if (X.i === X.soal.length - 1) tanya(); else pindah(X.i + 1); }, peta: peta, suara: bacakan,
    ragu: function (t) { var id = X.soal[X.i].id, k = X.rg.indexOf(id); if (k >= 0) X.rg.splice(k, 1); else X.rg.push(id); t.classList.toggle('aktif', k < 0); t.setAttribute('aria-pressed', k < 0); warnaRuas(); berubah(); },
    pilih: function (t) { qsa('.opsi .btn').forEach(function (b) { b.classList.toggle('dipilih', b === t); b.setAttribute('aria-checked', b === t); }); bunyiTekan(); setJawab(t.dataset.v); },
    cek: function (t) { var on = !t.classList.contains('dipilih'); t.classList.toggle('dipilih', on); t.setAttribute('aria-checked', on); bunyiTekan(); setJawab(qsa('.opsi .dipilih').map(function (b) { return b.dataset.v; })); },
    bs: function (t) { qsa('.bs .btn').forEach(function (b) { b.classList.toggle('dipilih', b === t); b.setAttribute('aria-checked', b === t); }); qs('.bs').classList.add('ada'); bunyiTekan(); setJawab(t.dataset.v); },
    kiri: pilihKiri, kanan: function (t) { if (kiriPilih == null) return MR.UI.toast('Ketuk dulu kotak di sebelah kiri ya 😊', 'warn'); sambung(kiriPilih, t.dataset.i); }
  };
  D.addEventListener('click', function (e) { if (!X || Date.now() - abaikanKlik < 60) return; var t = e.target.closest && e.target.closest('[data-u]'); if (t && AKSI[t.dataset.u]) AKSI[t.dataset.u](t); });
  D.addEventListener('input', function (e) { if (!X || !e.target.matches || !e.target.matches('[data-ketik]')) return; setJawab(e.target.value); var k = qs('#kata'); if (k) k.textContent = kata(e.target.value) + ' kata'; });

  W.Ujian = { buka: buka, pulihkan: pulihkan, aktif: function () { return !!X; }, layarPenuh: function () { if (bisaPenuh()) layarPenuh(); }, keluarPenuh: keluarPenuh, _x: function () { return X; } };
})(window, document);
