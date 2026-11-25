// Uji unit algoritma inti terhadap solusi analitik / implementasi naif.
// Dipakai oleh run-all.mjs; bisa juga dijalankan sendiri: node scripts/validate/unit.mjs
import { stepMetrics, detectSteps, performanceIndices, spectrum, stats, alignSeries, resample, medianDt } from '../../src/lib/analysis.js';
import { idxAt, lerpAt, smoothAt } from '../../src/lib/logmodel.js';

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

export default results;
if (import.meta.url === `file://${process.argv[1]}`) {
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  ${r.detail}`);
  process.exit(results.every((r) => r.ok) ? 0 : 1);
}
