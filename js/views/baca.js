// js/views/baca.js - Latihan Baca (Nahwu & Shorof): rekam/dengar bacaan, tulis hasilnya, nilai & beri masukan
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  const isMhs = () => App.S.role === "mahasiswa";
  // Kategori/tag bebas: daftar bawaan hanya saran; kategori baru yang diketik otomatis ikut tersimpan
  const KAT_DEF = ["Nahwu", "Shorof", "Hadis", "Al-Qur'an", "Kalimat Harian", "Kata Kerja", "Kitab Kuning", "Lainnya"];
  const cats = () => [...new Set(KAT_DEF.concat(App.db.latihan.map((l) => l.kat).filter(Boolean)))];
  const catList = () => `<datalist id="bc-cats">${cats().map((k) => `<option value="${E(k)}">`).join("")}</datalist>`;
  const visibleLat = () => App.db.latihan.filter((l) => !l.u || l.u === App.userKey());
  const bc = () => (App.S.bc = App.S.bc || { tab: "latih", step: "pilih", fs: 30, tr: "" });
  const $ = (id) => document.getElementById(id);

  // ---- status perekaman (tidak disimpan di state/db) ----
  let recog = null, listening = false, starting = false, sttOrig = "", sttUsed = false, watchdog = null, player = null;

  const canManage = (l) => App.isAdmin() || l.by === App.userKey();
  const best = (latId) => { const s = App.db.baca.filter((x) => x.m == App.S.me && x.lat == latId).map((x) => x.skor); return s.length ? Math.max(...s) : null; };
  const scoreColor = (s) => (s >= 80 ? "var(--ac)" : s >= 60 ? "#ca8a04" : "var(--pr)");

  // ================== TAMPILAN UTAMA ==================
  function renderBaca() {
    const b = bc();
    if (b.step === "baca") return renderBacaan();
    if (b.step === "hasil") return renderHasil();
    if (b.step === "detail") return renderDetail();
    const tabs = isMhs() ? [["latih", "Latihan"], ["riwayat", "Riwayat Saya"]] : [["latih", "Latihan"], ["hasil", "Hasil Mahasiswa"]];
    return `
      <div class="card" style="border-left:4px solid var(--pr)">
        <b style="font-size:16px">📖 Latihan Baca — Nahwu & Shorof</b>
        <div style="font-size:13px;color:var(--mu);margin:4px 0 10px">Bacakan teks Arab tanpa harakat. Bacaanmu didengar, ditulis, lalu dinilai disertai masukan.</div>
        <div class="row" style="flex-wrap:wrap">${tabs.map((t) => `<button class="btn ${b.tab === t[0] ? "" : "g"} s" onclick="bcTab('${t[0]}')">${t[1]}</button>`).join("")}</div>
      </div>
      ${b.tab === "riwayat" ? renderRiwayat() : b.tab === "hasil" ? renderSemuaHasil() : renderPilih()}`;
  }
  function bcTab(t) { bc().tab = t; bc().form = null; App.renderApp(); }

  // ---------- Pilih teks ----------
  function renderPilih() {
    const b = bc(), all = visibleLat(), kc = [...new Set(all.map((l) => l.kat).filter(Boolean))];
    const list = all.filter((l) => !b.kf || l.kat === b.kf);
    return `
      ${!isMhs() ? `<div class="card"><div class="row" style="flex-wrap:wrap">
        <button class="btn s" onclick="bcForm()">+ Tambah Teks Latihan</button>
        <button class="btn g s" onclick="bcImporPaket()">📦 Muat paket teks (hadis &amp; kalimat harian)</button>
        <label class="btn g s" style="cursor:pointer">📂 Dari file JSON<input type="file" accept=".json,application/json" hidden onchange="bcImporPaket(this)"></label>
      </div></div>` : ""}
      ${b.form ? formLatihan() : ""}
      <div class="card">
        <div class="card-title">📚 Teks Latihan</div>
        <div class="row" style="flex-wrap:wrap;margin-bottom:8px">
          <button class="btn ${b.kf ? "g" : ""} s" data-k="" onclick="bcFilter(this.dataset.k)">Semua (${all.length})</button>
          ${kc.map((k) => `<button class="btn ${b.kf === k ? "" : "g"} s" data-k="${E(k)}" onclick="bcFilter(this.dataset.k)">${E(k)}</button>`).join("")}
        </div>
        ${list.length ? list.map((l) => {
          const n = App.arab.tokens(l.teks).length, sk = isMhs() ? best(l.id) : null;
          return `
          <div style="padding:10px 0;border-bottom:1px dashed var(--bd)">
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
              <div style="min-width:0"><b>${E(l.judul)}</b>
                <div style="font-size:12px;color:var(--mu)"><span class="tag">${E(l.kat || "-")}</span>${l.u ? ` <span class="tag green">pribadi</span>` : ""} ${n} kata${l.mk ? " • " + E(App.getMk(l.mk).nama) : ""}${sk !== null ? ` • nilai terbaik <b style="color:${scoreColor(sk)}">${sk}</b>` : ""}</div>
                ${l.ref ? `<div style="font-size:12px;color:var(--mu)">📖 ${E(l.ref)}</div>` : ""}</div>
              <div style="white-space:nowrap">
                <button class="btn s" onclick="bcMulaiLatihan(${l.id})">${isMhs() ? "▶️ Mulai" : "▶️ Coba"}</button>
                ${canManage(l) ? `<button class="btn g s" onclick="bcEdit(${l.id})">✏️</button><button class="btn d s" onclick="bcHapusLatihan(${l.id})">🗑️</button>` : ""}
              </div>
            </div>
          </div>`; }).join("") : `<div style="color:var(--mu);font-size:13px">Belum ada teks pada kategori ini.</div>`}
      </div>
      <div class="card">
        <div class="card-title">✍️ Tempel Teks Sendiri</div>
        ${(App.S.bcPrefill) ? `<div class="rec-warn" style="background:rgba(22,163,74,.12);color:var(--tx)">📖 Dari ${E(App.S.bcPrefill.judul)}: tempel <b>teks Arab</b> hadits ini di kotak di bawah, lalu Mulai Baca atau Simpan. Terjemahnya ikut tersimpan.</div>` : ""}
        <p style="font-size:12px;color:var(--mu);margin:0 0 6px">Tempel teks Arab dari hadis, kitab, atau kalimat harian. Jika berharakat, harakatnya dipakai sebagai kunci penilaian.</p>
        <label>Judul (opsional)</label><input id="bc-oj" placeholder="mis. Hadis niat" value="${E((App.S.bcPrefill || {}).judul || "")}">
        <div class="grid">
          <div><label>Kategori / tag</label><input id="bc-ok" list="bc-cats" placeholder="Hadis, Kata kerja, …" value="${E((App.S.bcPrefill || {}).kat || "")}"></div>
          <div><label>Referensi</label><input id="bc-or" placeholder="mis. HR. Bukhari no. 1 / nama kitab, bab" value="${E((App.S.bcPrefill || {}).ref || "")}"></div>
        </div>
        ${catList()}
        <textarea id="bc-own" rows="4" class="ar" style="text-align:right;font-size:22px" placeholder="الصق النص العربي هنا..." oninput="bcCount()">${E((App.S.bcPrefill || {}).teks || "")}</textarea>
        <div style="font-size:12px;color:var(--mu);margin:4px 0 8px"><span id="bc-cnt">${((App.S.bcPrefill || {}).teks || "").length}</span> karakter</div>
        <div class="row" style="flex-wrap:wrap">
          <button class="btn g s" onclick="bcGundulkan()">Gundulkan (hapus harakat)</button>
          <button class="btn g s" onclick="bcBersih()">Bersihkan</button>
          <button class="btn s" onclick="bcMulaiSendiri()">Mulai Baca</button>
          <button class="btn g s" onclick="bcSimpanSendiri()">💾 Simpan sebagai latihan</button>
        </div>
      </div>`;
  }
  function bcFilter(k) { bc().kf = k || null; App.renderApp(); }
  function bcCount() { const t = $("bc-own"), c = $("bc-cnt"); if (t && c) c.textContent = t.value.length; }
  function bcGundulkan() { const t = $("bc-own"); if (t) { t.value = App.arab.strip(t.value); bcCount(); } }
  function bcBersih() { const t = $("bc-own"); if (t) { t.value = ""; bcCount(); } App.S.bcPrefill = null; ["bc-oj", "bc-ok", "bc-or"].forEach((i) => { if ($(i)) $(i).value = ""; }); }

  function mulai(lat, kunci, gundul) {
    resetRec(); const b = bc();
    Object.assign(b, { step: "baca", lat, kunci, gundul, tr: "", hasil: null, ai: null });
    App.renderApp();
  }
  function bcMulaiLatihan(id) {
    const l = App.db.latihan.find((x) => x.id == id); if (!l) return;
    mulai({ id: l.id, judul: l.judul, kat: l.kat, ref: l.ref, arti: l.arti }, l.teks, App.arab.strip(l.teks));
  }
  const ownMeta = () => ({ judul: $("bc-oj").value.trim(), kat: $("bc-ok").value.trim(), ref: $("bc-or").value.trim() });
  function bcMulaiSendiri() {
    const t = $("bc-own").value, m = ownMeta();
    if (App.arab.tokens(t).length < 2) return alert("Tempel teks Arab minimal 2 kata.");
    const toks = App.arab.tokens(t), kunci = toks.filter(App.arab.hasHarakat).length / toks.length >= 0.5 ? t : null;
    mulai({ id: 0, judul: m.judul || "Teks sendiri", kat: m.kat, ref: m.ref, arti: (App.S.bcPrefill || {}).arti }, kunci, App.arab.strip(t));
  }
  function bcSimpanSendiri() {
    const t = $("bc-own").value.trim(), m = ownMeta();
    if (App.arab.tokens(t).length < 2) return alert("Tempel teks Arab minimal 2 kata.");
    const judul = m.judul || App.arab.tokens(t).slice(0, 4).join(" ") + "…";
    const rec = { id: App.nextId(App.db.latihan), judul, kat: m.kat || "Lainnya", ref: m.ref, mk: null, by: App.userKey(), d: App.today(), teks: t };
    if (App.S.bcPrefill && App.S.bcPrefill.arti) rec.arti = App.S.bcPrefill.arti;
    App.S.bcPrefill = null;
    if (isMhs()) rec.u = App.userKey();              // milik mahasiswa: hanya terlihat olehnya
    App.db.latihan.push(rec); App.saveData(); alert(isMhs() ? "Tersimpan sebagai latihan pribadi." : "Tersimpan di daftar latihan."); App.renderApp();
  }

  // ---------- Kelola latihan (tambah / ubah / hapus) ----------
  function bcForm() { bc().form = {}; App.renderApp(); }
  function bcEdit(id) { bc().form = { id }; App.renderApp(); }
  function formLatihan() {
    const f = bc().form, l = f.id ? App.db.latihan.find((x) => x.id == f.id) || {} : {};
    return `
      <div class="card" style="background:var(--bg);border-left:4px solid var(--ac)">
        <b style="color:var(--ac)">${f.id ? "✏️ Ubah Teks Latihan" : "➕ Teks Latihan Baru"}</b>
        <label>Judul</label><input id="lt-j" value="${E(l.judul || "")}">
        <div class="grid">
          <div><label>Kategori / tag (bebas, ketik sendiri)</label><input id="lt-k" list="bc-cats" value="${E(l.kat || "")}" placeholder="Hadis, Nahwu, Kata kerja…"></div>
          <div><label>Mata Kuliah (opsional)</label><select id="lt-mk"><option value="0">— Umum —</option>${App.mkSaya().map((k) => `<option value="${k.id}" ${l.mk == k.id ? "selected" : ""}>${E(k.nama)}</option>`).join("")}</select></div>
        </div>
        ${catList()}
        <label>Referensi teks (hadis, kitab, bab, halaman)</label><input id="lt-r" value="${E(l.ref || "")}" placeholder="mis. HR. Bukhari no. 1 • Matan Al-Ajurrumiyyah, bab Kalam">
        <label>Teks Arab (tempel di sini; sebaiknya BERHARAKAT sebagai kunci jawaban)</label>
        <textarea id="lt-t" rows="4" class="ar" style="text-align:right;font-size:22px">${E(l.teks || "")}</textarea>
        <label>Terjemah (opsional)</label><input id="lt-a" value="${E(l.arti || "")}">
        <div style="font-size:12px;color:var(--mu)">Mahasiswa hanya melihat versi gundul. Harakat dipakai untuk menilai i'rab dan shorof.</div>
        <div class="row" style="margin-top:8px"><button class="btn" onclick="bcSimpanLatihan()">Simpan</button><button class="btn g" onclick="bcTab('latih')">Batal</button></div>
      </div>`;
  }
  function bcSimpanLatihan() {
    const j = $("lt-j").value.trim(), t = $("lt-t").value.trim();
    if (!j) return alert("Judul wajib diisi.");
    const toks = App.arab.tokens(t);
    if (toks.length < 2) return alert("Isi teks Arab minimal 2 kata.");
    if (!toks.some(App.arab.hasHarakat) && !confirm("Teks tanpa harakat: hanya ketepatan kata yang bisa dinilai. Lanjutkan?")) return;
    const d = { judul: j, kat: $("lt-k").value.trim() || "Lainnya", mk: +$("lt-mk").value || null, ref: $("lt-r").value.trim(), arti: $("lt-a").value.trim(), teks: t };
    const f = bc().form, old = f && f.id ? App.db.latihan.find((x) => x.id == f.id) : null;
    if (old) { if (!canManage(old)) return alert("Tidak berwenang."); Object.assign(old, d); }
    else App.db.latihan.push(Object.assign({ id: App.nextId(App.db.latihan), by: App.userKey(), d: App.today() }, d));
    App.saveData(); bc().form = null; App.renderApp();
  }
  // Paket teks siap pakai (data/latihan.json) atau file JSON sendiri: [{judul, kat, ref, teks, arti}]
  async function bcImporPaket(el) {
    if (isMhs()) return;
    let text;
    try {
      const f = el && el.files && el.files[0]; if (el) el.value = "";
      text = f ? await f.text() : await (await fetch("data/latihan.json", { cache: "no-cache" })).text();
    } catch (e) { return alert("Paket tidak bisa dimuat. Buka aplikasi lewat server (localhost/hosting) atau pilih file JSON."); }
    let arr; try { arr = JSON.parse(text); if (!Array.isArray(arr)) arr = arr.data || arr.items || []; } catch (e) { return alert("File bukan JSON yang valid."); }
    const have = new Set(App.db.latihan.map((l) => App.arab.strip(l.teks))); let ok = 0, skip = 0;
    arr.forEach((o) => {
      const t = String((o && o.teks) || "").trim(), j = String((o && o.judul) || "").trim(), k = App.arab.strip(t);
      if (!j || App.arab.tokens(t).length < 2 || have.has(k)) { skip++; return; }
      have.add(k);
      App.db.latihan.push({ id: App.nextId(App.db.latihan), judul: j, kat: String(o.kat || "Lainnya").trim() || "Lainnya", ref: String(o.ref || "").trim(), arti: String(o.arti || "").trim(), mk: null, by: App.userKey(), d: App.today(), teks: t });
      ok++;
    });
    App.saveData(); alert(`${ok} teks ditambahkan, ${skip} dilewati (sudah ada / tidak valid).`); App.renderApp();
  }
  function bcHapusLatihan(id) {
    const l = App.db.latihan.find((x) => x.id == id);
    if (!l || !canManage(l) || !confirm("Hapus teks latihan ini? (Riwayat nilai mahasiswa tetap tersimpan)")) return;
    App.db.latihan = App.db.latihan.filter((x) => x.id != id); App.saveData(); App.renderApp();
  }

  // ================== LAYAR BACA & REKAM ==================
  function renderBacaan() {
    const b = bc();
    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div><b>${E(b.lat.judul)}</b>
            <div style="font-size:12px;color:var(--mu)">${b.lat.kat ? `<span class="tag">${E(b.lat.kat)}</span> ` : ""}${b.lat.ref ? `📖 ${E(b.lat.ref)}` : ""}</div></div>
          <span><button class="btn g s" onclick="bcFont(-4)">A-</button> <button class="btn g s" onclick="bcFont(4)">A+</button></span>
        </div>
        <div id="bc-text" class="ar ar-box" style="font-size:${b.fs}px;margin-top:10px">${E(b.gundul)}</div>
        ${b.lat.arti ? `<div style="font-size:12px;color:var(--mu);margin-top:8px">Arti: ${E(b.lat.arti)}</div>` : ""}
      </div>
      <div class="card rec-panel">
        <div id="bc-status" class="rec-status">${listening ? "🔴 Merekam… bacakan teks dengan jelas lalu tekan Berhenti." : "Tekan tombol mikrofon, lalu bacakan teks di atas dengan jelas."}</div>
        <button id="bc-rec-btn" class="btn rec-main ${listening ? "d" : ""}" onclick="bcToggleRec()">${listening ? "⏹ Berhenti" : "🎙️ Mulai Rekam Bacaan"}</button>
        <label class="check"><input type="checkbox" id="bc-saverec" ${b.save ?? !SRC() ? "checked" : ""} onchange="bcSaveRec(this.checked)"> Simpan rekaman suara (agar dosen bisa mendengar)</label>
        <div class="rec-hint">Pengenalan suara: Chrome/Edge, perlu internet &amp; HTTPS. Rekaman suara bisa di semua browser modern. Jika pengenalan suara terganggu di HP saat merekam, matikan opsi simpan rekaman.</div>
        ${App.recorder.envHtml()}
      </div>
      <div class="card">
        <label>Hasil dengar / ketik bacaanmu <span style="text-transform:none;font-weight:400">(boleh dikoreksi; ketik berharakat untuk menilai i'rab & shorof)</span></label>
        <textarea id="bc-tr" rows="4" class="ar" style="text-align:right;font-size:22px" placeholder="…" oninput="bcTrInput()">${E(b.tr || "")}</textarea>
        <div class="row" style="margin-top:10px;flex-wrap:wrap">
          <button class="btn ok" onclick="bcPeriksa()">✅ Periksa Bacaan</button>
          <button class="btn g" onclick="bcKembali()">Kembali</button>
        </div>
      </div>`;
  }
  const syncTr = () => { const t = $("bc-tr"); if (t) bc().tr = t.value; };
  function bcTrInput() { syncTr(); }
  function bcFont(d) { const b = bc(); b.fs = Math.max(16, Math.min(60, b.fs + d)); const el = $("bc-text"); if (el) el.style.fontSize = b.fs + "px"; }
  function bcKembali() { resetRec(); const b = bc(); b.step = "pilih"; App.renderApp(); }
  function bcSaveRec(v) { bc().save = !!v; }

  function setStatus(msg, warn) {
    const s = $("bc-status"); if (!s) return;
    s.textContent = msg; s.style.color = warn ? "var(--pr)" : "var(--tx-sec)";
  }
  function setRecUi(on) {
    const btn = $("bc-rec-btn"); if (!btn) return;
    btn.textContent = on ? "⏹️ Berhenti" : "🎙️ Mulai Rekam Bacaan";
    btn.className = "btn rec-main " + (on ? "d" : "");
  }

  const SRC = () => window.SpeechRecognition || window.webkitSpeechRecognition;
  const wantAudio = () => { const c = $("bc-saverec"); return c ? c.checked : !!bc().save; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function bcToggleRec() { if (starting) return; listening ? stopRec() : startRec(); }

  async function startRec() {
    const SR = SRC(), audio = wantAudio();
    if (!SR && !audio) return setStatus("Browser ini belum mendukung pengenalan suara. Aktifkan “Simpan rekaman suara” untuk merekam saja, atau ketik bacaanmu di kolom bawah.", true);
    const ta = $("bc-tr"); if (!ta) return;
    starting = true;
    ta.value = ""; sttOrig = ""; sttUsed = false; syncTr();     // mulai dari awal agar hasil = satu kali bacaan
    App.recorder.cancel();
    setRecUi(true); setStatus("Menyiapkan mikrofon…");

    let warn = "";
    if (audio) { try { await App.recorder.start("bac"); } catch (e) { warn = e.message; } }
    const recOn = App.recorder.state() === "recording";
    const sttOn = SR ? startSpeech(SR) : false;
    starting = false;
    if (!recOn && !sttOn) { listening = false; setRecUi(false); return setStatus(warn || "Gagal memulai mikrofon.", true); }

    listening = true; setRecUi(true);
    setStatus(warn ? warn + " Pengenalan suara tetap dicoba." : sttOn ? "🔴 Mendengarkan… bacakan teks dengan jelas lalu tekan Berhenti." : "🔴 Merekam (tanpa pengenalan suara)… bacakan lalu tekan Berhenti, kemudian ketik bacaanmu.", !!warn);
    clearInterval(watchdog);
    watchdog = setInterval(() => { if (listening && !$("bc-tr")) resetRec(); }, 1500);   // berhenti otomatis bila pindah halaman
  }

  function startSpeech(SR) {
    let finalT = "";
    try {
      const r = (recog = new SR());
      r.lang = "ar-SA"; r.continuous = true; r.interimResults = true;
      r.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const x = e.results[i];
          if (x.isFinal) finalT += (finalT ? " " : "") + x[0].transcript.trim(); else interim += x[0].transcript;
        }
        sttOrig = finalT; sttUsed = true;
        const t = $("bc-tr"); if (t) { t.value = finalT + (interim ? (finalT ? " " : "") + interim : ""); syncTr(); }
      };
      r.onerror = (e) => {
        if (e.error === "no-speech" || e.error === "aborted") return;
        const m = { "not-allowed": "Izin mikrofon ditolak atau tidak tersedia. " + (App.recorder.hint() || "Periksa izin situs (ikon gembok), atau ketik bacaanmu manual."),
          "service-not-allowed": "Layanan suara diblokir di browser ini. Ketik bacaanmu manual.",
          "audio-capture": "Pengenalan suara tidak bisa memakai mikrofon (mungkin sedang dipakai perekam). Matikan opsi simpan rekaman atau ketik manual.",
          "network": "Pengenalan suara memerlukan koneksi internet.",
          "language-not-supported": "Bahasa Arab belum didukung pengenal suara di perangkat ini." }[e.error];
        r.onend = null; recog = null;
        if (App.recorder.state() === "recording") return setStatus((m || "Pengenalan suara gagal.") + " Rekaman suara tetap berjalan; ketik bacaanmu setelah selesai.", true);
        listening = false; setRecUi(false); setStatus(m || ("Pengenalan suara gagal: " + e.error), true);
      };
      r.onend = () => { if (listening && recog === r) { try { r.start(); } catch (e) { /* sudah berjalan */ } } };
      r.start();
      return true;
    } catch (e) { recog = null; return false; }
  }

  async function stopRec() {
    listening = false; clearInterval(watchdog);
    try { if (recog) { recog.onend = null; recog.stop(); } } catch (e) {}
    recog = null; setRecUi(false);
    if (App.recorder.state() === "recording") await App.recorder.stop();
    if ($("bc-status")) setStatus(sttUsed ? "Selesai mendengar. Periksa hasil di kolom bawah, lalu tekan Periksa Bacaan."
      : App.recorder.blob() ? "Rekaman tersimpan. Ketik bacaanmu di kolom bawah, lalu tekan Periksa Bacaan."
      : "Tidak ada suara terdeteksi. Coba lagi atau ketik manual.");
  }

  // Hentikan semuanya & buang rekaman (pindah halaman / ulang / selesai)
  function resetRec() {
    listening = false; starting = false; clearInterval(watchdog);
    try { if (recog) { recog.onend = null; recog.abort ? recog.abort() : recog.stop(); } } catch (e) {}
    recog = null; App.recorder.cancel(); sttOrig = ""; sttUsed = false;
  }

  // ================== PENILAIAN ==================
  async function bcPeriksa() {
    if (listening) { const hadStt = !!recog; await stopRec(); if (hadStt) await sleep(350); }   // beri waktu hasil dengar terakhir masuk
    syncTr();
    const b = bc(), tr = (b.tr || "").trim();
    if (!App.arab.tokens(tr).length) return alert("Belum ada bacaan. Rekam suara atau ketik bacaanmu dulu.");
    const acuan = b.kunci || b.gundul;
    const res = App.arab.evaluate(acuan, tr);
    const via = !sttUsed ? "ketik" : (tr === sttOrig.trim() ? "suara" : "suara (diedit)");

    let rec = null;
    if (isMhs()) {
      let recId = null;
      const blob = App.recorder.blob();
      if (blob) { try { recId = await App.fs.put(blob); } catch (e) { alert("Rekaman suara gagal disimpan; nilai tetap tersimpan."); } }
      rec = { id: App.nextId(App.db.baca), m: App.S.me, lat: b.lat.id || 0, judul: b.lat.judul, teks: b.gundul, kunci: b.kunci || "", tr, via,
        skor: res.skor, mode: res.mode, rinci: { kata: res.kata, irab: res.irab, tengah: res.tengah }, d: App.today(), w: App.timeNow(), rec: recId, ai: null };
      App.db.baca.push(rec); App.saveData();
    }
    App.recorder.cancel();
    b.hasil = { res, rec, via, acuan }; b.ai = null; b.step = "hasil";
    App.renderApp();
    if (App.AI_ENDPOINT) askAI(res, b, rec);
  }

  // Titik sambung AI (opsional, Tahap 2): server perantara yang memegang kunci API
  async function askAI(res, b, rec) {
    const box = () => $("bc-ai");
    if (box()) box().innerHTML = `<span style="color:var(--mu)">⏳ Meminta masukan AI…</span>`;
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 25000);
    try {
      const r = await fetch(App.AI_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, signal: ctrl.signal,
        body: JSON.stringify({ teks: b.gundul, kunci: b.kunci || null, transkrip: b.hasil.res.spoken.join(" "), mode_harakat: res.mode, skor_lokal: res.skor, catatan: res.feedback.slice(0, 8) }) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      const ai = { feedback: String(j.feedback || "").slice(0, 3000), tashkil: String(j.tashkil || "").slice(0, 1500), skor: typeof j.skor === "number" ? Math.max(0, Math.min(100, Math.round(j.skor))) : null };
      b.ai = ai; if (rec) { rec.ai = ai; App.saveData(); }
      if (box()) box().innerHTML = aiHtml(ai);
    } catch (e) {
      if (box()) box().innerHTML = `<span style="color:var(--mu)">Masukan AI tidak tersedia saat ini. Penilaian otomatis di atas tetap berlaku.</span>`;
    } finally { clearTimeout(t); }
  }
  const aiHtml = (ai) => `
    ${ai.tashkil ? `<div class="ar ar-box" style="font-size:26px;margin-bottom:8px">${E(ai.tashkil)}</div>` : ""}
    ${ai.feedback ? `<div style="white-space:pre-wrap;font-size:14px">${E(ai.feedback)}</div>` : ""}
    ${ai.skor !== null ? `<div style="font-size:12px;color:var(--mu);margin-top:6px">Skor menurut AI: <b>${ai.skor}</b></div>` : ""}`;

  // ================== TAMPILAN HASIL ==================
  const wEnc = (w) => encodeURIComponent(w).replace(/'/g, "%27");
  const wSpan = (raw, st) => `<span class="ar-w ${st}" onclick="kamusKata('${wEnc(raw)}')">${E(raw)}</span>`;

  function wordsView(res, kunci) {
    const spoken = res.spoken.map((w, j) => { const it = res.items.find((x) => x.j === j); return wSpan(w, it ? it.status : "extra"); }).join(" ");
    const key = res.items.map((it) => wSpan(it.key, it.status)).join(" ");
    return { spoken, key };
  }

  function legend() {
    return `<div style="font-size:11px;color:var(--mu);margin-top:6px;display:flex;gap:10px;flex-wrap:wrap">
      <span><span class="ar-w ok" style="font-size:11px;cursor:default">benar</span></span>
      <span><span class="ar-w mirip" style="font-size:11px;cursor:default">mirip</span></span>
      <span><span class="ar-w salah" style="font-size:11px;cursor:default">salah / terlewat</span></span>
      <span><span class="ar-w extra" style="font-size:11px;cursor:default">tambahan</span></span> • ketuk kata untuk melihat kamus</div>`;
  }

  function scoreCard(res) {
    const sub = (lbl, v) => v === null ? "" : `<div style="flex:1;min-width:90px"><div style="font-size:11px;color:var(--mu)">${lbl}</div><div style="font-weight:800">${v}%</div></div>`;
    return `
      <div class="card" style="text-align:center">
        <div style="font-size:12px;color:var(--mu);font-weight:700;text-transform:uppercase">Skor & Evaluasi</div>
        <div style="font-size:54px;font-weight:900;color:${scoreColor(res.skor)};line-height:1.1">${res.skor}<span style="font-size:20px;color:var(--mu)"> / 100</span></div>
        <div style="font-weight:700;margin-bottom:10px">${E(res.label)}</div>
        <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;border-top:1px solid var(--bd);padding-top:10px">
          ${sub("Ketepatan kata", res.kata)}${sub("I'rab (harakat akhir)", res.irab)}${sub("Shorof (harakat tengah)", res.tengah)}
        </div>
      </div>`;
  }

  function resultBody(res, kunci, ai, wantAiBox) {
    const w = wordsView(res, kunci);
    return `
      ${scoreCard(res)}
      <div class="card">
        <div class="card-title" style="font-size:14px">Bacaanmu (hasil dengar / ketikan)</div>
        <div class="ar ar-box" style="font-size:26px">${w.spoken || "<i>(kosong)</i>"}</div>
        <div class="card-title" style="font-size:14px;margin-top:14px">${kunci ? "Kunci bacaan (berharakat)" : "Teks"}</div>
        <div class="ar ar-box" style="font-size:26px">${w.key}</div>
        ${legend()}
      </div>
      <div class="card">
        <div class="card-title" style="font-size:14px">Masukan</div>
        <ul style="margin:0;padding-left:18px;font-size:14px;line-height:1.7">${res.feedback.map((f) => `<li>${E(f)}</li>`).join("")}</ul>
        <div style="font-size:11px;color:var(--mu);margin-top:8px">Koreksi otomatis berbasis aturan: menilai ketepatan kata${res.mode ? ", i'rab, dan harakat tengah" : ""}. Kata terakhir boleh dibaca waqaf.</div>
      </div>
      ${(wantAiBox && App.AI_ENDPOINT) || ai ? `<div class="card" style="border-left:4px solid var(--ac)"><div class="card-title" style="font-size:14px">🤖 Masukan AI</div><div id="bc-ai">${ai ? aiHtml(ai) : ""}</div></div>` : ""}`;
  }

  function renderHasil() {
    const b = bc(), h = b.hasil;
    if (!h) { b.step = "pilih"; return renderBaca(); }
    return `
      ${resultBody(h.res, h.acuan === b.kunci ? b.kunci : null, b.ai || (h.rec && h.rec.ai), true)}
      ${isMhs() ? "" : `<div class="card" style="font-size:12px;color:var(--mu)">Mode uji coba — hasil tidak disimpan.</div>`}
      <div class="row" style="margin-bottom:30px"><button class="btn" onclick="bcCobaLagi()">🔁 Coba Lagi</button><button class="btn g" onclick="bcKembali()">Selesai</button></div>`;
  }
  function bcCobaLagi() { const b = bc(); resetRec(); b.step = "baca"; b.tr = ""; b.hasil = null; App.renderApp(); }

  // ---------- Riwayat (mahasiswa) & hasil (staf) ----------
  function recCard(r, withName) {
    const nm = withName ? `<b>${E(App.getMhs(r.m).nama)}</b> • ` : "";
    return `
      <div class="card" style="margin:0 0 10px;padding:12px 16px">
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:center">
          <div style="min-width:0"><div>${nm}${E(r.judul)}</div>
            <div style="font-size:12px;color:var(--mu)">${r.d} ${r.w || ""} • ${E(r.via)}${r.mode ? " • berharakat" : ""}</div></div>
          <div style="text-align:right;white-space:nowrap"><div style="font-size:24px;font-weight:900;color:${scoreColor(r.skor)}">${r.skor}</div>
            <button class="btn g s" onclick="bcDetail(${r.id})">Detail</button>${r.rec ? ` <button class="btn g s" onclick="bcPutar('${r.rec}')">▶</button>` : ""}</div>
        </div>
      </div>`;
  }
  function renderRiwayat() {
    const list = App.db.baca.filter((x) => x.m == App.S.me).slice().reverse();
    if (!list.length) return `<div class="card" style="text-align:center;color:var(--mu);padding:30px">Belum ada riwayat latihan.</div>`;
    const avg = Math.round(list.reduce((a, x) => a + x.skor, 0) / list.length);
    return `<div style="font-size:13px;color:var(--mu);margin:0 4px 8px">${list.length} latihan • rata-rata <b>${avg}</b></div>` + list.map((r) => recCard(r, false)).join("");
  }
  function renderSemuaHasil() {
    const list = App.db.baca.slice().reverse();
    if (!list.length) return `<div class="card" style="text-align:center;color:var(--mu);padding:30px">Belum ada hasil dari mahasiswa.</div>`;
    return list.map((r) => recCard(r, true)).join("");
  }
  function bcDetail(id) { const b = bc(); b.detail = id; b.step = "detail"; App.renderApp(); }
  function renderDetail() {
    const b = bc(), r = App.db.baca.find((x) => x.id == b.detail);
    if (!r) { b.step = "pilih"; return renderBaca(); }
    const res = App.arab.evaluate(r.kunci || r.teks, r.tr);
    return `
      <div class="row" style="margin-bottom:10px;align-items:center"><button class="btn g s" onclick="bcTutupDetail()">← Kembali</button>
        <div style="flex:1"><b>${E(r.judul)}</b><div style="font-size:12px;color:var(--mu)">${isMhs() ? "" : E(App.getMhs(r.m).nama) + " • "}${r.d} ${r.w || ""} • ${E(r.via)}</div></div>
        ${r.rec ? `<button class="btn s" onclick="bcPutar('${r.rec}')">▶ Dengar</button>` : ""}</div>
      ${resultBody(res, r.kunci || null, r.ai, false)}`;
  }
  function bcTutupDetail() { const b = bc(); b.step = "pilih"; App.renderApp(); }

  async function bcPutar(id) {
    try {
      const blob = await App.fs.get(id); if (!blob) return alert("Rekaman tidak ditemukan di perangkat ini.");
      if (player) { player.pause(); URL.revokeObjectURL(player.src); }
      const a = (player = new Audio(URL.createObjectURL(blob)));
      a.onended = () => { URL.revokeObjectURL(a.src); if (player === a) player = null; };
      await a.play();
    } catch (e) { alert("Rekaman tidak bisa diputar di browser ini."); }
  }

  Object.assign(App, {
    renderBaca, bcTab, bcCount, bcGundulkan, bcBersih, bcMulaiLatihan, bcMulaiSendiri, bcForm, bcSimpanLatihan, bcHapusLatihan, bcEdit, bcFilter, bcSimpanSendiri, bcImporPaket,
    bcToggleRec, bcSaveRec, bcTrInput, bcFont, bcKembali, bcPeriksa, bcCobaLagi, bcDetail, bcTutupDetail, bcPutar
  });
})(window.SiAkad);
