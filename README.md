# SiAkad ANBI v2.3.1 – Sistem Pembelajaran Akademi Nurul Bayan

Aplikasi web manajemen perkuliahan (HTML + JavaScript biasa, tanpa build) dengan **server Node.js tanpa dependensi**:
login sungguhan, absensi yang dicek jam server dengan kode presensi, hak akses per peran, dan nilai Google Form yang masuk otomatis.
Detail keamanan, deployment, dan Google Form: **[docs/BACKEND.md](docs/BACKEND.md)**.

## Mulai cepat
```bash
node server.js                       # butuh Node.js 18+, buka http://localhost:8080
ADMIN_PASSWORD=sandiku node server.js   # (opsional) tentukan sandi admin awal
```
**Mode pengembangan (tanpa sandi, hanya dari komputer ini):** `node server.js --dev` (Windows: `jalankan-dev.bat`). Data contoh terisi otomatis dan akun dipilih dari daftar di halaman login.

Login admin awal (mode normal): `admin@siakad.id` (sandi dicetak di konsol bila `ADMIN_PASSWORD` tidak diisi).
Windows: klik `jalankan-server.bat`. Docker: `docker build -t siakad . && docker run -p 8080:8080 -v siakad-data:/app/storage siakad`.
Untuk dipakai sungguhan, pasang di belakang HTTPS (lihat `Caddyfile`).

## Fitur
Dashboard • Pengumuman • Mahasiswa & Dosen • Kartu mahasiswa • **Pembayaran rinci** (uang pangkal, SPP, UTS, UAS, dst; cicilan; tunggakan) • Mata kuliah (Zoom/YouTube/materi) • **Absensi berkode presensi** •
Kuis & Soal • UTS/Evaluasi + **nilai otomatis Google Form** • Setoran tilawah • Latihan Baca • Kamus • **Hadits Arba'in (50 hadits, terjemah Indonesia)** • Berkas • Laporan • Notifikasi •
Pengaturan (bahasa Indonesia/Inggris/Arab, ukuran teks, aksesibilitas).

## Struktur
```text
server.js            Server statis + API (login, sinkronisasi, absensi, Google Form, berkas)
server/              auth, sync (hak akses per catatan), absen, gform, files, store, util
storage/             DATA (dibuat otomatis, jangan di-commit): db.json, auth.json, files/, backups/
index.html           Halaman utama (memuat skrip berurutan, tanpa ES Modules)
css/style.css        Tema, layout, komponen, RTL, responsif, print
js/core/             api.js (klien API + sinkronisasi), state.js, storage.js, i18n.js, arabic.js, recorder.js, constants.js
js/views/            Satu file per halaman
data/                Dataset kamus mufradat
docs/                BACKEND.md, DATA-MODEL.md, UX-REFINEMENT, PHASE2/PHASE4, AI-KOREKSI
supabase/, js/auth.js  Fondasi Supabase dari v2.0.1 – dipertahankan, TIDAK dimuat di versi ini
```

## Keamanan singkat
Sandi di-hash (scrypt), sesi cookie HttpOnly, login dibatasi percobaan, setiap catatan diperiksa kepemilikannya di server,
absensi hanya lewat API server dengan jam server. Batasan yang diketahui ada di bagian akhir `docs/BACKEND.md`.

## Hadits Arba'in (v2.3.1)
- Menu **Pembelajaran → Hadits Arba'in**: 50 hadits (42 Arba'in An-Nawawi + 8 tambahan Ibnu Rajab) dengan terjemah Indonesia dan keterangan perawi; cari berdasarkan nomor, kata, atau perawi; tombol Salin.
- Data: `data/arbain.json` (`no, bagian, teks, riwayat`). Sumber: berkas "Hadits Al Arba'in" terjemahan Marwan Hadidi, M.Pd.I. Untuk mengganti/menambah, cukup ubah berkas JSON ini (tidak perlu mengubah kode).
- Tombol **Jadikan latihan baca** mengisi judul, kategori "Hadis", referensi, dan terjemah di Latihan Baca; tempel teks Arab hadits itu, lalu Mulai Baca atau Simpan sebagai latihan.

### Teks Arab Hadits Arba'in
- Teks Arab (42 hadits Arba'in An-Nawawi) ada di `data/arbain-arab.json` (`[{no, arab}]`) dan tampil otomatis di setiap kartu hadits, tanpa perlu tombol muat atau internet. Untuk mengganti/menambah, ubah berkas JSON itu.
- Hadits 43–50 (tambahan Ibnu Rajab) belum punya teks Arab; tambahkan entri `{no, arab}` ke berkas yang sama.
- Periksa harakat dan isi teks sebelum dipakai mengajar (sumber berasal dari penyalinan Sunnah.com, lisensinya tidak dinyatakan jelas di repositorinya).
