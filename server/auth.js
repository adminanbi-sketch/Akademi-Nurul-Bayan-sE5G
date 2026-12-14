// server/auth.js - kata sandi (scrypt), sesi cookie HttpOnly, pembatas percobaan login
"use strict";
const crypto = require("crypto");
const { promisify } = require("util");
const { authFile, db } = require("./store");
const { HttpError, sha256, randHex, safeEq, parseCookies } = require("./util");

const scrypt = promisify(crypto.scrypt);
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "admin@siakad.id").toLowerCase();
const SESSION_MS = 12 * 3600e3, SESSION_MAX_MS = 7 * 24 * 3600e3;
const MIN_PW = 8;
const A = () => authFile.data;

async function hashPw(pw, salt) {
  salt = salt || randHex(16);
  const h = await scrypt(String(pw), salt, 64, { N: 16384, r: 8, p: 1 });
  return { salt, hash: h.toString("hex") };
}
async function checkPw(pw, rec) {
  const h = await scrypt(String(pw), rec.salt, 64, { N: 16384, r: 8, p: 1 });
  return safeEq(h.toString("hex"), rec.hash);
}
const ALPHA = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const genPassword = (n = 10) => Array.from({ length: n }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join("");

// ---------- akun (diturunkan dari data mahasiswa/dosen) ----------
const keyOf = (role, me) => role + ":" + me;
function findByEmail(email) {
  const e = String(email || "").trim().toLowerCase(); if (!e) return null;
  if (e === ADMIN_EMAIL) return { role: "admin", me: "admin", key: "admin:admin" };
  const d = db().dosen.find((x) => x.email && String(x.email).toLowerCase() === e);
  if (d) return { role: "dosen", me: d.id, key: keyOf("dosen", d.id) };
  const m = db().mhs.find((x) => x.email && String(x.email).toLowerCase() === e);
  if (m) return { role: "mahasiswa", me: m.id, key: keyOf("mahasiswa", m.id), status: m.status || "Aktif" };
  return null;
}
function entity(role, me) {
  if (role === "admin") return { nama: "Admin", email: ADMIN_EMAIL };
  if (role === "dosen") return db().dosen.find((x) => x.id == me) || null;
  if (role === "mahasiswa") return db().mhs.find((x) => x.id == me) || null;
  return null;
}
const hasPassword = (key) => !!A().users[key];

// ---------- pembatas percobaan login ----------
const fails = new Map();
function throttle(id) {
  const f = fails.get(id);
  if (f && f.until > Date.now()) throw new HttpError(429, "Terlalu banyak percobaan. Coba lagi dalam beberapa menit.");
}
function noteFail(id) {
  const f = fails.get(id) || { n: 0, until: 0 };
  if (f.until && f.until <= Date.now()) { f.n = 0; f.until = 0; }
  f.n++; if (f.n >= 5) f.until = Date.now() + 10 * 60e3;
  fails.set(id, f);
  if (fails.size > 5000) for (const [k, v] of fails) if (v.until < Date.now() && v.n < 5) fails.delete(k);
}

// ---------- sesi ----------
async function login(email, password, ip) {
  email = String(email || "").trim().toLowerCase();
  const ids = ["ip:" + ip, "em:" + email];
  ids.forEach(throttle);
  const acc = findByEmail(email), rec = acc && A().users[acc.key];
  const dummy = { salt: "0".repeat(32), hash: "0".repeat(128) };
  const ok = await checkPw(password || "", rec || dummy);
  if (!acc || !rec || !ok) {
    ids.forEach(noteFail);
    if (acc && !rec) throw new HttpError(401, "Akun ini belum punya kata sandi. Hubungi admin akademik.");
    throw new HttpError(401, "Email atau kata sandi salah.");
  }
  if (acc.role === "mahasiswa" && acc.status !== "Aktif") throw new HttpError(403, "Akun mahasiswa ini berstatus " + acc.status.toLowerCase() + ". Hubungi admin akademik.");
  fails.delete("em:" + email);
  const token = randHex(32), now = Date.now();
  A().sessions[sha256(token)] = { key: acc.key, role: acc.role, me: acc.me, t: now, exp: now + SESSION_MS };
  authFile.save();
  return { token, acc };
}
function session(req) {
  const tok = parseCookies(req).sid; if (!tok) return null;
  const h = sha256(tok), s = A().sessions[h]; if (!s) return null;
  const now = Date.now();
  if (s.exp < now || s.t + SESSION_MAX_MS < now) { delete A().sessions[h]; authFile.save(); return null; }
  const e = entity(s.role, s.me);
  if (!e || (s.role === "mahasiswa" && (e.status || "Aktif") !== "Aktif")) { delete A().sessions[h]; authFile.save(); return null; }
  if (s.exp - now < SESSION_MS / 2) { s.exp = now + SESSION_MS; authFile.save(); }
  return { sid: h, key: s.key, role: s.role, me: s.me, nama: e.nama, email: e.email };
}
function logout(sid) { delete A().sessions[sid]; authFile.save(); }
function dropSessions(key) { Object.keys(A().sessions).forEach((h) => { if (A().sessions[h].key === key) delete A().sessions[h]; }); }

async function setPassword(key, pw) {
  if (String(pw || "").length < MIN_PW) throw new HttpError(400, "Kata sandi minimal " + MIN_PW + " karakter.");
  A().users[key] = await hashPw(pw); A().users[key].t = Date.now();
  dropSessions(key); authFile.save();
}
async function changeOwn(sess, oldPw, newPw) {
  const rec = A().users[sess.key];
  if (!rec || !(await checkPw(oldPw || "", rec))) throw new HttpError(403, "Kata sandi lama salah.");
  await setPassword(sess.key, newPw);
}
// hapus sandi/sesi akun yang datanya sudah tidak ada
function pruneAccounts() {
  let ch = false;
  Object.keys(A().users).forEach((k) => { const [r, id] = k.split(":"); if (!entity(r, id)) { delete A().users[k]; ch = true; } });
  Object.keys(A().sessions).forEach((h) => { const s = A().sessions[h]; if (!entity(s.role, s.me)) { delete A().sessions[h]; ch = true; } });
  if (ch) authFile.save();
}
// kata sandi admin awal
async function bootstrapAdmin() {
  if (A().users["admin:admin"]) return null;
  const pw = process.env.ADMIN_PASSWORD || genPassword(12);
  await setPassword("admin:admin", pw);
  return process.env.ADMIN_PASSWORD ? "(dari ADMIN_PASSWORD)" : pw;
}
// ---- khusus mode pengembangan (server.js menolak mengaktifkannya selain --dev) ----
function listAccounts() {
  const d = db(), out = [{ role: "admin", me: "admin", nama: "Admin", email: ADMIN_EMAIL }];
  d.dosen.filter((x) => x.email).forEach((x) => out.push({ role: "dosen", me: x.id, nama: x.nama, email: x.email }));
  d.mhs.filter((x) => x.email && (x.status || "Aktif") === "Aktif").forEach((x) => out.push({ role: "mahasiswa", me: x.id, nama: x.nama, email: x.email }));
  return out.slice(0, 200);
}
function devSession(acc) {
  const token = randHex(32), now = Date.now();
  A().sessions[sha256(token)] = { key: keyOf(acc.role, acc.me), role: acc.role, me: acc.me, t: now, exp: now + SESSION_MS };
  authFile.save(); return token;
}
const sessionCookie = (token, secure, maxAge) => `sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;

module.exports = { listAccounts, devSession, ADMIN_EMAIL, MIN_PW, login, session, logout, setPassword, changeOwn, pruneAccounts, bootstrapAdmin, genPassword, hasPassword, entity, keyOf, sessionCookie, SESSION_MS };
