// server/store.js - penyimpanan JSON di disk (tulis atomik) + data awal
"use strict";
const fs = require("fs"), path = require("path");

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, "..", "storage"));
fs.mkdirSync(path.join(DATA_DIR, "files"), { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, "backups"), { recursive: true });
try { fs.chmodSync(DATA_DIR, 0o700); } catch (e) {}

const all = [];
class JsonFile {
  constructor(name, def) {
    this.file = path.join(DATA_DIR, name); this.timer = null;
    try { this.data = JSON.parse(fs.readFileSync(this.file, "utf8")); }
    catch (e) { if (e.code !== "ENOENT") throw new Error("Gagal membaca " + this.file + ": " + e.message); this.data = def(); }
    all.push(this);
  }
  save() { if (!this.timer) this.timer = setTimeout(() => this.flush(), 250); }
  flush() {
    clearTimeout(this.timer); this.timer = null;
    const tmp = this.file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(this.data), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
}
const flushAll = () => all.forEach((f) => f.flush());
process.on("exit", flushAll);
["SIGINT", "SIGTERM"].forEach((s) => process.on(s, () => { flushAll(); process.exit(0); }));

const defaultCfg = () => ({ semester: "", absenAwal: 15, absenAkhir: 15, absenMode: "kode", pertemuan: 10, minHadir: 80, bobot: { tugas: 20, kuis: 20, uts: 30, uas: 30 } });
const emptyDb = () => ({
  v: 3, th: "auto", inst: "Akademi Nurul Bayan", empty: true, cfg: defaultCfg(), seq: {},
  dosen: [], mhs: [], mk: [], absen: [], nilai: [], setor: [], notif: [], kuis: [], hasil: [], info: [], umum: [], latihan: [], baca: [], kamus: [], hafal: {}, jenisBayar: [], tagihan: []
});

const dbFile = new JsonFile("db.json", emptyDb);
const authFile = new JsonFile("auth.json", () => ({ users: {}, sessions: {} }));
const secretFile = new JsonFile("secrets.json", () => ({ hmac: require("crypto").randomBytes(32).toString("hex"), gform: {}, presensi: {} }));
const logFile = new JsonFile("gformlog.json", () => ([]));

// cadangan harian otomatis (simpan 14 terakhir)
try {
  const stamp = new Date().toISOString().slice(0, 10), bk = path.join(DATA_DIR, "backups", "db-" + stamp + ".json");
  if (fs.existsSync(dbFile.file) && !fs.existsSync(bk)) fs.copyFileSync(dbFile.file, bk);
  fs.readdirSync(path.join(DATA_DIR, "backups")).sort().slice(0, -14).forEach((f) => fs.unlinkSync(path.join(DATA_DIR, "backups", f)));
} catch (e) {}

// database lama (sebelum fitur pembayaran) belum punya koleksi baru
const ensure = (d) => { ["jenisBayar", "tagihan"].forEach((k) => { if (!Array.isArray(d[k])) d[k] = []; }); return d; };
ensure(dbFile.data);
const db = () => dbFile.data;
const setDb = (d) => { dbFile.data = d; dbFile.save(); };

module.exports = { DATA_DIR, dbFile, authFile, secretFile, logFile, db, setDb, emptyDb, defaultCfg };
