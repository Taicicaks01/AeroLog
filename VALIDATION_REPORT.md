# Laporan Validasi AeroLog

Dibuat: 2026-12-24T23:29:04.057Z  
File: `esp32_flight_kp06.BIN` (1.41 MB, 49021 pesan, 14 tipe, durasi 72.9 s, parse 108 ms, firmware: ArduPlane ESP32-S3 FC V0.3.2)

**Hasil: 93/93 uji LULUS (67 uji unit, parser & kendali + 26 uji E2E aplikasi Windows `AeroLog.exe`)**

## 1. Uji unit algoritma (solusi analitik)

| Status | Uji | Detail |
|---|---|---|
| ✅ PASS | Step ζ=0.3 ωn=6: overshoot | 37.232% vs teori 37.233% |
| ✅ PASS | Step ζ=0.3 ωn=6: peak time | 0.5500 s vs 0.5489 s |
| ✅ PASS | Step ζ=0.3 ωn=6: rise time 10–90% | 0.2200 s vs 0.2202 s |
| ✅ PASS | Step ζ=0.3 ωn=6: settling 2% | 1.8800 s vs 1.8717 s |
| ✅ PASS | Step ζ=0.3 ωn=6: steady-state error | -7.97e-7 |
| ✅ PASS | Step ζ=0.5 ωn=4: overshoot | 16.302% vs teori 16.303% |
| ✅ PASS | Step ζ=0.5 ωn=4: peak time | 0.9100 s vs 0.9069 s |
| ✅ PASS | Step ζ=0.5 ωn=4: rise time 10–90% | 0.4100 s vs 0.4094 s |
| ✅ PASS | Step ζ=0.5 ωn=4: settling 2% | 2.0200 s vs 2.0191 s |
| ✅ PASS | Step ζ=0.5 ωn=4: steady-state error | -3.58e-7 |
| ✅ PASS | Step ζ=0.7 ωn=3: overshoot | 4.599% vs teori 4.599% |
| ✅ PASS | Step ζ=0.7 ωn=3: peak time | 1.4700 s vs 1.4664 s |
| ✅ PASS | Step ζ=0.7 ωn=3: rise time 10–90% | 0.7100 s vs 0.7087 s |
| ✅ PASS | Step ζ=0.7 ωn=3: settling 2% | 2.0000 s vs 1.9929 s |
| ✅ PASS | Step ζ=0.7 ωn=3: steady-state error | -7.39e-8 |
| ✅ PASS | Step ζ=0.9 ωn=5: overshoot | 0.152% vs teori 0.152% |
| ✅ PASS | Step ζ=0.9 ωn=5: peak time | 1.4400 s vs 1.4415 s |
| ✅ PASS | Step ζ=0.9 ωn=5: rise time 10–90% | 0.5800 s vs 0.5766 s |
| ✅ PASS | Step ζ=0.9 ωn=5: settling 2% | 0.9400 s vs 0.9399 s |
| ✅ PASS | Step ζ=0.9 ωn=5: steady-state error | 0.00e+0 |
| ✅ PASS | IAE analitik | 2.0025 vs 2 |
| ✅ PASS | ISE analitik | 5.0125 vs 5 |
| ✅ PASS | ITAE analitik | 0.8000 vs 0.8000 |
| ✅ PASS | FFT frekuensi puncak 7 Hz | 7.031 Hz |
| ✅ PASS | FFT frekuensi puncak 15 Hz | 15.039 Hz |
| ✅ PASS | FFT amplitudo 7 Hz ≈ 2.0 (Hann, ±15% scalloping) | 1.871 |
| ✅ PASS | FFT amplitudo 15 Hz ≈ 0.5 | 0.451 |
| ✅ PASS | FFT DC (offset 3.0) dihapus: bin 0 < 1% amplitudo puncak | 1.29e-2 |
| ✅ PASS | idxAt (binary search) = pencarian linear |  |
| ✅ PASS | lerpAt tepat di titik sampel |  |
| ✅ PASS | smoothAt (Catmull-Rom) melewati titik sampel |  |
| ✅ PASS | smoothAt lebih akurat dari linear (sinus, sampling 20 Hz ber-jitter) | kubik 1.74e-5 vs linear 3.19e-4 |
| ✅ PASS | smoothAt sudut melintasi 360°→0° tanpa lompat | 358.44 |
| ✅ PASS | stats mean |  |
| ✅ PASS | stats std (populasi) |  |
| ✅ PASS | stats min/max |  |
| ✅ PASS | resample linear tepat |  |
| ✅ PASS | medianDt |  |
| ✅ PASS | alignSeries: interpolasi & null di luar rentang |  |
| ✅ PASS | detectSteps menemukan 5 step pada waktu yang benar | 9.99, 19.99, 39.99, 49.99, 59.99 |
| ✅ PASS | Settling pita minimum 1° (band 2%, Δ = 20°) = settling 5% analitik | 1.3300 s vs 1.3223 s, tol 1 |
| ✅ PASS | Pita minimum < band·|Δ| tidak mengubah settling | 2.0200 s, tol 0.400 |
| ✅ PASS | e_ss jendela 2 s | -0.4005 vs -0.4005 |
| ✅ PASS | e_ss bawaan = 20% akhir jendela (tidak berubah) | -0.4505 vs -0.4505, 100 sampel |
| ✅ PASS | chattering satu rentang = SD naif selisih (n − 1) | 10.012523 vs 10.012523, n = 400 |
| ✅ PASS | chattering gabungan tidak menghitung lompatan antar-rentang | sd 10.0072, n 700, max 10 |
| ✅ PASS | chattering sinyal konstan = 0 |  |
| ✅ PASS | chattering rentang kosong = NaN |  |
| ✅ PASS | findModeTransitions 0→5 (bukan 10→5) | 10, 30 |
| ✅ PASS | modeRanges FBWA |  |
| ✅ PASS | Skenario B: e_ss% = null (tidak meledak akibat jitter stik) | delta=-25.00°, essPct=null |
| ✅ PASS | Jitter setpoint < 1° otomatis mengembalikan e_ss% = null |  |
| ✅ PASS | Ekor NaN di luar akhir log tidak menghasilkan positif palsu settlingTime | settlingTime=null |
| ✅ PASS | alignSeries mencakup rentang deret yang digeser offset |  |
| ✅ PASS | dominantPeak (>1 Hz) mengabaikan manuver 0.2 Hz & menemukan puncak 18 Hz | 17.99 Hz (amp 1.43) |
| ✅ PASS | spectrogram STFT menghasilkan matriks waktu-frekuensi valid | 30x64 |
| ✅ PASS | detectSaturation mendeteksi durasi & rasio saturasi servo | dur=0.50s, ratio=25.4% |
| ✅ PASS | groupStepResults memisahkan kondisi +15° dan -15° beserta Mean ± SD |  |
| ✅ PASS | buildStepOverlay ternormalisasi menyatukan step 15° dan 25° (SD ≈ 0) |  |
| ✅ PASS | Parser mengabaikan FMT korup (length=0), membaca float16 (g), & t >= 0 |  |
| ✅ PASS | Estimasi otomatis fase terbang tanpa pesan STAT | [[3,13]] |

