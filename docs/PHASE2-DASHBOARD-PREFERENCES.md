# ANBI Academic System 2.0 — Tahap Dashboard & Preferensi

## Perubahan
- Dashboard dosen disederhanakan menjadi akses cepat jadwal, presensi, materi, dan penilaian.
- Menu Kamus Mufradat dan Latihan Baca tidak lagi ditampilkan pada navigasi dosen. Modul dan file sumber tetap dipertahankan.
- Dashboard mahasiswa menampilkan akses cepat ke materi, presensi, kuis/tugas, dan nilai akademik.
- Dashboard admin dan seluruh modul akademik lama tetap dipertahankan.
- Menu Pengaturan kini tersedia untuk admin, dosen, dan mahasiswa.
- Preferensi per akun: ukuran teks, bahasa pilihan (Indonesia/English/العربية), tema, dan pengurangan animasi. Preferensi disimpan terpisah di localStorage agar tidak mengubah data akademik.

## Batasan yang sengaja dinyatakan
- Pemilihan bahasa saat ini menyimpan preferensi bahasa dan atribut bahasa dokumen. Terjemahan seluruh halaman belum selesai; lokalisasi modul akan dikerjakan bertahap agar istilah akademik konsisten.
- Reset/ubah kata sandi belum diaktifkan. Login pada sumber saat ini masih mode demo: email dipakai untuk mengenali peran dan kolom kata sandi dinonaktifkan. Fitur reset kata sandi baru aman diaktifkan setelah autentikasi backend, verifikasi identitas, dan audit log tersedia.
- Preferensi tersimpan di browser/perangkat yang digunakan, belum tersinkron antarperangkat.

## Kompatibilitas dan pelestarian data
- Tidak ada koleksi data akademik yang dihapus atau diubah.
- Modul Kamus Mufradat dan Latihan Baca tetap ada dalam proyek dan data.
- Aturan akademik, backup, restore, dan reset data admin tetap dipertahankan.
- Perubahan preferensi disimpan pada key localStorage terpisah: `siakad_user_preferences_v1`.
