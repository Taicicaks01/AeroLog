// Semua teks bantuan AeroLog (tour, bantuan per tab, panduan skripsi) dikumpulkan di file ini
// supaya mudah diedit tanpa menyentuh kode komponen.
//
// Format teks: string biasa; **tebal** ditulis dengan dua bintang, `kode` dengan backtick.
// Target tour adalah selector CSS, umumnya atribut data-tour="..." pada elemen UI.
// Langkah tour yang targetnya tidak ada/tersembunyi otomatis dilewati.

const T = (id) => `[data-tour="${id}"]`;

export const TOURS = {
  // Saat aplikasi pertama kali dibuka (belum ada log)
  welcome: {
    title: 'Selamat datang',
    steps: [
      { title: 'Selamat datang di AeroLog', body: 'AeroLog membuka dan menganalisis log ArduPilot DataFlash (`.BIN`) secara lokal — tanpa login dan tanpa upload.\n\nTour singkat ini menunjukkan cara memulai. Tour bisa dimatikan kapan saja di **Bantuan → Pengaturan**.' },
      { target: T('open'), title: 'Buka log', body: 'Klik **Open .BIN** (atau `Ctrl+O`) untuk memilih file log dari kartu SD atau folder.' },
      { target: T('drop'), title: 'Atau seret file ke sini', body: 'File `.BIN` juga bisa diseret (drag & drop) ke area ini. Tahan **Shift** saat menjatuhkan file untuk menambahkannya sebagai log pembanding.' },
      { target: T('help'), title: 'Menu bantuan', body: 'Panduan analisis skripsi, tour lagi, dan pengaturan ada di sini.\n\nSetelah log dibuka, tour lanjutan akan menjelaskan timeline, tab-tab, dan ekspor.' },
    ],
  },

  // Setelah log pertama berhasil dibuka
  main: {
    title: 'Tour utama',
    steps: [
      { title: 'Log berhasil dibuka', body: 'Berikut bagian-bagian utama AeroLog. Gunakan **Lanjut** / **Kembali** (atau tombol panah ← →), dan **Lewati** (Esc) untuk menutup tour.' },
      { target: T('open'), title: 'Buka log lain', body: 'Membuka log baru akan menggantikan log aktif. Log yang sudah dibuka tetap bisa dipilih dari daftar di kiri atas.' },
      { target: T('tabs'), title: 'Tab analisis', body: '**Replay 3D** — putar ulang penerbangan.\n**Plot** — grafik kolom apa saja.\n**Step Response** — rise time, overshoot, settling, e_ss, IAE/ISE/ITAE.\n**PID Terms** — suku P, I, D, FF.\n**FFT** — spektrum getaran.\n**Summary** — kesiapan data & ringkasan.\n**Params** / **Data Raw** — parameter dan tabel mentah.' },
      { target: T('timeline'), title: 'Timeline', body: 'Warna pita = flight mode. Klik atau drag di pita untuk memindahkan waktu replay. Scroll mouse = zoom, Shift+scroll = geser. Semua tab mengikuti waktu yang sama.' },
      { target: T('tl-controls'), title: 'Play / pause', body: '**Space** = play/pause, **← / →** = mundur/maju 5 s (tambah **Shift** untuk 30 s).' },
      { target: T('tl-right'), title: 'Zoom & kecepatan', body: '**＋ / －** zoom, **Fit** seluruh log, **Follow** timeline ikut kursor, **⌖ Lock** kursor diam di tengah, dan **SPEED** kecepatan putar ulang.' },
      { target: T('compare'), title: 'Bandingkan log', body: '**+ Compare** menambah log kedua untuk ditumpuk (overlay) di tab Plot (dilengkapi tombol **⚡ Auto** penyelarasan waktu), dibandingkan di Params, dan dikumpulkan lintas-log di tabel Step Response.' },
      { target: T('tab-step'), title: 'Ekspor hasil & sesi', body: 'Hasil siap pakai untuk skripsi/jurnal:\n• **CSV & LaTeX (.tex)** — tabel Step Response, rekap per kondisi (Mean ± SD), Plot, Summary, Data Raw.\n• **PNG gaya jurnal** — grafik Plot, Step Response, Overlay Multi-Ulangan, PID Terms, FFT.\n• **Simpan sesi (`Ctrl+S`)** — menyimpan seluruh progres analisis ke `.aerolog.json`.' },
      { target: T('tab-help'), title: 'Bantuan per tab', body: 'Tombol **?** di sebelah tab aktif (atau **F1**) membuka panel bantuan: fungsi tab, langkah pakai, arti setiap kolom/metrik, dan contoh kasus.' },
      { target: T('help'), title: 'Menu Bantuan', body: '**Panduan analisis skripsi** (skenario A dan B sampai ekspor), **Tampilkan tour lagi**, dan **Pengaturan** (sakelar tour otomatis). Tour singkat juga muncul saat sebuah tab dibuka pertama kali.' },
    ],
  },

  'tab.step': {
    title: 'Tour Step Response',
    steps: [
      { target: T('step-axis'), title: 'Pilih sumbu', body: 'Roll/Pitch memakai `ATT.DesRoll`/`ATT.Roll` dan `ATT.DesPitch`/`ATT.Pitch`. Pilih **Custom** untuk pasangan setpoint–aktual lain.' },
      { target: T('step-detect'), title: 'Deteksi step otomatis', body: 'Atur ambang deteksi (amplitudo minimum, lama plateau, lama transisi), lebar jendela, pita settling, dan durasi pre-step. Arahkan kursor ke setiap input untuk penjelasan singkat.' },
      { target: T('step-list'), title: 'Daftar step', body: 'Klik baris untuk menganalisis satu step. **Analisis semua → tabel** menghitung semua step sekaligus.' },
      { target: T('step-overview'), title: 'Overview', body: 'Pita biru = step terdeteksi, kuning = jendela aktif. **Drag** di grafik untuk memilih jendela manual (awal drag = waktu step).' },
      { target: T('step-window'), title: 'Jendela step', body: 'Respons dengan t = 0 di waktu step, penanda 10%/90%, puncak, dan settling. **+ Tambah ke tabel** menyimpan hasil, **PNG (jurnal)** mengekspor grafik.' },
      { target: T('step-metrics'), title: 'Metrik', body: 'Rise time, delay, peak time, overshoot, settling, galat tunak, serta indeks performa IAE/ISE/ITAE/RMSE/MAE untuk jendela aktif.' },
      { target: T('step-results'), title: 'Tabel hasil, Overlay & Rekap', body: 'Tabel tetap tersimpan walau Anda mengganti file log aktif. Tampilkan **Overlay Kurva Multi-Ulangan** (dengan pita Mean ± SD), lihat **Rekap per kondisi** otomatis (±15°/±25°), lalu ekspor ke **CSV**, **Rekap CSV**, atau **LaTeX (.tex)**.' },
    ],
  },

  'tab.plot': {
    title: 'Tour Plot',
    steps: [
      { target: T('plot-source'), title: 'Sumber log & Auto-sync', body: 'Bila ada log pembanding, pilih log sumber kolom dan klik **⚡ Auto** (atau isi **time offset**) agar kedua log sejajar ke waktu takeoff/mode.' },
      { target: T('plot-tree'), title: 'Daftar pesan & kolom', body: 'Klik nama pesan untuk membuka kolomnya, lalu klik kolom untuk menambahkannya ke **panel terpilih** (bingkai merah muda). Gunakan kotak cari untuk menyaring.' },
      { target: T('plot-toolbar'), title: 'Panel & preset', body: '**+ Panel kosong**, **Preset** (roll/pitch tracking, servo, baterai, …), **Reset zoom**, dan **⌖ Lock cursor** (grafik bergeser, garis waktu diam di tengah).' },
      { target: T('plot-panels'), title: 'Panel grafik', body: 'Drag = zoom (semua panel ikut), double-click = pindah waktu replay. Setiap panel punya tombol **CSV** dan **PNG** gaya jurnal; isi judul untuk ekspor.' },
    ],
  },

  'tab.pid': {
    title: 'Tour PID Terms',
    steps: [
      { title: 'PID Terms', body: 'Tab ini memecah keluaran pengendali rate menjadi suku **P, I, D, FF** dari pesan `PIDR`/`PIDP`/`PIDY`.' },
      { target: T('pid-axis'), title: 'Sumbu & lock', body: 'Pilih Roll, Pitch, atau Yaw. **⌖ Lock cursor** membuat grafik bergeser mengikuti waktu replay.' },
      { target: T('pid-track'), title: 'Target vs actual rate', body: 'Rate yang diminta pengendali sudut (`Tar`) dibandingkan rate gyro (`Act`).' },
      { target: T('pid-terms'), title: 'Kontribusi suku', body: 'Besar masing-masing suku P, I, D, FF. Drag untuk zoom — statistik di kanan mengikuti rentang zoom.' },
      { target: T('pid-servo'), title: 'Output servo', body: 'Lebar pulsa `RCOU` kanal yang berfungsi sebagai aileron/elevator/rudder (dari `SERVOn_FUNCTION`).' },
      { target: T('pid-stats'), title: 'Statistik & gain', body: 'Mean, RMS, min, max, dan **Share** (porsi RMS) tiap suku, serta gain yang tercatat di parameter.' },
    ],
  },

  'tab.summary': {
    title: 'Tour Summary',
    steps: [
      { target: T('sum-ready'), title: 'Kesiapan data', body: 'Pemeriksaan otomatis apakah log memenuhi syarat analisis kendali: ATT lengkap, laju ≥ 50 Hz, tanpa dropout, satuan derajat, tanda sumbu, jumlah step, dan gain tercatat. Cek ini setiap selesai uji terbang.' },
      { target: T('sum-export'), title: 'Ekspor ringkasan', body: '**Export CSV** menyimpan semua angka ringkasan dan waktu per flight mode.' },
      { target: T('sum-stats'), title: 'Ringkasan penerbangan', body: 'Durasi, waktu terbang, jarak, ketinggian, kecepatan, baterai, getaran, GPS, dan RMS galat tracking.' },
      { target: T('sum-modes'), title: 'Mode & event', body: 'Waktu per flight mode, serta daftar event dan pesan sistem. Klik baris event untuk melompat ke waktu itu.' },
      { target: T('sum-logs'), title: 'Log yang dimuat', body: 'Aktifkan atau tutup log yang sedang dibuka.' },
    ],
  },
};

