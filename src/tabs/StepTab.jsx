// Analisis respons langkah (step response) roll/pitch:
// rise time, delay time, peak time, overshoot, settling time, galat tunak (steady-state error),
// indeks performa IAE / ISE / ITAE / RMSE, deteksi saturasi servo, overlay kurva multi-ulangan/multi-log,
// serta pengelompokan statistik otomatis per kondisi uji (CSV & LaTeX).
import { useEffect, useMemo, useState } from 'react';
import Chart, { PALETTE, exportJournalPng } from '../components/Chart.jsx';
import {
  alignSeries, detectSteps, stepMetrics, trackingMetrics, chattering,
  findModeTransitions, detectSaturation, groupStepResults, toLatexTable,
  buildStepOverlay, fmt,
} from '../lib/analysis.js';
import { clock } from '../lib/clock.js';
import { saveFile, toCsv, csvFilter, texFilter } from '../lib/save.js';
import { STEP_TIPS as TIP } from '../lib/helpContent.js';

const AXES = {
  Roll: { r: ['ATT', 'DesRoll'], y: ['ATT', 'Roll'], servo: 'ail', pidMsg: 'PIDR', imax: ['RLL_RATE_IMAX', 'ATC_RAT_RLL_IMAX'] },
  Pitch: { r: ['ATT', 'DesPitch'], y: ['ATT', 'Pitch'], servo: 'elev', pidMsg: 'PIDP', imax: ['PTCH_RATE_IMAX', 'ATC_RAT_PIT_IMAX'] },
  'Roll rate': { r: ['PIDR', 'Tar'], y: ['PIDR', 'Act'], servo: 'ail', pidMsg: 'PIDR', imax: ['RLL_RATE_IMAX', 'ATC_RAT_RLL_IMAX'] },
  'Pitch rate': { r: ['PIDP', 'Tar'], y: ['PIDP', 'Act'], servo: 'elev', pidMsg: 'PIDP', imax: ['PTCH_RATE_IMAX', 'ATC_RAT_PIT_IMAX'] },
};

function Metric({ k, en, v, u }) {
  return <div className="metric"><div className="k">{k} {en && <em>({en})</em>}</div><div className="v">{v}{u && <small> {u}</small>}</div></div>;
}

export const COLS = [
  ['log', 'Log'], ['scenario', 'Skenario'], ['axis', 'Axis'], ['mode', 'Mode'],
  ['tStep', 't_step (s)', 2], ['stepSize', 'Step (°)', 2], ['delta', 'Δ respons (°)', 2],
  ['riseTime', 'Rise time (s)', 3], ['delayTime', 'Delay (s)', 3],
  ['peakTime', 'Peak time (s)', 3], ['overshoot', 'Overshoot (%)', 2],
  ['settlingTime', 'Settling (s)', 3], ['ess', 'e_ss (°)', 3], ['essPct', 'e_ss (%)', 2],
  ['iae', 'IAE', 3], ['ise', 'ISE', 3], ['itae', 'ITAE', 3], ['rmse', 'RMSE', 3],
  ['chatAil', 'Chatter ail (µs)', 2], ['chatElev', 'Chatter elev (µs)', 2],
  ['satPct', 'Saturasi (%)', 1],
];
const SCEN = { A: 'A (step)', B: 'B (pemulihan)', manual: 'Manual' };
const MANUAL = 0;
const FBWA = 5;

/** Kanal RCOU aileron (SERVOn_FUNCTION 4) dan elevator (19); bawaan ArduPlane C1/C2. */
function servoChannel(log, fn, def) {
  for (let n = 1; n <= 16; n++) if (log.param(`SERVO${n}_FUNCTION`) === fn) return n;
  return def;
}

