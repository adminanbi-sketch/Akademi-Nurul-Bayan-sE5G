// Uji end-to-end backend (tanpa browser)
const { spawn } = require("child_process"); const fs = require("fs"); const os = require("os"); const path = require("path");
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), "siakad-"));
const PORT = 18080, BASE = "http://localhost:" + PORT;
const srv = spawn("node", ["server.js"], { cwd: path.join(__dirname, ".."), env: Object.assign({}, process.env, { PORT, DATA_DIR: DATA, ADMIN_PASSWORD: "AdminPass123", APP_TZ: "Asia/Jakarta" }) });
let out = ""; srv.stdout.on("data", (d) => out += d); srv.stderr.on("data", (d) => out += d);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) { pass++; console.log("  ✓", msg); } else { fail++; console.log("  ✗ FAIL:", msg); } };

function client() {
  let cookie = "";
  const call = async (method, p, body, hdr) => {
    const r = await fetch(BASE + p, { method, headers: Object.assign({ "Content-Type": "application/json", "X-SiAkad": "1", cookie }, hdr || {}), body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = r.headers.get("set-cookie"); if (sc) cookie = sc.split(";")[0];
    let j = null; try { j = await r.json(); } catch (e) {}
    return { s: r.status, j };
  };
  return { call, get cookie() { return cookie; } };
}
const nowJak = () => { const f = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hourCycle: "h23", hour: "2-digit", minute: "2-digit", weekday: "long" }); const p = {}; f.formatToParts(new Date()).forEach((x) => p[x.type] = x.value); return { h: +p.hour, m: +p.minute, wd: p.weekday }; };
const HARI = { Sunday: "Minggu", Monday: "Senin", Tuesday: "Selasa", Wednesday: "Rabu", Thursday: "Kamis", Friday: "Jumat", Saturday: "Sabtu" };
const hh = (min) => String(Math.floor(((min % 1440) + 1440) % 1440 / 60)).padStart(2, "0") + ":" + String(((min % 60) + 60) % 60).padStart(2, "0");