## 2. Konsistensi internal parser & model

| Status | Uji | Detail |
|---|---|---|
| ✅ PASS | Tidak ada byte yang dilewati (sinkronisasi header 0xA3 0x95) | 0 byte |
| ✅ PASS | Timestamp TimeUS monoton naik per tipe pesan | semua monoton |
| ✅ PASS | Segmen flight mode = jumlah perubahan MODE | MANUAL@0.0 → FBWA@8.9 → MANUAL@42.9 → FBWA@46.9 → MANUAL@53.9 → FBWA@57.9 → MANUAL@67.9 |
| ✅ PASS | Semua pesan MSG muncul di daftar notifikasi | 2 MSG |

## 3. Arah gerak permukaan kendali (model 3D)

| Status | Uji | Detail |
|---|---|---|
| ✅ PASS | Aileron + searah roll-rate target (roll kanan → aileron kanan naik) | korelasi tanda 1 (1459 titik), sumber RCOU |
| ✅ PASS | Elevator + searah pitch-rate target (pitch naik → elevator naik) | korelasi tanda 1 |

## 4. Parser vs pymavlink

DILEWATI: Python + pymavlink + numpy tidak ditemukan (pip install pymavlink numpy).


## 5. Uji end-to-end aplikasi Windows (`AeroLog.exe` v0.3.2)

| Status | Uji | Detail |
|---|---|---|
| ✅ PASS | Tour onboarding tampil saat pertama dibuka & bisa ditutup (Esc) |  |
| ✅ PASS | Log dibuka dari argumen baris perintah (.exe) |  |
| ✅ PASS | Banner flight mode tampil | FLIGHT MODE: MANUAL |
| ✅ PASS | Mode kamera & model 3D bertahan saat pindah tab |  |
| ✅ PASS | Swap ke peta 2D berhasil |  |
| ✅ PASS | Swap kembali ke tampilan 3D berhasil |  |
| ✅ PASS | Timeline zoom in mengecilkan scrollbar | 1003 → 251 px |
| ✅ PASS | Penanda takeoff/landing estimasi otomatis tampil di timeline (tanpa STAT) |  |
| ✅ PASS | Timeline lock tersimpan dengan prefix aerolog.tl.lock |  |
| ✅ PASS | Summary: kesiapan data tampil |  |
| ✅ PASS | Summary: Flight time (estimasi otomatis) & RMS closed-loop tampil |  |
| ✅ PASS | Step Response: metrik lengkap tampil (termasuk Δ respons & saturasi) |  |
| ✅ PASS | Step Response: Skenario A + B terkumpul di tabel hasil | 19 baris |
| ✅ PASS | Step Response: grafik overlay multi-ulangan & PNG overlay berhasil diekspor |  |
| ✅ PASS | Step Response: Export CSV, Rekap CSV, dan LaTeX (.tex) tersimpan |  |
| ✅ PASS | Ganti log aktif TIDAK menghapus tabel hasil Step Response | 19 baris tetap utuh |
| ✅ PASS | Mode Bench / Rig Test 3D aktif untuk log tanpa GPS |  |
| ✅ PASS | Plot: tombol ⚡ Auto menyelaraskan time offset antar-log otomatis | offset = -3.75 s |
| ✅ PASS | PID Terms: deteksi saturasi servo & integrator windup tampil |  |
| ✅ PASS | FFT: puncak getaran 18 Hz terdeteksi akurat (bukan 0.00 Hz) |  |
| ✅ PASS | FFT: canvas Spektrogram Waktu-Frekuensi (STFT) tampil |  |
| ✅ PASS | Params: perbandingan diff parameter antar-log (Kp 0.12 vs 0.18) tampil |  |
| ✅ PASS | Data Raw: ekspor ATT.csv berhasil |  |
| ✅ PASS | Simpan sesi analisis (.aerolog.json) berhasil ditulis |  |
| ✅ PASS | Muat sesi analisis memulihkan seluruh baris tabel Step Response | 0 → 19 baris pulih |
| ✅ PASS | Tidak ada error JavaScript selama seluruh uji E2E |  |
