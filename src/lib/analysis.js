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
 * @param {object} o  { band: 0.02|0.05, minBand: lebar pita minimum (satuan sudut; 0 = tanpa batas),
 *                     essWin: durasi jendela e_ss di akhir jendela (s; kosong/0 = 20% akhir),
 *                     pre: detik sebelum step untuk nilai awal, dt }
 */
export function stepMetrics(rS, yS, tStep, tEnd, o = {}) {
  const { band = 0.05, minBand = 0, essWin = null, pre = 0.3, dt = 0.01, rf: rfIn, r0: r0In, scen = null, minRefStep = 1.0 } = o;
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
  const res = { tStep, tEnd, r0, rf, y0, delta, stepSize: rf - r0, band, minBand };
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
  // settling: waktu terakhir keluar dari pita ±tol di sekitar rf, tol = max(band·|Δ|, pita minimum)
  // Sampel NaN (mis. jendela melewati akhir data) dianggap belum berada di dalam pita toleransi.
  const tol = Math.max(band * Math.abs(delta), minBand > 0 ? minBand : 0);
  let lastOut = null;
  for (let k = iStep; k < n; k++) if (!Number.isFinite(Y.v[k]) || Math.abs(Y.v[k] - rf) > tol) lastOut = k;
  let settling = null;
  if (lastOut === null) settling = 0;
  else if (lastOut < n - 1 - Math.round(0.2 / dt)) settling = t[lastOut + 1] - tStep;

  // galat tunak (steady-state error): r_f − rata-rata y pada jendela akhir —
  // essWin detik terakhir (round(essWin/dt) sampel) bila diisi, selain itu 20% terakhir jendela
  const nSS = essWin > 0
    ? Math.max(1, Math.min(n - iStep, Math.round(essWin / dt)))
    : Math.max(1, Math.floor((n - iStep) * 0.2));
  const iSS = n - nSS;
  const yss = mean(Y.v, iSS, n);
  const ess = rf - yss;

  // indeks performa pada [tStep, tEnd]
  const idx = performanceIndices(t, R.v, Y.v, iStep, n, dt, tStep);
  // e_ss% tidak terdefinisi bila setpoint tidak berubah nyata (mis. skenario B atau sekadar jitter PWM stik < minRefStep)
  const stepRef = Math.abs(rf - r0);
  const essPct = scen !== 'B' && stepRef >= Math.max(1e-9, minRefStep) ? (Math.abs(ess) / stepRef) * 100 : null;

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
    tol,
    yss,
    essWindow: nSS * dt,
    ess,
    essPct,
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

/**
 * Chattering sinyal kendali: simpangan baku sampel (n − 1) dari selisih nilai antarsampel
 * berurutan, Δu_k = u_k − u_(k−1) (mis. lebar pulsa RCOU dalam µs), pada satu atau beberapa
 * rentang waktu. Selisih hanya diambil bila kedua sampel berada di dalam rentang yang sama,
 * sehingga lompatan antar-rentang (mis. antar segmen mode) tidak ikut terhitung.
 * Memakai sampel mentah (tanpa resampling).
 * @param {{t:ArrayLike<number>, v:ArrayLike<number>}} series
 * @param {[number,number]|[number,number][]} ranges  [t0,t1] atau daftar [[t0,t1], …]
 * @returns {{sd:number, mean:number, meanAbs:number, maxAbs:number, n:number}}  n = jumlah selisih
 */
export function chattering(series, ranges) {
  const list = Array.isArray(ranges?.[0]) ? ranges : [ranges];
  const { t, v } = series;
  const d = [];
  for (const [a, b] of list) {
    if (!(b > a)) continue;
    let lo = 0; let hi = t.length; // indeks pertama dengan t >= a
    while (lo < hi) { const mid = (lo + hi) >> 1; if (t[mid] < a) lo = mid + 1; else hi = mid; }
    for (let k = lo; k + 1 < t.length && t[k + 1] <= b; k++) {
      const x = v[k + 1] - v[k];
      if (Number.isFinite(x)) d.push(x);
    }
  }
  const c = d.length;
  if (!c) return { sd: NaN, mean: NaN, meanAbs: NaN, maxAbs: NaN, n: 0 };
  let s = 0; let sa = 0; let mx = 0;
  for (const x of d) { s += x; sa += Math.abs(x); if (Math.abs(x) > mx) mx = Math.abs(x); }
  const m = s / c;
  let ss = 0;
  for (const x of d) ss += (x - m) ** 2;
  return { sd: c > 1 ? Math.sqrt(ss / (c - 1)) : NaN, mean: m, meanAbs: sa / c, maxAbs: mx, n: c };
}

/**
 * Perpindahan flight mode dari `from` ke `to` (bawaan MANUAL 0 → FBWA 5, skenario B).
 * @param {{t0:number,t1:number,num:number}[]} segs  segmen mode berurutan (FlightLog.modes)
 * @returns {{t:number, tEnd:number, tPrev:number}[]}  t = waktu perpindahan, tEnd = akhir segmen tujuan,
 *          tPrev = awal segmen asal
 */
export function findModeTransitions(segs, from = 0, to = 5) {
  const out = [];
  for (let k = 1; k < segs.length; k++) {
    if (segs[k - 1].num === from && segs[k].num === to) out.push({ t: segs[k].t0, tEnd: segs[k].t1, tPrev: segs[k - 1].t0 });
  }
  return out;
}

/** Rentang waktu [[t0,t1], …] semua segmen dengan nomor mode `num`. */
export function modeRanges(segs, num) {
  return segs.filter((s) => s.num === num).map((s) => [s.t0, s.t1]);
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

/** Cari frekuensi puncak dominan di atas `minFreq` Hz dari hasil `spectrum()`. */
export function dominantPeak(spec, minFreq = 1) {
  if (!spec?.f?.length || !spec?.mag?.length) return { f: NaN, mag: NaN, idx: -1 };
  let best = -1;
  for (let i = 1; i < spec.mag.length; i++) {
    if (spec.f[i] > minFreq && Number.isFinite(spec.mag[i]) && (best < 0 || spec.mag[i] > spec.mag[best])) best = i;
  }
  return best >= 0 ? { f: spec.f[best], mag: spec.mag[best], idx: best } : { f: NaN, mag: NaN, idx: -1 };
}

/**
 * Spektrogram waktu-frekuensi (Short-Time Fourier Transform / STFT, Hann window, 50% overlap).
 * Mengembalikan { times, freqs, grid, fs, winN, maxMag } untuk digambar sebagai heatmap.
 */
export function spectrogram(series, t0, t1, opts = {}) {
  const fs = opts.fs || 1 / medianDt(series.t);
  const dt = 1 / fs;
  const { t, v } = resample(series, t0, t1, dt);
  let winN = opts.winN || 128;
  while (winN > 32 && winN > v.length / 2) winN >>= 1;
  if (v.length < winN || winN < 16) return { times: new Float64Array(0), freqs: new Float64Array(0), grid: [], fs, winN, maxMag: 0 };
  const hop = Math.max(1, Math.floor(winN / 2));
  const frames = Math.min(400, Math.max(1, Math.floor((v.length - winN) / hop) + 1));
  const actualHop = frames > 1 ? Math.max(1, Math.floor((v.length - winN) / (frames - 1))) : hop;
  const half = winN / 2;
  const freqs = new Float64Array(half);
  for (let k = 0; k < half; k++) freqs[k] = (k * fs) / winN;
  const win = new Float64Array(winN);
  let wsum = 0;
  for (let k = 0; k < winN; k++) { win[k] = 0.5 * (1 - Math.cos((2 * Math.PI * k) / (winN - 1))); wsum += win[k]; }
  const times = new Float64Array(frames);
  const grid = new Array(frames);
  const re = new Float64Array(winN);
  const im = new Float64Array(winN);
  let maxMag = 0;
  for (let fr = 0; fr < frames; fr++) {
    const start = Math.min(v.length - winN, fr * actualHop);
    times[fr] = t[start + (winN >> 1)];
    const m = mean(v, start, start + winN);
    for (let k = 0; k < winN; k++) {
      const x = v[start + k];
      re[k] = (Number.isFinite(x) ? x - m : 0) * win[k];
      im[k] = 0;
    }
    fftInPlace(re, im);
    const col = new Float64Array(half);
    for (let k = 1; k < half; k++) {
      const mag = (2 * Math.hypot(re[k], im[k])) / wsum;
      col[k] = mag;
      if (mag > maxMag) maxMag = mag;
    }
    grid[fr] = col;
  }
  return { times, freqs, grid, fs, winN, maxMag };
}

/**
 * Deteksi saturasi aktuator (mis. RCOU menyentuh SERVOn_MIN/SERVOn_MAX) atau integrator windup
 * (suku I mendekati ±IMAX) pada rentang [t0, t1].
 * @param {{t:ArrayLike<number>, v:ArrayLike<number>}} series
 * @param {number} t0
 * @param {number} t1
 * @param {{min?:number, max?:number, margin?:number, minDur?:number}} opts
 */
export function detectSaturation(series, t0 = -Infinity, t1 = Infinity, opts = {}) {
  if (!series?.t?.length) return { bands: [], ratio: 0, totalDur: 0, count: 0 };
  const { min = -Infinity, max = Infinity, margin = 15, minDur = 0.04 } = opts;
  const loLim = Number.isFinite(min) ? min + margin : -Infinity;
  const hiLim = Number.isFinite(max) ? max - margin : Infinity;
  const bands = [];
  let cur = null;
  let nTot = 0; let nSat = 0;
  for (let k = 0; k < series.t.length; k++) {
    const tk = series.t[k];
    if (tk < t0 || tk > t1) continue;
    const x = series.v[k];
    if (!Number.isFinite(x)) continue;
    nTot++;
    const side = x >= hiLim ? 'max' : x <= loLim ? 'min' : null;
    if (side) {
      nSat++;
      if (!cur || cur.side !== side) {
        if (cur && cur.t1 - cur.t0 >= minDur) bands.push(cur);
        cur = { t0: tk, t1: tk, side };
      } else cur.t1 = tk;
    } else if (cur) {
      if (cur.t1 - cur.t0 >= minDur) bands.push(cur);
      cur = null;
    }
  }
  if (cur && cur.t1 - cur.t0 >= minDur) bands.push(cur);
  const totalDur = bands.reduce((a, b) => a + (b.t1 - b.t0), 0);
  return { bands, ratio: nTot ? nSat / nTot : 0, totalDur, count: bands.length };
}

/** Kelas amplitudo step/pemulihan (dibulatkan ke kelipatan 5° terdekat) untuk pengelompokan ulangan uji. */
export function classifyStepAngle(row) {
  const amp = Number.isFinite(row.delta) && Math.abs(row.stepSize ?? 0) < 1 ? row.delta : (row.stepSize ?? row.delta ?? 0);
  if (!Number.isFinite(amp)) return '—';
  const rounded = Math.round(amp / 5) * 5 || Math.round(amp);
  return `${rounded > 0 ? '+' : ''}${rounded}°`;
}

/**
 * Kelompokkan baris hasil Step Response per kondisi uji (Log, Skenario, Axis, Kelas Amplitudo)
 * dan hitung rata-rata ± simpangan baku sampel (n − 1) untuk setiap kelompok (mis. 3 ulangan BAB IV).
 */
export function groupStepResults(results, cols) {
  const map = new Map();
  for (const r of results) {
    const ampClass = classifyStepAngle(r);
    const key = `${r.log || ''}||${r.scenario || ''}||${r.axis || ''}||${ampClass}`;
    if (!map.has(key)) map.set(key, { key, log: r.log, scenario: r.scenario, axis: r.axis, ampClass, items: [] });
    map.get(key).items.push(r);
  }
  const groups = [];
  for (const g of map.values()) {
    const metrics = {};
    for (const [k, , d] of cols) {
      if (d === undefined) continue;
      const v = g.items.map((r) => r[k]).filter(Number.isFinite);
      if (!v.length) continue;
      const m = v.reduce((a, b) => a + b, 0) / v.length;
      const sd = v.length > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)) : 0;
      metrics[k] = { mean: m, sd, n: v.length };
    }
    groups.push({ ...g, n: g.items.length, metrics });
  }
  return groups;
}

