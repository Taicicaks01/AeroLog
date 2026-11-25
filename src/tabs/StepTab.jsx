// Analisis respons langkah (step response) roll/pitch:
// rise time, delay time, peak time, overshoot, settling time, galat tunak (steady-state error),
// serta indeks performa IAE / ISE / ITAE / RMSE. Hasil bisa dikumpulkan & diekspor ke CSV.
import { useMemo, useState } from 'react';
import Chart, { exportJournalPng } from '../components/Chart.jsx';
import { alignSeries, detectSteps, stepMetrics, trackingMetrics, fmt } from '../lib/analysis.js';
import { clock } from '../lib/clock.js';
import { saveFile, toCsv, csvFilter } from '../lib/save.js';
import { STEP_TIPS as TIP } from '../lib/helpContent.js';

const AXES = {
  Roll: { r: ['ATT', 'DesRoll'], y: ['ATT', 'Roll'] },
  Pitch: { r: ['ATT', 'DesPitch'], y: ['ATT', 'Pitch'] },
  'Roll rate': { r: ['PIDR', 'Tar'], y: ['PIDR', 'Act'] },
  'Pitch rate': { r: ['PIDP', 'Tar'], y: ['PIDP', 'Act'] },
};

function Metric({ k, en, v, u }) {
  return <div className="metric"><div className="k">{k} {en && <em>({en})</em>}</div><div className="v">{v}{u && <small> {u}</small>}</div></div>;
}

const COLS = [
  ['log', 'Log'], ['axis', 'Axis'], ['tStep', 't_step (s)', 2], ['stepSize', 'Step (°)', 2], ['riseTime', 'Rise time (s)', 3], ['delayTime', 'Delay (s)', 3],
  ['peakTime', 'Peak time (s)', 3], ['overshoot', 'Overshoot (%)', 2], ['settlingTime', 'Settling (s)', 3], ['ess', 'e_ss (°)', 3], ['essPct', 'e_ss (%)', 2],
  ['iae', 'IAE', 3], ['ise', 'ISE', 3], ['itae', 'ITAE', 3], ['rmse', 'RMSE', 3],
];

