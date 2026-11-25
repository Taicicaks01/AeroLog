// Analisis kendali: resampling, deteksi step, metrik respons langkah,
// indeks performa (IAE/ISE/ITAE/RMSE), FFT, dan statistik dasar.
// Semua fungsi murni (tanpa UI) supaya bisa diuji terpisah: npm run test:analysis
import { lerpAt } from './logmodel.js';

/** Resample deret {t,v} ke grid seragam [t0,t1] dengan langkah dt. */
export function resample(series, t0, t1, dt) {
  const n = Math.max(2, Math.floor((t1 - t0) / dt) + 1);
  const t = new Float64Array(n);
  const v = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const tk = t0 + k * dt;
    t[k] = tk;
    v[k] = tk < series.t[0] || tk > series.t[series.t.length - 1] ? NaN : lerpAt(series.t, series.v, tk);
  }
  return { t, v };
}

/** Median interval sampling (detik) dari deret waktu. */
export function medianDt(t) {
  if (!t || t.length < 3) return 0.02;
  const n = Math.min(t.length - 1, 2000);
  const step = Math.max(1, Math.floor((t.length - 1) / n));
  const d = [];
  for (let k = 0; k + step < t.length; k += step) d.push(t[k + 1] - t[k]);
  d.sort((a, b) => a - b);
  return d[d.length >> 1] || 0.02;
}

const mean = (a, i0 = 0, i1 = a.length) => {
  let s = 0; let c = 0;
  for (let k = i0; k < i1; k++) if (Number.isFinite(a[k])) { s += a[k]; c++; }
  return c ? s / c : NaN;
};
const median = (arr) => {
  const a = arr.filter(Number.isFinite).sort((x, y) => x - y);
  return a.length ? a[a.length >> 1] : NaN;
};

/**
 * Deteksi otomatis perubahan setpoint berbentuk langkah (step) dari data setpoint r(t).
 * Algoritma: cari "plateau" (setpoint hampir konstan ≥ minHold detik), lalu step adalah
 * transisi cepat (≤ maxTrans detik) antara dua plateau yang selisihnya ≥ minAmp.
 */
export function detectSteps(rSeries, opts = {}) {
  const { minAmp = 5, minHold = 0.8, maxTrans = 0.6, flatRate = 8, dt = 0.01, maxWindow = 6 } = opts;
  const t0 = rSeries.t[0];
  const t1 = rSeries.t[rSeries.t.length - 1];
  const { t, v } = resample(rSeries, t0, t1, dt);
  const n = t.length;
  // laju perubahan setpoint (dihaluskan 3 sampel)
  const flat = new Uint8Array(n);
  for (let k = 2; k < n - 2; k++) {
    const rate = Math.abs(v[k + 2] - v[k - 2]) / (4 * dt);
    flat[k] = rate < flatRate ? 1 : 0;
  }
  const plateaus = [];
  let s = -1;
  for (let k = 0; k <= n; k++) {
    if (k < n && flat[k]) { if (s < 0) s = k; continue; }
    if (s >= 0) {
      const len = (k - s) * dt;
      if (len >= minHold) plateaus.push({ i0: s, i1: k - 1, t0: t[s], t1: t[k - 1], val: median(Array.from(v.subarray(s, k))) });
      s = -1;
    }
  }
  const steps = [];
  for (let p = 0; p + 1 < plateaus.length; p++) {
    const A = plateaus[p];
    const B = plateaus[p + 1];
    const gap = B.t0 - A.t1;
    const amp = B.val - A.val;
    if (gap <= maxTrans && Math.abs(amp) >= minAmp) {
      // awal step = sampel pertama yang menyimpang >10% amplitudo dari plateau A
      let k = A.i1;
      while (k < B.i0 && Math.abs(v[k] - A.val) <= 0.1 * Math.abs(amp)) k++;
      const tS = t[Math.max(A.i0, k - 1)];
      steps.push({ tStep: tS, tEnd: Math.min(B.t1, tS + maxWindow), r0: A.val, rf: B.val, amp });
    }
  }
  return steps;
}

