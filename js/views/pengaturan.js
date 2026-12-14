// js/views/pengaturan.js - Preferensi pengguna, keamanan akun, aturan & data akademik
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  const PREF_KEY = "siakad_user_preferences_v1";
  const DEFAULT_PREFS = { theme: "auto", font: "normal", language: "id", reduceMotion: false };

  function prefId() {
    return `${App.S.role || "guest"}:${App.S.me == null ? "guest" : App.S.me}`;
  }
  function allPrefs() {
    try { return JSON.parse(localStorage.getItem(PREF_KEY) || "{}"); } catch (e) { return {}; }
  }
  function getPrefs() { return Object.assign({}, DEFAULT_PREFS, allPrefs()[prefId()] || {}); }
  function savePrefs(patch) {
    const all = allPrefs();
    all[prefId()] = Object.assign({}, DEFAULT_PREFS, all[prefId()] || {}, patch || {});
    try { localStorage.setItem(PREF_KEY, JSON.stringify(all)); } catch (e) {}
    applyPreferences();
  }
  function applyPreferences() {
    const p = getPrefs();
    const scale = { small: .82, normal: 1, large: 1.12, xlarge: 1.24 }[p.font] || 1;
    document.documentElement.style.setProperty("--font-scale", scale);
    document.documentElement.lang = p.language || "id";
    document.documentElement.dir = p.language === "ar" ? "rtl" : "ltr";
    if (p.theme === "auto") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", p.theme);
    document.documentElement.classList.toggle("reduce-motion", !!p.reduceMotion);
    if (App.refreshInterface) App.refreshInterface();
  }

  function renderPengaturan() {
    const admin = App.isAdmin();
    const c = App.cfg();
    const p = getPrefs();
    return `
      <div class="card">
        <div class="card-title">Preferensi tampilan & bahasa</div>
        <p class="muted" style="margin-top:-4px">Pengaturan ini tersimpan pada perangkat dan akun yang sedang digunakan.</p>
        <div class="grid">
          <div><label for="pref-theme">Tema tampilan</label>
            <select id="pref-theme" onchange="changeTheme(this.value)">
              ${[["auto","Ikuti sistem"],["light","Terang"],["dark","Gelap"]].map(t => `<option value="${t[0]}" ${p.theme === t[0] ? "selected" : ""}>${t[1]}</option>`).join("")}
            </select></div>
          <div><label for="pref-font">Ukuran teks</label>
            <select id="pref-font" onchange="changePreference('font',this.value)">
              ${[["small","Kecil"],["normal","Normal"],["large","Besar"],["xlarge","Sangat besar"]].map(t => `<option value="${t[0]}" ${p.font === t[0] ? "selected" : ""}>${t[1]}</option>`).join("")}
            </select></div>
          <div><label for="pref-language">Bahasa antarmuka</label>
            <select id="pref-language" onchange="changePreference('language',this.value)">
              ${[["id","Bahasa Indonesia"],["en","English"],["ar","العربية"]].map(t => `<option value="${t[0]}" ${p.language === t[0] ? "selected" : ""}>${t[1]}</option>`).join("")}
            </select>
            <small class="muted">Bahasa antarmuka diterapkan langsung pada menu dan komponen yang telah diterjemahkan. Istilah akademik khusus akan terus disempurnakan.</small>
          </div>
          <div><label>Aksesibilitas</label>
            <label class="check-row"><input type="checkbox" ${p.reduceMotion ? "checked" : ""} onchange="changePreference('reduceMotion',this.checked)"> Kurangi animasi</label>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">Akun & keamanan</div>
        <p style="font-size:13px;color:var(--mu);margin:6px 0 10px">Ganti kata sandi Anda (minimal 8 karakter). Setelah diganti, semua perangkat harus masuk ulang.</p>
        <div class="grid">
          <div><label for="pw-old">Kata sandi lama</label><input id="pw-old" type="password" autocomplete="current-password"></div>
          <div><label for="pw-new">Kata sandi baru</label><input id="pw-new" type="password" autocomplete="new-password"></div>
        </div>
        <button class="btn" style="margin-top:8px" onclick="gantiSandi()">Ganti kata sandi</button>
        ${admin ? `<hr style="border:0;border-top:1px solid var(--bd);margin:16px 0 12px">
        <p style="font-size:13px;color:var(--mu);margin:0 0 8px">Dosen dan mahasiswa baru belum punya kata sandi. Tombol ini membuat kata sandi acak untuk semua akun yang belum punya, lalu mengunduh daftarnya (CSV) untuk dibagikan. Kata sandi hanya tampil sekali. Untuk satu akun, pakai tombol 🔑 di menu Mahasiswa / Dosen.</p>
        <button class="btn g" onclick="buatSandiMassal()">🔑 Buat kata sandi untuk akun yang belum punya</button>` : ""}
      </div>

      ${admin ? `
      <div class="card">
        <b>Identitas & Aturan Akademik</b>
        <label>Nama Lembaga / Kampus</label><input id="cf-inst" value="${E(App.db.inst)}">
        <label>Tahun akademik / semester aktif</label><input id="cf-sem" value="${E(c.semester || "")}" placeholder="Contoh: Ganjil 2026/2027">
        <div class="grid">
          <div><label>Jumlah pertemuan per MK</label><input id="cf-pert" type="number" min="1" value="${c.pertemuan}"></div>
          <div><label>Minimal kehadiran (%)</label><input id="cf-min" type="number" min="0" max="100" value="${c.minHadir}"></div>
          <div><label>Absen dibuka (menit sebelum kelas)</label><input id="cf-aw" type="number" min="0" max="120" value="${c.absenAwal ?? 15}"></div>
          <div><label>Absen ditutup (menit setelah kelas)</label><input id="cf-ak" type="number" min="0" max="120" value="${c.absenAkhir ?? 15}"></div>
        </div>
        <label for="cf-mode" style="margin-top:10px">Cara absen mahasiswa</label>
        <select id="cf-mode">
          <option value="kode" ${(c.absenMode || "kode") === "kode" ? "selected" : ""}>Kode presensi dari dosen (disarankan)</option>
          <option value="klik" ${c.absenMode === "klik" ? "selected" : ""}>Klik Gabung Zoom / YouTube (hanya dicek jam kelas di server)</option>
        </select>
        <label style="margin-top:10px">Bobot nilai akhir (total harus 100%)</label>
        <div class="grid">${App.JENIS_NILAI.map(j => `<div><label>${j[1]} (%)</label><input id="cf-b-${j[0]}" type="number" min="0" max="100" value="${c.bobot[j[0]]}"></div>`).join("")}</div>
        <button class="btn" style="margin-top:10px" onclick="simpanAturan()">Simpan Pengaturan Akademik</button>
      </div>
      <div class="card">
        <b>Backup & Pemulihan Data</b>
        <p style="font-size:13px;color:var(--mu);margin:6px 0 10px">Backup JSON berisi data akademik (termasuk absensi dan nilai). Isi berkas (materi, tugas, rekaman) tersimpan di server dan tidak ikut dalam file ini. Server juga membuat cadangan otomatis harian di folder <code>storage/backups</code>.</p>
        <div class="row" style="margin-top:8px">
          <button class="btn" onclick="backupData()">⬇️ Unduh backup (JSON)</button>
          <input type="file" accept=".json" onchange="restoreData(this)" style="flex:1">
        </div>
        <hr style="border:0;border-top:1px solid var(--bd);margin:16px 0 12px">
        <button class="btn d" onclick="resetData()">Reset Semua Data</button>
      </div>` : ""}
    `;
  }

  function changePreference(key, value) { savePrefs({ [key]: value }); App.renderApp(); }
  function changeTheme(val) { savePrefs({ theme: val }); App.renderApp(); }

  function simpanAturan() {
    const n = id => Number(document.getElementById(id).value);
    const inst = document.getElementById("cf-inst").value.trim();
    const pert = n("cf-pert"), min = n("cf-min");
    if (!inst) return alert("Nama lembaga wajib diisi.");
    if (!Number.isInteger(pert) || pert < 1) return alert("Jumlah pertemuan minimal 1.");
    if (!(min >= 0 && min <= 100)) return alert("Minimal kehadiran 0 - 100.");
    const bobot = {}; let total = 0;
    for (const j of App.JENIS_NILAI) { const v = n("cf-b-" + j[0]); if (!(v >= 0 && v <= 100)) return alert("Bobot harus 0 - 100."); bobot[j[0]] = v; total += v; }
    if (total !== 100) return alert(`Total bobot harus 100% (sekarang ${total}%).`);
    App.db.inst = inst; App.db.cfg = Object.assign({}, App.db.cfg, { semester: document.getElementById("cf-sem").value.trim(), pertemuan: pert, minHadir: min, bobot, absenAwal: Math.max(0, +document.getElementById("cf-aw").value || 0), absenAkhir: Math.max(0, +document.getElementById("cf-ak").value || 0), absenMode: document.getElementById("cf-mode").value === "klik" ? "klik" : "kode" });
    App.saveData(); alert("Pengaturan disimpan."); App.renderApp();
  }
  function backupData() {
    const a = document.createElement("a"); a.href = "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(App.db, null, 2));
    a.download = "siakad-backup-" + App.today() + ".json"; a.click();
  }
  function restoreData(inputEl) {
    const file = inputEl.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.mhs) || !Array.isArray(data.mk)) throw new Error("Format salah");
        if (!confirm("Data di SERVER akan diganti dengan isi backup (semua pengguna terdampak). Lanjutkan?")) return;
        await App.restoreToServer(App.migrate(data)); App.renderApp(); alert("Data dipulihkan!");
      } catch (e) { alert(e.message === "Format salah" ? "File backup tidak valid." : "Gagal memulihkan: " + e.message); }
    };
    reader.readAsText(file);
  }

  async function resetData() {
    if (!confirm("Hapus SEMUA data di server (semua pengguna) dan kembali ke data contoh?")) return;
    if (!confirm("Yakin? Tindakan ini tidak bisa dibatalkan (kecuali dari backup).")) return;
    try { await App.fs.clear(); } catch (e) {}
    try { await App.restoreToServer(App.seed()); App.renderApp(); } catch (e) { alert("Gagal: " + e.message); }
  }

  async function gantiSandi() {
    const lama = document.getElementById("pw-old").value, baru = document.getElementById("pw-new").value;
    if (!lama || !baru) return alert("Isi kata sandi lama dan baru.");
    try { await App.api("POST", "/api/password", { lama, baru }, { quiet: true }); alert("Kata sandi diganti. Silakan masuk kembali."); App.onSessionLost(); }
    catch (e) { alert(e.message); }
  }

  async function buatSandiMassal() {
    if (!confirm("Buat kata sandi acak untuk semua dosen/mahasiswa yang belum punya? Daftarnya akan diunduh sebagai CSV.")) return;
    try {
      const r = await App.api("POST", "/api/admin/passwords", {});
      if (!r.akun.length) return alert("Semua akun yang punya email sudah memiliki kata sandi.");
      App.downloadCsv("kata-sandi-akun-" + App.today() + ".csv", ["Peran", "Nama", "Email", "Kata sandi"], r.akun.map((x) => [x.role, x.nama, x.email, x.password]));
      alert(r.akun.length + " kata sandi dibuat. Simpan file CSV dengan aman dan bagikan ke masing-masing pemilik, lalu hapus filenya.");
    } catch (e) { alert(e.message); }
  }

  // Atur/reset kata sandi satu akun (dipanggil dari menu Mahasiswa / Dosen)
  async function aturSandi(role, id) {
    const v = prompt("Kata sandi baru (min. 8 karakter).\nKosongkan untuk dibuat otomatis:", "");
    if (v === null) return;
    try {
      const r = await App.api("POST", "/api/admin/password", { role, id, password: v.trim() || undefined });
      prompt("Kata sandi untuk " + r.email + " (salin sekarang, tidak ditampilkan lagi):", r.password);
    } catch (e) { alert(e.message); }
  }


  Object.assign(App, { renderPengaturan, changeTheme, changePreference, applyPreferences, getPrefs, simpanAturan, backupData, restoreData, resetData, gantiSandi, buatSandiMassal, aturSandi });
})(window.SiAkad);
