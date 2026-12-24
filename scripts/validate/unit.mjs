// Uji unit algoritma inti terhadap solusi analitik / implementasi naif.
// Dipakai oleh run-all.mjs; bisa juga dijalankan sendiri: node scripts/validate/unit.mjs
import {
  stepMetrics, detectSteps, performanceIndices, spectrum, dominantPeak, spectrogram,
  detectSaturation, groupStepResults, toLatexTable, buildStepOverlay,
  stats, alignSeries, resample, medianDt, chattering, findModeTransitions, modeRanges,
} from '../../src/lib/analysis.js';
import { idxAt, lerpAt, smoothAt, FlightLog } from '../../src/lib/logmodel.js';
import { parseDataflash } from '../../src/lib/dfparser.js';

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); };
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// 1. Step response orde-2 analitik (ζ, ωn) — beberapa kombinasi
for (const [z, wn] of [[0.3, 6], [0.5, 4], [0.7, 3], [0.9, 5]]) {
  const A = 20, tS = 2, dt = 0.002;
  const wd = wn * Math.sqrt(1 - z * z), phi = Math.acos(z);
  const t = [], r = [], y = [];
  for (let k = 0; k * dt <= 12; k++) {
    const tk = k * dt, s = tk - tS;
    t.push(tk); r.push(s >= 0 ? A : 0);
    y.push(s >= 0 ? A * (1 - Math.exp(-z * wn * s) / Math.sqrt(1 - z * z) * Math.sin(wd * s + phi)) : 0);
  }
  const R = { t: Float64Array.from(t), v: r }, Y = { t: Float64Array.from(t), v: y };
  const m = stepMetrics(R, Y, tS, 11.9, { band: 0.02 });
  const OS = Math.exp(-z * Math.PI / Math.sqrt(1 - z * z)) * 100;
  const Tp = Math.PI / wd;
  // rise time 10–90 dan settling 2% "eksak" dihitung numerik dari rumus analitik (resolusi 1e-5 s)
  const yf = (s) => 1 - Math.exp(-z * wn * s) / Math.sqrt(1 - z * z) * Math.sin(wd * s + phi);
  let t10 = null, t90 = null, ts = 0;
  for (let s = 0; s < 10; s += 1e-5) { const v = yf(s); if (t10 === null && v >= 0.1) t10 = s; if (t90 === null && v >= 0.9) t90 = s; if (Math.abs(v - 1) > 0.02) ts = s; }
  check(`Step ζ=${z} ωn=${wn}: overshoot`, near(m.overshoot, OS, 0.15), `${m.overshoot.toFixed(3)}% vs teori ${OS.toFixed(3)}%`);
  check(`Step ζ=${z} ωn=${wn}: peak time`, near(m.peakTime, Tp, 0.012), `${m.peakTime.toFixed(4)} s vs ${Tp.toFixed(4)} s`);
  check(`Step ζ=${z} ωn=${wn}: rise time 10–90%`, near(m.riseTime, t90 - t10, 0.012), `${m.riseTime.toFixed(4)} s vs ${(t90 - t10).toFixed(4)} s`);
  check(`Step ζ=${z} ωn=${wn}: settling 2%`, near(m.settlingTime, ts, 0.015), `${m.settlingTime?.toFixed(4)} s vs ${ts.toFixed(4)} s`);
  check(`Step ζ=${z} ωn=${wn}: steady-state error`, near(m.ess, 0, 1e-3), `${m.ess.toExponential(2)}`);
}

// 2. Indeks performa untuk e(t) = A·exp(−t/τ): IAE = Aτ, ISE = A²τ/2, ITAE = Aτ²
{
  const A = 5, tau = 0.4, dt = 0.001, n = 8000;
  const t = new Float64Array(n), r = new Float64Array(n), y = new Float64Array(n);
  for (let k = 0; k < n; k++) { t[k] = k * dt; r[k] = A * Math.exp(-t[k] / tau); y[k] = 0; }
  const P = performanceIndices(t, r, y, 0, n, dt, 0);
  check('IAE analitik', near(P.iae, A * tau, 0.01), `${P.iae.toFixed(4)} vs ${A * tau}`);
  check('ISE analitik', near(P.ise, A * A * tau / 2, 0.02), `${P.ise.toFixed(4)} vs ${A * A * tau / 2}`);
  check('ITAE analitik', near(P.itae, A * tau * tau, 0.005), `${P.itae.toFixed(4)} vs ${(A * tau * tau).toFixed(4)}`);
}

