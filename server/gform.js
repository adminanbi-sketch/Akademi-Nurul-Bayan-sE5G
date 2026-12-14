// server/gform.js - Nilai Google Form masuk otomatis ke tabel nilai (webhook dari Apps Script, atau impor CSV).
"use strict";
const { dbFile, secretFile, logFile, db: getDb } = require("./store");
const { clock, HttpError, safeEq, randHex, clamp } = require("./util");

const JENIS = { tugas: "Tugas", uts: "UTS", uas: "UAS" };
const POLICY = ["tertinggi", "terakhir", "pertama"];
const G = () => secretFile.data.gform;

const getMk = (id) => getDb().mk.find((k) => k.id == id);
const canManage = (sess, mk) => sess.role === "admin" || (sess.role === "dosen" && mk.dosen_id == sess.me);
function mustManage(sess, id) {
  const mk = getMk(id); if (!mk) throw new HttpError(404, "Mata kuliah tidak ditemukan.");
  if (!canManage(sess, mk)) throw new HttpError(403, "Anda tidak berwenang atas mata kuliah ini.");
  return mk;
}

const toPct = (score, max) => {
  score = Number(String(score).replace(",", ".")); max = Number(String(max).replace(",", "."));
  if (!Number.isFinite(score)) return null;
  return clamp(Math.round(max > 0 ? (score / max) * 100 : score), 0, 100);
};

function addNotif(d, text, to, now) {
  d.seq = d.seq || {};
  d.seq.notif = Math.max(+d.seq.notif || 0, d.notif.reduce((m, n) => Math.max(m, n.id || 0), 0)) + 1;
  d.notif.unshift({ id: d.seq.notif, t: text, d: now.date, w: now.hhmm, r: 0, to });
}

function log(entry) {
  logFile.data.unshift(Object.assign({ t: new Date().toISOString() }, entry));
  if (logFile.data.length > 1000) logFile.data.length = 1000;
  logFile.save();
}

// Inti: terapkan daftar {email, score, max} ke nilai mata kuliah.
function applyScores(mk, items, source) {
  const d = getDb(), now = clock();
  const j = JENIS[mk.gfJenis] ? mk.gfJenis : "uts", policy = POLICY.includes(mk.gfPolicy) ? mk.gfPolicy : "tertinggi";
  const res = { disimpan: 0, diperbarui: 0, tetap: 0, tidakCocok: 0, manual: 0, tidakValid: 0 };
  for (const it of items.slice(0, 5000)) {
    const email = String((it && it.email) || "").trim().toLowerCase();
    const n = toPct(it && it.score, it && it.max);
    if (!email || n === null) { res.tidakValid++; log({ mk: mk.id, email, status: "tidak-valid", src: source }); continue; }
    const m = d.mhs.find((x) => x.email && String(x.email).toLowerCase() === email);
    if (!m) { res.tidakCocok++; log({ mk: mk.id, email, n, status: "email-tidak-cocok", src: source }); continue; }
    const raw = it.max > 0 ? `${it.score}/${it.max}` : String(it.score);
    const ex = d.nilai.find((x) => x.m == m.id && x.k == mk.id && x.j === j);
    if (!ex) {
      d.nilai.push({ m: m.id, k: mk.id, j, n, src: "gform", at: now.date, raw }); res.disimpan++;
      addNotif(d, `💯 Nilai ${JENIS[j]} ${mk.nama} (Google Form): ${n}`, m.id, now); log({ mk: mk.id, email, n, m: m.id, status: "tersimpan", src: source });
    } else if (ex.src !== "gform") {
      res.manual++; log({ mk: mk.id, email, n, m: m.id, status: "nilai-manual-dipertahankan", src: source });
    } else {
      const baru = policy === "tertinggi" ? Math.max(ex.n, n) : policy === "terakhir" ? n : ex.n;
      if (baru !== ex.n) {
        ex.n = baru; ex.at = now.date; ex.raw = raw; res.diperbarui++;
        addNotif(d, `💯 Nilai ${JENIS[j]} ${mk.nama} diperbarui (Google Form): ${baru}`, m.id, now); log({ mk: mk.id, email, n: baru, m: m.id, status: "diperbarui", src: source });
      } else { res.tetap++; log({ mk: mk.id, email, n, m: m.id, status: "tetap", src: source }); }
    }
  }
  dbFile.save();
  return res;
}

// ---------- endpoint ----------
function setup(sess, b) {
  const mk = mustManage(sess, b.mk);
  if (!G()[mk.id]) { G()[mk.id] = randHex(24); secretFile.save(); }
  return { mk: mk.id, nama: mk.nama, secret: G()[mk.id], jenis: JENIS[mk.gfJenis] ? mk.gfJenis : "uts" };
}
function rotate(sess, b) {
  const mk = mustManage(sess, b.mk);
  G()[mk.id] = randHex(24); secretFile.save();
  return setup(sess, { mk: mk.id });
}
// Webhook publik: dilindungi token rahasia per mata kuliah (tanpa cookie).
const hookFails = new Map();
function hook(b, ip) {
  const f = hookFails.get(ip);
  if (f && f.until > Date.now()) throw new HttpError(429, "Terlalu banyak percobaan.");
  const secret = String((b && b.secret) || "");
  const id = Object.keys(G()).find((k) => safeEq(G()[k], secret));
  if (!id) {
    const x = hookFails.get(ip) || { n: 0, until: 0 }; x.n++; if (x.n >= 10) { x.until = Date.now() + 10 * 60e3; x.n = 0; } hookFails.set(ip, x);
    throw new HttpError(401, "Token tidak valid.");
  }
  const mk = getMk(id); if (!mk) throw new HttpError(404, "Mata kuliah sudah dihapus.");
  const items = Array.isArray(b.items) ? b.items : [{ email: b.email, score: b.score, max: b.max }];
  return { ok: true, mk: mk.id, hasil: applyScores(mk, items, "webhook") };
}
function importRows(sess, b) {
  const mk = mustManage(sess, b.mk);
  if (!Array.isArray(b.rows) || !b.rows.length) throw new HttpError(400, "Tidak ada baris untuk diimpor.");
  return { ok: true, hasil: applyScores(mk, b.rows, "csv") };
}
function logFor(sess, q) {
  const mk = mustManage(sess, q.mk);
  const rows = logFile.data.filter((x) => x.mk == mk.id).slice(0, 60);
  const d = getDb();
  return { rows: rows.map((r) => Object.assign({}, r, { nama: r.m ? (d.mhs.find((m) => m.id == r.m) || {}).nama : undefined })), punyaToken: !!G()[mk.id] };
}

module.exports = { setup, rotate, hook, importRows, logFor, applyScores };
