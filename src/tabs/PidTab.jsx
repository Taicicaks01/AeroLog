// Breakdown suku PID (P, I, D, FF) dari pesan PIDR/PIDP/PIDY + output servo,
// beserta gain yang tercatat di parameter.
import { useMemo, useRef, useState } from 'react';
import Chart, { exportJournalPng } from '../components/Chart.jsx';
import { alignSeries, stats, fmt } from '../lib/analysis.js';
import { clock } from '../lib/clock.js';

const AXES = {
  Roll: { msg: 'PIDR', servoFn: 4, params: ['RLL_RATE_P', 'RLL_RATE_I', 'RLL_RATE_D', 'RLL_RATE_FF', 'RLL2SRV_TCONST', 'RLL_RATE_IMAX', 'ATC_RAT_RLL_P', 'ATC_RAT_RLL_I', 'ATC_RAT_RLL_D', 'ATC_RAT_RLL_FF', 'ATC_ANG_RLL_P'] },
  Pitch: { msg: 'PIDP', servoFn: 19, params: ['PTCH_RATE_P', 'PTCH_RATE_I', 'PTCH_RATE_D', 'PTCH_RATE_FF', 'PTCH2SRV_TCONST', 'PTCH_RATE_IMAX', 'ATC_RAT_PIT_P', 'ATC_RAT_PIT_I', 'ATC_RAT_PIT_D', 'ATC_RAT_PIT_FF', 'ATC_ANG_PIT_P'] },
  Yaw: { msg: 'PIDY', servoFn: 21, params: ['YAW2SRV_DAMP', 'YAW2SRV_INT', 'YAW2SRV_RLL', 'ATC_RAT_YAW_P', 'ATC_RAT_YAW_I', 'ATC_RAT_YAW_D'] },
};
const TERMS = ['P', 'I', 'D', 'FF'];

