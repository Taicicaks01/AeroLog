# AeroLog

[![Release](https://img.shields.io/badge/version-0.3.2-ff3d8b)](https://github.com/Taicicaks01/AeroLog/releases)
[![Platform](https://img.shields.io/badge/platform-Windows%20x64-0078d4)](https://github.com/Taicicaks01/AeroLog/releases)
[![Validation](https://img.shields.io/badge/validation-93%2F93%20PASS-2fbf71)](VALIDATION_REPORT.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

Aplikasi desktop (Windows) tingkat riset & industri untuk **melihat ulang dan menganalisis log penerbangan UAV ArduPilot DataFlash (`.BIN`)**,
dengan fokus khusus pada analisis sistem kendali (PID), respons transien, *actuator chattering/saturation*, dan spektrum getaran untuk penelitian, KRTI, skripsi, maupun tesis.

Semua pemrosesan dilakukan **100% lokal (offline-first)** di komputer — tidak perlu login dan tidak ada upload data ke cloud.

### Unduh Langsung (Tanpa Perlu Install Node.js)
Unduh file `.exe` siap pakai dari halaman [**GitHub Releases**](https://github.com/Taicicaks01/AeroLog/releases/latest):
- **`AeroLog-Setup-0.3.2.exe`** — Installer Windows (membuat *shortcut* Desktop & Start Menu).
- **`AeroLog-Portable-0.3.2.exe`** — Versi Portable (langsung klik dua kali untuk menjalankan tanpa instalasi).

---

## Fitur

| Tab | Isi |
|---|---|
| **Replay 3D** | Globe 3D (CesiumJS) dengan model pesawat (T-tail / V-tail otomatis dari `SERVOn_FUNCTION`) yang **aileron, elevator/ruddervator, rudder, dan propellernya bergerak sesuai log** (`AETR` → `RCOU` → `RCIN`), **Mode 3D Bench / Rig Test otomatis** (sikap `ATT` & servo tetap dianimasikan walau tanpa GPS), gerak dihaluskan dengan interpolasi Catmull-Rom, lintasan berwarna per flight mode, waypoint misi, kamera *Follow / Chase / Tail Cam / Bird View / Free*, mini-map 2D (Leaflet) yang bisa ditukar ke layar utama, attitude indicator dengan setpoint, stik RC, dan panel diagnostik |
| **Notifikasi & pesan sistem** | Banner di atas tampilan 3D: perubahan flight mode, pesan `MSG` (mission, *reached waypoint*), takeoff/landing, top speed/top altitude, serta kondisi kritis yang dihitung dari data: **stall risk** (airspeed < `ARSPD_FBW_MIN`), bank/pitch melebihi `LIM_*`, baterai rendah, getaran tinggi/clipping, GPS menurun, sink rate tinggi dekat tanah. Daftar lengkap ada di tombol **☰ Messages** (klik baris = loncat ke waktu itu) |
| **Timeline** | Mode **⌖ Lock** (kursor diam di tengah, pita timeline yang bergerak; drag = gulung waktu). Segmen flight mode, garis penanda takeoff/landing/top speed/top alt/waypoint/warning, **zoom** (scroll mouse atau tombol ＋/－/Fit), **geser** (Shift+scroll atau drag scrollbar), dan *Follow* (timeline ikut bergeser saat play). Semua pengaturan di tiap tab tetap tersimpan saat pindah tab |
| **Plot** | Tombol **⌖ Lock cursor** (garis waktu diam di tengah, grafik bergeser saat play; lebar jendela 5–120 s). Pilih pesan/kolom apa saja, beberapa panel dengan zoom tersinkron, preset (roll/pitch tracking, servo, baterai, dll.), overlay antar-log (tombol **+ Compare**, dengan time offset & tombol **⚡ Auto-sync** ke takeoff/mode), ekspor **CSV** dan **PNG gaya jurnal** |
| **Step Response** | Deteksi step setpoint otomatis & filter mode *closed-loop*, hitung **rise time (10–90%)**, delay time, peak time, **overshoot**, **settling time (±2%/±5% + pita minimum)**, **galat tunak (steady-state error)**, **IAE, ISE, ITAE, RMSE, MAE**, serta **chattering & saturasi servo**. Dilengkapi **Overlay kurva multi-ulangan/multi-log** (dengan pita *Mean ± SD* & normalisasi `(y − y₀)/Δ`), **rekap otomatis per kondisi uji**, ekspor **CSV**, **LaTeX (`booktabs`)**, dan **PNG jurnal** |
| **PID Terms** | Target vs actual rate (PIDR/PIDP/PIDY), kontribusi suku **P, I, D, FF**, output servo, **deteksi saturasi servo & integrator windup (`I ≈ ±IMAX`)**, statistik RMS per suku, dan gain dari parameter |
| **FFT / Vibration** | Spektrum amplitudo gyro/akselerometer (Hann window) beserta frekuensi puncak `> 1 Hz`, ditambah **Spektrogram Waktu-Frekuensi (STFT Heatmap)** interaktif |
| **Summary** | **Pemeriksa kesiapan data** (ATT lengkap, laju ≥ 50 Hz, tanpa dropout, satuan derajat, tanda sumbu benar, jumlah step, gain tercatat), **estimasi fase terbang otomatis** bila firmware tidak memiliki pesan `STAT`, durasi, jarak, ketinggian, kecepatan, baterai, getaran, GPS, RMS galat tracking (terbang & *closed-loop*), waktu per mode, event, misi |
| **Params & Sesi** | Tabel parameter, pencarian, perbandingan (diff) antar-log, serta **Simpan / Muat Sesi Analisis (`.aerolog.json`, `Ctrl+S`)** agar jendela step, tabel hasil lintas-log, dan susunan plot dapat dibuka kembali kapan saja |
| **Data Raw** | Tabel mentah per pesan dan ekspor CSV (satu pesan atau semua pesan) |

Kontrol kamera 3D: **drag kiri** = putar (di mode Free: geser peta), **scroll** = zoom/jarak kamera, **drag kanan / tengah / Ctrl+drag** = zoom/tilt.

Shortcut: `Space` = play/pause, `←`/`→` = mundur/maju 5 s (tambah `Shift` untuk 30 s), `Ctrl+O` = buka log,
`Ctrl+Shift+O` = tambah log untuk perbandingan, `Ctrl+S` = simpan sesi analisis (`.aerolog.json`), `F1` = bantuan tab aktif. Double-click di grafik untuk memindahkan waktu replay.

---

## Menjalankan dan mengembangkan (VS Code / Antigravity)

### 1. Prasyarat (sekali saja)
- **Node.js 20 LTS atau lebih baru**: unduh dari <https://nodejs.org> (pilih "LTS"), lalu install.
- Cek di terminal: `node -v` dan `npm -v`.

### 2. Install dependensi
Buka folder ini di VS Code, buka Terminal (`Ctrl+``), lalu jalankan:
```bash
npm install
```
Perintah ini mengunduh React, Electron, Cesium, dll. ke folder `node_modules/`, lalu menyalin aset Cesium ke `public/cesium/`.

### 3. Mode pengembangan (hot reload)
```bash
npm run dev        # membuka jendela Electron; perubahan kode langsung terlihat
npm run dev:web    # alternatif: jalan di browser biasa di http://localhost:5173
```

### 4. Membuat file installer Windows (.exe)
```bash
npm run dist
```
Hasilnya ada di folder `release/`:
- `AeroLog-Setup-x.y.z.exe`: installer (bisa memilih folder instalasi, membuat shortcut)
- `AeroLog-Portable-x.y.z.exe`: versi portable, langsung jalan tanpa install

> **Catatan:** `.apk` adalah format aplikasi **Android**. Untuk Windows, padanannya adalah `.exe` (installer/portable) seperti di atas.

### 5. Validasi (uji akurasi)
```bash
npm run validate                      # uji unit terhadap solusi analitik
npm run validate -- path\ke\LOG.BIN   # + bandingkan parser dengan pymavlink & metrik dengan numpy
```
Untuk perbandingan dengan referensi independen, install Python lalu `pip install pymavlink numpy`.
Hasilnya ditulis ke `VALIDATION_REPORT.md`. Uji end-to-end aplikasi (klik semua tab & ekspor) ada di `scripts/validate/e2e-electron.cjs`.

```bash
npm run test:analysis
```
Script ini menguji metrik step response terhadap sistem orde-2 analitik (ζ = 0.5, ωn = 4 rad/s).
Overshoot teori 16.30% dan peak time 0.907 s harus cocok dengan hasil hitungan.

---

## Struktur kode

```
electron/
  main.cjs            proses utama: jendela, menu, dialog buka/simpan, protokol app://
  preload.cjs         jembatan aman renderer <-> main (window.desktop)
src/
  App.jsx             kerangka aplikasi, tab persisten lintas-log, sesi analisis (.aerolog.json)
  lib/
    dfparser.js       parser DataFlash .BIN (FMT, float16 'g', FMTU/UNIT/MULT, multi-instance)
    parser.worker.js  parser dijalankan di Web Worker (UI tidak membeku)
    logmodel.js       FlightLog: series(), at(), mode, lintasan, estimasi terbang otomatis, syncAnchor()
    analysis.js       resampling, deteksi step, metrik step, IAE/ISE/ITAE, chattering, saturasi/windup,
                      overlay multi-ulangan, rekap kondisi & LaTeX, FFT, STFT spektrogram, statistik
    alerts.js         mesin notifikasi penerbangan & deteksi kondisi kritis (stall, bank, getaran, baterai)
    readiness.js      pemeriksa kesiapan data log untuk analisis kendali
    helpContent.js    teks bantuan per tab, tour interaktif, dan panduan skripsi
    prefs.js          penyimpanan preferensi localStorage (aerolog.*)
    modes.js          nama flight mode Plane/Copter/Rover, warna
    planeModel.js     model 3D pesawat (glTF) T-tail & V-tail dibuat dari kode
    clock.js          jam replay global
    save.js           simpan/buka file CSV, PNG, LaTeX (.tex), dan sesi JSON
  components/         Viewer3D (Cesium), MapView (Leaflet), Chart (uPlot), Timeline, Instruments, Tour
  tabs/               ReplayView, PlotTab, StepTab, PidTab, FftTab, SummaryTab, ParamsTab, DataTab
scripts/
  after-pack.mjs      pasang ikon & metadata versi ke .exe Windows
  copy-cesium.mjs     salin aset Cesium ke public/cesium/
  test-analysis.mjs   uji cepat metrik terhadap solusi analitik orde-2
  validate/           rangkaian validasi unit, referensi pymavlink/numpy, dan E2E Electron
```

Contoh menambah metrik baru: tulis fungsi di `src/lib/analysis.js`, lalu tampilkan di `src/tabs/StepTab.jsx`
(tambahkan juga ke array `COLS` supaya ikut masuk tabel dan CSV).

---

## Definisi metrik (untuk BAB 3/4)

Misalkan r(t) adalah setpoint (mis. `ATT.DesRoll`), y(t) adalah respons aktual (mis. `ATT.Roll`), e = r − y, dan t₀ adalah waktu step.
Data di-resample ke 100 Hz (interpolasi linear).

- **y₀** = rata-rata y selama *pre-step* (default 0.3 s) sebelum t₀; **r_f** = median r pada separuh akhir jendela; **Δ = r_f − y₀**
- **Rise time** t_r = t(90%) − t(10%), saat (y − y₀)/Δ mencapai 0.1 dan 0.9
- **Delay time** t_d = waktu sejak t₀ hingga 50%
- **Overshoot** M_p = max(0, (y_puncak − r_f)/Δ) × 100%; **peak time** t_p = waktu puncak sejak t₀
- **Settling time** t_s = waktu sejak t₀ hingga y tetap berada dalam pita ±tol di sekitar r_f, dengan
  **tol = max(band·|Δ|, pita minimum)** (band 2% atau 5%; *pita minimum* dalam derajat, bawaan di aplikasi **1°**,
  0 = tanpa batas bawah seperti versi ≤ 0.3.x). Contoh: step 15° dengan band 5% → 0.75° < 1°, sehingga pita yang dipakai ±1°.
  Ditulis *not settled* bila belum masuk pita sebelum jendela berakhir (atau keluar lagi dalam 0.2 s terakhir)
- **Galat tunak (steady-state error)** e_ss = r_f − rata-rata y pada **jendela e_ss** di akhir jendela analisis:
  T_ess detik terakhir (round(T_ess/dt) sampel) bila input *Jendela e_ss (s)* diisi, atau **20% akhir jendela** bila dikosongkan (bawaan);
  e_ss% = |e_ss| / |r_f − r₀| × 100% (hanya dihitung bila perubahan setpoint |r_f − r₀| ≥ 1° dan bukan skenario B, agar tidak terdistorsi jitter PWM stik)
- **IAE** = ∫|e|dt, **ISE** = ∫e²dt, **ITAE** = ∫(t − t₀)|e|dt, **RMSE** = √(ISE/T), dihitung dari t₀ sampai akhir jendela
- **Saturasi servo** = persentase sampel `RCOU` yang berada dalam margin ±15 µs dari batas `SERVOn_MIN` atau `SERVOn_MAX` selama jendela respons [t₀, t_akhir]; **integrator windup** ditandai saat |I| ≥ 0.95·`IMAX`

- **Chattering** = simpangan baku sampel (n − 1) dari selisih lebar pulsa servo antarsampel berurutan,
  Δu_k = u_k − u_(k−1) (µs), dihitung dari sampel mentah `RCOU` (tanpa resampling) pada kanal aileron dan elevator
  (dari `SERVOn_FUNCTION` = 4 dan 19; bawaan C1/C2). Selisih hanya diambil bila kedua sampel berada di rentang yang sama,
  sehingga perpindahan antar-segmen tidak ikut terhitung. Di tabel Step Response, chattering dihitung pada **jendela e_ss**
  (segmen tunak); kartu *Chattering FBWA vs MANUAL* menghitungnya per segmen mode dan gabungan per mode
- **Skenario B (pemulihan gangguan):** t₀ = saat pesan `MODE` berpindah dari MANUAL (0) ke FBWA (5);
  jendela = [t₀, min(t₀ + window maks, akhir segmen FBWA)], pre-step dibatasi agar tidak melewati awal segmen MANUAL.
  y₀ = simpangan aktual rata-rata sebelum t₀, r_f = setpoint FBWA yang tercatat (≈ 0° dengan stik di tengah);
  semua metrik lain memakai definisi yang sama dengan skenario A

**Deteksi step otomatis:** cari *plateau* (laju perubahan setpoint < 8 °/s selama ≥ *min hold*).
Sebuah step adalah transisi ≤ *max transisi* di antara dua plateau yang selisihnya ≥ *min amplitude*.
Jendela analisis juga bisa ditentukan manual dengan drag di grafik overview.

---

## Pesan log yang dipakai

Agar semua fitur berjalan, firmware FC perlu menulis pesan berformat ArduPilot (didahului `FMT`):

| Pesan | Kolom yang dipakai |
|---|---|
| `ATT` | DesRoll, Roll, DesPitch, Pitch, DesYaw, Yaw |
| `PIDR`, `PIDP`, `PIDY` | Tar, Act, P, I, D, FF |
| `POS` atau `GPS` | Lat, Lng, Alt (+ `ORGN` untuk home) |
| `GPS` | Spd, NSats, HDop |
| `RCIN`, `RCOU` | C1…C14 |
| `BARO`, `BAT`, `VIBE`, `IMU` | sesuai nama |
| `MODE`, `STAT`, `PARM`, `MSG`, `CMD` | mode, isFlying/Armed (`STAT` opsional — otomatis diestimasi bila tidak ada), parameter, pesan teks, misi |

`FMTU` + `UNIT` + `MULT` bersifat opsional, dipakai untuk menampilkan satuan.

---

## Riwayat Perubahan & Validasi
- Lihat [CHANGELOG.md](CHANGELOG.md) untuk daftar fitur baru dan perbaikan bug per versi.
- Lihat [VALIDATION_REPORT.md](VALIDATION_REPORT.md) untuk laporan uji akurasi algoritma terbaru.

---

## Lisensi pihak ketiga
CesiumJS (Apache-2.0), Leaflet (BSD-2), uPlot (MIT), React (MIT), Electron (MIT).
Citra satelit Esri World Imagery dan peta OpenStreetMap butuh koneksi internet. Tanpa internet, globe tetap tampil memakai tekstur bawaan Cesium (Natural Earth II).
