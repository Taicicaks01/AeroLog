// Spektrum frekuensi (FFT, Hann window) + Spektrogram waktu-frekuensi (STFT) untuk
// gyro/akselerometer — membantu menentukan frekuensi notch/low-pass filter dan getaran frame/propeller.
import { useEffect, useMemo, useRef, useState } from 'react';
import Chart, { exportJournalPng, PALETTE } from '../components/Chart.jsx';
import { spectrum, dominantPeak, spectrogram, fmt, medianDt } from '../lib/analysis.js';
import { clock } from '../lib/clock.js';
import { saveFile, pngFilter } from '../lib/save.js';

function getCandidates(log) {
  return ['IMU', 'IMU[0]', 'IMU[1]', 'GYR', 'ACC', 'ISBD']
    .filter((m) => log.types[m] && !log.types[m].multiInstance)
    .flatMap((m) => ['GyrX', 'GyrY', 'GyrZ', 'AccX', 'AccY', 'AccZ'].filter((c) => log.types[m].cols[c]).map((c) => `${m}.${c}`));
}

function defaultSelection(candidates) {
  const gyr0 = candidates.filter((c) => /^(IMU(\[0\])?|GYR)\.Gyr[XYZ]$/.test(c)).slice(0, 3);
  return gyr0.length ? gyr0 : candidates.slice(0, 3);
}

/** Peta warna magma/inferno-like untuk heatmap spektrogram (0..1 -> [r,g,b]). */
function heatColor(u) {
  const x = Math.max(0, Math.min(1, u));
  const r = Math.round(255 * Math.min(1, Math.max(0, 1.55 * x - 0.08)));
  const g = Math.round(255 * Math.min(1, Math.max(0, x < 0.45 ? x * 0.4 : (x - 0.4) * 1.6)));
  const b = Math.round(255 * (x < 0.5 ? 0.15 + x * 1.4 : Math.max(0, 0.85 - (x - 0.5) * 1.3)));
  return [r, g, b];
}

