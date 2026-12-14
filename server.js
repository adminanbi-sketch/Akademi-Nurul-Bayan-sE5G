// server.js - SiAkad (ANBI): server statis + API dengan login sungguhan. Tanpa dependensi (Node.js 18+).
// Jalankan: node server.js  -> http://localhost:8080     (ADMIN_PASSWORD=... untuk menentukan sandi admin awal)
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const store = require("./server/store");
const auth = require("./server/auth");
const sync = require("./server/sync");
const absen = require("./server/absen");
const gform = require("./server/gform");
const files = require("./server/files");
const { HttpError, readBody, parseJson, send, clock, TZ } = require("./server/util");

const DEV = process.argv.includes("--dev") || process.env.DEV === "1";   // mode pengembangan: masuk tanpa sandi, hanya dari komputer ini
const PORT = +process.env.PORT || 8080;
const HOST = DEV ? "127.0.0.1" : (process.env.HOST || "localhost");
const ROOT = __dirname;
const TRUST_PROXY = process.env.TRUST_PROXY === "1";
const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".csv": "text/csv; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".ico": "image/x-icon", ".webp": "image/webp"
};
// hanya folder ini yang boleh dilayani sebagai berkas statis (storage/ dan server/ tidak pernah terbuka)
const PUBLIC_DIRS = ["css", "js", "img", "data"];
const SEC_HEADERS = { "X-Content-Type-Options": "nosniff", "X-Frame-Options": "SAMEORIGIN", "Referrer-Policy": "same-origin", "Permissions-Policy": "microphone=(self)" };

const ipOf = (req) => (TRUST_PROXY && String(req.headers["x-forwarded-for"] || "").split(",")[0].trim()) || req.socket.remoteAddress || "?";
const isHttps = (req) => process.env.COOKIE_SECURE === "1" || (TRUST_PROXY && req.headers["x-forwarded-proto"] === "https") || !!req.socket.encrypted;

// ---------- API ----------
async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  const mutating = m !== "GET" && m !== "HEAD";
  const isHook = p === "/api/gform/hook";
  // Perlindungan CSRF: permintaan yang mengubah data wajib membawa header khusus (tidak bisa dikirim lintas situs).
  if (mutating && !isHook && req.headers["x-siakad"] !== "1") throw new HttpError(403, "Permintaan ditolak.");
  const json = async (limit = 30 * 1048576) => parseJson(await readBody(req, limit));

  if (isHook && m === "POST") return send(res, 200, gform.hook(await json(1048576), ipOf(req)));
  if (p === "/api/login" && m === "POST") {
    const b = await json(8192);
    const { token, acc } = await auth.login(b.email, b.password, ipOf(req));
    return send(res, 200, { ok: true, role: acc.role, me: acc.me }, { "Set-Cookie": auth.sessionCookie(token, isHttps(req), auth.SESSION_MS / 1000) });
  }
  if (p === "/api/time" && m === "GET") { const c = clock(); return send(res, 200, { ms: c.ms, date: c.date, hhmm: c.hhmm, tz: TZ, dev: DEV }); }

  if (DEV && p === "/api/dev/accounts" && m === "GET") return send(res, 200, { akun: auth.listAccounts() });
  if (DEV && p === "/api/dev/login" && m === "POST") {
    const b = await json(2048), acc = auth.listAccounts().find((a) => a.role === b.role && String(a.me) === String(b.me));
    if (!acc) throw new HttpError(404, "Akun tidak ditemukan.");
    const token = auth.devSession(acc);
    return send(res, 200, { ok: true, role: acc.role, me: acc.me }, { "Set-Cookie": auth.sessionCookie(token, false, auth.SESSION_MS / 1000) });
  }

  const sess = auth.session(req);
  if (p === "/api/session" && m === "GET") {
    if (!sess) return send(res, 200, { logged: false, ms: Date.now(), dev: DEV });
    return send(res, 200, { logged: true, role: sess.role, me: sess.me, nama: sess.nama, ms: Date.now(), dev: DEV });
  }
  if (!sess) throw new HttpError(401, "Silakan masuk terlebih dahulu.");

  if (p === "/api/logout" && m === "POST") { auth.logout(sess.sid); return send(res, 200, { ok: true }, { "Set-Cookie": auth.sessionCookie("", isHttps(req), 0) }); }

  // --- data ---
  if (p === "/api/sync" && m === "POST") {
    const b = await json();
    if (b && b.data) sync.apply(sess, b);
    auth.pruneAccounts();
    return send(res, 200, { db: sync.view(sess), ms: Date.now() });
  }
  if (p === "/api/restore" && m === "POST") {
    if (sess.role !== "admin") throw new HttpError(403, "Hanya admin.");
    const b = await json(60 * 1048576), inc = b && b.db;
    if (!inc || !Array.isArray(inc.mhs) || !Array.isArray(inc.mk)) throw new HttpError(400, "Format data tidak valid.");
    const d = Object.assign(store.emptyDb(), inc);
    ["dosen", "mhs", "mk", "absen", "nilai", "setor", "notif", "kuis", "hasil", "info", "umum", "latihan", "baca", "kamus", "jenisBayar", "tagihan"].forEach((k) => { if (!Array.isArray(d[k])) d[k] = []; });
    d.cfg = Object.assign(store.defaultCfg(), d.cfg || {}); d.cfg.bobot = Object.assign(store.defaultCfg().bobot, d.cfg.bobot || {});
    if (!d.hafal || typeof d.hafal !== "object" || Array.isArray(d.hafal)) d.hafal = {};
    d.empty = false; delete d.th; d.th = "auto";
    absen.normalize(d); sync.cleanup(d); store.setDb(d); auth.pruneAccounts();
    return send(res, 200, { db: sync.view(sess), ms: Date.now() });
  }

  // --- kata sandi ---
  if (p === "/api/password" && m === "POST") { const b = await json(8192); await auth.changeOwn(sess, b.lama, b.baru); return send(res, 200, { ok: true }, { "Set-Cookie": auth.sessionCookie("", isHttps(req), 0) }); }
  if (p === "/api/admin/password" && m === "POST") {
    if (sess.role !== "admin") throw new HttpError(403, "Hanya admin.");
    const b = await json(8192), role = b.role === "dosen" ? "dosen" : "mahasiswa";
    const e = auth.entity(role, b.id); if (!e || !e.email) throw new HttpError(400, "Akun belum punya email untuk login.");
    const pw = b.password ? String(b.password) : auth.genPassword();
    await auth.setPassword(auth.keyOf(role, e.id), pw);
    return send(res, 200, { ok: true, email: e.email, password: pw });
  }
  if (p === "/api/admin/passwords" && m === "POST") {   // buat sandi untuk semua akun yang belum punya
    if (sess.role !== "admin") throw new HttpError(403, "Hanya admin.");
    const out = [], d = store.db();
    for (const [role, list] of [["dosen", d.dosen], ["mahasiswa", d.mhs]]) {
      for (const e of list) {
        if (!e.email || auth.hasPassword(auth.keyOf(role, e.id))) continue;
        const pw = auth.genPassword(); await auth.setPassword(auth.keyOf(role, e.id), pw);
        out.push({ role, nama: e.nama, email: e.email, password: pw });
      }
    }
    return send(res, 200, { ok: true, akun: out });
  }

  // --- absensi ---
  if (p === "/api/absen/status" && m === "GET") return send(res, 200, absen.status(sess));
  if (p === "/api/absen/kode" && m === "GET") return send(res, 200, absen.kode(sess, { mk: url.searchParams.get("mk") }));
  if (p.startsWith("/api/absen/") && m === "POST") {
    const fn = { hadir: absen.hadir, buka: absen.buka, tutup: absen.tutup, manual: absen.manual, ajukan: absen.ajukan, verifikasi: absen.verifikasi, hapus: absen.hapus }[p.slice(11)];
    if (!fn) throw new HttpError(404, "Tidak ditemukan.");
    return send(res, 200, fn(sess, await json(65536)));
  }

  // --- nilai dari Google Form ---
  if (p.startsWith("/api/gform/")) {
    if (sess.role === "mahasiswa") throw new HttpError(403, "Tidak diizinkan.");
    if (p === "/api/gform/log" && m === "GET") return send(res, 200, gform.logFor(sess, { mk: url.searchParams.get("mk") }));
    if (m === "POST") {
      const fn = { setup: gform.setup, rotate: gform.rotate, import: gform.importRows }[p.slice(11)];
      if (fn) return send(res, 200, fn(sess, await json(4 * 1048576)));
    }
  }

  // --- berkas ---
  if (p === "/api/files" && m === "POST") return files.put(sess, req, res, send);
  const fm = /^\/api\/files\/([A-Za-z0-9]+)$/.exec(p);
  if (fm && m === "GET") return files.get(sess, fm[1], res);
  if (fm && m === "DELETE") return send(res, 200, files.del(sess, fm[1]));

  throw new HttpError(404, "Tidak ditemukan.");
}