export default function StepTab({ log, logs }) {
  const [axis, setAxis] = useState('Roll');
  const [custom, setCustom] = useState({ r: 'ATT.DesRoll', y: 'ATT.Roll' });
  const [opt, setOpt] = useState({ minAmp: 8, minHold: 0.8, maxTrans: 0.6, band: 0.05, window: 4, pre: 0.3 });
  const [win, setWin] = useState(null); // {tStep, tEnd}
  const [results, setResults] = useState([]);
  const [onlyFlying, setOnlyFlying] = useState(true);

  const def = axis === 'Custom' ? { r: custom.r.split('.'), y: custom.y.split('.') } : AXES[axis];
  const rS = log.series(...def.r);
  const yS = log.series(...def.y);
  const units = axis.includes('rate') ? '°/s' : '°';

  const flyRanges = useMemo(() => {
    const r = []; let s = null;
    for (const e of log.events) { if (e.kind === 'takeoff') s = e.t; if (e.kind === 'landing' && s !== null) { r.push([s, e.t]); s = null; } }
    if (s !== null) r.push([s, log.duration]);
    return r;
  }, [log]);

  const steps = useMemo(() => {
    if (!rS) return [];
    const all = detectSteps(rS, { minAmp: opt.minAmp, minHold: opt.minHold, maxTrans: opt.maxTrans, maxWindow: opt.window });
    return onlyFlying && flyRanges.length ? all.filter((s) => flyRanges.some(([a, b]) => s.tStep >= a && s.tStep <= b)) : all;
  }, [rS, opt.minAmp, opt.minHold, opt.maxTrans, opt.window, onlyFlying, flyRanges]);

  const overview = useMemo(() => (rS && yS ? alignSeries([rS, yS], undefined, undefined, 60000) : null), [rS, yS]);
  const ovSeries = useMemo(() => [{ label: `${def.r.join('.')} (setpoint)`, color: '#3fa2ff' }, { label: `${def.y.join('.')} (actual)`, color: '#ff9f1c' }], [def.r.join(), def.y.join()]); // eslint-disable-line

  const m = useMemo(() => (win && rS && yS ? stepMetrics(rS, yS, win.tStep, win.tEnd, { band: opt.band, pre: opt.pre }) : null), [win, rS, yS, opt.band, opt.pre]);
  const zoom = useMemo(() => {
    if (!win || !rS || !yS) return null;
    const d = alignSeries([rS, yS], win.tStep - opt.pre - 0.5, win.tEnd, 20000);
    if (!d) return null;
    d[0] = d[0].map((x) => x - win.tStep);
    return d;
  }, [win, rS, yS, opt.pre]);
  const zSeries = useMemo(() => [{ label: 'Setpoint', color: '#3fa2ff', width: 1.6 }, { label: 'Actual', color: '#ff9f1c', width: 1.6 }], []);

  const markers = m && !m.error ? [
    { t: 0, color: '#9aa6b8', label: 'step' },
    m.t10 != null && { t: m.t10, color: '#b07cff', label: '10%' },
    m.t90 != null && { t: m.t90, color: '#b07cff', label: '90%' },
    { t: m.peakTime, color: '#e5484d', label: `peak ${fmt(m.overshoot, 1)}%` },
    m.settlingTime != null && { t: m.settlingTime, color: '#2fbf71', label: `Ts ${fmt(m.settlingTime, 2)} s` },
  ].filter(Boolean) : [];
  const hlines = m && !m.error ? [
    { y: m.rf, color: '#3fa2ff', dash: [2, 3] },
    { y: m.rf + m.band * Math.abs(m.rf - m.y0), color: 'rgba(47,191,113,0.7)' },
    { y: m.rf - m.band * Math.abs(m.rf - m.y0), color: 'rgba(47,191,113,0.7)' },
  ] : [];
  const track = useMemo(() => (win && rS && yS ? trackingMetrics(rS, yS, win.tStep, win.tEnd) : null), [win, rS, yS]);

  const analyzeStep = (s) => { setWin({ tStep: s.tStep, tEnd: s.tEnd }); clock.set({ t: s.tStep }); };
  const addResult = (mm = m) => mm && !mm.error && setResults((r) => [...r, { ...mm, log: log.name, axis }]);
  const analyzeAll = () => {
    const out = steps.map((s) => ({ ...stepMetrics(rS, yS, s.tStep, s.tEnd, { band: opt.band, pre: opt.pre }), log: log.name, axis })).filter((x) => !x.error);
    setResults((r) => [...r, ...out]);
  };

  const summary = useMemo(() => {
    if (results.length < 2) return null;
    const row = {};
    for (const [k, , d] of COLS) {
      if (d === undefined) continue;
      const v = results.map((r) => r[k]).filter(Number.isFinite);
      if (!v.length) continue;
      const mean = v.reduce((a, b) => a + b, 0) / v.length;
      const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, v.length - 1));
      row[k] = { mean, sd, n: v.length };
    }
    return row;
  }, [results]);

  const exportCsv = () => {
    const rows = results.map((r) => COLS.map(([k]) => r[k]));
    if (summary) {
      rows.push(COLS.map(([k], i) => (i === 0 ? 'MEAN' : summary[k]?.mean)));
      rows.push(COLS.map(([k], i) => (i === 0 ? 'STD' : summary[k]?.sd)));
    }
    saveFile(`step_response_${log.name.replace(/\.[^.]+$/, '')}.csv`, toCsv(COLS.map((c) => c[1]).concat([`band=${opt.band * 100}%`]), rows), csvFilter);
  };
  const exportPng = () => zoom && exportJournalPng({
    series: [{ label: `Setpoint (${def.r.join('.')})` }, { label: `Actual (${def.y.join('.')})` }], data: zoom, xLabel: 'Time since step (s)', yLabel: `${axis} (${units})`,
    title: `${axis} step response — t = ${fmt(win.tStep, 2)} s`, hlines: hlines.map((h) => ({ ...h, color: '#888' })),
  }, `step_${axis.replace(' ', '_')}_${fmt(win.tStep, 1)}s.png`);

  const fields = log.messageList().flatMap((T) => T.columns.filter((c) => c !== 'TimeUS' && T.cols[c] instanceof Float64Array).map((c) => `${T.name}.${c}`));

  return (
    <div className="page three">
      <div className="pane bordered">
        <div className="field tip" data-tour="step-axis" title={TIP.axis}><span className="tl">Sumbu (axis)</span>
          <select value={axis} onChange={(e) => { setAxis(e.target.value); setWin(null); }}>
            {[...Object.keys(AXES), 'Custom'].map((k) => <option key={k}>{k}</option>)}
          </select>
        </div>
        {axis === 'Custom' && (
          <div style={{ marginTop: 8 }}>
            <datalist id="flds">{fields.map((f) => <option key={f} value={f} />)}</datalist>
            <div className="field tip" title={TIP.customR}><span className="tl">Setpoint</span><input list="flds" value={custom.r} onChange={(e) => setCustom({ ...custom, r: e.target.value })} /></div>
            <div className="field tip" title={TIP.customY}><span className="tl">Actual</span><input list="flds" value={custom.y} onChange={(e) => setCustom({ ...custom, y: e.target.value })} /></div>
          </div>
        )}
        <div className="section-title">Deteksi step otomatis</div>
        <div className="grid2" data-tour="step-detect">
          <label className="field tip" title={TIP.minAmp}><span className="tl">Min amplitude ({units})</span><input type="number" value={opt.minAmp} onChange={(e) => setOpt({ ...opt, minAmp: +e.target.value })} /></label>
          <label className="field tip" title={TIP.minHold}><span className="tl">Min hold (s)</span><input type="number" step="0.1" value={opt.minHold} onChange={(e) => setOpt({ ...opt, minHold: +e.target.value })} /></label>
          <label className="field tip" title={TIP.maxTrans}><span className="tl">Max transisi (s)</span><input type="number" step="0.1" value={opt.maxTrans} onChange={(e) => setOpt({ ...opt, maxTrans: +e.target.value })} /></label>
          <label className="field tip" title={TIP.window}><span className="tl">Window maks (s)</span><input type="number" step="0.5" value={opt.window} onChange={(e) => setOpt({ ...opt, window: +e.target.value })} /></label>
          <label className="field tip" title={TIP.band}><span className="tl">Settling band</span>
            <select value={opt.band} onChange={(e) => setOpt({ ...opt, band: +e.target.value })}><option value={0.02}>±2%</option><option value={0.05}>±5%</option></select>
          </label>
          <label className="field tip" title={TIP.pre}><span className="tl">Pre-step (s)</span><input type="number" step="0.1" value={opt.pre} onChange={(e) => setOpt({ ...opt, pre: +e.target.value })} /></label>
        </div>
        <label className="row hint tip" style={{ marginTop: 8 }} title={TIP.onlyFlying}><input type="checkbox" checked={onlyFlying} onChange={(e) => setOnlyFlying(e.target.checked)} /><span className="tl">Hanya saat terbang (STAT.isFlying)</span></label>
        <div className="section-title">Step terdeteksi ({steps.length})</div>
        {!rS || !yS ? <div className="hint">Kolom tidak ditemukan di log ini.</div> : (
          <div data-tour="step-list">
            <button className="btn small" onClick={analyzeAll} disabled={!steps.length} title={TIP.analyzeAll}>Analisis semua → tabel</button>
            <table className="tbl" style={{ marginTop: 6 }}>
              <thead><tr><th>#</th><th>t (s)</th><th>Δ ({units})</th></tr></thead>
              <tbody>
                {steps.map((s, i) => (
                  <tr key={i} className={`clickable ${win?.tStep === s.tStep ? 'active' : ''}`} onClick={() => analyzeStep(s)}>
                    <td>{i + 1}</td><td className="num">{s.tStep.toFixed(2)}</td><td className="num">{s.amp.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!steps.length && <div className="hint" style={{ marginTop: 6 }}>Tidak ada step memenuhi kriteria. Turunkan min amplitude/hold, atau drag rentang di grafik overview.</div>}
          </div>
        )}
      </div>

      <div className="pane">
        <div className="card" data-tour="step-overview">
          <div className="card-head"><h3>Overview</h3><span className="hint">Drag di grafik untuk memilih jendela analisis manual (awal drag = waktu step)</span></div>
          <Chart data={overview} series={ovSeries} height={200} yLabel={units} selectMode="select"
            onSelect={(a, b) => setWin({ tStep: a, tEnd: b })} onSeek={(t) => clock.set({ t })}
            bands={[...steps.map((s) => ({ t0: s.tStep, t1: s.tEnd, color: 'rgba(63,162,255,0.10)' })), ...(win ? [{ t0: win.tStep, t1: win.tEnd, color: 'rgba(255,210,63,0.22)' }] : [])]} />
        </div>
        <div className="card" data-tour="step-window">
          <div className="card-head">
            <h3>Step window {win && `— t = ${fmt(win.tStep, 2)} … ${fmt(win.tEnd, 2)} s`}</h3>
            <div className="spacer" />
            <button className="btn small" disabled={!m || m.error} onClick={() => addResult()}>+ Tambah ke tabel</button>
            <button className="btn small" disabled={!zoom} onClick={exportPng}>PNG (jurnal)</button>
          </div>
          {win ? <Chart data={zoom} series={zSeries} height={300} xLabel="Time since step (s)" yLabel={units} showClock={false} markers={markers} hlines={hlines} />
            : <div className="hint" style={{ padding: 40, textAlign: 'center' }}>Pilih step di daftar kiri atau drag rentang di overview.</div>}
        </div>
        <div className="card" data-tour="step-results">
          <div className="card-head">
            <h3>Tabel hasil ({results.length})</h3>
            <div className="spacer" />
            <button className="btn small" onClick={exportCsv} disabled={!results.length}>Export CSV</button>
            <button className="btn small" onClick={() => setResults([])} disabled={!results.length}>Kosongkan</button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="tbl">
              <thead><tr>{COLS.map(([k, l]) => <th key={k}>{l}</th>)}<th /></tr></thead>
              <tbody>
                {results.map((r, i) => (
                  <tr key={i}>
                    {COLS.map(([k, , d]) => <td key={k} className={d !== undefined ? 'num' : ''}>{d !== undefined ? fmt(r[k], d) : r[k]}</td>)}
                    <td><button className="btn small" onClick={() => setResults((rs) => rs.filter((_, j) => j !== i))}>×</button></td>
                  </tr>
                ))}
                {summary && (
                  <tr><td colSpan={2}><b>Mean ± SD</b></td>{COLS.slice(2).map(([k, , d]) => <td key={k} className="num">{summary[k] ? `${fmt(summary[k].mean, d)} ± ${fmt(summary[k].sd, d)}` : '—'}</td>)}<td /></tr>
                )}
              </tbody>
            </table>
          </div>
          {!results.length && <div className="hint">Belum ada hasil. Tabel ini yang bisa langsung dipakai di BAB 4 (export CSV → Excel/Word).</div>}
        </div>
      </div>

      <div className="pane bordered-l" data-tour="step-metrics">
        <div className="section-title" style={{ marginTop: 0 }}>Metrik respons step</div>
        {!m ? <div className="hint">Belum ada jendela yang dianalisis.</div> : m.error ? <div className="hint">{m.error}</div> : (
          <>
            <div className="metric-grid">
              <Metric k="Step size" v={fmt(m.stepSize, 2)} u={units} />
              <Metric k="Setpoint akhir" en="r_f" v={fmt(m.rf, 2)} u={units} />
              <Metric k="Rise time 10–90%" en="tr" v={fmt(m.riseTime, 3)} u="s" />
              <Metric k="Delay time 50%" en="td" v={fmt(m.delayTime, 3)} u="s" />
              <Metric k="Peak time" en="tp" v={fmt(m.peakTime, 3)} u="s" />
              <Metric k="Overshoot" en="Mp" v={fmt(m.overshoot, 2)} u="%" />
              <Metric k={`Settling ±${m.band * 100}%`} en="ts" v={m.settlingTime == null ? 'not settled' : fmt(m.settlingTime, 3)} u={m.settlingTime == null ? '' : 's'} />
              <Metric k="Galat tunak" en="steady-state error" v={fmt(m.ess, 3)} u={units} />
              <Metric k="Galat tunak relatif" en="e_ss %" v={fmt(m.essPct, 2)} u="%" />
              <Metric k="Nilai akhir aktual" en="y_ss" v={fmt(m.yss, 2)} u={units} />
            </div>
            <div className="section-title">Indeks performa (performance index)</div>
            <div className="metric-grid">
              <Metric k="IAE" en="∫|e|dt" v={fmt(m.iae, 3)} />
              <Metric k="ISE" en="∫e²dt" v={fmt(m.ise, 3)} />
              <Metric k="ITAE" en="∫t|e|dt" v={fmt(m.itae, 3)} />
              <Metric k="RMSE" v={fmt(m.rmse, 3)} u={units} />
              <Metric k="MAE" v={fmt(m.mae, 3)} u={units} />
              <Metric k="Max |e|" v={fmt(m.maxErr, 2)} u={units} />
            </div>
            {track && <div className="hint" style={{ marginTop: 8 }}>Sampel: {track.samples} · resampling 100 Hz (interpolasi linear)</div>}
          </>
        )}
        <div className="section-title">Definisi</div>
        <div className="hint" style={{ lineHeight: 1.6 }}>
          <b>Rise time</b>: waktu respons naik dari 10% ke 90% perubahan. <b>Overshoot</b>: (puncak − r_f)/Δ × 100%. <b>Settling time</b>: waktu sejak step hingga respons tetap di dalam pita ±band·|Δ| di sekitar r_f.
          <b> Galat tunak</b> (steady-state error): r_f − rata-rata aktual pada 20% akhir jendela. Δ = r_f − y₀ (y₀ = rata-rata aktual {opt.pre} s sebelum step).
          <b> IAE/ISE/ITAE</b> dihitung untuk e = setpoint − aktual sejak waktu step sampai akhir jendela.
        </div>
      </div>
    </div>
  );
}
