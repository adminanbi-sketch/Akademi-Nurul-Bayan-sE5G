// Internationalisasi antarmuka ANBI: terjemahan UI inti dan dukungan RTL.
window.SiAkad = window.SiAkad || {};
(function (App) {
  const DICT = {
    en: {
      "Dashboard":"Dashboard", "Pengumuman":"Announcements", "Mahasiswa":"Students", "Dosen":"Lecturers", "ID Card":"ID Card", "Mata Kuliah":"Courses", "Materi Kuliah":"Course Materials", "Absensi":"Attendance", "Kuis & Soal":"Quizzes & Questions", "UTS / Evaluasi":"Midterm / Assessment", "Setoran Tilawah":"Qur'an Recitation", "Latihan Baca":"Reading Practice", "Kamus Mufradat":"Vocabulary Dictionary", "Berkas":"Files", "Laporan":"Reports", "Notifikasi":"Notifications", "Pengaturan":"Settings", "Utama":"Main", "Data akademik":"Academic Data", "Perkuliahan":"Lectures", "Pembelajaran":"Learning", "Sistem":"System", "Menu":"Menu", "Perkecil menu":"Collapse menu", "Keluar":"Sign out", "Cari":"Search", "Cari materi...":"Search materials...", "Cari mata kuliah...":"Search courses...", "Preferensi tampilan & bahasa":"Appearance & language preferences", "Pengaturan ini tersimpan pada perangkat dan akun yang sedang digunakan.":"These preferences are saved on this device for the current account.", "Tema tampilan":"Appearance theme", "Ikuti sistem":"System default", "Terang":"Light", "Gelap":"Dark", "Ukuran teks":"Text size", "Kecil":"Small", "Normal":"Normal", "Besar":"Large", "Sangat besar":"Extra large", "Bahasa antarmuka":"Interface language", "Bahasa Indonesia":"Indonesian", "Aksesibilitas":"Accessibility", "Kurangi animasi":"Reduce motion", "Akun & keamanan":"Account & security", "Mode demo masih aktif.":"Demo mode is still active.", "Manajemen akun pengguna":"User account management", "Identitas & Aturan Akademik":"Institution & Academic Rules", "Nama Lembaga / Kampus":"Institution / Campus Name", "Tahun akademik / semester aktif":"Academic year / active semester", "Jumlah pertemuan per MK":"Sessions per course", "Minimal kehadiran (%)":"Minimum attendance (%)", "Bobot nilai akhir (total harus 100%)":"Final grade weights (total must be 100%)", "Simpan Pengaturan Akademik":"Save Academic Settings", "Backup & Pemulihan Data":"Data Backup & Restore", "Unduh backup (JSON)":"Download backup (JSON)", "Reset Semua Data":"Reset All Data", "Pilih mata kuliah":"Select a course", "Jadwal belum diatur":"Schedule not set", "Tambah materi":"Add material", "Simpan materi":"Save material", "Batal":"Cancel", "Pertemuan":"Session", "Berkas umum":"General files", "Kosong":"Empty", "materi":"materials", "Unduh":"Download", "Buka":"Open", "Tampilkan pertemuan kosong":"Show empty sessions", "Sembunyikan pertemuan kosong":"Hide empty sessions", "Belum ada materi untuk pertemuan ini.":"No materials for this session yet.", "Materi tidak ditemukan.":"No materials found.", "Gabung Zoom":"Join Zoom", "Tonton YouTube":"Watch YouTube", "Kehadiran":"Attendance", "Dosen belum membagikan materi untuk mata kuliah ini.":"The lecturer has not shared materials for this course yet.", "Belum ada mata kuliah.":"No courses available.", "Akun masuk:":"Signed-in account:", "Ubah kata sandi":"Change password", "Kata sandi baru":"New password", "Ulangi kata sandi baru":"Confirm new password", "Akses cepat dosen":"Lecturer shortcuts", "Akses cepat mahasiswa":"Student shortcuts", "Akses cepat":"Quick access", "Jadwal mengajar":"Teaching schedule", "Presensi":"Attendance entry", "Materi kuliah":"Course materials", "Penilaian":"Grading", "Jadwal saya":"My schedule", "Kehadiran per mata kuliah":"Attendance by course", "Mata kuliah saya":"My courses", "Daftar mata kuliah":"Course list", "Tugas & kuis":"Assignments & quizzes", "Nilai akademik":"Academic grades", "Total mahasiswa":"Total students", "Total dosen":"Total lecturers", "Kehadiran rata-rata":"Average attendance", "Aktivitas terbaru":"Recent activity", "Ringkasan akademik":"Academic overview", "Belum ada data":"No data available"
    },
    ar: {
      "Dashboard":"لوحة التحكم", "Pengumuman":"الإعلانات", "Mahasiswa":"الطلاب", "Dosen":"المحاضرون", "ID Card":"البطاقة الجامعية", "Mata Kuliah":"المقررات الدراسية", "Materi Kuliah":"مواد المقررات", "Absensi":"الحضور", "Kuis & Soal":"الاختبارات والأسئلة", "UTS / Evaluasi":"الاختبار النصفي والتقييم", "Setoran Tilawah":"تسميع القرآن", "Latihan Baca":"تدريب القراءة", "Kamus Mufradat":"قاموس المفردات", "Berkas":"الملفات", "Laporan":"التقارير", "Notifikasi":"الإشعارات", "Pengaturan":"الإعدادات", "Utama":"الرئيسية", "Data akademik":"البيانات الأكاديمية", "Perkuliahan":"الدراسة", "Pembelajaran":"التعلم", "Sistem":"النظام", "Menu":"القائمة", "Perkecil menu":"طي القائمة", "Keluar":"تسجيل الخروج", "Cari":"بحث", "Cari materi...":"ابحث عن المواد...", "Cari mata kuliah...":"ابحث عن المقررات...", "Preferensi tampilan & bahasa":"تفضيلات العرض واللغة", "Pengaturan ini tersimpan pada perangkat dan akun yang sedang digunakan.":"تُحفظ هذه التفضيلات على هذا الجهاز للحساب الحالي.", "Tema tampilan":"مظهر التطبيق", "Ikuti sistem":"حسب إعدادات الجهاز", "Terang":"فاتح", "Gelap":"داكن", "Ukuran teks":"حجم الخط", "Kecil":"صغير", "Normal":"عادي", "Besar":"كبير", "Sangat besar":"كبير جدًا", "Bahasa antarmuka":"لغة الواجهة", "Bahasa Indonesia":"الإندونيسية", "Aksesibilitas":"إمكانية الوصول", "Kurangi animasi":"تقليل الحركة", "Akun & keamanan":"الحساب والأمان", "Mode demo masih aktif.":"وضع التجربة لا يزال مفعّلًا.", "Manajemen akun pengguna":"إدارة حسابات المستخدمين", "Identitas & Aturan Akademik":"هوية المؤسسة واللوائح الأكاديمية", "Nama Lembaga / Kampus":"اسم المؤسسة / الجامعة", "Tahun akademik / semester aktif":"السنة الأكاديمية / الفصل الحالي", "Jumlah pertemuan per MK":"عدد لقاءات المقرر", "Minimal kehadiran (%)":"الحد الأدنى للحضور (%)", "Bobot nilai akhir (total harus 100%)":"أوزان الدرجة النهائية (المجموع ١٠٠٪)", "Simpan Pengaturan Akademik":"حفظ الإعدادات الأكاديمية", "Backup & Pemulihan Data":"نسخ البيانات واستعادتها", "Unduh backup (JSON)":"تنزيل نسخة احتياطية (JSON)", "Reset Semua Data":"إعادة ضبط جميع البيانات", "Pilih mata kuliah":"اختر مقررًا", "Jadwal belum diatur":"لم يتم تحديد الجدول", "Tambah materi":"إضافة مادة", "Simpan materi":"حفظ المادة", "Batal":"إلغاء", "Pertemuan":"اللقاء", "Berkas umum":"ملفات عامة", "Kosong":"فارغ", "materi":"مواد", "Unduh":"تنزيل", "Buka":"فتح", "Tampilkan pertemuan kosong":"إظهار اللقاءات الفارغة", "Sembunyikan pertemuan kosong":"إخفاء اللقاءات الفارغة", "Belum ada materi untuk pertemuan ini.":"لا توجد مواد لهذا اللقاء بعد.", "Materi tidak ditemukan.":"لم يتم العثور على مواد.", "Gabung Zoom":"الانضمام إلى Zoom", "Tonton YouTube":"مشاهدة YouTube", "Kehadiran":"الحضور", "Dosen belum membagikan materi untuk mata kuliah ini.":"لم يشارك المحاضر مواد هذا المقرر بعد.", "Belum ada mata kuliah.":"لا توجد مقررات متاحة.", "Akun masuk:":"الحساب الحالي:", "Ubah kata sandi":"تغيير كلمة المرور", "Kata sandi baru":"كلمة المرور الجديدة", "Ulangi kata sandi baru":"تأكيد كلمة المرور الجديدة", "Akses cepat dosen":"اختصارات المحاضر", "Akses cepat mahasiswa":"اختصارات الطالب", "Akses cepat":"وصول سريع", "Jadwal mengajar":"جدول التدريس", "Presensi":"تسجيل الحضور", "Materi kuliah":"مواد المقرر", "Penilaian":"التقييم", "Jadwal saya":"جدولي", "Kehadiran per mata kuliah":"الحضور حسب المقرر", "Mata kuliah saya":"مقرراتي", "Daftar mata kuliah":"قائمة المقررات", "Tugas & kuis":"الواجبات والاختبارات", "Nilai akademik":"الدرجات الأكاديمية", "Total mahasiswa":"إجمالي الطلاب", "Total dosen":"إجمالي المحاضرين", "Kehadiran rata-rata":"متوسط الحضور", "Aktivitas terbaru":"أحدث الأنشطة", "Ringkasan akademik":"ملخص أكاديمي", "Belum ada data":"لا توجد بيانات"
    }
  };
  const originalInline = new WeakMap();
  function translateText(root, lang) {
    const dict = DICT[lang]; if (!dict) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(node => {
      const raw = node.nodeValue, trimmed = raw.trim();
      if (dict[trimmed]) node.nodeValue = raw.replace(trimmed, dict[trimmed]);
    });
    root.querySelectorAll("[placeholder],[title],[aria-label]").forEach(el => {
      ["placeholder", "title", "aria-label"].forEach(attr => {
        const v = el.getAttribute(attr); if (v && dict[v]) el.setAttribute(attr, dict[v]);
      });
    });
  }
  function scaleFonts(root, scale) {
    const nodes = [root, ...root.querySelectorAll("*")];
    // Pulihkan nilai asli terlebih dahulu agar pengubahan berulang tidak menumpuk.
    nodes.forEach(el => {
      if (originalInline.has(el)) el.style.fontSize = originalInline.get(el);
    });
    nodes.forEach(el => {
      if (!originalInline.has(el)) originalInline.set(el, el.style.fontSize || "");
    });
    // Ukur pada skala dasar, kemudian terapkan skala secara konsisten termasuk px inline.
    const old = document.documentElement.style.getPropertyValue("--font-scale");
    document.documentElement.style.setProperty("--font-scale", "1");
    nodes.forEach(el => {
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (Number.isFinite(size) && size > 0) el.style.fontSize = `${Math.round(size * scale * 100) / 100}px`;
    });
    document.documentElement.style.setProperty("--font-scale", old || "1");
  }
  function refreshInterface() {
    const prefs = App.getPrefs ? App.getPrefs() : { language: "id", font: "normal" };
    const lang = prefs.language || "id", root = document.getElementById("root");
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    if (root) {
      root.dir = lang === "ar" ? "rtl" : "ltr";
      translateText(root, lang);
      scaleFonts(root, ({ small: .82, normal: 1, large: 1.12, xlarge: 1.24 })[prefs.font] || 1);
    }
    document.body.classList.toggle("reduce-motion", !!prefs.reduceMotion);
  }
  App.refreshInterface = refreshInterface;
})(window.SiAkad);