// 3. FFT: dua sinus diketahui (7 Hz amp 2.0, 15 Hz amp 0.5) + offset DC
{
  const fs = 400, n = 8192, t = new Float64Array(n), v = new Float64Array(n);
  for (let k = 0; k < n; k++) { t[k] = k / fs; v[k] = 3 + 2 * Math.sin(2 * Math.PI * 7 * t[k]) + 0.5 * Math.sin(2 * Math.PI * 15 * t[k]); }
  const S = spectrum({ t, v }, 0, t[n - 1], fs);
  const peakNear = (f0) => { let b = 0; for (let i = 0; i < S.f.length; i++) if (Math.abs(S.f[i] - f0) < 0.5 && S.mag[i] > S.mag[b]) b = i; return b; };
  const i7 = peakNear(7), i15 = peakNear(15);
  check('FFT frekuensi puncak 7 Hz', near(S.f[i7], 7, fs / S.N), `${S.f[i7].toFixed(3)} Hz`);
  check('FFT frekuensi puncak 15 Hz', near(S.f[i15], 15, fs / S.N), `${S.f[i15].toFixed(3)} Hz`);
  check('FFT amplitudo 7 Hz ≈ 2.0 (Hann, ±15% scalloping)', near(S.mag[i7], 2, 0.3), S.mag[i7].toFixed(3));
  check('FFT amplitudo 15 Hz ≈ 0.5', near(S.mag[i15], 0.5, 0.08), S.mag[i15].toFixed(3));
  check('FFT DC (offset 3.0) dihapus: bin 0 < 1% amplitudo puncak', S.mag[0] < 0.01 * S.mag[i7], S.mag[0].toExponential(2));
}

// 4. Pencarian indeks & interpolasi
{
  const t = Float64Array.from({ length: 1000 }, (_, k) => k * 0.05 + (k % 3) * 0.001);
  const v = Float64Array.from(t, (x) => Math.sin(x));
  let ok = true;
  for (let q = -1; q < 51; q += 0.0137) {
    let lin = 0; while (lin + 1 < t.length && t[lin + 1] <= q) lin++;
    if (q < t[0]) lin = 0;
    if (idxAt(t, q) !== lin) { ok = false; break; }
  }
  check('idxAt (binary search) = pencarian linear', ok);
  check('lerpAt tepat di titik sampel', [5, 100, 999].every((k) => lerpAt(t, v, t[k]) === v[k]));
  check('smoothAt (Catmull-Rom) melewati titik sampel', [5, 100, 500].every((k) => near(smoothAt(t, v, t[k]), v[k], 1e-12)));
  let maxErr = 0, maxLin = 0;
  for (let q = 1; q < 49; q += 0.01) { maxErr = Math.max(maxErr, Math.abs(smoothAt(t, v, q) - Math.sin(q))); maxLin = Math.max(maxLin, Math.abs(lerpAt(t, v, q) - Math.sin(q))); }
  check('smoothAt lebih akurat dari linear (sinus, sampling 20 Hz ber-jitter)', maxErr < maxLin / 2 && maxErr < 5e-4, `kubik ${maxErr.toExponential(2)} vs linear ${maxLin.toExponential(2)}`);
  const ang = Float64Array.from([350, 355, 2, 8, 15]);
  const ta = Float64Array.from([0, 1, 2, 3, 4]);
  const mid = ((smoothAt(ta, ang, 1.5, true) % 360) + 360) % 360;
  check('smoothAt sudut melintasi 360°→0° tanpa lompat', mid > 355 || mid < 2, mid.toFixed(2));
}

// 5. Statistik & resampling
{
  const t = Float64Array.from({ length: 500 }, (_, k) => k * 0.1);
  const v = Float64Array.from(t, (x) => Math.cos(x) * 3 + 1);
  const st = stats({ t, v });
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length);
  check('stats mean', near(st.mean, mean, 1e-12));
  check('stats std (populasi)', near(st.std, sd, 1e-9));
  check('stats min/max', st.min === Math.min(...v) && st.max === Math.max(...v));
  const R = resample({ t, v }, 1, 2, 0.01);
  check('resample linear tepat', near(R.v[50], lerpAt(t, v, 1.5), 1e-12));
  check('medianDt', near(medianDt(t), 0.1, 1e-12));
  const A = alignSeries([{ t, v }, { t: Float64Array.from([10, 20]), v: [1, 2] }], 0, 30, 1000);
  const k15 = A[0].findIndex((x) => x >= 15);
  check('alignSeries: interpolasi & null di luar rentang', near(A[2][k15], 1.5, 0.05) && A[2][0] === null);
}

