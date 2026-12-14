// js/core/recorder.js - Perekam suara bersama (Setoran Tilawah & Latihan Baca)
// Status rekaman hidup di modul ini, bukan di tampilan: render ulang halaman tidak lagi memutus rekaman.
window.SiAkad = window.SiAkad || {};

(function(App) {
  const MAX_SEC = 300;                       // batas 5 menit per rekaman
  const MIN_BYTES = 800;                     // di bawah ini dianggap rekaman kosong
  const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

  let mr = null, stream = null, blob = null, url = "", cur = null;
  let t0 = 0, timer = null, owner = "", done = null;
  let ac = null, raf = 0, peak = 0, lastDur = 0, quiet = false;   // meter level suara + durasi + tanda "senyap"

  const pickType = () => (window.MediaRecorder && MediaRecorder.isTypeSupported && TYPES.find((t) => MediaRecorder.isTypeSupported(t))) || "";
  const supported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
  const secureOk = () => window.isSecureContext || location.protocol === "file:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const state = () => (mr && mr.state === "recording" ? "recording" : blob ? "ready" : "idle");
  const secs = () => (t0 ? Math.min(MAX_SEC, Math.round((Date.now() - t0) / 1000)) : 0);
  const fmt = (s) => String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");

  function errText(e) {
    const n = e && e.name;
    if (n === "NotAllowedError" || n === "SecurityError") return "Izin mikrofon ditolak. Izinkan mikrofon pada pengaturan situs (ikon gembok di address bar), lalu coba lagi.";
    if (n === "NotFoundError" || n === "OverconstrainedError") return "Mikrofon tidak ditemukan di perangkat ini.";
    if (n === "NotReadableError" || n === "AbortError") return "Mikrofon sedang dipakai aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.";
    return "Mikrofon tidak dapat diakses (" + (n || "error") + ").";
  }
  const inApp = () => /FBAN|FBAV|Instagram|Line\/|MicroMessenger|WhatsApp|; wv\)/i.test(navigator.userAgent);
  const framed = () => { try { return window.top !== window.self; } catch (e) { return true; } };
  function hint() {
    if (framed()) return "Halaman ini terbuka di dalam bingkai/pratinjau sehingga mikrofon diblokir. Buka di browser Chrome, atau pakai “Unggah audio”.";
    if (inApp()) return "Anda membuka lewat browser di dalam aplikasi (pratinjau Acode, WhatsApp, Instagram, dll). Browser seperti ini memblokir mikrofon. Buka di Chrome, atau pakai “Unggah audio”.";
    if (!supported() || !secureOk()) return "Mikrofon langsung tidak tersedia di sini (butuh HTTPS atau localhost). Buka lewat Chrome, atau pakai “Unggah audio”.";
    return "";
  }
  function openChrome() {
    const u = location.href.replace(/#.*$/, "");
    if (/android/i.test(navigator.userAgent) && /^https?:/.test(u)) location.href = "intent://" + u.replace(/^https?:\/\//, "") + "#Intent;scheme=" + location.protocol.replace(":", "") + ";package=com.android.chrome;end";
    else window.open(u, "_blank", "noopener");
  }
  function copyLink() {
    const u = location.href.replace(/#.*$/, "");
    const ask = () => prompt("Salin tautan ini, lalu tempel di Chrome:", u);
    try { navigator.clipboard.writeText(u).then(() => alert("Tautan disalin. Buka Chrome, lalu tempel di kolom alamat."), ask); } catch (e) { ask(); }
  }
  // Banner + tombol bantuan (dipakai Setoran Tilawah & Latihan Baca)
  function banner() {
    const h = hint(); if (!h) return "";
    return `<div class="rec-warn">⚠️ ${h}<div class="row" style="margin-top:6px"><button class="btn s" onclick="recOpenChrome()">🌐 Buka di Chrome</button><button class="btn g s" onclick="recCopyLink()">📋 Salin tautan</button></div></div>`;
  }
  const envHtml = () => `<div class="rec-env">${banner()}<label class="btn g s rec-up">📎 Unggah audio<input type="file" accept="audio/*" capture hidden onchange="recFile(this)"></label><span id="rec-upinfo" class="rec-hint">${blob && !t0 ? "✅ Audio siap dilampirkan" : "Rekam lewat perekam HP, lalu pilih filenya."}</span></div>`;

  function freeStream() {
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    clearInterval(timer); timer = null;
    cancelAnimationFrame(raf); raf = 0;
    if (ac) { try { ac.close(); } catch (e) {} ac = null; }
  }

  // Meter level: pengguna melihat langsung bahwa mikrofon menangkap suara
  function meter(s) {
    peak = 0;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ac = new AC(); if (ac.state === "suspended") ac.resume();
      const an = ac.createAnalyser(); an.fftSize = 512; ac.createMediaStreamSource(s).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let m = 0; for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i] - 128) / 128);
        peak = Math.max(peak, m);
        const el = document.getElementById("rec-lvl-i"); if (el) el.style.width = Math.min(100, Math.round(m * 220)) + "%";
        raf = requestAnimationFrame(tick);
      };
      tick();
    } catch (e) { ac = null; }
  }

  // Rekaman WebM dari Chrome/Firefox tidak membawa durasi (terbaca "tak hingga"): pemutar tidak bisa digeser.
  // Trik: lompat ke akhir agar browser menghitung durasi sebenarnya, lalu kembali ke awal.
  function fixAudio(a) {
    if (!a) return;
    const fix = () => {
      if (a.duration !== Infinity && !isNaN(a.duration)) return;
      const back = () => { a.removeEventListener("timeupdate", back); a.currentTime = 0; };
      a.addEventListener("timeupdate", back); a.currentTime = 1e101;
    };
    if (a.readyState >= 1) fix(); else a.addEventListener("loadedmetadata", fix, { once: true });
  }
  function freeUrl() { if (url) { URL.revokeObjectURL(url); url = ""; } }

  // Perbarui widget bila sedang tampil (hanya bagian yang perlu, tanpa render ulang halaman)
  function paint(onlyTime) {
    const t = document.getElementById("rec-time");
    if (onlyTime) { if (t) t.textContent = fmt(secs()); return; }
    const box = document.getElementById("recbox");
    if (box) { box.innerHTML = inner(); fixAudio(box.querySelector("audio")); }
  }

  async function start(who) {
    cancel();
    if (!supported()) throw new Error("Browser ini belum mendukung perekaman suara. Gunakan Chrome, Edge, Firefox, atau Safari versi terbaru.");
    if (!secureOk()) throw new Error("Mikrofon hanya bisa dipakai lewat HTTPS (atau localhost). Pakai tombol “Unggah audio” sebagai gantinya.");
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { throw new Error(errText(e) + (hint() ? "\n\n" + hint() : "")); }

    quiet = false; meter(stream);
    const type = pickType();
    try { mr = type ? new MediaRecorder(stream, { mimeType: type }) : new MediaRecorder(stream); }
    catch (e) { freeStream(); mr = null; throw new Error("Perekam suara gagal dibuat di browser ini."); }

    const r = mr, sess = { chunks: [], discard: false }; cur = sess; owner = who || "";
    done = new Promise((res) => {
      r.ondataavailable = (e) => { if (e.data && e.data.size) sess.chunks.push(e.data); };
      r.onerror = () => { if (cur === sess) freeStream(); };
      r.onstop = () => {
        if (cur !== sess || sess.discard) { res(null); return; }   // sesi lama / dibuang
        lastDur = secs(); quiet = peak < 0.02;
        freeStream();
        const b = sess.chunks.length ? new Blob(sess.chunks, { type: r.mimeType || type || "audio/webm" }) : null;
        blob = b && b.size >= MIN_BYTES ? b : null;
        t0 = 0; mr = null; paint(); res(blob);
      };
    });
    freeUrl(); blob = null;
    r.start(1000);                               // potongan per detik: aman bila berhenti mendadak
    t0 = Date.now();
    timer = setInterval(() => { if (secs() >= MAX_SEC) stop(); else paint(true); }, 500);
    paint();
  }

  // Berhenti & kembalikan Blob (atau null). Aman dipanggil berkali-kali.
  function stop() {
    if (mr && mr.state === "recording") { try { mr.stop(); } catch (e) { freeStream(); } }
    return done || Promise.resolve(blob);
  }

  // Buang rekaman (dan hentikan bila sedang berjalan)
  function cancel() {
    if (cur) cur.discard = true;
    if (mr && mr.state === "recording") { try { mr.stop(); } catch (e) {} }
    freeStream(); mr = null; cur = null; blob = null; t0 = 0; owner = ""; done = null; lastDur = 0; quiet = false; freeUrl(); paint();
  }

  // Panggil dari renderApp: rekaman milik halaman lain dihentikan saat pengguna berpindah menu
  function release(view) { if (owner && owner !== view && state() !== "idle") cancel(); }

  function blobUrl() { if (blob && !url) url = URL.createObjectURL(blob); return url; }

  // ---------- Widget siap pakai (dipakai Setoran Tilawah) ----------
  const MIC = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>`;
  function inner() {
    const st = state();
    if (st === "recording") return `
      <span class="rec-dot"></span><b id="rec-time" class="rec-time">${fmt(secs())}</b>
      <span class="rec-lvl" title="Level suara"><i id="rec-lvl-i"></i></span>
      <button class="btn d" onclick="recToggle()">⏹ Berhenti</button>`;
    if (st === "ready") return `
      <audio controls preload="metadata" src="${blobUrl()}"></audio>
      <button class="btn g s" onclick="recToggle()">${MIC} Rekam ulang</button>
      <button class="btn d s" onclick="recDiscard()">Hapus</button>
      ${quiet ? `<div class="rec-warn">⚠️ Suara hampir tidak terdengar. Periksa mikrofon/volume, lalu rekam ulang.</div>` : ""}`;
    return `<button class="btn g" onclick="recToggle()">${MIC} Mulai rekam</button>
      <label class="btn g s rec-up">📎 Unggah audio<input type="file" accept="audio/*" capture hidden onchange="recFile(this)"></label>
      <span class="rec-hint">${supported() && secureOk() ? "Maksimal 5 menit" : "Perekaman langsung tidak tersedia di sini — gunakan Unggah audio."}</span>
      ${banner()}`;
  }
  const widget = () => `<div id="recbox" class="recbox">${inner()}</div>`;

  async function recToggle() {
    if (state() === "recording") { await stop(); return; }
    try { await start(App.S.v); } catch (e) { alert(e.message); paint(); }
  }
  function recDiscard() { cancel(); }
  // Jalur cadangan: pilih/rekam audio lewat aplikasi perekam bawaan HP atau file dari perangkat
  function recFile(el) {
    const f = el.files && el.files[0]; el.value = "";
    if (!f) return;
    if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|wav|ogg|opus|webm|amr|3gp)$/i.test(f.name)) return alert("Pilih file audio (mp3, m4a, wav, ogg, webm).");
    if (f.size < MIN_BYTES) return alert("File audio kosong atau terlalu kecil.");
    if (f.size > 25 * 1048576) return alert("File audio terlalu besar (maksimal 25 MB).");
    cancel(); blob = f; done = null; lastDur = 0; quiet = false; owner = App.S.v; paint();
    const info = document.getElementById("rec-upinfo"); if (info) info.textContent = "✅ " + f.name + " (" + Math.max(1, Math.round(f.size / 1024)) + " KB) siap dilampirkan";
  }

  App.recorder = { supported, state, start, stop, cancel, release, widget, secs, fmt, fixAudio, envHtml, banner, hint, dur: () => lastDur, blob: () => blob, take: () => { const b = blob; blob = null; freeUrl(); done = null; paint(); return b; }, errText };
  Object.assign(App, { recToggle, recDiscard, recFile, recOpenChrome: openChrome, recCopyLink: copyLink });
})(window.SiAkad);
