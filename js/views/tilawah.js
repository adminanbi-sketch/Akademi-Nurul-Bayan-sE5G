// js/views/tilawah.js - Setoran tilawah/khotmah: mahasiswa menyetor, dosen/admin menilai tajwid
window.SiAkad = window.SiAkad || {};

(function(App) {
  const E = (s) => App.escapeHtml(s);
  function renderTilawah() {
    const isMhs = App.S.role === "mahasiswa";
    const staff = !isMhs;
    const list = [...App.db.setor].reverse().filter((s) => !isMhs || s.m == App.S.me);

    return `
      <div class="card">
        <b>${isMhs ? "Kirim Setoran" : "Catat Setoran & Penilaian"}</b>
        ${isMhs ? `<div style="font-size:12px;color:var(--mu);margin-top:4px">Setoranmu akan dinilai oleh dosen/penguji.</div>` : ""}
        <div class="grid" style="margin-top:8px">
          ${staff ? `<div><label>Mahasiswa</label><select id="sm">${App.db.mhs.map((m) => `<option value="${m.id}">${E(m.nama)}</option>`).join("")}</select></div>` : ""}
          <div><label>Jenis</label><select id="sj"><option>Tilawah</option><option>Khotmah</option></select></div>
          <div><label>Surat</label><select id="ss">${App.SURAH_LIST.map((s, i) => `<option value="${i + 1}">${i + 1}. ${s}</option>`).join("")}</select></div>
          <div><label>Juz</label><select id="sz">${Array.from({ length: 30 }, (_, i) => `<option>${i + 1}</option>`).join("")}</select></div>
          <div><label>Ayat (dari – sampai)</label><input id="sa" placeholder="Contoh: 1 - 7"></div>
        </div>

        <label style="display:block;margin-top:8px">Rekaman Suara (opsional)</label>
        ${App.recorder.widget()}

        ${staff ? `
        <b style="display:block;margin-top:14px">Penilaian Tajwid</b>
        <div class="grid">
          ${[["tj", "Hukum Tajwid"], ["mk", "Makhraj Huruf"], ["kl", "Kelancaran"]].map((x) => `
            <div><label>${x[1]}: <span id="v${x[0]}">80</span></label>
              <input type="range" id="${x[0]}" min="0" max="100" value="80" oninput="document.getElementById('v${x[0]}').textContent=this.value"></div>`).join("")}
        </div>
        <label>Catatan Penguji</label><textarea id="sc" rows="2" placeholder="Catatan..."></textarea>` : ""}

        <button class="btn" style="margin-top:10px" onclick="addSetor()">${isMhs ? "Kirim Setoran" : "Simpan Setoran"}</button>
      </div>

      <div class="card tw">
        <table>
          <thead><tr><th>Tanggal</th>${staff ? "<th>Mahasiswa</th>" : ""}<th>Jenis</th><th>Surat / Juz</th><th>Nilai (T/M/K)</th><th>Rata-rata</th><th>Rekaman</th>${staff ? "<th></th>" : ""}</tr></thead>
          <tbody>
            ${list.length ? list.map((s) => {
              const pending = s.st === "menunggu";
              return `
              <tr>
                <td>${s.d}</td>
                ${staff ? `<td>${E(App.getMhs(s.m).nama)}</td>` : ""}
                <td>${E(s.j)}</td>
                <td>${E(App.SURAH_LIST[s.s - 1] || "Surat #" + s.s)} (${E(s.a)}) / Juz ${s.z}${s.c ? `<div style="font-size:11px;color:var(--mu)">📝 ${E(s.c)}</div>` : ""}</td>
                <td>${pending
                  ? (staff ? `<div style="display:flex;gap:4px">${["tj", "mk", "kl"].map((x) => `<input type="number" min="0" max="100" id="g${x}-${s.id}" placeholder="${x.toUpperCase()}" style="width:58px;margin:0;padding:6px">`).join("")}</div>` : "-")
                  : `${s.tj} / ${s.mk} / ${s.kl}`}</td>
                <td>${pending ? `<span class="tag">⏳ Menunggu</span>` : `<span class="tag">${s.avg}</span>`}</td>
                <td>${s.rec ? `<button class="btn g s" onclick="putarRekaman('${s.rec}', this)">▶️ Putar${s.rd ? " (" + App.recorder.fmt(s.rd) + ")" : ""}</button>` : "-"}</td>
                ${staff ? `<td style="white-space:nowrap">${pending ? `<button class="btn s" onclick="nilaiSetor(${s.id})">Nilai</button> ` : ""}<button class="btn d s" onclick="hapusSetor(${s.id})">🗑️</button></td>` : ""}
              </tr>`;
            }).join("") : `<tr><td colspan="8" style="text-align:center;padding:30px;color:var(--mu)">Belum ada setoran.</td></tr>`}
          </tbody>
        </table>
      </div>
    `;
  }

  const clamp100 = (v) => Number.isFinite(v) && v >= 0 && v <= 100;

  async function addSetor() {
    const el = (id) => document.getElementById(id);
    const isMhs = App.S.role === "mahasiswa";
    const ayat = el("sa").value.trim();
    if (!ayat) return alert("Isi ayat yang disetor.");
    const mhsId = isMhs ? +App.S.me : +el("sm").value;
    if (!App.db.mhs.some((m) => m.id == mhsId)) return alert("Mahasiswa tidak ditemukan.");

    const rec = { id: App.nextId(App.db.setor), d: App.today(), m: mhsId, j: el("sj").value, s: +el("ss").value, z: +el("sz").value, a: ayat, c: "" };
    if (isMhs) {
      Object.assign(rec, { tj: null, mk: null, kl: null, avg: null, st: "menunggu" });
    } else {
      const tj = +el("tj").value, mk = +el("mk").value, kl = +el("kl").value;
      Object.assign(rec, { tj, mk, kl, avg: Math.round((tj + mk + kl) / 3), st: "dinilai", c: el("sc").value.trim() });
    }
    const blob = await App.recorder.stop();          // bila masih merekam, hentikan & ambil hasilnya
    if (blob) {
      if (App.recorder.dur()) rec.rd = App.recorder.dur();
      try { rec.rec = await App.fs.put(blob); }
      catch (e) { alert("Rekaman gagal disimpan, setoran tetap dikirim."); }
    }
    App.recorder.cancel();
    App.db.setor.push(rec);
    if (isMhs) App.addNotification(`🕌 Setoran baru dari ${App.getMhs(mhsId).nama} menunggu penilaian.`, "staff");
    else App.addNotification(`🕌 Setoran ${rec.j} kamu sudah dinilai: ${rec.avg}.`, mhsId);
    App.saveData(); App.renderApp();
  }

  function nilaiSetor(id) {
    const s = App.db.setor.find((x) => x.id == id); if (!s) return;
    const v = (k) => { const e = document.getElementById("g" + k + "-" + id); return e && e.value !== "" ? Number(e.value) : NaN; };
    const tj = v("tj"), mk = v("mk"), kl = v("kl");
    if (![tj, mk, kl].every(clamp100)) return alert("Isi ketiga nilai (0 - 100).");
    Object.assign(s, { tj, mk, kl, avg: Math.round((tj + mk + kl) / 3), st: "dinilai" });
    App.addNotification(`🕌 Setoran ${s.j} kamu sudah dinilai: ${s.avg}.`, s.m);
    App.saveData(); App.renderApp();
  }

  async function hapusSetor(id) {
    const s = App.db.setor.find((x) => x.id == id);
    if (!s || !confirm("Hapus setoran ini?")) return;
    if (s.rec) { try { await App.fs.del(s.rec); } catch (e) {} }
    App.db.setor = App.db.setor.filter((x) => x.id != id);
    App.saveData(); App.renderApp();
  }

  async function putarRekaman(id, btn) {
    try {
      const blob = await App.fs.get(id);
      if (!blob) return alert("Rekaman tidak ditemukan di penyimpanan browser ini.");
      const a = document.createElement("audio");
      a.controls = true; a.src = URL.createObjectURL(blob); a.className = "mini-audio";
      a.onended = () => URL.revokeObjectURL(a.src);
      btn.replaceWith(a); App.recorder.fixAudio(a); a.play().catch(() => {});
    } catch (e) { alert("Gagal memutar rekaman."); }
  }

  Object.assign(App, { renderTilawah, addSetor, nilaiSetor, hapusSetor, putarRekaman });
})(window.SiAkad);
