// js/state.js - State global, skema data (v2), migrasi, helper akademik & notifikasi
window.SiAkad = window.SiAkad || {};

(function(App) {
  const STORAGE_KEY = App.STORAGE_KEY || "siakad_v1";
  const SCHEMA = 3;
  const ADMIN_EMAIL = "admin@siakad.id";
  const COLLECTIONS = ["dosen", "mhs", "mk", "absen", "nilai", "setor", "notif", "kuis", "hasil", "info", "umum", "latihan", "baca", "kamus", "jenisBayar", "tagihan"];
  const JENIS_NILAI = [["tugas", "Tugas"], ["kuis", "Kuis"], ["uts", "UTS"], ["uas", "UAS"]];

  // Tanggal & jam LOKAL (bukan UTC, supaya absen pagi tidak tercatat di hari kemarin)
  const pad = (n) => String(n).padStart(2, "0");
  // Tampilan memakai jam server (selisih dihitung dari setiap respons API). Penegakan absensi sepenuhnya di server.
  const nowD = () => new Date(Date.now() + (App.skew || 0));
  const today = () => { const d = nowD(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const timeNow = () => { const d = nowD(); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };

  const escapeHtml = (str) => String(str ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  // Hanya izinkan tautan http/https (cegah javascript: dsb.)
  const safeUrl = (u) => {
    u = String(u ?? "").trim();
    if (!u) return "";
    try { const x = new URL(u); return (x.protocol === "http:" || x.protocol === "https:") ? x.href : ""; } catch (e) { return ""; }
  };

  const S = { v: "dash", me: null, role: null, logged: false, q: "", open: false, mkx: null, edit: null };

  // Jenis pembayaran bawaan (nominal contoh; admin menyesuaikan di menu Pembayaran)
  const jenisStandar = () => [
    { id: 1, nama: "Uang Pangkal", nominal: 2500000, periode: "sekali", ket: "Dibayar sekali saat masuk", aktif: true },
    { id: 2, nama: "SPP Semester", nominal: 1500000, periode: "semester", ket: "Biaya pendidikan per semester", aktif: true },
    { id: 3, nama: "Uang UTS", nominal: 150000, periode: "semester", ket: "Ujian Tengah Semester", aktif: true },
    { id: 4, nama: "Uang UAS", nominal: 150000, periode: "semester", ket: "Ujian Akhir Semester", aktif: true }
  ];
  const defaultCfg = () => ({ semester: "Ganjil 2026/2027", absenAwal: 15, absenAkhir: 15, absenMode: "kode", pertemuan: 10, minHadir: 80, bobot: { tugas: 20, kuis: 20, uts: 30, uas: 30 } });

  // Data contoh Latihan Baca (teks berharakat = kunci jawaban)
  const seedLatihan = () => [
    { id: 1, judul: "Kana dan saudaranya", kat: "Nahwu", mk: null, by: "admin:admin", d: today(), teks: "كَانَ اسْمُ هَذَا الرَّجُلِ آزَرَ" },
    { id: 2, judul: "Al-Fatihah ayat 2", kat: "Nahwu", mk: null, by: "admin:admin", d: today(), teks: "الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ" },
    { id: 3, judul: "Fi'il dan fa'il", kat: "Shorof", mk: null, by: "admin:admin", d: today(), teks: "ذَهَبَ الطَّالِبُ إِلَى الْمَدْرَسَةِ" },
    { id: 4, judul: "Mubtada' dan khabar", kat: "Nahwu", mk: null, by: "admin:admin", d: today(), teks: "الْعِلْمُ نُورٌ وَالْجَهْلُ ظَلَامٌ" }
  ];
  // Kamus mufradat dasar (u: "umum" = terlihat semua pengguna)
  const seedKamus = () => [
    ["كِتَابٌ", "buku", "isim", "ك-ت-ب"], ["قَلَمٌ", "pena", "isim", "ق-ل-م"], ["مَدْرَسَةٌ", "sekolah", "isim", "د-ر-س"],
    ["مَسْجِدٌ", "masjid", "isim", "س-ج-د"], ["بَيْتٌ", "rumah", "isim", "ب-ي-ت"], ["رَجُلٌ", "laki-laki", "isim", "ر-ج-ل"],
    ["طَالِبٌ", "pelajar (laki-laki)", "isim", "ط-ل-ب"], ["مُدَرِّسٌ", "guru (laki-laki)", "isim", "د-ر-س"], ["مَاءٌ", "air", "isim", "م-و-ه"],
    ["بَابٌ", "pintu", "isim", "ب-و-ب"], ["عِلْمٌ", "ilmu", "isim", "ع-ل-م"], ["صَلَاةٌ", "shalat", "isim", "ص-ل-و"],
    ["ذَهَبَ", "pergi", "fi'il", "ذ-ه-ب"], ["كَتَبَ", "menulis", "fi'il", "ك-ت-ب"], ["قَرَأَ", "membaca", "fi'il", "ق-ر-أ"],
    ["جَلَسَ", "duduk", "fi'il", "ج-ل-س"], ["فَتَحَ", "membuka", "fi'il", "ف-ت-ح"], ["دَخَلَ", "masuk", "fi'il", "د-خ-ل"],
    ["خَرَجَ", "keluar", "fi'il", "خ-ر-ج"], ["عَلِمَ", "mengetahui", "fi'il", "ع-ل-م"], ["كَانَ", "adalah / pernah ada (kana)", "fi'il", "ك-و-ن"],
    ["مِنْ", "dari", "harf", ""], ["إِلَى", "ke / sampai", "harf", ""], ["فِي", "di dalam", "harf", ""], ["عَلَى", "di atas / atas", "harf", ""],
    ["هَذَا", "ini (laki-laki)", "isim", ""], ["ذَلِكَ", "itu (jauh)", "isim", ""]
  ].map((a, i) => { const x = { id: i + 1, u: "umum", ar: a[0], arti: a[1], jenis: a[2] }; if (a[3]) x.akar = a[3]; return x; });

  const seed = () => {
    const dosen = [
      { id: 1, nama: "Ustadz Abdullah Sahl, Lc", email: "abdullah@siakad.id" },
      { id: 2, nama: "Ustadz Moh. Zamzamy Al Islamy, Lc", email: "zamzamy@siakad.id" },
      { id: 3, nama: "Ustadz Tajudin, Lc., M.Pd", email: "" },
      { id: 4, nama: "Syaikh Ahmad Kamaly Al-Misry, M.Ag", email: "" },
      { id: 5, nama: "Ustadz Rezky Budiawan", email: "" },
      { id: 6, nama: "Ustadz Deni Irawan, Lc", email: "" }
    ];
    const D = (id) => dosen.find((d) => d.id === id);
    const mk = (id, nama, did, jadwal, zoom) => ({ id, nama, dosen_id: did, dosen: D(did).nama, jadwal: jadwal || "", zoom: zoom || "", yt: "", gform: "", files: [], materi: [] });
    return {
      v: SCHEMA, th: "auto", inst: "Akademi Nurul Bayan", cfg: defaultCfg(), seq: {},
      dosen,
      mhs: [
        { id: 1, nim: "2026001", nama: "Ahmad Fauzi", email: "ahmad@mail.com", ortu: "Bpk. Yusuf", foto: "", status: "Aktif", adm: "lunas" },
        { id: 2, nim: "2026002", nama: "Siti Aisyah", email: "aisyah@mail.com", ortu: "Bpk. Hasan", foto: "", status: "Aktif", adm: "belum" }
      ],
      // Jadwal berformat "Hari, HH:MM-HH:MM" (dibuat otomatis dari form MK)
      mk: [
        mk(1, "Fiqih", 1, "Senin, 08:00-09:30", "https://us06web.zoom.us/j/8845119628"),
        mk(2, "Hadist", 2, "Selasa, 10:00-11:30", "https://us06web.zoom.us/j/4625237062"),
        mk(3, "Tafsir", 3), mk(4, "Metode Nurul Bayan", 4), mk(5, "Bahasa Arab", 2),
        mk(6, "Khatmah Tilawah", 5), mk(7, "Dirosatul Mutun", 6), mk(8, "Penyetaran S1", 2), mk(9, "Tahfidzul Qur'an", 5)
      ],
      absen: [], nilai: [], setor: [], kuis: [], hasil: [], info: [], umum: [],
      latihan: seedLatihan(), baca: [], kamus: seedKamus(), hafal: {},
      jenisBayar: jenisStandar(), tagihan: [],
      notif: [{ id: 1, t: "Selamat datang di SiAkad.", d: today(), r: 0, to: "all" }]
    };
  };

  const maxId = (arr) => arr.reduce((m, i) => Math.max(m, +i.id || 0), 0);

  // ---------- Migrasi / normalisasi data lama -> skema v2 ----------
  function migrate(raw) {
    const base = seed();
    const d = Object.assign({}, base, (raw && typeof raw === "object") ? raw : {});
    COLLECTIONS.forEach((k) => { if (!Array.isArray(d[k])) d[k] = base[k]; });
    d.cfg = Object.assign(defaultCfg(), d.cfg || {});
    d.cfg.bobot = Object.assign(defaultCfg().bobot, d.cfg.bobot || {});
    // Absensi: beri nomor pertemuan (p) pada catatan lama berdasarkan urutan tanggal per mata kuliah
    (d.absen || []).forEach((a) => { if (a.v === undefined) a.v = 1; });
    const tglMk = {};
    (d.absen || []).forEach((a) => { (tglMk[a.mk] = tglMk[a.mk] || new Set()).add(a.d); });
    Object.keys(tglMk).forEach((mk) => { const tg = [...tglMk[mk]].sort(); d.absen.filter((a) => a.mk == mk && !a.p).forEach((a) => { a.p = tg.indexOf(a.d) + 1; }); });
    d.seq = d.seq || {};
    if (!d.hafal || typeof d.hafal !== "object" || Array.isArray(d.hafal)) d.hafal = {};
    if (!raw || !Array.isArray(raw.kamus)) d.kamus = [];
    if (!raw || !Array.isArray(raw.latihan)) d.latihan = [];
    // Padatkan kamus lama: buang field kosong & tanggal (hemat ruang penyimpanan)
    d.kamus.forEach((x) => { delete x.d; if (!x.akar) delete x.akar; if (!x.contoh) delete x.contoh; });
    // Hubungkan MK -> dosen lewat id (data lama hanya menyimpan nama)
    d.mk.forEach((k) => {
      if (!k.dosen_id && k.dosen) {
        const nm = String(k.dosen).trim().toLowerCase();
        let ds = d.dosen.find((x) => String(x.nama).trim().toLowerCase() === nm);
        if (!ds) { ds = { id: maxId(d.dosen) + 1, nama: String(k.dosen).trim(), email: "" }; d.dosen.push(ds); }
        k.dosen_id = ds.id;
      }
      if (!Array.isArray(k.files)) k.files = [];
      if (!Array.isArray(k.materi)) k.materi = [];
    });
    d.mhs.forEach((m) => { if (!m.status) m.status = "Aktif"; if (!m.adm) m.adm = "lunas"; });
    d.nilai.forEach((n) => { if (!n.j) n.j = "uts"; });
    d.absen.forEach((a) => { if (!a.st) a.st = "Hadir"; });
    d.setor.forEach((s) => { if (!s.st) s.st = "dinilai"; });
    d.notif.forEach((n) => { if (n.to === undefined) n.to = "all"; });
    d.v = SCHEMA;
    return d;
  }

  // Data kosong untuk layar login / setelah keluar (tidak ada data milik pengguna sebelumnya)
  const blank = () => { const b = seed(); COLLECTIONS.forEach((k) => { b[k] = []; }); b.hafal = {}; b.cfg = defaultCfg(); return b; };
  let db = blank();

  // Buka ulang halaman: bila cookie sesi masih sah, langsung masuk (data diambil dari server)
  async function loadData() {
    try {
      const s = await App.api("GET", "/api/session", undefined, { quiet: true });
      App.devMode = !!(s && s.dev);
      if (App.devMode && !s.logged) { try { App.devAccounts = (await App.api("GET", "/api/dev/accounts", undefined, { quiet: true })).akun; } catch (e) {} }
      if (s && s.logged) {
        S.role = s.role; S.me = s.me; S.logged = true; S.v = "dash";
        await App.loadFromServer();
        App.startPolling();
        return;
      }
    } catch (e) {}
    S.logged = false;
  }

  // Semua perubahan data dikirim ke server (server memeriksa hak akses setiap catatan)
  function saveData() { if (S.logged) App.scheduleSync(); }

  function resetSession() {
    if (App.stopPolling) App.stopPolling();
    S.logged = false; S.role = null; S.me = null; S.q = ""; S.open = false; S.v = "dash";
    db = blank(); App.db = db;
  }

  // ---------- Helper umum ----------
  const getMhs = (id) => db.mhs.find((m) => m.id == id) || { nama: "(dihapus)", nim: "-" };
  const getMk = (id) => db.mk.find((m) => m.id == id) || { nama: "(dihapus)" };
  const getDosen = (id) => db.dosen.find((d) => d.id == id) || null;
  const dosenNama = (k) => { const d = getDosen(k.dosen_id); return d ? d.nama : (k.dosen || "-"); };

  // ID berikutnya: tidak pernah memakai ulang ID yang sudah dihapus
  const nextId = (arr) => {
    const max = maxId(arr);
    const key = Object.keys(db).find((k) => db[k] === arr);
    if (!key) return max + 1;
    db.seq = db.seq || {};
    const n = Math.max(db.seq[key] || 0, max) + 1;
    db.seq[key] = n;
    return n;
  };

  const calculateGrade = (score) => {
    if (score >= 85) return "A"; if (score >= 75) return "B";
    if (score >= 65) return "C"; if (score >= 50) return "D"; return "E";
  };

  // ---------- Hak akses ----------
  const isAdmin = () => S.role === "admin";
  const isStaff = () => S.role === "admin" || S.role === "dosen";
  // MK yang boleh dikelola user saat ini (admin: semua, dosen: miliknya)
  const mkSaya = () => isAdmin() ? db.mk : (S.role === "dosen" ? db.mk.filter((k) => k.dosen_id == S.me) : []);
  const canManageMk = (k) => isAdmin() || (S.role === "dosen" && k.dosen_id == S.me);

  // Email harus unik di seluruh akun (admin, dosen, mahasiswa)
  function emailTaken(email, type, id) {
    const e = String(email || "").trim().toLowerCase();
    if (!e) return false;
    if (e === ADMIN_EMAIL) return true;
    if (db.dosen.some((d) => String(d.email || "").toLowerCase() === e && !(type === "dosen" && d.id == id))) return true;
    return db.mhs.some((m) => String(m.email || "").toLowerCase() === e && !(type === "mhs" && m.id == id));
  }

  // ---------- Kehadiran & nilai (mengikuti pengaturan) ----------
  const cfg = () => db.cfg;
  const hadirCount = (m, k) => db.absen.filter((a) => a.m == m && a.mk == k && (a.st || "Hadir") === "Hadir").length;
  const persenHadir = (m, k) => Math.min(100, Math.round((hadirCount(m, k) / (cfg().pertemuan || 10)) * 100));
  const layakHadir = (m, k) => persenHadir(m, k) >= cfg().minHadir;

  function nilaiKomp(m, k, j) {
    if (j === "kuis") { // rata-rata kuis yang sudah selesai dinilai
      const ids = db.kuis.filter((q) => q.mk == k).map((q) => q.id);
      const hs = db.hasil.filter((h) => h.m == m && ids.includes(h.kuis) && h.status === "selesai");
      return hs.length ? Math.round(hs.reduce((a, h) => a + h.skor, 0) / hs.length) : null;
    }
    const n = db.nilai.find((x) => x.m == m && x.k == k && x.j === j);
    return n ? n.n : null;
  }
  // Rata-rata berbobot dari komponen yang sudah ada nilainya
  function nilaiAkhir(m, k) {
    let sum = 0, w = 0;
    JENIS_NILAI.forEach(([j]) => {
      const v = nilaiKomp(m, k, j), b = +cfg().bobot[j] || 0;
      if (v !== null && b > 0) { sum += v * b; w += b; }
    });
    return w ? Math.round(sum / w) : null;
  }

  // ---------- Notifikasi bertarget ----------
  // to: "all" | "staff" | id mahasiswa
  function addNotification(text, to) {
    db.notif.unshift({ id: nextId(db.notif), t: text, d: today(), w: timeNow(), r: 0, to: to === undefined ? "all" : to });
    if (db.notif.length > 200) db.notif.length = 200;
    saveData();
  }
  // ---------- Pembayaran ----------
  const dibayar = (t) => (t.bayar || []).reduce((a, b) => a + (+b.n || 0), 0);
  const statusTagihan = (t) => { const p = dibayar(t); return p >= t.nominal ? "lunas" : p > 0 ? "sebagian" : "belum"; };
  // Ringkasan keuangan satu mahasiswa. Bila belum ada tagihan, dipakai status lama (m.adm).
  function ringkasBayar(mid) {
    const list = db.tagihan.filter((t) => t.m == mid);
    const total = list.reduce((a, t) => a + t.nominal, 0), paid = list.reduce((a, t) => a + Math.min(dibayar(t), t.nominal), 0);
    return { ada: list.length > 0, total, paid, sisa: Math.max(0, total - paid), belum: list.filter((t) => statusTagihan(t) !== "lunas").length };
  }
  function admLunas(m) { const r = ringkasBayar(m.id); return r.ada ? r.sisa <= 0 : m.adm !== "belum"; }
  const rupiah = (n) => "Rp " + new Intl.NumberFormat("id-ID").format(Math.round(+n || 0));
  const userKey = () => S.role + ":" + S.me;
  const notifVisible = (n) => n.to === "all" || n.to === undefined ||
    (n.to === "staff" ? S.role !== "mahasiswa" : (S.role === "mahasiswa" && n.to == S.me));
  const notifUnread = (n) => !n.r && !(n.rb && n.rb[userKey()]);
  const unreadCount = () => db.notif.filter((n) => notifVisible(n) && notifUnread(n)).length;
  function markAllRead() {
    db.notif.filter(notifVisible).forEach((n) => { n.rb = n.rb || {}; n.rb[userKey()] = 1; });
    saveData();
  }

  // ---------- Hapus berantai (tanpa data yatim) ----------
  const dropBlob = (id) => { if (id && App.fs) { try { App.fs.del(id).catch(() => {}); } catch (e) {} } };

  function removeMhs(id) {
    db.setor.filter((s) => s.m == id).forEach((s) => dropBlob(s.rec));
    db.mk.forEach((k) => { const f = k.utFiles && k.utFiles[id]; if (f) { dropBlob(f.id); delete k.utFiles[id]; } });
    db.mhs = db.mhs.filter((m) => m.id != id);
    db.absen = db.absen.filter((a) => a.m != id);
    db.nilai = db.nilai.filter((n) => n.m != id);
    db.setor = db.setor.filter((s) => s.m != id);
    db.hasil = db.hasil.filter((h) => h.m != id);
    db.baca.filter((b) => b.m == id).forEach((b) => dropBlob(b.rec));
    db.baca = db.baca.filter((b) => b.m != id);
    db.tagihan = db.tagihan.filter((t) => t.m != id);
    db.kamus = db.kamus.filter((x) => x.u !== "mahasiswa:" + id);
    delete db.hafal["mahasiswa:" + id];
    db.notif = db.notif.filter((n) => n.to != id);
    saveData();
  }

  function removeMk(id) {
    const k = db.mk.find((x) => x.id == id);
    if (k) {
      (k.files || []).forEach((f) => dropBlob(f.id));
      (k.materi || []).forEach((f) => dropBlob(f.fid));
      Object.values(k.utFiles || {}).forEach((f) => dropBlob(f.id));
    }
    const kuisIds = db.kuis.filter((q) => q.mk == id).map((q) => q.id);
    db.mk = db.mk.filter((x) => x.id != id);
    db.absen = db.absen.filter((a) => a.mk != id);
    db.nilai = db.nilai.filter((n) => n.k != id);
    db.kuis = db.kuis.filter((q) => q.mk != id);
    db.hasil = db.hasil.filter((h) => !kuisIds.includes(h.kuis));
    db.latihan.forEach((l) => { if (l.mk == id) l.mk = null; });
    saveData();
  }

  Object.assign(App, {
    jenisStandar, today, timeNow, escapeHtml, safeUrl, S, seed, ADMIN_EMAIL, JENIS_NILAI,
    loadData, saveData, resetSession, blank, migrate, addNotification, getMhs, getMk, getDosen, dosenNama, nextId, calculateGrade,
    dibayar, statusTagihan, ringkasBayar, admLunas, rupiah, isAdmin, isStaff, mkSaya, canManageMk, emailTaken,
    cfg, hadirCount, persenHadir, layakHadir, nilaiKomp, nilaiAkhir,
    userKey, notifVisible, notifUnread, unreadCount, markAllRead, removeMhs, removeMk
  });
  // App.db harus tetap menunjuk ke variabel db di berkas ini (dipakai semua helper), walau diganti dari berkas lain
  Object.defineProperty(App, "db", { get: () => db, set: (v) => { db = v; }, configurable: true, enumerable: true });
})(window.SiAkad);