// 6. Deteksi step pada deret step sintetis (+derau)
{
  const t = [], r = [];
  const levels = [0, 30, -20, -20, 10, 45, 0];
  let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  for (let k = 0; k <= 7000; k++) { const tk = k * 0.01; t.push(tk); r.push(levels[Math.min(levels.length - 1, Math.floor(tk / 10))] + rnd() * 0.3); }
  const st = detectSteps({ t: Float64Array.from(t), v: r }, { minAmp: 8 });
  const expected = [10, 20, 40, 50, 60];
  const ok = st.length === expected.length && st.every((s, i) => Math.abs(s.tStep - expected[i]) <= 0.011);
  check('detectSteps menemukan 5 step pada waktu yang benar', ok, st.map((s) => s.tStep.toFixed(2)).join(', '));
}

// 7. Settling dengan pita minimum: tol = max(band·|Δ|, pita minimum)
{
  const z = 0.5, wn = 4, A = 20, tS = 2, dt = 0.002;
  const wd = wn * Math.sqrt(1 - z * z), phi = Math.acos(z);
  const yf = (s) => 1 - Math.exp(-z * wn * s) / Math.sqrt(1 - z * z) * Math.sin(wd * s + phi);
  const t = [], r = [], y = [];
  for (let k = 0; k * dt <= 12; k++) { const tk = k * dt, s = tk - tS; t.push(tk); r.push(s >= 0 ? A : 0); y.push(s >= 0 ? A * yf(s) : 0); }
  const R = { t: Float64Array.from(t), v: r }, Y = { t: Float64Array.from(t), v: y };
  // teori: pita ±1° pada Δ = 20° setara ±5%
  let ts5 = 0;
  for (let s = 0; s < 10; s += 1e-5) if (Math.abs(yf(s) - 1) > 0.05) ts5 = s;
  const mMin = stepMetrics(R, Y, tS, 11.9, { band: 0.02, minBand: 1 });
  check('Settling pita minimum 1° (band 2%, Δ = 20°) = settling 5% analitik', near(mMin.settlingTime, ts5, 0.015) && mMin.tol === 1, `${mMin.settlingTime?.toFixed(4)} s vs ${ts5.toFixed(4)} s, tol ${mMin.tol}`);
  const m0 = stepMetrics(R, Y, tS, 11.9, { band: 0.02 });
  const mSmall = stepMetrics(R, Y, tS, 11.9, { band: 0.02, minBand: 0.2 });
  check('Pita minimum < band·|Δ| tidak mengubah settling', mSmall.settlingTime === m0.settlingTime && near(mSmall.tol, 0.4, 1e-9), `${mSmall.settlingTime?.toFixed(4)} s, tol ${mSmall.tol.toFixed(3)}`);
}

// 8. Jendela galat tunak e_ss (detik terakhir) vs bawaan 20% akhir
{
  // y = A(1 − e^(−s/τ)) + b·s : pada akhir jendela, rata-rata y di [s1, s2] ≈ A + b(s1 + s2)/2
  const A = 10, tau = 0.2, b = 0.1, tS = 1, tE = 6, dt = 0.001;
  const t = [], r = [], y = [];
  for (let k = 0; k * dt <= 7; k++) { const tk = k * dt, s = tk - tS; t.push(tk); r.push(s >= 0 ? A : 0); y.push(s >= 0 ? A * (1 - Math.exp(-s / tau)) + b * s : 0); }
  const R = { t: Float64Array.from(t), v: r }, Y = { t: Float64Array.from(t), v: y };
  const m2 = stepMetrics(R, Y, tS, tE, { essWin: 2 });
  // grid 100 Hz: 200 sampel terakhir s = 3.01 … 5.00 → rata-rata s = 4.005
  check('e_ss jendela 2 s', near(m2.ess, -b * 4.005, 1e-3) && near(m2.essWindow, 2, 1e-9), `${m2.ess.toFixed(4)} vs ${(-b * 4.005).toFixed(4)}`);
  const mDef = stepMetrics(R, Y, tS, tE, {});
  const n = Math.floor((tE - (tS - 0.3)) / 0.01) + 1, iStep = 30, nSS = Math.max(1, Math.floor((n - iStep) * 0.2));
  const sMean = ((n - 1) * 0.01 - 0.3) - ((nSS - 1) * 0.01) / 2; // rata-rata s pada nSS sampel terakhir
  check('e_ss bawaan = 20% akhir jendela (tidak berubah)', near(mDef.ess, -b * sMean, 1e-3) && near(mDef.essWindow, nSS * 0.01, 1e-9), `${mDef.ess.toFixed(4)} vs ${(-b * sMean).toFixed(4)}, ${nSS} sampel`);
}

