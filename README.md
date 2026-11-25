# AeroLog

Aplikasi desktop (Windows) untuk **melihat ulang dan menganalisis log penerbangan ArduPilot DataFlash (`.BIN`)**,
dengan fokus pada analisis sistem kendali (PID) untuk penelitian, skripsi, maupun tesis.

Semua pemrosesan dilakukan **lokal** di komputer. Tidak perlu login dan tidak ada upload.

---

## Fitur

| Tab | Isi |
|---|---|
| **Replay 3D** | Globe 3D (CesiumJS) dengan model pesawat (T-tail / V-tail otomatis dari `SERVOn_FUNCTION`) yang **aileron, elevator/ruddervator, rudder, dan propellernya bergerak sesuai log** (`AETR` → `RCOU` → `RCIN`), gerak dihaluskan dengan interpolasi Catmull-Rom, lintasan berwarna per flight mode, waypoint misi, kamera *Follow / Chase / Tail Cam / Bird View / Free* (bisa diputar, di-zoom, dan digeser dengan mouse), mini-map 2D (Leaflet) yang bisa ditukar ke layar utama, attitude indicator dengan setpoint, stik RC, dan panel diagnostik (baterai, barometer, control tuning, servo, getaran) |
| **Notifikasi & pesan sistem** | Banner di atas tampilan 3D: perubahan flight mode, pesan `MSG` (mission, *reached waypoint*), takeoff/landing, top speed/top altitude, serta kondisi kritis yang dihitung dari data: **stall risk** (airspeed < `ARSPD_FBW_MIN`), bank/pitch melebihi `LIM_*`, baterai rendah, getaran tinggi/clipping, GPS menurun, sink rate tinggi dekat tanah. Daftar lengkap ada di tombol **☰ Messages** (klik baris = loncat ke waktu itu) |
| **Timeline** | Mode **⌖ Lock** (kursor diam di tengah, pita timeline yang bergerak; drag = gulung waktu). Segmen flight mode, garis penanda takeoff/landing/top speed/top alt/waypoint/warning, **zoom** (scroll mouse atau tombol ＋/－/Fit), **geser** (Shift+scroll atau drag scrollbar), dan *Follow* (timeline ikut bergeser saat play). Semua pengaturan di tiap tab tetap tersimpan saat pindah tab |
| **Plot** | Tombol **⌖ Lock cursor** (garis waktu diam di tengah, grafik bergeser saat play; lebar jendela 5–120 s). Pilih pesan/kolom apa saja, beberapa panel dengan zoom tersinkron, preset (roll/pitch tracking, servo, baterai, dll.), overlay antar-log (tombol **+ Compare**, dengan time offset), ekspor **CSV** dan **PNG gaya jurnal** |
| **Step Response** | Deteksi step setpoint otomatis, lalu hitung **rise time (10–90%)**, delay time, peak time, **overshoot**, **settling time (±2%/±5%)**, **galat tunak (steady-state error)**, dan **IAE, ISE, ITAE, RMSE, MAE**. Hasil dikumpulkan ke tabel (mean ± SD) dan bisa diekspor ke CSV |
| **PID Terms** | Target vs actual rate (PIDR/PIDP/PIDY), kontribusi suku **P, I, D, FF**, output servo, statistik RMS per suku, dan gain dari parameter |
| **FFT / Vibration** | Spektrum amplitudo gyro/akselerometer (Hann window) beserta frekuensi puncak |
| **Summary** | **Pemeriksa kesiapan data**: apakah log (mis. dari firmware sendiri) memenuhi syarat analisis kendali (ATT lengkap, laju ≥ 50 Hz, tanpa dropout, satuan derajat, tanda sumbu benar, jumlah step, gain tercatat).<br> Durasi, flight time, jarak, ketinggian maksimum, kecepatan, baterai, getaran, GPS, RMS galat tracking, waktu per mode, event, misi |
| **Params** | Tabel parameter, pencarian, perbandingan (diff) antar-log |
| **Data Raw** | Tabel mentah per pesan dan ekspor CSV (satu pesan atau semua pesan) |

Kontrol kamera 3D: **drag kiri** = putar (di mode Free: geser peta), **scroll** = zoom/jarak kamera, **drag kanan / tengah / Ctrl+drag** = zoom/tilt.

Shortcut: `Space` = play/pause, `←`/`→` = mundur/maju 5 s (tambah `Shift` untuk 30 s), `Ctrl+O` = buka log,
`Ctrl+Shift+O` = tambah log untuk perbandingan. Double-click di grafik untuk memindahkan waktu replay.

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
  App.jsx             kerangka aplikasi, tab, pemuatan file, loop playback
  lib/
    dfparser.js       parser DataFlash .BIN (FMT, FMTU/UNIT/MULT, multi-instance)
    parser.worker.js  parser dijalankan di Web Worker (UI tidak membeku)
    logmodel.js       FlightLog: series(), at(), mode, lintasan, event, misi
    analysis.js       resampling, deteksi step, metrik step, IAE/ISE/ITAE, FFT, statistik
    modes.js          nama flight mode Plane/Copter/Rover, warna
    planeModel.js     model 3D pesawat (glTF) dibuat dari kode
    clock.js          jam replay global
    save.js           simpan file / CSV
  components/         Viewer3D (Cesium), MapView (Leaflet), Chart (uPlot), Timeline, Instruments
  tabs/               satu file per tab
scripts/
  copy-cesium.mjs     salin aset Cesium
  test-analysis.mjs   uji metrik terhadap solusi analitik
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
- **Settling time** t_s = waktu sejak t₀ hingga y tetap berada dalam pita ±band·|Δ| di sekitar r_f (band 2% atau 5%).
  Ditulis *not settled* bila belum masuk pita sebelum jendela berakhir
- **Galat tunak (steady-state error)** e_ss = r_f − rata-rata y pada 20% akhir jendela; e_ss% = |e_ss| / |r_f − r₀| × 100%
- **IAE** = ∫|e|dt, **ISE** = ∫e²dt, **ITAE** = ∫(t − t₀)|e|dt, **RMSE** = √(ISE/T), dihitung dari t₀ sampai akhir jendela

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
| `MODE`, `STAT`, `PARM`, `MSG`, `CMD` | mode, isFlying/Armed, parameter, pesan teks, misi |

`FMTU` + `UNIT` + `MULT` bersifat opsional, dipakai untuk menampilkan satuan.

---

## Lisensi pihak ketiga
CesiumJS (Apache-2.0), Leaflet (BSD-2), uPlot (MIT), React (MIT), Electron (MIT).
Citra satelit Esri World Imagery dan peta OpenStreetMap butuh koneksi internet. Tanpa internet, globe tetap tampil memakai tekstur bawaan Cesium (Natural Earth II).
