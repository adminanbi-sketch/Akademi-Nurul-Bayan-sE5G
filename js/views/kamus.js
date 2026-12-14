// js/views/kamus.js - Kamus Mufradat (ringkas): cari, tambah, impor, hafalan, dan popup kata dari Latihan Baca
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  const $ = (id) => document.getElementById(id);
  const isStaff = () => App.S.role !== "mahasiswa";
  const JENIS = { isim: "Isim", "fi'il": "Fi'il", harf: "Harf", lainnya: "Lainnya" };
  const PAGE = 40;                                   // daftar dimuat bertahap agar tetap ringan

  // Dataset siap pakai (data/kamus.json + hasil impor JSON/CSV di IndexedDB). Tidak ikut localStorage agar muat puluhan ribu kata.
  let ds = [], dsExact = new Set();
  const IMP_ID = "kamus-dataset-impor";
  const visible = () => {
    const mine = App.db.kamus.filter((x) => (x.u === "umum" && !dsExact.has(String(x.ar).trim())) || x.u === App.userKey());
    return ds.length ? ds.concat(mine) : mine;
  };
  const byId = (id) => visible().find((k) => k.id == id);
  const hafalSet = () => new Set(App.db.hafal[App.userKey()] || []);
  const canEdit = (x) => !x.ds && (x.u === "umum" ? isStaff() : x.u === App.userKey());
  const strip = (w) => App.arab.norm(w);
  const noAl = (n) => (n.length > 3 && n.startsWith("ال") ? n.slice(2) : n);
  const cache = new WeakMap();                       // kunci cari per kata (tidak ikut tersimpan)
  const key = (x) => { let k = cache.get(x); if (k === undefined || k.ar !== x.ar) { k = { ar: x.ar, n: noAl(strip(x.ar)) }; cache.set(x, k); } return k.n; };
  const setOpt = (o, k, v) => { if (v) o[k] = v; else delete o[k]; };   // field kosong tidak disimpan

  // ---------- Parser dataset: JSON (array objek / array array / peta kata->arti) atau CSV/TSV ----------
  const ALIAS = {
    ar: ["ar", "arab", "arabic", "kata", "kata arab", "kalimat", "word", "lemma", "mufradat", "mufrodat", "عربي", "كلمة", "الكلمة"],
    arti: ["arti", "indonesia", "indo", "makna", "meaning", "translation", "terjemah", "terjemahan", "id", "indonesian", "bahasa indonesia", "definisi"],
    jenis: ["jenis", "type", "pos", "kelas", "kategori", "jenis kata", "kelas kata", "part of speech"],
    akar: ["akar", "root", "jidzr", "jadzr", "akar kata"],
    contoh: ["contoh", "example", "contoh kalimat", "sample"]
  };
  const nk = (k) => String(k).toLowerCase().replace(/[_\-]+/g, " ").trim();
  const pick = (o, f) => { for (const k of Object.keys(o)) if (ALIAS[f].includes(nk(k))) return String(o[k] == null ? "" : o[k]).trim(); return ""; };
  const JN = (j) => {
    j = String(j || "").toLowerCase().replace(/[’`]/g, "'").trim();
    if (/^(isim|ism|noun|n|اسم|adj|adjective|sifat|pronoun|nomina|kata benda)$/.test(j)) return "isim";
    if (/^(fi'?il|fi'l|fiil|verb|v|فعل|kata kerja)$/.test(j)) return "fi'il";
    if (/^(harf|particle|prep|preposition|conj|حرف|kata sambung|partikel)$/.test(j)) return "harf";
    return JENIS[j] ? j : "lainnya";
  };
  function csvRows(t) {
    t = t.replace(/^\uFEFF/, "");
    const first = t.split(/\r?\n/, 1)[0];
    const d = [";", "\t", "|", ","].map((c) => [c, first.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === d) { row.push(cell.trim()); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
    return rows;
  }
  // Mengembalikan { list: [{ar, arti, jenis, akar?, contoh?}], total }
  function parseData(text) {
    text = String(text || "").trim(); if (!text) return { list: [], total: 0 };
    let rows = null;
    if (/^[\[{]/.test(text)) {
      try {
        let d = JSON.parse(text);
        if (!Array.isArray(d)) d = d.data || d.words || d.kamus || d.entries || d.items || Object.entries(d).map(([k, v]) => (typeof v === "string" ? { ar: k, arti: v } : Object.assign({ ar: k }, v)));
        rows = d;
      } catch (e) { rows = null; }
    }
    if (!rows) rows = csvRows(text);
    let objs;
    if (rows.length && Array.isArray(rows[0])) {
      const head = !rows[0].some((c) => App.arab.arabicCount(c));
      const cols = head ? rows[0].map(nk) : ["ar", "arti", "jenis", "akar", "contoh"];
      objs = (head ? rows.slice(1) : rows).map((r) => { const o = {}; cols.forEach((c, i) => { o[c] = r[i]; }); return o; });
    } else objs = rows.filter((r) => r && typeof r === "object");
    const list = [];
    objs.forEach((o) => {
      const ar = pick(o, "ar"), arti = pick(o, "arti");
      if (!App.arab.arabicCount(ar) || !arti) return;
      const e = { ar, arti, jenis: JN(pick(o, "jenis")) }, ak = pick(o, "akar"), ct = pick(o, "contoh");
      if (ak) e.akar = ak; if (ct) e.contoh = ct;
      list.push(e);
    });
    return { list, total: objs.length };
  }
  const hashId = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return 1e9 + ((h >>> 0) % 9e8); };
  const dsKey = (e) => e.ar.trim() + "|" + e.arti.trim().toLowerCase();
  function setDataset(list) {
    const seen = new Set(); ds = []; dsExact = new Set();
    list.forEach((e) => {
      const k = dsKey(e); if (seen.has(k)) return; seen.add(k);
      const x = Object.assign({ id: hashId(k), u: "umum", ds: 1 }, e);   // id stabil dari isi kata -> tanda "hafal" tetap valid
      ds.push(x); dsExact.add(e.ar.trim());
    });
  }
  async function muatDataset() {
    let all = [];
    try { const r = await fetch("data/kamus.json", { cache: "no-cache" }); if (r.ok) all = all.concat(parseData(await r.text()).list); } catch (e) {}
    try { const b = await App.fs.get(IMP_ID); if (b) all = all.concat(parseData(await b.text()).list); } catch (e) {}
    setDataset(all);
    if (App.S && App.S.logged && App.S.v === "kms" && !App.S.kform) paint();
  }

  function matches(q) {
    q = String(q || "").trim();
    const all = visible(); if (!q) return all;
    if (App.arab.arabicCount(q)) { const n = noAl(strip(q)); return all.filter((x) => key(x).includes(n)); }
    const l = q.toLowerCase();
    return all.filter((x) => (x.arti || "").toLowerCase().includes(l) || (x.akar || "").includes(q));
  }

  // Cari kata dari teks bacaan: bentuk asli, tanpa "al-", dan tanpa awalan satu huruf (و ف ب ل ك)
  function lookup(wordRaw) {
    const n = strip(wordRaw); if (!n) return [];
    const cand = new Set([n, noAl(n)]);
    if (n.length > 3 && "وفبلك".includes(n[0])) { cand.add(n.slice(1)); cand.add(noAl(n.slice(1))); }
    return visible().filter((x) => cand.has(strip(x.ar)) || cand.has(key(x)));
  }

  // ---------- Daftar ----------
  function detailHtml(x) {
    return `
      <div class="kms-detail">
        <div class="kms-chips">
          <span class="tag">${E(JENIS[x.jenis] || "-")}</span>
          ${x.akar ? `<span class="tag ar">${E(x.akar)}</span>` : ""}
          ${x.u !== "umum" ? `<span class="tag green">pribadi</span>` : ""}
        </div>
        ${x.contoh ? `<div class="ar kms-contoh">${E(x.contoh)}</div>` : ""}
        ${canEdit(x) ? `<div class="row"><button class="btn g s" onclick="kmsForm('edit',${x.id})">Ubah</button><button class="btn d s" onclick="kmsHapus(${x.id})">Hapus</button></div>` : ""}
      </div>`;
  }

  function rowHtml(x, hs) {
    const on = hs.has(x.id), open = App.S.kopen == x.id;
    return `
      <div class="kms-item ${open ? "open" : ""}">
        <div class="kms-row" onclick="kmsBuka(${x.id})">
          <button class="kms-star ${on ? "on" : ""}" title="Tandai hafal" onclick="event.stopPropagation();kmsHafal(${x.id})">${on ? "★" : "☆"}</button>
          <div class="kms-arti">${E(x.arti)}<small>${E(JENIS[x.jenis] || "")}</small></div>
          <div class="kms-ar ar">${E(x.ar)}</div>
        </div>
        ${open ? detailHtml(x) : ""}
      </div>`;
  }

  function listHtml() {
    const list = matches(App.S.kq), hs = hafalSet(), lim = App.S.klim || PAGE;
    if (!list.length) return `<div class="empty">Kata tidak ditemukan.<br><small>Tambahkan lewat tombol “+ Kata”.</small></div>`;
    const hafal = list.filter((x) => hs.has(x.id)).length;
    return `<div class="kms-count">${list.length} kata • ${hafal} hafal</div>
      <div class="kms-list">${list.slice(0, lim).map((x) => rowHtml(x, hs)).join("")}</div>
      ${list.length > lim ? `<button class="btn g s kms-more" onclick="kmsMore()">Tampilkan lebih banyak (${list.length - lim})</button>` : ""}`;
  }
  const paint = () => { const el = $("kms-list"); if (el) el.innerHTML = listHtml(); };

  function renderKamus() {
    if (App.S.kfc) return renderFlash();
    const f = App.S.kform;
    return `
      <div class="kms-bar">
        <input id="kms-q" type="search" placeholder="Cari: كتاب / buku" value="${E(App.S.kq || "")}" oninput="kmsCari(this.value)" autocomplete="off">
        <button class="btn s" onclick="kmsForm('add')">+ Kata</button>
        <button class="btn g s" onclick="kmsMulaiFlash()">Hafalan</button>
        ${isStaff() ? `<button class="btn g s" onclick="kmsForm('import')">Impor</button>` : ""}
      </div>
      ${f ? (f.mode === "import" ? importForm() : entryForm(f)) : ""}
      <div id="kms-list">${listHtml()}</div>`;
  }

  function kmsCari(v) { App.S.kq = v; App.S.klim = PAGE; App.S.kopen = null; paint(); }
  function kmsBuka(id) { App.S.kopen = App.S.kopen == id ? null : id; paint(); }
  function kmsMore() { App.S.klim = (App.S.klim || PAGE) + PAGE; paint(); }

  // ---------- Form ----------
  function entryForm(f) {
    const x = f.id ? App.db.kamus.find((k) => k.id == f.id) || {} : {};
    return `
      <div class="card kms-form">
        <b>${f.id ? "Ubah kata" : "Tambah kata"} <small>${isStaff() ? "(untuk semua pengguna)" : "(pribadi)"}</small></b>
        <label>Kata Arab (disarankan berharakat)</label><input id="km-ar" class="ar kms-in-ar" value="${E(x.ar || "")}">
        <label>Arti (Indonesia)</label><input id="km-arti" value="${E(x.arti || "")}">
        <div class="grid">
          <div><label>Jenis kata</label><select id="km-jenis">${Object.entries(JENIS).map(([k, v]) => `<option value="${k}" ${x.jenis === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
          <div><label>Akar kata (opsional)</label><input id="km-akar" class="ar" placeholder="ك-ت-ب" value="${E(x.akar || "")}"></div>
        </div>
        <label>Contoh kalimat (opsional)</label><input id="km-contoh" class="ar" value="${E(x.contoh || "")}">
        <div class="row"><button class="btn" onclick="kmsSimpan(${f.id || 0})">Simpan</button><button class="btn g" onclick="kmsTutupForm()">Batal</button></div>
      </div>`;
  }

  function importForm() {
    return `
      <div class="card kms-form">
        <b>Impor dataset <small>(untuk semua pengguna)</small></b>
        <p class="hint">Pilih file <b>JSON</b> atau <b>CSV</b> siap pakai. Kolom yang dikenali: <code>ar, arti, jenis, akar, contoh</code> (nama lain seperti <code>arabic, meaning, indonesia, pos, root</code> juga dikenali). Tanpa judul kolom, urutannya ar, arti, jenis, akar. Kata yang sudah ada dilewati.</p>
        <input type="file" id="km-file" accept=".json,.csv,.tsv,.txt,application/json,text/csv">
        <input id="km-url" type="url" placeholder="atau tempel tautan file JSON/CSV (https://…)" style="margin-top:6px">
        <details style="margin-top:8px"><summary class="hint">atau tempel teks (satu kata per baris, dipisah |)</summary>
          <textarea id="km-imp" rows="5" class="ar kms-in-ar" placeholder="كَتَبَ | menulis | fi'il | ك-ت-ب"></textarea></details>
        <div class="row" style="margin-top:8px"><button class="btn" onclick="kmsImpor()">Impor</button><button class="btn g" onclick="kmsTutupForm()">Batal</button></div>
        <div class="kms-ds">
          <span class="hint">${ds.length} kata dalam dataset</span>
          <button class="btn g s" onclick="kmsEkspor('json')">Ekspor JSON</button>
          <button class="btn g s" onclick="kmsEkspor('csv')">Ekspor CSV</button>
          <button class="btn d s" onclick="kmsHapusImpor()">Hapus dataset impor</button>
        </div>
      </div>`;
  }

  function kmsForm(mode, id) { App.S.kform = { mode, id: id || 0 }; App.renderApp(); }
  function kmsTutupForm() { App.S.kform = null; App.renderApp(); }

  const dupe = (ar, u, exceptId) => App.db.kamus.some((x) => x.u === u && x.id != exceptId && strip(x.ar) === strip(ar)) || (!exceptId && ds.some((x) => strip(x.ar) === strip(ar)));
  const scopeU = () => (isStaff() ? "umum" : App.userKey());
  const jenisOk = (j) => (JENIS[j] ? j : "lainnya");

  function kmsSimpan(id) {
    const v = (i) => $(i).value.trim();
    const ar = v("km-ar"), arti = v("km-arti");
    if (!App.arab.arabicCount(ar)) return alert("Isi kata Arab terlebih dahulu.");
    if (!arti) return alert("Arti wajib diisi.");
    let x;
    if (id) {
      x = App.db.kamus.find((k) => k.id == id);
      if (!x || !canEdit(x)) return alert("Tidak berwenang.");
      if (dupe(ar, x.u, id)) return alert("Kata ini sudah ada di kamus.");
    } else {
      if (dupe(ar, scopeU(), 0)) return alert("Kata ini sudah ada di kamus.");
      x = { id: App.nextId(App.db.kamus), u: scopeU() }; App.db.kamus.push(x);
    }
    Object.assign(x, { ar, arti, jenis: jenisOk(v("km-jenis")) });
    setOpt(x, "akar", v("km-akar")); setOpt(x, "contoh", v("km-contoh"));
    App.saveData(); App.S.kform = null; App.renderApp();
  }

  function kmsHapus(id) {
    const x = App.db.kamus.find((k) => k.id == id);
    if (!x || !canEdit(x) || !confirm("Hapus kata ini dari kamus?")) return;
    App.db.kamus = App.db.kamus.filter((k) => k.id != id);
    Object.keys(App.db.hafal).forEach((u) => { App.db.hafal[u] = App.db.hafal[u].filter((i) => i != id); });
    App.S.kopen = null; App.saveData(); App.renderApp();
  }

  async function kmsImpor() {
    if (!isStaff()) return;
    const f = $("km-file") && $("km-file").files[0], url = $("km-url") ? $("km-url").value.trim() : "";
    let text = "";
    try {
      if (f) text = await f.text();
      else if (url) {
        const r = await fetch(url); if (!r.ok) throw new Error("HTTP " + r.status);
        text = await r.text();
      } else text = $("km-imp") ? $("km-imp").value : "";
    } catch (e) { return alert(url && !f ? "Tautan tidak bisa dimuat (periksa alamat/internet; sebagian situs memblokir akses dari browser). Unduh filenya lalu pilih lewat tombol file." : "File tidak bisa dibaca."); }
    const { list, total } = parseData(text);
    if (!list.length) {
      let cols = "";
      try { const d = JSON.parse(text); const r0 = Array.isArray(d) ? d[0] : (d.data || d.words || d.items || [])[0]; cols = Array.isArray(r0) ? "(array tanpa judul kolom)" : Object.keys(r0 || {}).join(", "); }
      catch (e) { cols = (text.split(/\r?\n/, 1)[0] || "").slice(0, 120); }
      return alert("Tidak ada baris valid: butuh kolom kata Arab dan arti.\nKolom yang terdeteksi: " + (cols || "-") + "\nNama kolom yang dikenali: ar/arab/arabic/kata dan arti/indonesia/meaning/makna.");
    }
    let old = [];
    try { const b = await App.fs.get(IMP_ID); if (b) old = parseData(await b.text()).list; } catch (e) {}
    const have = new Set(ds.map(dsKey)), add = [];
    list.forEach((e) => { const k = dsKey(e); if (!have.has(k)) { have.add(k); add.push(e); } });
    if (add.length) {
      try { await App.fs.putAs(IMP_ID, new Blob([JSON.stringify(old.concat(add))], { type: "application/json" })); }
      catch (e) { return alert("Dataset gagal disimpan di browser ini."); }
    }
    await muatDataset();
    alert(`${add.length} kata baru ditambahkan, ${list.length - add.length} sudah ada, ${total - list.length} baris tidak valid.`);
    App.S.kform = null; App.renderApp();
  }
  async function kmsHapusImpor() {
    if (!isStaff() || !confirm("Hapus semua kata hasil impor? (dataset bawaan data/kamus.json tetap ada)")) return;
    try { await App.fs.del(IMP_ID); } catch (e) {}
    await muatDataset(); App.renderApp();
  }
  function kmsEkspor(fmt) {
    const rows = visible().filter((x) => x.u === "umum");
    if (fmt === "csv") App.downloadCsv("kamus-mufradat.csv", ["ar", "arti", "jenis", "akar", "contoh"], rows.map((x) => [x.ar, x.arti, x.jenis || "", x.akar || "", x.contoh || ""]));
    else App.saveBlobAs(new Blob([JSON.stringify(rows.map((x) => { const o = { ar: x.ar, arti: x.arti, jenis: x.jenis }; if (x.akar) o.akar = x.akar; if (x.contoh) o.contoh = x.contoh; return o; }), null, 1)], { type: "application/json" }), "kamus-mufradat.json");
  }

  function kmsHafal(id) {
    const k = App.userKey(), arr = App.db.hafal[k] || (App.db.hafal[k] = []);
    const i = arr.indexOf(id); if (i >= 0) arr.splice(i, 1); else arr.push(id);
    App.saveData(); paint();
  }

  // ---------- Latihan hafalan (kartu) ----------
  function kmsMulaiFlash() {
    const hs = hafalSet(); let deck = visible().filter((x) => !hs.has(x.id));
    if (!deck.length) deck = visible();
    if (!deck.length) return alert("Kamus masih kosong.");
    const ids = deck.map((x) => x.id).sort(() => Math.random() - 0.5);
    App.S.kfc = { ids, i: 0, show: false, hafal: 0, ulang: 0 };
    App.renderApp();
  }
  function renderFlash() {
    const z = App.S.kfc;
    if (z.i >= z.ids.length) return `
      <div class="card flash-done">
        <div class="big">🎉</div><b>Latihan selesai</b>
        <p>Hafal <b class="ok-c">${z.hafal}</b> • Perlu diulang <b class="pr-c">${z.ulang}</b></p>
        <div class="row" style="justify-content:center"><button class="btn" onclick="kmsMulaiFlash()">Ulangi</button><button class="btn g" onclick="kmsSelesaiFlash()">Kembali</button></div>
      </div>`;
    const x = byId(z.ids[z.i]);
    if (!x) { z.i++; return renderFlash(); }
    return `
      <div class="flash-top"><button class="btn g s" onclick="kmsSelesaiFlash()">← Kamus</button><span>${z.i + 1} / ${z.ids.length}</span></div>
      <div class="bar"><i style="width:${Math.round((z.i / z.ids.length) * 100)}%"></i></div>
      <div class="card flash">
        <div class="ar flash-ar">${E(x.ar)}</div>
        ${z.show ? `
          <div class="flash-arti">${E(x.arti)}</div>
          <div class="kms-chips" style="justify-content:center"><span class="tag">${E(JENIS[x.jenis] || "-")}</span>${x.akar ? `<span class="tag ar">${E(x.akar)}</span>` : ""}</div>
          ${x.contoh ? `<div class="ar kms-contoh">${E(x.contoh)}</div>` : ""}
          <div class="row" style="justify-content:center;margin-top:18px">
            <button class="btn d" onclick="kmsJawabFlash(false)">Ulangi</button>
            <button class="btn ok" onclick="kmsJawabFlash(true)">Hafal</button>
          </div>`
        : `<button class="btn" style="margin-top:18px" onclick="kmsBukaFlash()">Lihat arti</button>`}
      </div>`;
  }
  function kmsBukaFlash() { App.S.kfc.show = true; App.renderApp(); }
  function kmsJawabFlash(ok) {
    const z = App.S.kfc, id = z.ids[z.i];
    if (ok) { z.hafal++; const k = App.userKey(), arr = App.db.hafal[k] || (App.db.hafal[k] = []); if (!arr.includes(id)) arr.push(id); App.saveData(); }
    else z.ulang++;
    z.i++; z.show = false; App.renderApp();
  }
  function kmsSelesaiFlash() { App.S.kfc = null; App.renderApp(); }

  // ---------- Popup otomatis: ketuk kata di hasil Latihan Baca ----------
  const closeSheet = () => { const m = $("kms-sheet"); if (m) m.remove(); };
  function kamusKata(enc) {
    const w = decodeURIComponent(enc), found = lookup(w);
    closeSheet();
    const m = document.createElement("div");
    m.id = "kms-sheet"; m.className = "sheet-bg";
    m.innerHTML = `
      <div class="sheet" role="dialog">
        <div class="sheet-head"><div class="ar sheet-ar">${E(w)}</div><button class="btn g s" onclick="kamusTutup()">✕</button></div>
        ${found.length ? found.map((x) => `
          <div class="sheet-hit"><div class="ar">${E(x.ar)}</div><div><b>${E(x.arti)}</b> <span class="tag">${E(JENIS[x.jenis] || "-")}</span>${x.akar ? ` <span class="tag ar">${E(x.akar)}</span>` : ""}</div></div>`).join("")
          : `<div class="hint">Belum ada di kamus.</div>`}
        <div class="sheet-add">
          <input id="kp-arti" placeholder="Arti — tambahkan ke kamus ${isStaff() ? "umum" : "pribadi"}">
          <button class="btn s" onclick="kamusSimpanPopup('${enc}')">Simpan</button>
        </div>
      </div>`;
    m.addEventListener("click", (e) => { if (e.target === m) closeSheet(); });
    document.body.appendChild(m);
    if (!found.length) setTimeout(() => { const i = $("kp-arti"); if (i) i.focus(); }, 60);
  }
  function kamusSimpanPopup(enc) {
    const ar = decodeURIComponent(enc).replace(/[^\u0621-\u06FF]/g, ""), arti = $("kp-arti").value.trim();
    if (!arti) return alert("Isi arti terlebih dahulu.");
    if (dupe(ar, scopeU(), 0)) return alert("Kata ini sudah ada di kamus.");
    App.db.kamus.push({ id: App.nextId(App.db.kamus), u: scopeU(), ar, arti, jenis: "lainnya" });
    App.saveData(); closeSheet();
  }

  Object.assign(App, {
    renderKamus, kmsCari, kmsBuka, kmsMore, kmsForm, kmsTutupForm, kmsSimpan, kmsHapus, kmsImpor, kmsHafal,
    kmsEkspor, kmsHapusImpor, kamusMuat: muatDataset, kmsMulaiFlash, kmsBukaFlash, kmsJawabFlash, kmsSelesaiFlash, kamusKata, kamusSimpanPopup, kamusTutup: closeSheet, kamusLookup: lookup
  });
  muatDataset();
})(window.SiAkad);
