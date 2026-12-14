// js/core/api.js - Klien API + mesin sinkronisasi data ke server.
// Server adalah sumber kebenaran. Klien hanya menyimpan salinan kerja di memori (tidak lagi di localStorage).
window.SiAkad = window.SiAkad || {};

(function(App) {
  const COLS = ["dosen", "mhs", "mk", "nilai", "setor", "notif", "kuis", "hasil", "info", "umum", "latihan", "baca", "kamus", "jenisBayar", "tagihan"];
  const SCALARS = ["cfg", "inst", "hafal"];
  const keyOf = (col, r) => (col === "nilai" ? `${r.m}|${r.k}|${r.j}` : String(r.id));
  const J = (x) => JSON.stringify(x);

  App.skew = 0;   // selisih jam server - jam perangkat (hanya untuk tampilan; penegakan ada di server)

  async function api(method, path, body, opt) {
    let r;
    try {
      r = await fetch(path, { method, credentials: "same-origin", headers: { "X-SiAkad": "1", "Content-Type": "application/json" }, body: body === undefined ? undefined : J(body) });
    } catch (e) { throw Object.assign(new Error("Tidak dapat menghubungi server."), { offline: true }); }
    let j = null; try { j = await r.json(); } catch (e) {}
    if (j && j.ms) App.skew = j.ms - Date.now();
    if (r.status === 401 && !(opt && opt.quiet)) { if (App.onSessionLost) App.onSessionLost(); }
    if (!r.ok) throw Object.assign(new Error((j && j.error) || "Kesalahan " + r.status), { status: r.status });
    return j;
  }

  // ---------- sinkronisasi ----------
  let baseline = {}, known = {}, timer = null, busy = false, again = false, pollId = null;

  const snap = (db) => { const o = {}; COLS.concat(SCALARS).forEach((c) => { o[c] = J(db[c]); }); return o; };
  const keysOf = (db) => { const o = {}; COLS.forEach((c) => { o[c] = (db[c] || []).map((r) => keyOf(c, r)); }); return o; };

  function banner(msg) {
    let el = document.getElementById("net-banner");
    if (!msg) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("div"); el.id = "net-banner"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.textContent = msg;
  }

  // Tampilkan ulang hanya bila aman (tidak sedang mengetik, merekam, atau mengerjakan kuis)
  function softRender() {
    const a = document.activeElement, typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== "button";
    if (typing || document.getElementById("mk-modal") || App.S.kz || (App.recorder && App.recorder.state() !== "idle")) return;
    App.renderApp();
  }

  // Samakan data lokal dengan jawaban server TANPA mengganti objek (referensi di layar tetap valid).
  function reconcile(remote, sentSnap) {
    const db = App.db; let changed = false;
    COLS.forEach((col) => {
      if (J(db[col]) !== sentSnap[col]) return;            // diubah pengguna saat permintaan berjalan: kirim lagi nanti
      const loc = db[col], rem = Array.isArray(remote[col]) ? remote[col] : [];
      const lm = new Map(loc.map((r) => [keyOf(col, r), r]));
      const out = rem.map((r) => {
        const l = lm.get(keyOf(col, r));
        if (!l) { changed = true; return r; }
        if (J(l) !== J(r)) { Object.keys(l).forEach((k) => delete l[k]); Object.assign(l, r); changed = true; }
        return l;
      });
      if (out.length !== loc.length) changed = true;
      loc.splice(0, loc.length, ...out);
      baseline[col] = J(db[col]); known[col] = keysOf(db)[col];
    });
    SCALARS.forEach((s) => {
      if (J(db[s]) !== sentSnap[s] || remote[s] === undefined) return;
      if (J(db[s]) !== J(remote[s])) changed = true;
      if (s === "inst") db.inst = remote.inst; else { Object.keys(db[s]).forEach((k) => delete db[s][k]); Object.assign(db[s], remote[s]); }
      baseline[s] = J(db[s]);
    });
    if (remote.seq) { db.seq = db.seq || {}; Object.keys(remote.seq).forEach((k) => { db.seq[k] = Math.max(db.seq[k] || 0, remote.seq[k] || 0); }); }
    // absensi tidak pernah ditulis klien: ganti utuh dari server
    const ab = Array.isArray(remote.absen) ? remote.absen : [];
    if (J(db.absen) !== J(ab)) { db.absen.splice(0, db.absen.length, ...ab); changed = true; }
    return changed;
  }

  async function run(pullOnly) {
    if (!App.S.logged) return;
    if (busy) { again = true; return; }
    busy = true; clearTimeout(timer); timer = null;
    try {
      const db = App.db, sent = snap(db), data = {};
      let dirty = false;
      COLS.concat(SCALARS).forEach((c) => { if (!pullOnly && sent[c] !== baseline[c]) { data[c] = db[c]; dirty = true; } });
      if (dirty) data.seq = db.seq;
      const r = await api("POST", "/api/sync", { data: dirty ? data : null, known });
      const changed = reconcile(r.db, sent);
      if (r.db.empty !== undefined) App.db.empty = !!r.db.empty;
      banner("");
      if (changed) softRender();
    } catch (e) {
      if (e.offline || !e.status) { banner("⚠️ Tidak tersambung ke server. Perubahan akan dikirim ulang otomatis."); timer = setTimeout(() => run(), 5000); }
      else if (e.status !== 401) banner("⚠️ " + e.message);
    } finally { busy = false; if (again) { again = false; schedule(); } }
  }
  function schedule() { if (!App.S.logged || timer) return; timer = setTimeout(() => { timer = null; run(); }, 400); }

  // Muat data dari server (setelah login / buka ulang halaman)
  async function load(remote) {
    const db = App.migrate(remote);
    App.db = db;
    baseline = snap(db); known = keysOf(db);
  }
  async function pull(initial) {
    const r = await api("POST", "/api/sync", { data: null, known: {} });
    await load(r.db);
    return r.db;
  }
  function startPolling() {
    stopPolling();
    pollId = setInterval(() => { if (!document.hidden) run(true); }, 20000);
    document.addEventListener("visibilitychange", onVis);
  }
  const onVis = () => { if (!document.hidden) run(true); };
  function stopPolling() { clearInterval(pollId); pollId = null; document.removeEventListener("visibilitychange", onVis); clearTimeout(timer); timer = null; banner(""); }

  // Pulihkan seluruh data (admin) -> server
  async function restore(dbObj) {
    const r = await api("POST", "/api/restore", { db: dbObj });
    await load(r.db);
    return r.db;
  }

  Object.assign(App, { api, syncNow: () => run(false), pullNow: () => run(true), scheduleSync: schedule, loadFromServer: pull, startPolling, stopPolling, restoreToServer: restore, softRender });
})(window.SiAkad);
