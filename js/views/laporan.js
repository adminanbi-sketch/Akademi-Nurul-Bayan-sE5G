// js/views/laporan.js - Laporan absensi, nilai & transkrip (tampil, Excel/CSV, cetak PDF)
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  const fmt = (v) => (v === null || v === undefined ? "-" : v);

  function build(tab, mhsId) {
    const isMhs = App.S.role === "mahasiswa";
    const mks = isMhs ? App.db.mk : App.mkSaya();
    const min = App.cfg().minHadir;
    if (tab === "absensi") {
      const head = ["NIM", "Nama", ...mks.map((k) => k.nama), "Rata-rata %"];
      const rows = App.db.mhs.map((m) => {
        const ps = mks.map((k) => App.persenHadir(m.id, k.id));
        const avg = ps.length ? Math.round(ps.reduce((a, b) => a + b, 0) / ps.length) : 0;
        return [m.nim, m.nama, ...mks.map((k, i) => `${App.hadirCount(m.id, k.id)} (${ps[i]}%)`), avg + "%"];
      });
      return { title: `Rekap Absensi (minimal ${min}%)`, head, rows, file: "rekap-absensi" };
    }
    if (tab === "nilai") {
      const head = ["NIM", "Nama", ...mks.map((k) => k.nama), "Rata-rata"];
      const rows = App.db.mhs.map((m) => {
        const ns = mks.map((k) => App.nilaiAkhir(m.id, k.id));
        const ada = ns.filter((n) => n !== null);
        const avg = ada.length ? Math.round(ada.reduce((a, b) => a + b, 0) / ada.length) : "-";
        return [m.nim, m.nama, ...ns.map((n) => (n === null ? "-" : `${n} (${App.calculateGrade(n)})`)), avg];
      });
      return { title: "Rekap Nilai Akhir", head, rows, file: "rekap-nilai" };
    }
    const m = App.db.mhs.find((x) => x.id == mhsId);
    const head = ["Mata Kuliah", "Dosen", "Hadir", "Kehadiran", ...App.JENIS_NILAI.map((j) => j[1]), "Nilai Akhir", "Huruf"];
    const rows = m ? mks.map((k) => {
      const ak = App.nilaiAkhir(m.id, k.id);
      return [k.nama, App.dosenNama(k), App.hadirCount(m.id, k.id), App.persenHadir(m.id, k.id) + "%",
        ...App.JENIS_NILAI.map((j) => fmt(App.nilaiKomp(m.id, k.id, j[0]))), fmt(ak), ak === null ? "-" : App.calculateGrade(ak)];
    }) : [];
    return { title: m ? `Transkrip: ${m.nama} (${m.nim})` : "Transkrip", head, rows, file: "transkrip-" + (m ? m.nim : "") };
  }

  function renderLaporan() {
    const isMhs = App.S.role === "mahasiswa";
    const st = App.S.lap = App.S.lap || { tab: "absensi", mhs: null };
    if (isMhs) { st.tab = "transkrip"; st.mhs = App.S.me; }
    else if (st.tab === "transkrip" && !st.mhs && App.db.mhs.length) st.mhs = App.db.mhs[0].id;

    const r = build(st.tab, st.mhs);
    const tabBtn = (t, label) => `<button class="btn ${st.tab === t ? "" : "g"} s" onclick="pilihLaporan('${t}')">${label}</button>`;

    return `
      <div class="card">
        <b style="font-size:16px">📈 Laporan</b>
        ${isMhs ? "" : `<div class="row" style="margin-top:10px;flex-wrap:wrap">${tabBtn("absensi", "Absensi")}${tabBtn("nilai", "Nilai")}${tabBtn("transkrip", "Transkrip")}</div>`}
        ${st.tab === "transkrip" && !isMhs ? `
          <label>Mahasiswa</label>
          <select onchange="pilihMhsLaporan(this.value)">${App.db.mhs.map((m) => `<option value="${m.id}" ${m.id == st.mhs ? "selected" : ""}>${E(m.nama)} (${E(m.nim)})</option>`).join("")}</select>` : ""}
        <div class="row" style="margin-top:12px;flex-wrap:wrap">
          <button class="btn ok s" onclick="exportLaporan()">⬇️ Unduh Excel (CSV)</button>
          <button class="btn s" onclick="cetakLaporan()">🖨️ Cetak / Simpan PDF</button>
        </div>
      </div>
      <div class="card tw" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px;font-weight:800;border-bottom:1px solid var(--bd);background:var(--bg)">${E(r.title)}</div>
        ${r.rows.length ? `<table><thead><tr>${r.head.map((h) => `<th>${E(h)}</th>`).join("")}</tr></thead>
          <tbody>${r.rows.map((row) => `<tr>${row.map((c) => `<td>${E(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`
          : `<div style="text-align:center;padding:30px;color:var(--mu)">Belum ada data.</div>`}
      </div>`;
  }

  const cur = () => { const st = App.S.lap || {}; return build(st.tab || "absensi", st.mhs); };
  function pilihLaporan(t) { App.S.lap.tab = t; App.renderApp(); }
  function pilihMhsLaporan(v) { App.S.lap.mhs = +v; App.renderApp(); }
  function exportLaporan() { const r = cur(); App.downloadCsv(`${r.file}-${App.today()}.csv`, r.head, r.rows); }
  function cetakLaporan() { const r = cur(); App.printHtml(r.title, App.tableHtml(r.head, r.rows)); }

  Object.assign(App, { renderLaporan, pilihLaporan, pilihMhsLaporan, exportLaporan, cetakLaporan });
})(window.SiAkad);
