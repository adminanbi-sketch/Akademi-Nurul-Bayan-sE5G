// js/views/absensi.js - Absensi: jam kelas & kode presensi diperiksa SERVER; izin/sakit dengan lampiran
// Catatan: { m, mk, d, w, via, st, p, alasan, lamp:{fid,n}, v }  (v: 1 = sah, 0 = menunggu verifikasi)
// Satu mahasiswa hanya punya satu catatan per mata kuliah per tanggal.
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  const ic = (k, n) => App.icon(k, n || 16);
  const STATUS = ["Hadir", "Izin", "Sakit", "Alpa"];
  const TONE = { Hadir: "ok", Izin: "", Sakit: "gold", Alpa: "red" };
  const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
  const MAX_LAMP_MB = 5;
  const hhmm = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");

  // ---------- status absen dari SERVER (jam server, bukan jam perangkat) ----------
  let stat = null, statAt = 0, statBusy = false;
  const modeAbsen = () => (stat && stat.mode) || App.cfg().absenMode || "kode";
  const itemOf = (mkId) => (stat && stat.items.find((x) => x.mk == mkId)) || null;
  async function refreshStatus(force) {
    if (statBusy || !App.S.logged || (!force && Date.now() - statAt < 8000)) return;
    statBusy = true;
    try {
      const r = await App.api("GET", "/api/absen/status", undefined, { quiet: true });
      statAt = Date.now();
      const before = JSON.stringify(stat && stat.items); stat = r;
      if (before !== JSON.stringify(r.items) && (App.S.v === "abs" || App.S.v === "dash")) App.softRender();
    } catch (e) {} finally { statBusy = false; }
  }
  // kompatibel dengan kode lama: ringkasan jendela absen per MK
  function jendela(k) {
    const it = itemOf(k.id);
    if (!it) return { buka: false, msg: "Memeriksa jam server…" };
    return it.tanpa ? { buka: true, tanpa: true } : { buka: it.buka, msg: it.msg };
  }

  async function aksi(path, body) {
    try { return await App.api("POST", "/api/absen/" + path, body); }
    catch (e) { alert(e.message); return null; }
  }
  async function segarkan() { statAt = 0; await App.pullNow(); await refreshStatus(true); App.renderApp(); }

  // ---------- Zoom / YouTube ----------
  // Tombol hanya membuka tautan. Hadir tidak tercatat dari klik tombol (mode "kode"):
  // mahasiswa harus memasukkan kode presensi yang ditampilkan dosen di kelas.
  async function catatKelasDibuka(mkId, via) {
    if (App.S.role !== "mahasiswa") return;
    if (modeAbsen() === "kode") {
      alert("Setelah masuk ke kelas, buka menu Absensi dan masukkan kode presensi yang ditampilkan dosen.");
      App.go("abs"); return;
    }
    const r = await aksi("hadir", { mk: mkId, via });
    if (r) alert(r.tercatat ? "Absen tercatat!" : r.msg);
    await segarkan();
  }
  function bukaKelas(mkId, via, key) {
    const url = App.safeUrl(App.getMk(mkId)[key]);
    if (url) window.open(url, "_blank", "noopener");        // dipanggil langsung dari klik agar tidak diblokir popup
    catatKelasDibuka(mkId, via);
  }
  const openZoom = (id) => bukaKelas(id, "Zoom", "zoom");
  const openYouTube = (id) => bukaKelas(id, "YouTube", "yt");

  // ---------- mahasiswa: kirim kode presensi ----------
  async function kirimKode(mkId) {
    const el = document.getElementById("kode-" + mkId), kode = el ? el.value.trim() : "";
    if (!/^\d{6}$/.test(kode.replace(/\s+/g, ""))) return alert("Kode presensi terdiri dari 6 angka.");
    const r = await aksi("hadir", { mk: mkId, kode });
    if (r) alert(r.tercatat ? "✅ " + r.msg : r.msg);
    await segarkan();
  }

  // ---------- dosen/admin: buka & tampilkan kode ----------
  const kodeData = {};
  async function bukaPresensi(mkId) {
    const r = await aksi("buka", { mk: mkId }); if (!r) return;
    kodeData[mkId] = Object.assign({ at: Date.now() }, r);
    statAt = 0; await refreshStatus(true); App.renderApp();
  }
  async function tutupPresensi(mkId) {
    if (!confirm("Tutup presensi? Mahasiswa tidak bisa lagi mengirim kode.")) return;
    if (await aksi("tutup", { mk: mkId })) { delete kodeData[mkId]; statAt = 0; await refreshStatus(true); App.renderApp(); }
  }
  async function ambilKode(mkId) {
    try {
      const r = await App.api("GET", "/api/absen/kode?mk=" + mkId, undefined, { quiet: true });
      kodeData[mkId] = Object.assign({ at: Date.now() }, r); paintKode(mkId);
    } catch (e) {}
  }
  function paintKode(mkId) {
    const d = kodeData[mkId], k = document.getElementById("kd-" + mkId), s = document.getElementById("ks-" + mkId);
    if (!d || !k) return;
    if (d.aktif === false) { k.textContent = "------"; return; }
    k.textContent = String(d.kode || "").replace(/(\d{3})(\d{3})/, "$1 $2");
    if (s) s.textContent = Math.max(0, Math.round(d.sisa - (Date.now() - d.at) / 1000));
  }
  let tick = null, poll = null;
  function stopTimers() { clearInterval(tick); clearInterval(poll); tick = poll = null; }
  function startTimers() {
    stopTimers();
    if (App.S.v !== "abs" && App.S.v !== "dash") return;
    refreshStatus();
    poll = setInterval(() => {
      if (document.hidden) return;
      refreshStatus(true);
      if (App.S.role !== "mahasiswa" && App.S.v === "abs" && stat) stat.items.filter((x) => x.kodeAktif).forEach((x) => ambilKode(x.mk));
    }, 6000);
    tick = setInterval(() => {
      if (App.S.role === "mahasiswa" || App.S.v !== "abs") return;
      Object.keys(kodeData).forEach((id) => {
        const d = kodeData[id]; paintKode(id);
        if (d && d.aktif && d.sisa - (Date.now() - d.at) / 1000 <= 0 && !d.busy) { d.busy = true; ambilKode(id); }
      });
    }, 1000);
    if (App.S.role !== "mahasiswa" && App.S.v === "abs" && stat) stat.items.filter((x) => x.kodeAktif).forEach((x) => ambilKode(x.mk));
  }
  (App.afterRender = App.afterRender || []).push(() => { if (App.S.logged && (App.S.v === "abs" || App.S.v === "dash")) startTimers(); else stopTimers(); });

  // ---------- lampiran ----------
  async function simpanLampiran(inputId) {
    const el = document.getElementById(inputId), f = el && el.files && el.files[0];
    if (!f) return null;
    if (f.size > MAX_LAMP_MB * 1048576) throw new Error(`Lampiran maksimal ${MAX_LAMP_MB} MB.`);
    return { fid: await App.fs.put(f), n: f.name };
  }
  async function unduhLampiran(id) {
    const a = App.db.absen.find((x) => x.id == id); if (!a || !a.lamp) return;
    try { const b = await App.fs.get(a.lamp.fid); if (!b) return alert("Lampiran tidak ditemukan di server."); App.saveBlobAs(b, a.lamp.n); }
    catch (e) { alert("Gagal membuka lampiran."); }
  }

  // ---------- aksi staf (semua diperiksa ulang di server) ----------
  async function submitManualAbsen() {
    const v = (id) => document.getElementById(id);
    if (!v("am") || !v("ak") || !v("ak").value) return alert("Pilih mahasiswa dan mata kuliah.");
    const st = v("as").value, alasan = v("aa").value.trim();
    if ((st === "Izin" || st === "Sakit") && !alasan) return alert("Isi keterangan untuk status " + st + ".");
    let lamp = null;
    try { lamp = await simpanLampiran("al"); } catch (e) { return alert(e.message); }
    const r = await aksi("manual", { m: +v("am").value, mk: +v("ak").value, d: v("at").value, st, p: v("ap").value, alasan, lamp });
    if (r) { alert(r.msg); await segarkan(); }
  }
  async function setujuiAbsen(id) { if (await aksi("verifikasi", { id, aksi: "setuju" })) await segarkan(); }
  async function tolakAbsen(id) {
    if (!confirm("Tolak pengajuan ini? Catatannya akan dihapus.")) return;
    const a = App.db.absen.find((x) => x.id == id);
    if (await aksi("verifikasi", { id, aksi: "tolak" })) { if (a && a.lamp) { try { await App.fs.del(a.lamp.fid); } catch (e) {} } await segarkan(); }
  }
  async function hapusAbsen(id) {
    const a = App.db.absen.find((x) => x.id == id); if (!a) return;
    if (!confirm(`Hapus catatan ${a.st} ${App.getMhs(a.m).nama} (${a.d})?`)) return;
    if (await aksi("hapus", { id })) { if (a.lamp) { try { await App.fs.del(a.lamp.fid); } catch (e) {} } await segarkan(); }
  }

  // ---------- pengajuan izin/sakit oleh mahasiswa ----------
  async function ajukanAbsen() {
    const v = (id) => document.getElementById(id);
    const mkId = +v("rk").value, st = v("rs").value, tgl = v("rt").value || App.today(), alasan = v("ra").value.trim();
    if (!mkId) return alert("Pilih mata kuliah.");
    if (!alasan) return alert("Isi keterangan.");
    let lamp = null;
    try { lamp = await simpanLampiran("rl"); } catch (e) { return alert(e.message); }
    const r = await aksi("ajukan", { mk: mkId, st, d: tgl, alasan, lamp });
    if (r) { alert(r.msg); App.S.absForm = false; await segarkan(); }
  }
  // ---------- tampilan ----------
  function kartuPresensiMhs() {
    const mode = modeAbsen();
    return `
      <div class="card"><div class="card-title">Presensi hari ini</div>
        ${App.db.mk.map((k) => {
          const it = itemOf(k.id) || {};
          let aksiHtml;
          if (!stat) aksiHtml = `<small class="abs-note">Memeriksa jam server…</small>`;
          else if (it.sudah) aksiHtml = `<span class="pill ok">✓ Sudah hadir hari ini</span>`;
          else if (!it.buka) aksiHtml = `<small class="abs-note">${E(it.msg)}</small>`;
          else if (mode === "kode") aksiHtml = it.kodeAktif
            ? `<div class="abs-kode-in"><input id="kode-${k.id}" inputmode="numeric" maxlength="7" autocomplete="one-time-code" placeholder="Kode 6 angka" onkeydown="if(event.key==='Enter')kirimKode(${k.id})"><button class="btn s" onclick="kirimKode(${k.id})">Hadir</button></div>`
            : `<small class="abs-note">Presensi belum dibuka dosen. Halaman ini diperbarui otomatis.</small>`;
          else aksiHtml = `<small class="abs-note">Tekan <b>Gabung Zoom</b> / <b>Tonton YouTube</b> pada menu Materi untuk absen.</small>`;
          return `<div class="lrow abs-row"><div class="grow"><b>${E(k.nama)}</b><small>${it.tanpa ? "Jadwal belum diatur: absen selalu terbuka." : E(k.jadwal || "")}</small></div>${aksiHtml}</div>`;
        }).join("") || `<div class="empty-s">Belum ada mata kuliah.</div>`}
      </div>`;
  }

  function kartuPresensiStaf() {
    const mode = modeAbsen();
    if (mode !== "kode") return `<div class="alert"><span style="color:var(--warn)">${ic("warn", 20)}</span><div><b>Mode absen: klik tombol</b>Admin menetapkan mode ini di Pengaturan. Kehadiran hanya dicek jam kelas di server, tanpa kode presensi. Disarankan memakai mode kode.</div></div>`;
    const list = App.mkSaya();
    return `
      <div class="card"><div class="card-title">Presensi kelas (kode berganti tiap menit)</div>
        <p style="font-size:13px;color:var(--mu);margin:0 0 10px">Buka presensi saat kelas berlangsung, lalu tampilkan kode di layar Zoom atau bacakan. Mahasiswa memasukkan kode di menu Absensi. Hanya yang menerima kode di kelas yang dapat hadir.</p>
        ${list.map((k) => {
          const it = itemOf(k.id) || {};
          let body;
          if (!stat) body = `<small class="abs-note">Memeriksa jam server…</small>`;
          else if (it.kodeAktif) body = `<div class="abs-kode"><div class="abs-kode-num" id="kd-${k.id}">------</div><div class="abs-kode-meta">Berganti dalam <b id="ks-${k.id}">--</b> detik</div><button class="btn d s" onclick="tutupPresensi(${k.id})">Tutup presensi</button></div>`;
          else if (!it.buka) body = `<small class="abs-note">${E(it.msg)}</small>`;
          else body = `<button class="btn s" onclick="bukaPresensi(${k.id})">Buka presensi</button>`;
          return `<div class="lrow abs-row"><div class="grow"><b>${E(k.nama)}</b><small>${it.tanpa ? "Tanpa jadwal: presensi dapat dibuka kapan saja (otomatis tutup 3 jam)." : E(k.jadwal || "")}</small></div>${body}</div>`;
        }).join("") || `<div class="empty-s">Belum ada mata kuliah yang Anda ampu.</div>`}
      </div>`;
  }

  function renderAbsensi() {
    const isMhs = App.S.role === "mahasiswa", myId = App.S.me, staff = !isMhs;
    const min = App.cfg().minHadir, c = App.cfg();
    const mkOpsi = staff ? App.mkSaya() : App.db.mk;
    const mkIds = App.mkSaya().map((k) => k.id);

    let rows = App.db.absen.map((a) => ({ a })).reverse();
    if (isMhs) rows = rows.filter((x) => x.a.m == myId);
    else if (App.S.role === "dosen") rows = rows.filter((x) => mkIds.includes(x.a.mk));
    if (staff && App.S.absMk) rows = rows.filter((x) => x.a.mk == App.S.absMk);
    const menunggu = rows.filter((x) => x.a.v === 0 && staff).length;

    const ringkasan = isMhs && App.db.mk.length ? `
      <div class="card"><div class="card-title">Ringkasan kehadiran (minimal ${min}%)</div>
        ${App.db.mk.map((k) => { const p = App.persenHadir(myId, k.id), ok = p >= min; return `
          <div class="lrow" style="display:block"><div class="row" style="justify-content:space-between"><b>${E(k.nama)}</b>
            <span class="pill ${ok ? "ok" : "warn"}">${p}%</span></div>
            <div class="bar ${ok ? "ok" : "warn"}"><i style="width:${p}%"></i></div></div>`; }).join("")}</div>` : "";

    const info = isMhs ? `
      <div class="alert" style="background:var(--pr-soft);border-left-color:var(--pr);color:var(--tx)"><div>
        <b style="color:var(--pr-dark)">Cara absen</b>
        ${modeAbsen() === "kode"
          ? `Masuk ke kelas (Zoom/YouTube), lalu masukkan <b>kode presensi</b> yang ditampilkan dosen pada kartu di bawah. Kode hanya aktif saat dosen membuka presensi dan di dalam jam kelas (mulai ${c.absenAwal ?? 15} menit sebelum sampai ${c.absenAkhir ?? 15} menit setelah kelas, menurut jam server).`
          : `Hadir tercatat saat Anda menekan <b>Gabung Zoom</b> atau <b>Tonton YouTube</b> pada jam kelas menurut jam server.`}
        Jika berhalangan, ajukan izin atau sakit di bawah.</div></div>
      ${kartuPresensiMhs()}
      <div class="qa"><button class="btn g" onclick="toggleFormAjukan()">${ic("plus", 18)} Ajukan izin / sakit</button></div>
      ${App.S.absForm ? `
      <div class="card mat-form"><div class="card-title">Pengajuan izin / sakit</div>
        <div class="grid">
          <div><label for="rk">Mata kuliah</label><select id="rk">${App.db.mk.map((k) => `<option value="${k.id}">${E(k.nama)}</option>`).join("")}</select></div>
          <div><label for="rs">Jenis</label><select id="rs"><option>Izin</option><option>Sakit</option></select></div>
          <div><label for="rt">Tanggal</label><input id="rt" type="date" value="${App.today()}" max="${App.today()}"></div>
          <div><label for="rl">Lampiran (opsional, maks. ${MAX_LAMP_MB} MB)</label><input id="rl" type="file" accept="image/*,.pdf"></div>
          <div style="grid-column:1/-1"><label for="ra">Keterangan</label><input id="ra" placeholder="Contoh: demam, ada surat dokter"></div>
        </div>
        <div class="row"><button class="btn" onclick="ajukanAbsen()">Kirim pengajuan</button><button class="btn g" onclick="toggleFormAjukan()">Batal</button></div></div>` : ""}` : `
      ${kartuPresensiStaf()}
      <div class="card mat-form"><div class="card-title">Catat kehadiran manual</div>
        <div class="grid">
          <div><label for="am">Mahasiswa</label><select id="am">${App.db.mhs.map((m) => `<option value="${m.id}">${E(m.nama)}</option>`).join("")}</select></div>
          <div><label for="ak">Mata kuliah</label><select id="ak">${mkOpsi.map((k) => `<option value="${k.id}">${E(k.nama)}</option>`).join("")}</select></div>
          <div><label for="as">Status</label><select id="as">${STATUS.map((s) => `<option>${s}</option>`).join("")}</select></div>
          <div><label for="at">Tanggal</label><input id="at" type="date" value="${App.today()}" max="${App.today()}"></div>
          <div><label for="ap">Pertemuan ke-</label><select id="ap"><option value="">Otomatis</option>${Array.from({ length: Math.max(c.pertemuan || 10, 1) }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join("")}</select></div>
          <div><label for="al">Lampiran (opsional)</label><input id="al" type="file" accept="image/*,.pdf"></div>
          <div style="grid-column:1/-1"><label for="aa">Keterangan (wajib untuk izin / sakit)</label><input id="aa" placeholder="Alasan atau catatan"></div>
        </div>
        <button class="btn" onclick="submitManualAbsen()">Simpan kehadiran</button></div>`;

    const filter = staff ? `<select style="max-width:260px;margin:0" onchange="filterAbsMk(this.value)" aria-label="Filter mata kuliah"><option value="">Semua mata kuliah</option>${mkOpsi.map((k) => `<option value="${k.id}" ${App.S.absMk == k.id ? "selected" : ""}>${E(k.nama)}</option>`).join("")}</select>` : "";

    const tabel = rows.length ? `
      <div class="tbl-scroll"><table class="responsive-table"><thead><tr>
        <th>Tanggal</th><th>Pert.</th><th>Mahasiswa</th><th>Mata kuliah</th><th>Status</th><th>Via</th><th>Keterangan</th>${staff ? "<th></th>" : ""}
      </tr></thead><tbody>
        ${rows.map(({ a }) => `
          <tr class="tr-abs">
            <td><span class="mobile-label">Tanggal</span><b>${a.d}</b><br><small style="color:var(--mu)">${a.w || "-"}</small></td>
            <td><span class="mobile-label">Pertemuan</span>${a.p || "-"}</td>
            <td><span class="mobile-label">Mahasiswa</span>${E(App.getMhs(a.m).nama)}</td>
            <td><span class="mobile-label">Mata kuliah</span>${E(App.getMk(a.mk).nama)}</td>
            <td><span class="mobile-label">Status</span><span class="pill ${TONE[a.st] || ""}">${E(a.st || "Hadir")}</span>${a.v === 0 ? ` <span class="pill warn">Menunggu verifikasi</span>` : ""}</td>
            <td><span class="mobile-label">Via</span>${E(a.via)}</td>
            <td><span class="mobile-label">Keterangan</span>${a.alasan ? E(a.alasan) : "-"}${a.lamp ? ` <button class="btn g s" onclick="unduhLampiran(${a.id})">${ic("dl", 14)} Lampiran</button>` : ""}</td>
            ${staff ? `<td style="white-space:nowrap">${a.v === 0 ? `<button class="btn s" onclick="setujuiAbsen(${a.id})">Setujui</button> <button class="btn d s" onclick="tolakAbsen(${a.id})">Tolak</button>` : `<button class="btn d s" onclick="hapusAbsen(${a.id})" aria-label="Hapus catatan">${ic("trash", 14)}</button>`}</td>` : ""}
          </tr>`).join("")}
      </tbody></table></div>` : `<div class="empty-s" style="padding:24px;text-align:center">Belum ada data kehadiran.</div>`;

    return `
      ${menunggu ? `<div class="alert"><span style="color:var(--warn)">${ic("warn", 20)}</span><div><b>${menunggu} pengajuan menunggu verifikasi</b>Setujui atau tolak pada kolom di sebelah kanan tabel.</div></div>` : ""}
      ${info}${ringkasan}
      <div class="card" style="padding:0;overflow:hidden">
        <div class="row" style="padding:14px 16px;border-bottom:1px solid var(--bd);justify-content:space-between;flex-wrap:wrap">
          <b>${isMhs ? "Riwayat kehadiran saya" : "Riwayat kehadiran"}</b>${filter}</div>
        ${tabel}
      </div>`;
  }

  function toggleFormAjukan() { App.S.absForm = !App.S.absForm; App.renderApp(); }
  function filterAbsMk(v) { App.S.absMk = v; App.renderApp(); }

  Object.assign(App, { renderAbsensi, submitManualAbsen, openZoom, openYouTube, catatKelasDibuka, kirimKode, bukaPresensi, tutupPresensi, jendelaAbsen: jendela, setujuiAbsen, tolakAbsen, hapusAbsen, ajukanAbsen, toggleFormAjukan, unduhLampiran, filterAbsMk });
})(window.SiAkad);
