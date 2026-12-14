// js/views/matakuliah.js
window.SiAkad = window.SiAkad || {};

(function(App) {
  function renderMataKuliah() {
    const f = App.S.edit;
    const query = App.S.q.toLowerCase();

    // Filter Mata Kuliah berdasarkan pencarian
    const filteredMk = App.mkSaya().filter(k =>
      (k.nama + " " + App.dosenNama(k)).toLowerCase().includes(query)
    );

    return `
      <div class="card" style="display:flex; justify-content:space-between; align-items:center; border-left:4px solid var(--pr); flex-wrap:wrap; gap:10px;">
        <div>
          <b style="font-size:16px;">🛠️ Panel Pengelolaan Mata Kuliah</b>
          <div style="font-size:13px; color:var(--mu); margin-top:4px;">Kelola data kelas, jadwal, tautan Zoom, dan materi.</div>
        </div>
        ${App.isAdmin() ? `<button class="btn" onclick="openMkForm()">+ Tambah MK</button>` : ""}
      </div>

      ${f ? mkForm() : ""}
      
      <div class="card tw" style="padding:0; overflow:hidden;">
        <table class="responsive-table" style="min-width:100%;">
          <thead>
            <tr>
              <th style="width:30%;">Mata Kuliah & Dosen</th>
              <th style="width:20%;">Jadwal</th>
              <th style="width:20%;">Tautan Kelas</th>
              <th style="width:10%;">Materi</th>
              <th style="width:20%; text-align:right;">Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${filteredMk.length ? filteredMk.map((k) => `
                <tr class="tr-mk">
                  <td>
                    <div style="font-weight:700; font-size:14px; color:var(--tx);">${App.escapeHtml(k.nama)}</div>
                    <div style="font-size:12px; color:var(--mu); margin-top:2px;">${App.escapeHtml(App.dosenNama(k))}</div>
                  </td>
                  <td>
                    <span class="tag" style="background:var(--bg); font-weight:600;">${k.jadwal ? App.escapeHtml(k.jadwal) : 'Belum diatur'}</span>
                  </td>
                  <td>
                    <div style="display:flex; flex-direction:column; gap:4px;">
                      <span style="font-size:11px; font-weight:600; color:${k.zoom ? 'var(--ac)' : 'var(--mu)'}">${k.zoom ? '✅ Zoom Siap' : '❌ Zoom Kosong'}</span>
                      <span style="font-size:11px; font-weight:600; color:${k.yt ? 'var(--ac)' : 'var(--mu)'}">${k.yt ? '✅ YouTube Siap' : '❌ YouTube Kosong'}</span>
                    </div>
                  </td>
                  <td>
                    <button class="btn g s" style="font-size:11px; padding:4px 8px;" onclick="toggleFiles(${k.id})">
                      📁 ${k.files ? k.files.length : 0} File
                    </button>
                  </td>
                  <td class="td-aksi">
                    <button class="btn g s" onclick="editMk(${k.id})" title="Edit MK">✏️</button>
                    ${App.isAdmin() ? `<button class="btn d s" onclick="delMk(${k.id})" title="Hapus MK">🗑️</button>` : ""}
                  </td>
                </tr>
                ${App.S.mkx == k.id ? `
                  <tr style="background:var(--bg);">
                    <td colspan="5" style="padding:0;">${renderFilesSection(k)}</td>
                  </tr>
                ` : ""}
            `).join("") : `
              <tr><td colspan="5" style="text-align:center; padding:30px; color:var(--mu);">Mata kuliah tidak ditemukan.</td></tr>
            `}
          </tbody>
        </table>
      </div>
    `;
  }

  // Bagian Kelola File
  function renderFilesSection(k) {
    const files = k.files || [];
    return `
      <div style="padding:16px 20px; border-left:4px solid var(--ac);">
        <b style="font-size:12px; text-transform:uppercase; color:var(--mu); margin-bottom:10px; display:block;">Daftar Materi: ${App.escapeHtml(k.nama)}</b>
        <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap:10px; margin-bottom:16px;">
          ${files.length ? files.map((x, i) => `
            <div style="background:var(--card); border:1px solid var(--bd); padding:8px 12px; border-radius:var(--radius-sm); display:flex; justify-content:space-between; align-items:center;">
              <div style="font-size:12px;">
                ${x.t == "folder" ? "📁" : "📄"} <span style="font-weight:600;">${App.escapeHtml(x.n)}</span>
              </div>
              <span style="white-space:nowrap">
                <button class="btn g s" style="padding:2px 6px; font-size:10px;" onclick="downloadFile(${k.id}, ${i})">⬇️</button>
                <button class="btn d s" style="padding:2px 6px; font-size:10px;" onclick="delFile(${k.id}, ${i})">×</button>
              </span>
            </div>
          `).join("") : `<div style="font-size:12px; color:var(--mu); font-style:italic;">Belum ada materi.</div>`}
        </div>
        <div class="row">
          <input type="file" id="fl" multiple style="flex:1; font-size:12px; margin:0; padding:6px;">
          <button class="btn s" onclick="addFile(${k.id})">Unggah Materi</button>
        </div>
      </div>
    `;
  }

  // Modal Detail MK (untuk Mahasiswa)
  function openMkDetail(id) {
    const k = App.getMk(id); const myId = App.S.me; if (!k.id) return;
    const persen = App.persenHadir(myId, k.id);
    const isLayak = App.layakHadir(myId, k.id);

    const modal = document.createElement("div");
    modal.id = "mk-modal";
    modal.style = "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);display:flex;align-items:center;justify-content:center;z-index:9999;padding:20px;backdrop-filter:blur(3px);";
    modal.innerHTML = `
      <div style="background:var(--card);width:100%;max-width:500px;border-radius:var(--radius-lg);box-shadow:var(--sh-lg);overflow:hidden; animation: slideUp 0.3s ease;">
        <div style="background:linear-gradient(135deg, var(--pr-soft), var(--card)); padding:20px; border-bottom:1px solid var(--bd); position:relative;">
          <button onclick="document.getElementById('mk-modal').remove()" style="position:absolute;top:15px;right:15px;background:none;border:0;font-size:20px;cursor:pointer;color:var(--mu);">✖</button>
          <div style="width:40px;height:40px;background:#fff;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:20px;margin-bottom:10px;box-shadow:var(--sh-sm)">📖</div>
          <h3 style="margin:0;font-size:18px;color:var(--tx)">${App.escapeHtml(k.nama)}</h3>
          <div style="font-size:13px;color:var(--tx-sec);margin-top:4px">${App.escapeHtml(App.dosenNama(k))}</div>
          <div style="font-size:12px;color:var(--pr);margin-top:6px;font-weight:600;">🕒 ${App.escapeHtml(k.jadwal || 'Jadwal belum diatur')}</div>
        </div>
        <div style="padding:20px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;background:${isLayak ? 'var(--ac-soft)' : 'var(--pr-soft)'};padding:10px 14px;border-radius:var(--radius);border:1px solid ${isLayak ? 'var(--ac-bd)' : 'var(--pr-bd)'}">
            <div style="font-size:13px;font-weight:600;color:${isLayak ? 'var(--ac)' : 'var(--pr)'}">Kehadiran: ${persen}%</div>
            ${isLayak ? '<span style="font-size:11px;color:var(--ac)">✅ Memenuhi Syarat</span>' : '<span style="font-size:11px;color:var(--pr)">⚠️ Minimal ${App.cfg().minHadir}%</span>'}
          </div>
          <div style="display:flex;flex-direction:column;gap:10px;margin-bottom:20px;">
            <button class="btn" ${k.zoom ? "" : "disabled"} onclick="openZoom(${k.id}); document.getElementById('mk-modal').remove();">🎥 Gabung Zoom</button>
            <button class="btn g" ${k.yt ? "" : "disabled"} onclick="openYouTube(${k.id}); document.getElementById('mk-modal').remove();">▶️ Tonton YouTube</button>
          </div>
          <div>
            <div style="font-size:12px;font-weight:700;color:var(--mu);text-transform:uppercase;margin-bottom:8px">Materi</div>
            ${(k.files && k.files.length > 0) ? k.files.map((f, i) => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px dashed var(--bd);">
                <span style="font-size:13px;">${f.t === 'folder' ? '📁' : '📄'} ${App.escapeHtml(f.n)}</span>
                <button class="btn g s" style="padding:2px 8px" onclick="downloadFile(${k.id}, ${i})">⬇️</button>
              </div>
            `).join("") : `<p style="font-size:13px;color:var(--mu);font-style:italic;">Belum ada materi.</p>`}
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });
  }

  function openMkForm() { if (!App.isAdmin()) return; App.S.edit = {}; App.renderApp(); }
  function editMk(id) { const k = App.db.mk.find((x) => x.id == id); if (!k || !App.canManageMk(k)) return; App.S.edit = k; App.renderApp(); }
  function toggleFiles(id) { App.S.mkx = App.S.mkx == id ? null : id; App.renderApp(); }
  function cancelMkForm() { App.S.edit = null; App.renderApp(); }

  const HARI = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];
  function parseJadwal(str) {
    const m = /^\s*([A-Za-z]+)\s*,\s*(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})\s*$/.exec(str || "");
    return m ? { hari: m[1], mulai: m[2], selesai: m[3] } : { hari: "", mulai: "", selesai: "" };
  }

  // FORM TAMBAH/EDIT MK (dosen dipilih dari daftar, jadwal terstruktur)
  function mkForm() {
    const k = App.S.edit || {};
    const j = parseJadwal(k.jadwal);
    const admin = App.isAdmin();
    return `
      <div class="card" style="background:var(--bg); border-left:4px solid var(--ac);">
        <b style="display:block; margin-bottom:10px; color:var(--ac);">${k.id ? "✏️ Edit" : "➕ Tambah"} Mata Kuliah</b>
        <div class="grid">
          <div><label>Nama MK</label><input id="kn" value="${App.escapeHtml(k.nama)}" ${admin ? "" : "disabled"}></div>
          <div><label>Dosen Pengampu</label>
            <select id="kd" ${admin ? "" : "disabled"}>
              ${App.db.dosen.map((d) => `<option value="${d.id}" ${d.id == k.dosen_id ? "selected" : ""}>${App.escapeHtml(d.nama)}</option>`).join("")}
            </select></div>
          <div><label>Hari</label>
            <select id="kjh"><option value="">(belum diatur)</option>${HARI.map((h) => `<option ${h === j.hari ? "selected" : ""}>${h}</option>`).join("")}</select></div>
          <div class="row" style="gap:8px">
            <div style="flex:1"><label>Mulai</label><input id="kjm" type="time" value="${j.mulai}"></div>
            <div style="flex:1"><label>Selesai</label><input id="kjs" type="time" value="${j.selesai}"></div>
          </div>
          <div><label>Link Zoom</label><input id="kz" value="${App.escapeHtml(k.zoom)}" placeholder="https://..."></div>
          <div><label>Link YouTube</label><input id="ky" value="${App.escapeHtml(k.yt)}" placeholder="https://..."></div>
        </div>
        <div class="row" style="margin-top:6px">
          <button class="btn" onclick="saveMk()">Simpan</button>
          <button class="btn g" onclick="cancelMkForm()">Batal</button>
        </div>
      </div>
    `;
  }

  function saveMk() {
    const val = (id) => document.getElementById(id).value.trim();
    const o = App.S.edit;
    if (o.id ? !App.canManageMk(o) : !App.isAdmin()) return alert("Tidak berwenang.");
    const admin = App.isAdmin();
    const nama = admin ? val("kn") : o.nama;
    if (!nama) return alert("Nama MK wajib diisi");
    if (admin && App.db.mk.some((k) => k.nama.toLowerCase() === nama.toLowerCase() && k.id != o.id)) return alert("Nama mata kuliah sudah ada.");

    const hari = val("kjh"), mulai = val("kjm"), selesai = val("kjs");
    let jadwal = "";
    if (hari || mulai || selesai) {
      if (!hari || !mulai || !selesai) return alert("Lengkapi hari, jam mulai, dan jam selesai (atau kosongkan semuanya).");
      if (mulai >= selesai) return alert("Jam selesai harus setelah jam mulai.");
      jadwal = `${hari}, ${mulai}-${selesai}`;
    }
    const zoom = val("kz"), yt = val("ky");
    if ((zoom && !App.safeUrl(zoom)) || (yt && !App.safeUrl(yt))) return alert("Link harus diawali http:// atau https://");

    const data = { jadwal, zoom: App.safeUrl(zoom), yt: App.safeUrl(yt) };
    if (admin) {
      const ds = App.getDosen(+val("kd"));
      if (!ds) return alert("Pilih dosen pengampu (tambahkan dulu di menu Dosen).");
      Object.assign(data, { nama, dosen_id: ds.id, dosen: ds.nama });
    }
    if (o.id) Object.assign(o, data);
    else App.db.mk.push({ id: App.nextId(App.db.mk), files: [], gform: "", ...data });

    App.saveData(); App.S.edit = null; App.renderApp();
  }

  function delMk(id) {
    if (!App.isAdmin()) return;
    if (confirm("Hapus MK ini beserta absensi, nilai, kuis, dan berkasnya?")) { App.removeMk(id); App.renderApp(); }
  }
  function addFile(id) { App.uploadFiles(id, "fl"); }
  function delFile(id, index) { App.removeFile(id, index); }

  Object.assign(App, { renderMataKuliah, openMkDetail, renderFilesSection, openMkForm, editMk, toggleFiles, mkForm, cancelMkForm, saveMk, delMk, addFile, delFile });
})(window.SiAkad);