// 9. Chattering = SD (n − 1) selisih antarsampel
{
  const n = 1001, t = new Float64Array(n), v = new Float64Array(n);
  for (let k = 0; k < n; k++) { t[k] = k * 0.01; v[k] = 1500 + 5 * (k % 2 ? 1 : -1) + (t[k] > 5 ? 400 : 0); }
  const naive = (lo, hi) => { const d = []; for (let k = lo; k < hi; k++) d.push(v[k + 1] - v[k]); const m = d.reduce((a, x) => a + x, 0) / d.length; return { sd: Math.sqrt(d.reduce((a, x) => a + (x - m) ** 2, 0) / (d.length - 1)), n: d.length }; };
  const c1 = chattering({ t, v }, [0, 4]);
  const ref1 = naive(0, 400);
  check('chattering satu rentang = SD naif selisih (n − 1)', near(c1.sd, ref1.sd, 1e-9) && c1.n === 400 && near(c1.meanAbs, 10, 1e-9), `${c1.sd.toFixed(6)} vs ${ref1.sd.toFixed(6)}, n = ${c1.n}`);
  const c2 = chattering({ t, v }, [[0, 4], [6, 9]]);
  check('chattering gabungan tidak menghitung lompatan antar-rentang', c2.n === 700 && c2.maxAbs === 10 && near(c2.sd, 10 * Math.sqrt(700 / 699), 1e-6), `sd ${c2.sd.toFixed(4)}, n ${c2.n}, max ${c2.maxAbs}`);
  const c3 = chattering({ t, v: new Float64Array(n).fill(1500) }, [0, 10]);
  check('chattering sinyal konstan = 0', c3.sd === 0 && c3.n === 1000);
  check('chattering rentang kosong = NaN', Number.isNaN(chattering({ t, v }, [20, 30]).sd));
}

// 10. Perpindahan MODE MANUAL (0) → FBWA (5) dan rentang mode
{
  const segs = [{ num: 0, t0: 0, t1: 10 }, { num: 5, t0: 10, t1: 20 }, { num: 0, t0: 20, t1: 30 }, { num: 5, t0: 30, t1: 40 }, { num: 10, t0: 40, t1: 50 }, { num: 5, t0: 50, t1: 55 }];
  const tr = findModeTransitions(segs, 0, 5);
  check('findModeTransitions 0→5 (bukan 10→5)', tr.length === 2 && tr[0].t === 10 && tr[0].tEnd === 20 && tr[0].tPrev === 0 && tr[1].t === 30, tr.map((x) => x.t).join(', '));
  const mr = modeRanges(segs, 5);
  check('modeRanges FBWA', mr.length === 3 && mr[2][0] === 50 && mr[2][1] === 55);
}

// 11. Regresi bug: Skenario B dengan jitter stik RC tidak meledakkan e_ss%, dan ekor NaN tidak dianggap settled
{
  const n = 500, t = new Float64Array(n), r = new Float64Array(n), y = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    t[k] = k * 0.01;
    r[k] = t[k] < 1 ? 0.05 : 0.0; // jitter PWM 0.05° pada setpoint 0°
    y[k] = t[k] < 1 ? 25 : 25 * Math.exp(-(t[k] - 1) / 0.4) + 0.4; // gangguan awal +25°, e_ss = -0.4°
  }
  const mB = stepMetrics({ t, v: r }, { t, v: y }, 1.0, 4.5, { scen: 'B', minBand: 1 });
  check('Skenario B: e_ss% = null (tidak meledak akibat jitter stik)', mB.essPct === null && near(mB.delta, -25, 1e-6), `delta=${mB.delta.toFixed(2)}°, essPct=${mB.essPct}`);
  const mJitter = stepMetrics({ t, v: r }, { t, v: y }, 1.0, 4.5, { minBand: 1 });
  check('Jitter setpoint < 1° otomatis mengembalikan e_ss% = null', mJitter.essPct === null);
  // Jendela melewati akhir data (tEnd = 6.0 s > 4.99 s → 1 s terakhir NaN), saat sinyal masih di luar pita
  const yUnsettled = Float64Array.from(t, (tk) => (tk < 1 ? 0 : 15)); // setpoint 20, aktual macet di 15 (di luar tol ±1)
  const rStep = Float64Array.from(t, (tk) => (tk < 1 ? 0 : 20));
  const mNan = stepMetrics({ t, v: rStep }, { t, v: yUnsettled }, 1.0, 6.0, { band: 0.05, minBand: 1 });
  check('Ekor NaN di luar akhir log tidak menghasilkan positif palsu settlingTime', mNan.settlingTime === null, `settlingTime=${mNan.settlingTime}`);
}