export default function StepTab({ log, logs, onSelectLog, registerSession }) {
  const [axis, setAxis] = useState('Roll');
  const [custom, setCustom] = useState({ r: 'ATT.DesRoll', y: 'ATT.Roll' });
  const [opt, setOpt] = useState({ minAmp: 8, minHold: 0.8, maxTrans: 0.6, band: 0.05, window: 4, pre: 0.3, minBand: 1, essWin: '' });
  const [win, setWin] = useState(null); // {tStep, tEnd, scen: 'A'|'B'|'manual', pre?}
  const [results, setResults] = useState([]);
  const [onlyFlying, setOnlyFlying] = useState(true);
  const [onlyClosedLoop, setOnlyClosedLoop] = useState(false);
  const [recov, setRecov] = useState(null); // daftar perpindahan MANUAL → FBWA (skenario B)
  const [chatCh, setChatCh] = useState(() => ({ ail: servoChannel(log, 4, 1), elev: servoChannel(log, 19, 2) }));
  const [skip, setSkip] = useState(0); // abaikan awal tiap segmen mode (s) untuk perbandingan chattering
  const [excluded, setExcluded] = useState(() => new Set());
  // Fitur baru: overlay multi-ulangan / multi-log & rekap per kondisi
  const [showOverlay, setShowOverlay] = useState(false);
  const [normOverlay, setNormOverlay] = useState(false);
  const [envOverlay, setEnvOverlay] = useState(true);
  const [showGrouped, setShowGrouped] = useState(true);

  // Saat log aktif berpindah, reset pilihan jendela lokal namun PERTAHANKAN `results` lintas-log
  useEffect(() => {
    setWin(null);
    setRecov(null);
    setExcluded(new Set());
    setChatCh({ ail: servoChannel(log, 4, 1), elev: servoChannel(log, 19, 2) });
  }, [log.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Registrasi hook Simpan / Muat Sesi (.aerolog.json)
  useEffect(() => {
    if (!registerSession) return undefined;
    registerSession('step', {
      getState: () => ({
        axis, custom, opt, win, onlyFlying, onlyClosedLoop, skip,
        excluded: [...excluded],
        results,
      }),
      setState: (st) => {
        if (!st) return;
        if (st.axis) setAxis(st.axis);
        if (st.custom) setCustom(st.custom);
        if (st.opt) setOpt((o) => ({ ...o, ...st.opt }));
        if (st.win !== undefined) setWin(st.win);
        if (st.onlyFlying !== undefined) setOnlyFlying(st.onlyFlying);
        if (st.onlyClosedLoop !== undefined) setOnlyClosedLoop(st.onlyClosedLoop);
        if (st.skip !== undefined) setSkip(st.skip);
        if (st.excluded) setExcluded(new Set(st.excluded));
        if (Array.isArray(st.results)) setResults(st.results);
      },
    });
    return () => registerSession('step', null);
  });

  const axMeta = AXES[axis];
  const def = axis === 'Custom' ? { r: custom.r.split('.'), y: custom.y.split('.') } : axMeta;
  const rS = useMemo(() => log.series(...def.r), [log, def.r[0], def.r[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const yS = useMemo(() => log.series(...def.y), [log, def.y[0], def.y[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  const units = axis.includes('rate') ? '°/s' : '°';

  const flyRanges = useMemo(() => (log.flySegments?.length ? log.flySegments : []), [log]);

  const steps = useMemo(() => {
    if (!rS) return [];
    let all = detectSteps(rS, { minAmp: opt.minAmp, minHold: opt.minHold, maxTrans: opt.maxTrans, maxWindow: opt.window });
    if (onlyFlying && flyRanges.length) all = all.filter((s) => flyRanges.some(([a, b]) => s.tStep >= a && s.tStep <= b));
    if (onlyClosedLoop && log.modes.length) all = all.filter((s) => log.modeAt(s.tStep + 1e-3).name !== 'MANUAL');
    return all;
  }, [rS, opt.minAmp, opt.minHold, opt.maxTrans, opt.window, onlyFlying, onlyClosedLoop, flyRanges, log]);

  const overview = useMemo(() => (rS && yS ? alignSeries([rS, yS], undefined, undefined, 60000) : null), [rS, yS]);
  const ovSeries = useMemo(() => [{ label: `${def.r.join('.')} (setpoint)`, color: '#3fa2ff' }, { label: `${def.y.join('.')} (actual)`, color: '#ff9f1c' }], [def.r.join(), def.y.join()]); // eslint-disable-line

  const ailS = useMemo(() => log.series('RCOU', `C${chatCh.ail}`), [log, chatCh.ail]);
  const elevS = useMemo(() => log.series('RCOU', `C${chatCh.elev}`), [log, chatCh.elev]);
  const activeServoCh = axMeta?.servo === 'elev' ? chatCh.elev : chatCh.ail;
  const activeServoS = axMeta?.servo === 'elev' ? elevS : ailS;
  const preOf = (w) => w.pre ?? opt.pre;

  const servoSatOf = (t0, t1) => {
    if (!activeServoS) return { bands: [], ratio: 0, totalDur: 0, count: 0 };
    const min = log.param(`SERVO${activeServoCh}_MIN`, 1100);
    const max = log.param(`SERVO${activeServoCh}_MAX`, 1900);
    return detectSaturation(activeServoS, t0, t1, { min, max, margin: 15 });
  };

  // metrik + chattering RCOU pada jendela e_ss + saturasi aktuator pada jendela transien
  const analyze = (w) => {
    const mm = stepMetrics(rS, yS, w.tStep, w.tEnd, {
      band: opt.band, minBand: opt.minBand, essWin: +opt.essWin > 0 ? +opt.essWin : null,
      pre: preOf(w), scen: w.scen,
    });
    if (mm.error) return mm;
    const seg = [mm.tEnd - mm.essWindow, mm.tEnd];
    const sd = (S) => (S ? chattering(S, seg).sd : NaN);
    const sat = servoSatOf(w.tStep, w.tEnd);
    return {
      ...mm,
      scenKey: w.scen || 'manual',
      preUsed: preOf(w),
      rKey: def.r,
      yKey: def.y,
      scenario: SCEN[w.scen] ?? SCEN.manual,
      mode: log.modeAt(w.tStep + 1e-3).name,
      chatAil: sd(ailS),
      chatElev: sd(elevS),
      chatSeg: seg,
      satPct: activeServoS ? sat.ratio * 100 : NaN,
      sat,
    };
  };

  const m = useMemo(() => (win && rS && yS ? analyze(win) : null), [win, rS, yS, opt.band, opt.minBand, opt.essWin, opt.pre, ailS, elevS, activeServoCh]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deteksi integrator windup pada jendela step aktif (bila PIDR/PIDP & IMAX tersedia)
  const windup = useMemo(() => {
    if (!win || !axMeta?.pidMsg || !log.has(axMeta.pidMsg, 'I')) return null;
    let imax = null;
    for (const p of axMeta.imax) if (log.params.has(p)) { imax = log.param(p); break; }
    if (!imax || imax <= 0) return null;
    const iS = log.series(axMeta.pidMsg, 'I');
    const lim = imax <= 1 ? imax * 45 : imax;
    return detectSaturation(iS, win.tStep, win.tEnd, { min: -lim, max: lim, margin: lim * 0.05, minDur: 0.05 });
  }, [win, axMeta, log]);

  const zoom = useMemo(() => {
    if (!win || !rS || !yS) return null;
    const d = alignSeries([rS, yS], win.tStep - preOf(win) - 0.5, win.tEnd, 20000);
    if (!d) return null;
    d[0] = d[0].map((x) => x - win.tStep);
    return d;
  }, [win, rS, yS, opt.pre]); // eslint-disable-line react-hooks/exhaustive-deps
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
    { y: m.rf + m.tol, color: 'rgba(47,191,113,0.7)' },
    { y: m.rf - m.tol, color: 'rgba(47,191,113,0.7)' },
  ] : [];
  const satBands = m && !m.error && m.sat?.bands?.length
    ? m.sat.bands.map((b) => ({ t0: b.t0 - win.tStep, t1: b.t1 - win.tStep, color: 'rgba(240,82,79,0.22)' }))
    : [];
  const track = useMemo(() => (win && rS && yS ? trackingMetrics(rS, yS, win.tStep, win.tEnd) : null), [win, rS, yS]);

  const analyzeStep = (s) => { setWin({ tStep: s.tStep, tEnd: s.tEnd, scen: 'A' }); clock.set({ t: s.tStep }); };
  const addResult = (mm = m) => mm && !mm.error && setResults((r) => [...r, { ...mm, sat: undefined, log: log.name, logId: log.id, axis }]);
  const analyzeAll = () => {
    const out = steps.map((s) => ({ ...analyze({ tStep: s.tStep, tEnd: s.tEnd, scen: 'A' }), sat: undefined, log: log.name, logId: log.id, axis })).filter((x) => !x.error);
    setResults((r) => [...r, ...out]);
  };

  // Skenario B: t = 0 tepat di perpindahan MODE MANUAL (0) → FBWA (5)
  const recWin = (tr) => ({ tStep: tr.t, tEnd: Math.min(tr.t + opt.window, tr.tEnd), pre: Math.max(0.01, Math.min(opt.pre, tr.t - tr.tPrev)), scen: 'B' });
  const findRecovery = () => {
    const tr = findModeTransitions(log.modes, MANUAL, FBWA);
    setRecov(tr);
    if (tr.length) { setWin(recWin(tr[0])); clock.set({ t: tr[0].t }); }
  };
  const analyzeAllRecovery = () => {
    const out = (recov ?? []).map((tr) => ({ ...analyze(recWin(tr)), sat: undefined, log: log.name, logId: log.id, axis })).filter((x) => !x.error);
    setResults((r) => [...r, ...out]);
  };

  // Overlay kurva multi-ulangan / multi-log dari isi tabel hasil
  const overlayBundle = useMemo(() => {
    if (!showOverlay || !results.length) return null;
    const items = results.map((r, idx) => {
      const L = logs.find((l) => l.id === r.logId) ?? logs.find((l) => l.name === r.log) ?? log;
      const rk = r.rKey ?? AXES[r.axis]?.r ?? ['ATT', 'DesRoll'];
      const yk = r.yKey ?? AXES[r.axis]?.y ?? ['ATT', 'Roll'];
      const rs = L?.series(...rk); const ys = L?.series(...yk);
      if (!ys) return null;
      return {
        label: `#${idx + 1} ${logs.length > 1 ? `${r.log} · ` : ''}${r.axis} t=${fmt(r.tStep, 1)}s (Δ=${fmt(r.delta, 1)}°)`,
        rS: rs, yS: ys, tStep: r.tStep, tEnd: r.tEnd, pre: r.preUsed ?? 0.3,
        y0: r.y0, rf: r.rf, delta: r.delta,
      };
    }).filter(Boolean);
    if (!items.length) return null;
    const ov = buildStepOverlay(items, { normalized: normOverlay });
    if (!ov) return null;
    const data = [ov.tau, ov.ref, ...ov.curves];
    const series = [
      { label: normOverlay ? 'Ideal step (0→1)' : 'Setpoint (#1)', color: '#9aa6b8', dash: [4, 4], width: 1.3 },
      ...items.map((it, i) => ({ label: it.label, color: PALETTE[i % PALETTE.length], width: 1.5 })),
    ];
    if (envOverlay && ov.meanCurve) {
      data.push(ov.meanCurve, ov.upperCurve, ov.lowerCurve);
      series.push(
        { label: 'Mean', color: '#ffffff', width: 2.3 },
        { label: 'Mean + 1 SD', color: '#ffd23f', dash: [3, 3], width: 1.1 },
        { label: 'Mean − 1 SD', color: '#ffd23f', dash: [3, 3], width: 1.1 },
      );
    }
    return { data, series };
  }, [showOverlay, results, logs, log, normOverlay, envOverlay]);

  // Perbandingan chattering per segmen mode FBWA vs MANUAL
  const modeSegs = useMemo(() => log.modes.map((sg, i) => ({ ...sg, i })).filter((sg) => sg.num === MANUAL || sg.num === FBWA), [log]);
  const chatCmp = useMemo(() => {
    if (!ailS && !elevS) return null;
    const rng = (sg) => [sg.t0 + skip, sg.t1];
    const rows = modeSegs.map((sg) => ({ ...sg, ail: ailS ? chattering(ailS, rng(sg)) : null, elev: elevS ? chattering(elevS, rng(sg)) : null }));
    const pooled = [MANUAL, FBWA].map((num) => {
      const rs = modeSegs.filter((sg) => sg.num === num && !excluded.has(sg.i)).map(rng);
      return { num, name: num === FBWA ? 'FBWA' : 'MANUAL', n: rs.length, ail: ailS && rs.length ? chattering(ailS, rs) : null, elev: elevS && rs.length ? chattering(elevS, rs) : null };
    });
    return { rows, pooled };
  }, [modeSegs, ailS, elevS, skip, excluded]);
  const toggleSeg = (i) => setExcluded((ex) => { const n = new Set(ex); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const exportChatCsv = () => {
    const rows = chatCmp.rows.map((r) => [r.name, r.t0, r.t1, r.t1 - r.t0, excluded.has(r.i) ? 'tidak' : 'ya', r.ail?.sd, r.ail?.n, r.elev?.sd, r.elev?.n]);
    for (const p of chatCmp.pooled) rows.push([`${p.name} (gabungan)`, '', '', '', '', p.ail?.sd, p.ail?.n, p.elev?.sd, p.elev?.n]);
    saveFile(`chattering_${log.name.replace(/\.[^.]+$/, '')}.csv`, toCsv(['Mode', 't0 (s)', 't1 (s)', 'Durasi (s)', 'Dipakai', `SD dRCOU C${chatCh.ail} aileron (us)`, 'n ail', `SD dRCOU C${chatCh.elev} elevator (us)`, 'n elev', `abaikan_awal=${skip}s`], rows), csvFilter);
  };
  const rcouCh = (log.type('RCOU')?.columns ?? []).filter((c) => /^C\d+$/.test(c)).map((c) => +c.slice(1));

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

  const groups = useMemo(() => groupStepResults(results, COLS), [results]);

  const exportCsv = () => {
    const rows = results.map((r) => COLS.map(([k]) => r[k]));
    if (summary) {
      rows.push(COLS.map(([k], i) => (i === 0 ? 'MEAN' : summary[k]?.mean)));
      rows.push(COLS.map(([k], i) => (i === 0 ? 'STD' : summary[k]?.sd)));
    }
    const settings = [`band=${opt.band * 100}%`, `pita_min=${opt.minBand}`, `jendela_ess=${+opt.essWin > 0 ? `${+opt.essWin}s` : '20%'}`, `chatter=RCOU C${chatCh.ail}/C${chatCh.elev} pada jendela e_ss`];
    saveFile(`step_response_${log.name.replace(/\.[^.]+$/, '')}.csv`, toCsv(COLS.map((c) => c[1]).concat(settings), rows), csvFilter);
  };
  const exportGroupedCsv = () => {
    const metricCols = COLS.filter(([, , d]) => d !== undefined);
    const header = ['Log', 'Skenario', 'Axis', 'Kondisi', 'n', ...metricCols.flatMap(([, l]) => [`${l} Mean`, `${l} SD`])];
    const rows = groups.map((g) => [
      g.log, g.scenario, g.axis, g.ampClass, g.n,
      ...metricCols.flatMap(([k]) => [g.metrics[k]?.mean, g.metrics[k]?.sd]),
    ]);
    saveFile(`step_rekap_${log.name.replace(/\.[^.]+$/, '')}.csv`, toCsv(header, rows), csvFilter);
  };
  const exportLatex = () => {
    saveFile(`tabel_bab4_${log.name.replace(/\.[^.]+$/, '')}.tex`, toLatexTable(groups), texFilter);
  };
  const exportPng = () => zoom && exportJournalPng({
    series: [{ label: `Setpoint (${def.r.join('.')})` }, { label: `Actual (${def.y.join('.')})` }], data: zoom, xLabel: 'Time since step (s)', yLabel: `${axis} (${units})`,
    title: `${axis} step response — t = ${fmt(win.tStep, 2)} s`, hlines: hlines.map((h) => ({ ...h, color: '#888' })),
  }, `step_${axis.replace(' ', '_')}_${fmt(win.tStep, 1)}s.png`);
  const exportOverlayPng = () => overlayBundle && exportJournalPng({
    series: overlayBundle.series, data: overlayBundle.data, xLabel: 'Time since step (s)',
    yLabel: normOverlay ? 'Normalized response (y − y₀)/Δ' : `Response (${units})`,
    title: `Step response overlay (${results.length} trials)`,
    markers: [{ t: 0, color: '#888', label: 't = 0' }],
  }, `step_overlay_${results.length}_trials.png`);

  const fields = log.messageList().flatMap((T) => T.columns.filter((c) => c !== 'TimeUS' && T.cols[c] instanceof Float64Array).map((c) => `${T.name}.${c}`));

  return (
    <div className="page three">
      <div className="pane bordered">
        {logs.length > 1 && onSelectLog && (
          <div className="field" style={{ marginBottom: 8 }}>
            <span>Log yang dianalisis (tabel hasil tetap tersimpan saat ganti log)</span>
            <select value={log.id} onChange={(e) => onSelectLog(+e.target.value)}>
              {logs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </div>
        )}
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
          <label className="field tip" title={TIP.minBand}><span className="tl">Pita minimum ({units})</span><input type="number" step="0.5" min="0" value={opt.minBand} onChange={(e) => setOpt({ ...opt, minBand: Math.max(0, +e.target.value || 0) })} /></label>
          <label className="field tip" title={TIP.essWin}><span className="tl">Jendela e_ss (s)</span><input type="number" step="0.5" min="0" placeholder="20% akhir" value={opt.essWin} onChange={(e) => setOpt({ ...opt, essWin: e.target.value })} /></label>
        </div>
        <label className="row hint tip" style={{ marginTop: 8 }} title={TIP.onlyFlying}>
          <input type="checkbox" checked={onlyFlying} onChange={(e) => setOnlyFlying(e.target.checked)} />
          <span className="tl">Hanya saat terbang ({log.flySource === 'STAT' ? 'STAT' : log.flySource === 'estimasi' ? 'estimasi' : 'semua'})</span>
        </label>
        {log.modes.length > 0 && (
          <label className="row hint" style={{ marginTop: 4 }}>
            <input type="checkbox" checked={onlyClosedLoop} onChange={(e) => setOnlyClosedLoop(e.target.checked)} />
            <span>Hanya mode closed-loop (selain MANUAL)</span>
          </label>
        )}
        <div className="section-title">Skenario B — pemulihan</div>
        <button className="btn small" onClick={findRecovery} disabled={!rS || !yS} title={TIP.recovery} data-tour="step-recovery">Analisis pemulihan (MODE → FBWA)</button>
        {recov && (recov.length ? (
          <>
            <table className="tbl" style={{ marginTop: 6 }}>
              <thead><tr><th>#</th><th>t MANUAL→FBWA (s)</th><th>y(t₀) ({units})</th></tr></thead>
              <tbody>
                {recov.map((tr, i) => (
                  <tr key={i} className={`clickable ${win?.scen === 'B' && win.tStep === tr.t ? 'active' : ''}`} onClick={() => { setWin(recWin(tr)); clock.set({ t: tr.t }); }}>
                    <td>{i + 1}</td><td className="num">{tr.t.toFixed(2)}</td><td className="num">{yS ? fmt(log.at(def.y[0], def.y[1], tr.t), 1) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button className="btn small" style={{ marginTop: 6 }} onClick={analyzeAllRecovery}>Semua pemulihan → tabel</button>
          </>
        ) : <div className="hint" style={{ marginTop: 6 }}>Tidak ada perpindahan MODE MANUAL (0) → FBWA (5) di log ini.</div>)}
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
            onSelect={(a, b) => setWin({ tStep: a, tEnd: b, scen: 'manual' })} onSeek={(t) => clock.set({ t })}
            bands={[...steps.map((s) => ({ t0: s.tStep, t1: s.tEnd, color: 'rgba(63,162,255,0.10)' })), ...(win ? [{ t0: win.tStep, t1: win.tEnd, color: 'rgba(255,210,63,0.22)' }] : [])]} />
        </div>
        <div className="card" data-tour="step-window">
          <div className="card-head">
            <h3>Step window {win && `— t = ${fmt(win.tStep, 2)} … ${fmt(win.tEnd, 2)} s`}{win?.scen === 'B' && ' · skenario B (t = 0 di MANUAL → FBWA)'}</h3>
            {m?.sat?.count > 0 && <span className="pill bad" title="Output RCOU menyentuh batas SERVOn_MIN/MAX selama transien">Saturasi servo {fmt(m.satPct, 1)}%</span>}
            {windup?.count > 0 && <span className="pill bad" title="Suku I menyentuh ≥95% IMAX">Windup I ({fmt(windup.totalDur, 2)} s)</span>}
            <div className="spacer" />
            <button className="btn small" disabled={!m || m.error} onClick={() => addResult()}>+ Tambah ke tabel</button>
            <button className="btn small" disabled={!zoom} onClick={exportPng}>PNG (jurnal)</button>
          </div>
          {win ? <Chart data={zoom} series={zSeries} height={280} xLabel="Time since step (s)" yLabel={units} showClock={false} markers={markers} hlines={hlines} bands={satBands} />
            : <div className="hint" style={{ padding: 40, textAlign: 'center' }}>Pilih step di daftar kiri atau drag rentang di overview.</div>}
        </div>

        {results.length > 0 && (
          <div className="card">
            <div className="card-head">
              <h3>Overlay Kurva Multi-Ulangan / Multi-Log ({results.length})</h3>
              <button className={`btn small ${showOverlay ? 'on' : ''}`} onClick={() => setShowOverlay((v) => !v)}>{showOverlay ? 'Sembunyikan' : 'Tampilkan grafik overlay'}</button>
              {showOverlay && (
                <>
                  <label className="row hint"><input type="checkbox" checked={normOverlay} onChange={(e) => setNormOverlay(e.target.checked)} />Normalisasi (y − y₀)/Δ</label>
                  <label className="row hint"><input type="checkbox" checked={envOverlay} onChange={(e) => setEnvOverlay(e.target.checked)} />Pita Mean ± SD</label>
                  <div className="spacer" />
                  <button className="btn small" disabled={!overlayBundle} onClick={exportOverlayPng}>PNG Overlay (jurnal)</button>
                </>
              )}
            </div>
            {showOverlay && overlayBundle && (
              <Chart data={overlayBundle.data} series={overlayBundle.series} height={270}
                xLabel="Time since step τ = t − t_step (s)"
                yLabel={normOverlay ? '(y − y₀) / Δ' : units}
                showClock={false} markers={[{ t: 0, color: '#9aa6b8', label: 't = 0' }]} />
            )}
          </div>
        )}

        <div className="card" data-tour="step-results">
          <div className="card-head">
            <h3>Tabel hasil ({results.length})</h3>
            {groups.length > 0 && (
              <button className={`btn small ${showGrouped ? 'on' : ''}`} onClick={() => setShowGrouped((v) => !v)} title="Kelompokkan rata-rata ± SD per kondisi (Log, Skenario, Sumbu, Amplitudo)">
                Rekap per kondisi ({groups.length})
              </button>
            )}
            <div className="spacer" />
            <button className="btn small" onClick={exportCsv} disabled={!results.length}>Export CSV</button>
            <button className="btn small" onClick={exportGroupedCsv} disabled={!groups.length} title="Ekspor tabel rekap Mean ± SD per kondisi uji">Rekap CSV</button>
            <button className="btn small" onClick={exportLatex} disabled={!groups.length} title="Ekspor tabel format LaTeX booktabs siap pakai untuk skripsi/jurnal">LaTeX (.tex)</button>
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
                  <tr>{COLS.map(([k, , d], i) => (i === 0 ? <td key={k}><b>Mean ± SD (semua)</b></td>
                    : d === undefined ? <td key={k} />
                      : <td key={k} className="num">{summary[k] ? `${fmt(summary[k].mean, d)} ± ${fmt(summary[k].sd, d)}` : '—'}</td>))}<td /></tr>
                )}
              </tbody>
            </table>
          </div>
          {showGrouped && groups.length > 0 && (
            <div style={{ overflowX: 'auto', marginTop: 10 }}>
              <div className="hint" style={{ marginBottom: 4 }}><b>Rekapitulasi otomatis per kondisi uji (Mean ± SD, n − 1):</b></div>
              <table className="tbl">
                <thead>
                  <tr><th>Log</th><th>Skenario</th><th>Axis</th><th>Kondisi</th><th>n</th><th>Rise time (s)</th><th>Overshoot (%)</th><th>Settling (s)</th><th>e_ss (°)</th><th>IAE</th><th>ITAE</th><th>RMSE</th><th>Chatter ail (µs)</th><th>Chatter elev (µs)</th></tr>
                </thead>
                <tbody>
                  {groups.map((g) => {
                    const cell = (k, d) => {
                      const st = g.metrics[k];
                      if (!st) return '—';
                      return g.n > 1 ? `${fmt(st.mean, d)} ± ${fmt(st.sd, d)}` : fmt(st.mean, d);
                    };
                    return (
                      <tr key={g.key}>
                        <td>{g.log}</td><td>{g.scenario}</td><td>{g.axis}</td><td className="num"><b>{g.ampClass}</b></td><td className="num">{g.n}</td>
                        <td className="num">{cell('riseTime', 3)}</td><td className="num">{cell('overshoot', 2)}</td>
                        <td className="num">{cell('settlingTime', 3)}</td><td className="num">{cell('ess', 3)}</td>
                        <td className="num">{cell('iae', 3)}</td><td className="num">{cell('itae', 3)}</td><td className="num">{cell('rmse', 3)}</td>
                        <td className="num">{cell('chatAil', 2)}</td><td className="num">{cell('chatElev', 2)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {!results.length && <div className="hint">Belum ada hasil. Tabel ini tetap tersimpan walau Anda mengganti file log aktif (untuk membandingkan gain/penerbangan di BAB 4).</div>}
        </div>
        <div className="card" data-tour="step-chatter">
          <div className="card-head">
            <h3>Chattering FBWA vs MANUAL</h3>
            <span className="hint">SD selisih RCOU antarsampel (µs)</span>
            <div className="spacer" />
            <label className="row hint tip" title={TIP.chatCh}><span className="tl">Aileron</span>
              <select value={chatCh.ail} onChange={(e) => setChatCh({ ...chatCh, ail: +e.target.value })}>{rcouCh.map((c) => <option key={c} value={c}>C{c}</option>)}</select></label>
            <label className="row hint tip" title={TIP.chatCh}><span className="tl">Elevator</span>
              <select value={chatCh.elev} onChange={(e) => setChatCh({ ...chatCh, elev: +e.target.value })}>{rcouCh.map((c) => <option key={c} value={c}>C{c}</option>)}</select></label>
            <label className="row hint tip" title={TIP.chatSkip}><span className="tl">Abaikan awal (s)</span>
              <input type="number" step="0.5" min="0" value={skip} onChange={(e) => setSkip(Math.max(0, +e.target.value || 0))} style={{ width: 60 }} /></label>
            <button className="btn small" onClick={exportChatCsv} disabled={!chatCmp?.rows.length}>Export CSV</button>
          </div>
          {!chatCmp ? <div className="hint">Pesan RCOU tidak ada di log ini.</div> : !chatCmp.rows.length ? <div className="hint">Tidak ada segmen MANUAL atau FBWA di log ini.</div> : (
            <div style={{ overflowX: 'auto' }}>
              <table className="tbl">
                <thead><tr><th title="Ikut dihitung di baris gabungan">✓</th><th>Mode</th><th>t (s)</th><th>Durasi (s)</th><th>Aileron C{chatCh.ail}</th><th>Elevator C{chatCh.elev}</th><th>n</th></tr></thead>
                <tbody>
                  {chatCmp.rows.map((r) => (
                    <tr key={r.i} className="clickable" onClick={() => clock.set({ t: r.t0 })}>
                      <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={!excluded.has(r.i)} onChange={() => toggleSeg(r.i)} /></td>
                      <td>{r.name}</td><td className="num">{fmt(r.t0, 1)}–{fmt(r.t1, 1)}</td><td className="num">{fmt(r.t1 - r.t0, 1)}</td>
                      <td className="num">{fmt(r.ail?.sd, 2)}</td><td className="num">{fmt(r.elev?.sd, 2)}</td><td className="num">{r.ail?.n ?? r.elev?.n ?? 0}</td>
                    </tr>
                  ))}
                  {chatCmp.pooled.map((p) => (
                    <tr key={p.name}><td /><td><b>{p.name} (gabungan)</b></td><td className="hint">{p.n} segmen</td><td />
                      <td className="num"><b>{fmt(p.ail?.sd, 2)}</b></td><td className="num"><b>{fmt(p.elev?.sd, 2)}</b></td><td className="num">{p.ail?.n ?? p.elev?.n ?? 0}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="hint" style={{ marginTop: 6 }}>Chattering = simpangan baku (n − 1) dari Δu = u_k − u_(k−1) lebar pulsa servo; makin kecil makin halus. Klik baris untuk melompat ke segmen; hapus centang untuk mengeluarkan segmen (mis. saat di darat) dari baris gabungan. Di tabel hasil, chattering dihitung pada jendela e_ss.</div>
        </div>
      </div>

      <div className="pane bordered-l" data-tour="step-metrics">
        <div className="section-title" style={{ marginTop: 0 }}>Metrik respons step</div>
        {!m ? <div className="hint">Belum ada jendela yang dianalisis.</div> : m.error ? <div className="hint">{m.error}</div> : (
          <>
            <div className="metric-grid">
              <Metric k="Step setpoint" en="r_f − r₀" v={fmt(m.stepSize, 2)} u={units} />
              <Metric k="Amplitudo respons" en="Δ = r_f − y₀" v={fmt(m.delta, 2)} u={units} />
              <Metric k="Nilai awal aktual" en="y₀" v={fmt(m.y0, 2)} u={units} />
              <Metric k="Setpoint akhir" en="r_f" v={fmt(m.rf, 2)} u={units} />
              <Metric k="Rise time 10–90%" en="tr" v={fmt(m.riseTime, 3)} u="s" />
              <Metric k="Delay time 50%" en="td" v={fmt(m.delayTime, 3)} u="s" />
              <Metric k="Peak time" en="tp" v={fmt(m.peakTime, 3)} u="s" />
              <Metric k="Overshoot" en="Mp" v={fmt(m.overshoot, 2)} u="%" />
              <Metric k={`Settling ±${m.band * 100}%${m.minBand > 0 ? ` (min ${m.minBand}${units})` : ''}`} en="ts" v={m.settlingTime == null ? 'not settled' : fmt(m.settlingTime, 3)} u={m.settlingTime == null ? '' : 's'} />
              <Metric k="Galat tunak" en="steady-state error" v={fmt(m.ess, 3)} u={units} />
              <Metric k="Galat tunak relatif" en="e_ss %" v={fmt(m.essPct, 2)} u={m.essPct == null ? '' : '%'} />
              <Metric k="Nilai akhir aktual" en="y_ss" v={fmt(m.yss, 2)} u={units} />
              <Metric k="Pita settling" en="tol" v={`±${fmt(m.tol, 2)}`} u={units} />
              <Metric k="Jendela e_ss" en={+opt.essWin > 0 ? 'manual' : '20% akhir'} v={fmt(m.essWindow, 2)} u="s" />
            </div>
            <div className="section-title">Aktuator &amp; Chattering</div>
            <div className="metric-grid">
              <Metric k={`Aileron C${chatCh.ail}`} en="SD Δu (e_ss)" v={fmt(m.chatAil, 2)} u="µs" />
              <Metric k={`Elevator C${chatCh.elev}`} en="SD Δu (e_ss)" v={fmt(m.chatElev, 2)} u="µs" />
              <Metric k={`Saturasi C${activeServoCh}`} en="transien" v={fmt(m.satPct, 1)} u="%" />
              <Metric k="Integrator windup" en="I ≈ ±IMAX" v={windup ? `${fmt(windup.ratio * 100, 1)}` : '—'} u={windup ? '%' : ''} />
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
          <b>Rise time</b>: waktu respons naik dari 10% ke 90% perubahan. <b>Overshoot</b>: (puncak − r_f)/Δ × 100%. <b>Settling time</b>: waktu sejak step hingga respons tetap di dalam pita ±max(band·|Δ|, pita minimum) di sekitar r_f.
          <b> Galat tunak</b> (steady-state error): r_f − rata-rata aktual pada jendela e_ss ({+opt.essWin > 0 ? `${+opt.essWin} s terakhir` : '20% akhir jendela'}). Δ = r_f − y₀ (y₀ = rata-rata aktual {opt.pre} s sebelum step).
          <b> Chattering</b>: simpangan baku selisih RCOU antarsampel (µs). <b>Saturasi</b>: persentase sampel RCOU dalam ±15 µs dari batas MIN/MAX servo selama jendela step (ditandai pita merah).
          <b> IAE/ISE/ITAE</b> dihitung untuk e = setpoint − aktual sejak waktu step sampai akhir jendela.
        </div>
      </div>
    </div>
  );
}