/** Buat tabel LaTeX (booktabs) siap pakai untuk skripsi/jurnal dari rekap kelompok atau daftar hasil. */
export function toLatexTable(groups, caption = 'Rekapitulasi metrik respons sistem kendali PID') {
  const cols = [
    ['log', 'Log'], ['scenario', 'Skenario'], ['axis', 'Sumbu'], ['ampClass', 'Kondisi'],
    ['n', '$n$'], ['riseTime', '$t_r$ (s)', 3], ['overshoot', '$M_p$ (\\%)', 2],
    ['settlingTime', '$t_s$ (s)', 3], ['ess', '$e_{ss}$ ($^\\circ$)', 3],
    ['iae', 'IAE', 2], ['itae', 'ITAE', 2], ['rmse', 'RMSE', 3],
  ];
  const texEsc = (s) => String(s ?? '—').replace(/([_%&#$])/g, '\\$1').replace(/°/g, '$^\\circ$');
  const lines = [
    '\\begin{table}[htbp]',
    '  \\centering',
    `  \\caption{${texEsc(caption)}}`,
    '  \\label{tab:step_response}',
    `  \\begin{tabular}{llllr${'c'.repeat(cols.length - 5)}}`,
    '    \\toprule',
    `    ${cols.map((c) => c[1]).join(' & ')} \\\\`,
    '    \\midrule',
  ];
  for (const g of groups) {
    const cells = [
      texEsc(g.log), texEsc(g.scenario), texEsc(g.axis), texEsc(g.ampClass), String(g.n),
      ...cols.slice(5).map(([k, , d]) => {
        const m = g.metrics[k];
        if (!m) return '—';
        return g.n > 1 ? `$${m.mean.toFixed(d)} \\pm ${m.sd.toFixed(d)}$` : `$${m.mean.toFixed(d)}$`;
      }),
    ];
    lines.push(`    ${cells.join(' & ')} \\\\`);
  }
  lines.push('    \\bottomrule', '  \\end{tabular}', '\\end{table}');
  return lines.join('\n');
}

/**
 * Susun data overlay multi-ulangan / multi-log pada sumbu waktu relatif τ = t − t_step.
 * `items` = [{ label, rS, yS, tStep, tEnd, pre, y0, rf, delta }].
 * Bila `normalized = true`, nilai diskalakan menjadi (y − y0)/Δ (0 → 1) agar step berbeda amplitudo/arah bisa dibandingkan;
 * bila `false`, menampilkan sudut asli y(τ). Juga menghitung kurva rata-rata & ±1 SD bila items.length >= 2.
 */
export function buildStepOverlay(items, { dt = 0.01, normalized = false } = {}) {
  if (!items?.length) return null;
  const maxPre = Math.max(...items.map((it) => it.pre ?? 0.3));
  const maxDur = Math.max(...items.map((it) => it.tEnd - it.tStep));
  const n = Math.max(2, Math.floor((maxDur + maxPre) / dt) + 1);
  const tau = new Array(n);
  for (let k = 0; k < n; k++) tau[k] = -maxPre + k * dt;

  const curves = items.map((it) => {
    const arr = new Array(n).fill(null);
    const dur = it.tEnd - it.tStep;
    const pre = it.pre ?? 0.3;
    const y0 = it.y0 ?? lerpAt(it.yS.t, it.yS.v, it.tStep);
    const delta = it.delta ?? ((it.rf ?? 0) - y0);
    for (let k = 0; k < n; k++) {
      const rel = tau[k];
      if (rel < -pre || rel > dur) continue;
      const tAbs = it.tStep + rel;
      if (tAbs < it.yS.t[0] || tAbs > it.yS.t[it.yS.t.length - 1]) continue;
      const yv = lerpAt(it.yS.t, it.yS.v, tAbs);
      if (!Number.isFinite(yv)) continue;
      arr[k] = normalized ? (Math.abs(delta) > 1e-6 ? (yv - y0) / delta : null) : yv;
    }
    return arr;
  });

  // Referensi step ideal (0 → 1 untuk normalized, atau setpoint item pertama bila tidak normalized)
  const ref = new Array(n).fill(null);
  if (normalized) {
    for (let k = 0; k < n; k++) ref[k] = tau[k] < 0 ? 0 : 1;
  } else if (items[0].rS) {
    const it0 = items[0];
    for (let k = 0; k < n; k++) {
      const tAbs = it0.tStep + tau[k];
      if (tAbs >= it0.rS.t[0] && tAbs <= it0.rS.t[it0.rS.t.length - 1]) ref[k] = lerpAt(it0.rS.t, it0.rS.v, tAbs);
    }
  }

  let meanCurve = null; let upperCurve = null; let lowerCurve = null;
  if (items.length >= 2) {
    meanCurve = new Array(n).fill(null);
    upperCurve = new Array(n).fill(null);
    lowerCurve = new Array(n).fill(null);
    for (let k = 0; k < n; k++) {
      const vals = curves.map((c) => c[k]).filter((v) => v !== null && Number.isFinite(v));
      if (vals.length >= 2) {
        const m = vals.reduce((a, b) => a + b, 0) / vals.length;
        const sd = Math.sqrt(vals.reduce((a, b) => a + (b - m) ** 2, 0) / (vals.length - 1));
        meanCurve[k] = m;
        upperCurve[k] = m + sd;
        lowerCurve[k] = m - sd;
      }
    }
  }
  return { tau, ref, curves, meanCurve, upperCurve, lowerCurve };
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
  const validIdx = list.map((s, i) => (s && s.t?.length ? i : -1)).filter((i) => i >= 0);
  if (!validIdx.length) return null;
  if (t0 === undefined) t0 = Math.min(...validIdx.map((i) => list[i].t[0] + (offsets[i] || 0)));
  if (t1 === undefined) t1 = Math.max(...validIdx.map((i) => list[i].t[list[i].t.length - 1] + (offsets[i] || 0)));
  const dtMin = Math.min(...validIdx.map((i) => medianDt(list[i].t)));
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