function SpectrogramCard({ log, signal, signals, onSignal, t0, t1 }) {
  const [winN, setWinN] = useState(128);
  const [dbScale, setDbScale] = useState(true);
  const [hover, setHover] = useState(null);
  const cvRef = useRef(null);

  const stft = useMemo(() => {
    if (!signal) return null;
    const s = log.series(...signal.split('.'));
    return s ? spectrogram(s, t0, t1, { winN }) : null;
  }, [log, signal, t0, t1, winN]);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv || !stft || !stft.grid.length || stft.freqs.length < 2) return;
    const dpr = window.devicePixelRatio || 1;
    const W = cv.clientWidth || 720;
    const H = 250;
    cv.width = W * dpr;
    cv.height = H * dpr;
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#090d18';
    g.fillRect(0, 0, W, H);

    const padL = 52; const padR = 16; const padT = 10; const padB = 30;
    const pw = Math.max(10, W - padL - padR);
    const ph = Math.max(10, H - padT - padB);
    const nx = stft.grid.length;
    const ny = stft.freqs.length - 1; // lewati bin DC (0 Hz)

    // Gambar matriks ke offscreen canvas lalu skalakan mulus ke area plot
    const off = document.createElement('canvas');
    off.width = nx;
    off.height = ny;
    const og = off.getContext('2d');
    const img = og.createImageData(nx, ny);
    const maxM = Math.max(stft.maxMag, 1e-9);
    const floorDb = -48;
    for (let ix = 0; ix < nx; ix++) {
      const col = stft.grid[ix];
      for (let iy = 1; iy <= ny; iy++) {
        const mag = col[iy];
        const norm = dbScale
          ? Math.max(0, (20 * Math.log10(Math.max(mag, 1e-12) / maxM) - floorDb) / -floorDb)
          : mag / maxM;
        const [r, gr, b] = heatColor(norm);
        const row = ny - iy;
        const p = (row * nx + ix) * 4;
        img.data[p] = r; img.data[p + 1] = gr; img.data[p + 2] = b; img.data[p + 3] = 255;
      }
    }
    og.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true;
    g.drawImage(off, padL, padT, pw, ph);

    // Sumbu & label
    g.strokeStyle = '#2a3856';
    g.lineWidth = 1;
    g.strokeRect(padL, padT, pw, ph);
    g.fillStyle = '#b3bed1';
    g.font = '11.5px "Segoe UI", sans-serif';
    const fMax = stft.freqs[ny];
    g.textAlign = 'right'; g.textBaseline = 'middle';
    for (let k = 0; k <= 4; k++) {
      const y = padT + ph - (k / 4) * ph;
      const fv = (k / 4) * fMax;
      g.fillText(`${fv.toFixed(0)} Hz`, padL - 6, y);
    }
    g.textAlign = 'center'; g.textBaseline = 'top';
    const ta = stft.times[0]; const tb = stft.times[nx - 1];
    for (let k = 0; k <= 5; k++) {
      const x = padL + (k / 5) * pw;
      const tv = ta + (k / 5) * (tb - ta);
      g.fillText(`${tv.toFixed(1)} s`, x, padT + ph + 6);
    }
  }, [stft, dbScale]);

  const onMove = (e) => {
    if (!stft?.grid.length || !cvRef.current) return;
    const r = cvRef.current.getBoundingClientRect();
    const padL = 52; const padR = 16; const padT = 10; const padB = 30;
    const pw = r.width - padL - padR; const ph = r.height - padT - padB;
    const ux = (e.clientX - r.left - padL) / pw;
    const uy = 1 - (e.clientY - r.top - padT) / ph;
    if (ux < 0 || ux > 1 || uy < 0 || uy > 1) { setHover(null); return; }
    const ix = Math.min(stft.grid.length - 1, Math.max(0, Math.round(ux * (stft.grid.length - 1))));
    const ny = stft.freqs.length - 1;
    const iy = Math.min(ny, Math.max(1, Math.round(uy * ny)));
    setHover({ t: stft.times[ix], f: stft.freqs[iy], mag: stft.grid[ix][iy] });
  };

  const exportPng = async () => {
    if (!cvRef.current) return;
    const blob = await new Promise((res) => cvRef.current.toBlob(res, 'image/png'));
    if (blob) saveFile(`spectrogram_${(signal || 'imu').replace(/[^a-z0-9]/gi, '_')}.png`, blob, pngFilter);
  };

  return (
    <div className="card">
      <div className="card-head">
        <h3>Spektrogram Waktu-Frekuensi (STFT)</h3>
        <select value={signal || ''} onChange={(e) => onSignal(e.target.value)}>
          {signals.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <label className="row hint">Window
          <select value={winN} onChange={(e) => setWinN(+e.target.value)}>
            {[64, 128, 256, 512].map((n) => <option key={n} value={n}>{n} pt</option>)}
          </select>
        </label>
        <label className="row hint"><input type="checkbox" checked={dbScale} onChange={(e) => setDbScale(e.target.checked)} />Skala dB</label>
        {hover && <span className="hint" style={{ fontFamily: 'var(--mono)' }}>t={fmt(hover.t, 2)} s · f={fmt(hover.f, 1)} Hz · amp={fmt(hover.mag, 3)}</span>}
        <div className="spacer" />
        <button className="btn small" disabled={!stft?.grid.length} onClick={exportPng}>PNG</button>
      </div>
      {!stft?.grid.length ? <div className="hint" style={{ padding: 24, textAlign: 'center' }}>Rentang data terlalu pendek untuk jendela STFT ini.</div> : (
        <canvas ref={cvRef} style={{ width: '100%', height: 250, display: 'block', cursor: 'crosshair' }}
          onMouseMove={onMove} onMouseLeave={() => setHover(null)}
          onClick={() => hover && clock.set({ t: hover.t })} title="Klik untuk memindahkan waktu replay" />
      )}
      <div className="hint" style={{ marginTop: 6 }}>Sumbu X = waktu (s), sumbu Y = frekuensi (Hz), warna makin terang = amplitudo getaran makin kuat. Klik pada spektrogram untuk melompat ke waktu tersebut.</div>
    </div>
  );
}

