import subprocess, tempfile, time, os, json, sys, re
from playwright.sync_api import sync_playwright
ROOT=sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(os.path.abspath(__file__)),"..")
DATA=tempfile.mkdtemp(); PORT=18090; BASE=f"http://localhost:{PORT}"
env=dict(os.environ,PORT=str(PORT),DATA_DIR=DATA,ADMIN_PASSWORD="AdminPass123",APP_TZ="Asia/Jakarta")
srv=subprocess.Popen(["node","server.js"],cwd=ROOT,env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
time.sleep(1.5)
ok=fail=0; errors=[]
def check(c,msg):
    global ok,fail
    if c: ok+=1; print("  ✓",msg)
    else: fail+=1; print("  ✗ FAIL:",msg)
alerts=[]
def mkpage(ctx):
    pg=ctx.new_page()
    pg.on("pageerror",lambda e:errors.append(str(e)))
    pg.on("console",lambda m: errors.append("console: "+m.text) if m.type=="error" and "favicon" not in m.text and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    def dlg(d): alerts.append(d.message); d.accept()
    pg.on("dialog",dlg)
    return pg
def login(pg,email,pw):
    pg.goto(BASE); pg.wait_for_selector("#le"); pg.fill("#le",email); pg.fill("#lp",pw); pg.click("#lg-btn")
    pg.wait_for_function("window.SiAkad.S.logged===true || document.getElementById('lg-err')?.classList.contains('on')",timeout=15000)
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    ctxA=b.new_context(); A=mkpage(ctxA)
    print("Login & halaman")
    A.goto(BASE); A.wait_for_selector("#le")
    check("ANBI" in A.inner_text("body"),"halaman login tampil")
    check(A.evaluate("!!document.getElementById('lp') && !document.getElementById('lp').disabled"),"kolom kata sandi aktif (bukan mode demo)")
    login(A,"admin@siakad.id","salah"); check(A.evaluate("document.getElementById('lg-err').classList.contains('on')"),"sandi salah ditolak di UI")
    login(A,"admin@siakad.id","AdminPass123"); A.wait_for_timeout(1500)
    check(A.evaluate("window.SiAkad.S.role")=="admin","admin masuk")
    check(any("data contoh" in a or "Server masih kosong" in a for a in alerts),"admin ditawari data awal pada server kosong")
    A.wait_for_timeout(800)
    check(A.evaluate("window.SiAkad.db.mhs.length")>0,"data contoh terisi di server")
    keys=A.evaluate("Array.from(document.querySelectorAll('nav [onclick*=\"go(\"], aside [onclick*=\"go(\"]')).map(e=>(e.getAttribute('onclick').match(/go\\('([^']+)'/)||[])[1]).filter(Boolean)")
    keys=list(dict.fromkeys(keys)); print("   menu admin:",keys)
    for k in keys:
        n0=len(errors); A.evaluate(f"window.SiAkad.go('{k}')"); A.wait_for_timeout(250)
        txt=A.inner_text("#root") if A.query_selector("#root") else A.inner_text("body")
        check(len(errors)==n0 and len(txt)>30,f"halaman '{k}' tampil tanpa error")
    info=A.evaluate("""()=>{const d=window.SiAkad.db;return {d:d.dosen.map(x=>[x.id,x.email,x.nama]),m:d.mhs.slice(0,2).map(x=>[x.id,x.email,x.nama]),mk:d.mk.map(x=>[x.id,x.nama,x.dosen_id,x.jadwal])}}""")
    print("   ",info)
    # sandi massal lewat API (sama dengan tombol)
    pw=A.evaluate("window.SiAkad.api('POST','/api/admin/passwords',{}).then(r=>r.akun)")
    pws={x['email']:x['password'] for x in pw}; check(len(pws)>=3,f"sandi massal dibuat ({len(pws)} akun)")
    # atur jadwal MK pertama ke jendela sekarang & kepemilikan dosen
    dosen_id,dosen_email=info['d'][0][0],info['d'][0][1]
    mk=[m for m in info['mk'] if m[2]==dosen_id][0]; mkid=mk[0]
    hari=A.evaluate("new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',weekday:'long'}).format(new Date())")
    hm=A.evaluate("(()=>{const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).formatToParts(new Date());const o={};p.forEach(x=>o[x.type]=x.value);return +o.hour*60+ +o.minute})()")
    f=lambda m:f"{(m//60)%24:02d}:{m%60:02d}"
    jad=f"{hari.capitalize()}, {f(hm-20)}-{f(hm+40)}"
    A.evaluate(f"(()=>{{const k=window.SiAkad.db.mk.find(x=>x.id=={mkid});k.jadwal='{jad}';window.SiAkad.saveData()}})()")
    A.wait_for_timeout(1200); print("   jadwal diset:",jad)
    # mahasiswa pertama
    mh=info['m'][0]
    ctxD=b.new_context(); D=mkpage(ctxD); ctxM=b.new_context(); M=mkpage(ctxM)
    print("Dosen & mahasiswa")
    login(D,dosen_email,pws[dosen_email]); D.wait_for_timeout(800)
    check(D.evaluate("window.SiAkad.S.role")=="dosen","dosen masuk")
    login(M,mh[1],pws[mh[1]]); M.wait_for_timeout(800)
    check(M.evaluate("window.SiAkad.S.role")=="mahasiswa","mahasiswa masuk")
    check(M.evaluate("window.SiAkad.db.mhs.filter(m=>m.email).length")==1,"mahasiswa tidak menerima email mahasiswa lain")
    # absensi berkode
    D.evaluate("window.SiAkad.go('abs')"); D.wait_for_selector(f"text=Buka presensi",timeout=8000)
    D.click(f"button:has-text('Buka presensi') >> nth=0"); D.wait_for_function("/\\d{3} \\d{3}/.test(document.body.innerText)",timeout=8000)
    kode=re.search(r"(\d{3}) (\d{3})",D.inner_text("body")); kode=kode.group(1)+kode.group(2); check(len(kode)==6,f"dosen melihat kode presensi ({kode})")
    M.evaluate("window.SiAkad.go('abs')"); M.wait_for_selector(f"#kode-{mkid}",timeout=10000)
    M.fill(f"#kode-{mkid}","000000"); M.click(f"#kode-{mkid} ~ button"); M.wait_for_timeout(700)
    check(any("salah" in a for a in alerts),"kode salah ditolak di UI")
    M.fill(f"#kode-{mkid}",kode); M.click(f"#kode-{mkid} ~ button"); M.wait_for_timeout(1500)
    check(any("tercatat" in a for a in alerts),"kode benar: kehadiran tercatat")
    check(M.evaluate(f"window.SiAkad.db.absen.some(a=>a.mk=={mkid}&&a.via==='Kode'&&a.st==='Hadir')"),"catatan hadir via Kode muncul di data mahasiswa")
    D.wait_for_timeout(500); D.evaluate("window.SiAkad.pullNow()"); D.wait_for_timeout(800)
    check(D.evaluate(f"window.SiAkad.db.absen.some(a=>a.mk=={mkid}&&a.m=={mh[0]})"),"dosen melihat absen mahasiswa tersebut")
    # jam perangkat dimanipulasi tidak berpengaruh: ubah Date di browser mahasiswa ke masa lalu
    M.add_init_script("Date.now=()=>0")
    # Google Form
    print("Google Form")
    sec=D.evaluate(f"window.SiAkad.api('POST','/api/gform/setup',{{mk:{mkid}}}).then(r=>r.secret)")
    D.evaluate("window.SiAkad.go('uts')"); D.wait_for_timeout(500)
    check("Sambungkan" in D.inner_text("body") or "Nilai otomatis" in D.inner_text("body"),"panel nilai otomatis Google Form tampil di halaman Evaluasi")
    D.click("button:has-text('Sambungkan') >> nth=0"); D.wait_for_selector("textarea[id^=gs-]",timeout=6000)
    script=D.input_value("textarea[id^=gs-]"); check("UrlFetchApp" in script and "SECRET" in script and BASE.split('//')[1] in script,"skrip Apps Script dibuat dengan URL & token")
    r=ctxA.request.post(BASE+"/api/gform/hook",data={"secret":sec,"email":mh[1],"score":9,"max":10}); check(r.ok and r.json()["hasil"]["disimpan"]==1,"webhook menerima skor 9/10")
    M.evaluate("window.SiAkad.pullNow()"); M.wait_for_timeout(900)
    check(M.evaluate(f"window.SiAkad.db.nilai.some(n=>n.k=={mkid}&&n.n==90&&n.src==='gform')"),"mahasiswa langsung melihat nilai 90 (tanpa input dosen)")
    print("Pembayaran (UI)")
    A.evaluate("window.SiAkad.go('byr')"); A.wait_for_timeout(300)
    A.click("text=Terbitkan tagihan >> nth=0"); A.wait_for_selector("#tb-j")
    A.select_option("#tb-j","2"); A.fill("#tb-n","1500000"); A.fill("#tb-s","Ganjil 2026/2027"); A.select_option("#tb-m","all"); A.click("button:has-text('Terbitkan') >> nth=-1"); A.wait_for_timeout(700)
    check(A.evaluate("window.SiAkad.db.tagihan.filter(t=>t.j===2).length")>=2,"admin menerbitkan SPP untuk semua mahasiswa aktif")
    tid=A.evaluate(f"window.SiAkad.db.tagihan.find(t=>t.m=={mh[0]}&&t.j===2).id")
    A.evaluate(f"window.SiAkad.byrToggle('bayarId',{tid})"); A.wait_for_selector("#by-n"); A.fill("#by-n","500000"); A.click("button:has-text('Simpan pembayaran')"); A.wait_for_timeout(900)
    check(A.evaluate(f"window.SiAkad.statusTagihan(window.SiAkad.db.tagihan.find(t=>t.id=={tid}))")=="sebagian","cicilan Rp 500.000 -> status Sebagian")
    M.evaluate("window.SiAkad.pullNow()"); M.wait_for_timeout(900); M.evaluate("window.SiAkad.go('byr')"); M.wait_for_timeout(400)
    check("Sebagian" in M.inner_text("body") and "1.000.000" in M.inner_text("body"),"mahasiswa melihat status Sebagian & sisa Rp 1.000.000")
    check(M.evaluate("window.SiAkad.db.tagihan.every(t=>t.m=="+str(mh[0])+")"),"mahasiswa hanya menerima tagihannya sendiri")
    # i18n & ukuran teks
    print("Preferensi (bahasa/ukuran)")
    n0=len(errors)
    for lang in ["en","ar","id"]:
        M.evaluate(f"window.SiAkad.changePreference('language','{lang}')"); M.wait_for_timeout(400)
        d=M.evaluate("document.documentElement.dir"); check(d==("rtl" if lang=="ar" else "ltr"),f"bahasa {lang}: dir={d}")
    M.evaluate("window.SiAkad.changePreference('font','xlarge')"); M.wait_for_timeout(200)
    check(M.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--font-scale').trim()")=="1.24","ukuran teks 'sangat besar' diterapkan")
    check(len(errors)==n0,"tidak ada error JS saat ganti bahasa/ukuran")
    # refresh: sesi bertahan
    M.reload(); M.wait_for_function("window.SiAkad.S.logged===true",timeout=8000); check(True,"sesi bertahan setelah muat ulang")
    # logout
    M.evaluate("window.SiAkad.logout()"); M.wait_for_selector("#le",timeout=6000); check(M.evaluate("window.SiAkad.db.mhs.length")==0,"logout menghapus data dari memori browser")
    b.close()
finally:
  srv.kill()
print(f"\n{ok} lulus, {fail} gagal")
if errors: print("ERROR JS/console:"); [print("  -",e[:200]) for e in dict.fromkeys(errors)]
sys.exit(1 if fail else 0)