// ---------------------------------------------------------------------------
// Bantuan per tab (tombol "?" di sebelah tab aktif, atau F1).
// fungsi: string · langkah: string[] · istilah: {k, en, d}[] · contoh: {judul, isi}[]
// ---------------------------------------------------------------------------
export const HELP = {
  replay: {
    title: 'Replay 3D',
    fungsi: 'Memutar ulang penerbangan di globe 3D: posisi dan sikap (attitude) pesawat, gerak aileron/elevator/rudder/propeller sesuai log, lintasan berwarna per flight mode, panel diagnostik, serta Mode 3D Bench / Rig Test otomatis bila log tidak memiliki GPS.',
    langkah: [
      'Tekan **Space** atau ▶ di timeline untuk memutar. Atur **SPEED** di kanan timeline.',
      'Pilih kamera: **Follow**, **Chase**, **Tail Cam**, **Bird View**, atau **Free**. Drag kiri = putar, scroll = zoom, drag kanan/tengah = tilt.',
      'Klik mini-map untuk menukar peta 2D dan tampilan 3D. Untuk log uji meja tanpa GPS, pesawat tetap tampil di atas garis kompas `N`.',
      'Buka **☰ Messages** untuk daftar notifikasi; klik baris untuk melompat ke waktu itu.',
    ],
    istilah: [
      { k: 'Attitude indicator', en: 'artificial horizon', d: 'Roll dan pitch aktual; penanda setpoint menunjukkan sudut yang diminta pengendali.' },
      { k: 'Stik RC', en: 'RC input', d: 'Posisi stik pilot dari `RCIN`.' },
      { k: 'Stall risk', en: 'stall risk', d: 'Airspeed di bawah `ARSPD_FBW_MIN`.' },
      { k: 'Clipping', en: 'IMU clipping', d: 'Akselerometer jenuh akibat getaran berlebih (`VIBE.Clip`).' },
    ],
    contoh: [
      { judul: 'Memeriksa respons saat mode berpindah', isi: 'Klik segmen FBWA di timeline, putar dengan kamera **Tail Cam**, lalu amati apakah aileron bergerak berlawanan dengan simpangan roll.' },
    ],
  },
  plot: {
    title: 'Plot',
    fungsi: 'Menggambar kolom log apa saja dalam beberapa panel dengan zoom tersinkron, termasuk overlay log pembanding, lalu mengekspornya ke CSV atau PNG gaya jurnal.',
    langkah: [
      'Klik panel untuk memilihnya (bingkai merah muda).',
      'Di daftar kiri, buka pesan (mis. `ATT`) lalu klik kolom (mis. `Roll`) untuk menambahkannya ke panel terpilih.',
      'Atau pilih **+ Preset…** (roll/pitch tracking, servo, baterai, …).',
      'Drag di grafik untuk zoom; semua panel ikut. **Reset zoom** untuk kembali.',
      'Isi judul panel, lalu klik **CSV** atau **PNG** di panel tersebut.',
    ],
    istilah: [
      { k: 'Panel terpilih', en: 'selected panel', d: 'Tujuan kolom yang diklik di daftar kiri.' },
      { k: 'Lock cursor', en: 'locked cursor', d: 'Garis waktu diam di tengah, grafik bergeser saat play; lebar jendela 5–120 s.' },
      { k: 'Time offset & ⚡ Auto', en: 'time offset / auto-align', d: 'Geseran waktu log pembanding (s); tombol ⚡ Auto menyelaraskan otomatis ke waktu takeoff atau mode closed-loop pertama.' },
      { k: 'PNG gaya jurnal', en: 'journal-style figure', d: 'Latar putih, sumbu berlabel, ukuran siap tempel ke dokumen.' },
    ],
    contoh: [
      { judul: 'Grafik tracking roll untuk BAB IV', isi: 'Preset **Roll tracking** → zoom ke rentang uji → judul "Respons roll FBWA" → **PNG**.' },
      { judul: 'Membandingkan dua penerbangan', isi: '**+ Compare** untuk log kedua → pilih sebagai **Sumber log** → klik `ATT.Roll` → atur **Time offset** sampai kedua kurva sejajar.' },
    ],
  },
  step: {
    title: 'Step Response',
    fungsi: 'Menghitung metrik step response (Skenario A) & pemulihan gangguan MANUAL → FBWA (Skenario B), mendeteksi saturasi servo & chattering, menampilkan overlay kurva multi-ulangan/multi-log, serta mengekspor rekap Mean ± SD ke CSV dan LaTeX.',
    langkah: [
      'Pilih **Sumbu** (Roll/Pitch, atau rate). Bila membuka banyak log, pilih log aktif tanpa takut tabel hasil terhapus.',
      'Untuk **Skenario A**, klik step di daftar **Step terdeteksi** atau **Analisis semua → tabel**. Untuk **Skenario B**, klik **Analisis pemulihan (MODE → FBWA)** → **Semua pemulihan → tabel**.',
      'Aktifkan **Tampilkan grafik overlay** untuk menumpuk semua kurva ulangan/gain pada sumbu `τ = t − t_step` beserta pita **Mean ± SD**.',
      'Periksa tabel **Rekapitulasi otomatis per kondisi uji** (±15°, ±25°), lalu ekspor ke **Export CSV**, **Rekap CSV**, **LaTeX (.tex)**, dan **PNG (jurnal)**.',
      'Gunakan **Bantuan → Simpan sesi analisis (`Ctrl+S`)** untuk menyimpan seluruh tabel dan pengaturan ke file `.aerolog.json`.',
    ],
    istilah: [
      { k: 'Setpoint akhir', en: 'final setpoint, r_f', d: 'Median setpoint pada separuh akhir jendela.' },
      { k: 'Δ respons', en: 'response amplitude, Δ', d: 'r_f − y₀, dengan y₀ = rata-rata aktual selama pre-step (pada Skenario B mencatat besar sudut gangguan awal).' },
      { k: 'Rise time', en: 'rise time, t_r', d: 'Waktu dari 10% ke 90% Δ.' },
      { k: 'Delay time', en: 'delay time, t_d', d: 'Waktu dari t = 0 sampai 50% Δ.' },
      { k: 'Peak time', en: 'peak time, t_p', d: 'Waktu dari t = 0 sampai puncak respons.' },
      { k: 'Overshoot', en: 'maximum overshoot, M_p', d: '(puncak − r_f)/Δ × 100%; 0 bila tidak melampaui.' },
      { k: 'Settling time', en: 'settling time, t_s', d: 'Waktu sampai respons tetap di dalam pita ±max(band·|Δ|, pita minimum) di sekitar r_f.' },
      { k: 'Galat tunak', en: 'steady-state error, e_ss', d: 'r_f − rata-rata aktual pada jendela e_ss; e_ss% hanya dihitung bila setpoint berubah ≥ 1° dan bukan Skenario B.' },
      { k: 'IAE / ISE / ITAE', en: 'integral of absolute / squared / time-weighted absolute error', d: '∫|e|dt, ∫e²dt, ∫t|e|dt sejak t = 0 sampai akhir jendela. Makin kecil makin baik.' },
      { k: 'Chattering & Saturasi', en: 'chattering & servo saturation', d: 'SD selisih pulsa RCOU antarsampel (µs) pada jendela e_ss, serta persentase waktu RCOU menyentuh batas SERVOn_MIN/MAX.' },
      { k: 'Mean ± SD', en: 'mean ± sample standard deviation', d: 'Rata-rata dan simpangan baku sampel (n − 1), otomatis dikelompokkan per kondisi uji.' },
    ],
    contoh: [
      { judul: 'Step roll +15°, 3 ulangan', isi: 'Sumbu Roll → Min amplitude 8° → klik 3 step +15° → **+ Tambah ke tabel** tiap step → baris Mean ± SD menjadi nilai untuk tabel BAB IV.' },
      { judul: 'Step tidak terdeteksi', isi: 'Setpoint dari stik pilot jarang benar-benar datar. Turunkan **Min hold** atau naikkan **Max transisi**, atau drag manual di Overview.' },
    ],
  },
  pid: {
    title: 'PID Terms',
    fungsi: 'Menampilkan rate target vs aktual dan kontribusi tiap suku pengendali (P, I, D, FF) dari pesan `PIDR`/`PIDP`/`PIDY`, beserta output servo dan gain di parameter.',
    langkah: [
      'Pilih sumbu **Roll**, **Pitch**, atau **Yaw**.',
      'Drag di salah satu grafik untuk zoom ke manuver yang ingin diperiksa; ketiga grafik ikut.',
      'Baca tabel statistik di kanan (mengikuti rentang zoom).',
      'Klik **PNG** untuk mengekspor grafik.',
    ],
    istilah: [
      { k: 'Tar / Act', en: 'target / actual rate', d: 'Rate sudut yang diminta dan yang terukur gyro (°/s).' },
      { k: 'P', en: 'proportional term', d: 'Sebanding dengan galat rate saat ini.' },
      { k: 'I', en: 'integral term', d: 'Akumulasi galat; menghilangkan galat tunak (trim).' },
      { k: 'D', en: 'derivative term', d: 'Sebanding dengan laju perubahan galat; meredam osilasi.' },
      { k: 'FF', en: 'feed-forward term', d: 'Langsung dari rate target, tanpa menunggu galat.' },
      { k: 'RMS', en: 'root mean square', d: 'Besar efektif suku pada rentang terpilih.' },
      { k: 'Share', en: 'RMS share', d: 'RMS suku / jumlah RMS semua suku — suku mana yang dominan.' },
      { k: 'Saturasi & Windup', en: 'actuator saturation & integrator windup', d: 'Pita merah menandai RCOU dalam ±15 µs dari batas MIN/MAX; pita kuning menandai suku I menyentuh ≥95% IMAX.' },
    ],
    contoh: [
      { judul: 'Osilasi roll kecil terus-menerus', isi: 'Zoom ke bagian berosilasi. Bila suku **D** dan **P** sama-sama besar dan berlawanan fase, gain mungkin terlalu tinggi; periksa juga FFT.' },
    ],
  },
  fft: {
    title: 'FFT / Vibration',
    fungsi: 'Menghitung spektrum amplitudo (Hann window) dan Spektrogram Waktu-Frekuensi (STFT) data gyro/akselerometer untuk mencari frekuensi getaran dominan (> 1 Hz) serta perubahannya terhadap waktu.',
    langkah: [
      'Centang sinyal yang ingin dianalisis (gyro/akselerometer per sumbu) di panel kiri.',
      'Pilih rentang: **Saat terbang**, **Seluruh log**, atau **Manual** (isi waktu awal–akhir).',
      'Baca frekuensi **Puncak dominan (> 1 Hz)** di panel kiri (komponen manuver lambat ≤ 1 Hz diabaikan otomatis).',
      'Amati kartu **Spektrogram Waktu-Frekuensi (STFT)** di bawah: geser kursor untuk membaca `(t, f, amp)` atau klik untuk melompat ke waktu tersebut.',
    ],
    istilah: [
      { k: 'Spektrum amplitudo', en: 'amplitude spectrum', d: 'Besar komponen sinus per frekuensi.' },
      { k: 'Hann window', en: 'Hann window', d: 'Jendela peredam kebocoran spektral.' },
      { k: 'Frekuensi puncak', en: 'peak frequency', d: 'Frekuensi dengan amplitudo terbesar.' },
      { k: 'Frekuensi Nyquist', en: 'Nyquist frequency', d: 'Setengah laju sampling; batas atas frekuensi yang bisa dilihat.' },
    ],
    contoh: [
      { judul: 'Getaran motor', isi: 'Puncak tajam yang naik-turun mengikuti throttle biasanya berasal dari propeller/motor yang tidak seimbang.' },
    ],
  },
  summary: {
    title: 'Summary',
    fungsi: 'Memeriksa kesiapan data untuk analisis kendali dan merangkum penerbangan (durasi, jarak, ketinggian, baterai, getaran, waktu per mode, event).',
    langkah: [
      'Baca kartu **Kesiapan data**: ✔ siap, ⚠ catatan, ✖ masalah.',
      'Perbaiki firmware/logging bila ada ✖ sebelum memakai data di BAB IV.',
      'Klik baris event untuk melompat ke waktu itu.',
      '**Export CSV** untuk menyimpan ringkasan.',
    ],
    istilah: [
      { k: 'Laju sampling', en: 'sample rate', d: 'Jumlah sampel per detik; analisis kendali membutuhkan ≥ 50 Hz.' },
      { k: 'Dropout', en: 'dropout', d: 'Celah waktu antarsampel yang jauh lebih panjang dari biasanya.' },
      { k: 'RMS galat tracking', en: 'RMS tracking error', d: 'Akar rata-rata kuadrat selisih setpoint dan aktual (tersedia untuk seluruh fase terbang dan khusus mode closed-loop).' },
      { k: 'Flight time', en: 'flight time', d: 'Lama terbang dari `STAT.isFlying`, atau diestimasi otomatis dari ketinggian/kecepatan/throttle bila firmware tidak memiliki `STAT`.' },
    ],
    contoh: [
      { judul: 'Setelah uji terbang', isi: 'Buka log → Summary. Bila "laju ATT < 50 Hz" muncul, naikkan laju logging ATT di firmware sebelum terbang ulang.' },
    ],
  },
  params: {
    title: 'Params',
    fungsi: 'Menampilkan parameter (`PARM`) log, dengan pencarian dan perbandingan (diff) antar-log.',
    langkah: ['Ketik nama parameter di kotak cari (mis. `RLL`, `PTCH`, `SERVO`).', 'Bila ada log pembanding, pilih di **Bandingkan dengan**; baris yang nilainya berbeda disorot, dan bisa disaring hanya yang berbeda.', '**Export CSV** untuk menyimpan daftar parameter.'],
    istilah: [
      { k: 'Gain', en: 'controller gain', d: 'Mis. `RLL2SRV_P`, `PTCH2SRV_P`, atau `RLL_RATE_P`.' },
      { k: 'Diff', en: 'parameter difference', d: 'Parameter yang nilainya berbeda antar-log.' },
    ],
    contoh: [{ judul: 'Mencatat gain untuk BAB III', isi: 'Cari `2SRV` untuk melihat semua gain roll/pitch yang dipakai saat terbang.' }],
  },
  data: {
    title: 'Data Raw',
    fungsi: 'Tabel mentah per pesan log dan ekspor CSV (satu pesan atau semua pesan).',
    langkah: ['Pilih pesan di daftar.', 'Gulir tabel; kolom waktu dalam detik sejak awal log.', 'Klik **Export CSV** untuk pesan ini atau semua pesan.'],
    istilah: [
      { k: 'TimeUS', en: 'timestamp (µs)', d: 'Waktu sejak boot FC dalam mikrodetik.' },
      { k: 'Instance', en: 'multi-instance', d: 'Pesan dengan beberapa sensor sejenis, mis. `IMU[0]`, `IMU[1]`.' },
    ],
    contoh: [{ judul: 'Olah lanjut di Python/Excel', isi: 'Ekspor `ATT` dan `RCOU` ke CSV, lalu olah dengan pandas atau Excel.' }],
  },
};

