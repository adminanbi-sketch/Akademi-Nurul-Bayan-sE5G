// server/util.js - helper kecil: waktu server, body JSON, cookie, respons
"use strict";
const crypto = require("crypto");

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const TZ = process.env.APP_TZ || "Asia/Jakarta";
const fmtCache = new Map();

// Jam SERVER pada zona waktu lembaga. Tidak pernah memakai jam perangkat pengguna.
function clock(ms = Date.now(), tz = TZ) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short" });
    fmtCache.set(tz, f);
  }
  const p = {};
  f.formatToParts(new Date(ms)).forEach((x) => { p[x.type] = x.value; });
  const hh = p.hour === "24" ? "00" : p.hour;
  return { date: `${p.year}-${p.month}-${p.day}`, hhmm: `${hh}:${p.minute}`, minutes: +hh * 60 + +p.minute, dow: WD[p.weekday], hari: DAYS[WD[p.weekday]], ms };
}
const addDays = (date, n) => { const d = new Date(date + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let n = 0;
    req.on("data", (c) => { n += c.length; if (n > limit) { reject(new HttpError(413, "Data terlalu besar.")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
// JSON.parse yang membuang kunci __proto__ (cegah prototype pollution lewat Object.assign)
const parseJson = (buf) => {
  try { return JSON.parse(buf.toString("utf8") || "{}", (k, v) => (k === "__proto__" ? undefined : v)); }
  catch (e) { throw new HttpError(400, "JSON tidak valid."); }
};

const parseCookies = (req) => {
  const out = {};
  String(req.headers.cookie || "").split(";").forEach((p) => { const i = p.indexOf("="); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return out;
};

function send(res, status, obj, headers) {
  const body = JSON.stringify(obj);
  res.writeHead(status, Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, headers || {}));
  res.end(body);
}

const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex");
const randHex = (n) => crypto.randomBytes(n).toString("hex");
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const maxId = (arr) => arr.reduce((m, r) => Math.max(m, +r.id || 0), 0);

module.exports = { TZ, DAYS, clock, addDays, HttpError, readBody, parseJson, parseCookies, send, sha256, randHex, safeEq, clamp, maxId };
