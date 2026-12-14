// js/arabic.js - Mesin teks Arab: normalisasi, gundul, penyejajaran kata, penilaian bacaan (nahwu/shorof)
// Murni fungsi (tanpa DOM) sehingga mudah diuji.
window.SiAkad = window.SiAkad || {};

(function(App) {
  const VOWELS = /[\u064B-\u0652\u0670]/;            // tanwin, fathah, dhammah, kasrah, syaddah, sukun, alif kecil
  const SKIP_MARK = /[\u0653-\u065F\u06D6-\u06ED]/;  // tanda lain (maddah, hamzah kecil, tanda mushaf): diabaikan
  const LETTER = /[\u0621-\u063F\u0641-\u064A\u0671-\u06D3\u06FA-\u06FF]/; // huruf (tanpa tatwil U+0640)
  const MAP = { "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ؤ": "و", "ئ": "ي", "ى": "ي", "ة": "ه", "ک": "ك", "ی": "ي", "ې": "ي" };
  const FATHATAN = "\u064B", SUKUN = "\u0652", SHADDA = "\u0651";

  // Pecah kata menjadi unit {c: huruf ternormalisasi, m: harakat (terurut)}
  function units(raw) {
    const out = [];
    for (const ch of String(raw || "").normalize("NFKC")) {
      if (ch === "\u0640") continue;
      if (VOWELS.test(ch)) { if (out.length) out[out.length - 1].m.push(ch); continue; }
      if (SKIP_MARK.test(ch)) continue;
      if (LETTER.test(ch)) out.push({ c: MAP[ch] || ch, m: [] });
    }
    out.forEach((u) => { u.m = u.m.sort().join(""); });
    return out;
  }

  const norm = (w) => units(w).map((u) => u.c).join("");
  const strip = (text) => String(text || "").normalize("NFKC").replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "");
  const tokens = (text) => String(text || "").split(/\s+/).filter((w) => norm(w));
  const hasHarakat = (w) => units(w).some((u) => u.m.replace(new RegExp(SUKUN, "g"), "") !== "");
  const arabicCount = (text) => units(text).length;

  function lev(a, b) {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }

  // Biaya pencocokan dua kata: 0 = sama, 0.5 = mirip (beda 1 huruf / sangat dekat), 1 = beda
  function simCost(a, b) {
    if (a === b) return 0;
    const d = lev(a, b), L = Math.max(a.length, b.length);
    return ((L >= 3 && d <= 1) || (L >= 6 && d / L <= 0.2)) ? 0.5 : 1;
  }

  // Penyejajaran kata kunci (K) dengan kata bacaan (T) memakai DP (seperti edit distance level kata)
  function align(K, T) {
    const n = K.length, m = T.length;
    const D = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = 1; i <= n; i++) D[i][0] = i;
    for (let j = 1; j <= m; j++) D[0][j] = j;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++)
      D[i][j] = Math.min(D[i - 1][j - 1] + simCost(K[i - 1], T[j - 1]), D[i - 1][j] + 1, D[i][j - 1] + 1);
    const pair = new Array(n).fill(-1), extra = [];
    let i = n, j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + simCost(K[i - 1], T[j - 1])) { pair[i - 1] = j - 1; i--; j--; }
      else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { i--; }
      else { extra.push(j - 1); j--; }
    }
    return { pair, extra: extra.reverse() };
  }

  // Tanwin fathah pada alif akhir dipindah ke huruf sebelumnya (penulisan "بًا" dan "باً" dianggap sama)
  function fixTanwin(u) {
    u = u.map((x) => ({ c: x.c, m: x.m }));
    const L = u.length;
    if (L > 1 && u[L - 1].c === "ا" && u[L - 1].m === FATHATAN) {
      u[L - 2].m = (u[L - 2].m + FATHATAN).split("").sort().join(""); u.pop();
    }
    return u;
  }
  const vow = (m) => m.replace(new RegExp(SHADDA + "|" + SUKUN, "g"), "");
  const inner = (m) => m.replace(new RegExp(SUKUN, "g"), "");

  // Bandingkan harakat dua kata yang kerangka hurufnya sama. Mengembalikan {irab, tengah} : true = sama
  function cmpHarakat(keyW, spkW) {
    const a = fixTanwin(units(keyW)), b = fixTanwin(units(spkW));
    if (a.length !== b.length || !a.length) return { irab: true, tengah: true };
    const last = a.length - 1;
    let tengah = true;
    for (let i = 0; i < last; i++) if (inner(a[i].m) !== inner(b[i].m)) tengah = false;
    if (a[last].m.includes(SHADDA) !== b[last].m.includes(SHADDA)) tengah = false;
    return { irab: vow(a[last].m) === vow(b[last].m), tengah };
  }

  /**
   * Menilai bacaan.
   * keyText : teks acuan (boleh berharakat = kunci, atau gundul)
   * spokenText : hasil dengar / ketikan siswa
   */
  function evaluate(keyText, spokenText) {
    const K = tokens(keyText), S = tokens(spokenText);
    const kn = K.map(norm), sn = S.map(norm);
    const { pair, extra } = align(kn, sn);
    const N = K.length;

    const keyHarakat = K.some(hasHarakat);
    const spkMarked = S.filter(hasHarakat).length;
    const mode = keyHarakat && S.length > 0 && spkMarked / S.length >= 0.5; // harakat dinilai bila bacaan diketik berharakat

    const items = K.map((w, i) => {
      const j = pair[i];
      let status = "lewat";
      if (j >= 0) { const c = simCost(kn[i], sn[j]); status = c === 0 ? "benar" : c === 0.5 ? "mirip" : "salah"; }
      return { i, key: w, spk: j >= 0 ? S[j] : null, j, status, irab: null, tengah: null };
    });

    let irabOK = 0, irabN = 0, tengahOK = 0, tengahN = 0;
    if (mode) {
      items.forEach((it, i) => {
        const kU = fixTanwin(units(it.key));
        const wajibIrab = i < N - 1 && vow(kU[kU.length - 1] ? kU[kU.length - 1].m : "") !== ""; // kata terakhir boleh waqaf
        const wajibTengah = kU.slice(0, -1).some((u) => inner(u.m) !== "");
        if (wajibIrab) irabN++;
        if (wajibTengah) tengahN++;
        if (it.status === "benar" && hasHarakat(it.spk)) {
          const r = cmpHarakat(it.key, it.spk);
          it.irab = i === N - 1 ? true : r.irab; // kata terakhir boleh dibaca waqaf
          it.tengah = r.tengah;
          if (wajibIrab && r.irab) irabOK++;
          if (wajibTengah && r.tengah) tengahOK++;
        }
      });
    }

    const cnt = (s) => items.filter((x) => x.status === s).length;
    const benar = cnt("benar"), mirip = cnt("mirip"), salah = cnt("salah"), lewat = cnt("lewat");
    const kata = N ? (benar + 0.5 * mirip) / N : 0;
    const irabS = mode ? (irabN ? irabOK / irabN : 1) : null;
    const tengahS = mode ? (tengahN ? tengahOK / tengahN : 1) : null;
    let skor = mode ? 100 * (0.5 * kata + 0.25 * irabS + 0.25 * tengahS) : 100 * kata;
    // pengurang kecil untuk kata tambahan yang tidak ada di teks (maks 15 poin)
    const penalti = N ? Math.min(15, (extra.length / N) * 15) : 0;
    skor = Math.max(0, Math.round(skor - penalti));

    const res = {
      skor, mode, keyHarakat, n: N, benar, mirip, salah, lewat, tambahan: extra.length,
      kata: Math.round(kata * 100), irab: irabS === null ? null : Math.round(irabS * 100), tengah: tengahS === null ? null : Math.round(tengahS * 100),
      items, extra: extra.map((j) => ({ j, raw: S[j] })), spoken: S
    };
    res.feedback = buildFeedback(res);
    res.label = label(skor);
    return res;
  }

  const label = (s) => s >= 95 ? "Sangat baik" : s >= 80 ? "Baik" : s >= 60 ? "Cukup" : "Perlu latihan";

  function buildFeedback(r) {
    const fb = [];
    fb.push(r.skor >= 95 ? "Maa syaa Allah, bacaanmu sangat tepat."
      : r.skor >= 80 ? "Bagus, tinggal beberapa bagian yang perlu dirapikan."
      : r.skor >= 60 ? "Cukup baik, masih ada beberapa kesalahan yang perlu diperbaiki."
      : "Perlu latihan lagi. Baca pelan-pelan, kata demi kata.");

    const probs = [];
    r.items.forEach((it) => {
      const no = it.i + 1;
      if (it.status === "lewat") probs.push(`Kata ke-${no} «${it.key}» belum terbaca.`);
      else if (it.status === "salah") probs.push(`Kata ke-${no} «${it.key}» terbaca «${it.spk}».`);
      else if (it.status === "mirip") probs.push(`Kata ke-${no} «${it.key}» hampir tepat (terbaca «${it.spk}»); periksa hurufnya.`);
      else {
        if (it.irab === false) probs.push(`Harakat akhir (i'rab) kata ke-${no} berbeda: seharusnya «${it.key}», bacaanmu «${it.spk}».`);
        if (it.tengah === false) probs.push(`Harakat tengah (shorof/wazan) kata ke-${no} berbeda: seharusnya «${it.key}», bacaanmu «${it.spk}».`);
      }
    });
    probs.slice(0, 6).forEach((p) => fb.push(p));
    if (probs.length > 6) fb.push(`…dan ${probs.length - 6} catatan lain.`);
    if (r.tambahan) fb.push(`Ada ${r.tambahan} kata tambahan yang tidak ada di teks.`);

    if (r.items.some((x) => x.irab === false)) fb.push("Tips: tentukan dulu kedudukan kata (mubtada', khabar, fa'il, maf'ul, mudhaf ilaih, dll.), lalu tentukan harakat akhirnya.");
    if (r.items.some((x) => x.tengah === false)) fb.push("Tips: periksa wazan kata (fi'il madhi/mudhari', masdar, isim fa'il, dst.) untuk harakat di tengah kata.");
    if (r.lewat) fb.push("Bacaan belum lengkap. Ulangi dengan tempo lebih pelan.");

    if (!r.keyHarakat) fb.push("Teks ini tanpa kunci harakat, jadi hanya ketepatan kata yang dinilai.");
    else if (!r.mode) fb.push("Harakat tidak ikut dinilai karena hasil dengar tidak memuat harakat. Ketik bacaanmu secara berharakat untuk penilaian i'rab dan shorof.");
    return fb;
  }

  // Hapus harakat -> teks gundul
  const gundul = (t) => strip(t);

  App.arab = { units, norm, strip: gundul, tokens, hasHarakat, arabicCount, evaluate, align, lev };
})(window.SiAkad);
