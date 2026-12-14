// js/constants.js - Konstanta & konfigurasi dasar SiAkad
window.SiAkad = window.SiAkad || {};

// Logo utama aplikasi (menggunakan file logo di folder img/)
window.SiAkad.LOGO = "img/logo.jpg";

window.SiAkad.SURAH_LIST = [
  "Al-Fatihah", "Al-Baqarah", "Ali Imran", "An-Nisa", "Al-Ma'idah", "Al-An'am",
  "Al-A'raf", "Al-Anfal", "At-Taubah", "Yunus", "Hud", "Yusuf", "Ar-Ra'd", "Ibrahim",
  "Al-Hijr", "An-Nahl", "Al-Isra", "Al-Kahfi", "Maryam", "Taha", "Al-Anbiya", "Al-Hajj",
  "Al-Mu'minun", "An-Nur", "Al-Furqan", "Asy-Syu'ara", "An-Naml", "Al-Qasas", "Al-'Ankabut",
  "Ar-Rum", "Luqman", "As-Sajdah", "Al-Ahzab", "Saba", "Fatir", "Yasin", "As-Saffat",
  "Sad", "Az-Zumar", "Gafir", "Fussilat", "Asy-Syura", "Az-Zukhruf", "Ad-Dukhan",
  "Al-Jasiyah", "Al-Ahqaf", "Muhammad", "Al-Fath", "Al-Hujurat", "Qaf", "Az-Zariyat",
  "At-Tur", "An-Najm", "Al-Qamar", "Ar-Rahman", "Al-Waqi'ah", "Al-Hadid", "Al-Mujadalah",
  "Al-Hasyr", "Al-Mumtahanah", "As-Saff", "Al-Jumu'ah", "Al-Munafiqun", "At-Tagabun",
  "At-Talaq", "At-Tahrim", "Al-Mulk", "Al-Qalam", "Al-Haqqah", "Al-Ma'arij", "Nuh",
  "Al-Jinn", "Al-Muzzammil", "Al-Muddassir", "Al-Qiyamah", "Al-Insan", "Al-Mursalat",
  "An-Naba", "An-Nazi'at", "'Abasa", "At-Takwir", "Al-Infitar", "Al-Mutaffifin",
  "Al-Insyiqaq", "Al-Buruj", "At-Tariq", "Al-A'la", "Al-Gasyiyah", "Al-Fajr",
  "Al-Balad", "Asy-Syams", "Al-Lail", "Ad-Duha", "Asy-Syarh", "At-Tin", "Al-'Alaq",
  "Al-Qadr", "Al-Bayyinah", "Az-Zalzalah", "Al-'Adiyat", "Al-Qari'ah", "At-Takasur",
  "Al-'Asr", "Al-Humazah", "Al-Fil", "Quraisy", "Al-Ma'un", "Al-Kausar", "Al-Kafirun",
  "An-Nasr", "Al-Masad", "Al-Ikhlas", "Al-Falaq", "An-Nas"
];

window.SiAkad.STORAGE_KEY = "siakad_v1";

(function() {
const ICON = {
  dash: `<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>`,
  inf: `<path d="m3 11 18-5v12L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>`,
  mhs: `<path d="M22 10 12 5 2 10l10 5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/>`,
  dsn: `<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>`,
  idc: `<rect x="2" y="5" width="20" height="14" rx="2.5"/><circle cx="8" cy="12" r="2"/><path d="M13 10h5M13 14h5"/>`,
  mk: `<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>`,
  abs: `<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>`,
  kz: `<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M9 8h6M9 12h6M9 16h4"/>`,
  uts: `<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>`,
  set: `<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>`,
  bac: `<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M9 8h6M9 12h4"/>`,
  arb: `<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z"/><path d="M9 9h6M9 13h6"/>`,
  kms: `<path d="M4 19.5V5a2 2 0 0 1 2-2h13v14H6a2 2 0 0 0-2 2.5z"/><path d="m12 7-3 7m3-7 3 7m-4.5-2.5h3"/>`,
  fil: `<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>`,
  lap: `<path d="M3 3v18h18"/><path d="M8 17v-5M13 17V8M18 17v-8"/>`,
  ntf: `<path d="M6 9a6 6 0 0 1 12 0c0 6 3 7 3 8H3c0-1 3-2 3-8z"/><path d="M10 21a2 2 0 0 0 4 0"/>`,
  cfg: `<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>`,
  mat: `<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M8 9h8M8 12h5"/>`,
  menu: `<path d="M4 7h16M4 12h16M4 17h16"/>`,
  sun: `<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`,
  out: `<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>`,
  chev: `<path d="m15 6-6 6 6 6"/>`,
  down: `<path d="m6 9 6 6 6-6"/>`,
  cal: `<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18M8 3v4M16 3v4"/>`,
  wal: `<rect x="2" y="6" width="20" height="14" rx="2.5"/><path d="M2 10h20M6 15h4"/>`,
  chk: `<path d="m5 12 5 5 9-10"/>`,
  star: `<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>`,
  pdf: `<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>`,
  vid: `<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z"/>`,
  lnk: `<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>`,
  dl: `<path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/>`,
  up: `<path d="M12 16V5m0 0-4 4m4-4 4 4M5 20h14"/>`,
  plus: `<path d="M12 5v14M5 12h14"/>`,
  trash: `<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>`,
  cam: `<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="12" cy="12" r="3"/>`,
  warn: `<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17.5v.5"/>`,
  more: `<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>`
};
const svg = (k, n) => `<svg viewBox="0 0 24 24" width="${n || 19}" height="${n || 19}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

window.SiAkad.icon = (k, n) => svg(k, n);
window.SiAkad.NAV_ITEMS = [
  ["dash", svg("dash"), "Dashboard"],
  ["inf", svg("inf"), "Pengumuman"],
  ["mhs", svg("mhs"), "Mahasiswa"],
  ["dsn", svg("dsn"), "Dosen"],
  ["idc", svg("idc"), "ID Card"],
  ["byr", svg("wal"), "Pembayaran"],
  ["mk", svg("mk"), "Mata Kuliah"],
  ["materi", svg("mat"), "Materi Kuliah"],
  ["abs", svg("abs"), "Absensi"],
  ["kz", svg("kz"), "Kuis & Soal"],
  ["uts", svg("uts"), "UTS / Evaluasi"],
  ["set", svg("set"), "Setoran Tilawah"],
  ["bac", svg("bac"), "Latihan Baca"],
  ["arb", svg("arb"), "Hadits Arba'in"],
  ["kms", svg("kms"), "Kamus Mufradat"],
  ["fil", svg("fil"), "Berkas"],
  ["lap", svg("lap"), "Laporan"],
  ["ntf", svg("ntf"), "Notifikasi"],
  ["cfg", svg("cfg"), "Pengaturan"]
];
})();

// Alamat server perantara AI (opsional, Tahap 2). Kosong = koreksi otomatis berbasis aturan saja.
// Lihat docs/AI-KOREKSI.md untuk format permintaan/jawaban.
window.SiAkad.AI_ENDPOINT = "";