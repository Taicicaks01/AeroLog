// Spektrum frekuensi (FFT, Hann window) untuk gyro/akselerometer — membantu
// menentukan frekuensi notch/low-pass filter dan memeriksa getaran frame/propeller.
import { useMemo, useState } from 'react';
import Chart, { exportJournalPng, PALETTE } from '../components/Chart.jsx';
import { spectrum, fmt, medianDt } from '../lib/analysis.js';

const DEFAULTS = ['IMU.GyrX', 'IMU.GyrY', 'IMU.GyrZ'];

export default function FftTab({ log }) {
  const [sel, setSel] = useState(DEFAULTS.filter((s) => log.has(...s.split('.'))));
  const [rangeMode, setRangeMode] = useState('flying');
  const [custom, setCustom] = useState([0, log.duration]);
  const [yLog, setYLog] = useState(true);

  const fly = log.events.filter((e) => e.kind === 'takeoff' || e.kind === 'landing');
  const [t0, t1] = rangeMode === 'all' ? [0, log.duration] : rangeMode === 'custom' ? custom
    : [fly.find((e) => e.kind === 'takeoff')?.t ?? 0, fly.reverse().find((e) => e.kind === 'landing')?.t ?? log.duration];

  const specs = useMemo(() => sel.map((k) => { const s = log.series(...k.split('.')); return s ? { k, ...spectrum(s, t0, t1) } : null; }).filter(Boolean), [sel, t0, t1, log]);
  const data = useMemo(() => {
    if (!specs.length) return null;
    const base = specs.reduce((a, b) => (b.f.length > a.f.length ? b : a));
    const x = Array.from(base.f).slice(1);
    const ys = specs.map((s) => x.map((fx) => {
      const i = Math.round((fx / (s.fs / 2)) * s.f.length);
      return i > 0 && i < s.mag.length ? Math.max(s.mag[i], 1e-9) : null;
    }));
    return [x, ...ys];
  }, [specs]);
  const series = useMemo(() => specs.map((s, i) => ({ label: s.k, color: PALETTE[i % PALETTE.length] })), [specs]);
  const peaks = specs.map((s) => {
    let best = 1;
    for (let i = 2; i < s.mag.length; i++) if (s.f[i] > 1 && s.mag[i] > s.mag[best]) best = i;
    return { k: s.k, f: s.f[best], m: s.mag[best], fs: s.fs, N: s.N };
  });

  const candidates = ['IMU', 'IMU[0]', 'IMU[1]', 'GYR', 'ACC', 'ISBD'].filter((m) => log.types[m] && !log.types[m].multiInstance)
    .flatMap((m) => ['GyrX', 'GyrY', 'GyrZ', 'AccX', 'AccY', 'AccZ'].filter((c) => log.types[m].cols[c]).map((c) => `${m}.${c}`));
  const toggle = (k) => setSel((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]));
  const imuRate = log.has('IMU', 'GyrX') ? 1 / medianDt(log.series('IMU', 'GyrX').t) : NaN;

  return (
    <div className="page with-side">
      <div className="pane bordered">
        <div className="section-title" style={{ marginTop: 0 }}>Sinyal</div>
        {candidates.map((k) => <label key={k} className="row" style={{ margin: '3px 0' }}><input type="checkbox" checked={sel.includes(k)} onChange={() => toggle(k)} />{k}</label>)}
        <div className="section-title">Rentang waktu</div>
        <select value={rangeMode} onChange={(e) => setRangeMode(e.target.value)}>
          <option value="flying">Saat terbang (takeoff → landing)</option><option value="all">Seluruh log</option><option value="custom">Manual</option>
        </select>
        {rangeMode === 'custom' && <div className="row" style={{ marginTop: 6 }}>
          <input type="number" value={custom[0]} onChange={(e) => setCustom([+e.target.value, custom[1]])} /> –
          <input type="number" value={custom[1]} onChange={(e) => setCustom([custom[0], +e.target.value])} /> s</div>}
        <label className="row" style={{ marginTop: 10 }}><input type="checkbox" checked={yLog} onChange={(e) => setYLog(e.target.checked)} />Sumbu Y logaritmik</label>
        <div className="section-title">Puncak dominan (&gt;1 Hz)</div>
        <table className="tbl"><tbody>{peaks.map((p) => <tr key={p.k}><td>{p.k}</td><td className="num">{fmt(p.f, 2)} Hz</td></tr>)}</tbody></table>
        <div className="hint" style={{ marginTop: 10, lineHeight: 1.5 }}>
          Laju log IMU ≈ {fmt(imuRate, 0)} Hz → frekuensi Nyquist {fmt(imuRate / 2, 0)} Hz. Untuk analisis getaran propeller/motor dibutuhkan data laju tinggi (batch sampler: INS_LOG_BAT_*, pesan ISBH/ISBD).
        </div>
      </div>
      <div className="pane">
        <div className="card">
          <div className="card-head"><h3>Amplitude spectrum — {fmt(t0, 1)} s … {fmt(t1, 1)} s</h3><div className="spacer" />
            <button className="btn small" disabled={!data} onClick={() => exportJournalPng({ series, data, xLabel: 'Frequency (Hz)', yLabel: 'Amplitude', yLog, xTime: false, title: 'IMU frequency spectrum' }, 'fft_spectrum.png')}>PNG (jurnal)</button>
          </div>
          <Chart data={data} series={series} height={460} xLabel="Frequency (Hz)" yLabel="Amplitude" xTime={false} yLog={yLog} showClock={false} />
          {peaks[0] && <div className="hint">FFT N = {peaks[0].N} titik, fs = {fmt(peaks[0].fs, 1)} Hz, resolusi {fmt(peaks[0].fs / peaks[0].N, 3)} Hz, Hann window, mean dihapus.</div>}
        </div>
      </div>
    </div>
  );
}
