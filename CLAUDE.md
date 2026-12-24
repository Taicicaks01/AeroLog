# CLAUDE.md — AeroLog (Flight Log Analyzer)

Panduan untuk Claude Code yang bekerja di repositori ini. Detail fitur dan definisi metrik ada di [README.md](README.md); file ini merangkum hal yang wajib diketahui sebelum mengubah kode.

## Proyek

- Aplikasi desktop Windows (Electron 33 + React 18 + Vite 5) untuk membuka dan menganalisis log ArduPilot DataFlash `.BIN`, dibuat oleh Wayan.
- Dipakai untuk analisis data **skripsi**: "Rancang Bangun Sistem Kendali PID Berbasis ESP32-S3 untuk Stabilisasi Roll dan Pitch Pesawat Fixed-Wing". Log berasal dari firmware FC buatan sendiri (format ArduPlane: ATT/PIDR/PIDP/RCIN/RCOU 100 Hz, IMU/BARO 50 Hz, BAT/VIBE 10 Hz, MODE, MSG, PARM; **tidak ada pesan STAT**).
- Semua pemrosesan lokal, tanpa login dan tanpa upload.
- Bahasa UI, komentar, dan dokumentasi: **Bahasa Indonesia**. Istilah teknis ditulis dengan istilah Inggris di dalam kurung bila perlu, mis. "galat tunak (steady-state error)".

## Perintah

```bash
npm install            # sekali; postinstall menyalin aset Cesium ke public/cesium/
npm run dev            # Electron + hot reload
npm run dev:web        # di browser, http://localhost:5173
npm run test:analysis  # uji metrik step response terhadap sistem orde-2 analitik
npm run validate       # 56 uji; tambah path .BIN untuk dibandingkan dengan pymavlink/numpy
npm run dist           # installer + portable .exe di release/
```

Jalankan `npm run test:analysis` dan `npm run validate` setiap mengubah `src/lib/analysis.js`, `dfparser.js`, atau `logmodel.js`. Akurasi metrik adalah syarat utama karena hasilnya masuk BAB IV skripsi.

## Struktur

- `electron/main.cjs` (jendela, menu, dialog), `electron/preload.cjs` (`window.desktop`).
- `src/App.jsx` — kerangka, daftar `TABS`, pemuatan file, loop playback.
- `src/lib/` — logika murni tanpa UI:
  - `dfparser.js` (parser `.BIN` termasuk `float16` `'g'` & proteksi `FMT` korup, jalan di `parser.worker.js`)
  - `logmodel.js` (`FlightLog`: `series()`, `at()`, mode, event, `buildFlightSegments()` estimasi terbang otomatis tanpa `STAT`, `syncAnchor()`)
  - `analysis.js` (resampling 100 Hz, `detectSteps`, `stepMetrics`, IAE/ISE/ITAE, `chattering`, `detectSaturation`, `groupStepResults`, `toLatexTable`, `buildStepOverlay`, FFT `spectrum`, `dominantPeak`, STFT `spectrogram`, `stats`, `alignSeries`)
  - `clock.js` (waktu replay global), `save.js` (ekspor CSV/PNG/LaTeX & buka/simpan sesi `.aerolog.json`).
- `src/components/` — Chart (uPlot), Timeline, Viewer3D (Cesium), MapView (Leaflet), Instruments.
- `src/tabs/` — satu file per tab: ReplayView, PlotTab, StepTab, PidTab, FftTab, SummaryTab, ParamsTab, DataTab.

## Aturan

1. Logika perhitungan baru ditulis sebagai fungsi murni di `src/lib/` (bisa diuji di Node tanpa UI), lalu dipanggil dari tab. Tambahkan uji di `scripts/validate/unit.mjs` untuk setiap metrik baru.
2. Kolom baru di tabel Step Response harus juga masuk array `COLS` agar ikut ke tabel dan ekspor CSV.
3. Jangan mengubah definisi metrik yang sudah tervalidasi tanpa memperbarui README bagian "Definisi metrik" dan menjalankan ulang validasi.
4. Pengaturan pengguna (preferensi, status tour, opsi analisis) disimpan di `localStorage` dengan kunci berawalan `aerolog.`; selalu bungkus akses `localStorage` dengan try/catch dan beri nilai bawaan.
5. Fitur tidak boleh membutuhkan internet. Peta dan citra satelit boleh online, tetapi aplikasi harus tetap jalan tanpa koneksi.
6. Jangan menambah dependensi berat tanpa alasan kuat; utamakan React + CSS yang sudah ada (`src/styles.css`).
7. Naikkan versi di `package.json` setiap rilis `.exe` baru dan catat perubahannya di README.

## Kebutuhan analisis skripsi (acuan BAB III)

- Skenario A (perintah sudut): step `ATT.DesRoll`/`ATT.DesPitch` ±15° dan ±25°, 3 ulangan; t = 0 dari perubahan setpoint.
- Skenario B (pemulihan gangguan): setpoint tetap 0°, t = 0 adalah saat pesan `MODE` berpindah dari MANUAL (0) ke FBWA (5); nilai awal = simpangan aktual sebelum t = 0.
- Settling time: pita ±5% dari |Δ| tetapi tidak lebih sempit dari ±1°.
- Steady-state error: rata-rata galat pada jendela akhir segmen (durasi mengikuti BAB III).
- Chattering: simpangan baku perubahan lebar pulsa `RCOU` antarsampel pada segmen tunak, dibandingkan antara FBWA dan MANUAL.
- Rekap per kondisi: rata-rata ± simpangan baku (n − 1) dari 3 ulangan, diekspor ke CSV.
