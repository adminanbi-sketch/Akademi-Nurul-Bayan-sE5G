// js/views/dashboard.js - Tiga dashboard sesuai hak akses: Admin, Dosen, Mahasiswa
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const ic = (k, n) => App.icon(k, n || 22);

  // ---------- helper ----------
  function tanggalPanjang() { const d = new Date(); return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`; }
  function parseJ(k) {
    const m = /^\s*([A-Za-z]+)\s*,\s*(\d{2}:\d{2})\s*-\s*(\d{2}:\d{2})\s*$/.exec(k.jadwal || "");
    return m ? { hari: m[1], mulai: m[2], selesai: m[3] } : null;
  }
  function hariIni(list) {
    const h = HARI[new Date().getDay()];
    return list.map((k) => ({ k, j: parseJ(k) })).filter((x) => x.j && x.j.hari === h).sort((a, b) => a.j.mulai.localeCompare(b.j.mulai));
  }
  // Kelas terdekat (hari ini yang belum selesai, atau hari-hari berikutnya)
  function kelasBerikut(list) {
    const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
    const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
    return list.map((k) => ({ k, j: parseJ(k) })).filter((x) => x.j).map((x) => {
      let dd = (HARI.indexOf(x.j.hari) - now.getDay() + 7) % 7;
      if (dd === 0 && toMin(x.j.selesai) <= nowMin) dd = 7;
      return Object.assign(x, { sort: dd * 1440 + toMin(x.j.mulai), dd });
    }).sort((a, b) => a.sort - b.sort);
  }
  const hariLabel = (dd, hari) => dd === 0 ? "Hari ini" : dd === 1 ? "Besok" : hari;
  const hadirOnly = (a) => (a.st || "Hadir") === "Hadir";
  const rata = (arr) => arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0;
  const mhsAktif = () => App.db.mhs.filter((m) => (m.status || "Aktif") === "Aktif");
  const belumLunas = () => App.db.mhs.filter((m) => !App.admLunas(m));
  const kpi = (icon, tone, label, val, sub) => `
    <div class="stat-card"><div class="stat-icon ${tone}">${ic(icon)}</div>
      <div class="stat-info"><div class="stat-label">${label}</div><div class="stat-val">${val}</div>${sub ? `<div class="stat-sub">${sub}</div>` : ""}</div></div>`;
  const pctBar = (v, tone) => `<div class="bar ${tone || (v >= App.cfg().minHadir ? "ok" : "warn")}"><i style="width:${Math.min(100, v)}%"></i></div>`;

  function renderBars(items) {
    if (!items || !items.length) return "<p class='empty-s'>Belum ada data.</p>";
    return items.map((i) => `
      <div style="margin:8px 0"><div class="row" style="justify-content:space-between"><span>${E(i[0])}</span><b>${i[1]}${i[2] || ""}</b></div>
      <div class="bar"><i style="width:${Math.min(100, i[3] ?? i[1])}%"></i></div></div>`).join("");
  }

  function jadwalRows(list, withDosen) {
    return list.length ? list.map((x) => `
      <div class="lrow"><span class="time-chip">${x.j.mulai} – ${x.j.selesai}</span>
        <div class="grow"><b>${E(x.k.nama)}</b>${withDosen ? `<small>${E(App.dosenNama(x.k))}</small>` : ""}</div>
        <button class="btn g s" onclick="openMateri(${x.k.id})">Buka</button></div>`).join("")
      : `<div class="empty-s">Tidak ada kelas terjadwal hari ini.</div>`;
  }
  function pengumumanCard() {
    const info = [...App.db.info].reverse().slice(0, 3);
    return `<div class="card"><div class="card-title">Pengumuman <a href="#" onclick="go('inf');return false">Semua</a></div>
      ${info.length ? info.map((i) => `<div class="lrow"><div class="grow"><b>${E(i.judul)}</b>
        <small>${E(i.isi.length > 100 ? i.isi.slice(0, 100) + "…" : i.isi)}</small><small>${i.d}</small></div></div>`).join("") : `<div class="empty-s">Belum ada pengumuman.</div>`}</div>`;
  }

  // ---------- Dashboard Admin ----------
  function dashAdmin() {
    const mkAll = App.db.mk, jd = hariIni(mkAll);
    const pert = App.cfg().pertemuan || 10;
    const totalHadir = App.db.absen.filter(hadirOnly).length;
    const denom = mhsAktif().length * mkAll.length * pert;
    const persenGlobal = denom ? Math.min(100, Math.round(totalHadir / denom * 100)) : 0;
    const bl = belumLunas();
    const aktivitas = App.db.notif.filter((n) => n.to === "all" || n.to === "staff").slice(0, 6);
    return `
      <div class="hero"><div>
        <h2>Assalamu'alaikum, Admin Akademik</h2>
        <p>${tanggalPanjang()}</p>
        <div class="chips"><span class="chip gold">Semester ${E(App.cfg().semester || "-")}</span><span class="chip">${jd.length} kuliah hari ini</span></div></div>
        <button class="btn" onclick="go('lap')">${ic("lap", 18)} Buka laporan</button></div>

      <div class="grid kpis g3">
        ${kpi("mhs", "", "Mahasiswa aktif", mhsAktif().length, `dari ${App.db.mhs.length} terdaftar`)}
        ${kpi("dsn", "", "Dosen", App.db.dosen.length)}
        ${kpi("mk", "", "Mata kuliah", mkAll.length)}
        ${kpi("cal", "gold", "Kuliah hari ini", jd.length)}
        ${kpi("wal", bl.length ? "warn" : "green", "Administrasi belum lunas", bl.length, bl.length ? "perlu ditindaklanjuti" : "semua lunas")}
        ${kpi("abs", "green", "Rekap presensi", persenGlobal + "%", `${totalHadir} sesi hadir tercatat`)}
      </div>

      <div class="qa">
        <button class="btn g" onclick="go('mhs');openMhsForm()">${ic("plus", 18)} Tambah mahasiswa</button>
        <button class="btn g" onclick="go('mk');openMkForm()">${ic("plus", 18)} Tambah mata kuliah</button>
        <button class="btn g" onclick="go('inf');bukaFormInfo()">${ic("inf", 18)} Buat pengumuman</button>
        <button class="btn g" onclick="go('materi')">${ic("mat", 18)} Lihat materi</button>
        <button class="btn g" onclick="go('cfg')">${ic("cfg", 18)} Pengaturan sistem</button>
      </div>

      <div class="cols"><div>
        <div class="card"><div class="card-title">Perkuliahan hari ini</div>${jadwalRows(jd, true)}</div>
        <div class="card"><div class="card-title">Kehadiran per mata kuliah</div>
          ${mkAll.length ? mkAll.map((k) => { const v = rata(mhsAktif().map((m) => App.persenHadir(m.id, k.id))); return `
            <div class="lrow" style="display:block"><div class="row" style="justify-content:space-between"><b>${E(k.nama)}</b><span class="pill ${v >= App.cfg().minHadir ? "ok" : "warn"}">${v}%</span></div>${pctBar(v)}</div>`; }).join("") : `<div class="empty-s">Belum ada mata kuliah.</div>`}</div>
      </div><div>
        <div class="card"><div class="card-title">Administrasi belum lunas <a href="#" onclick="go('mhs');return false">Kelola</a></div>
          ${bl.length ? bl.slice(0, 5).map((m) => `<div class="lrow"><div class="grow"><b>${E(m.nama)}</b><small>${E(m.nim)}</small></div><span class="pill warn">Belum lunas</span></div>`).join("") : `<div class="empty-s">Tidak ada tunggakan.</div>`}</div>
        <div class="card"><div class="card-title">Aktivitas terbaru <a href="#" onclick="go('ntf');return false">Semua</a></div>
          ${aktivitas.length ? aktivitas.map((n) => `<div class="lrow"><div class="grow"><b style="font-weight:600">${E(n.t)}</b><small>${n.d}${n.w ? " • " + n.w : ""}</small></div></div>`).join("") : `<div class="empty-s">Belum ada aktivitas.</div>`}</div>
        ${pengumumanCard()}
      </div></div>`;
  }

  // ---------- Dashboard Dosen ----------
  function dashDosen() {
    const ds = App.getDosen(App.S.me) || { nama: "Dosen" };
    const mine = App.mkSaya(), ids = mine.map((k) => k.id), jd = hariIni(mine);
    const setorMenunggu = App.db.setor.filter((s) => s.st === "menunggu");
    const esaiMenunggu = App.db.hasil.filter((h) => h.status === "menunggu" && App.db.kuis.some((q) => q.id == h.kuis && ids.includes(+q.mk)));
    const perlu = setorMenunggu.length + esaiMenunggu.length;
    const next = kelasBerikut(mine)[0];
    const langkah = [["Jadwal mengajar", "dash"], ["Presensi", "abs"], ["Materi kuliah", "materi"], ["Penilaian", "uts"]];
    return `
      <div class="hero"><div>
        <h2>Assalamu'alaikum, ${E(ds.nama.split(",")[0])}</h2>
        <p>${tanggalPanjang()}</p>
        <div class="chips"><span class="chip gold">Semester ${E(App.cfg().semester || "-")}</span>
          ${next ? `<span class="chip">Berikutnya: ${E(next.k.nama)} • ${hariLabel(next.dd, next.j.hari)} ${next.j.mulai}</span>` : ""}</div></div>
        <button class="btn" onclick="go('materi')">${ic("up", 18)} Unggah materi</button></div>

      <div class="grid kpis">
        ${kpi("mk", "", "Kelas diampu", mine.length)}
        ${kpi("cal", "gold", "Mengajar hari ini", jd.length)}
        ${kpi("mhs", "", "Mahasiswa terdaftar", App.db.mhs.length)}
        ${kpi("kz", perlu ? "warn" : "green", "Perlu diperiksa", perlu, perlu ? "setoran dan jawaban esai" : "tidak ada antrean")}
      </div>

      <div class="card"><div class="card-title">Akses cepat dosen</div>
        <div class="flow">${langkah.map((l, i) => `<button onclick="go('${l[1]}')"><i>${i + 1}</i>${l[0]}</button>`).join("")}</div></div>

      <div class="cols"><div>
        <div class="card"><div class="card-title">Jadwal mengajar hari ini</div>${jadwalRows(jd, false)}</div>
        <div class="card"><div class="card-title">Mata kuliah saya</div>
          ${mine.length ? `<div class="mk-grid">${mine.map((k) => { const v = rata(App.db.mhs.map((m) => App.persenHadir(m.id, k.id))); return `
            <button class="mkc" onclick="openMateri(${k.id})"><span class="mkc-ico">${ic("mk")}</span>
              <div><b>${E(k.nama)}</b><small>${E(k.jadwal || "Jadwal belum diatur")}</small></div>
              <div class="meta"><span>${(k.materi || []).length + (k.files || []).length} materi</span><span>Hadir ${v}%</span></div></button>`; }).join("")}</div>` : `<div class="empty-s">Belum ada mata kuliah yang ditugaskan kepada Anda.</div>`}</div>
      </div><div>
        <div class="card"><div class="card-title">Perlu diperiksa</div>
          ${setorMenunggu.slice(0, 4).map((s) => `<div class="lrow"><div class="grow"><b>Setoran ${E(s.j || "tilawah")}</b><small>${E(App.getMhs(s.m).nama)} • ${s.d}</small></div><button class="btn g s" onclick="go('set')">Nilai</button></div>`).join("")}
          ${esaiMenunggu.slice(0, 4).map((h) => `<div class="lrow"><div class="grow"><b>Jawaban esai kuis</b><small>${E(App.getMhs(h.m).nama)} • ${h.d}</small></div><button class="btn g s" onclick="go('kz')">Periksa</button></div>`).join("")}
          ${perlu ? "" : `<div class="empty-s">Semua sudah diperiksa.</div>`}</div>
        ${pengumumanCard()}
      </div></div>`;
  }

  // ---------- Dashboard Mahasiswa ----------
  function mkGrid() {
    const q = App.S.q.toLowerCase();
    const list = App.db.mk.filter((k) => (k.nama + " " + App.dosenNama(k)).toLowerCase().includes(q));
    if (!list.length) return `<div class="empty">Mata kuliah tidak ditemukan.</div>`;
    return `<div class="mk-grid">${list.map((k) => { const v = App.persenHadir(App.S.me, k.id); return `
      <button class="mkc" onclick="openMateri(${k.id})"><span class="mkc-ico">${ic("mk")}</span>
        <div><b>${E(k.nama)}</b><small>${E(App.dosenNama(k).split(",")[0])}</small></div>
        <div><div class="meta"><span>Kehadiran</span><b>${v}%</b></div>${pctBar(v)}</div></button>`; }).join("")}</div>`;
  }

  function dashMhs() {
    const me = App.getMhs(App.S.me), myId = App.S.me, mk = App.db.mk;
    const pers = mk.map((k) => ({ k, v: App.persenHadir(myId, k.id) }));
    const rataHadir = rata(pers.map((x) => x.v));
    const kurang = pers.filter((x) => x.v < App.cfg().minHadir);
    const next = kelasBerikut(mk).slice(0, 3);
    const kuisBelum = App.db.kuis.filter((q) => !App.db.hasil.some((h) => h.kuis == q.id && h.m == myId));
    const nilai = App.db.nilai.filter((n) => n.m == myId).slice(-4).reverse();
    const lunas = App.admLunas(me), rb = App.ringkasBayar(me.id);
    const jenis = Object.fromEntries(App.JENIS_NILAI);
    return `
      <div class="hero"><div>
        <h2>Assalamu'alaikum, ${E((me.nama || "").split(" ")[0])}</h2>
        <p>${E(me.nama)} • NIM ${E(me.nim)}</p>
        <div class="chips"><span class="chip gold">Semester ${E(App.cfg().semester || "-")}</span><span class="chip">${E(me.status || "Aktif")}</span></div></div>
        <button class="btn" onclick="go('materi')">${ic("mat", 18)} Buka materi</button></div>

      ${kurang.length ? `<div class="alert"><span style="color:var(--warn)">${ic("warn", 20)}</span><div><b>Kehadiran di bawah ${App.cfg().minHadir}%</b>${E(kurang.slice(0, 3).map((x) => `${x.k.nama} (${x.v}%)`).join(", "))}${kurang.length > 3 ? ` dan ${kurang.length - 3} mata kuliah lain` : ""}</div></div>` : ""}

      <div class="grid kpis">
        ${kpi("abs", rataHadir >= App.cfg().minHadir ? "green" : "warn", "Kehadiran", rataHadir + "%", "rata-rata semua mata kuliah")}
        ${kpi("kz", kuisBelum.length ? "gold" : "green", "Tugas belum dikumpulkan", kuisBelum.length, kuisBelum.length ? "kuis belum dikerjakan" : "semua sudah dikerjakan")}
        ${kpi("wal", lunas ? "green" : "warn", "Status pembayaran", lunas ? "Lunas" : "Belum lunas", rb.ada && !lunas ? "Sisa " + App.rupiah(rb.sisa) : "")}
        ${kpi("star", "", "Nilai terbaru", nilai.length ? nilai[0].n : "-", nilai.length ? `${E(App.getMk(nilai[0].k).nama)} • ${jenis[nilai[0].j] || nilai[0].j}` : "belum ada nilai")}
      </div>

      <div class="card"><div class="card-title">Akses cepat mahasiswa</div>
        <div class="flow">
          <button onclick="go('materi')"><i>1</i>Materi kuliah</button>
          <button onclick="go('abs')"><i>2</i>Presensi</button>
          <button onclick="go('kz')"><i>3</i>Kuis & tugas</button>
          <button onclick="go('uts')"><i>4</i>Nilai akademik</button>
        </div></div>

      <div class="cols"><div>
        <div class="card"><div class="card-title">Jadwal kuliah terdekat</div>
          ${next.length ? next.map((x) => `<div class="lrow"><span class="time-chip">${hariLabel(x.dd, x.j.hari)}<br>${x.j.mulai}</span>
            <div class="grow"><b>${E(x.k.nama)}</b><small>${E(App.dosenNama(x.k))}</small></div>
            <button class="btn g s" onclick="openMateri(${x.k.id})">Buka</button></div>`).join("") : `<div class="empty-s">Jadwal belum diatur.</div>`}</div>
        <div class="card"><div class="card-title">Daftar mata kuliah</div>${mkGrid()}</div>
      </div><div>
        ${kuisBelum.length ? `<div class="card"><div class="card-title">Belum dikumpulkan <a href="#" onclick="go('kz');return false">Buka</a></div>
          ${kuisBelum.slice(0, 4).map((q) => `<div class="lrow"><div class="grow"><b>${E(q.judul)}</b><small>${E(App.getMk(q.mk).nama)}</small></div></div>`).join("")}</div>` : ""}
        <div class="card"><div class="card-title">Nilai terbaru <a href="#" onclick="go('uts');return false">Semua</a></div>
          ${nilai.length ? nilai.map((n) => `<div class="lrow"><div class="grow"><b>${E(App.getMk(n.k).nama)}</b><small>${jenis[n.j] || n.j}</small></div><span class="pill">${n.n}</span></div>`).join("") : `<div class="empty-s">Belum ada nilai yang dipublikasikan.</div>`}</div>
        ${pengumumanCard()}
      </div></div>`;
  }

  function renderDashboard() {
    return App.S.role === "admin" ? dashAdmin() : App.S.role === "dosen" ? dashDosen() : dashMhs();
  }
  function openMkDetail(id) { App.openMateri(id); }

  Object.assign(App, { renderBars, renderDashboard, openMkDetail });
})(window.SiAkad);