/**
 * Metrik respons langkah (step response) dari setpoint r dan aktual y.
 * @param {{t:Float64Array,v:ArrayLike<number>}} rS  setpoint (mis. ATT.DesRoll)
 * @param {{t:Float64Array,v:ArrayLike<number>}} yS  aktual   (mis. ATT.Roll)
 * @param {number} tStep  waktu step (s)
 * @param {number} tEnd   akhir jendela analisis (s)
 * @param {object} o  { band: 0.02|0.05, pre: detik sebelum step untuk nilai awal, dt }
 */
export function stepMetrics(rS, yS, tStep, tEnd, o = {}) {
  const { band = 0.05, pre = 0.3, dt = 0.01, rf: rfIn, r0: r0In } = o;
  const tA = tStep - pre;
  const R = resample(rS, tA, tEnd, dt);
  const Y = resample(yS, tA, tEnd, dt);
  const t = R.t;
  const n = t.length;
  const iStep = Math.round(pre / dt);
  const r0 = r0In ?? mean(R.v, 0, iStep);
  const y0 = mean(Y.v, 0, iStep);
  const iTail = iStep + Math.floor((n - iStep) * 0.5);
  const rf = rfIn ?? median(Array.from(R.v.subarray(iTail)));
  const delta = rf - y0;
  const res = { tStep, tEnd, r0, rf, y0, stepSize: rf - r0, band };
  if (!Number.isFinite(delta) || Math.abs(delta) < 1e-6) return { ...res, error: 'Amplitudo step terlalu kecil' };

  let t10 = null; let t50 = null; let t90 = null;
  let zMax = -Infinity; let iPeak = iStep;
  for (let k = iStep; k < n; k++) {
    const z = (Y.v[k] - y0) / delta;
    if (!Number.isFinite(z)) continue;
    if (t10 === null && z >= 0.1) t10 = t[k];
    if (t50 === null && z >= 0.5) t50 = t[k];
    if (t90 === null && z >= 0.9) t90 = t[k];
    if (z > zMax) { zMax = z; iPeak = k; }
  }
  // settling: waktu terakhir keluar dari pita ±band·|Δ| di sekitar rf
  const tol = band * Math.abs(delta);
  let lastOut = null;
  for (let k = iStep; k < n; k++) if (Math.abs(Y.v[k] - rf) > tol) lastOut = k;
  let settling = null;
  if (lastOut === null) settling = 0;
  else if (lastOut < n - 1 - Math.round(0.2 / dt)) settling = t[lastOut + 1] - tStep;

  // galat tunak (steady-state error): rata-rata e pada 20% terakhir jendela
  const iSS = n - Math.max(1, Math.floor((n - iStep) * 0.2));
  const yss = mean(Y.v, iSS, n);
  const ess = rf - yss;

  // indeks performa pada [tStep, tEnd]
  const idx = performanceIndices(t, R.v, Y.v, iStep, n, dt, tStep);

  return {
    ...res,
    riseTime: t10 !== null && t90 !== null ? t90 - t10 : null,
    t10: t10 !== null ? t10 - tStep : null,
    t90: t90 !== null ? t90 - tStep : null,
    delayTime: t50 !== null ? t50 - tStep : null,
    peakTime: t[iPeak] - tStep,
    peak: Y.v[iPeak],
    overshoot: Math.max(0, (zMax - 1) * 100),
    settlingTime: settling,
    yss,
    ess,
    essPct: Math.abs(rf - r0) > 1e-9 ? (Math.abs(ess) / Math.abs(rf - r0)) * 100 : null,
    ...idx,
  };
}

/** IAE, ISE, ITAE, RMSE, MAE, galat maksimum untuk e = r - y. */
export function performanceIndices(t, r, y, i0, i1, dt, tRef = t[i0]) {
  let iae = 0; let ise = 0; let itae = 0; let maxAbs = 0; let c = 0;
  for (let k = i0; k < i1; k++) {
    const e = r[k] - y[k];
    if (!Number.isFinite(e)) continue;
    const ae = Math.abs(e);
    iae += ae * dt;
    ise += e * e * dt;
    itae += (t[k] - tRef) * ae * dt;
    if (ae > maxAbs) maxAbs = ae;
    c++;
  }
  const T = c * dt;
  return { iae, ise, itae, rmse: c ? Math.sqrt(ise / T) : NaN, mae: c ? iae / T : NaN, maxErr: maxAbs, samples: c };
}

