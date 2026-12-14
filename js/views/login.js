// js/views/login.js - Halaman login ANBI Academic System (login sungguhan: email + kata sandi, diperiksa server)
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);

  function renderLogin() {
    return `
      <div class="lg">
        <section class="lg-hero">
          <div class="lg-brand">
            <img src="${App.LOGO}" alt="Logo ANBI">
            <div><b>Akademi Nurul Bayan Indonesia</b><small>Sistem Informasi Akademik</small></div>
          </div>
          <div>
            <h1>ANBI Academic System</h1>
            <p class="lg-lead">Satu aplikasi untuk seluruh kegiatan perkuliahan. Data dikelola sekali, lalu dipakai bersama sesuai peran masing-masing.</p>
            <ul class="lg-roles">
              <li><span class="ic">${App.icon("dsn", 20)}</span><div><b>Admin akademik</b><span>Mengelola mahasiswa, dosen, mata kuliah, dan jadwal.</span></div></li>
              <li><span class="ic">${App.icon("mk", 20)}</span><div><b>Dosen</b><span>Mengunggah materi, membuka presensi, dan memberi nilai.</span></div></li>
              <li><span class="ic">${App.icon("mhs", 20)}</span><div><b>Mahasiswa</b><span>Melihat jadwal, membuka materi, dan memantau nilai.</span></div></li>
            </ul>
          </div>
          <div class="lg-foot">${E(App.db.inst)}</div>
        </section>

        <section class="lg-main">
          <div class="lg-card">
            <h2>Masuk</h2>
            <p>Masuk dengan email terdaftar dan kata sandi Anda. Peran (admin, dosen, atau mahasiswa) dikenali otomatis.</p>
            <div class="lg-err" id="lg-err" role="alert"></div>
            <label for="le">Email</label>
            <input id="le" type="email" autocomplete="username" placeholder="nama@email.com" onkeydown="if(event.key==='Enter')document.getElementById('lp').focus()">
            <label for="lp">Kata sandi</label>
            <input id="lp" type="password" autocomplete="current-password" placeholder="Kata sandi" onkeydown="if(event.key==='Enter')doLogin()">
            <button class="btn" id="lg-btn" onclick="doLogin()">Masuk</button>
            ${App.devMode ? devBox() : ""}
            <p class="lg-note">Lupa kata sandi? Hubungi admin akademik untuk membuat kata sandi baru.</p>
          </div>
        </section>
      </div>`;
  }

  // Mode pengembangan: pilih akun lalu masuk tanpa sandi
  function devBox() {
    const ak = App.devAccounts || [], lbl = { admin: "Admin", dosen: "Dosen", mahasiswa: "Mahasiswa" };
    return `<div class="alert" style="margin-top:14px"><span>${App.icon("warn", 18)}</span><div><b>Mode pengembangan</b><br>Masuk tanpa sandi. Hanya dari komputer ini.
      <select id="dev-acc" style="margin-top:8px">${ak.map((a) => `<option value="${a.role}|${a.me}">${E(lbl[a.role])} – ${E(a.nama)}</option>`).join("")}</select>
      <button class="btn g" style="width:100%;margin-top:6px" onclick="devLogin()">Masuk sebagai akun terpilih</button></div></div>`;
  }
  async function devLogin() {
    const v = (document.getElementById("dev-acc") || {}).value; if (!v) return;
    const [role, me] = v.split("|");
    try {
      await App.api("POST", "/api/dev/login", { role, me }, { quiet: true });
      const s = await App.api("GET", "/api/session", undefined, { quiet: true });
      App.S.role = s.role; App.S.me = s.me; App.S.logged = true; App.S.v = "dash";
      await App.loadFromServer(); App.startPolling(); await maybeImport(); App.renderApp();
    } catch (e) { loginError(e.message); }
  }

  function loginError(msg) {
    const el = document.getElementById("lg-err");
    if (el) { el.textContent = msg; el.classList.add("on"); }
  }

  // Server masih kosong (pemasangan baru): admin diminta mengisi data awal
  async function maybeImport() {
    if (App.S.role !== "admin" || !App.db.empty) return;
    let local = null;
    try { const raw = localStorage.getItem(App.STORAGE_KEY || "siakad_v1"); if (raw) local = JSON.parse(raw); } catch (e) {}
    const has = local && Array.isArray(local.mhs) && Array.isArray(local.mk) && (local.mhs.length || local.mk.length);
    const msg = has
      ? `Server masih kosong, tetapi ditemukan data lama di browser ini (${local.mhs.length} mahasiswa, ${local.mk.length} mata kuliah).\n\nOK = impor data lama ke server\nBatal = mulai dengan data kosong\n\nCatatan: berkas lama (materi/rekaman) yang tersimpan di browser tidak ikut dan perlu diunggah ulang.`
      : "Server masih kosong.\n\nOK = isi dengan data contoh\nBatal = mulai dengan data kosong";
    const pakai = (App.devMode || confirm(msg)) ? (has ? App.migrate(local) : App.seed()) : App.db;
    try { await App.restoreToServer(pakai); }
    catch (e) { alert("Gagal menyiapkan data awal: " + e.message); return; }
    if (App.devMode) return;
    alert("Data awal siap.\n\nLangkah berikutnya: buka Pengaturan → Akun & Kata Sandi → \"Buat kata sandi untuk akun yang belum punya\", lalu bagikan kata sandi ke dosen dan mahasiswa.");
  }

  async function doLogin() {
    const email = document.getElementById("le").value.trim().toLowerCase(), pw = document.getElementById("lp").value;
    if (!email) return loginError("Masukkan email terlebih dahulu.");
    if (!pw) return loginError("Masukkan kata sandi.");
    const btn = document.getElementById("lg-btn"); if (btn) { btn.disabled = true; btn.textContent = "Memeriksa…"; }
    try {
      await App.api("POST", "/api/login", { email, password: pw }, { quiet: true });
      const s = await App.api("GET", "/api/session", undefined, { quiet: true });
      App.S.role = s.role; App.S.me = s.me; App.S.logged = true; App.S.v = "dash";
      await App.loadFromServer();
      App.startPolling();
      await maybeImport();
      App.renderApp();
    } catch (e) {
      App.S.logged = false;
      const el = document.getElementById("lp"); if (el) el.value = "";
      if (btn) { btn.disabled = false; btn.textContent = "Masuk"; }
      loginError(e.message);
    }
  }

  Object.assign(App, { renderLogin, doLogin, devLogin });
})(window.SiAkad);
