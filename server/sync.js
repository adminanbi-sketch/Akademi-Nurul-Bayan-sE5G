// server/sync.js - sinkronisasi data klien <-> server dengan hak akses per peran.
// Klien tidak pernah dipercaya: setiap catatan yang dikirim diperiksa kepemilikannya.
// Koleksi "absen" TIDAK bisa ditulis lewat sini (hanya lewat endpoint absensi).
"use strict";
const { dbFile, db: getDb } = require("./store");
const { maxId, clamp } = require("./util");

const COLS = ["dosen", "mhs", "mk", "nilai", "setor", "notif", "kuis", "hasil", "info", "umum", "latihan", "baca", "kamus", "jenisBayar", "tagihan"];
const NUMERIC = new Set(["dosen", "mhs", "mk", "setor", "notif", "kuis", "hasil", "info", "latihan", "baca", "kamus", "jenisBayar", "tagihan"]);
const JENIS = ["tugas", "uts", "uas"];
const keyOf = (col, r) => (col === "nilai" ? `${r.m}|${r.k}|${r.j}` : String(r.id));
const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);

function context(sess) {
  const d = getDb();
  const c = { role: sess.role, me: sess.me, key: sess.key, admin: sess.role === "admin", dosen: sess.role === "dosen", mhs: sess.role === "mahasiswa" };
  c.staff = c.admin || c.dosen;
  c.canMk = (id) => { const k = d.mk.find((x) => x.id == id); return !!k && (c.admin || (c.dosen && k.dosen_id == c.me)); };
  c.canKuis = (id) => { const q = d.kuis.find((x) => x.id == id); return !!q && c.canMk(q.mk); };
  return c;
}

// ---------- aturan per koleksi ----------
// create(c,i) -> catatan yang disimpan | null ; update(c,s,i) -> catatan hasil | null (pertahankan versi server) ; del(c,s) -> boolean
const own = (f) => ({
  create: (c, i) => (f(c, i) ? i : null),
  update: (c, s, i) => (f(c, s) && f(c, i) ? i : null),
  del: (c, s) => f(c, s)
});
const staffMk = (field) => (c, r) => c.admin || (c.dosen && c.canMk(r[field]));

// Pembayaran: hanya admin yang boleh menulis. Nilai dibersihkan agar angka tidak negatif / bukan angka.
const num = (v) => (Number.isFinite(+v) && +v > 0 ? Math.round(+v) : 0);
const str = (v, n) => String(v == null ? "" : v).slice(0, n);
function cleanJenis(i) { return { id: i.id, nama: str(i.nama, 80), nominal: num(i.nominal), periode: i.periode === "semester" ? "semester" : "sekali", ket: str(i.ket, 200), aktif: i.aktif !== false }; }
function cleanTagihan(i) {
  return {
    id: i.id, m: +i.m, j: i.j == null ? null : +i.j, label: str(i.label, 100), semester: str(i.semester, 60), nominal: num(i.nominal), tempo: /^\d{4}-\d{2}-\d{2}$/.test(i.tempo || "") ? i.tempo : "", ket: str(i.ket, 200),
    bayar: (Array.isArray(i.bayar) ? i.bayar : []).slice(0, 100).map((b) => ({ d: /^\d{4}-\d{2}-\d{2}$/.test(b && b.d || "") ? b.d : "", n: num(b && b.n), via: str(b && b.via, 30), cat: str(b && b.cat, 200) })).filter((b) => b.n > 0)
  };
}