/** Indeks performa tracking pada jendela waktu bebas. */
export function trackingMetrics(rS, yS, t0, t1, dt = 0.01) {
  const R = resample(rS, t0, t1, dt);
  const Y = resample(yS, t0, t1, dt);
  return performanceIndices(R.t, R.v, Y.v, 0, R.t.length, dt, t0);
}

/** FFT radix-2 in-place (re, im panjang 2^n). */
function fftInPlace(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang); const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1; let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k; const b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

/** Spektrum amplitudo satu sisi (Hann window). Mengembalikan {f, mag, fs}. */
export function spectrum(series, t0, t1, fs) {
  fs = fs || 1 / medianDt(series.t);
  const dt = 1 / fs;
  const { v } = resample(series, t0, t1, dt);
  let N = 1;
  while (N < v.length && N < 1 << 18) N <<= 1;
  if (N > v.length) N >>= 1;
  if (N < 16) return { f: new Float64Array(0), mag: new Float64Array(0), fs };
  const off = Math.floor((v.length - N) / 2);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const m = mean(v, off, off + N);
  let wsum = 0;
  for (let k = 0; k < N; k++) {
    const w = 0.5 * (1 - Math.cos((2 * Math.PI * k) / (N - 1)));
    const x = v[off + k];
    re[k] = (Number.isFinite(x) ? x - m : 0) * w;
    wsum += w;
  }
  fftInPlace(re, im);
  const half = N / 2;
  const f = new Float64Array(half);
  const mag = new Float64Array(half);
  for (let k = 0; k < half; k++) {
    f[k] = (k * fs) / N;
    mag[k] = (2 * Math.hypot(re[k], im[k])) / wsum;
  }
  return { f, mag, fs, N };
}

/** Statistik dasar kolom pada rentang waktu. */
export function stats(series, t0 = -Infinity, t1 = Infinity) {
  let min = Infinity; let max = -Infinity; let s = 0; let s2 = 0; let c = 0;
  for (let k = 0; k < series.t.length; k++) {
    const tk = series.t[k];
    if (tk < t0 || tk > t1) continue;
    const x = series.v[k];
    if (!Number.isFinite(x)) continue;
    if (x < min) min = x;
    if (x > max) max = x;
    s += x; s2 += x * x; c++;
  }
  const m = c ? s / c : NaN;
  return { min, max, mean: m, std: c ? Math.sqrt(Math.max(0, s2 / c - m * m)) : NaN, rms: c ? Math.sqrt(s2 / c) : NaN, n: c };
}

export const fmt = (x, d = 2) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : x.toFixed(d));

/**
 * Menyelaraskan beberapa deret (waktu sampling berbeda) ke satu grid waktu seragam
 * agar bisa ditampilkan bersama di uPlot. Mengembalikan [x, y1, y2, …] (null = tidak ada data).
 */
export function alignSeries(list, t0, t1, maxPts = 150000, offsets = []) {
  const valid = list.filter(Boolean);
  if (!valid.length) return null;
  if (t0 === undefined) t0 = Math.min(...valid.map((s) => s.t[0]));
  if (t1 === undefined) t1 = Math.max(...valid.map((s) => s.t[s.t.length - 1]));
  const dtMin = Math.min(...valid.map((s) => medianDt(s.t)));
  const dt = Math.max(dtMin, (t1 - t0) / maxPts);
  const n = Math.max(2, Math.floor((t1 - t0) / dt) + 1);
  const x = new Array(n);
  for (let k = 0; k < n; k++) x[k] = t0 + k * dt;
  const ys = list.map((s, i) => {
    const y = new Array(n).fill(null);
    if (!s) return y;
    const off = offsets[i] || 0;
    const a = s.t[0] + off; const b = s.t[s.t.length - 1] + off;
    for (let k = 0; k < n; k++) {
      const tk = x[k];
      if (tk < a || tk > b) continue;
      const v = lerpAt(s.t, s.v, tk - off);
      y[k] = Number.isFinite(v) ? v : null;
    }
    return y;
  });
  return [x, ...ys];
}
