# Backend, keamanan, pembayaran, dan nilai Google Form (v2.2.0)

Server `server.js` (Node 18+, tanpa dependensi) kini melayani berkas statis **dan** API. Semua keputusan penting diambil di server, bukan di browser.

## Yang diperbaiki
| Masalah lama | Perbaikan |
|---|---|
| Jam kelas dicek dengan jam perangkat | Jendela absen dihitung dengan **jam server** (zona `APP_TZ`, bawaan Asia/Jakarta). Mengubah jam HP/laptop tidak berpengaruh. |
| "Hadir" = menekan tombol | Mode `kode` (bawaan): dosen membuka presensi dan menampilkan **kode 6 angka yang berganti tiap menit**; mahasiswa memasukkannya di menu Absensi. Tombol Zoom/YouTube hanya membuka tautan. |
| Tanpa backend & login sungguhan | Login email + kata sandi (scrypt), sesi cookie HttpOnly, pembatasan percobaan login, hak akses per catatan, data di server. |
| Nilai Google Form diinput manual | Skor kuis Google Form dikirim otomatis ke server (webhook) dan langsung menjadi nilai. Cadangan: impor CSV. |

## Mode pengembangan
`node server.js --dev` (atau `jalankan-dev.bat` / `./jalankan-dev.sh`): hanya menerima koneksi dari komputer ini, login tanpa sandi (pilih akun di halaman login), dan data contoh terisi otomatis. Tanpa `--dev`, endpoint ini tidak aktif dan login memakai sandi.

## Pembayaran
Menu **Pembayaran** (admin & mahasiswa). Admin mengatur *jenis pembayaran* (uang pangkal, SPP semester, uang UTS, uang UAS, atau jenis lain; nominal bawaan; sekali bayar/setiap semester), menerbitkan *tagihan* ke semua mahasiswa aktif atau satu orang (tagihan ganda dicegah), mencatat pembayaran/cicilan (tanggal, metode, catatan), dan mengunduh CSV. Status per tagihan: Belum / Sebagian / Lunas; ada jatuh tempo opsional. Mahasiswa hanya melihat tagihannya; dosen tidak melihat data keuangan; hanya admin yang bisa menulis (ditegakkan server). Status "Lunas/Belum" lama di data mahasiswa otomatis mengikuti tagihan bila sudah ada tagihan; bila belum, status lama dipakai. Pembayaran hanya *menandai*; belum ada penguncian akses ujian.

## Menjalankan
```
node server.js            # lalu buka http://localhost:8080
ADMIN_PASSWORD=xxx node server.js   # tentukan sandi admin awal (bila tidak, dibuat acak & dicetak di konsol)
node server.js --set-admin-password SANDIBARU
```
Login pertama: `admin@siakad.id`. Setelah masuk, admin diminta mengisi data awal (impor data lama di browser, atau data contoh). Lalu **Pengaturan → Akun & keamanan → "Buat kata sandi untuk akun yang belum punya"** untuk membuat sandi semua dosen/mahasiswa (diunduh sebagai CSV). Satu akun: tombol 🔑 di menu Mahasiswa/Dosen.

Variabel lingkungan: `PORT`, `HOST` (`0.0.0.0` agar bisa diakses jaringan), `DATA_DIR` (bawaan `./storage`), `APP_TZ`, `TRUST_PROXY=1` (di belakang proxy HTTPS), `COOKIE_SECURE=1`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.

## Data
Folder `storage/` (cadangkan!): `db.json` (data akademik), `auth.json` (hash sandi & sesi), `secrets.json` (token), `files/` (materi, tugas, rekaman), `backups/` (salinan harian otomatis, 14 terakhir). Folder ini tidak pernah dilayani lewat web.

## Hak akses (ditegakkan server)
- Mahasiswa hanya menerima & mengubah datanya sendiri; tidak bisa menulis nilai, absensi, pengaturan, atau data orang lain.
- Dosen hanya untuk mata kuliah yang diampunya. Admin penuh.
- Absensi **hanya** lewat endpoint `/api/absen/*` (identitas dari sesi, bukan kiriman klien).
- Nilai bersumber Google Form tidak bisa dipalsukan klien. Koreksi manual dosen menimpa nilai Google Form dan tidak ditimpa lagi oleh Google Form.

## Nilai otomatis dari Google Form
1. Menu **Evaluasi**: isi tautan Google Form, pilih jenis nilai (UTS/UAS/Tugas) dan kebijakan bila mengerjakan berulang, klik **Simpan**, lalu **Sambungkan**.
2. Di Google Form: aktifkan *Jadikan kuis* dan *Kumpulkan alamat email*. Email harus sama dengan email mahasiswa di aplikasi.
3. Buka ⋮ → Editor skrip, tempel kode dari aplikasi, jalankan fungsi `pasangTrigger` sekali, setujui izin.
4. Setiap jawaban baru langsung menjadi nilai. Soal esai: setelah dinilai di Google Form, jalankan `kirimSemuaNilai`.
Syarat: server beralamat **HTTPS publik**. Untuk server lokal gunakan **Impor CSV** (tab Tanggapan → unduh CSV).

## Batasan yang masih ada
- Kode presensi bisa diteruskan oleh teman yang sedang hadir. Bukti terkuat butuh data peserta dari Zoom sendiri (API Zoom).
- Kunci jawaban kuis aplikasi masih dikirim ke browser dan dinilai di klien. Pemindahan penilaian ke server adalah tahap berikutnya.
- Satu proses server, penyimpanan berkas JSON: cocok untuk ratusan pengguna, bukan ribuan serentak.
- `supabase/` dan `js/auth.js` dipertahankan tetapi **tidak dimuat** (tidak dipakai di versi ini).

## Pengujian
`node tests/api.test.js` (74 uji API: login, hak akses, absensi, Google Form, berkas) dan `python3 tests/browser_test.py` (uji browser Playwright: login, semua halaman admin, absensi berkode dua pengguna, Google Form, pembayaran, bahasa/ukuran teks). Keduanya memakai folder data sementara.
