// js/views/pengumuman.js - Pengumuman + widget jadwal hari ini (tampil di Dashboard)
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const canPost = () => App.S.role !== "mahasiswa";

  function jadwalHariIni() {
    const hari = HARI[new Date().getDay()];
    const mine = App.S.role === "dosen" ? App.mkSaya() : App.db.mk;
    return mine.filter((k) => k.jadwal && k.jadwal.split(",")[0].trim() === hari)
      .map((k) => ({ k, jam: (k.jadwal.split(",")[1] || "").trim() }))
      .sort((a, b) => a.jam.localeCompare(b.jam));
  }

  // Dipanggil di atas Dashboard
  function renderInfoWidgets() {
    const jd = jadwalHariIni();
    const info = [...App.db.info].reverse().slice(0, 3);
    return `
      <div class="grid" style="margin-bottom:16px">
        <div class="card" style="margin:0">
          <div class="card-title" style="font-size:15px">📅 Jadwal Hari Ini</div>
          ${jd.length ? jd.map((x) => `
            <div style="display:flex;justify-content:space-between;gap:8px;padding:8px 0;border-bottom:1px dashed var(--bd);font-size:13px">
              <div><b>${E(x.k.nama)}</b><div style="font-size:11px;color:var(--mu)">${E(App.dosenNama(x.k))}</div></div>
              <span class="tag">${E(x.jam)}</span>
            </div>`).join("") : `<div style="font-size:13px;color:var(--mu)">Tidak ada kelas terjadwal hari ini.</div>`}
        </div>
        <div class="card" style="margin:0">
          <div class="card-title" style="font-size:15px;display:flex;justify-content:space-between">📢 Pengumuman <a href="#" onclick="go('inf');return false" style="font-size:12px;color:var(--pr)">Semua</a></div>
          ${info.length ? info.map((i) => `
            <div style="padding:8px 0;border-bottom:1px dashed var(--bd)">
              <div style="font-weight:700;font-size:13px">${E(i.judul)}</div>
              <div style="font-size:12px;color:var(--tx-sec);white-space:pre-wrap">${E(i.isi.length > 110 ? i.isi.slice(0, 110) + "…" : i.isi)}</div>
              <div style="font-size:10px;color:var(--mu);margin-top:2px">${i.d}</div>
            </div>`).join("") : `<div style="font-size:13px;color:var(--mu)">Belum ada pengumuman.</div>`}
        </div>
      </div>`;
  }

  function renderPengumuman() {
    const f = App.S.infoForm;
    const list = [...App.db.info].reverse();
    return `
      ${canPost() ? `
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div><b style="font-size:16px">📢 Pengumuman</b><div style="font-size:13px;color:var(--mu)">Kirim informasi ke seluruh mahasiswa.</div></div>
        <button class="btn" onclick="bukaFormInfo()">+ Buat</button>
      </div>` : ""}
      ${f ? `
      <div class="card" style="background:var(--bg);border-left:4px solid var(--ac)">
        <label>Judul</label><input id="in-j">
        <label>Isi</label><textarea id="in-i" rows="4"></textarea>
        <div class="row" style="margin-top:8px"><button class="btn" onclick="simpanInfo()">Terbitkan</button><button class="btn g" onclick="tutupFormInfo()">Batal</button></div>
      </div>` : ""}
      ${list.length ? list.map((i) => `
        <div class="card">
          <div style="display:flex;justify-content:space-between;gap:8px">
            <b style="font-size:15px">${E(i.judul)}</b>
            ${canPost() ? `<button class="btn d s" onclick="hapusInfo(${i.id})">🗑️</button>` : ""}
          </div>
          <div style="font-size:11px;color:var(--mu);margin:2px 0 8px">${i.d} • ${E(i.by || "Admin")}</div>
          <div style="font-size:14px;white-space:pre-wrap">${E(i.isi)}</div>
        </div>`).join("") : `<div class="card" style="text-align:center;color:var(--mu);padding:40px">Belum ada pengumuman.</div>`}`;
  }

  function bukaFormInfo() { App.S.infoForm = true; App.renderApp(); }
  function tutupFormInfo() { App.S.infoForm = false; App.renderApp(); }
  function simpanInfo() {
    const j = document.getElementById("in-j").value.trim(), i = document.getElementById("in-i").value.trim();
    if (!j || !i) return alert("Judul dan isi wajib diisi.");
    const by = App.S.role === "dosen" ? ((App.getDosen(App.S.me) || {}).nama || "Dosen") : "Admin";
    App.db.info.push({ id: App.nextId(App.db.info), judul: j, isi: i, d: App.today(), by });
    App.addNotification("📢 Pengumuman baru: " + j);
    App.saveData(); App.S.infoForm = false; App.renderApp();
  }
  function hapusInfo(id) { if (confirm("Hapus pengumuman?")) { App.db.info = App.db.info.filter((x) => x.id != id); App.saveData(); App.renderApp(); } }

  Object.assign(App, { renderInfoWidgets, renderPengumuman, bukaFormInfo, tutupFormInfo, simpanInfo, hapusInfo });
})(window.SiAkad);