// Tooltip singkat untuk input di panel kiri Step Response.
export const STEP_TIPS = {
  axis: 'Pasangan setpoint–aktual yang dianalisis. Roll/Pitch: ATT.DesRoll/Roll dan ATT.DesPitch/Pitch; rate: PIDR/PIDP Tar/Act.',
  customR: 'Kolom setpoint (format PESAN.Kolom), mis. ATT.DesRoll.',
  customY: 'Kolom respons aktual (format PESAN.Kolom), mis. ATT.Roll.',
  minAmp: 'Selisih minimum antara dua plateau setpoint agar dianggap step.',
  minHold: 'Lama minimum setpoint harus datar (plateau) sebelum dan sesudah step.',
  maxTrans: 'Lama maksimum perpindahan setpoint dari plateau lama ke plateau baru.',
  window: 'Panjang maksimum jendela analisis setelah t = 0.',
  band: 'Lebar pita settling relatif terhadap |Δ| (±2% atau ±5%).',
  minBand: 'Batas bawah lebar pita settling dalam satuan sudut (bawaan 1°, sehingga step kecil tetap memakai toleransi realistis ±1°).',
  essWin: 'Durasi di akhir jendela untuk menghitung rata-rata galat tunak e_ss (kosongkan = 20% akhir jendela).',
  pre: 'Durasi sebelum t = 0 untuk menghitung nilai awal y₀ dan r₀ (rata-rata).',
  onlyFlying: 'Hanya pakai step saat terbang (dari STAT.isFlying atau estimasi otomatis ketinggian/kecepatan/throttle).',
  recovery: 'Deteksi otomatis semua perpindahan MODE MANUAL (0) → FBWA (5) untuk analisis pemulihan gangguan (Skenario B).',
  chatCh: 'Kanal RCOU yang terhubung ke servo aileron/elevator (otomatis dibaca dari SERVOn_FUNCTION = 4 dan 19).',
  chatSkip: 'Abaikan beberapa detik awal tiap segmen mode agar gerak transisi perubahan mode tidak ikut dihitung sebagai chattering.',
  analyzeAll: 'Hitung metrik semua step di daftar dan tambahkan ke tabel hasil.',
};

