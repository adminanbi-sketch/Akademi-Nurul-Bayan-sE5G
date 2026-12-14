// js/views/evaluasi.js - UTS/Evaluasi: tautan soal, pengumpulan tugas, nilai berkomponen & nilai akhir
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  const JENIS_MANUAL = App.JENIS_NILAI.filter((j) => j[0] !== "kuis"); // kuis dihitung otomatis dari modul Kuis
  const labelJenis = (j) => (App.JENIS_NILAI.find((x) => x[0] === j) || [j, j])[1];
  const fmt = (v) => (v === null || v === undefined ? "-" : v);


  // ---------- Nilai otomatis dari Google Form ----------
  const JN = { uts: "UTS", uas: "UAS", tugas: "Tugas" };
  const POL = { tertinggi: "Nilai tertinggi", terakhir: "Percobaan terakhir", pertama: "Percobaan pertama" };

  function gfPanel(k) {
    const g = App.S.gf && App.S.gf.mk === k.id ? App.S.gf : null;
    const jenis = k.gfJenis || "uts", pol = k.gfPolicy || "tertinggi";
    return `
      <div class="gf-panel">
        <div class="row" style="flex-wrap:wrap;gap:8px">
          <span class="gf-lbl">Nilai otomatis:</span>
          <select id="gj-${k.id}" style="margin:0;max-width:130px" aria-label="Jenis nilai">${Object.keys(JN).map((x) => `<option value="${x}" ${jenis === x ? "selected" : ""}>${JN[x]}</option>`).join("")}</select>
          <select id="gp-${k.id}" style="margin:0;max-width:190px" aria-label="Bila mengerjakan lebih dari sekali">${Object.keys(POL).map((x) => `<option value="${x}" ${pol === x ? "selected" : ""}>${POL[x]}</option>`).join("")}</select>
          <button class="btn g s" onclick="saveGfConf(${k.id})">Simpan</button>
          <button class="btn s" onclick="openGfSetup(${k.id})">🔌 Sambungkan</button>
          <label class="btn g s" style="margin:0;cursor:pointer">📄 Impor CSV<input type="file" accept=".csv,text/csv" style="display:none" onchange="importGfCsv(${k.id}, this)"></label>
        </div>
        ${g ? gfSetupHtml(k, g) : ""}
      </div>`;
  }

  function gfScript(url, secret) {
    return `// === SiAkad: kirim nilai Google Form ke aplikasi ===
// Cara pakai: di Google Form klik ⋮ > Editor skrip, tempel seluruh kode ini, simpan,
// pilih fungsi "pasangTrigger" lalu klik Jalankan (sekali saja) dan setujui izin.
const HOOK_URL = "${url}";
const SECRET = "${secret}";

function pasangTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("kirimNilai").forForm(FormApp.getActiveForm()).onFormSubmit().create();
}
// Otomatis dipanggil setiap ada jawaban masuk
function kirimNilai(e) { kirim_([e.response], FormApp.getActiveForm()); }
// Opsional: kirim ulang SEMUA jawaban (mis. setelah Anda menilai soal esai)
function kirimSemuaNilai() { var f = FormApp.getActiveForm(); kirim_(f.getResponses(), f); }

function kirim_(responses, form) {
  var max = maxPoin_(form);
  var items = responses.map(function (r) {
    var skor = 0;
    r.getGradableItemResponses().forEach(function (g) { skor += Number(g.getScore()) || 0; });
    return { email: r.getRespondentEmail() || emailDariJawaban_(r), score: skor, max: max };
  }).filter(function (x) { return x.email; });
  for (var i = 0; i < items.length; i += 100) {
    UrlFetchApp.fetch(HOOK_URL, { method: "post", contentType: "application/json", muteHttpExceptions: true,
      payload: JSON.stringify({ secret: SECRET, items: items.slice(i, i + 100) }) });
  }
}
function emailDariJawaban_(r) {
  var x = r.getItemResponses().find(function (i) { return /e-?mail/i.test(i.getItem().getTitle()); });
  return x ? String(x.getResponse()).trim() : "";
}
function maxPoin_(form) {
  var CAST = { MULTIPLE_CHOICE: "asMultipleChoiceItem", CHECKBOX: "asCheckboxItem", LIST: "asListItem", TEXT: "asTextItem",
    PARAGRAPH_TEXT: "asParagraphTextItem", SCALE: "asScaleItem", GRID: "asGridItem", CHECKBOX_GRID: "asCheckboxGridItem",
    DATE: "asDateItem", DATETIME: "asDateTimeItem", TIME: "asTimeItem", DURATION: "asDurationItem" };
  var total = 0;
  form.getItems().forEach(function (it) {
    var f = CAST[String(it.getType())];
    if (f) { try { total += Number(it[f]().getPoints()) || 0; } catch (err) {} }
  });
  return total;
}`;
  }

  function gfSetupHtml(k, g) {
    const lokal = /^(localhost|127\.|192\.168\.|10\.|0\.0\.0\.0)/.test(location.hostname);
    const url = location.origin + "/api/gform/hook";
    const st = { "tersimpan": "Tersimpan", "diperbarui": "Diperbarui", "tetap": "Tidak berubah", "email-tidak-cocok": "Email tidak cocok", "nilai-manual-dipertahankan": "Nilai manual dipertahankan", "tidak-valid": "Data tidak valid" };
    return `
      <div class="gf-box">
        ${lokal ? `<div class="alert" style="margin:0 0 10px"><span style="color:var(--warn)">${App.icon("warn", 20)}</span><div><b>Server ini hanya bisa diakses lokal</b>Google tidak dapat mengirim nilai ke <code>${E(location.host)}</code>. Pasang aplikasi di alamat HTTPS publik agar otomatis, atau sementara gunakan <b>Impor CSV</b>.</div></div>` : ""}
        <ol class="gf-steps">
          <li>Di Google Form: <b>Pengaturan → Tanggapan → Kumpulkan alamat email</b> (pilih "Terverifikasi" atau "Input"), dan aktifkan <b>Jadikan kuis</b>. Email harus sama dengan email mahasiswa di aplikasi ini.</li>
          <li>Buka <b>⋮ → Editor skrip</b>, tempel kode di bawah, simpan.</li>
          <li>Pilih fungsi <code>pasangTrigger</code>, klik <b>Jalankan</b>, setujui izin. Selesai: setiap jawaban baru langsung menjadi nilai ${JN[k.gfJenis || "uts"]} ${E(k.nama)}.</li>
        </ol>
        <textarea id="gs-${k.id}" readonly rows="9" style="font-family:monospace;font-size:12px;width:100%" onclick="this.select()">${E(gfScript(url, g.secret))}</textarea>
        <div class="row" style="margin-top:8px;flex-wrap:wrap">
          <button class="btn s" onclick="copyGfScript(${k.id})">📋 Salin kode</button>
          <button class="btn g s" onclick="rotateGf(${k.id})">🔄 Buat token baru</button>
          <button class="btn g s" onclick="closeGf()">Tutup</button>
        </div>
        <div style="font-size:12px;color:var(--mu);margin:10px 0 4px">Log terakhir (nilai yang masuk, email yang tidak cocok):</div>
        ${g.log && g.log.length ? `<div class="tbl-scroll"><table><thead><tr><th>Waktu</th><th>Email</th><th>Nilai</th><th>Status</th></tr></thead><tbody>${g.log.slice(0, 15).map((r) => `<tr><td>${E(String(r.t || "").replace("T", " ").slice(0, 16))}</td><td>${E(r.email || "-")}${r.nama ? ` <small>(${E(r.nama)})</small>` : ""}</td><td>${r.n ?? "-"}</td><td><span class="pill ${r.status === "email-tidak-cocok" || r.status === "tidak-valid" ? "warn" : "ok"}">${E(st[r.status] || r.status)}</span></td></tr>`).join("")}</tbody></table></div>` : `<div class="empty-s">Belum ada nilai yang masuk.</div>`}
      </div>`;
  }

  async function openGfSetup(mkId) {
    try {
      const r = await App.api("POST", "/api/gform/setup", { mk: mkId });
      const lg = await App.api("GET", "/api/gform/log?mk=" + mkId);
      App.S.gf = { mk: mkId, secret: r.secret, log: lg.rows };
      App.renderApp();
    } catch (e) { alert(e.message); }
  }
  function closeGf() { App.S.gf = null; App.renderApp(); }
  async function rotateGf(mkId) {
    if (!confirm("Buat token baru? Kode lama berhenti bekerja, dan skrip di Google Form harus diganti dengan kode yang baru.")) return;
    try { const r = await App.api("POST", "/api/gform/rotate", { mk: mkId }); App.S.gf.secret = r.secret; App.renderApp(); } catch (e) { alert(e.message); }
  }
  function copyGfScript(mkId) {
    const t = document.getElementById("gs-" + mkId); if (!t) return;
    t.select();
    (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(() => alert("Kode disalin."), () => { document.execCommand("copy"); alert("Kode disalin."); });
  }
  function saveGfConf(mkId) {
    const k = App.getMk(mkId); if (!k.id || !App.canManageMk(k)) return alert("Tidak berwenang.");
    k.gfJenis = document.getElementById("gj-" + mkId).value; k.gfPolicy = document.getElementById("gp-" + mkId).value;
    App.saveData(); alert("Pengaturan nilai otomatis disimpan."); App.renderApp();
  }

  // CSV tanggapan Google Form: kolom email + "Score" (mis. "8 / 10")
  function parseCsv(text) {
    text = text.replace(/^\uFEFF/, "");
    const first = text.split(/\r?\n/)[0] || "", delim = [",", ";", "\t"].map((d) => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === delim) { row.push(cur); cur = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
      else cur += c;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim()));
  }
  async function importGfCsv(mkId, input) {
    const f = input.files && input.files[0]; input.value = ""; if (!f) return;
    const rows = parseCsv(await f.text());
    if (rows.length < 2) return alert("File CSV kosong.");
    const head = rows[0].map((h) => h.trim().toLowerCase());
    const ie = head.findIndex((h) => /e-?mail|surel/.test(h)), isc = head.findIndex((h) => /^(total )?(score|skor|nilai)$/.test(h) || /score|skor/.test(h));
    if (ie < 0 || isc < 0) return alert("Kolom email dan Score tidak ditemukan.\nPastikan CSV berasal dari tab Tanggapan Google Form (kuis, dengan alamat email).");
    const out = [];
    rows.slice(1).forEach((r) => {
      const m = /^\s*([\d.,]+)\s*(?:\/\s*([\d.,]+))?\s*$/.exec(r[isc] || "");
      if (m && (r[ie] || "").trim()) out.push({ email: r[ie].trim(), score: m[1].replace(",", "."), max: m[2] ? m[2].replace(",", ".") : 0 });
    });
    if (!out.length) return alert("Tidak ada baris dengan email dan skor yang valid.");
    if (!confirm(`${out.length} baris akan diimpor sebagai nilai ${JN[App.getMk(mkId).gfJenis || "uts"]} ${App.getMk(mkId).nama}. Lanjutkan?`)) return;
    try {
      const r = (await App.api("POST", "/api/gform/import", { mk: mkId, rows: out })).hasil;
      await App.pullNow();
      alert(`Selesai.\nBaru: ${r.disimpan} • Diperbarui: ${r.diperbarui} • Tidak berubah: ${r.tetap}\nEmail tidak cocok: ${r.tidakCocok} • Nilai manual dipertahankan: ${r.manual}`);
      if (App.S.gf && App.S.gf.mk === mkId) await openGfSetup(mkId); else App.renderApp();
    } catch (e) { alert(e.message); }
  }

  function renderNilaiSaya() {
    const me = App.S.me, b = App.cfg().bobot;
    return `
      <div class="card tw" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px;font-weight:800;border-bottom:1px solid var(--bd);background:var(--bg)">💯 Nilai Saya</div>
        <table>
          <thead><tr><th>Mata Kuliah</th>${App.JENIS_NILAI.map((j) => `<th>${j[1]} (${b[j[0]]}%)</th>`).join("")}<th>Akhir</th></tr></thead>
          <tbody>
            ${App.db.mk.map((k) => {
              const ak = App.nilaiAkhir(me, k.id);
              return `<tr><td><b>${E(k.nama)}</b></td>
                ${App.JENIS_NILAI.map((j) => `<td>${fmt(App.nilaiKomp(me, k.id, j[0]))}</td>`).join("")}
                <td>${ak === null ? "-" : `<b>${ak}</b> <span class="tag">${App.calculateGrade(ak)}</span>`}</td></tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>`;
  }

  function renderEvaluasi() {
    const isMhs = App.S.role === "mahasiswa";
    const mkList = isMhs ? App.db.mk : App.mkSaya();
    const mkIds = mkList.map((k) => k.id);

    if (!isMhs && !mkList.length) {
      return `<div class="card" style="text-align:center;color:var(--mu);padding:40px">Belum ada mata kuliah yang Anda ampu.</div>`;
    }

    const nilaiRows = App.db.nilai.filter((n) => mkIds.includes(n.k));

    return `
      ${isMhs ? renderNilaiSaya() : ""}

      ${!isMhs ? `
      <div class="card">
        <div class="card-title">⚙️ Tautan Google Form UTS</div>
        <p style="font-size:13px;color:var(--mu);margin-bottom:10px">Masukkan link Google Form, lalu klik <b>Nilai otomatis</b> agar skor kuis Google Form langsung masuk ke tabel nilai tanpa input ulang.</p>
        ${mkList.map((k) => `
          <div class="row" style="margin-bottom:8px">
            <div style="flex:1;font-weight:600;font-size:14px;min-width:120px">${E(k.nama)}</div>
            <input type="url" id="gf-${k.id}" value="${E(k.gform || "")}" placeholder="https://forms.gle/..." style="flex:2;margin:0;min-width:160px">
            <button class="btn s" onclick="saveGForm(${k.id})">Simpan</button>
          </div>
          ${gfPanel(k)}`).join("")}
      </div>` : ""}

      <div class="card">
        <div class="card-title">📝 Evaluasi & Ujian Tengah Semester (UTS)</div>
        <div class="grid">
          ${mkList.map((k) => {
            const url = App.safeUrl(k.gform);
            const link = url
              ? `<a href="${E(url)}" target="_blank" rel="noopener" class="btn ok" style="width:100%;text-decoration:none;margin-bottom:8px">🔗 Buka Soal UTS (Google Form)</a>`
              : `<button class="btn g" style="width:100%;margin-bottom:8px" disabled>Link UTS belum tersedia</button>`;
            const up = k.utFiles && k.utFiles[App.S.me] ? k.utFiles[App.S.me] : null;
            const uploadSection = isMhs ? `
              <hr style="border:0;border-top:1px solid var(--bd);margin:12px 0">
              <div style="font-size:12px;font-weight:600;margin-bottom:4px;color:var(--tx-sec)">Upload Rekaman / Tugas UTS:</div>
              ${up ? `<div style="font-size:12px;color:var(--ac);margin-bottom:6px">✅ Sudah upload: <b>${E(up.n)}</b></div>`
                   : `<div style="font-size:12px;color:var(--mu);margin-bottom:6px">Belum ada file.</div>`}
              <input type="file" id="uf-${k.id}" style="font-size:12px;padding:6px">
              <button class="btn s" style="width:100%;margin-top:6px" onclick="uploadUtFile(${k.id})">⬆️ ${up ? "Ganti File" : "Kirim File"}</button>` : "";
            return `
              <div style="border:1px solid var(--bd);border-radius:var(--radius);padding:16px;background:var(--bg)">
                <b style="display:block;margin-bottom:10px;font-size:15px">${E(k.nama)}</b>
                ${link}${uploadSection}
              </div>`;
          }).join("")}
        </div>
      </div>

      ${!isMhs ? renderPengumpulan(mkIds) + renderInputNilai(mkList, nilaiRows) : ""}
    `;
  }

  function renderInputNilai(mkList, nilaiRows) {
    const b = App.cfg().bobot;
    return `
      <div class="card">
        <div class="card-title">💯 Input Nilai</div>
        <p style="font-size:12px;color:var(--mu);margin:0 0 10px">Bobot: Tugas ${b.tugas}% • Kuis ${b.kuis}% (otomatis dari modul Kuis) • UTS ${b.uts}% • UAS ${b.uas}%. Ubah di Pengaturan.</p>
        <div class="grid">
          <div><label>Mahasiswa</label><select id="nm">${App.db.mhs.map((m) => `<option value="${m.id}">${E(m.nama)}</option>`).join("")}</select></div>
          <div><label>Mata Kuliah</label><select id="nk">${mkList.map((k) => `<option value="${k.id}">${E(k.nama)}</option>`).join("")}</select></div>
          <div><label>Jenis</label><select id="nj">${JENIS_MANUAL.map((j) => `<option value="${j[0]}">${j[1]}</option>`).join("")}</select></div>
          <div><label>Nilai (0-100)</label><input id="nn" type="number" min="0" max="100"></div>
        </div>
        <button class="btn" style="margin-top:10px" onclick="addNilai()">Simpan Nilai</button>
      </div>
      <div class="card tw">
        <table>
          <thead><tr><th>Mahasiswa</th><th>Mata Kuliah</th><th>Jenis</th><th>Nilai</th><th></th></tr></thead>
          <tbody>
            ${nilaiRows.length ? nilaiRows.map((n) => `
              <tr>
                <td>${E(App.getMhs(n.m).nama)}</td><td>${E(App.getMk(n.k).nama)}</td>
                <td><span class="tag">${labelJenis(n.j)}</span></td>
                <td><b>${n.n}</b> <span class="tag">${App.calculateGrade(n.n)}</span>${n.src === "gform" ? ` <span class="pill ok" title="Masuk otomatis dari Google Form">Google Form</span>` : ""}</td>
                <td style="text-align:right"><button class="btn d s" onclick="delNilai(${n.m},${n.k},'${n.j}')">🗑️</button></td>
              </tr>`).join("") : `<tr><td colspan="5" style="text-align:center;padding:24px;color:var(--mu)">Belum ada nilai.</td></tr>`}
          </tbody>
        </table>
      </div>`;
  }

  function renderPengumpulan(mkIds) {
    const rows = [];
    App.db.mk.filter((k) => mkIds.includes(k.id)).forEach((k) =>
      Object.entries(k.utFiles || {}).forEach(([mid, f]) => rows.push({ k, mid, f })));
    return `
      <div class="card">
        <div class="card-title">📥 Pengumpulan Tugas / Rekaman UTS</div>
        ${rows.length ? rows.map((r) => `
          <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px dashed var(--bd)">
            <div style="flex:1;min-width:0;font-size:13px"><b>${E(App.getMhs(r.mid).nama)}</b> • ${E(r.k.nama)}
              <div style="font-size:11px;color:var(--mu);overflow:hidden;text-overflow:ellipsis">${E(r.f.n)} (${E(r.f.s || "")}) • ${r.f.d || ""}</div></div>
            <button class="btn g s" onclick="downloadUt(${r.k.id}, ${r.mid})">⬇️</button>
          </div>`).join("") : `<div style="font-size:13px;color:var(--mu)">Belum ada pengumpulan.</div>`}
      </div>`;
  }

  function saveGForm(mkId) {
    const input = document.getElementById("gf-" + mkId); if (!input) return;
    const course = App.getMk(mkId);
    if (!course.id || !App.canManageMk(course)) return alert("Tidak berwenang.");
    const raw = input.value.trim();
    if (raw && !App.safeUrl(raw)) return alert("Link harus diawali http:// atau https://");
    course.gform = App.safeUrl(raw); App.saveData(); alert("Link disimpan!"); App.renderApp();
  }

  async function uploadUtFile(mkId) {
    const input = document.getElementById("uf-" + mkId);
    if (!input || !input.files[0]) return alert("Pilih file!");
    const file = input.files[0];
    if (file.size > 50 * 1048576) return alert("Ukuran file maksimal 50 MB.");
    const course = App.getMk(mkId);
    if (!course.utFiles) course.utFiles = {};
    try {
      const old = course.utFiles[App.S.me];
      const id = await App.fs.put(file);
      if (old && old.id) { try { await App.fs.del(old.id); } catch (e) {} }
      course.utFiles[App.S.me] = { id, n: file.name, size: file.size, s: App.fmtSize(file.size), d: App.today() };
    } catch (e) { return alert("Gagal menyimpan file."); }
    App.addNotification(`📥 Tugas UTS ${course.nama} diunggah oleh ${App.getMhs(App.S.me).nama}`, "staff");
    App.saveData(); alert("File berhasil dikirim!"); App.renderApp();
  }

  async function downloadUt(mkId, mhsId) {
    const f = (App.getMk(mkId).utFiles || {})[mhsId];
    if (!f || !f.id) return alert("File tidak tersedia.");
    const blob = await App.fs.get(f.id);
    if (!blob) return alert("File tidak ditemukan di penyimpanan browser ini.");
    App.saveBlobAs(blob, f.n);
  }

  function addNilai() {
    const nn = document.getElementById("nn"), nm = document.getElementById("nm"), nk = document.getElementById("nk"), nj = document.getElementById("nj");
    if (!nn || !nk || !nk.value) return;
    const score = Number(nn.value);
    if (nn.value.trim() === "" || !Number.isFinite(score) || score < 0 || score > 100) return alert("Nilai harus angka 0 - 100.");
    const mhsId = +nm.value, mkId = +nk.value, j = nj.value;
    if (!App.canManageMk(App.getMk(mkId))) return alert("Anda tidak berwenang menilai mata kuliah ini.");
    const ex = App.db.nilai.find((x) => x.m == mhsId && x.k == mkId && x.j === j);
    if (ex) { ex.n = score; delete ex.src; delete ex.at; delete ex.raw; } else App.db.nilai.push({ m: mhsId, k: mkId, j, n: score });
    App.addNotification(`💯 Nilai ${labelJenis(j)} ${App.getMk(mkId).nama}: ${score}`, mhsId);
    App.saveData(); App.renderApp();
  }

  function delNilai(m, k, j) {
    if (!confirm("Hapus nilai ini?")) return;
    App.db.nilai = App.db.nilai.filter((x) => !(x.m == m && x.k == k && x.j === j));
    App.saveData(); App.renderApp();
  }

  Object.assign(App, { renderEvaluasi, openGfSetup, closeGf, rotateGf, copyGfScript, saveGfConf, importGfCsv, saveGForm, uploadUtFile, downloadUt, addNilai, delNilai });
})(window.SiAkad);
