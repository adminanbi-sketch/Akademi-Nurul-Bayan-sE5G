# ANBI Academic System — Paket Tahap 4

## Termasuk
- Dashboard Admin, Dosen, dan Mahasiswa dipertahankan sebagai dashboard terpisah; pintasan diselaraskan dengan tugas tiap peran.
- Preferensi tema, ukuran teks, bahasa pilihan, dan pengurangan animasi disimpan per akun/peran di perangkat.
- Adapter Supabase Auth: login email/kata sandi, pemulihan sesi, logout, reset melalui email, dan ubah kata sandi saat sesi aktif.
- Profil peran terhubung melalui tabel `user_profiles` (`admin`, `dosen`, `mahasiswa`).
- Fondasi database PostgreSQL: `user_profiles`, `academic_records`, `audit_logs`, dan Row Level Security (RLS).
- Mode demo lokal tetap tersedia untuk menjaga alur uji coba lama.
- Penyempurnaan UI/UX: penerapan terjemahan antarmuka inti Indonesia/Inggris/Arab, arah RTL untuk Arab, dan penskalaan font pada elemen termasuk ukuran piksel inline.
- Halaman Materi Kuliah kini menyembunyikan sesi kosong secara default; pengelola dapat menampilkannya bila perlu. Kartu dan daftar materi dibuat lebih ringkas.

## Status penting sebelum operasional
1. Buka `supabase/config.js`, isi `url` dan `anonKey` dari Supabase Project Settings > API. Gunakan publishable/anon key saja; jangan pernah gunakan `service_role` key di browser.
2. Setelah SQL pada `supabase/migrations/20261210_anbi_auth_database.sql` dijalankan di Supabase SQL Editor, ubah `demoMode` menjadi `false`.
3. Buat akun pengguna pada Supabase Authentication > Users. Catat UUID setiap akun, lalu tautkan ke `user_profiles`. `student_id` dan `lecturer_id` harus cocok dengan ID pada data akademik lokal yang sudah ada.
4. Atur Authentication > URL Configuration: Site URL dan Redirect URLs ke domain aplikasi ANBI.
5. Uji akun Admin, Dosen, Mahasiswa, akun nonaktif, salah kata sandi, pemulihan kata sandi, dan pembatasan RLS sebelum digunakan untuk data nyata.

## Batas implementasi yang dinyatakan terbuka
- Data modul akademik yang ada masih menggunakan localStorage/IndexedDB agar data lama dan fitur lama tidak hilang. Tabel `academic_records` adalah fondasi aman untuk migrasi berikutnya, bukan klaim bahwa seluruh data sudah tersinkron ke cloud.
- Pembuatan akun oleh Admin belum disediakan dari browser. Pembuatan user Auth harus dilakukan melalui Supabase Dashboard atau Edge Function/server tepercaya; service_role key tidak boleh dibocorkan ke frontend.
- Dashboard memakai struktur data lama. Relasi KRS/enrolment belum ada di skema lokal, sehingga sistem belum mengklaim bahwa daftar mata kuliah mahasiswa adalah hasil KRS final.
- Terjemahan UI inti tersedia untuk menu, pengaturan, dan sejumlah label dashboard/materi. Belum semua teks dinamis dan istilah di setiap modul diterjemahkan; modul yang belum memiliki padanan akan tetap menampilkan bahasa sumbernya.
- Font size diterapkan ke elemen DOM yang dirender, termasuk elemen dengan ukuran piksel inline. Tetap perlu uji visual pada berbagai perangkat dan halaman yang memuat grafik atau komponen khusus.
- Uji sintaks dan integritas arsip bukan pengganti uji end-to-end di project Supabase dan browser.

## Data lama
Tidak ada perintah reset atau penghapusan data otomatis. Sebelum mengaktifkan Supabase, buat backup JSON dari menu Pengaturan Admin dan simpan salinan folder proyek.

## Membuat profil setelah akun Auth dibuat

Contoh perintah untuk menautkan UUID akun yang sudah dibuat di Authentication > Users (ganti email, nama, dan ID lokal sesuai data ANBI):

```sql
insert into public.user_profiles (id, role, display_name)
select id, 'admin', 'Admin Akademik'
from auth.users where email = 'admin@domain-anbi.ac.id'
on conflict (id) do update set role = excluded.role, display_name = excluded.display_name;

-- Untuk dosen:
insert into public.user_profiles (id, role, display_name, lecturer_id)
select id, 'dosen', 'Nama Dosen', 1
from auth.users where email = 'dosen@domain-anbi.ac.id';

-- Untuk mahasiswa:
insert into public.user_profiles (id, role, display_name, student_id)
select id, 'mahasiswa', 'Nama Mahasiswa', 1
from auth.users where email = 'mahasiswa@domain-anbi.ac.id';
```

Jalankan provisioning ini sebagai pengelola tepercaya di SQL Editor, bukan dari aplikasi browser. Pastikan ID dosen/mahasiswa sesuai ID lokal yang benar. Hindari membuat dua profil dengan ID lokal yang sama.
