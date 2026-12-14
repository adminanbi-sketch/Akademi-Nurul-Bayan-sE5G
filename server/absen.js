// server/absen.js - Absensi dengan jam SERVER, kode presensi berputar, dan pemeriksaan hak akses.
// Hadir hanya tercatat bila: (1) sedang di dalam jendela jam kelas menurut jam server,
// (2) mahasiswa mengirim kode presensi yang sedang ditampilkan dosen (mode "kode"), dan
// (3) identitas diambil dari sesi login, bukan dari kiriman klien.
"use strict";
const crypto = require("crypto");
const { dbFile, secretFile, db: getDb } = require("./store");
const { clock, addDays, HttpError, safeEq, randHex } = require("./util");
const { cleanup } = require("./sync");

const STATUS = ["Hadir", "Izin", "Sakit", "Alpa"];
const STEP_MS = 60e3, MAX_NOSCHED_MS = 3 * 3600e3;
const S = () => secretFile.data;

function parseJadwal(str) {
  const m = /^\s*([A-Za-z]+)\s*,\s*(\d{2}):(\d{2})\s*-\s*(\d{2}):(\d{2})\s*$/.exec(str || "");
  return m ? { hari: m[1], s: +m[2] * 60 + +m[3], e: +m[4] * 60 + +m[5], jam: `${m[2]}:${m[3]}–${m[4]}:${m[5]}` } : null;
}
const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

function windowState(mk, now) {
  const cfg = getDb().cfg, awal = cfg.absenAwal ?? 15, akhir = cfg.absenAkhir ?? 15, j = parseJadwal(mk.jadwal);
  if (!j) return { buka: true, tanpa: true };
  if (j.hari.toLowerCase() !== now.hari.toLowerCase()) return { buka: false, msg: `Kelas ${mk.nama} dijadwalkan hari ${j.hari}, ${j.jam}.` };
  if (now.minutes < j.s - awal) return { buka: false, msg: `Absen dibuka pukul ${hhmm(Math.max(0, j.s - awal))} (${awal} menit sebelum kelas).` };
  if (now.minutes > j.e + akhir) return { buka: false, msg: `Absen sudah ditutup (kelas ${j.jam}).` };
  return { buka: true, tutupMs: now.ms + (j.e + akhir - now.minutes) * 60e3 };
}

// ---------- kode presensi ----------
const codeFor = (secret, step) => {
  const h = crypto.createHmac("sha256", Buffer.from(S().hmac, "hex")).update(secret + ":" + step).digest();
  return String(h.readUInt32BE(0) % 1e6).padStart(6, "0");
};
function sesiAktif(mkId, now) {
  const p = S().presensi[mkId];
  if (!p) return null;
  if (p.exp <= now.ms) { delete S().presensi[mkId]; secretFile.save(); return null; }
  return p;
}
const attempts = new Map();
function checkAttempts(id) { const a = attempts.get(id); if (a && a.until > Date.now()) throw new HttpError(429, "Terlalu banyak kode salah. Tunggu beberapa menit."); }
function noteWrong(id) {
  const a = attempts.get(id) || { n: 0, until: 0 };
  if (a.until && a.until <= Date.now()) { a.n = 0; a.until = 0; }
  a.n++; if (a.n >= 6) a.until = Date.now() + 5 * 60e3; attempts.set(id, a);
}

// ---------- helper ----------
const getMk = (id) => getDb().mk.find((k) => k.id == id);
function mustMk(id) { const k = getMk(id); if (!k) throw new HttpError(404, "Mata kuliah tidak ditemukan."); return k; }
const canManage = (sess, mk) => sess.role === "admin" || (sess.role === "dosen" && mk.dosen_id == sess.me);
function mustManage(sess, mk) { if (!canManage(sess, mk)) throw new HttpError(403, "Anda tidak berwenang atas mata kuliah ini."); }
const mustRole = (sess, ...roles) => { if (!roles.includes(sess.role)) throw new HttpError(403, "Tidak diizinkan untuk peran Anda."); };
const nextAbsenId = (d) => { d.seq = d.seq || {}; d.seq.absen = Math.max(+d.seq.absen || 0, d.absen.reduce((m, a) => Math.max(m, a.id || 0), 0)) + 1; return d.seq.absen; };

function nomorPertemuan(d, mkId, tgl, pilih) {
  if (pilih) return +pilih;
  const rows = d.absen.filter((a) => a.mk == mkId), sama = rows.find((a) => a.d === tgl && a.p);
  return sama ? sama.p : rows.reduce((mx, a) => Math.max(mx, a.p || 0), 0) + 1;
}
function addNotif(d, text, to, now) {
  d.seq = d.seq || {};
  d.seq.notif = Math.max(+d.seq.notif || 0, d.notif.reduce((m, n) => Math.max(m, n.id || 0), 0)) + 1;
  d.notif.unshift({ id: d.seq.notif, t: text, d: now.date, w: now.hhmm, r: 0, to });
}
const cleanLamp = (l) => (l && typeof l === "object" && typeof l.fid === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(l.fid) ? { fid: l.fid, n: String(l.n || "lampiran").slice(0, 200) } : undefined);