(async () => {
  await sleep(1200);
  const A = client(), D = client(), M = client(), M2 = client(), anon = client();
  console.log("Login & akses");
  let r = await anon.call("GET", "/api/session"); ok(r.j.logged === false, "belum login -> logged:false");
  r = await anon.call("POST", "/api/sync", { data: {} }); ok(r.s === 401, "sync tanpa login ditolak 401");
  r = await anon.call("POST", "/api/login", { email: "admin@siakad.id", password: "salah" }); ok(r.s === 401, "sandi salah ditolak");
  r = await A.call("POST", "/api/login", { email: "admin@siakad.id", password: "AdminPass123" }); ok(r.s === 200 && r.j.role === "admin", "admin login");
  r = await fetch(BASE + "/api/sync", { method: "POST", headers: { "Content-Type": "application/json", cookie: A.cookie }, body: "{}" }); ok(r.status === 403, "POST tanpa header X-SiAkad ditolak (CSRF)");
  r = await fetch(BASE + "/storage/db.json"); ok(r.status === 404, "/storage tidak bisa diakses lewat web");
  r = await fetch(BASE + "/server/auth.js"); ok(r.status === 404, "/server tidak bisa diakses lewat web");

  console.log("Restore data awal (admin)");
  const nj = nowJak(), hari = HARI[nj.wd], nowMin = nj.h * 60 + nj.m;
  const db0 = { inst: "ANBI", cfg: { absenAwal: 15, absenAkhir: 15, absenMode: "kode", pertemuan: 10, minHadir: 80, bobot: { tugas: 20, kuis: 20, uts: 30, uas: 30 } },
    dosen: [{ id: 1, nama: "Ust A", email: "a@x.id" }, { id: 2, nama: "Ust B", email: "b@x.id" }],
    mhs: [{ id: 1, nim: "1", nama: "Ahmad", email: "ahmad@mail.com", status: "Aktif" }, { id: 2, nim: "2", nama: "Siti", email: "siti@mail.com", status: "Aktif" }],
    mk: [{ id: 1, nama: "Fiqih", dosen_id: 1, jadwal: `${hari}, ${hh(nowMin - 30)}-${hh(nowMin + 30)}`, files: [], materi: [], gform: "" },
         { id: 2, nama: "Hadist", dosen_id: 2, jadwal: `${HARI[{ Sunday: "Monday", Monday: "Tuesday", Tuesday: "Wednesday", Wednesday: "Thursday", Thursday: "Friday", Friday: "Saturday", Saturday: "Sunday" }[nj.wd]]}, 08:00-09:00`, files: [], materi: [] },
         { id: 3, nama: "Tafsir", dosen_id: 1, jadwal: "", files: [], materi: [] }],
    absen: [], nilai: [], kuis: [], hasil: [], setor: [], notif: [], info: [], umum: [], latihan: [], baca: [], kamus: [], hafal: {} };
  // jam kelas melewati tengah malam tidak diuji; pastikan jendela valid
  r = await A.call("POST", "/api/restore", { db: db0 }); ok(r.s === 200 && r.j.db.mhs.length === 2, "restore berhasil");
  r = await A.call("POST", "/api/admin/passwords", {}); ok(r.s === 200 && r.j.akun.length === 4, "sandi massal dibuat untuk 4 akun");
  const pw = {}; r.j.akun.forEach((x) => pw[x.email] = x.password);
  r = await D.call("POST", "/api/login", { email: "a@x.id", password: pw["a@x.id"] }); ok(r.j.role === "dosen", "dosen login");
  const D2 = client(); await D2.call("POST", "/api/login", { email: "b@x.id", password: pw["b@x.id"] });
  r = await M.call("POST", "/api/login", { email: "ahmad@mail.com", password: pw["ahmad@mail.com"] }); ok(r.j.role === "mahasiswa" && r.j.me === 1, "mahasiswa login");
  await M2.call("POST", "/api/login", { email: "siti@mail.com", password: pw["siti@mail.com"] });

  console.log("Absensi: jam server + kode");
  r = await M.call("POST", "/api/absen/hadir", { mk: 1, kode: "123456" }); ok(r.j.tercatat === false && /belum membuka/.test(r.j.msg), "tanpa sesi presensi -> tidak tercatat");
  r = await M.call("POST", "/api/absen/buka", { mk: 1 }); ok(r.s === 403, "mahasiswa tidak bisa membuka presensi");
  r = await D2.call("POST", "/api/absen/buka", { mk: 1 }); ok(r.s === 403, "dosen lain tidak bisa membuka presensi MK bukan miliknya");
  r = await D.call("POST", "/api/absen/buka", { mk: 2 }); ok(r.s === 403 || r.s === 409, "dosen tidak bisa buka MK lain / di luar jadwal (" + r.s + ")");
  r = await D.call("POST", "/api/absen/buka", { mk: 1 }); ok(r.s === 200 && /^\d{6}$/.test(r.j.kode), "dosen membuka presensi, kode 6 digit");
  const kode = r.j.kode;
  r = await M.call("POST", "/api/absen/hadir", { mk: 1, kode: "000000" }); ok(r.j.tercatat === false, "kode salah ditolak");
  r = await M.call("POST", "/api/absen/hadir", { mk: 2, kode }); ok(r.j.tercatat === false, "di luar jadwal ditolak walau kode benar");
  r = await M.call("POST", "/api/absen/hadir", { mk: 1, kode }); ok(r.j.tercatat === true, "kode benar -> hadir tercatat");
  r = await M.call("POST", "/api/absen/hadir", { mk: 1, kode }); ok(r.j.tercatat === false && /sudah/.test(r.j.msg), "absen ganda ditolak");
  r = await M2.call("POST", "/api/absen/hadir", { mk: 1, kode, m: 1 }); ok(r.j.tercatat === true, "identitas dari sesi (Siti), bukan dari kiriman klien");
  r = await M.call("POST", "/api/sync", { data: { absen: [{ id: 99, m: 1, mk: 3, d: "2026-01-01", st: "Hadir", v: 1 }] } }); ok(!r.j.db.absen.some((a) => a.id === 99), "klien tidak bisa menyuntik absensi lewat sync");
  r = await M.call("GET", "/api/absen/kode?mk=1"); ok(r.s === 403, "mahasiswa tidak bisa melihat kode");
  // mode klik: sesi tidak diperlukan, tetap harus di jendela
  r = await M.call("POST", "/api/absen/ajukan", { mk: 3, st: "Sakit", d: "2020-01-01", alasan: "x" }); ok(r.s === 400, "pengajuan > 60 hari ditolak");
  r = await M.call("POST", "/api/absen/ajukan", { mk: 3, st: "Sakit", alasan: "demam" }); ok(r.s === 200, "ajukan sakit");
  const st = await D.call("GET", "/api/absen/status"); ok(st.j.items.length === 2 && st.j.items.every((x) => [1, 3].includes(x.mk)), "status hanya MK milik dosen");
  r = await D.call("POST", "/api/sync", { data: {} }); const pend = r.j.db.absen.find((a) => a.v === 0); ok(!!pend, "dosen melihat pengajuan menunggu");
  r = await D2.call("POST", "/api/absen/verifikasi", { id: pend.id, aksi: "setuju" }); ok(r.s === 403, "dosen lain tidak bisa menyetujui");
  r = await D.call("POST", "/api/absen/verifikasi", { id: pend.id, aksi: "setuju" }); ok(r.s === 200, "dosen pemilik menyetujui");
  r = await D.call("POST", "/api/absen/manual", { m: 1, mk: 3, d: "2999-01-01", st: "Hadir" }); ok(r.s === 400, "absen manual tanggal masa depan ditolak (jam server)");
  r = await D.call("POST", "/api/absen/manual", { m: 1, mk: 3, d: "2026-12-01", st: "Izin" }); ok(r.s === 400, "izin tanpa keterangan ditolak");
  r = await M.call("POST", "/api/sync", { data: {} }); ok(r.j.db.absen.every((a) => a.m === 1), "mahasiswa hanya melihat absensinya sendiri");
  r = await D.call("POST", "/api/absen/tutup", { mk: 1 }); ok(r.s === 200, "presensi ditutup");
  r = await M2.call("POST", "/api/absen/hadir", { mk: 1, kode }); ok(r.j.tercatat === false, "setelah ditutup, kode lama tidak berlaku");

  console.log("Sync: hak akses");
  r = await M.call("POST", "/api/sync", { data: { mhs: [{ id: 1, nim: "1", nama: "HACK", email: "hacker@x.id" }] }, known: { mhs: ["1", "2"] } }); r = await A.call("POST", "/api/sync", {}); ok(r.j.db.mhs.find((m) => m.id === 1).nama === "Ahmad", "mahasiswa tidak bisa mengubah data mahasiswa");
  r = await M.call("POST", "/api/sync", { data: { nilai: [{ m: 1, k: 1, j: "uts", n: 100 }] } }); r = await A.call("POST", "/api/sync", {}); ok(!r.j.db.nilai.some((n) => n.n === 100), "mahasiswa tidak bisa menulis nilai sendiri");
  r = await M.call("POST", "/api/sync", { data: { cfg: { absenMode: "klik", pertemuan: 1 } } }); r = await A.call("POST", "/api/sync", {}); ok(r.j.db.cfg.absenMode === "kode", "mahasiswa tidak bisa mengubah pengaturan");
  r = await D.call("POST", "/api/sync", { data: { nilai: [{ m: 1, k: 2, j: "uts", n: 90 }] } }); r = await A.call("POST", "/api/sync", {}); ok(!r.j.db.nilai.some((n) => n.k === 2), "dosen tidak bisa menilai MK dosen lain");
  r = await D.call("POST", "/api/sync", { data: { nilai: [{ m: 1, k: 1, j: "tugas", n: 80 }] } }); ok(r.j.db.nilai.some((n) => n.k === 1 && n.j === "tugas" && n.n === 80), "dosen bisa menilai MK-nya");
  r = await D.call("POST", "/api/sync", { data: { mk: [{ id: 2, nama: "X", dosen_id: 1, zoom: "https://z" }] }, known: { mk: ["1", "2", "3"] } }); r = await A.call("POST", "/api/sync", {}); ok(r.j.db.mk.find((k) => k.id === 2).nama === "Hadist", "dosen tidak bisa mengubah MK dosen lain");
  r = await D.call("POST", "/api/sync", { data: { mk: [{ id: 1, nama: "CURANG", dosen_id: 2, zoom: "https://zoom.us/j/1", files: [], materi: [], jadwal: "Senin, 08:00-09:00" }] }, known: { mk: ["1", "2", "3"] } }); const mk1 = r.j.db.mk.find((k) => k.id === 1); ok(mk1.nama === "Fiqih" && mk1.dosen_id === 1 && mk1.zoom === "https://zoom.us/j/1", "dosen bisa ubah tautan MK-nya, tapi bukan nama/pengampu");
  r = await M2.call("POST", "/api/sync", { data: { notif: [{ id: 50, t: "palsu", to: "all" }] } }); r = await A.call("POST", "/api/sync", {}); ok(!r.j.db.notif.some((n) => n.t === "palsu"), "mahasiswa tidak bisa membuat notifikasi untuk semua");
  r = await M.call("POST", "/api/sync", { data: { mhs: [{ "__proto__": { admin: true }, id: 1 }] } }); ok(r.s === 200 && ({}).admin === undefined, "payload __proto__ aman");
  r = await M.call("POST", "/api/sync", { data: {} }); ok(r.j.db.mhs.find((m) => m.id === 2).email === undefined, "mahasiswa tidak melihat email mahasiswa lain");
  r = await M.call("POST", "/api/sync", { data: {} }); ok(!JSON.stringify(r.j).includes("hash") && !JSON.stringify(r.j).includes("secret"), "tidak ada hash/rahasia di respons");

  console.log("Google Form -> nilai");
  r = await D.call("POST", "/api/gform/setup", { mk: 2 }); ok(r.s === 403, "dosen lain tidak bisa membuat token MK itu");
  r = await M.call("POST", "/api/gform/setup", { mk: 1 }); ok(r.s === 403, "mahasiswa tidak bisa membuat token");
  r = await D.call("POST", "/api/gform/setup", { mk: 1 }); ok(r.s === 200 && r.j.secret.length === 48, "dosen membuat token webhook");
  const secret = r.j.secret;
  r = await anon.call("POST", "/api/gform/hook", { secret: "salah", email: "ahmad@mail.com", score: 8, max: 10 }); ok(r.s === 401, "webhook token salah ditolak");
  r = await anon.call("POST", "/api/gform/hook", { secret, email: "Ahmad@Mail.com", score: 8, max: 10 }); ok(r.s === 200 && r.j.hasil.disimpan === 1, "webhook: skor 8/10 tersimpan");
  r = await M.call("POST", "/api/sync", { data: {} }); let n = r.j.db.nilai.find((x) => x.k === 1 && x.j === "uts"); ok(n && n.n === 80 && n.src === "gform", "mahasiswa langsung melihat nilai UTS = 80 (sumber Google Form)");
  r = await anon.call("POST", "/api/gform/hook", { secret, email: "ahmad@mail.com", score: 6, max: 10 }); n = (await M.call("POST", "/api/sync", { data: {} })).j.db.nilai.find((x) => x.k === 1 && x.j === "uts"); ok(n.n === 80, "kebijakan 'tertinggi': percobaan lebih rendah tidak menurunkan nilai");
  r = await anon.call("POST", "/api/gform/hook", { secret, email: "ahmad@mail.com", score: 10, max: 10 }); n = (await M.call("POST", "/api/sync", { data: {} })).j.db.nilai.find((x) => x.k === 1 && x.j === "uts"); ok(n.n === 100, "percobaan lebih tinggi menaikkan nilai");
  r = await anon.call("POST", "/api/gform/hook", { secret, items: [{ email: "siti@mail.com", score: 45, max: 50 }, { email: "asing@x.id", score: 5, max: 10 }] }); ok(r.j.hasil.disimpan === 1 && r.j.hasil.tidakCocok === 1, "batch: 1 cocok, 1 email tidak dikenal");
  r = await D.call("GET", "/api/gform/log?mk=1"); ok(r.j.rows.some((x) => x.status === "email-tidak-cocok"), "log menampilkan email yang tidak cocok");
  r = await M.call("POST", "/api/sync", { data: { nilai: [{ m: 1, k: 1, j: "uts", n: 100, src: "gform" }, { m: 1, k: 1, j: "uas", n: 100, src: "gform" }] }, known: {} }); r = await A.call("POST", "/api/sync", {}); ok(!r.j.db.nilai.some((x) => x.j === "uas"), "klien tidak bisa memalsukan nilai bersumber gform");
  r = await D.call("POST", "/api/sync", { data: { nilai: [{ m: 2, k: 1, j: "uts", n: 70 }] }, known: { nilai: ["1|1|uts", "2|1|uts", "1|1|tugas"] } }); const o = r.j.db.nilai.find((x) => x.m === 2 && x.j === "uts"); ok(o && o.n === 70 && !o.src, "dosen dapat mengoreksi manual (menimpa nilai Google Form)");
  r = await anon.call("POST", "/api/gform/hook", { secret, email: "siti@mail.com", score: 50, max: 50 }); const o2 = (await D.call("POST", "/api/sync", { data: {} })).j.db.nilai.find((x) => x.m === 2 && x.j === "uts"); ok(o2.n === 70 && r.j.hasil.manual === 1, "koreksi manual dipertahankan, tidak ditimpa Google Form");
  r = await D.call("POST", "/api/gform/import", { mk: 1, rows: [{ email: "ahmad@mail.com", score: "9", max: "10" }] }); ok(r.s === 200, "impor CSV berfungsi");

  console.log("Berkas di server");
  const up = await fetch(BASE + "/api/files", { method: "POST", headers: { "X-SiAkad": "1", cookie: D.cookie, "Content-Type": "text/plain", "X-File-Name": encodeURIComponent("materi.txt") }, body: "isi materi" }); const fj = await up.json(); ok(up.status === 200 && /^s[0-9a-f]{24}$/.test(fj.id), "unggah berkas (dosen)");
  let dl = await fetch(BASE + "/api/files/" + fj.id, { headers: { cookie: M.cookie } }); ok(dl.status === 200 && (await dl.text()) === "isi materi", "mahasiswa dapat mengunduh materi dosen");
  dl = await fetch(BASE + "/api/files/" + fj.id); ok(dl.status === 401, "tanpa login berkas tidak bisa diunduh");
  const up2 = await fetch(BASE + "/api/files", { method: "POST", headers: { "X-SiAkad": "1", cookie: M.cookie, "Content-Type": "audio/webm", "X-File-Name": "r.webm" }, body: "rec" }); const f2 = await up2.json();
  dl = await fetch(BASE + "/api/files/" + f2.id, { headers: { cookie: M2.cookie } }); ok(dl.status === 403, "mahasiswa lain tidak bisa membuka rekaman temannya");
  dl = await fetch(BASE + "/api/files/" + f2.id, { headers: { cookie: D.cookie } }); ok(dl.status === 200, "dosen dapat membuka rekaman mahasiswa");

  console.log("Pembayaran");
  r = await A.call("POST", "/api/sync", { data: { jenisBayar: [{ id: 1, nama: "SPP Semester", nominal: 1000000, periode: "semester" }], tagihan: [{ id: 1, m: 1, j: 1, label: "SPP Semester", semester: "Ganjil", nominal: 1000000, bayar: [{ d: "2026-12-01", n: 400000, via: "Tunai" }, { d: "2026-12-02", n: -50, via: "x" }] }, { id: 2, m: 2, j: 1, label: "SPP Semester", semester: "Ganjil", nominal: 1000000, bayar: [] }] }, known: {} });
  ok(r.j.db.tagihan.length === 2 && r.j.db.tagihan[0].bayar.length === 1, "admin menerbitkan tagihan; pembayaran negatif dibuang server");
  r = await M.call("POST", "/api/sync", { data: {} }); ok(r.j.db.tagihan.length === 1 && r.j.db.tagihan[0].m === 1, "mahasiswa hanya melihat tagihannya sendiri");
  r = await M.call("POST", "/api/sync", { data: { tagihan: [{ id: 1, m: 1, j: 1, label: "SPP", nominal: 1, bayar: [{ d: "2026-12-03", n: 999999999, via: "x" }] }, { id: 9, m: 1, j: 1, label: "gratis", nominal: 0, bayar: [] }] }, known: { tagihan: ["1"] } });
  r = await A.call("POST", "/api/sync", {}); ok(r.j.db.tagihan.length === 2 && r.j.db.tagihan[0].nominal === 1000000 && r.j.db.tagihan[0].bayar.length === 1, "mahasiswa tidak bisa mengubah/menambah tagihan atau pembayaran");
  r = await D.call("POST", "/api/sync", { data: {} }); ok(r.j.db.tagihan.length === 0, "dosen tidak melihat data keuangan");
  r = await D.call("POST", "/api/sync", { data: { tagihan: [{ id: 5, m: 1, j: 1, label: "x", nominal: 5, bayar: [] }] } }); r = await A.call("POST", "/api/sync", {}); ok(!r.j.db.tagihan.some((x) => x.id === 5), "dosen tidak bisa menerbitkan tagihan");

  console.log("Kata sandi");
  r = await M.call("POST", "/api/password", { lama: "salah", baru: "BaruBanget123" }); ok(r.s === 403, "ganti sandi: sandi lama salah ditolak");
  r = await M.call("POST", "/api/password", { lama: pw["ahmad@mail.com"], baru: "pendek" }); ok(r.s === 400, "sandi baru < 8 karakter ditolak");
  r = await M.call("POST", "/api/password", { lama: pw["ahmad@mail.com"], baru: "BaruBanget123" }); ok(r.s === 200, "ganti sandi berhasil");
  r = await M.call("POST", "/api/sync", { data: {} }); ok(r.s === 401, "sesi lama dicabut setelah ganti sandi");
  for (let i = 0; i < 5; i++) await anon.call("POST", "/api/login", { email: "b@x.id", password: "salah" + i });
  r = await anon.call("POST", "/api/login", { email: "b@x.id", password: pw["b@x.id"] }); ok(r.s === 429, "login dikunci setelah 5 kali salah");
  srv.kill(); await sleep(300);
  console.log(`\n${pass} lulus, ${fail} gagal`); if (fail) console.log(out);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); console.log(out); srv.kill(); process.exit(1); });