const SPEC = {
  jenisBayar: { create: (c, i) => (c.admin ? cleanJenis(i) : null), update: (c, s, i) => (c.admin ? cleanJenis(i) : null), del: (c) => c.admin },
  tagihan: { create: (c, i) => (c.admin && Number.isFinite(+i.m) ? cleanTagihan(i) : null), update: (c, s, i) => (c.admin ? cleanTagihan(i) : null), del: (c) => c.admin },
  dosen: own((c) => c.admin),
  mhs: own((c) => c.admin),
  mk: {
    create: (c, i) => (c.admin ? i : null),
    del: (c) => c.admin,
    update: (c, s, i) => {
      if (c.admin) return i;
      if (c.dosen && c.canMk(s.id)) return Object.assign({}, i, { id: s.id, nama: s.nama, dosen_id: s.dosen_id, dosen: s.dosen, utFiles: Object.assign({}, i.utFiles, s.utFiles) });
      if (c.mhs) { // mahasiswa hanya boleh mengubah berkas tugasnya sendiri
        const u = Object.assign({}, s.utFiles), mine = isObj(i.utFiles) ? i.utFiles[c.me] : null;
        if (isObj(mine)) u[c.me] = { id: String(mine.id || ""), n: String(mine.n || "").slice(0, 200), size: +mine.size || 0, s: String(mine.s || ""), d: String(mine.d || "") }; else delete u[c.me];
        return Object.assign({}, s, { utFiles: u });
      }
      return null;
    }
  },
  nilai: {
    create: (c, i) => {
      if (!staffMk("k")(c, i) || !JENIS.includes(i.j) || !Number.isFinite(+i.n)) return null;
      return { m: +i.m, k: +i.k, j: i.j, n: clamp(Math.round(+i.n), 0, 100) };   // src "gform" tidak bisa dipalsukan
    },
    update: (c, s, i) => {
      if (!staffMk("k")(c, s) || !staffMk("k")(c, i)) return null;
      if (i.src === "gform") return s;                                          // bulatan balik dari server: abaikan
      if (!Number.isFinite(+i.n)) return null;
      return { m: s.m, k: s.k, j: s.j, n: clamp(Math.round(+i.n), 0, 100) };   // menimpa nilai Google Form = koreksi manual
    },
    del: (c, s) => staffMk("k")(c, s)
  },
  setor: {
    create: (c, i) => {
      if (c.mhs) return i.m == c.me ? Object.assign({}, i, { m: c.me, st: "menunggu" }) : null;
      return (c.admin || !i.mk || c.canMk(i.mk)) ? i : null;
    },
    update: (c, s, i) => (c.mhs ? null : ((c.admin || !s.mk || c.canMk(s.mk)) ? i : null)),
    del: (c, s) => (c.mhs ? s.m == c.me : (c.admin || !s.mk || c.canMk(s.mk)))
  },
  notif: {
    create: (c, i) => (c.staff || i.to === "staff" ? Object.assign({}, i, { rb: {} }) : null),
    update: (c, s, i) => {   // semua pengguna hanya boleh mengubah penanda baca miliknya
      const rb = Object.assign({}, s.rb);
      if (isObj(i.rb) && i.rb[c.key]) rb[c.key] = 1;
      return Object.assign({}, s, { rb });
    },
    del: (c) => c.staff
  },
  kuis: own(staffMk("mk")),
  hasil: {
    create: (c, i) => (c.mhs ? (i.m == c.me ? Object.assign({}, i, { m: c.me }) : null) : (c.admin || c.canKuis(i.kuis) ? i : null)),
    update: (c, s, i) => {
      if (c.mhs) return (s.m == c.me && s.status === "berjalan") ? Object.assign({}, i, { m: s.m, kuis: s.kuis }) : null;
      return (c.admin || c.canKuis(s.kuis)) ? i : null;
    },
    del: (c, s) => (c.mhs ? false : (c.admin || c.canKuis(s.kuis)))
  },
  info: own((c) => c.staff),
  umum: own((c) => c.admin),
  latihan: own((c, r) => c.staff || (c.mhs && r.by === "mahasiswa:" + c.me)),
  baca: {
    create: (c, i) => (c.mhs ? (i.m == c.me ? Object.assign({}, i, { m: c.me }) : null) : (c.staff ? i : null)),
    update: (c, s, i) => (c.mhs ? (s.m == c.me ? Object.assign({}, i, { m: c.me }) : null) : (c.staff ? i : null)),
    del: (c, s) => (c.mhs ? s.m == c.me : c.staff)
  },
  kamus: own((c, r) => (r.u === "umum" ? c.staff : r.u === c.key))
};

function mergeCollection(col, srv, inc, known, c) {
  const spec = SPEC[col], key = (r) => keyOf(col, r), numeric = NUMERIC.has(col);
  const sMap = new Map(srv.map((r) => [key(r), r]));
  const iMap = new Map();
  inc.forEach((r) => { if (isObj(r)) { const k = key(r); if (!iMap.has(k)) iMap.set(k, r); } });
  const out = [], collide = [];
  for (const s of srv) {
    const k = key(s);
    if (iMap.has(k)) {
      const i = iMap.get(k);
      if (numeric && !known.has(k)) { out.push(s); collide.push(i); }      // id sama dibuat bersamaan oleh orang lain
      else out.push(spec.update(c, s, i) || s);
    } else if (known.has(k) && spec.del(c, s)) { /* dihapus oleh klien */ }
    else out.push(s);
  }
  for (const [k, i] of iMap) if (!sMap.has(k) && !known.has(k)) { const r = spec.create(c, i); if (r) out.push(r); }
  if (collide.length) {                                                       // beri nomor baru agar tidak saling menimpa
    let n = Math.max(maxId(out), maxId(srv)) + 1;
    collide.forEach((i) => { const r = spec.create(c, i); if (r) out.push(Object.assign({}, r, { id: n++ })); });
  }
  if (numeric) out.forEach((r) => { if (!Number.isFinite(+r.id)) r.id = maxId(out) + 1; });
  return out;
}

function sanitizeCfg(x, old) {
  const n = (v, lo, hi, d) => (Number.isFinite(+v) ? clamp(Math.round(+v), lo, hi) : d);
  const b = isObj(x.bobot) ? x.bobot : {};
  return {
    semester: String(x.semester || "").slice(0, 60),
    absenAwal: n(x.absenAwal, 0, 180, old.absenAwal ?? 15), absenAkhir: n(x.absenAkhir, 0, 180, old.absenAkhir ?? 15),
    absenMode: x.absenMode === "klik" ? "klik" : "kode",
    pertemuan: n(x.pertemuan, 1, 60, old.pertemuan || 10), minHadir: n(x.minHadir, 0, 100, old.minHadir ?? 80),
    bobot: { tugas: n(b.tugas, 0, 100, 20), kuis: n(b.kuis, 0, 100, 20), uts: n(b.uts, 0, 100, 30), uas: n(b.uas, 0, 100, 30) }
  };
}