// ---------- endpoint ----------
function status(sess) {
  const now = clock(), d = getDb();
  const list = sess.role === "mahasiswa" ? d.mk : d.mk.filter((k) => canManage(sess, k));
  return {
    now: { date: now.date, hhmm: now.hhmm, hari: now.hari, ms: now.ms }, mode: d.cfg.absenMode || "kode",
    items: list.map((k) => {
      const w = windowState(k, now), p = sesiAktif(k.id, now);
      const it = { mk: k.id, buka: w.buka, tanpa: !!w.tanpa, msg: w.msg || "", kodeAktif: !!p };
      if (sess.role === "mahasiswa") it.sudah = d.absen.some((a) => a.m == sess.me && a.mk == k.id && a.d === now.date);
      return it;
    })
  };
}

function hadir(sess, b) {
  mustRole(sess, "mahasiswa");
  const d = getDb(), now = clock(), mk = mustMk(b.mk), w = windowState(mk, now), mode = d.cfg.absenMode || "kode";
  if (!w.buka) return { ok: false, tercatat: false, msg: w.msg };
  if (d.absen.some((a) => a.m == sess.me && a.mk == mk.id && a.d === now.date)) return { ok: true, tercatat: false, msg: "Kehadiran hari ini sudah tercatat." };
  let via;
  if (mode === "kode") {
    const p = sesiAktif(mk.id, now);
    if (!p) return { ok: false, tercatat: false, msg: "Dosen belum membuka presensi. Tunggu hingga kode ditampilkan di kelas." };
    const id = sess.key + "|" + mk.id; checkAttempts(id);
    const kode = String(b.kode || "").replace(/\s+/g, ""), step = Math.floor(now.ms / STEP_MS);
    const ok = [step, step - 1].some((s) => safeEq(codeFor(p.secret, s), kode));
    if (!ok) { noteWrong(id); return { ok: false, tercatat: false, msg: "Kode presensi salah atau sudah kedaluwarsa." }; }
    attempts.delete(id); via = "Kode";
  } else {
    via = ["Zoom", "YouTube", "Auto-Join"].includes(b.via) ? b.via : "Klik";
  }
  d.absen.push({ id: nextAbsenId(d), m: sess.me, mk: mk.id, d: now.date, w: now.hhmm, via, st: "Hadir", p: nomorPertemuan(d, mk.id, now.date), v: 1 });
  dbFile.save();
  return { ok: true, tercatat: true, msg: "Kehadiran tercatat pukul " + now.hhmm + "." };
}

function buka(sess, b) {
  mustRole(sess, "admin", "dosen");
  const now = clock(), mk = mustMk(b.mk); mustManage(sess, mk);
  const w = windowState(mk, now);
  if (!w.buka) throw new HttpError(409, w.msg);
  let p = sesiAktif(mk.id, now);
  if (!p) {
    p = { secret: randHex(16), open: now.ms, by: sess.key, exp: w.tanpa ? now.ms + MAX_NOSCHED_MS : w.tutupMs };
    S().presensi[mk.id] = p; secretFile.save();
  }
  return kode(sess, { mk: mk.id });
}
function tutup(sess, b) {
  mustRole(sess, "admin", "dosen");
  const mk = mustMk(b.mk); mustManage(sess, mk);
  delete S().presensi[mk.id]; secretFile.save();
  return { ok: true };
}
function kode(sess, q) {
  mustRole(sess, "admin", "dosen");
  const now = clock(), mk = mustMk(q.mk); mustManage(sess, mk);
  const p = sesiAktif(mk.id, now);
  if (!p) return { aktif: false };
  const step = Math.floor(now.ms / STEP_MS);
  return { aktif: true, kode: codeFor(p.secret, step), sisa: Math.ceil((STEP_MS - (now.ms % STEP_MS)) / 1000), tutupDalam: Math.round((p.exp - now.ms) / 1000) };
}

