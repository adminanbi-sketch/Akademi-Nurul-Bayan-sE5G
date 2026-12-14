// js/views/kuis.js - LMS: Kuis & Soal (pilihan ganda + esai), penilaian otomatis & manual
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  const isStaff = () => App.S.role !== "mahasiswa";
  const totalPoin = (kz) => (kz.soal || []).reduce((a, s) => a + (+s.poin || 0), 0);
  let timer = null;

  const getKuis = (id) => App.db.kuis.find((k) => k.id == id);
  const getHasil = (kid, mid) => App.db.hasil.find((h) => h.kuis == kid && h.m == mid);

  function hitungSkor(kz, h) {
    let got = 0, adaEsai = false, esaiBelum = false;
    kz.soal.forEach((s) => {
      if (s.t === "pg") {
        if (h.jawab[s.id] !== undefined && +h.jawab[s.id] === +s.k) got += +s.poin;
      } else {
        adaEsai = true;
        if (h.es && h.es[s.id] !== undefined) got += +h.es[s.id]; else esaiBelum = true;
      }
    });
    const tot = totalPoin(kz) || 1;
    h.skor = Math.round((got / tot) * 100);
    h.status = adaEsai && esaiBelum ? "menunggu" : "selesai";
  }

  // ================= TAMPILAN UTAMA =================
  function renderKuis() {
    if (isStaff()) return App.S.kview ? renderKelola() : renderDaftarStaff();
    return App.S.kz ? renderMengerjakan() : renderDaftarMhs();
  }

  // ---------- MAHASISWA ----------
  // Percobaan yang waktunya sudah habis (mis. setelah refresh/logout) dikirim otomatis
  function finalisasi(k, h) {
    h.w = App.timeNow(); h.d = App.today(); delete h.mulai;
    hitungSkor(k, h);
    App.addNotification(`📝 ${App.getMhs(h.m).nama} mengirim kuis "${k.judul}".`, "staff");
    App.saveData();
  }
  const sisaWaktu = (k, h) => h.mulai + k.durasi * 60000 - Date.now();

  function renderDaftarMhs() {
    App.db.hasil.forEach((h) => {
      if (h.status === "berjalan" && h.m == App.S.me) { const k = getKuis(h.kuis); if (!k) return; if (sisaWaktu(k, h) <= 0) finalisasi(k, h); }
    });
    const list = App.db.kuis.filter((k) => k.buka);
    if (!list.length) return `<div class="card" style="text-align:center;color:var(--mu);padding:40px">📭 Belum ada kuis yang dibuka.</div>`;
    return `<div class="grid">${list.map((k) => {
      const h = getHasil(k.id, App.S.me);
      const n = k.soal.length;
      return `
        <div class="card">
          <div class="tag">${E(App.getMk(k.mk).nama)}</div>
          <div style="font-weight:800;font-size:16px;margin:8px 0 4px">${E(k.judul)}</div>
          <div style="font-size:12px;color:var(--mu);margin-bottom:12px">${n} soal • ${k.durasi} menit</div>
          ${h && h.status === "berjalan" ? `<button class="btn ok" style="width:100%" onclick="lanjutKuis(${k.id})">⏱️ Lanjutkan (sisa ${Math.max(1, Math.ceil(sisaWaktu(k, h) / 60000))} menit)</button>` : h ? `
            <div style="background:var(--bg);border-radius:var(--radius);padding:10px 12px;font-size:13px">
              ${h.status === "menunggu"
                ? `⏳ Terkirim. Menunggu penilaian esai.<br><span style="color:var(--mu)">Skor sementara: <b>${h.skor}</b></span>`
                : `✅ Selesai. Skor: <b style="font-size:18px;color:var(--ac)">${h.skor}</b> (${App.calculateGrade(h.skor)})`}
            </div>`
          : (n ? `<button class="btn" style="width:100%" onclick="mulaiKuis(${k.id})">▶️ Mulai Kuis</button>`
                : `<button class="btn g" style="width:100%" disabled>Soal belum tersedia</button>`)}
        </div>`;
    }).join("")}</div>`;
  }

  function aktifkan(k, h) {
    App.S.kz = { id: k.id, hid: h.id, jawab: h.jawab, end: h.mulai + k.durasi * 60000 };
    if (timer) clearInterval(timer);
    timer = setInterval(tick, 1000);
    App.renderApp();
  }

  function mulaiKuis(id) {
    const k = getKuis(id); if (!k || !k.soal.length) return;
    if (getHasil(id, App.S.me)) return alert("Kamu sudah mengerjakan kuis ini.");
    if (!confirm(`Mulai "${k.judul}"?\nWaktu ${k.durasi} menit akan berjalan dan tidak bisa diulang.`)) return;
    // Percobaan dicatat sejak mulai, sehingga tidak bisa diulang dengan refresh / logout
    const h = { id: App.nextId(App.db.hasil), kuis: k.id, m: App.S.me, jawab: {}, es: {}, d: App.today(), w: App.timeNow(), mulai: Date.now(), status: "berjalan", skor: 0 };
    App.db.hasil.push(h); App.saveData();
    aktifkan(k, h);
  }

  function lanjutKuis(id) {
    const k = getKuis(id), h = getHasil(id, App.S.me);
    if (!k || !h || h.status !== "berjalan") return;
    if (sisaWaktu(k, h) <= 0) { finalisasi(k, h); return App.renderApp(); }
    aktifkan(k, h);
  }

  function tick() {
    const z = App.S.kz;
    if (!z) { clearInterval(timer); timer = null; return; }
    const left = z.end - Date.now();
    if (left <= 0) { kirimKuis(true); return; }
    const el = document.getElementById("kz-timer");
    if (el) {
      const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
      el.textContent = String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
      el.style.color = left < 60000 ? "var(--pr)" : "var(--tx)";
    }
  }

  function renderMengerjakan() {
    const z = App.S.kz, k = getKuis(z.id);
    if (!k) { App.S.kz = null; return renderDaftarMhs(); }
    const letters = "ABCDEFGH";
    return `
      <div class="card" style="position:sticky;top:0;z-index:5;display:flex;justify-content:space-between;align-items:center;gap:10px">
        <div style="min-width:0"><b>${E(k.judul)}</b><div style="font-size:12px;color:var(--mu)">${E(App.getMk(k.mk).nama)}</div></div>
        <div style="text-align:right"><div style="font-size:10px;color:var(--mu);font-weight:700">SISA WAKTU</div>
          <div id="kz-timer" style="font-size:22px;font-weight:800;font-family:monospace">--:--</div></div>
      </div>
      ${k.soal.map((s, i) => `
        <div class="card">
          <div style="font-size:12px;color:var(--mu);margin-bottom:6px">Soal ${i + 1} • ${s.poin} poin • ${s.t === "pg" ? "Pilihan ganda" : "Esai"}</div>
          <div style="font-weight:600;margin-bottom:10px;white-space:pre-wrap">${E(s.q)}</div>
          ${s.t === "pg" ? s.o.map((o, oi) => `
            <label style="display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border:1px solid var(--bd);border-radius:var(--radius);margin-bottom:8px;cursor:pointer;font-weight:400;text-transform:none;font-size:14px">
              <input type="radio" name="q${s.id}" style="width:auto;margin:3px 0 0" ${z.jawab[s.id] == oi ? "checked" : ""} onchange="jawabKuis(${s.id}, ${oi})">
              <span><b>${letters[oi]}.</b> ${E(o)}</span>
            </label>`).join("")
          : `<textarea rows="4" placeholder="Tulis jawabanmu..." oninput="jawabKuis(${s.id}, this.value)">${E(z.jawab[s.id] || "")}</textarea>`}
        </div>`).join("")}
      <button class="btn ok" style="width:100%;margin-bottom:30px" onclick="kirimKuis(false)">📨 Kirim Jawaban</button>
    `;
  }

  let saveT = null;
  function jawabKuis(sid, val) {
    if (!App.S.kz) return;
    App.S.kz.jawab[sid] = val;
    clearTimeout(saveT); saveT = setTimeout(App.saveData, 400); // simpan berkala agar tahan refresh
  }

  function kirimKuis(auto) {
    const z = App.S.kz; if (!z) return;
    const k = getKuis(z.id), h = App.db.hasil.find((x) => x.id == z.hid);
    if (!k || !h) { App.S.kz = null; return App.renderApp(); }
    if (!auto) {
      const kosong = k.soal.filter((s) => z.jawab[s.id] === undefined || z.jawab[s.id] === "").length;
      if (!confirm(kosong ? `Masih ada ${kosong} soal belum dijawab. Kirim sekarang?` : "Kirim jawaban sekarang?")) return;
    }
    h.jawab = z.jawab;
    finalisasi(k, h);
    App.S.kz = null; if (timer) { clearInterval(timer); timer = null; }
    if (auto) alert("Waktu habis. Jawaban dikirim otomatis.");
    App.renderApp();
  }

  // ---------- ADMIN / DOSEN ----------
  function renderDaftarStaff() {
    const f = App.S.kf;
    const mine = App.db.kuis.filter((k) => App.canManageMk(App.getMk(k.mk)));
    return `
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;border-left:4px solid var(--pr)">
        <div><b style="font-size:16px">📝 Kuis & Soal (LMS)</b>
          <div style="font-size:13px;color:var(--mu);margin-top:4px">Buat kuis per mata kuliah, nilai pilihan ganda otomatis.</div></div>
        <button class="btn" onclick="bukaFormKuis()">+ Buat Kuis</button>
      </div>
      ${f ? `
      <div class="card" style="background:var(--bg);border-left:4px solid var(--ac)">
        <b style="display:block;margin-bottom:10px;color:var(--ac)">➕ Kuis Baru</b>
        <div class="grid">
          <div><label>Judul</label><input id="kj-judul" placeholder="Contoh: Kuis Bab 1 Fiqih"></div>
          <div><label>Mata Kuliah</label><select id="kj-mk">${App.mkSaya().map((m) => `<option value="${m.id}">${E(m.nama)}</option>`).join("")}</select></div>
          <div><label>Durasi (menit)</label><input id="kj-dur" type="number" min="1" value="30"></div>
        </div>
        <div class="row" style="margin-top:6px"><button class="btn" onclick="simpanKuis()">Simpan</button><button class="btn g" onclick="batalFormKuis()">Batal</button></div>
      </div>` : ""}
      ${mine.length ? mine.map((k) => {
        const jml = App.db.hasil.filter((h) => h.kuis == k.id && h.status !== "berjalan").length;
        return `
        <div class="card">
          <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
            <div style="min-width:0">
              <div style="font-weight:800;font-size:15px">${E(k.judul)}</div>
              <div style="font-size:12px;color:var(--mu);margin-top:2px">${E(App.getMk(k.mk).nama)} • ${k.soal.length} soal • ${k.durasi} menit • ${jml} pengumpulan</div>
            </div>
            <span class="tag" style="${k.buka ? "background:var(--ac-soft);color:var(--ac)" : ""}">${k.buka ? "🟢 Dibuka" : "⚪ Draf/Tutup"}</span>
          </div>
          <div class="row" style="margin-top:12px;flex-wrap:wrap">
            <button class="btn s" onclick="kelolaKuis(${k.id},'soal')">✏️ Soal</button>
            <button class="btn g s" onclick="kelolaKuis(${k.id},'hasil')">📊 Hasil</button>
            <button class="btn g s" onclick="toggleBukaKuis(${k.id})">${k.buka ? "Tutup" : "Buka"} Kuis</button>
            <button class="btn d s" onclick="hapusKuis(${k.id})">🗑️</button>
          </div>
        </div>`;
      }).join("") : `<div class="card" style="text-align:center;color:var(--mu);padding:40px">Belum ada kuis. Klik "+ Buat Kuis".</div>`}
    `;
  }

  function bukaFormKuis() { if (!App.mkSaya().length) return alert("Belum ada mata kuliah yang Anda ampu."); App.S.kf = {}; App.renderApp(); }
  function batalFormKuis() { App.S.kf = null; App.renderApp(); }
  function simpanKuis() {
    const judul = document.getElementById("kj-judul").value.trim();
    const dur = +document.getElementById("kj-dur").value;
    if (!judul) return alert("Judul wajib diisi.");
    if (!(dur > 0)) return alert("Durasi tidak valid.");
    const mkId = +document.getElementById("kj-mk").value;
    if (!App.canManageMk(App.getMk(mkId))) return alert("Anda tidak berwenang atas mata kuliah ini.");
    const k = { id: App.nextId(App.db.kuis), judul, mk: mkId, durasi: dur, buka: false, soal: [] };
    App.db.kuis.push(k); App.saveData();
    App.S.kf = null; App.S.kview = { id: k.id, tab: "soal" }; App.renderApp();
  }
  function toggleBukaKuis(id) {
    const k = getKuis(id); if (!k) return;
    if (!k.buka && !k.soal.length) return alert("Tambahkan soal terlebih dahulu.");
    k.buka = !k.buka;
    if (k.buka) App.addNotification(`📝 Kuis baru dibuka: ${k.judul} (${App.getMk(k.mk).nama}).`, "all");
    App.saveData(); App.renderApp();
  }
  function hapusKuis(id) {
    if (!confirm("Hapus kuis beserta semua hasilnya?")) return;
    App.db.kuis = App.db.kuis.filter((k) => k.id != id);
    App.db.hasil = App.db.hasil.filter((h) => h.kuis != id);
    App.saveData(); App.renderApp();
  }
  function kelolaKuis(id, tab) { App.S.kview = { id, tab }; App.renderApp(); }
  function tutupKelola() { App.S.kview = null; App.renderApp(); }

  function renderKelola() {
    const v = App.S.kview, k = getKuis(v.id);
    if (!k) { App.S.kview = null; return renderDaftarStaff(); }
    return `
      <div class="row" style="margin-bottom:12px;align-items:center;flex-wrap:wrap">
        <button class="btn g s" onclick="tutupKelola()">← Kembali</button>
        <b style="flex:1;min-width:150px">${E(k.judul)}</b>
        <button class="btn ${v.tab === "soal" ? "" : "g"} s" onclick="kelolaKuis(${k.id},'soal')">Soal</button>
        <button class="btn ${v.tab === "hasil" ? "" : "g"} s" onclick="kelolaKuis(${k.id},'hasil')">Hasil</button>
      </div>
      ${v.tab === "soal" ? renderEditorSoal(k) : renderHasil(k)}`;
  }

  function renderEditorSoal(k) {
    const letters = "ABCD";
    return `
      ${k.soal.map((s, i) => `
        <div class="card" style="padding:12px 16px">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
            <div style="min-width:0;font-size:14px">
              <b>${i + 1}.</b> <span style="white-space:pre-wrap">${E(s.q)}</span>
              <div style="font-size:12px;color:var(--mu);margin-top:4px">${s.t === "pg"
                ? s.o.map((o, oi) => `<span style="${oi == s.k ? "color:var(--ac);font-weight:700" : ""}">${letters[oi]}. ${E(o)}</span>`).join(" &nbsp;•&nbsp; ")
                : "Esai (dinilai manual)"} — ${s.poin} poin</div>
            </div>
            <button class="btn d s" onclick="hapusSoal(${k.id},${s.id})">×</button>
          </div>
        </div>`).join("") || `<div class="card" style="text-align:center;color:var(--mu)">Belum ada soal.</div>`}
      <div class="card" style="background:var(--bg);border-left:4px solid var(--ac)">
        <b style="display:block;margin-bottom:10px;color:var(--ac)">➕ Tambah Soal</b>
        <label>Tipe</label>
        <select id="sq-t" onchange="ubahTipeSoal(this.value)"><option value="pg">Pilihan ganda</option><option value="esai">Esai</option></select>
        <label>Pertanyaan</label><textarea id="sq-q" rows="3"></textarea>
        <div id="sq-pg">
          ${[0, 1, 2, 3].map((i) => `<label>Opsi ${letters[i]}</label><input id="sq-o${i}">`).join("")}
          <label>Jawaban benar</label>
          <select id="sq-k">${[0, 1, 2, 3].map((i) => `<option value="${i}">${letters[i]}</option>`).join("")}</select>
        </div>
        <label>Poin</label><input id="sq-p" type="number" min="1" value="10">
        <div class="row" style="margin-top:8px"><button class="btn" onclick="simpanSoal(${k.id})">Tambah Soal</button></div>
      </div>`;
  }
  function ubahTipeSoal(v) { document.getElementById("sq-pg").style.display = v === "pg" ? "block" : "none"; }

  function simpanSoal(kid) {
    const k = getKuis(kid); if (!k) return;
    const t = document.getElementById("sq-t").value;
    const q = document.getElementById("sq-q").value.trim();
    const poin = +document.getElementById("sq-p").value;
    if (!q) return alert("Pertanyaan wajib diisi.");
    if (!(poin > 0)) return alert("Poin tidak valid.");
    const s = { id: (k.soal.reduce((m, x) => Math.max(m, x.id), 0)) + 1, t, q, poin };
    if (t === "pg") {
      s.o = [0, 1, 2, 3].map((i) => document.getElementById("sq-o" + i).value.trim()).filter(Boolean);
      if (s.o.length < 2) return alert("Isi minimal 2 opsi.");
      s.k = +document.getElementById("sq-k").value;
      if (s.k >= s.o.length) return alert("Jawaban benar menunjuk opsi yang kosong.");
    }
    if (App.db.hasil.some((h) => h.kuis == kid) && !confirm("Kuis ini sudah ada pengumpulan. Menambah soal akan mengubah total poin. Lanjutkan?")) return;
    k.soal.push(s); App.saveData(); App.renderApp();
  }
  function hapusSoal(kid, sid) {
    const k = getKuis(kid); if (!k || !confirm("Hapus soal ini?")) return;
    k.soal = k.soal.filter((s) => s.id != sid);
    App.db.hasil.filter((h) => h.kuis == kid && h.status !== "berjalan").forEach((h) => hitungSkor(k, h));
    App.saveData(); App.renderApp();
  }

  function renderHasil(k) {
    const rows = App.db.hasil.filter((h) => h.kuis == k.id);
    const open = App.S.kview.nilai;
    return `
      <div style="font-size:12px;color:var(--mu);margin-bottom:8px">Rata-rata skor kuis yang sudah selesai dinilai otomatis menjadi komponen <b>Kuis</b> pada nilai akhir (bobot ${App.cfg().bobot.kuis}%).</div>
      <div class="card tw" style="padding:0;overflow:hidden">
        <table>
          <thead><tr><th>Mahasiswa</th><th>Waktu</th><th>Skor</th><th>Status</th><th></th></tr></thead>
          <tbody>
            ${rows.length ? rows.map((h) => `
              <tr>
                <td><b>${E(App.getMhs(h.m).nama)}</b></td>
                <td style="font-size:12px">${h.d} ${h.w || ""}</td>
                <td><b>${h.skor}</b> <span class="tag">${App.calculateGrade(h.skor)}</span></td>
                <td>${h.status === "berjalan" ? "✏️ Sedang mengerjakan" : h.status === "menunggu" ? "⏳ Perlu dinilai" : "✅ Selesai"}</td>
                <td style="text-align:right;white-space:nowrap">
                  ${h.status === "berjalan" ? "" : `<button class="btn g s" onclick="bukaNilaiEsai(${h.id})">Periksa</button>`}
                </td>
              </tr>`).join("") : `<tr><td colspan="5" style="text-align:center;padding:30px;color:var(--mu)">Belum ada yang mengumpulkan.</td></tr>`}
          </tbody>
        </table>
      </div>
      ${open ? renderPeriksa(k, App.db.hasil.find((h) => h.id == open)) : ""}`;
  }

  function renderPeriksa(k, h) {
    if (!h) return "";
    const letters = "ABCD";
    return `
      <div class="card" style="border-left:4px solid var(--pr)">
        <b>Jawaban ${E(App.getMhs(h.m).nama)}</b>
        ${k.soal.map((s, i) => {
          const j = h.jawab[s.id];
          if (s.t === "pg") {
            const benar = j !== undefined && +j === +s.k;
            return `<div style="padding:8px 0;border-bottom:1px dashed var(--bd);font-size:13px">
              <b>${i + 1}.</b> ${E(s.q)}<br>
              <span style="color:${benar ? "var(--ac)" : "var(--pr)"}">${j === undefined ? "Tidak dijawab" : letters[j] + ". " + E(s.o[j])} ${benar ? "✅" : "❌"}</span>
              ${benar ? "" : `<span style="color:var(--mu)"> (kunci: ${letters[s.k]})</span>`}</div>`;
          }
          return `<div style="padding:8px 0;border-bottom:1px dashed var(--bd);font-size:13px">
            <b>${i + 1}.</b> ${E(s.q)}
            <div style="background:var(--bg);padding:8px 10px;border-radius:var(--radius-sm);margin:6px 0;white-space:pre-wrap">${j ? E(j) : "<i>Tidak dijawab</i>"}</div>
            <label style="display:inline">Nilai (maks ${s.poin}):</label>
            <input type="number" min="0" max="${s.poin}" id="es-${s.id}" value="${h.es && h.es[s.id] !== undefined ? h.es[s.id] : ""}" style="width:90px;display:inline-block;margin:0 0 0 6px">
          </div>`;
        }).join("")}
        <div class="row" style="margin-top:10px">
          <button class="btn" onclick="simpanNilaiEsai(${h.id})">Simpan Penilaian</button>
          <button class="btn g" onclick="tutupPeriksa()">Tutup</button>
        </div>
      </div>`;
  }
  function bukaNilaiEsai(hid) { App.S.kview.nilai = hid; App.renderApp(); }
  function tutupPeriksa() { App.S.kview.nilai = null; App.renderApp(); }
  function simpanNilaiEsai(hid) {
    const h = App.db.hasil.find((x) => x.id == hid), k = getKuis(h.kuis);
    h.es = h.es || {};
    for (const s of k.soal.filter((x) => x.t === "esai")) {
      const el = document.getElementById("es-" + s.id);
      if (!el || el.value === "") continue;
      const v = +el.value;
      if (isNaN(v) || v < 0 || v > s.poin) return alert(`Nilai esai harus 0 - ${s.poin}.`);
      h.es[s.id] = v;
    }
    hitungSkor(k, h);
    if (h.status === "selesai") App.addNotification(`✅ Kuis "${k.judul}" sudah dinilai. Skor kamu: ${h.skor}`, h.m);
    App.saveData(); App.S.kview.nilai = null; App.renderApp();
  }
  Object.assign(App, {
    renderKuis, mulaiKuis, jawabKuis, kirimKuis, bukaFormKuis, batalFormKuis, simpanKuis, toggleBukaKuis, hapusKuis,
    lanjutKuis, kelolaKuis, tutupKelola, ubahTipeSoal, simpanSoal, hapusSoal, bukaNilaiEsai, tutupPeriksa, simpanNilaiEsai
  });
})(window.SiAkad);
