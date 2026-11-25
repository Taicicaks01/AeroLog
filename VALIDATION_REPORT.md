# Laporan Validasi AeroLog

Dibuat: 2026-11-05T11:06:34.791Z  
File: `00000041.BIN` (9.96 MB, 245754 pesan, 62 tipe, durasi 359.8 s, parse 189 ms, firmware: ArduPlane V4.2.1 (54a5bd00))

**Hasil: 56/56 uji LULUS**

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

## 2. Konsistensi internal parser & model

| Status | Uji | Detail |
|---|---|---|
| ✅ PASS | Tidak ada byte yang dilewati (sinkronisasi header 0xA3 0x95) | 0 byte |
| ✅ PASS | Timestamp TimeUS monoton naik per tipe pesan | semua monoton |
| ✅ PASS | Segmen flight mode = jumlah perubahan MODE | FBWA@0.0 → AUTO@163.8 → FBWA@191.1 |
| ✅ PASS | Semua pesan MSG muncul di daftar notifikasi | 22 MSG |

## 3. Arah gerak permukaan kendali (model 3D)

| Status | Uji | Detail |
|---|---|---|
| ✅ PASS | Aileron + searah roll-rate target (roll kanan → aileron kanan naik) | korelasi tanda 1 (7196 titik), sumber AETR |
| ✅ PASS | Elevator + searah pitch-rate target (pitch naik → elevator naik) | korelasi tanda 1 |

## 4. Parser vs pymavlink (referensi resmi ArduPilot)

| Status | Uji | Detail |
|---|---|---|
| ✅ PASS | Jumlah tipe pesan sama (55 tipe) |  |
| ✅ PASS | Jumlah baris & 25242 nilai sampel identik dengan pymavlink | tidak ada selisih |

## 5. Metrik step response vs implementasi numpy independen (data log nyata)

| Status | Uji | Detail |
|---|---|---|
| ✅ PASS | Roll step t=216.50 s, band ±2% | Tr=0.400 Mp=7.94% Ts=n/s ess=-2.430 IAE=29.289 |
| ✅ PASS | Roll step t=216.50 s, band ±5% | Tr=0.400 Mp=7.94% Ts=3.130 ess=-2.430 IAE=29.289 |
| ✅ PASS | Pitch step t=210.80 s, band ±2% | Tr=undefined Mp=0.00% Ts=n/s ess=-3.645 IAE=10.560 |
| ✅ PASS | Pitch step t=210.80 s, band ±5% | Tr=undefined Mp=0.00% Ts=n/s ess=-3.645 IAE=10.560 |
| ✅ PASS | Pitch step t=216.68 s, band ±2% | Tr=1.090 Mp=31.32% Ts=n/s ess=-2.242 IAE=7.920 |
| ✅ PASS | Pitch step t=216.68 s, band ±5% | Tr=1.090 Mp=31.32% Ts=n/s ess=-2.242 IAE=7.920 |
| ✅ PASS | Pitch step t=233.13 s, band ±2% | Tr=undefined Mp=0.00% Ts=n/s ess=1.625 IAE=10.932 |
| ✅ PASS | Pitch step t=233.13 s, band ±5% | Tr=undefined Mp=0.00% Ts=n/s ess=1.625 IAE=10.932 |


## 6. Uji end-to-end aplikasi (Electron)

| Status | Uji | Detail |
|---|---|---|
| ✅ PASS | Log dibuka dari argumen baris perintah |  |
| ✅ PASS | Banner flight mode tampil | FLIGHT MODE: FBWA |
| ✅ PASS | Mode kamera tetap setelah pindah tab |  |
| ✅ PASS | Pilihan model tetap setelah pindah tab |  |
| ✅ PASS | Swap ke 2D: peta di tampilan utama |  |
| ✅ PASS | Swap kembali ke 3D |  |
| ✅ PASS | Timeline zoom in (scrollbar mengecil) | 1070 → 268 px |
| ✅ PASS | Penanda takeoff/landing di timeline |  |
| ✅ PASS | Timeline lock: kursor diam di tengah | 50% |
| ✅ PASS | Timeline lock: skala waktu bergerak | 02:20 |
| ✅ PASS | Daftar pesan sistem terbuka | 33 baris |
| ✅ PASS | Plot: nilai legenda bergerak saat play | -68.286 → 40.501 |
| ✅ PASS | Plot lock cursor aktif tanpa error |  |
| ✅ PASS | Step: metrik tampil |  |
| ✅ PASS | Summary: pemeriksa kesiapan data tampil |  |
| ✅ PASS | Tab PID Terms tampil tanpa error |  |
| ✅ PASS | Tab FFT / Vibration tampil tanpa error |  |
| ✅ PASS | Tab Summary tampil tanpa error |  |
| ✅ PASS | Tab Params tampil tanpa error |  |
| ✅ PASS | Tab Data Raw tampil tanpa error |  |
| ✅ PASS | Ekspor CSV plot |  |
| ✅ PASS | Ekspor PNG plot |  |
| ✅ PASS | Ekspor CSV step response |  |
| ✅ PASS | Ekspor PNG step (gaya jurnal) |  |
| ✅ PASS | Ekspor CSV data mentah |  |
| ✅ PASS | CSV ATT berisi semua baris | 7594 baris |
| ✅ PASS | Tidak ada error JavaScript selama uji |  |
