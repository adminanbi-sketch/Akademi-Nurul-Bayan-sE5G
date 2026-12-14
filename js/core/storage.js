// js/storage.js - Penyimpanan berkas di server (+ IndexedDB lokal untuk kamus) + helper export/cetak
window.SiAkad = window.SiAkad || {};

(function(App) {
  const DB_NAME = "siakad_files", STORE = "blobs";
  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error("Browser tidak mendukung penyimpanan file."));
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbPromise;
  }
  async function tx(mode, fn) {
    const d = await openDb();
    return new Promise((res, rej) => {
      const t = d.transaction(STORE, mode);
      const rq = fn(t.objectStore(STORE));
      t.oncomplete = () => res(rq && rq.result);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }

  // idb: penyimpanan lokal (hanya untuk dataset kamus hasil impor pribadi di browser ini)
  const idb = {
    putAs: (id, blob) => tx("readwrite", (s) => s.put(blob, id)).then(() => id),
    get: (id) => tx("readonly", (s) => s.get(id)),
    del: (id) => tx("readwrite", (s) => s.delete(id)),
    clear: () => tx("readwrite", (s) => s.clear())
  };
  // Berkas materi, tugas, rekaman, dan lampiran disimpan di SERVER (id berawalan "s"), jadi bisa dibuka dari perangkat mana pun.
  const SRV = /^s[0-9a-f]{24}$/;
  const fs = {
    async put(blob) {
      let r;
      try {
        r = await fetch("/api/files", { method: "POST", credentials: "same-origin", body: blob,
          headers: { "X-SiAkad": "1", "Content-Type": blob.type || "application/octet-stream", "X-File-Name": encodeURIComponent(blob.name || "berkas") } });
      } catch (e) { throw new Error("Tidak dapat menghubungi server."); }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Gagal mengunggah berkas.");
      return j.id;
    },
    putAs: idb.putAs,
    async get(id) {
      if (!SRV.test(String(id))) return idb.get(id);          // berkas lama yang masih ada di browser ini
      const r = await fetch("/api/files/" + id, { credentials: "same-origin" });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("Gagal membuka berkas.");
      return r.blob();
    },
    async del(id) {
      if (!SRV.test(String(id))) return idb.del(id);
      await fetch("/api/files/" + id, { method: "DELETE", credentials: "same-origin", headers: { "X-SiAkad": "1" } });
    },
    clear: idb.clear
  };

  function saveBlobAs(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  const fmtSize = (b) => {
    b = +b || 0;
    if (b < 1024) return b + " B";
    if (b < 1048576) return (b / 1024).toFixed(1) + " KB";
    return (b / 1048576).toFixed(2) + " MB";
  };

  // scope: "umum" atau id mata kuliah
  function scopeFiles(scope) {
    if (scope === "umum") { if (!Array.isArray(App.db.umum)) App.db.umum = []; return App.db.umum; }
    const k = App.getMk(scope); if (!k.id) return [];
    if (!Array.isArray(k.files)) k.files = [];
    return k.files;
  }

  // Admin: semua folder. Dosen: hanya MK yang diampu. Mahasiswa: hanya baca.
  function canWriteScope(scope) {
    if (App.isAdmin()) return true;
    if (scope === "umum") return false;
    return App.canManageMk(App.getMk(scope));
  }

  const MAX_MB = 50;
  async function uploadFiles(scope, inputId) {
    const input = document.getElementById(inputId);
    if (!canWriteScope(scope)) return alert("Anda tidak berwenang mengunggah ke folder ini.");
    if (!input || !input.files.length) return alert("Pilih file terlebih dahulu.");
    const list = scopeFiles(scope);
    let ok = 0, skipped = [];
    for (const f of [...input.files]) {
      if (f.size > MAX_MB * 1048576) { skipped.push(f.name); continue; }
      try {
        const id = await fs.put(f);
        list.push({ t: "file", id, n: f.name, ty: (f.name.split(".").pop() || "").toUpperCase(), size: f.size, d: App.today() });
        ok++;
      } catch (e) { skipped.push(f.name); }
    }
    App.saveData();
    if (ok) App.addNotification("📁 " + ok + " berkas baru diunggah.");
    alert(ok + " file tersimpan." + (skipped.length ? "\nGagal/terlalu besar (>" + MAX_MB + " MB): " + skipped.join(", ") : ""));
    App.renderApp();
  }

  async function downloadFile(scope, index) {
    const meta = scopeFiles(scope)[index];
    if (!meta || !meta.id) return alert("File ini hanya tercatat namanya (diunggah sebelum fitur penyimpanan aktif). Silakan unggah ulang.");
    try {
      const blob = await fs.get(meta.id);
      if (!blob) return alert("File tidak ditemukan di server.");
      saveBlobAs(blob, meta.n);
    } catch (e) { alert("Gagal membuka file."); }
  }

  async function removeFile(scope, index) {
    if (!canWriteScope(scope)) return alert("Anda tidak berwenang menghapus file ini.");
    const list = scopeFiles(scope), meta = list[index];
    if (!meta || !confirm("Hapus file \"" + meta.n + "\"?")) return;
    if (meta.id) { try { await fs.del(meta.id); } catch (e) {} }
    list.splice(index, 1); App.saveData(); App.renderApp();
  }

  // ---------- Export CSV (Excel) & Cetak (PDF) ----------
  function downloadCsv(filename, head, rows) {
    const q = (v) => '"' + String(v ?? "").replace(/"/g, '""') + '"';
    const csv = "\uFEFF" + [head, ...rows].map((r) => r.map(q).join(";")).join("\r\n");
    saveBlobAs(new Blob([csv], { type: "text/csv;charset=utf-8" }), filename);
  }

  function printHtml(title, bodyHtml) {
    const old = document.getElementById("print-frame"); if (old) old.remove();
    const fr = document.createElement("iframe");
    fr.id = "print-frame"; fr.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    document.body.appendChild(fr);
    const d = fr.contentWindow.document;
    d.open();
    d.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${App.escapeHtml(title)}</title>
      <style>
        body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:24px;font-size:12px}
        h1{font-size:18px;margin:0}h2{font-size:14px;margin:4px 0 14px;font-weight:normal;color:#444}
        table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:5px 7px;text-align:left}
        th{background:#eee}.meta{margin:8px 0 14px;color:#444}
      </style></head><body>
      <h1>${App.escapeHtml(App.db.inst)}</h1><h2>${App.escapeHtml(title)}</h2>
      ${bodyHtml}
      <p class="meta">Dicetak: ${App.today()} ${App.timeNow()}</p></body></html>`);
    d.close();
    setTimeout(() => { fr.contentWindow.focus(); fr.contentWindow.print(); }, 300);
  }

  const tableHtml = (head, rows) => `<table><thead><tr>${head.map((h) => `<th>${App.escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${
    rows.map((r) => `<tr>${r.map((c) => `<td>${App.escapeHtml(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

  Object.assign(App, { fs, canWriteScope, fmtSize, scopeFiles, uploadFiles, downloadFile, removeFile, saveBlobAs, downloadCsv, printHtml, tableHtml });
})(window.SiAkad);