// ---------- statis ----------
function serveStatic(req, res, url) {
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end("Bad request"); }
  if (rel === "/" || rel === "") rel = "/index.html";
  const top = rel.split("/")[1];
  if (rel !== "/index.html" && !PUBLIC_DIRS.includes(top)) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("404 - tidak ditemukan"); }
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep)) { res.writeHead(403); return res.end("Forbidden"); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("404 - tidak ditemukan"); }
    res.writeHead(200, Object.assign({ "Content-Type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" }, SEC_HEADERS));
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://x");
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    return serveStatic(req, res, url);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) send(res, status, { error: status === 500 ? "Kesalahan server." : e.message });
    else res.end();
  }
});

async function main() {
  if (process.argv[2] === "--set-admin-password") {
    const pw = process.argv[3]; if (!pw) { console.error("Pemakaian: node server.js --set-admin-password KATASANDI"); process.exit(1); }
    await auth.setPassword("admin:admin", pw); store.authFile.flush(); console.log("Kata sandi admin diperbarui."); return;
  }
  const first = await auth.bootstrapAdmin();
  absen.normalize(store.db());
  server.listen(PORT, HOST, () => {
    console.log("\n  SiAkad berjalan di:  http://localhost:" + PORT + "   (zona waktu server: " + TZ + ")");
    if (DEV) console.log("\n  ⚠ MODE PENGEMBANGAN: login tanpa sandi, hanya dari komputer ini. Jangan dipakai untuk data nyata.\n    Jalankan tanpa --dev untuk mode normal (dengan login).");
    if (first && !DEV) console.log("\n  AKUN ADMIN AWAL\n    email : " + auth.ADMIN_EMAIL + "\n    sandi : " + first + "\n  (catat sekarang; ganti di Pengaturan setelah masuk)\n");
    if (HOST === "0.0.0.0") for (const list of Object.values(os.networkInterfaces())) for (const i of list || []) if (i.family === "IPv4" && !i.internal) console.log("  Dari jaringan lokal:  http://" + i.address + ":" + PORT);
    console.log("  Data tersimpan di: " + store.DATA_DIR + "\n  Tekan Ctrl+C untuk berhenti.\n");
  }).on("error", (e) => { console.error(e.code === "EADDRINUSE" ? "\n  Port " + PORT + " sedang dipakai. Coba: PORT=3000 node server.js\n" : e); process.exit(1); });
}
main();
