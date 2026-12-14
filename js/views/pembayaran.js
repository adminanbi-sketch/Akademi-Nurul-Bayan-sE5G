// js/views/pembayaran.js - Pembayaran rinci: jenis (uang pangkal, SPP, UTS, UAS, dst), tagihan per mahasiswa, cicilan.
// jenisBayar: { id, nama, nominal, periode:"sekali"|"semester", ket, aktif }
// tagihan   : { id, m, j, label, semester, nominal, tempo, ket, bayar:[{ d, n, via, cat }] }
// Hanya admin yang dapat mengubah (ditegakkan server). Mahasiswa hanya melihat tagihannya sendiri.
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  const R = (n) => App.rupiah(n);
  const ic = (k, n) => App.icon(k, n || 16);
  const ST = { lunas: ["ok", "Lunas"], sebagian: ["gold", "Sebagian"], belum: ["warn", "Belum"] };
  const METODE = ["Tunai", "Transfer", "QRIS", "Lainnya"];
  const B = () => (App.S.byr = App.S.byr || { tab: "tagihan", jenis: "", status: "", q: "", terbit: false, bayarId: null, bukaId: null, editJenis: null });
  const kpi = (icon, tone, label, val, sub) => `
    <div class="stat-card"><div class="stat-icon ${tone}">${ic(icon, 22)}</div>
      <div class="stat-info"><div class="stat-label">${label}</div><div class="stat-val">${val}</div>${sub ? `<div class="stat-sub">${sub}</div>` : ""}</div></div>`;
  const pill = (t) => { const s = App.statusTagihan(t), x = ST[s]; return `<span class="pill ${x[0]}">${x[1]}</span>`; };
  const terlambat = (t) => t.tempo && t.tempo < App.today() && App.statusTagihan(t) !== "lunas";

  // ================= ADMIN =================
  function filtered() {
    const b = B(), q = b.q.trim().toLowerCase();
    return App.db.tagihan.filter((t) => {
      const m = App.getMhs(t.m);
      if (b.jenis && String(t.j) !== b.jenis) return false;
      if (b.status && App.statusTagihan(t) !== b.status) return false;
      if (q && !(String(m.nama || "").toLowerCase().includes(q) || String(m.nim || "").toLowerCase().includes(q))) return false;
      return true;
    }).sort((a, b2) => (App.getMhs(a.m).nama || "").localeCompare(App.getMhs(b2.m).nama || "") || b2.id - a.id);
  }

  function formTerbit() {
    const jn = App.db.jenisBayar.filter((j) => j.aktif !== false);
    const j0 = jn[0];
    if (!jn.length) return `<div class="alert"><div>Belum ada jenis pembayaran aktif. Tambahkan di tab <b>Jenis pembayaran</b>.</div></div>`;
    return `
      <div class="card mat-form"><div class="card-title">Terbitkan tagihan</div>
        <div class="grid">
          <div><label for="tb-j">Jenis pembayaran</label><select id="tb-j" onchange="byrPilihJenis()">${jn.map((j) => `<option value="${j.id}">${E(j.nama)}${j.periode === "semester" ? " (per semester)" : ""}</option>`).join("")}</select></div>
          <div><label for="tb-n">Nominal (Rp)</label><input id="tb-n" type="number" min="0" step="1000" value="${j0.nominal}"></div>
          <div><label for="tb-s">Semester / periode</label><input id="tb-s" value="${j0.periode === "semester" ? E(App.cfg().semester || "") : ""}" placeholder="Kosong bila sekali bayar"></div>
          <div><label for="tb-t">Jatuh tempo (opsional)</label><input id="tb-t" type="date"></div>
          <div style="grid-column:1/-1"><label for="tb-m">Ditagihkan kepada</label>
            <select id="tb-m"><option value="all">Semua mahasiswa aktif (${App.db.mhs.filter((m) => (m.status || "Aktif") === "Aktif").length})</option>${App.db.mhs.map((m) => `<option value="${m.id}">${E(m.nama)} – ${E(m.nim)}</option>`).join("")}</select></div>
        </div>
        <p class="muted">Tagihan yang sama (mahasiswa + jenis + semester) tidak akan diterbitkan dua kali.</p>
        <div class="row"><button class="btn" onclick="byrTerbitkan()">Terbitkan</button><button class="btn g" onclick="byrToggle('terbit')">Batal</button></div></div>`;
  }

  function formBayar(t) {
    const m = App.getMhs(t.m), sisa = Math.max(0, t.nominal - App.dibayar(t));
    return `
      <div class="card mat-form"><div class="card-title">Catat pembayaran</div>
        <p style="margin:0 0 10px"><b>${E(m.nama)}</b> – ${E(t.label)}${t.semester ? " • " + E(t.semester) : ""}<br><span class="muted">Nominal ${R(t.nominal)} • sudah dibayar ${R(App.dibayar(t))} • sisa ${R(sisa)}</span></p>
        <div class="grid">
          <div><label for="by-n">Jumlah dibayar (Rp)</label><input id="by-n" type="number" min="1" step="1000" value="${sisa}"></div>
          <div><label for="by-d">Tanggal</label><input id="by-d" type="date" value="${App.today()}" max="${App.today()}"></div>
          <div><label for="by-v">Metode</label><select id="by-v">${METODE.map((x) => `<option>${x}</option>`).join("")}</select></div>
          <div><label for="by-c">Catatan (opsional)</label><input id="by-c" placeholder="No. referensi, nama penyetor, dll."></div>
        </div>
        <div class="row"><button class="btn" onclick="byrSimpanBayar(${t.id})">Simpan pembayaran</button><button class="btn g" onclick="byrToggle('bayarId', null)">Batal</button></div></div>`;
  }

  function tabTagihan() {
    const b = B(), list = filtered();
    const bayarT = b.bayarId ? App.db.tagihan.find((t) => t.id === b.bayarId) : null;
    return `
      <div class="row" style="flex-wrap:wrap;gap:8px;margin-bottom:12px">
        <button class="btn" onclick="byrToggle('terbit')">${ic("plus", 16)} Terbitkan tagihan</button>
        <button class="btn g" onclick="byrCsv()">${ic("dl", 16)} Unduh CSV</button>
        <select style="max-width:190px;margin:0" onchange="byrFilter('jenis',this.value)" aria-label="Filter jenis"><option value="">Semua jenis</option>${App.db.jenisBayar.map((j) => `<option value="${j.id}" ${b.jenis === String(j.id) ? "selected" : ""}>${E(j.nama)}</option>`).join("")}</select>
        <select style="max-width:150px;margin:0" onchange="byrFilter('status',this.value)" aria-label="Filter status"><option value="">Semua status</option>${Object.keys(ST).map((s) => `<option value="${s}" ${b.status === s ? "selected" : ""}>${ST[s][1]}</option>`).join("")}</select>
        <input style="max-width:200px;margin:0" placeholder="Cari nama / NIM" value="${E(b.q)}" onchange="byrFilter('q',this.value)" aria-label="Cari mahasiswa">
      </div>
      ${b.terbit ? formTerbit() : ""}${bayarT ? formBayar(bayarT) : ""}
      <div class="card" style="padding:0;overflow:hidden">
        ${list.length ? `<div class="tbl-scroll"><table class="responsive-table"><thead><tr><th>Mahasiswa</th><th>Pembayaran</th><th>Nominal</th><th>Dibayar</th><th>Sisa</th><th>Status</th><th></th></tr></thead><tbody>
          ${list.map((t) => { const m = App.getMhs(t.m), p = App.dibayar(t), sisa = Math.max(0, t.nominal - p), open = b.bukaId === t.id; return `
            <tr>
              <td><span class="mobile-label">Mahasiswa</span><b>${E(m.nama)}</b><br><small style="color:var(--mu)">${E(m.nim)}</small></td>
              <td><span class="mobile-label">Pembayaran</span>${E(t.label)}${t.semester ? `<br><small style="color:var(--mu)">${E(t.semester)}</small>` : ""}${t.tempo ? `<br><small class="${terlambat(t) ? "" : "muted"}" style="${terlambat(t) ? "color:var(--err,#c0392b);font-weight:700" : ""}">Tempo ${E(t.tempo)}${terlambat(t) ? " – terlambat" : ""}</small>` : ""}</td>
              <td><span class="mobile-label">Nominal</span>${R(t.nominal)}</td>
              <td><span class="mobile-label">Dibayar</span>${R(p)}</td>
              <td><span class="mobile-label">Sisa</span><b>${R(sisa)}</b></td>
              <td><span class="mobile-label">Status</span>${pill(t)}</td>
              <td style="white-space:nowrap">
                ${sisa > 0 ? `<button class="btn s" onclick="byrToggle('bayarId', ${t.id})">Bayar</button>` : ""}
                <button class="btn g s" onclick="byrToggle('bukaId', ${open ? "null" : t.id})" title="Riwayat">${open ? "▲" : "▼"} ${t.bayar.length}</button>
                <button class="btn d s" onclick="byrHapusTagihan(${t.id})" aria-label="Hapus tagihan">${ic("trash", 14)}</button></td>
            </tr>
            ${open ? `<tr><td colspan="7" style="background:var(--bg)">${t.bayar.length ? t.bayar.map((x, i) => `<div class="lrow"><div class="grow"><b>${R(x.n)}</b> • ${E(x.d)} • ${E(x.via)}${x.cat ? `<small>${E(x.cat)}</small>` : ""}</div><button class="btn d s" onclick="byrHapusBayar(${t.id}, ${i})">Hapus</button></div>`).join("") : `<div class="muted">Belum ada pembayaran.</div>`}</td></tr>` : ""}`; }).join("")}
        </tbody></table></div>` : `<div class="empty-s" style="padding:24px;text-align:center">${App.db.tagihan.length ? "Tidak ada tagihan yang cocok dengan filter." : "Belum ada tagihan. Klik <b>Terbitkan tagihan</b>."}</div>`}
      </div>`;
  }

  function tabJenis() {
    const b = B(), e = b.editJenis === "baru" ? { nama: "", nominal: 0, periode: "semester", ket: "", aktif: true } : App.db.jenisBayar.find((j) => j.id === b.editJenis);
    return `
      <div class="row" style="gap:8px;margin-bottom:12px">
        <button class="btn" onclick="byrEditJenis('baru')">${ic("plus", 16)} Tambah jenis</button>
        ${App.db.jenisBayar.length ? "" : `<button class="btn g" onclick="byrJenisStandar()">Muat jenis standar (pangkal, SPP, UTS, UAS)</button>`}
      </div>
      ${e ? `<div class="card mat-form"><div class="card-title">${b.editJenis === "baru" ? "Jenis pembayaran baru" : "Ubah jenis pembayaran"}</div>
        <div class="grid">
          <div><label for="jb-n">Nama</label><input id="jb-n" value="${E(e.nama)}" placeholder="Contoh: Uang Pangkal"></div>
          <div><label for="jb-v">Nominal bawaan (Rp)</label><input id="jb-v" type="number" min="0" step="1000" value="${e.nominal}"></div>
          <div><label for="jb-p">Berlaku</label><select id="jb-p"><option value="sekali" ${e.periode === "sekali" ? "selected" : ""}>Sekali bayar</option><option value="semester" ${e.periode === "semester" ? "selected" : ""}>Setiap semester</option></select></div>
          <div><label for="jb-a">Status</label><select id="jb-a"><option value="1" ${e.aktif !== false ? "selected" : ""}>Aktif</option><option value="0" ${e.aktif === false ? "selected" : ""}>Nonaktif</option></select></div>
          <div style="grid-column:1/-1"><label for="jb-k">Keterangan</label><input id="jb-k" value="${E(e.ket || "")}"></div>
        </div>
        <div class="row"><button class="btn" onclick="byrSimpanJenis()">Simpan</button><button class="btn g" onclick="byrEditJenis(null)">Batal</button></div></div>` : ""}
      <div class="card" style="padding:0;overflow:hidden">
        ${App.db.jenisBayar.length ? `<div class="tbl-scroll"><table><thead><tr><th>Jenis</th><th>Berlaku</th><th>Nominal bawaan</th><th>Tagihan</th><th></th></tr></thead><tbody>
          ${App.db.jenisBayar.map((j) => `<tr><td><b>${E(j.nama)}</b>${j.aktif === false ? ` <span class="pill warn">Nonaktif</span>` : ""}<br><small style="color:var(--mu)">${E(j.ket || "")}</small></td>
            <td>${j.periode === "semester" ? "Setiap semester" : "Sekali bayar"}</td><td>${R(j.nominal)}</td><td>${App.db.tagihan.filter((t) => t.j === j.id).length}</td>
            <td style="white-space:nowrap"><button class="btn g s" onclick="byrEditJenis(${j.id})">✏️</button> <button class="btn d s" onclick="byrHapusJenis(${j.id})" aria-label="Hapus">${ic("trash", 14)}</button></td></tr>`).join("")}
        </tbody></table></div>` : `<div class="empty-s" style="padding:24px;text-align:center">Belum ada jenis pembayaran.</div>`}
      </div>`;
  }

  function renderAdmin() {
    const b = B(), all = App.db.tagihan;
    const total = all.reduce((a, t) => a + t.nominal, 0), paid = all.reduce((a, t) => a + Math.min(App.dibayar(t), t.nominal), 0);
    const nunggak = new Set(all.filter((t) => App.statusTagihan(t) !== "lunas").map((t) => t.m)).size;
    const telat = all.filter(terlambat).length;
    return `
      <div class="grid kpis">
        ${kpi("wal", "blue", "Total tagihan", R(total), all.length + " tagihan")}
        ${kpi("wal", "green", "Sudah dibayar", R(paid), total ? Math.round(paid / total * 100) + "% terkumpul" : "")}
        ${kpi("wal", total - paid > 0 ? "warn" : "green", "Tunggakan", R(Math.max(0, total - paid)), nunggak + " mahasiswa" + (telat ? " • " + telat + " lewat tempo" : ""))}
      </div>
      <div class="seg"><button class="${b.tab === "tagihan" ? "on" : ""}" onclick="byrTab('tagihan')">Tagihan</button><button class="${b.tab === "jenis" ? "on" : ""}" onclick="byrTab('jenis')">Jenis pembayaran</button></div>
      ${b.tab === "jenis" ? tabJenis() : tabTagihan()}`;
  }

  // ================= MAHASISWA =================
  function renderMhs() {
    const me = App.S.me, rb = App.ringkasBayar(me), list = App.db.tagihan.filter((t) => t.m == me).sort((a, b) => b.id - a.id);
    return `
      <div class="grid kpis">
        ${kpi("wal", "blue", "Total tagihan", R(rb.total))}
        ${kpi("wal", "green", "Sudah dibayar", R(rb.paid))}
        ${kpi("wal", rb.sisa > 0 ? "warn" : "green", "Sisa tagihan", R(rb.sisa), rb.sisa > 0 ? rb.belum + " belum lunas" : "Semua lunas")}
      </div>
      <p class="muted">Pembayaran dicatat oleh admin akademik. Bila ada yang tidak sesuai, hubungi admin dengan membawa bukti pembayaran.</p>
      ${list.length ? list.map((t) => { const p = App.dibayar(t), sisa = Math.max(0, t.nominal - p); return `
        <div class="card">
          <div class="row" style="justify-content:space-between;flex-wrap:wrap"><div><b>${E(t.label)}</b>${t.semester ? `<small class="muted"> • ${E(t.semester)}</small>` : ""}${t.tempo ? `<br><small class="muted">Jatuh tempo ${E(t.tempo)}${terlambat(t) ? " – terlambat" : ""}</small>` : ""}</div>${pill(t)}</div>
          <div class="bar ${sisa ? "warn" : "ok"}" style="margin:10px 0"><i style="width:${t.nominal ? Math.min(100, Math.round(p / t.nominal * 100)) : 100}%"></i></div>
          <div class="muted">Dibayar ${R(Math.min(p, t.nominal))} dari ${R(t.nominal)}${sisa ? " • <b>sisa " + R(sisa) + "</b>" : ""}</div>
          ${t.bayar.length ? `<div style="margin-top:8px">${t.bayar.map((x) => `<div class="lrow"><div class="grow">${R(x.n)} • ${E(x.d)} • ${E(x.via)}${x.cat ? `<small>${E(x.cat)}</small>` : ""}</div></div>`).join("")}</div>` : ""}
        </div>`; }).join("") : `<div class="card"><div class="empty-s" style="text-align:center;padding:16px">Belum ada tagihan. Status administrasi Anda: <b>${App.admLunas(App.getMhs(me)) ? "Lunas" : "Belum lunas"}</b>.</div></div>`}`;
  }

  function renderPembayaran() { return App.S.role === "admin" ? renderAdmin() : (App.S.role === "mahasiswa" ? renderMhs() : `<div class="card"><div class="empty-s">Menu ini hanya untuk admin dan mahasiswa.</div></div>`); }

  // ================= AKSI (admin) =================
  const need = () => { if (App.S.role !== "admin") { alert("Hanya admin."); return false; } return true; };
  const redraw = () => App.renderApp();
  function byrTab(t) { B().tab = t; B().terbit = false; B().bayarId = null; B().editJenis = null; redraw(); }
  function byrToggle(k, v) { const b = B(); b[k] = v === undefined ? !b[k] : v; if (k === "terbit" && b.terbit) b.bayarId = null; if (k === "bayarId" && v) b.terbit = false; redraw(); }
  function byrFilter(k, v) { B()[k] = v; redraw(); }
  function byrPilihJenis() {
    const j = App.db.jenisBayar.find((x) => x.id == document.getElementById("tb-j").value); if (!j) return;
    document.getElementById("tb-n").value = j.nominal;
    document.getElementById("tb-s").value = j.periode === "semester" ? (App.cfg().semester || "") : "";
  }

  function byrTerbitkan() {
    if (!need()) return;
    const v = (id) => document.getElementById(id).value;
    const j = App.db.jenisBayar.find((x) => x.id == v("tb-j")), nominal = Math.round(+v("tb-n"));
    if (!j) return alert("Pilih jenis pembayaran.");
    if (!(nominal > 0)) return alert("Nominal harus lebih dari 0.");
    const semester = v("tb-s").trim(), tempo = v("tb-t"), tgt = v("tb-m");
    const target = tgt === "all" ? App.db.mhs.filter((m) => (m.status || "Aktif") === "Aktif") : App.db.mhs.filter((m) => m.id == tgt);
    let n = 0, skip = 0;
    target.forEach((m) => {
      if (App.db.tagihan.some((t) => t.m == m.id && t.j === j.id && (t.semester || "") === semester)) { skip++; return; }
      App.db.tagihan.push({ id: App.nextId(App.db.tagihan), m: m.id, j: j.id, label: j.nama, semester, nominal, tempo, ket: "", bayar: [] }); n++;
    });
    if (!n) return alert("Tidak ada tagihan baru: semua sudah pernah diterbitkan.");
    App.saveData(); B().terbit = false; redraw();
    alert(`${n} tagihan "${j.nama}" diterbitkan.` + (skip ? `\n${skip} dilewati karena sudah ada.` : ""));
  }

  function byrSimpanBayar(id) {
    if (!need()) return;
    const t = App.db.tagihan.find((x) => x.id === id); if (!t) return;
    const n = Math.round(+document.getElementById("by-n").value), d = document.getElementById("by-d").value || App.today();
    const sisa = t.nominal - App.dibayar(t);
    if (!(n > 0)) return alert("Jumlah harus lebih dari 0.");
    if (n > sisa && !confirm(`Jumlah (${R(n)}) melebihi sisa tagihan (${R(Math.max(0, sisa))}). Tetap simpan?`)) return;
    t.bayar.push({ d, n, via: document.getElementById("by-v").value, cat: document.getElementById("by-c").value.trim() });
    App.saveData();
    App.addNotification(`💳 Pembayaran ${t.label}${t.semester ? " (" + t.semester + ")" : ""} sebesar ${R(n)} telah dicatat.` + (App.statusTagihan(t) === "lunas" ? " Status: LUNAS." : ""), t.m);
    B().bayarId = null; redraw();
  }
  function byrHapusBayar(tid, i) {
    if (!need() || !confirm("Hapus catatan pembayaran ini?")) return;
    const t = App.db.tagihan.find((x) => x.id === tid); if (!t) return;
    t.bayar.splice(i, 1); App.saveData(); redraw();
  }
  function byrHapusTagihan(id) {
    if (!need()) return;
    const t = App.db.tagihan.find((x) => x.id === id); if (!t) return;
    if (!confirm(`Hapus tagihan ${t.label} milik ${App.getMhs(t.m).nama}?` + (t.bayar.length ? "\nRiwayat pembayarannya ikut terhapus." : ""))) return;
    App.db.tagihan = App.db.tagihan.filter((x) => x.id !== id); App.saveData(); redraw();
  }

  function byrEditJenis(id) { B().editJenis = id; redraw(); }
  function byrSimpanJenis() {
    if (!need()) return;
    const v = (id) => document.getElementById(id).value, nama = v("jb-n").trim();
    if (!nama) return alert("Isi nama jenis pembayaran.");
    const data = { nama, nominal: Math.max(0, Math.round(+v("jb-v") || 0)), periode: v("jb-p"), ket: v("jb-k").trim(), aktif: v("jb-a") === "1" };
    const eid = B().editJenis;
    if (eid === "baru") App.db.jenisBayar.push(Object.assign({ id: App.nextId(App.db.jenisBayar) }, data));
    else { const j = App.db.jenisBayar.find((x) => x.id === eid); if (j) Object.assign(j, data); App.db.tagihan.filter((t) => t.j === eid).forEach((t) => { t.label = data.nama; }); }
    App.saveData(); B().editJenis = null; redraw();
  }
  function byrHapusJenis(id) {
    if (!need()) return;
    const j = App.db.jenisBayar.find((x) => x.id === id); if (!j) return;
    if (App.db.tagihan.some((t) => t.j === id)) return alert("Jenis ini sudah dipakai tagihan. Nonaktifkan saja (Ubah → Status: Nonaktif).");
    if (!confirm(`Hapus jenis "${j.nama}"?`)) return;
    App.db.jenisBayar = App.db.jenisBayar.filter((x) => x.id !== id); App.saveData(); redraw();
  }
  function byrJenisStandar() { if (!need()) return; App.jenisStandar().forEach((j) => App.db.jenisBayar.push(j)); App.saveData(); redraw(); }

  function byrCsv() {
    const rows = filtered().map((t) => { const m = App.getMhs(t.m), p = App.dibayar(t); return [m.nim, m.nama, t.label, t.semester || "", t.nominal, p, Math.max(0, t.nominal - p), ST[App.statusTagihan(t)][1], t.tempo || ""]; });
    App.downloadCsv("pembayaran-" + App.today() + ".csv", ["NIM", "Nama", "Pembayaran", "Semester", "Nominal", "Dibayar", "Sisa", "Status", "Jatuh tempo"], rows);
  }

  Object.assign(App, { renderPembayaran, byrTab, byrToggle, byrFilter, byrPilihJenis, byrTerbitkan, byrSimpanBayar, byrHapusBayar, byrHapusTagihan, byrEditJenis, byrSimpanJenis, byrHapusJenis, byrJenisStandar, byrCsv });
})(window.SiAkad);