export default function PidTab({ log }) {
  const [axis, setAxis] = useState('Roll');
  const [range, setRange] = useState(null);
  const [lockW, setLockW] = useState(0);
  const A = AXES[axis];
  const has = log.has(A.msg, 'P');
  const servoCh = useMemo(() => {
    for (let n = 1; n <= 16; n++) if (log.param(`SERVO${n}_FUNCTION`) === A.servoFn) return n;
    return null;
  }, [log, A.servoFn]);

  const trk = useMemo(() => (has ? alignSeries([log.series(A.msg, 'Tar'), log.series(A.msg, 'Act')]) : null), [log, A.msg, has]);
  const terms = useMemo(() => (has ? alignSeries(TERMS.map((t) => log.series(A.msg, t))) : null), [log, A.msg, has]);
  const servo = useMemo(() => (servoCh ? alignSeries([log.series('RCOU', `C${servoCh}`)]) : null), [log, servoCh]);
  const s1 = useMemo(() => [{ label: 'Target rate (Tar)', color: '#3fa2ff' }, { label: 'Actual rate (Act)', color: '#ff9f1c' }], []);
  const s2 = useMemo(() => [{ label: 'P', color: '#3fa2ff' }, { label: 'I', color: '#2fbf71' }, { label: 'D', color: '#e5484d' }, { label: 'FF', color: '#b07cff' }], []);
  const s3 = useMemo(() => [{ label: `RCOU.C${servoCh}`, color: '#ffd23f' }], [servoCh]);

  const plots = useRef(new Set());
  const sync = useRef(false);
  const onScale = (u) => {
    plots.current.add(u);
    if (sync.current) return;
    sync.current = true;
    for (const p of plots.current) if (p !== u && p.root?.isConnected) p.setScale('x', { min: u.scales.x.min, max: u.scales.x.max });
    sync.current = false;
    setRange([u.scales.x.min, u.scales.x.max]);
  };

  const termStats = has ? TERMS.map((t) => ({ t, ...stats(log.series(A.msg, t), range?.[0], range?.[1]) })) : [];
  const totalRms = termStats.reduce((a, s) => a + (Number.isFinite(s.rms) ? s.rms : 0), 0);

  if (!has) return <div className="empty"><div className="drop"><h1>Pesan {A.msg} tidak ada</h1><p>Aktifkan logging PID (LOG_BITMASK / bit PID) di firmware supaya suku P, I, D, FF tercatat.</p>
    <select value={axis} onChange={(e) => setAxis(e.target.value)}>{Object.keys(AXES).map((k) => <option key={k}>{k}</option>)}</select></div></div>;

  return (
    <div className="page with-side-r">
      <div className="pane">
        <div className="row" style={{ marginBottom: 10 }} data-tour="pid-axis">
          <div className="glass seg">{Object.keys(AXES).map((k) => <button key={k} className={`btn small ${axis === k ? 'on' : ''}`} onClick={() => { setAxis(k); setRange(null); plots.current.clear(); }}>{k}</button>)}</div>
          <button className={`btn small ${lockW ? 'on' : ''}`} title="Garis waktu diam di tengah, grafik yang bergeser saat play" onClick={() => setLockW(lockW ? 0 : 20)}>⌖ Lock cursor</button>
          {!!lockW && <select value={lockW} onChange={(e) => setLockW(+e.target.value)}>{[5, 10, 20, 30, 60].map((w) => <option key={w} value={w}>{w} s</option>)}</select>}
          <span className="hint">Drag = zoom (sinkron) · statistik di kanan mengikuti rentang zoom · double-click = pindah waktu</span>
        </div>
        <div className="card" data-tour="pid-track"><div className="card-head"><h3>{A.msg}: target vs actual rate (°/s)</h3><div className="spacer" />
          <button className="btn small" onClick={() => exportJournalPng({ series: s1, data: trk, yLabel: 'Rate (deg/s)', title: `${axis} rate controller`, xRange: range }, `${A.msg}_tracking.png`)}>PNG</button></div>
          <Chart data={trk} series={s1} height={220} yLabel="°/s" syncKey="pid" onScale={onScale} onCreate={(u) => plots.current.add(u)} onSeek={(t) => clock.set({ t })} lockWindow={lockW} />
        </div>
        <div className="card" data-tour="pid-terms"><div className="card-head"><h3>{A.msg}: kontribusi suku P / I / D / FF</h3><div className="spacer" />
          <button className="btn small" onClick={() => exportJournalPng({ series: s2, data: terms, yLabel: 'Controller output', title: `${axis} PID terms`, xRange: range }, `${A.msg}_terms.png`)}>PNG</button></div>
          <Chart data={terms} series={s2} height={240} syncKey="pid" onScale={onScale} onCreate={(u) => plots.current.add(u)} onSeek={(t) => clock.set({ t })} lockWindow={lockW} />
        </div>
        <div className="card" data-tour="pid-servo"><div className="card-head"><h3>Servo output {servoCh ? `(SERVO${servoCh}, function ${A.servoFn})` : '— tidak ditemukan di SERVOn_FUNCTION'}</h3></div>
          {servo && <Chart data={servo} series={s3} height={160} yLabel="µs" syncKey="pid" onScale={onScale} onCreate={(u) => plots.current.add(u)} onSeek={(t) => clock.set({ t })} lockWindow={lockW} />}
        </div>
      </div>
      <div className="pane bordered-l" data-tour="pid-stats">
        <div className="section-title" style={{ marginTop: 0 }}>Statistik suku {range ? `(${fmt(range[0], 1)}–${fmt(range[1], 1)} s)` : '(seluruh log)'}</div>
        <table className="tbl">
          <thead><tr><th>Term</th><th>Mean</th><th>RMS</th><th>Min</th><th>Max</th><th>Share</th></tr></thead>
          <tbody>{termStats.map((s) => (
            <tr key={s.t}><td>{s.t}</td><td className="num">{fmt(s.mean, 3)}</td><td className="num">{fmt(s.rms, 3)}</td><td className="num">{fmt(s.min, 2)}</td><td className="num">{fmt(s.max, 2)}</td><td className="num">{totalRms ? fmt((s.rms / totalRms) * 100, 1) : '—'}%</td></tr>
          ))}</tbody>
        </table>
        <div className="hint" style={{ marginTop: 6 }}>Share = RMS suku / jumlah RMS semua suku — gambaran suku mana yang dominan.</div>
        <div className="section-title">Gain tercatat (PARM)</div>
        <table className="tbl"><tbody>
          {A.params.filter((p) => log.params.has(p)).map((p) => <tr key={p}><td>{p}</td><td className="num">{+log.param(p).toPrecision(6)}</td></tr>)}
        </tbody></table>
        {!A.params.some((p) => log.params.has(p)) && <div className="hint">Tidak ada parameter gain yang dikenali.</div>}
      </div>
    </div>
  );
}
