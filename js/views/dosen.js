// js/views/dosen.js - Kelola data dosen (khusus admin)
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);

  function renderDosen() {
    const f = App.S.edit;
    return `
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <div><b style="font-size:16px">🧑‍🏫 Data Dosen</b>
          <div style="font-size:13px;color:var(--mu)">Dosen yang punya email dapat masuk ke aplikasi.</div></div>
        <button class="btn" onclick="bukaFormDosen()">+ Tambah Dosen</button>
      </div>
      ${f ? `
      <div class="card" style="background:var(--bg);border-left:4px solid var(--ac)">
        <b style="color:var(--ac)">${f.id ? "✏️ Edit" : "➕ Tambah"} Dosen</b>
        <div class="grid">
          <div><label>Nama (beserta gelar)</label><input id="dn" value="${E(f.nama)}"></div>
          <div><label>Email (untuk login, opsional)</label><input id="de" type="email" value="${E(f.email)}"></div>
        </div>
        <div class="row" style="margin-top:8px"><button class="btn" onclick="simpanDosen()">Simpan</button><button class="btn g" onclick="batalFormDosen()">Batal</button></div>
      </div>` : ""}
      <div class="card" style="padding:0;overflow:hidden">
        ${App.db.dosen.map((d) => {
          const n = App.db.mk.filter((k) => k.dosen_id == d.id).length;
          return `
          <div style="display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--bd)">
            <div style="flex:1;min-width:0">
              <div style="font-weight:700;font-size:14px">${E(d.nama)}</div>
              <div style="font-size:12px;color:var(--mu)">${d.email ? E(d.email) : "Belum punya akun login"} • ${n} mata kuliah</div>
            </div>
            ${d.email ? `<button class="btn g s" onclick="aturSandi('dosen', ${d.id})" title="Atur kata sandi">🔑</button>` : ""}
            <button class="btn g s" onclick="ubahDosen(${d.id})">✏️</button>
            <button class="btn d s" onclick="hapusDosen(${d.id})">🗑️</button>
          </div>`;
        }).join("") || `<div style="padding:30px;text-align:center;color:var(--mu)">Belum ada dosen.</div>`}
      </div>`;
  }

  function bukaFormDosen() { App.S.edit = {}; App.renderApp(); }
  function batalFormDosen() { App.S.edit = null; App.renderApp(); }
  function ubahDosen(id) { App.S.edit = App.getDosen(id); App.renderApp(); }

  function simpanDosen() {
    const nama = document.getElementById("dn").value.trim();
    const email = document.getElementById("de").value.trim().toLowerCase();
    const o = App.S.edit;
    if (!nama) return alert("Nama dosen wajib diisi.");
    if (email && !/^\S+@\S+\.\S+$/.test(email)) return alert("Format email tidak valid.");
    if (email && App.emailTaken(email, "dosen", o.id)) return alert("Email sudah dipakai akun lain.");
    if (o.id) {
      o.nama = nama; o.email = email;
      App.db.mk.filter((k) => k.dosen_id == o.id).forEach((k) => (k.dosen = nama)); // sinkron nama di MK
    } else {
      App.db.dosen.push({ id: App.nextId(App.db.dosen), nama, email });
    }
    App.saveData(); App.S.edit = null; App.renderApp();
  }

  function hapusDosen(id) {
    const n = App.db.mk.filter((k) => k.dosen_id == id).length;
    if (n) return alert(`Dosen ini masih mengampu ${n} mata kuliah. Pindahkan dulu mata kuliahnya ke dosen lain.`);
    if (!confirm("Hapus dosen ini?")) return;
    App.db.dosen = App.db.dosen.filter((d) => d.id != id);
    App.saveData(); App.renderApp();
  }

  Object.assign(App, { renderDosen, bukaFormDosen, batalFormDosen, ubahDosen, simpanDosen, hapusDosen });
})(window.SiAkad);
