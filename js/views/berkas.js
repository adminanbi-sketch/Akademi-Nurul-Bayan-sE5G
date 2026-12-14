// js/views/berkas.js - Penyimpanan file (admin/dosen mengelola, mahasiswa hanya mengunduh)
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  const ICON = { PDF: "📕", DOC: "📘", DOCX: "📘", XLS: "📗", XLSX: "📗", PPT: "📙", PPTX: "📙", MP3: "🎧", MP4: "🎬", JPG: "🖼️", JPEG: "🖼️", PNG: "🖼️", ZIP: "🗜️" };

  function renderBerkas() {
    const scopeOk = (v) => v === "umum" || App.isAdmin() || App.S.role === "mahasiswa" || App.mkSaya().some((k) => k.id == v);
    let scope = App.S.fscope === undefined ? "umum" : App.S.fscope;
    if (!scopeOk(scope)) scope = "umum";
    const staff = App.canWriteScope(scope);
    const list = App.scopeFiles(scope);
    const folderMk = App.S.role === "dosen" ? App.mkSaya() : App.db.mk;
    const scopes = [["umum", "📂 Umum (semua kelas)"], ...folderMk.map((k) => [String(k.id), "📚 " + k.nama])];

    let total = 0, count = 0;
    [App.db.umum, ...App.db.mk.map((k) => k.files)].forEach((arr) => (arr || []).forEach((f) => { total += +f.size || 0; count++; }));

    return `
      <div class="card" style="border-left:4px solid var(--ac)">
        <b style="font-size:16px">🗂️ Penyimpanan Berkas</b>
        <div style="font-size:13px;color:var(--mu);margin-top:4px">${count} berkas • ${App.fmtSize(total)} tersimpan di perangkat ini</div>
        <label>Folder</label>
        <select onchange="pilihFolder(this.value)">
          ${scopes.map((s) => `<option value="${s[0]}" ${String(scope) === s[0] ? "selected" : ""}>${E(s[1])}</option>`).join("")}
        </select>
        ${staff ? `
        <div class="row" style="margin-top:10px">
          <input type="file" id="fl-up" multiple style="flex:1;font-size:12px;margin:0;padding:6px">
          <button class="btn" onclick="uploadFiles(${scope === "umum" ? "'umum'" : scope}, 'fl-up')">⬆️ Unggah</button>
        </div>
        <div style="font-size:11px;color:var(--mu);margin-top:6px">Maks. 50 MB per file. File disimpan di browser perangkat ini.</div>` : ""}
      </div>

      <div class="card" style="padding:0;overflow:hidden">
        ${list.length ? list.map((f, i) => `
          <div style="display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--bd)">
            <div style="font-size:22px">${ICON[f.ty] || "📄"}</div>
            <div style="flex:1;min-width:0">
              <div style="font-weight:600;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${E(f.n)}</div>
              <div style="font-size:11px;color:var(--mu)">${f.size ? App.fmtSize(f.size) + " • " : ""}${f.d || ""}${f.id ? "" : " • (hanya nama, belum ada isi)"}</div>
            </div>
            <button class="btn g s" onclick="downloadFile(${scope === "umum" ? "'umum'" : scope}, ${i})">⬇️</button>
            ${staff ? `<button class="btn d s" onclick="removeFile(${scope === "umum" ? "'umum'" : scope}, ${i})">🗑️</button>` : ""}
          </div>`).join("")
        : `<div style="text-align:center;padding:40px;color:var(--mu)">📭 Folder ini masih kosong.</div>`}
      </div>`;
  }
  function pilihFolder(v) { App.S.fscope = v === "umum" ? "umum" : +v; App.renderApp(); }

  Object.assign(App, { renderBerkas, pilihFolder });
})(window.SiAkad);
