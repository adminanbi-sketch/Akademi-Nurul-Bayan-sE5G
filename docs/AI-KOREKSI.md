# Latihan Baca: cara kerja & sambungan AI

## Yang berjalan sekarang (tanpa server)
1. **Mendengar**: pengenalan suara bawaan browser (`SpeechRecognition`, bahasa `ar-SA`; Chrome/Edge, butuh HTTPS & internet).
   Hasilnya teks Arab **tanpa harakat**. Mahasiswa boleh mengoreksi hasil dengar, atau mengetik bacaannya sendiri.
2. **Menulis**: hasil dengar ditampilkan dan dibandingkan dengan teks acuan.
3. **Menilai** (`js/core/arabic.js`, berbasis aturan, bisa diuji):
   - Ketepatan kata: kata benar / mirip (selisih 1 huruf) / salah / terlewat / tambahan. Variasi penulisan (أ إ آ ا, ى ي, ة ه) disamakan.
   - **I'rab** (harakat akhir) dan **shorof** (harakat tengah): dinilai **hanya jika bacaan diketik berharakat** dan teks latihan punya kunci harakat.
     Kata terakhir tidak dinilai i'rab-nya (boleh waqaf). Sukun diabaikan; tanwin fathah di atas alif = di atas huruf sebelumnya.
   - Masukan berupa daftar catatan per kata + tips.

**Batasan jujur**: pengenalan suara browser menormalkan bacaan, sehingga *kesalahan harakat saat diucapkan tidak terdeteksi dari suara*.
Penilaian harakat dari suara membutuhkan model audio khusus (tahap AI di bawah).

## Sambungan AI (opsional)
Isi `window.SiAkad.AI_ENDPOINT` (js/core/constants.js) dengan URL **server perantara milikmu**. Jangan menaruh kunci API di frontend.
Server (mis. Supabase Edge Function) menerima:

```json
POST {AI_ENDPOINT}
{ "teks": "كان اسم هذا الرجل آزر", "kunci": "كَانَ اسْمُ هَذَا الرَّجُلِ آزَرَ" | null,
  "transkrip": "كان اسم هذا الرجل", "mode_harakat": false, "skor_lokal": 80, "catatan": ["..."] }
```
dan membalas:
```json
{ "feedback": "penjelasan nahwu/shorof …", "tashkil": "كَانَ اسْمُ …", "skor": 92 }
```
Ketiga field opsional. Teks ditampilkan apa adanya (di-escape) di kartu "Masukan AI" dan disimpan pada `baca.ai`.
Jika server gagal/timeout (25 detik), aplikasi menampilkan penilaian otomatis saja.

**Privasi**: bila AI aktif, teks dan transkrip bacaan mahasiswa dikirim ke server perantara. Beri tahu pengguna.