// 12. alignSeries dengan timeOffset mempertahankan rentang data yang digeser
{
  const s1 = { t: Float64Array.from([0, 10]), v: Float64Array.from([1, 1]) };
  const s2 = { t: Float64Array.from([0, 10]), v: Float64Array.from([2, 2]) };
  const A = alignSeries([s1, s2], undefined, undefined, 100, [0, 15]);
  check('alignSeries mencakup rentang deret yang digeser offset', A[0][0] === 0 && near(A[0][A[0].length - 1], 25, 1e-9) && A[2][A[0].length - 1] === 2);
}

// 13. dominantPeak (> 1 Hz) tidak terjebak komponen manuver frekuensi rendah (< 1 Hz) & spektrogram STFT
{
  const fs = 100, n = 4096, t = new Float64Array(n), v = new Float64Array(n);
  // Komponen manuver 0.2 Hz beramplitudo besar (40) + getaran 18 Hz beramplitudo kecil (1.5)
  for (let k = 0; k < n; k++) { t[k] = k / fs; v[k] = 40 * Math.sin(2 * Math.PI * 0.2 * t[k]) + 1.5 * Math.sin(2 * Math.PI * 18 * t[k]); }
  const sp = spectrum({ t, v }, 0, t[n - 1], fs);
  const pk = dominantPeak(sp, 1);
  check('dominantPeak (>1 Hz) mengabaikan manuver 0.2 Hz & menemukan puncak 18 Hz', near(pk.f, 18, 0.2), `${pk.f.toFixed(2)} Hz (amp ${pk.mag.toFixed(2)})`);
  const stft = spectrogram({ t, v }, 0, 20, { fs, winN: 128 });
  check('spectrogram STFT menghasilkan matriks waktu-frekuensi valid', stft.grid.length > 10 && stft.freqs.length === 64 && stft.maxMag > 0.5, `${stft.grid.length}x${stft.freqs.length}`);
}

// 14. Deteksi saturasi servo, pengelompokan per kondisi uji + LaTeX, dan overlay multi-ulangan
{
  const t = Float64Array.from({ length: 201 }, (_, k) => k * 0.01);
  const pwm = Float64Array.from(t, (tk) => (tk >= 0.5 && tk <= 1.0 ? 1895 : 1500));
  const sat = detectSaturation({ t, v: pwm }, 0, 2, { min: 1100, max: 1900, margin: 15 });
  check('detectSaturation mendeteksi durasi & rasio saturasi servo', sat.count === 1 && near(sat.totalDur, 0.5, 0.02) && near(sat.ratio, 51 / 201, 0.01), `dur=${sat.totalDur.toFixed(2)}s, ratio=${(sat.ratio * 100).toFixed(1)}%`);

  const cols = [['log', 'Log'], ['scenario', 'Skenario'], ['axis', 'Axis'], ['riseTime', 'Rise', 3], ['overshoot', 'OS', 2]];
  const rows = [
    { log: 'L1', scenario: 'A (step)', axis: 'Roll', stepSize: 14.8, delta: 15.1, riseTime: 0.30, overshoot: 10 },
    { log: 'L1', scenario: 'A (step)', axis: 'Roll', stepSize: 15.2, delta: 14.9, riseTime: 0.32, overshoot: 12 },
    { log: 'L1', scenario: 'A (step)', axis: 'Roll', stepSize: -15.1, delta: -15.0, riseTime: 0.35, overshoot: 8 },
  ];
  const gr = groupStepResults(rows, cols);
  const tex = toLatexTable(gr);
  check('groupStepResults memisahkan kondisi +15° dan -15° beserta Mean ± SD', gr.length === 2 && gr[0].ampClass === '+15°' && gr[0].n === 2 && near(gr[0].metrics.riseTime.mean, 0.31, 1e-9) && gr[1].ampClass === '-15°' && tex.includes('\\toprule'));

  const y1 = Float64Array.from(t, (tk) => (tk < 0.3 ? 0 : 15 * (1 - Math.exp(-(tk - 0.3) / 0.2))));
  const y2 = Float64Array.from(t, (tk) => (tk < 0.3 ? 0 : 25 * (1 - Math.exp(-(tk - 0.3) / 0.2))));
  const ov = buildStepOverlay([
    { label: '15', yS: { t, v: y1 }, tStep: 0.3, tEnd: 1.8, pre: 0.3, y0: 0, rf: 15, delta: 15 },
    { label: '25', yS: { t, v: y2 }, tStep: 0.3, tEnd: 1.8, pre: 0.3, y0: 0, rf: 25, delta: 25 },
  ], { normalized: true });
  const endIdx = ov.tau.length - 1;
  check('buildStepOverlay ternormalisasi menyatukan step 15° dan 25° (SD ≈ 0)', ov.meanCurve && near(ov.meanCurve[endIdx], 1, 0.01) && near(ov.upperCurve[endIdx] - ov.lowerCurve[endIdx], 0, 1e-9));
}

