// js/views/materi.js - Halaman Materi Perkuliahan (per mata kuliah, per pertemuan)
// Data: mk.materi = [{ id, p, judul, jenis: "berkas"|"tautan"|"video", url, fid, n, ty, size, d, by }]
// p = nomor pertemuan (0 = berkas umum). Berkas lama (mk.files) tetap tampil di "Umum".
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  const ic = (k, n) => App.icon(k, n || 20);
  const MAX_MB = 50;

  const daftarMk = () => App.isAdmin() ? App.db.mk : App.S.role === "dosen" ? App.mkSaya() : App.db.mk;
  const bolehKelola = (k) => App.canManageMk(k);
  const materiOf = (k) => { if (!Array.isArray(k.materi)) k.materi = []; return k.materi; };

  function ikon(it) {
    if (it.jenis === "video") return ["vid", "vid"];
    if (it.jenis === "tautan") return ["link", "lnk"];
    return /^(PDF)$/i.test(it.ty || "") ? ["pdf", "pdf"] : ["", "pdf"];
  }
  const jenisLabel = (it) => it.jenis === "video" ? "Video" : it.jenis === "tautan" ? "Tautan" : (it.ty || "Berkas");

  function itemRow(k, it, kelola) {
    const [cls, ik] = ikon(it);
    return `
      <div class="mat-item">
        <span class="mat-ico ${cls}">${ic(ik)}</span>
        <div class="grow"><b>${E(it.judul)}</b><small>${jenisLabel(it)}${it.size ? " • " + App.fmtSize(it.size) : ""} • ${it.d}${it.by ? " • " + E(it.by) : ""}</small></div>
        <div class="acts">
          <button class="btn g s" onclick="bukaMateri(${k.id},${it.id})">${it.jenis === "berkas" ? ic("dl", 16) + " Unduh" : "Buka"}</button>
          ${kelola ? `<button class="btn d s" onclick="hapusMateri(${k.id},${it.id})" aria-label="Hapus materi">${ic("trash", 16)}</button>` : ""}
        </div>
      </div>`;
  }

  function legacyRows(k, kelola) {
    return (k.files || []).map((f, i) => `
      <div class="mat-item">
        <span class="mat-ico ${/pdf/i.test(f.ty || f.n) ? "pdf" : ""}">${ic("pdf")}</span>
        <div class="grow"><b>${E(f.n)}</b><small>${f.t === "folder" ? "Folder" : (f.ty || "Berkas")}${f.size ? " • " + App.fmtSize(f.size) : ""}${f.d ? " • " + f.d : ""}</small></div>
        <div class="acts">
          <button class="btn g s" onclick="downloadFile(${k.id},${i})">${ic("dl", 16)} Unduh</button>
          ${kelola ? `<button class="btn d s" onclick="delFile(${k.id},${i})" aria-label="Hapus berkas">${ic("trash", 16)}</button>` : ""}
        </div>
      </div>`).join("");
  }

  function formMateri(k) {
    const f = App.S.matForm || {};
    const tipe = f.tipe || "berkas";
    const n = Math.max(App.cfg().pertemuan || 10, 1);
    return `
      <div class="card mat-form">
        <div class="card-title">Tambah materi: ${E(k.nama)}</div>
        <div class="seg" role="group" aria-label="Jenis materi">
          ${[["berkas", "Berkas"], ["tautan", "Tautan"], ["video", "Video"]].map((t) => `<button type="button" class="${tipe === t[0] ? "on" : ""}" onclick="setTipeMateri('${t[0]}')">${t[1]}</button>`).join("")}
        </div>
        <div class="grid">
          <div><label for="mp">Pertemuan</label><select id="mp">
            <option value="0">Umum (tanpa pertemuan)</option>
            ${Array.from({ length: n }, (_, i) => `<option value="${i + 1}" ${f.p == i + 1 ? "selected" : ""}>Pertemuan ${i + 1}</option>`).join("")}</select></div>
          <div><label for="mj">Judul materi ${tipe === "berkas" ? "(opsional)" : ""}</label><input id="mj" placeholder="Contoh: Bab 1 – Thaharah"></div>
          ${tipe === "berkas"
            ? `<div style="grid-column:1/-1"><label for="mf">File (PDF, dokumen, presentasi; maks. ${MAX_MB} MB)</label><input id="mf" type="file" multiple></div>`
            : `<div style="grid-column:1/-1"><label for="mu">${tipe === "video" ? "Tautan video (YouTube, dll.)" : "Tautan materi"}</label><input id="mu" placeholder="https://..."></div>`}
        </div>
        <div class="row"><button class="btn" onclick="simpanMateri(${k.id})">${ic("up", 16)} Simpan materi</button><button class="btn g" onclick="tutupFormMateri()">Batal</button></div>
      </div>`;
  }

  function renderMateri() {
    const list = daftarMk();
    if (!list.length) return `<div class="empty">${App.S.role === "dosen" ? "Belum ada mata kuliah yang ditugaskan kepada Anda. Hubungi admin akademik." : "Belum ada mata kuliah."}</div>`;
    if (!list.some((k) => k.id == App.S.mat)) App.S.mat = list[0].id;
    const k = list.find((x) => x.id == App.S.mat);
    const kelola = bolehKelola(k), mhs = App.S.role === "mahasiswa";
    const q = App.S.q.toLowerCase();
    const items = materiOf(k).filter((it) => !q || it.judul.toLowerCase().includes(q));
    const legacy = (k.files || []).filter((f) => !q || String(f.n).toLowerCase().includes(q));
    const total = materiOf(k).length + (k.files || []).length;
    const maxP = Math.max(App.cfg().pertemuan || 10, ...materiOf(k).map((i) => i.p || 0));
    const showEmpty = !!App.S.matShowEmpty;
    const terakhir = Math.max(0, ...materiOf(k).map((i) => i.p || 0));
    const open = (p, has) => App.S.matOpen && App.S.matOpen[k.id + ":" + p] !== undefined ? App.S.matOpen[k.id + ":" + p] : (has && p === terakhir);

    const sect = (p, judul, sub, rows, has) => {
      if (!has && !kelola) return "";
      const o = open(p, has);
      return `
        <div class="pert ${o ? "open" : ""}">
          <button class="pert-h" onclick="togglePert(${p},this)" aria-expanded="${o}">
            <span class="pert-n">${p || ic("mat", 18)}</span>
            <span class="grow"><b>${judul}</b><small>${sub}</small></span>
            <span class="chev">${ic("down", 18)}</span>
          </button>
          ${o ? `<div class="pert-b">${has ? rows : `<div class="mat-empty">Belum ada materi untuk pertemuan ini.</div>`}</div>` : ""}
        </div>`;
    };

    let html = "";
    for (let p = 1; p <= maxP; p++) {
      const rs = items.filter((i) => i.p === p);
      if (rs.length || (kelola && showEmpty)) html += sect(p, `Pertemuan ${p}`, rs.length ? `${rs.length} materi` : "Kosong", rs.map((i) => itemRow(k, i, kelola)).join(""), rs.length > 0);
    }
    const umum = items.filter((i) => !i.p);
    const nUmum = umum.length + legacy.length;
    html += sect(0, "Berkas umum", nUmum ? `${nUmum} berkas` : "Kosong", umum.map((i) => itemRow(k, i, kelola)).join("") + legacyRows({ id: k.id, files: legacy }, kelola), nUmum > 0);

    const persen = mhs ? App.persenHadir(App.S.me, k.id) : null;
    const layak = mhs ? App.layakHadir(App.S.me, k.id) : true;
    return `
      <div class="mat-pills" role="tablist" aria-label="Pilih mata kuliah">
        ${list.map((x) => `<button class="mat-pill ${x.id == k.id ? "on" : ""}" role="tab" aria-selected="${x.id == k.id}" onclick="pilihMateri(${x.id})">${E(x.nama)}</button>`).join("")}
      </div>

      ${kelola ? `<div class="mat-toolbar"><span class="muted">Menampilkan pertemuan yang memiliki materi agar halaman lebih ringkas.</span><button class="btn g s" onclick="toggleEmptySessions()">${showEmpty ? "Sembunyikan pertemuan kosong" : "Tampilkan pertemuan kosong"}</button></div>` : ""}
      <div class="card mat-head">
        <div>
          <h2>${E(k.nama)}</h2>
          <div style="color:var(--tx-sec);font-size:13.5px;margin-top:2px">${E(App.dosenNama(k))}</div>
          <div class="mat-meta">
            <span class="pill">${ic("cal", 14)} ${E(k.jadwal || "Jadwal belum diatur")}</span>
            <span class="pill gold">${total} materi</span>
            ${mhs ? `<span class="pill ${layak ? "ok" : "warn"}">Kehadiran ${persen}%${layak ? "" : " (min. " + App.cfg().minHadir + "%)"}</span>` : ""}
          </div>
        </div>
        <div class="mat-acts">
          ${App.safeUrl(k.zoom) ? `<button class="btn ${kelola ? "g" : ""}" onclick="${mhs ? `openZoom(${k.id})` : `window.open('${E(App.safeUrl(k.zoom))}','_blank','noopener')`}">${ic("vid", 16)} Gabung Zoom</button>` : ""}
          ${App.safeUrl(k.yt) ? `<button class="btn g" onclick="${mhs ? `openYouTube(${k.id})` : `window.open('${E(App.safeUrl(k.yt))}','_blank','noopener')`}">Tonton YouTube</button>` : ""}
          ${kelola ? `<button class="btn" onclick="bukaFormMateri()">${ic("plus", 16)} Tambah materi</button>` : ""}
        </div>
      </div>

      ${kelola && App.S.matForm ? formMateri(k) : ""}
      ${total ? html : `<div class="empty">${kelola ? "Belum ada materi. Pilih “Tambah materi” untuk mengunggah file atau tautan." : "Dosen belum membagikan materi untuk mata kuliah ini."}</div>`}
      ${q && total && !html.trim() ? `<div class="empty">Materi tidak ditemukan.</div>` : ""}`;
  }

  function openMateri(id) { App.S.mat = id; App.go("materi"); }
  function pilihMateri(id) { App.S.mat = id; App.S.matForm = null; App.S.q = ""; App.renderApp(); }
  function togglePert(p, btn) {
    App.S.matOpen = App.S.matOpen || {};
    App.S.matOpen[App.S.mat + ":" + p] = btn.getAttribute("aria-expanded") !== "true";
    App.renderApp();
  }
  function toggleEmptySessions() { App.S.matShowEmpty = !App.S.matShowEmpty; App.renderApp(); }
  function bukaFormMateri() { App.S.matForm = { tipe: "berkas" }; App.renderApp(); }
  function tutupFormMateri() { App.S.matForm = null; App.renderApp(); }
  function setTipeMateri(t) {
    const p = document.getElementById("mp"); App.S.matForm = { tipe: t, p: p ? p.value : 0 }; App.renderApp();
  }

  async function simpanMateri(mkId) {
    const k = App.getMk(mkId);
    if (!k.id || !bolehKelola(k)) return alert("Anda tidak berwenang menambah materi di mata kuliah ini.");
    const tipe = (App.S.matForm || {}).tipe || "berkas";
    const p = +document.getElementById("mp").value || 0;
    const judul = document.getElementById("mj").value.trim();
    const by = App.S.role === "dosen" ? ((App.getDosen(App.S.me) || {}).nama || "Dosen") : "Admin";
    const list = materiOf(k);
    const nid = () => list.reduce((m, i) => Math.max(m, i.id), 0) + 1;
    let ok = 0, gagal = [];

    if (tipe === "berkas") {
      const files = [...(document.getElementById("mf").files || [])];
      if (!files.length) return alert("Pilih file terlebih dahulu.");
      for (const f of files) {
        if (f.size > MAX_MB * 1048576) { gagal.push(f.name); continue; }
        try {
          const fid = await App.fs.put(f);
          list.push({ id: nid(), p, jenis: "berkas", judul: (files.length === 1 && judul) || f.name, fid, n: f.name, ty: (f.name.split(".").pop() || "").toUpperCase(), size: f.size, d: App.today(), by });
          ok++;
        } catch (e) { gagal.push(f.name); }
      }
    } else {
      const url = App.safeUrl(document.getElementById("mu").value);
      if (!url) return alert("Tautan harus diawali http:// atau https://");
      list.push({ id: nid(), p, jenis: tipe, judul: judul || (tipe === "video" ? "Video pembelajaran" : "Tautan materi"), url, d: App.today(), by });
      ok = 1;
    }
    if (!ok) return alert("Tidak ada materi yang tersimpan." + (gagal.length ? "\nGagal / terlalu besar: " + gagal.join(", ") : ""));
    App.S.matOpen = App.S.matOpen || {}; App.S.matOpen[k.id + ":" + p] = true;
    App.addNotification(`Materi baru di ${k.nama}${p ? " (pertemuan " + p + ")" : ""}.`);
    App.saveData(); App.S.matForm = null;
    if (gagal.length) alert("Sebagian gagal / terlalu besar (>" + MAX_MB + " MB): " + gagal.join(", "));
    App.renderApp();
  }

  async function bukaMateri(mkId, id) {
    const it = materiOf(App.getMk(mkId)).find((x) => x.id == id); if (!it) return;
    if (it.jenis !== "berkas") { const u = App.safeUrl(it.url); if (u) window.open(u, "_blank", "noopener"); return; }
    try {
      const blob = await App.fs.get(it.fid);
      if (!blob) return alert("File tidak ditemukan di penyimpanan browser ini. Minta dosen mengunggah ulang.");
      App.saveBlobAs(blob, it.n);
    } catch (e) { alert("Gagal membuka file."); }
  }

  async function hapusMateri(mkId, id) {
    const k = App.getMk(mkId); if (!bolehKelola(k)) return;
    const list = materiOf(k), i = list.findIndex((x) => x.id == id); if (i < 0) return;
    if (!confirm(`Hapus materi "${list[i].judul}"?`)) return;
    if (list[i].fid) { try { await App.fs.del(list[i].fid); } catch (e) {} }
    list.splice(i, 1); App.saveData(); App.renderApp();
  }

  Object.assign(App, { renderMateri, openMateri, pilihMateri, togglePert, toggleEmptySessions, bukaFormMateri, tutupFormMateri, setTipeMateri, simpanMateri, bukaMateri, hapusMateri });
})(window.SiAkad);
