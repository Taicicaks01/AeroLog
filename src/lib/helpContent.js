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
      { target: T('help'), title: 'Menu bantuan', body: 'Tour lagi, bantuan per tab, panduan analisis skripsi, dan pengaturan ada di sini.\n\nSetelah log dibuka, tour lanjutan akan menjelaskan timeline, tab-tab, dan ekspor.' },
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
      { target: T('compare'), title: 'Bandingkan log', body: '**+ Compare** menambah log kedua untuk ditumpuk (overlay) di tab Plot, dibandingkan di Params, dan dikumpulkan di tabel Step Response.' },
      { target: T('tab-step'), title: 'Ekspor hasil', body: 'Hasil bisa diekspor untuk BAB IV:\n• **CSV** — tabel Step Response (mean ± SD), panel Plot, Summary, Data Raw.\n• **PNG gaya jurnal** — grafik Plot, Step Response, dan PID Terms.' },
      { target: T('help'), title: 'Butuh bantuan?', body: 'Menu ini berisi **Tampilkan tour lagi** dan **Pengaturan** (sakelar tour otomatis). Tour singkat juga muncul saat sebuah tab dibuka pertama kali.' },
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
      { target: T('step-results'), title: 'Tabel hasil', body: 'Kumpulkan beberapa ulangan; baris **Mean ± SD** (SD sampel, n − 1) muncul otomatis. **Export CSV** untuk Excel/Word.' },
    ],
  },

  'tab.plot': {
    title: 'Tour Plot',
    steps: [
      { target: T('plot-source'), title: 'Sumber log', body: 'Bila ada log pembanding, pilih log sumber kolom dan atur **time offset** agar kedua log sejajar.' },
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