// ---------------------------------------------------------------------------
// Panduan analisis skripsi (Bantuan → Panduan analisis skripsi)
// ---------------------------------------------------------------------------
export const GUIDE = {
  title: 'Panduan analisis skripsi',
  intro: 'Alur analisis data uji terbang untuk BAB IV: **skenario A** (perintah sudut / step) dan **skenario B** (pemulihan gangguan setelah pindah MANUAL → FBWA), sampai tabel CSV dan grafik PNG. Kerjakan per log, satu kondisi per sesi tabel.',
  sections: [
    {
      title: '1. Persiapan',
      steps: [
        { title: 'Buka log', body: '**Open .BIN** (`Ctrl+O`) dan pilih file dari kartu SD. Beri nama file yang jelas (mis. `A_roll15_ulangan1.BIN`) supaya kolom *Log* di tabel mudah dibaca.' },
        { title: 'Periksa kesiapan data', body: 'Tab **Summary** → kartu *Kesiapan data*. Semua butir harus ✔ (ATT ≥ 50 Hz, tanpa dropout, satuan derajat, tanda sumbu benar). Perbaiki firmware dan terbang ulang bila ada ✖.' },
        { title: 'Cari segmen uji', body: 'Lihat warna mode di **timeline** dan daftar *Event & pesan sistem* di Summary (baris `Mode → FBWA`). Klik baris untuk melompat ke waktu itu.' },
      ],
    },
    {
      title: '2. Skenario A — step otomatis',
      lead: 'Perintah sudut berbentuk step pada `ATT.DesRoll` / `ATT.DesPitch` (±15° dan ±25°, 3 ulangan). t = 0 adalah perubahan setpoint.',
      steps: [
        { title: 'Pilih sumbu', body: 'Tab **Step Response** → *Sumbu* = **Roll** (atau **Pitch**).' },
        { title: 'Atur deteksi', body: '*Min amplitude* sedikit di bawah besar step (mis. 8° untuk step 15°), *Settling band* ±5%, *Pre-step* 0.3 s. *Window maks* cukup panjang agar respons sempat tunak (mis. 4–6 s).' },
        { title: 'Periksa step terdeteksi', body: 'Pastikan jumlah step di daftar kiri sesuai rencana uji. Klik tiap step dan periksa grafik *Step window*: setpoint harus datar setelah step. Bila tidak terdeteksi, drag manual di *Overview* mulai tepat di perubahan setpoint.' },
        { title: 'Kumpulkan hasil', body: 'Klik **+ Tambah ke tabel** untuk tiap step yang valid (atau **Analisis semua → tabel** lalu hapus baris yang tidak valid dengan ×). Satu kondisi (mis. roll +15°) per tabel agar baris **Mean ± SD** langsung menjadi nilai rekap.' },
        { title: 'Ekspor', body: '**Export CSV** → buka di Excel. Simpan grafik step yang mewakili dengan **PNG (jurnal)**. Kosongkan tabel sebelum kondisi berikutnya.' },
      ],
      notes: [
        'Rekap per kondisi: rata-rata ± simpangan baku sampel (n − 1) dari 3 ulangan — sudah dihitung pada baris **Mean ± SD** dan baris MEAN/STD di CSV.',
        'Overshoot dan settling dihitung terhadap r_f (median setpoint separuh akhir jendela), bukan terhadap nilai perintah nominal.',
      ],
    },
    {
      title: '3. Skenario B — pemulihan gangguan',
      lead: 'Setpoint tetap 0°. Pesawat disimpangkan di MANUAL, lalu mode dipindah ke FBWA. t = 0 = saat pesan `MODE` berpindah dari MANUAL (0) ke FBWA (5); nilai awal = simpangan aktual sebelum t = 0.',
      steps: [
        { title: 'Deteksi otomatis perpindahan mode', body: 'Di panel kiri **Step Response**, klik tombol **Analisis pemulihan (MODE → FBWA)**. Daftar seluruh transisi MANUAL → FBWA beserta sudut awal `y(t₀)` langsung muncul.' },
        { title: 'Periksa & kumpulkan', body: 'Klik tiap baris untuk memeriksa kurva pemulihan menuju 0°, lalu klik **+ Tambah ke tabel** atau **Semua pemulihan → tabel**.' },
        { title: 'Overlay & Rekap', body: 'Aktifkan **Tampilkan grafik overlay** untuk membandingkan konsistensi 3 ulangan, dan lihat tabel **Rekap per kondisi** di bawah tabel utama.' },
        { title: 'Ekspor', body: '**Export CSV**, **Rekap CSV**, atau **LaTeX (.tex)** untuk tabel BAB IV, serta **PNG (jurnal)** untuk grafik.' },
      ],
      notes: [
        'Untuk skenario B, e_ss% otomatis dikosongkan (—) agar tidak terdistorsi jitter stik RC; laporkan e_ss dalam derajat dan Δ respons (°) sebagai sudut gangguan awal.',
      ],
    },
    {
      title: '4. Ekspor, Sesi & BAB IV',
      steps: [
        { title: 'Rekap CSV & LaTeX', body: 'Selain **Export CSV** lengkap, tombol **Rekap CSV** dan **LaTeX (.tex)** langsung mengekspor tabel Mean ± SD per kondisi uji (Log × Skenario × Sumbu × Amplitudo).' },
        { title: 'Grafik respons & overlay', body: '**PNG (jurnal)** mengekspor satu respons step; **PNG Overlay (jurnal)** mengekspor tumpukan beberapa ulangan/gain sekaligus dengan pita Mean ± SD.' },
        { title: 'Simpan sesi analisis', body: 'Tekan `Ctrl+S` (**Bantuan → Simpan sesi analisis**) untuk menyimpan file `.aerolog.json` berisi seluruh tabel hasil, pilihan jendela, offset log, dan panel plot agar mudah dibuka kembali saat revisi.' },
      ],
    },
  ],
};
