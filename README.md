# CerdasCBT SD

Ujian online ramah anak untuk SD dan MI, kelas 1 sampai 6. Tampilan ada di repository ini (GitHub Pages), servernya Google Apps Script, dan datanya Google Sheets milik sekolah.

| Halaman | Alamat | Untuk |
|---|---|---|
| Siswa | `index.html` | Masuk dengan kartu QR atau Kelas → Nama → PIN, lalu ujian |
| Panel | `guru.html` | Guru, admin/proktor, dan kepala sekolah |

- **Memasang:** ikuti `PANDUAN-INSTALASI.md` di dalam paket ZIP.
- **Yang perlu diisi:** hanya `js/config.js` (alamat `/exec` dari Apps Script).
- **Setelah mengubah berkas tampilan:** naikkan nomor versi `1.0.0` di `index.html`, `guru.html`, dan `sw.js` secara bersamaan, lalu `git add .`, `git commit -m "perbarui"`, `git push`.

Tidak ada sandi, token, atau data siswa di repository ini. Semuanya ada di akun Google sekolah.

Pustaka pihak ketiga (disimpan di folder `vendor/` dan `fonts/`): jsQR (Apache-2.0), qrcode-generator (MIT), font Fredoka, Nunito, Nunito Sans (OFL), ikon Material Symbols (Apache-2.0).
