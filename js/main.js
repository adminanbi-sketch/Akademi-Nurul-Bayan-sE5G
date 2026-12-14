// js/main.js
window.SiAkad = window.SiAkad || {};

(function(App) {
  const ROLE_MENUS = {
    admin: ["dash", "inf", "mhs", "dsn", "idc", "byr", "mk", "materi", "abs", "kz", "uts", "set", "bac", "arb", "kms", "fil", "lap", "ntf", "cfg"],
    dosen: ["dash", "inf", "mk", "materi", "abs", "kz", "uts", "set", "arb", "fil", "lap", "ntf", "cfg"],
    mahasiswa: ["dash", "inf", "materi", "idc", "byr", "abs", "kz", "uts", "set", "bac", "arb", "kms", "fil", "lap", "ntf", "cfg"]
  };

  const NAV_GROUPS = [
    ["Utama", ["dash", "inf"]],
    ["Data akademik", ["mhs", "dsn", "idc", "byr"]],
    ["Perkuliahan", ["mk", "materi", "abs", "kz", "uts"]],
    ["Pembelajaran", ["set", "bac", "arb", "kms", "fil"]],
    ["Sistem", ["lap", "ntf", "cfg"]]
  ];
  const TABS = {
    admin: ["dash", "mhs", "mk", "materi"],
    dosen: ["dash", "mk", "materi", "abs"],
    mahasiswa: ["dash", "materi", "abs", "uts"]
  };
  const ROLE_LABEL = { admin: "Admin Akademik", dosen: "Dosen", mahasiswa: "Mahasiswa" };
  const initials = (n) => String(n || "?").replace(/^(Ustadz|Ust\.|Syaikh|Bpk\.)\s+/i, "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  try { App.S.collapsed = localStorage.getItem("siakad_side") === "1"; } catch (e) {}

  const VIEW_MAP = {
    dash: () => App.renderDashboard(),
    materi: () => App.renderMateri(),
    inf: () => App.renderPengumuman(),
    kz: () => App.renderKuis(),
    bac: () => App.renderBaca(),
    arb: () => App.renderArbain(),
    kms: () => App.renderKamus(),
    fil: () => App.renderBerkas(),
    lap: () => App.renderLaporan(),
    mhs: () => App.renderMahasiswa(),
    dsn: () => App.renderDosen(),
    idc: () => App.renderIdCard(),
    byr: () => App.renderPembayaran(),
    mk: () => App.renderMataKuliah(),
    abs: () => App.renderAbsensi(),
    uts: () => App.renderEvaluasi(),
    set: () => App.renderTilawah(),
    ntf: () => App.renderNotifikasi(),
    cfg: () => App.renderPengaturan()
  };

  let prayerData = {
    location: "Memuat...",
    times: [
      { name: "Subuh", time: "04:30" }, { name: "Dzuhur", time: "12:00" },
      { name: "Ashar", time: "15:15" }, { name: "Maghrib", time: "18:00" }, { name: "Isya", time: "19:15" }
    ]
  };
  let isPrayerFetched = false;
  let clockInterval = null;
  let autoJoinInterval = null;
  let joinedClassesToday = {};

  // --- FUNGSI API JADWAL SHOLAT ---
  const PRAYER_KEY = "siakad_prayer";
  function applyPrayer(city, t) {
    prayerData.location = city;
    prayerData.times = [
      { name: "Subuh", time: t.Fajr }, { name: "Dzuhur", time: t.Dhuhr },
      { name: "Ashar", time: t.Asr }, { name: "Maghrib", time: t.Maghrib }, { name: "Isya", time: t.Isha }
    ].map((p) => ({ name: p.name, time: String(p.time).slice(0, 5) }));
    isPrayerFetched = true;
    document.querySelectorAll("#prayer-location").forEach((el) => el.textContent = city);
  }

  // Jadwal sholat: diambil sekali per hari lalu disimpan (hemat jaringan)
  async function fetchPrayerTimes() {
    isPrayerFetched = true;
    try {
      const c = JSON.parse(localStorage.getItem(PRAYER_KEY) || "null");
      if (c && c.d === App.today() && c.t) return applyPrayer(c.city, c.t);
    } catch (e) {}
    try {
      const locData = await (await fetch("https://ipapi.co/json/")).json();
      const city = locData.city || "Jakarta";
      const date = new Date();
      const dd = String(date.getDate()).padStart(2, "0"), mm = String(date.getMonth() + 1).padStart(2, "0");
      const apiData = await (await fetch(`https://api.aladhan.com/v1/timingsByCity/${dd}-${mm}-${date.getFullYear()}?city=${encodeURIComponent(city)}&country=Indonesia&method=11`)).json();
      if (apiData.code === 200) {
        applyPrayer(city, apiData.data.timings);
        try { localStorage.setItem(PRAYER_KEY, JSON.stringify({ d: App.today(), city, t: apiData.data.timings })); } catch (e) {}
      }
    } catch (e) {
      prayerData.location = "Jakarta";
      document.querySelectorAll("#prayer-location").forEach((el) => el.textContent = prayerData.location);
    }
  }

  // --- FUNGSI AI AUTO-JOIN ZOOM ---
  function startAutoJoinWatcher() {
    if (autoJoinInterval) clearInterval(autoJoinInterval);
    autoJoinInterval = setInterval(() => {
      if (App.S.role !== "mahasiswa" && App.S.role !== "dosen") return; 
      const now = new Date();
      const daysIndo = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
      const currentDay = daysIndo[now.getDay()];
      const currentTime = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
      const todayDate = App.today();

      App.db.mk.forEach(k => {
        if (!k.jadwal || !App.safeUrl(k.zoom)) return; 
        const parts = k.jadwal.split(','); 
        if (parts.length < 2) return;
        const dayName = parts[0].trim();
        const timeRange = parts[1].trim().split('-');
        if (timeRange.length < 2) return;
        const startTime = timeRange[0].trim();
        const endTime = timeRange[1].trim();

        if (currentDay === dayName && currentTime >= startTime && currentTime <= endTime) {
          const joinKey = `${todayDate}_${k.id}`;
          if (!joinedClassesToday[joinKey]) {
            joinedClassesToday[joinKey] = true; 
            App.addNotification(`🔔 Kelas ${k.nama} telah dimulai!`, App.S.role === "mahasiswa" ? App.S.me : "staff");
            setTimeout(() => {
              const confirmJoin = confirm(`[AUTO-JOIN] Kelas "${k.nama}" sedang berlangsung.\n\nKlik OK untuk membuka Zoom.`);
              if (confirmJoin) {
                const zu = App.safeUrl(k.zoom); if (zu) window.open(zu, "_blank", "noopener");
                if (App.S.role === "mahasiswa") App.catatKelasDibuka(k.id, "Auto-Join");
              }
            }, 1000);
          }
        }
      });
    }, 10000); 
  }

  // --- FUNGSI UTAMA ---
  // Tema, ukuran teks, dan bahasa dikelola oleh preferensi pengguna (pengaturan.js)
  function applyTheme() { if (App.applyPreferences) App.applyPreferences(); }

  function toggleTheme() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark" || (!document.documentElement.getAttribute("data-theme") && window.matchMedia("(prefers-color-scheme: dark)").matches);
    if (App.changeTheme) App.changeTheme(isDark ? "light" : "dark");
  }

  function go(viewKey) {
    App.S.v = viewKey; App.S.open = false; App.S.q = ""; App.S.edit = null; App.S.mkx = null; renderApp();
  }

  function widgetClockHtml() {
    return `
      <div class="clk-time" id="sidebar-clock">--:--:--</div>
      <div class="clk-row">
        <div class="clk-sub" id="sidebar-date">Memuat...</div>
        <div class="clk-loc"><span id="prayer-location">${prayerData.location}</span></div>
      </div>
      <div class="clk-next">
        <div><div class="clk-sub">Sholat berikutnya</div><b id="next-prayer-name">-</b></div>
        <div style="text-align:right"><div class="clk-sub">Menuju</div><span class="clk-count" id="prayer-countdown">--:--:--</span></div>
      </div>`;
  }

  function toggleSide() {
    App.S.collapsed = !App.S.collapsed;
    try { localStorage.setItem("siakad_side", App.S.collapsed ? "1" : "0"); } catch (e) {}
    const el = document.getElementById("app"); if (el) el.classList.toggle("collapsed", App.S.collapsed);
  }

  function renderApp() {
    applyTheme();
    if (App.recorder) App.recorder.release(App.S.v);
    if (clockInterval) clearInterval(clockInterval);

    const root = document.getElementById("root");
    if (!root) return;

    if (!App.S.logged) { root.innerHTML = App.renderLogin(); if (App.refreshInterface) App.refreshInterface(); return; }

    const allowedMenus = ROLE_MENUS[App.S.role] || ROLE_MENUS.mahasiswa;
    const filteredNavs = App.NAV_ITEMS.filter((nav) => allowedMenus.includes(nav[0]));
    if (!allowedMenus.includes(App.S.v)) App.S.v = "dash";

    const unreadCount = App.unreadCount();
    const currentNav = filteredNavs.find((n) => n[0] === App.S.v) || filteredNavs[0];
    const viewFn = VIEW_MAP[App.S.v] || VIEW_MAP.dash;
    const E = App.escapeHtml;

    let nama = "Admin", avatar = "";
    if (App.S.role === "dosen") { const ds = App.db.dosen.find((d) => d.id == App.S.me); nama = ds ? ds.nama : "Dosen"; }
    else if (App.S.role === "mahasiswa") { const m = App.getMhs(App.S.me); nama = m.nama; if (m.foto) avatar = m.foto; }
    const avatarHtml = avatar ? `<img class="avatar" src="${avatar}" alt="">` : `<span class="avatar">${E(initials(nama))}</span>`;

    let searchPlaceholder = "", showSearch = false;
    if (App.S.v === "mk" || App.S.v === "uts" || App.S.v === "materi") { searchPlaceholder = App.S.v === "materi" ? "Cari materi..." : "Cari mata kuliah..."; showSearch = true; }
    else if (App.S.v === "mhs" && App.S.role === "admin") { searchPlaceholder = "Cari mahasiswa..."; showSearch = true; }
    else if (App.S.v === "dash" && App.S.role === "mahasiswa") { searchPlaceholder = "Cari mata kuliah saya..."; showSearch = true; }

    const navBtn = (n) => `
      <button class="nav ${App.S.v === n[0] ? "on" : ""}" onclick="go('${n[0]}')" title="${n[2]}">
        <span class="nav-icon">${n[1]}</span><span class="nav-text">${n[2]}</span>
        ${n[0] === "ntf" && unreadCount ? `<span class="tag">${unreadCount}</span>` : ""}
      </button>`;
    const navHtml = NAV_GROUPS.map(([label, keys]) => {
      const items = filteredNavs.filter((n) => keys.includes(n[0]));
      return items.length ? `<div class="nav-label">${label}</div>${items.map(navBtn).join("")}` : "";
    }).join("");

    const tabKeys = TABS[App.S.role] || TABS.mahasiswa;
    const tabHtml = tabKeys.map((k) => { const n = filteredNavs.find((x) => x[0] === k); return n ? `
      <button class="${App.S.v === k ? "on" : ""}" onclick="go('${k}')">${App.icon(iconKey(k), 22)}<span>${n[2].split(" ")[0]}</span></button>` : ""; }).join("")
      + `<button onclick="toggleMenu()">${App.icon("more", 22)}<span>Menu</span>${unreadCount ? `<span class="tag">${unreadCount}</span>` : ""}</button>`;

    root.innerHTML = `
      <div class="sidebar-overlay ${App.S.open ? "open" : ""}" onclick="toggleMenu()"></div>

      <div id="app" class="${App.S.collapsed ? "collapsed" : ""}">
        <aside class="${App.S.open ? "open" : ""}">
          <button class="close-sidebar-btn" onclick="toggleMenu()" aria-label="Tutup menu">✕</button>
          <a class="logo" href="#" onclick="go('dash');return false">
            <img src="${App.LOGO}" alt="Logo ANBI">
            <div><div class="logo-text-title">ANBI Academic</div><small>${E(App.db.inst)}</small></div>
          </a>

          <div class="side-widget sidebar-widget-container">${widgetClockHtml()}</div>

          <div class="nav-group">${navHtml}</div>

          <div class="nav-tools">
            <button class="nav side-toggle" onclick="toggleSide()" title="Perkecil / perbesar menu"><span class="nav-icon">${App.icon("chev")}</span><span class="nav-text">Perkecil menu</span></button>
            <button class="nav nav-logout" onclick="logout()" title="Keluar"><span class="nav-icon">${App.icon("out")}</span><span class="nav-text">Keluar</span></button>
          </div>
        </aside>

        <main>
          <div class="top">
            <div class="top-left">
              <button class="btn g menu-btn" onclick="toggleMenu()" aria-label="Buka menu">${App.icon("menu", 20)}</button>
              <div>
                <h1>${currentNav[2]}</h1>
                <span class="top-breadcrumb">ANBI Academic System / ${currentNav[2]}</span>
              </div>
            </div>
            <div class="top-right">
              <button class="icon-btn" onclick="go('ntf')" aria-label="Notifikasi" title="Notifikasi">${App.icon("ntf", 18)}${unreadCount ? `<span class="dot">${unreadCount}</span>` : ""}</button>
              <button class="icon-btn" onclick="toggleTheme()" aria-label="Ubah tema" title="Ubah tema">${App.icon("sun", 18)}</button>
              <div class="user-chip">${avatarHtml}<div class="user-meta"><b>${E(nama)}</b><small>${ROLE_LABEL[App.S.role] || ""}</small></div></div>
            </div>
            ${showSearch ? `<div class="top-search"><input type="text" value="${E(App.S.q)}" placeholder="${searchPlaceholder}" oninput="handleSearch(this.value)" aria-label="Cari"></div>` : ""}
          </div>

          ${App.S.v === "dash" ? `<div class="mobile-widget">${widgetClockHtml()}</div>` : ""}

          ${viewFn()}
        </main>
        <nav class="tabbar" aria-label="Navigasi utama">${tabHtml}</nav>
      </div>
    `;

    if (App.refreshInterface) App.refreshInterface();
    if (!isPrayerFetched) fetchPrayerTimes();
    startClock();
    startAutoJoinWatcher();
    (App.afterRender || []).forEach((f) => { try { f(); } catch (e) { console.error(e); } });
  }

  const ICON_KEY = { dash: "dash", mhs: "mhs", mk: "mk", materi: "mat", abs: "abs", uts: "uts" };
  const iconKey = (k) => ICON_KEY[k] || "dash";

  function startClock() {
    const updateClock = () => {
      const clockEls = document.querySelectorAll("#sidebar-clock");
      const dateEls = document.querySelectorAll("#sidebar-date");
      const prayerNameEls = document.querySelectorAll("#next-prayer-name");
      const countdownEls = document.querySelectorAll("#prayer-countdown");
      
      if (clockEls.length === 0) {
        clearInterval(clockInterval); return;
      }

      const now = new Date();
      const h = now.getHours().toString().padStart(2, '0');
      const m = now.getMinutes().toString().padStart(2, '0');
      const s = now.getSeconds().toString().padStart(2, '0');
      
      const days = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
      const months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Ags", "Sep", "Okt", "Nov", "Des"];
      const dateStr = `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;

      let nextPrayer = null, nextPrayerDate = null;
      for (let i = 0; i < prayerData.times.length; i++) {
        const p = prayerData.times[i];
        const [ph, pm] = p.time.split(':').map(Number);
        const pDate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), ph, pm, 0);
        if (pDate > now) { nextPrayer = p; nextPrayerDate = pDate; break; }
      }

      if (!nextPrayer) {
        nextPrayer = prayerData.times[0];
        const [ph, pm] = nextPrayer.time.split(':').map(Number);
        nextPrayerDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, ph, pm, 0);
      }

      const diff = nextPrayerDate - now;
      const diffH = Math.floor(diff / (1000 * 60 * 60)).toString().padStart(2, '0');
      const diffM = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)).toString().padStart(2, '0');
      const diffS = Math.floor((diff % (1000 * 60)) / 1000).toString().padStart(2, '0');

      clockEls.forEach(el => el.textContent = `${h}:${m}:${s}`);
      dateEls.forEach(el => el.textContent = dateStr);
      prayerNameEls.forEach(el => el.textContent = `${nextPrayer.name} (${nextPrayer.time})`);
      countdownEls.forEach(el => el.textContent = `-${diffH}:${diffM}:${diffS}`);
    };

    updateClock();
    clockInterval = setInterval(updateClock, 1000);
  }

  function handleSearch(val) {
    App.S.q = val; App.renderApp();
    const input = document.querySelector('.top-search input');
    if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
  }

  async function logout() {
    // Reset semua state tampilan sementara agar tidak "bocor" ke akun berikutnya
    if (App.recorder) App.recorder.cancel();
    try { await App.syncNow(); } catch (e) {}              // kirim perubahan terakhir sebelum keluar
    try { await App.api("POST", "/api/logout", {}, { quiet: true }); } catch (e) {}
    ["kz", "kview", "kf", "lap", "fscope", "infoForm", "edit", "mkx", "bc", "kq", "kfc", "kform", "kopen", "klim"].forEach((k) => { App.S[k] = null; });
    App.resetSession();
    if (App.devMode) { try { App.devAccounts = (await App.api("GET", "/api/dev/accounts", undefined, { quiet: true })).akun; } catch (e) {} }
    renderApp();
  }
  // Sesi habis / dicabut di server (mis. kata sandi diganti)
  App.onSessionLost = () => {
    if (!App.S.logged) return;
    App.resetSession();
    renderApp();
    const el = document.getElementById("lg-err"); if (el) { el.textContent = "Sesi berakhir. Silakan masuk kembali."; el.classList.add("on"); }
  };
  function toggleMenu() { App.S.open = !App.S.open; renderApp(); }

  Object.assign(App, { applyTheme, toggleTheme, go, renderApp, handleSearch, logout, toggleMenu, toggleSide });
  Object.assign(window, App);

  // --- INISIALISASI APLIKASI ---
  async function initApp() {
    // Tampilkan loading screen sementara
    const root = document.getElementById("root");
    if (root) {
      root.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:center; height:100vh; flex-direction:column; gap:16px; background:var(--bg); color:var(--tx);">
          <div style="width:40px; height:40px; border:4px solid var(--bd); border-top-color:var(--pr); border-radius:50%; animation:spin 1s linear infinite;"></div>
          <div style="font-weight:600; font-size:14px;">Memuat ANBI Academic System...</div>
        </div>
        <style>@keyframes spin { to { transform: rotate(360deg); } }</style>
      `;
    }

    // Pulihkan sesi (cookie) bila masih sah, lalu tampilkan aplikasi
    if (App.applyPreferences) App.applyPreferences();
    if (App.loadData) await App.loadData();
    safeRender();
  }

  // Jika render gagal, tampilkan pesan error (bukan layar putih)
  function safeRender() {
    try { renderApp(); }
    catch (e) {
      console.error(e);
      const root = document.getElementById("root");
      if (root) root.innerHTML = `<div style="padding:24px;font-family:sans-serif">
        <h3>Terjadi kesalahan</h3><pre style="white-space:pre-wrap;color:#b91c1c">${String(e && e.stack || e)}</pre>
        <button onclick="location.reload()">Muat ulang</button></div>`;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initApp);
  } else {
    initApp();
  }
})(window.SiAkad);