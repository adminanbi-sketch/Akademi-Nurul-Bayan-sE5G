// js/views/arbain.js - Hadits Arba'in (An-Nawawi + tambahan Ibnu Rajab): rujukan terjemah Indonesia dari data/arbain.json
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  const PAGE = 12, PREVIEW = 260;
  let data = null, loading = false, q = "", shown = PAGE, bagian = "", openNo = null;
  // Teks Arab: data/arbain-arab.json ([{no, arab}]) ikut dimuat otomatis bersama data terjemah (tanpa tombol muat)
  let arab = {};
  async function muat() {
    if (data || loading) return;
    loading = true;
    try { const r = await fetch("data/arbain.json"); data = r.ok ? await r.json() : []; } catch (e) { data = []; }
    try {
      const r = await fetch("data/arbain-arab.json");
      if (r.ok) (await r.json()).forEach((h) => { if (h && h.no && h.arab) arab[h.no] = String(h.arab).trim(); });
    } catch (e) {}
    loading = false;
    if (App.S.v === "arb") App.renderApp();
  }
  const bisaLatih = () => App.S.role !== "dosen";          // menu Latihan Baca hanya untuk admin & mahasiswa

  function render() {
    muat();
    if (!data) return `<div class="card">Memuat hadits…</div>`;
    if (!data.length) return `<div class="card">Data hadits tidak bisa dimuat (data/arbain.json). Buka aplikasi lewat server.</div>`;
    const kata = q.trim().toLowerCase();
    const list = data.filter((h) => (!bagian || h.bagian === bagian) && (!kata || String(h.no) === kata || (arab[h.no] || "").includes(q.trim()) || h.teks.toLowerCase().includes(kata) || (h.riwayat || "").toLowerCase().includes(kata)));
    return `
      <input id="arb-q" placeholder="🔍 Cari nomor, kata, atau perawi…" value="${E(q)}" oninput="arbCari(this.value)" style="width:100%;margin:0 0 10px">
      ${list.slice(0, shown).map(kartu).join("") || `<div class="card" style="color:var(--mu)">Tidak ada hadits yang cocok.</div>`}
      ${list.length > shown ? `<div style="text-align:center;margin:10px"><button class="btn g" onclick="arbLagi()">Tampilkan lebih banyak (${list.length - shown})</button></div>` : ""}`;
  }

  function kartu(h) {
    const buka = openNo === h.no || h.teks.length <= PREVIEW;
    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap">
          <b>Hadits ke-${h.no}</b><span class="tag">${E(h.bagian)}</span>
        </div>
        ${arab[h.no] ? `<div class="ar" dir="rtl" lang="ar" style="text-align:right;font-size:22px;line-height:2.1;white-space:pre-line;margin:8px 0;padding:10px;background:var(--bg);border-radius:10px">${E(arab[h.no])}</div>` : ""}
        <p style="margin:8px 0;line-height:1.7">${E(buka ? h.teks : h.teks.slice(0, PREVIEW).replace(/\s+\S*$/, "") + "…")}</p>
        ${h.riwayat ? `<div style="font-size:12px;color:var(--mu)">📖 ${E(h.riwayat)}</div>` : ""}
        <div class="row" style="flex-wrap:wrap;margin-top:8px">
          ${h.teks.length > PREVIEW ? `<button class="btn g s" onclick="arbBuka(${h.no})">${openNo === h.no ? "Ringkas" : "Baca selengkapnya"}</button>` : ""}
          <button class="btn g s" onclick="arbSalin(${h.no})">📋 Salin</button>
          ${bisaLatih() ? `<button class="btn s" onclick="arbLatih(${h.no})">✍️ Jadikan latihan baca</button>` : ""}
        </div>
      </div>`;
  }

  function fokusCari() { const i = document.getElementById("arb-q"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  function arbCari(v) { q = v; shown = PAGE; App.renderApp(); fokusCari(); }
  function arbBagian(i) { bagian = i === "" ? "" : [...new Set(data.map((h) => h.bagian))][i]; shown = PAGE; App.renderApp(); }
  function arbLagi() { shown += PAGE; App.renderApp(); }
  function arbBuka(no) { openNo = openNo === no ? null : no; App.renderApp(); }
  const teksSalin = (h) => `Hadits ke-${h.no}\n${arab[h.no] ? arab[h.no] + "\n" : ""}${h.teks}${h.riwayat ? "\n(" + h.riwayat + ")" : ""}`;
  function arbSalin(no) {
    const h = data.find((x) => x.no === no); if (!h) return;
    const tt = teksSalin(h), ask = () => prompt("Salin teks ini:", tt);
    try { navigator.clipboard.writeText(tt).then(() => alert("Hadits ke-" + no + " disalin."), ask); } catch (e) { ask(); }
  }
  // Kirim judul, referensi & terjemah ke kotak "Tempel Teks Sendiri" di Latihan Baca
  function arbLatih(no) {
    const h = data.find((x) => x.no === no); if (!h) return;
    App.S.bcPrefill = { teks: arab[no] || "", judul: "Hadits ke-" + no + " (Arba'in)", kat: "Hadis", ref: "Hadits Arba'in ke-" + no + (h.riwayat ? " • " + h.riwayat.split(/[,;]/)[0] : ""), arti: h.teks };
    App.S.bc = Object.assign(App.S.bc || {}, { tab: "latih", step: "pilih", form: null });
    App.go("bac");
    setTimeout(() => { const t = document.getElementById("bc-own"); if (t) { t.scrollIntoView({ behavior: "smooth", block: "center" }); t.focus(); } }, 150);
  }

  Object.assign(App, { renderArbain: render, arbCari, arbBagian, arbLagi, arbBuka, arbSalin, arbLatih });
})(window.SiAkad);
