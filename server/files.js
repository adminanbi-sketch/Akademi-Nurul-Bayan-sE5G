// server/files.js - penyimpanan berkas di server (menggantikan IndexedDB per-browser)
"use strict";
const fs = require("fs"), path = require("path");
const { DATA_DIR } = require("./store");
const { HttpError, randHex } = require("./util");

const DIR = path.join(DATA_DIR, "files");
const MAX = 60 * 1048576;
const ID = /^s[0-9a-f]{24}$/;
const metaPath = (id) => path.join(DIR, id + ".json");

function put(sess, req, res, send) {
  const len = +req.headers["content-length"] || 0;
  if (len > MAX) throw new HttpError(413, "Ukuran file maksimal 60 MB.");
  const id = "s" + randHex(12), tmp = path.join(DIR, id + ".part"), out = fs.createWriteStream(tmp, { mode: 0o600 });
  let n = 0, failed = false;
  const fail = (code, msg) => { if (failed) return; failed = true; out.destroy(); fs.unlink(tmp, () => {}); if (!res.headersSent) send(res, code, { error: msg }); };
  req.on("data", (c) => { n += c.length; if (n > MAX) { fail(413, "Ukuran file maksimal 60 MB."); req.destroy(); } });
  req.on("error", () => fail(400, "Unggahan terputus."));
  req.pipe(out);
  out.on("finish", () => {
    if (failed) return;
    let name = "berkas"; try { name = decodeURIComponent(String(req.headers["x-file-name"] || "berkas")); } catch (e) {}
    const meta = { n: name.slice(0, 200), ty: String(req.headers["content-type"] || "application/octet-stream").slice(0, 100), size: n, owner: sess.key, ownerRole: sess.role, t: Date.now() };
    fs.writeFileSync(metaPath(id), JSON.stringify(meta), { mode: 0o600 });
    fs.renameSync(tmp, path.join(DIR, id));
    send(res, 200, { id });
  });
}

function get(sess, id, res) {
  if (!ID.test(id) || !fs.existsSync(metaPath(id))) throw new HttpError(404, "File tidak ditemukan.");
  const meta = JSON.parse(fs.readFileSync(metaPath(id), "utf8"));
  // mahasiswa hanya boleh membuka berkas miliknya sendiri atau berkas yang diunggah staf (materi)
  if (sess.role === "mahasiswa" && meta.owner !== sess.key && meta.ownerRole === "mahasiswa") throw new HttpError(403, "Tidak diizinkan.");
  res.writeHead(200, {
    "Content-Type": meta.ty, "Content-Length": meta.size, "Cache-Control": "private, max-age=3600",
    "Content-Disposition": "attachment", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'"
  });
  fs.createReadStream(path.join(DIR, id)).pipe(res);
}

function del(sess, id) {
  if (!ID.test(id) || !fs.existsSync(metaPath(id))) return { ok: true };
  const meta = JSON.parse(fs.readFileSync(metaPath(id), "utf8"));
  if (meta.owner !== sess.key && sess.role === "mahasiswa") throw new HttpError(403, "Tidak diizinkan.");
  if (meta.owner !== sess.key && meta.ownerRole === "admin" && sess.role !== "admin") throw new HttpError(403, "Tidak diizinkan.");
  fs.unlink(path.join(DIR, id), () => {}); fs.unlink(metaPath(id), () => {});
  return { ok: true };
}

module.exports = { put, get, del };
