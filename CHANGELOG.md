# Changelog

Semua perubahan penting pada proyek **AeroLog** dicatat di file ini.

## [0.3.2] — 2026-12-25

### Fitur Baru
- **Estimasi Fase Terbang Otomatis Tanpa `STAT`**: Mendeteksi segmen *takeoff → landing* secara otomatis dari kombinasi ketinggian (`BARO`/`POS`), kecepatan (`GPS`/`ARSP`), dan *throttle* (`RCOU`/`AETR`) untuk firmware FC kustom (mis. ESP32-S3) yang tidak memiliki pesan `STAT`.
- **RMS Galat Tracking Closed-Loop**: Tab *Summary* kini menampilkan RMS galat tracking khusus pada segmen mode *closed-loop* (selain `MANUAL`) di samping RMS seluruh fase terbang.
- **Overlay Kurva Multi-Ulangan / Multi-Log**: Tab *Step Response* dapat menumpuk seluruh kurva respons pada sumbu waktu relatif `τ = t − t_step` lengkap dengan opsi normalisasi `(y − y₀)/Δ`, pita **Mean ± 1 SD**, dan ekspor PNG gaya jurnal.
- **Rekapitulasi Otomatis per Kondisi Uji & Ekspor LaTeX (`booktabs`)**: Mengelompokkan hasil uji secara otomatis per `(Log, Skenario, Sumbu, Kelas Amplitudo ±15°/±25°)` beserta ekspor **Rekap CSV** dan **LaTeX (`.tex`)**.
- **Deteksi Saturasi Servo & Integrator Windup**: Menandai interval saturasi `RCOU` terhadap `SERVOn_MIN`/`MAX` (pita merah) serta *integrator windup* `I ≈ ±IMAX` (pita kuning) di tab *Step Response* dan *PID Terms*.
- **Spektrogram Waktu-Frekuensi (STFT Heatmap)**: Heatmap STFT interaktif di tab *FFT / Vibration* dengan pilihan panjang jendela (`64–512 pt`), skala dB/linear, klik untuk *seek* waktu replay, dan ekspor PNG.
- **Mode 3D Bench / Rig Test (Tanpa GPS)**: Model pesawat 3D tetap muncul di atas sumbu kompas `N` dan menganimasikan sikap `ATT` serta permukaan kendali untuk log uji meja tanpa GPS.
- **Auto-Sync Time Offset Antar-Log**: Tombol **⚡ Auto** di tab *Plot* menyelaraskan geseran waktu log pembanding secara otomatis ke waktu *takeoff* atau transisi mode *closed-loop* pertama.
- **Simpan & Muat Sesi Analisis (`.aerolog.json`)**: Pintasan `Ctrl+S` dan menu untuk menyimpan serta memulihkan tabel hasil lintas-log, pilihan jendela step, *time offset*, dan konfigurasi panel plot.
- **Dukungan Tipe DataFlash `float16` (`g`)**: Kompatibel dengan format log ArduPilot 4.5+.

### Perbaikan Bug
- **Skenario B `e_ss (%)`**: Mencegah nilai `e_ss (%)` meledak akibat *jitter* PWM stik RC ketika setpoint tidak berubah (`|r_f − r₀| < 1°` atau Skenario B kini mengembalikan `null`/`—`), serta menambahkan kolom `Δ respons (°)` (`r_f − y₀`).
- **Settling Time pada Akhir Data**: Mencegah positif palsu *settling time* apabila jendela analisis melewati akhir data log (`NaN`).
- **Puncak Dominan FFT (`> 1 Hz`) & Dual-IMU**: Memperbaiki pencarian frekuensi puncak agar mengabaikan komponen manuver `≤ 1 Hz`, serta memperbaiki sinkronisasi checkbox pada log multi-IMU (`IMU[0]`, `IMU[1]`).
- **Proteksi Tab Summary**: Mencegah `TypeError` bila pesan `ATT` tidak memiliki kolom `DesRoll` atau `DesPitch`.
- **Persistensi Lintas-Log & Nama File Kembar**: Mengganti log aktif tidak lagi menghapus isi tabel hasil *Step Response* maupun susunan panel *Plot*, serta memberi label pembeda otomatis bila membuka dua file `.BIN` bernama sama dari folder berbeda.
- **Rentang `alignSeries` dengan `Time Offset`**: Memperbaiki pemotongan ujung sinyal ketika log pembanding digeser dengan *time offset*.
- **Stabilitas Parser & Keamanan Electron**: Menambahkan validasi panjang paket `FMT` korup di SD card, mencegah timestamp negatif saat `TimeUS = 0`, memperkuat validasi path protokol `app://`, dan membersihkan listener IPC saat reload.

## [0.3.1] — Rilis Sebelumnya
- Aplikasi analisis log ArduPilot DataFlash (`.BIN`) dengan Replay 3D CesiumJS, peta 2D Leaflet, Timeline dengan mode Lock, Plot multi-panel uPlot, Step Response (Skenario A & B, pita minimum, chattering RCOU), PID Terms, FFT, Summary & Pemeriksa Kesiapan Data, Params diff, Data Raw, serta panduan interaktif.