// 15. Parser tahan paket FMT korup (length=0), mendukung float16 ('g'), dan estimasi terbang tanpa STAT
{
  const chunks = [];
  const pushFmt = (type, len, name, fmtStr, colsStr) => {
    const b = new Uint8Array(89);
    b[0] = 0xa3; b[1] = 0x95; b[2] = 128; b[3] = type; b[4] = len;
    const enc = (str, off, max) => { for (let i = 0; i < str.length && i < max; i++) b[off + i] = str.charCodeAt(i); };
    enc(name, 5, 4); enc(fmtStr, 9, 16); enc(colsStr, 25, 64);
    chunks.push(b);
  };
  // FMT korup dengan length = 0 (tidak boleh infinite loop)
  pushFmt(200, 0, 'BAD', 'Q', 'TimeUS');
  // FMT dengan float16 ('g'): header(3) + Q(8) + g(2) = 13 byte
  pushFmt(201, 13, 'BARO', 'Qg', 'TimeUS,Alt');
  pushFmt(202, 13, 'RCOU', 'QH', 'TimeUS,C3');
  const writeBaroAndRcou = (tSec, alt, pwm) => {
    const b1 = new Uint8Array(13); const dv1 = new DataView(b1.buffer);
    b1[0] = 0xa3; b1[1] = 0x95; b1[2] = 201;
    dv1.setBigUint64(3, BigInt(Math.round(tSec * 1e6)), true);
    // Encode sederhana float16 untuk bilangan positif normal (1.0 .. 100.0)
    let h = 0;
    if (alt > 0) {
      const e = Math.floor(Math.log2(alt));
      const m = Math.round((alt / Math.pow(2, e) - 1) * 1024);
      h = ((e + 15) << 10) | (m & 0x3ff);
    }
    dv1.setUint16(11, h, true);
    chunks.push(b1);

    const b2 = new Uint8Array(13); const dv2 = new DataView(b2.buffer);
    b2[0] = 0xa3; b2[1] = 0x95; b2[2] = 202;
    dv2.setBigUint64(3, BigInt(Math.round(tSec * 1e6)), true);
    dv2.setUint16(11, pwm, true);
    chunks.push(b2);
  };
  // Baris boot TimeUS = 0, lalu darat 1..4s, terbang 4..14s (alt=20m, pwm=1650), mendarat 14..20s
  writeBaroAndRcou(0, 0, 1100);
  for (let s = 1; s <= 20; s += 0.25) {
    const air = s >= 4 && s <= 14;
    writeBaroAndRcou(s, air ? 20 : 0, air ? 1650 : 1100);
  }
  const totalLen = chunks.reduce((a, c) => a + c.length, 0);
  const full = new Uint8Array(totalLen);
  let p = 0; for (const c of chunks) { full.set(c, p); p += c.length; }
  const parsed = parseDataflash(full.buffer);
  const L = new FlightLog(parsed, 'esp32_test.bin', 1);
  check('Parser mengabaikan FMT korup (length=0), membaca float16 (g), & t >= 0', parsed.types.BARO.t[0] === 0 && near(parsed.types.BARO.cols.Alt[20], 20, 0.05));
  check('Estimasi otomatis fase terbang tanpa pesan STAT', L.flySource === 'estimasi' && L.flySegments.length === 1 && L.isFlying(8) === true && L.isFlying(19) === false, JSON.stringify(L.flySegments));
}

export default results;
if (import.meta.url === `file://${process.argv[1]}`) {
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  ${r.detail}`);
  process.exit(results.every((r) => r.ok) ? 0 : 1);
}