function manual(sess, b) {
  mustRole(sess, "admin", "dosen");
  const d = getDb(), now = clock(), mk = mustMk(b.mk); mustManage(sess, mk);
  const mhs = d.mhs.find((m) => m.id == b.m); if (!mhs) throw new HttpError(404, "Mahasiswa tidak ditemukan.");
  const tgl = /^\d{4}-\d{2}-\d{2}$/.test(b.d || "") ? b.d : now.date;
  if (tgl > now.date) throw new HttpError(400, "Tanggal tidak boleh di masa depan (jam server: " + now.date + ").");
  const st = STATUS.includes(b.st) ? b.st : "Hadir", alasan = String(b.alasan || "").trim().slice(0, 500);
  if ((st === "Izin" || st === "Sakit") && !alasan) throw new HttpError(400, "Isi keterangan untuk status " + st + ".");
  const p = b.p ? Math.max(1, Math.min(60, +b.p || 0)) || undefined : undefined, lamp = cleanLamp(b.lamp);
  const ada = d.absen.find((a) => a.m == mhs.id && a.mk == mk.id && a.d === tgl);
  if (ada) {
    Object.assign(ada, { st, via: "Manual", v: 1, w: ada.w || now.hhmm });
    if (p) ada.p = p; ada.alasan = alasan || undefined; if (lamp) ada.lamp = lamp;
  } else {
    const r = { id: nextAbsenId(d), m: mhs.id, mk: mk.id, d: tgl, w: now.hhmm, via: "Manual", st, p: nomorPertemuan(d, mk.id, tgl, p), v: 1 };
    if (alasan) r.alasan = alasan; if (lamp) r.lamp = lamp; d.absen.push(r);
  }
  dbFile.save();
  return { ok: true, msg: ada ? "Status kehadiran diperbarui." : "Kehadiran disimpan." };
}

function ajukan(sess, b) {
  mustRole(sess, "mahasiswa");
  const d = getDb(), now = clock(), mk = mustMk(b.mk);
  if (!["Izin", "Sakit"].includes(b.st)) throw new HttpError(400, "Jenis pengajuan harus Izin atau Sakit.");
  const tgl = /^\d{4}-\d{2}-\d{2}$/.test(b.d || "") ? b.d : now.date;
  if (tgl > now.date) throw new HttpError(400, "Tanggal tidak boleh di masa depan.");
  if (tgl < addDays(now.date, -60)) throw new HttpError(400, "Pengajuan maksimal 60 hari ke belakang.");
  const alasan = String(b.alasan || "").trim().slice(0, 500); if (!alasan) throw new HttpError(400, "Isi keterangan.");
  if (d.absen.some((a) => a.m == sess.me && a.mk == mk.id && a.d === tgl)) throw new HttpError(409, "Pada tanggal itu sudah ada catatan kehadiran.");
  const r = { id: nextAbsenId(d), m: sess.me, mk: mk.id, d: tgl, w: now.hhmm, via: "Pengajuan", st: b.st, p: nomorPertemuan(d, mk.id, tgl), v: 0, alasan };
  const lamp = cleanLamp(b.lamp); if (lamp) r.lamp = lamp;
  d.absen.push(r);
  const nama = (d.mhs.find((m) => m.id == sess.me) || {}).nama || "Mahasiswa";
  addNotif(d, `${nama} mengajukan ${b.st.toLowerCase()} di ${mk.nama} (${tgl}).`, "staff", now);
  dbFile.save();
  return { ok: true, msg: "Pengajuan terkirim. Menunggu verifikasi dosen." };
}

function verifikasi(sess, b) {
  mustRole(sess, "admin", "dosen");
  const d = getDb(), now = clock(), i = d.absen.findIndex((a) => a.id == b.id);
  if (i < 0) throw new HttpError(404, "Catatan tidak ditemukan.");
  const a = d.absen[i], mk = getMk(a.mk); if (!mk) throw new HttpError(404, "Mata kuliah tidak ditemukan."); mustManage(sess, mk);
  if (b.aksi === "setuju") { a.v = 1; addNotif(d, `Pengajuan ${a.st.toLowerCase()} Anda untuk ${mk.nama} (${a.d}) disetujui.`, a.m, now); }
  else if (b.aksi === "tolak") { d.absen.splice(i, 1); addNotif(d, `Pengajuan ${a.st.toLowerCase()} Anda untuk ${mk.nama} (${a.d}) ditolak. Hubungi dosen.`, a.m, now); }
  else throw new HttpError(400, "Aksi tidak dikenal.");
  dbFile.save();
  return { ok: true };
}

function hapus(sess, b) {
  mustRole(sess, "admin", "dosen");
  const d = getDb(), i = d.absen.findIndex((a) => a.id == b.id);
  if (i < 0) throw new HttpError(404, "Catatan tidak ditemukan.");
  const mk = getMk(d.absen[i].mk); if (!mk) throw new HttpError(404, "Mata kuliah tidak ditemukan."); mustManage(sess, mk);
  d.absen.splice(i, 1); dbFile.save();
  return { ok: true };
}

// beri id & kolom wajib pada catatan absensi dari cadangan lama
function normalize(d) {
  d.seq = d.seq || {};
  let n = Math.max(+d.seq.absen || 0, d.absen.reduce((m, a) => Math.max(m, +a.id || 0), 0));
  d.absen.forEach((a) => { if (!a.id) a.id = ++n; if (a.v === undefined) a.v = 1; if (!a.st) a.st = "Hadir"; });
  d.seq.absen = n;
}

module.exports = { status, hadir, buka, tutup, kode, manual, ajukan, verifikasi, hapus, normalize, parseJadwal, windowState };
