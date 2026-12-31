/* =====================================================================
 * siswa.js — masuk (QR / Kelas-Nama-PIN), daftar ujian, token, tata
 * tertib, hasil, dan pembahasan. Mesin pengerjaan ada di ujian.js.
 * ===================================================================== */
(function (W, D) {
  'use strict';
  var qs = MR.qs, qsa = MR.qsa, app, awal = null, me = null, token = '', daftar = [], pilih = null, jamT = null;
  var HURUF = 'ABCDEFGHJKMNPQRSTUVWXYZ2346789'.split('');
  function layar(html, fn) { clearInterval(jamT); qsa('.kertas').forEach(function (k) { k.remove(); }); app.innerHTML = html; W.scrollTo(0, 0); if (fn) fn(); }
  function pesanGalat(er) { MR.UI.toast(er.code === 'JARINGAN' ? 'Sinyalnya lagi lemah. Coba lagi ya 😊' : er.message, 'warn'); }
  function logoSekolah() { return awal && awal.sekolah.logo ? Media.gambar(awal.sekolah.logo, 'Logo sekolah') : IK('school'); }
  W.Siswa = { get me() { return me; }, beranda: function () { return muatBeranda(true); }, hasil: hasil, keluar: keluar, logo: logoSekolah };

  /* ---------- Sesi ---------- */
  function simpanSesi(r) { token = API.token = r.token; me = r.me; Simpan.taruh('siswa', { token: token, me: me }); }
  function keluar() { Simpan.buang('siswa'); token = API.token = ''; me = null; daftar = []; pilih = null; masuk(); }

  /* ---------- Layar masuk ---------- */
  var pinS = null, pin = '', sibuk = false, kelasPilih = '';
  function masuk(pesan) {
    var k = (awal && awal.kelas) || [], pakaiNama = !awal || awal.loginNama;
    layar('<div class="masuk-hal"><div class="kiri-masuk"><div class="merek masuk"><div class="logo-kotak">' + logoSekolah() + '</div><h1>CerdasCBT SD</h1><p class="tebal">' + E((awal && awal.sekolah.nama) || '') + '</p><p>Yuk, masuk ke ruang ujianmu!</p></div>' +
      (pesan ? '<div class="pesan" style="margin:0">' + E(pesan) + '</div>' : '') + '<button class="btn primer lebar raksasa masuk-2" data-a="pindai">' + IK('photo_camera') + 'Pindai Kartu Ujian</button></div>' +
      '<div class="kanan-masuk">' + (pakaiNama ? '<div class="atau masuk-2">atau</div><section class="kartu langkah masuk-3" id="lk1"><div class="langkah-j"><span class="no">1</span><h2>Pilih Kelas</h2></div><div class="kelas-grid" id="kelas">' + (awal ? (k.length ? k.map(function (x) { return '<button class="btn kelas-btn t' + x.tingkat + '" data-a="kelas" data-k="' + E(x.nama) + '">' + E(x.nama) + '<small>Kelas ' + x.tingkat + '</small></button>'; }).join('') : '<p class="redup">Belum ada kelas. Panggil gurumu ya.</p>') : [1, 2, 3, 4].map(function () { return '<div class="kerangka" style="height:88px"></div>'; }).join('')) + '</div></section><section class="kartu langkah" id="lk2" hidden></section><section class="kartu langkah" id="lk3" hidden></section>' : '') +
      '<div class="kaki-masuk"><button class="btn krem btn-keluar" data-pasang ' + (bisaPasang() ? '' : 'hidden') + '>' + IK('mobile_3') + 'Pasang di HP</button><a href="guru.html">' + IK('login') + 'Masuk Guru &amp; Admin</a></div></div></div>');
  }
  function muatNama(k) { var c = Simpan.ambil('nama_' + k), p = Q('publik.siswa', { kelas: k }).then(function (d) { Simpan.taruh('nama_' + k, d); return d; }); return { kini: Data.intip('publik.siswa', { kelas: k }) || c, janji: p }; }
  function gambarNama(k, d) {
    var el = qs('#lk2'); if (!el || kelasPilih !== k) return; el.hidden = false;
    el.innerHTML = '<div class="langkah-j"><span class="no n2">2</span><h2>Pilih Nama</h2><span class="lencana w-krem">Kelas ' + E(k) + '</span></div>' + (d ? '<div class="nama-daftar">' + d.map(function (s) { return '<button class="nama-btn" data-a="nama" data-id="' + E(s.id) + '" data-n="' + E(s.nama) + '" data-d="' + s.d + '">' + F.avatar(s.nama) + '<span>' + E(s.nama) + '</span>' + IK('chevron_right') + '</button>'; }).join('') + '</div>' : [1, 2, 3, 4].map(function () { return '<div class="kr-baris"><div class="kerangka bulat"></div><div class="kerangka teks tumbuh" style="height:20px"></div></div>'; }).join(''));
  }
  function gulirKe(id) { var e = qs(id); if (e) e.scrollIntoView({ behavior: MR.U.gerakDikurangi() ? 'auto' : 'smooth', block: 'start' }); }
  function gambarPin(pesan, sampai) {
    var el = qs('#lk3'), t = ''; if (!el || !pinS) return; el.hidden = false; for (var i = 0; i < pinS.d; i++) t += '<i class="' + (i < pin.length ? 'isi' : '') + '"></i>';
    el.innerHTML = '<div class="langkah-j"><span class="no n3">3</span><h2>Masukkan PIN</h2><span class="tebal potong">' + E(pinS.nama.split(' ')[0]) + '</span></div><div class="pin-titik' + (sibuk ? ' tunggu' : '') + '" role="status" aria-label="' + pin.length + ' angka terisi">' + t + '</div>' + (pesan ? '<div class="pesan goyang" id="pesanPin">' + E(pesan) + '</div>' : '') +
      '<div class="papan">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button class="btn" data-a="angka" data-n="' + n + '">' + n + '</button>'; }).join('') + '<button class="btn krem" data-a="hapusPin" aria-label="Hapus satu angka">' + IK('backspace') + '</button><button class="btn" data-a="angka" data-n="0">0</button><button class="btn hijau" data-a="okPin" aria-label="Masuk">' + IK('check') + '</button></div>';
    if (sampai) { clearInterval(jamT); jamT = setInterval(function () { var s = sampai - API.now(), p = qs('#pesanPin'); if (!p) return clearInterval(jamT); if (s <= 0) { clearInterval(jamT); gambarPin('Sekarang coba lagi ya 😊'); return; } p.textContent = 'Tunggu ' + F.sisa(s) + ' ya, atau panggil gurumu.'; }, 1000); }
  }
  function titikPin() { qsa('.pin-titik i').forEach(function (x, i) { x.classList.toggle('isi', i < pin.length); }); }
  function kirimPin() {
    if (sibuk || !pinS || pin.length < pinS.d) return; sibuk = true; qs('.pin-titik').classList.add('tunggu');
    API.panggil('auth.siswa', { id: pinS.id, pin: pin }, { sesudah: [['siswa.ujian', {}]], lengkap: true }).then(selesaiMasuk, function (er) { sibuk = false; pin = ''; gambarPin(er.code === 'JARINGAN' ? 'Sinyalnya lagi lemah. Coba lagi ya 😊' : er.message, er.info && er.info.sampai); });
  }
  function selesaiMasuk(res) { sibuk = false; pin = ''; simpanSesi(res.data); var s = res.sesudah && res.sesudah[0]; if (s && s.ok) { daftar = s.data; beranda(); } else muatBeranda(); }
  function masukKode(kode) {
    layar('<div class="hitung"><div><p>Membaca kartumu…</p><div class="pin-titik tunggu" style="margin-top:20px"><i></i><i></i><i></i></div></div></div>');
    return API.panggil('auth.siswa', { kode: kode }, { sesudah: [['siswa.ujian', {}]], lengkap: true }).then(selesaiMasuk, function (er) { masuk(er.code === 'JARINGAN' ? 'Sinyalnya lagi lemah. Coba pindai lagi ya 😊' : er.message); });
  }

  /* ---------- Pemindai QR: BarcodeDetector bila ada, cadangan jsQR ---------- */
  function pindai() {
    var el = D.createElement('div'), stop = false, stream = null; el.className = 'pindai';
    el.innerHTML = '<h2>Arahkan ke kotak QR di kartumu</h2><div class="bingkai"><video playsinline muted autoplay></video></div><p id="pdT">Menyalakan kamera…</p><button class="btn kuning" data-tutup>' + IK('close') + 'Batal</button>'; D.body.appendChild(el);
    var v = qs('video', el), tutup = function () { stop = true; if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); el.remove(); }; qs('[data-tutup]', el).onclick = tutup;
    var gagal = function (t) { qs('#pdT', el).textContent = t; qs('.bingkai', el).hidden = true; };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return gagal('Kamera tidak tersedia di perangkat ini. Pilih kelas dan namamu saja ya.');
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false }).then(function (s) {
      if (stop) return s.getTracks().forEach(function (t) { t.stop(); }); stream = s; v.srcObject = s; v.play(); qs('#pdT', el).textContent = 'Pegang yang tenang ya…';
      var asli = null; try { if (W.BarcodeDetector) asli = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { }
      var siap = asli ? Promise.resolve() : muatSkrip('vendor/jsqr.js'), cv = D.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
      var baca = function () { if (asli) return asli.detect(v).then(function (r) { return r[0] && r[0].rawValue; }); var w = Math.min(640, v.videoWidth), h = Math.round(w * v.videoHeight / v.videoWidth); cv.width = w; cv.height = h; cx.drawImage(v, 0, 0, w, h); var q = W.jsQR(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' }); return Promise.resolve(q && q.data); };
      siap.then(function putar() { if (stop) return; (v.readyState >= 2 && v.videoWidth ? baca() : Promise.resolve(null)).catch(function () { return null; }).then(function (t) { var m = t && String(t).match(/(\d{3,}\.[\w-]{14})/); if (stop) return; if (m) { bunyiTekan(); tutup(); masukKode(m[1]); return; } setTimeout(putar, 160); }); }, function (e) { gagal(e.message); });
    }, function () { gagal('Kamera belum diizinkan. Panggil gurumu, atau pilih kelas dan namamu saja ya.'); });
  }

  /* ---------- Beranda: daftar ujian + token ---------- */
  function kepala() { return '<header class="kepala-biru"><div class="dalam"><div class="logo-kotak">' + logoSekolah() + '</div><div class="tumbuh"><b class="potong">' + E(me.nama) + '</b><small>Kelas ' + E(me.kelas) + '</small></div><button class="btn btn-keluar" data-a="keluar">' + IK('logout') + 'Keluar</button></div></header>'; }
  function muatBeranda(segar) { if (!daftar.length) layar(kepala() + '<div class="wadah tumpuk" style="gap:18px"><div class="kerangka judul"></div><div class="kerangka blok" style="height:170px"></div><div class="kerangka blok" style="height:170px"></div></div>'); else if (segar) beranda(); return API.panggil('siswa.ujian', {}, { diam: true }).then(function (d) { daftar = d; if (!W.Ujian.aktif()) beranda(); }, function (er) { if (er.code !== 'AUTH_REQUIRED') pesanGalat(er); if (!daftar.length) beranda(); }); }
  function status(u) { var n = API.now(); return u.ses === 'selesai' ? 'selesai' : u.ses === 'jalan' ? 'jalan' : n < u.mulai ? 'nanti' : n <= u.selesai && !u.tutup ? 'buka' : 'lewat'; }
  function kartuUjian(u) {
    var s = status(u), t = { selesai: ['w-hijau', 'Sudah selesai', 'check_circle'], jalan: ['w-kuning', 'Belum selesai', 'hourglass_top'], buka: ['w-biru', 'Sedang dibuka', 'verified'], nanti: ['w-krem', 'Belum dibuka', 'lock'], lewat: ['w-krem', 'Sudah ditutup', 'lock'] }[s], bisa = s === 'buka' || s === 'jalan' || s === 'selesai';
    var ket = s === 'nanti' ? '<p class="tebal">Dibuka ' + (F.iso(u.mulai).slice(0, 10) === F.hariIni() ? '' : F.hari(F.iso(u.mulai)) + ' ') + 'jam ' + F.jam(u.mulai) + '</p>' : '';
    return '<' + (bisa ? 'button data-a="ujian" data-id="' + E(u.id) + '"' : 'div') + ' class="kartu ujian-kartu ' + (bisa ? '' : 'tutup') + (pilih === u.id && s === 'buka' ? ' pilih' : '') + '"><div class="baris atas" style="gap:16px"><span class="mapel">' + IK(F.mapelIkon(u.mapel)) + '</span><div class="tumbuh tumpuk" style="gap:8px;align-items:flex-start"><span class="lencana ' + t[0] + '">' + IK(t[2]) + t[1] + '</span><h2>' + E(u.nama) + '</h2>' + ket + '</div></div><div class="baris bungkus"><span class="lencana w-krem">' + IK('quiz') + u.n + ' Soal</span><span class="lencana w-krem">' + IK('timer') + u.durasi + ' Menit</span>' + (s === 'jalan' ? '<span class="lencana w-kuningt">Lanjutkan ' + IK('arrow_forward') + '</span>' : s === 'selesai' ? '<span class="lencana w-hijaut">Lihat Hasil ' + IK('arrow_forward') + '</span>' : '') + '</div></' + (bisa ? 'button' : 'div') + '>';
  }
  var kode = '';
  function beranda() {
    var buka = daftar.filter(function (u) { return status(u) === 'buka'; }); if (!buka.some(function (u) { return u.id === pilih; })) pilih = buka.length === 1 ? buka[0].id : null;
    var tanda = daftar.map(status).join();
    layar(kepala() + '<div class="wadah tumpuk" style="gap:18px"><div class="masuk"><h1>Daftar Ujian</h1><p>' + (buka.length ? 'Pilih ujianmu, lalu masukkan token dari guru.' : 'Halo, ' + E(me.nama.split(' ')[0]) + '! Semangat belajar ya.') + '</p></div>' + (daftar.length ? daftar.map(kartuUjian).join('') : '<div class="kartu">' + MR.UI.kosong('Belum ada ujian', 'Ujianmu akan muncul di sini. Tunggu gurumu ya.', '<button class="btn biru" data-a="segar">' + IK('refresh') + 'Cek lagi</button>', 'calendar_month') + '</div>') + '<section class="kartu pad" id="token" ' + (pilih ? '' : 'hidden') + '></section></div>', function () { if (pilih) gambarToken(); });
    jamT = setInterval(function () { if (daftar.map(status).join() !== tanda) beranda(); }, 4000);
  }
  function gambarToken(pesan) {
    var el = qs('#token'), u = daftar.filter(function (x) { return x.id === pilih; })[0]; if (!el || !u) return; el.hidden = false; var kt = ''; for (var i = 0; i < 6; i++) kt += '<i class="' + (i === kode.length ? 'kini' : '') + '">' + (kode[i] || '') + '</i>';
    el.innerHTML = '<div class="tengah"><span class="lencana w-kuning">' + IK('key') + 'TOKEN UJIAN</span><h2 style="margin-top:10px">Masukkan 6 Huruf Token</h2><p>untuk memulai <b>' + E(u.nama) + '</b></p></div><div class="token-kotak" aria-label="Token">' + kt + '</div>' + (pesan ? '<div class="pesan goyang">' + E(pesan) + '</div>' : '') + '<div class="papan-huruf">' + HURUF.map(function (h) { return '<button class="btn" data-a="huruf" data-h="' + h + '">' + h + '</button>'; }).join('') + '<button class="btn lbr kuningm" data-a="hapusToken">Hapus semua</button><button class="btn lbr" data-a="mundurToken" aria-label="Hapus satu huruf">' + IK('backspace') + '</button></div><button class="btn primer lebar" style="min-height:66px;font-size:22px" data-a="lanjut" ' + (kode.length < 6 ? 'disabled' : '') + '>Lanjut ' + IK('arrow_forward') + '</button>';
  }
  function isiToken() { qsa('.token-kotak i').forEach(function (x, i) { x.textContent = kode[i] || ''; x.classList.toggle('kini', i === kode.length); }); var b = qs('[data-a=lanjut]'); if (b) b.disabled = kode.length < 6; }
  function ketikToken(h) { if (kode.length < 6) { kode += h; isiToken(); } }
  function lanjut(b) {
    var u = daftar.filter(function (x) { return x.id === pilih; })[0]; if (!u || kode.length < 6) return;
    MR.UI.kerja(b, function () { return API.panggil('sesi.mulai', { u: u.id, kode: kode, cek: 1 }).catch(function (er) { if (er.code === 'SUDAH_SELESAI') { u.ses = 'selesai'; u.hasil = er.info.hasil; beranda(); return null; } if (er.code !== 'JARINGAN') kode = ''; gambarToken(er.code === 'JARINGAN' ? 'Sinyalnya lagi lemah. Coba lagi ya 😊' : er.message); return null; }); }).then(function (r) { if (r) siap(u, kode); });
  }

  /* ---------- Tata tertib ---------- */
  function siap(u, kd) {
    layar(kepala() + '<div class="wadah tumpuk" style="gap:18px"><section class="kartu pad tumpuk masuk" style="gap:14px"><span class="lencana w-biru" style="align-self:flex-start">' + E(u.mapel) + '</span><h1 style="font-size:28px">' + E(u.nama) + '</h1><div class="fakta"><div>' + IK('quiz') + u.n + ' soal</div><div>' + IK('timer') + u.durasi + ' menit</div></div></section><h2>Sebelum mulai, ingat ya:</h2><div class="tatib masuk-2"><div style="background:var(--kuning)">' + IK('fullscreen') + 'Tetap di layar ujian</div><div style="background:var(--pink)">' + IK('apps') + 'Jangan buka aplikasi lain</div><div style="background:#9AD7F0">' + IK('cloud_done') + 'Jawabanmu tersimpan sendiri</div><div style="background:#A9E3B7">' + IK('support_agent') + 'Bingung? Panggil gurumu</div></div><button class="btn hijau lebar raksasa masuk-3" data-a="mulai">' + IK('rocket_launch') + 'Ayo Mulai!</button><button class="btn lebar" data-a="kembali">' + IK('arrow_back') + 'Kembali</button></div>');
    siap.u = u; siap.kd = kd;
  }
  function mulai(u, kd, bukti) {
    var el = D.createElement('div'), n = bukti ? 0 : 3; el.className = 'hitung'; el.innerHTML = '<div><b>' + (n || '') + '</b><p>' + (n ? 'Siap-siap…' : 'Membuka ujianmu…') + '</p></div>'; D.body.appendChild(el);
    W.Ujian.layarPenuh();                                                          // harus di dalam ketukan siswa
    var hitung = new Promise(function (ok) { if (!n) return ok(); var t = setInterval(function () { n--; if (n <= 0) { clearInterval(t); el.innerHTML = '<div><div class="pin-titik tunggu"><i></i><i></i><i></i></div><p>Menyiapkan soal…</p></div>'; return ok(); } el.innerHTML = '<div><b>' + n + '</b><p>Siap-siap…</p></div>'; }, 620); });
    Promise.all([API.panggil('sesi.mulai', { u: u.id, kode: kd, bukti: bukti }, { diam: true }), hitung]).then(function (r) { kode = ''; el.remove(); clearInterval(jamT); W.Ujian.buka(r[0], me, token); }, function (er) {
      el.remove(); W.Ujian.keluarPenuh(); if (er.code === 'SUDAH_SELESAI') { u.ses = 'selesai'; u.hasil = er.info.hasil; return hasil(u, u.hasil); } muatBeranda(true); pesanGalat(er);
    });
  }

  /* ---------- Hasil & pembahasan ---------- */
  function matahari(isi) { var p = ''; for (var i = 0; i < 4; i++) p += '<rect x="35" y="35" width="180" height="180" rx="34" fill="#111" transform="translate(6 6) rotate(' + i * 22.5 + ' 125 125)"/>'; for (i = 0; i < 4; i++) p += '<rect x="35" y="35" width="180" height="180" rx="34" fill="#FFC93C" stroke="#111" stroke-width="4" transform="rotate(' + i * 22.5 + ' 125 125)"/>'; return '<div class="matahari"><svg viewBox="0 0 250 250">' + p + '<circle cx="125" cy="125" r="84" fill="#FFC93C"/></svg>' + isi + '</div>'; }
  function kertas() { var w = ['#F4513B', '#1E5FD8', '#FFC93C', '#2FA84F', '#FF8FB1'], s = ''; for (var i = 0; i < 36; i++) s += '<i style="left:' + Math.random() * 100 + '%;background:' + w[i % 5] + ';animation-duration:' + (2.2 + Math.random() * 2) + 's;animation-delay:' + Math.random() * .9 + 's"></i>'; var el = D.createElement('div'); el.className = 'kertas'; el.innerHTML = s; D.body.appendChild(el); setTimeout(function () { el.remove(); }, 5200); }
  function hasil(u, h, baru) {
    h = h || {}; var nm = E(me.nama.split(' ')[0]), n = h.nilai, isi;
    if (h.status === 'tunggu') isi = '<h1>Kerja bagus!</h1>' + matahari('<b>' + IK('schedule') + '</b>') + '<h2>Menunggu Koreksi Guru</h2><p>Jawabanmu sudah terkumpul, ' + nm + '. Ada soal esai yang masih dibaca gurumu.</p>';
    else if (h.tampil && n != null) isi = '<p class="redup tebal">Nilai Akhir Kamu</p><h1>' + (n >= 90 ? 'Luar Biasa!' : n >= 75 ? 'Hebat!' : n >= 50 ? 'Bagus, terus berlatih!' : 'Tetap Semangat!') + '</h1>' + matahari('<b>' + F.angka(n) + '</b>') + '<h2>' + (n >= 75 ? 'Hebat sekali, ' + nm + '! Terus semangat belajar ya! 🎉' : 'Terima kasih sudah berusaha, ' + nm + '. Yuk, belajar lagi bersama gurumu! 💪') + '</h2>';
    else isi = '<h1>Selesai!</h1>' + matahari('<b>' + IK('task_alt') + '</b>') + '<h2>Jawabanmu sudah terkumpul, ' + nm + '! 🎉</h2><p>Nilaimu akan diumumkan oleh gurumu.</p>';
    if (h.tampil) isi += '<div class="dua-hasil"><div style="background:var(--hijau-tua)">' + IK('check_circle') + '<b>' + h.b + '</b>Benar</div><div style="background:var(--merah)">' + IK('cancel') + '<b>' + (h.s + h.k) + '</b>' + (h.k ? 'Belum tepat (' + h.k + ' kosong)' : 'Belum tepat') + '</div></div>';
    layar('<div class="hasil"><div style="justify-self:center" class="lencana masuk">' + IK('verified') + 'Ujian Selesai • ' + E(u.nama) + '</div><section class="kartu masuk-2">' + isi + '<p id="stSimpan" class="lencana w-hijau">' + IK(baru ? 'cloud_upload' : 'cloud_done') + (baru ? 'Menyimpan ke sekolah…' : 'Tersimpan di sekolah') + '</p>' + (h.bahas ? '<button class="btn kuning lebar" data-a="bahas" data-id="' + E(u.id) + '">' + IK('library_books') + 'Lihat Pembahasan</button>' : '') + '<button class="btn biru lebar" data-a="beranda">' + IK('home') + 'Kembali ke Beranda</button></section></div>');
    if (baru && (n == null || n >= 50)) kertas();
  }
  W.Siswa.tersimpan = function () { var e = qs('#stSimpan'); if (e) e.innerHTML = IK('cloud_done') + 'Tersimpan di sekolah'; };
  function bahas(id, b) {
    MR.UI.kerja(b, function () { return API.panggil('sesi.pembahasan', { u: id }); }).then(function (d) {
      layar(kepala() + '<div class="wadah tumpuk" style="gap:16px"><h1 style="font-size:28px">Pembahasan</h1><p>' + E(d.nama) + '</p>' + d.butir.map(function (x) { var ok = x.skor != null && x.skor >= x.bobot - .001; return '<section class="kartu bahas"><div class="baris antara"><span class="no">' + x.no + '</span><span class="lencana ' + (ok ? 'w-hijau' : x.skor == null ? 'w-kuning' : 'w-merah') + '">' + (ok ? 'Benar' : x.skor == null ? 'Dikoreksi guru' : x.skor > 0 ? 'Sebagian benar' : 'Belum tepat') + '</span></div>' + (x.media ? '<div class="media">' + Media.html(x.media) + '</div>' : '') + '<p class="tebal">' + F.soal(x.teks) + '</p><div class="kotak ' + (ok ? 'ok' : 'bad') + '"><small>Jawabanmu</small><br>' + (E(x.jawab) || '<i>kosong</i>') + '</div>' + (ok || x.tipe === 'ESAI' ? '' : '<div class="kotak ok"><small>Jawaban benar</small><br>' + E(x.kunci) + '</div>') + (x.bahas ? '<p>' + IK('lightbulb') + ' ' + F.soal(x.bahas) + '</p>' : '') + '</section>'; }).join('') + '<button class="btn biru lebar" data-a="beranda">' + IK('home') + 'Kembali ke Beranda</button></div>');
    }).catch(function () { });
  }

  /* ---------- Ketukan ---------- */
  var AKSI = {
    pindai: pindai, keluar: keluar, segar: function () { muatBeranda(); }, beranda: function () { muatBeranda(true); }, kembali: beranda,
    kelas: function (t) { kelasPilih = t.dataset.k; pinS = null; pin = ''; qs('#lk3').hidden = true; var r = muatNama(kelasPilih), k = kelasPilih; gambarNama(k, r.kini); gulirKe('#lk2'); r.janji.then(function (d) { if (JSON.stringify(d) !== JSON.stringify(r.kini)) gambarNama(k, d); }, function (er) { if (!r.kini) { pesanGalat(er); qs('#lk2').hidden = true; } }); },
    nama: function (t) { pinS = { id: t.dataset.id, nama: t.dataset.n, d: +t.dataset.d || 6 }; pin = ''; gambarPin(); gulirKe('#lk3'); },
    angka: function (t) { if (sibuk || pin.length >= pinS.d) return; pin += t.dataset.n; bunyiTekan(); titikPin(); if (pin.length === pinS.d) setTimeout(kirimPin, 90); }, hapusPin: function () { if (!sibuk) { pin = pin.slice(0, -1); titikPin(); } }, okPin: kirimPin,
    ujian: function (t) { var u = daftar.filter(function (x) { return x.id === t.dataset.id; })[0], s = status(u); if (s === 'selesai') return hasil(u, u.hasil); if (s === 'jalan') return mulai(u, '', (Simpan.ambil('uj_' + me.id + '_' + u.id) || {}).bukti || ' '); pilih = u.id; kode = ''; qsa('.ujian-kartu').forEach(function (k) { k.classList.toggle('pilih', k === t); }); gambarToken(); gulirKe('#token'); },
    huruf: function (t) { bunyiTekan(); ketikToken(t.dataset.h); }, hapusToken: function () { kode = ''; isiToken(); }, mundurToken: function () { kode = kode.slice(0, -1); isiToken(); }, lanjut: lanjut, mulai: function () { mulai(siap.u, siap.kd); }, bahas: function (t) { bahas(t.dataset.id, t); }
  };
  D.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('[data-a]'); if (!t || !app.contains(t) || W.Ujian.aktif()) return; var f = AKSI[t.dataset.a]; if (f) { e.preventDefault(); f(t); } });
  D.addEventListener('pointerdown', function (e) { var t = e.target.closest && e.target.closest('[data-a=kelas]'); if (t) Data.prefetch([['publik.siswa', { kelas: t.dataset.k }]], true); }, { passive: true });
  D.addEventListener('keydown', function (e) {                                       // komputer sekolah: papan ketik juga bisa
    if (W.Ujian.aktif() || e.ctrlKey || e.metaKey) return; var k = e.key || ''; if (qs('#token:not([hidden])')) { var h = k.toUpperCase(); if (h.length === 1 && HURUF.indexOf(h) >= 0) ketikToken(h); else if (k === 'Backspace') AKSI.mundurToken(); else if (k === 'Enter' && kode.length === 6) { e.preventDefault(); lanjut(qs('[data-a=lanjut]')); } }
    else if (pinS && qs('#lk3:not([hidden])')) { if (/^\d$/.test(k)) AKSI.angka({ dataset: { n: k } }); else if (k === 'Backspace') AKSI.hapusPin(); else if (k === 'Enter') { e.preventDefault(); kirimPin(); } }
  });

  /* ---------- Mulai aplikasi ---------- */
  D.addEventListener('DOMContentLoaded', function () {
    app = qs('#app'); MR.Router.segarkanDiam = function () { }; Data.uid = 'publik';
    API.saatHabis = function () { if (W.Ujian.aktif()) return; if (me) { keluar(); MR.UI.toast('Masuk lagi ya 😊', 'warn'); } };
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { });
    awal = Simpan.ambil('awal'); if (awal) { pakaiWarna(awal.sekolah.warna); F.zona = { WIB: 7, WITA: 8, WIT: 9 }[awal.zona] || 7; }
    var s = Simpan.ambil('siswa'), qr = location.hash.match(/k\/(\d{3,}\.[\w-]{14})/), segarkan = API.siap() ? API.panggil('publik.awal', {}, { diam: true }) : Promise.reject(new ApiError('KONFIG', 'Aplikasi belum tersambung. Isi alamat server di js/config.js.'));
    MR.Layar.sembunyikan(); if (qr) history.replaceState(null, '', location.pathname);
    if (qr) masukKode(qr[1]); else if (s && s.token) { me = s.me; token = API.token = s.token; if (!W.Ujian.pulihkan(me, token)) muatBeranda(); } else masuk();
    segarkan.then(function (d) { var beda = JSON.stringify(d) !== JSON.stringify(awal); awal = d; Simpan.taruh('awal', d); pakaiWarna(d.sekolah.warna); F.zona = { WIB: 7, WITA: 8, WIT: 9 }[d.zona] || 7; if (beda && qs('.masuk-hal') && !pinS && !kelasPilih) masuk(); }, function (er) { if (!awal && qs('.masuk-hal')) masuk(er.code === 'KONFIG' ? er.message : 'Belum tersambung. Periksa internet, lalu buka lagi halaman ini.'); });
  });
})(window, document);