export default function FftTab({ log }) {
  const candidates = useMemo(() => getCandidates(log), [log]);
  const [sel, setSel] = useState(() => defaultSelection(candidates));
  const [specSig, setSpecSig] = useState(() => defaultSelection(candidates)[0] ?? '');
  const [rangeMode, setRangeMode] = useState('flying');
  const [custom, setCustom] = useState([0, log.duration]);
  const [yLog, setYLog] = useState(true);
  const [minPeakHz, setMinPeakHz] = useState(2);

  useEffect(() => {
    const def = defaultSelection(candidates);
    setSel(def);
    setSpecSig(def[0] ?? candidates[0] ?? '');
    setCustom([0, log.duration]);
  }, [log.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const flyRange = log.flySegments?.length
    ? [log.flySegments[0][0], log.flySegments[log.flySegments.length - 1][1]]
    : [0, log.duration];
  const [t0, t1] = rangeMode === 'all' ? [0, log.duration] : rangeMode === 'custom' ? custom : flyRange;

  const specs = useMemo(() => sel.map((k) => { const s = log.series(...k.split('.')); return s ? { k, ...spectrum(s, t0, t1) } : null; }).filter(Boolean), [sel, t0, t1, log]);
  const data = useMemo(() => {
    const valid = specs.filter((s) => s.f.length > 1);
    if (!valid.length) return null;
    const base = valid.reduce((a, b) => (b.f.length > a.f.length ? b : a));
    const x = Array.from(base.f).slice(1);
    const ys = specs.map((s) => x.map((fx) => {
      if (!s.f.length) return null;
      const i = Math.round((fx / (s.fs / 2)) * s.f.length);
      return i > 0 && i < s.mag.length ? Math.max(s.mag[i], 1e-9) : null;
    }));
    return [x, ...ys];
  }, [specs]);
  const series = useMemo(() => specs.map((s, i) => ({ label: s.k, color: PALETTE[i % PALETTE.length] })), [specs]);
  const peaks = useMemo(() => specs.map((s) => {
    const pk = dominantPeak(s, minPeakHz);
    return { k: s.k, f: pk.f, m: pk.mag, fs: s.fs, N: s.N };
  }), [specs, minPeakHz]);

  const toggle = (k) => setSel((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));
  const refSig = candidates.find((c) => /GyrX/.test(c)) ?? candidates[0];
  const imuRate = refSig ? 1 / medianDt(log.series(...refSig.split('.')).t) : NaN;

  return (
    <div className="page with-side">
      <div className="pane bordered">
        <div className="section-title" style={{ marginTop: 0 }}>Sinyal</div>
        {candidates.map((k) => <label key={k} className="row" style={{ margin: '3px 0' }}><input type="checkbox" checked={sel.includes(k)} onChange={() => toggle(k)} />{k}</label>)}
        {!candidates.length && <div className="hint">Tidak ada pesan IMU/GYR/ACC di log ini.</div>}
        <div className="section-title">Rentang waktu</div>
        <select value={rangeMode} onChange={(e) => setRangeMode(e.target.value)}>
          <option value="flying">Saat terbang ({log.flySource === 'estimasi' ? 'estimasi' : 'takeoff → landing'})</option>
          <option value="all">Seluruh log</option>
          <option value="custom">Manual</option>
        </select>
        {rangeMode === 'custom' && <div className="row" style={{ marginTop: 6 }}>
          <input type="number" value={custom[0]} onChange={(e) => setCustom([+e.target.value, custom[1]])} /> –
          <input type="number" value={custom[1]} onChange={(e) => setCustom([custom[0], +e.target.value])} /> s</div>}
        <label className="row" style={{ marginTop: 10 }}><input type="checkbox" checked={yLog} onChange={(e) => setYLog(e.target.checked)} />Sumbu Y logaritmik</label>
        <div className="section-title" style={{ justifyContent: 'space-between' }}>
          <span>Puncak dominan (&gt; {minPeakHz} Hz)</span>
          <input type="number" min="0.5" step="0.5" value={minPeakHz} onChange={(e) => setMinPeakHz(Math.max(0.1, +e.target.value || 1))} style={{ width: 54, padding: '1px 5px', fontSize: 11 }} title="Batas frekuensi bawah pencarian puncak agar gerak manuver lambat pesawat tidak ikut terhitung sebagai getaran" />
        </div>
        <table className="tbl"><tbody>{peaks.map((p) => <tr key={p.k}><td>{p.k}</td><td className="num">{fmt(p.f, 2)} Hz</td><td className="num hint">{fmt(p.m, 3)}</td></tr>)}</tbody></table>
        <div className="hint" style={{ marginTop: 10, lineHeight: 1.5 }}>
          Laju log IMU ≈ {fmt(imuRate, 0)} Hz → frekuensi Nyquist {fmt(imuRate / 2, 0)} Hz. Untuk analisis getaran propeller/motor laju tinggi gunakan batch sampler (INS_LOG_BAT_*, pesan ISBH/ISBD).
        </div>
      </div>
      <div className="pane">
        <div className="card">
          <div className="card-head"><h3>Amplitude spectrum — {fmt(t0, 1)} s … {fmt(t1, 1)} s</h3><div className="spacer" />
            <button className="btn small" disabled={!data} onClick={() => exportJournalPng({ series, data, xLabel: 'Frequency (Hz)', yLabel: 'Amplitude', yLog, xTime: false, title: 'IMU frequency spectrum' }, 'fft_spectrum.png')}>PNG (jurnal)</button>
          </div>
          <Chart data={data} series={series} height={360} xLabel="Frequency (Hz)" yLabel="Amplitude" xTime={false} yLog={yLog} showClock={false} />
          {peaks[0]?.N && <div className="hint">FFT N = {peaks[0].N} titik, fs = {fmt(peaks[0].fs, 1)} Hz, resolusi {fmt(peaks[0].fs / peaks[0].N, 3)} Hz, Hann window, mean dihapus.</div>}
        </div>
        {candidates.length > 0 && (
          <SpectrogramCard log={log} signal={sel.includes(specSig) ? specSig : (sel[0] ?? specSig)} signals={candidates} onSignal={setSpecSig} t0={t0} t1={t1} />
        )}
      </div>
    </div>
  );
}
