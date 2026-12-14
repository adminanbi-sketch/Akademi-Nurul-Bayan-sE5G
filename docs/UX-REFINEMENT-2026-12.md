# Catatan Perbaikan UI/UX — 10 Desember 2026

## Bahasa antarmuka
- Menambahkan lapisan i18n untuk teks antarmuka inti dalam Bahasa Indonesia, English, dan العربية.
- Pilihan bahasa diterapkan ulang sesudah setiap render halaman, bukan hanya disimpan sebagai preferensi.
- Bahasa Arab mengaktifkan `dir="rtl"` pada dokumen dan area aplikasi.
- Terjemahan belum mencakup seluruh teks dinamis dan istilah khusus di semua modul; teks yang belum memiliki padanan tetap memakai bahasa sumber.

## Ukuran huruf
- Skala kecil diturunkan menjadi 82%; normal 100%; besar 112%; sangat besar 124%.
- Penskalaan dilakukan pada elemen yang sudah dirender, termasuk elemen dengan `font-size` inline dalam satuan px.
- Nilai font asli dipulihkan sebelum skala baru diterapkan agar perubahan berulang tidak menumpuk.

## Pengurangan scroll
- Halaman Materi Kuliah hanya menampilkan pertemuan yang memiliki materi secara default.
- Dosen/Admin dapat memilih untuk menampilkan pertemuan kosong saat dibutuhkan.
- Header, tombol, baris materi, kartu, dan jarak antar elemen dibuat lebih padat.
- Pada layar lebar, pilihan mata kuliah dapat membungkus ke baris berikutnya; pada ponsel tetap dapat digeser horizontal.

## Batas pengujian
- Pemeriksaan sintaks seluruh JavaScript dan server berhasil.
- Arsip diperiksa integritasnya.
- Pengujian browser visual lintas perangkat belum dilakukan di lingkungan ini. Mohon uji pada perangkat desktop dan ponsel; kirimkan tangkapan layar bila ada teks yang belum diterjemahkan, ukuran yang tidak konsisten, atau layout RTL yang kurang tepat.
