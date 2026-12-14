# Model Data SiAkad (skema v3)

Seluruh data disimpan sebagai satu objek JSON (`localStorage`, kunci `siakad_v1`) dengan `v: 3`.
Berkas (file) disimpan terpisah di IndexedDB `siakad_files` dan hanya **direferensikan lewat `id`** dari data ini.
Dokumen ini adalah acuan untuk tahap pembuatan SQL (Supabase).

## Koleksi

| Koleksi | Field | Catatan |
|---|---|---|
| `dosen` | `id, nama, email` | Email = identitas login dosen |
| `mhs` | `id, nim, nama, email, ortu, foto` | `nim` & `email` harus unik |
| `mk` | `id, nama, dosen_id, jadwal, zoom, yt, gform, files[], utFiles{}` | `jadwal` format `Hari, HH:MM-HH:MM`. Field lama `dosen` (nama) hanya cadangan migrasi |
| `mk.files[]` | `t, id(blob), n, ty, size, d` | Materi per MK |
| `mk.utFiles{mhsId}` | `id(blob), n, size, s, d` | Tugas/rekaman UTS (1 per mahasiswa per MK) |
| `umum[]` | sama seperti `mk.files[]` | Folder berkas umum |
| `absen` | `m, mk, d, w, via, st` | `st`: Hadir/Izin/Sakit/Alpa. `via`: Zoom/YouTube/Manual/Auto-Join. Unik per (m, mk, d) |
| `nilai` | `m, k, j, n` | `j`: tugas / uts / uas (komponen **kuis dihitung otomatis** dari `hasil`). Unik per (m, k, j) |
| `kuis` | `id, mk, judul, durasi, buka, soal[]` | |
| `kuis.soal[]` | `id, t(pg/esai), q, o[], k, poin` | `o` & `k` (indeks kunci) hanya untuk `pg` |
| `hasil` | `id, kuis, m, jawab{}, es{}, skor, status, d, w, mulai` | `status`: berjalan / menunggu / selesai. Satu percobaan per (kuis, m) |
| `setor` | `id, d, m, j, s, z, a, c, tj, mk, kl, avg, st, rec(blob)` | Setoran tilawah; `st`: menunggu / dinilai |
| `latihan` | `id, judul, kat, mk, by, d, teks` | Teks latihan baca **berharakat** (kunci). `by` = `role:id` pembuat. Mahasiswa hanya melihat versi gundul |
| `baca` | `id, m, lat, judul, teks, kunci, tr, via, skor, mode, rinci{kata,irab,tengah}, d, w, rec(blob), ai` | Hasil latihan baca mahasiswa. `via`: suara / suara (diedit) / ketik. `lat`=0 untuk teks sendiri. `ai` = masukan AI (opsional) |
| `kamus` | `id, u, ar, arti, jenis, akar?, contoh?` | `u`: `umum` (semua pengguna) atau `role:id` (pribadi). `akar` & `contoh` opsional (tidak disimpan bila kosong). Kata unik per `u` (dibandingkan tanpa harakat) |
| `hafal` | `{ "role:id": [idKamus] }` | Kata yang sudah dihafal per pengguna |
| `info` | `id, judul, isi, d, by` | Pengumuman |
| `notif` | `id, t, d, w, r, to, rb{}` | `to`: `all` / `staff` / id mahasiswa. `rb` = penanda baca per pengguna |
| `cfg` | `pertemuan, minHadir, bobot{tugas,kuis,uts,uas}` | Bobot harus berjumlah 100 |
| `seq` | `{koleksi: idTerakhir}` | ID tidak pernah dipakai ulang |

## Aturan yang sudah diterapkan di kode
- **Relasi lewat id**: `mk.dosen_id → dosen.id`, `absen.m → mhs.id`, `absen.mk → mk.id`, `nilai.m/k`, `hasil.kuis/m`.
- **Hapus berantai**: `removeMhs` & `removeMk` (state.js) menghapus data turunan dan blob file terkait.
- **Hak akses**: admin semua; dosen hanya MK miliknya (`mkSaya`, `canManageMk`); mahasiswa hanya data sendiri.
- **Kehadiran & nilai akhir** dihitung di satu tempat (`state.js`: `persenHadir`, `layakHadir`, `nilaiAkhir`) mengikuti `cfg`.
- **Migrasi**: `migrate()` menaikkan data lama ke skema v2 setiap kali aplikasi dibuka.

## Belum ada (keputusan desain yang perlu ditentukan)
- Relasi mahasiswa ↔ mata kuliah (KRS/enrollment): saat ini semua mahasiswa dianggap mengikuti semua MK.
- Semester / tahun ajaran.
- Kata sandi & sesi login yang aman (login saat ini hanya mencocokkan email, mode demo).