// Terapkan perubahan klien. payload: { data:{koleksi...}, known:{koleksi:[kunci]} }
function apply(sess, payload) {
  const d = getDb(), c = context(sess);
  const data = isObj(payload && payload.data) ? payload.data : {}, known = isObj(payload && payload.known) ? payload.known : {};
  COLS.forEach((col) => {
    if (!Array.isArray(data[col])) return;                                    // koleksi tidak dikirim = tidak diubah
    d[col] = mergeCollection(col, d[col] || [], data[col], new Set((known[col] || []).map(String)), c);
  });
  if (c.admin) {
    if (isObj(data.cfg)) d.cfg = sanitizeCfg(data.cfg, d.cfg || {});
    if (typeof data.inst === "string" && data.inst.trim()) d.inst = data.inst.trim().slice(0, 120);
  }
  if (isObj(data.hafal) && Array.isArray(data.hafal[c.key])) { d.hafal = d.hafal || {}; d.hafal[c.key] = data.hafal[c.key].filter(Number.isFinite).slice(0, 20000); }
  // nomor urut tidak pernah mundur
  d.seq = d.seq || {};
  [...COLS, "absen"].forEach((col) => { if (Array.isArray(d[col])) d.seq[col] = Math.max(+d.seq[col] || 0, isObj(data.seq) ? +data.seq[col] || 0 : 0, maxId(d[col])); });
  cleanup(d);
  dbFile.save();
}

// hapus berantai: absensi/nilai milik mahasiswa atau mata kuliah yang sudah tidak ada
function cleanup(d) {
  const mh = new Set(d.mhs.map((m) => m.id)), mk = new Set(d.mk.map((k) => k.id));
  d.absen = d.absen.filter((a) => mh.has(a.m) && mk.has(a.mk));
  d.nilai = d.nilai.filter((n) => mh.has(n.m) && mk.has(n.k));
  d.hasil = d.hasil.filter((h) => mh.has(h.m));
  d.setor = d.setor.filter((s) => mh.has(s.m));
  d.baca = d.baca.filter((b) => mh.has(b.m));
  d.tagihan = (d.tagihan || []).filter((t) => mh.has(t.m));
  if (d.notif.length > 500) d.notif.length = 500;
}

// ---------- tampilan data per peran (data milik orang lain tidak dikirim) ----------
function view(sess) {
  const d = getDb(), c = context(sess), me = c.me;
  const out = Object.assign({}, d);
  delete out.empty;
  out.empty = !!d.empty;
  const visNotif = (n) => n.to === "all" || n.to === undefined || (n.to === "staff" ? !c.mhs : (c.mhs && n.to == me));
  out.notif = d.notif.filter(visNotif);
  out.kamus = d.kamus.filter((x) => x.u === "umum" || x.u === c.key);
  out.hafal = { [c.key]: (d.hafal || {})[c.key] || [] };
  if (c.admin) return out;
  if (c.dosen) {
    const mine = new Set(d.mk.filter((k) => k.dosen_id == me).map((k) => k.id)), kz = new Set(d.kuis.filter((q) => mine.has(q.mk)).map((q) => q.id));
    out.absen = d.absen.filter((a) => mine.has(a.mk));
    out.nilai = d.nilai.filter((n) => mine.has(n.k));
    out.hasil = d.hasil.filter((h) => kz.has(h.kuis));
    out.setor = d.setor.filter((s) => !s.mk || mine.has(s.mk));
    out.tagihan = [];   // data keuangan hanya untuk admin dan mahasiswa yang bersangkutan
    out.jenisBayar = [];
    out.mk = d.mk.map((k) => (mine.has(k.id) ? k : Object.assign({}, k, { utFiles: {} })));
    return out;
  }
  // mahasiswa
  out.mhs = d.mhs.map((m) => (m.id == me ? m : { id: m.id, nim: m.nim, nama: m.nama, status: m.status }));
  out.dosen = d.dosen.map((x) => ({ id: x.id, nama: x.nama }));
  out.absen = d.absen.filter((a) => a.m == me);
  out.nilai = d.nilai.filter((n) => n.m == me);
  out.hasil = d.hasil.filter((h) => h.m == me);
  out.setor = d.setor.filter((s) => s.m == me);
  out.baca = d.baca.filter((b) => b.m == me);
  out.tagihan = (d.tagihan || []).filter((t) => t.m == me);
  out.mk = d.mk.map((k) => Object.assign({}, k, { utFiles: k.utFiles && k.utFiles[me] ? { [me]: k.utFiles[me] } : {} }));
  return out;
}

const knownKeys = (d) => { const o = {}; COLS.forEach((col) => { o[col] = (d[col] || []).map((r) => keyOf(col, r)); }); return o; };

module.exports = { apply, view, cleanup, knownKeys, COLS };
