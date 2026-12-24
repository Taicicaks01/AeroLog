// Plot bebas: pilih pesan/kolom apa saja dari log, beberapa panel tersinkron,
// overlay antar-log (perbandingan), ekspor CSV dan PNG gaya jurnal.
import { useEffect, useMemo, useRef, useState } from 'react';
import Chart, { PALETTE, exportJournalPng } from '../components/Chart.jsx';
import { alignSeries } from '../lib/analysis.js';
import { unitLabel } from '../lib/logmodel.js';
import { clock } from '../lib/clock.js';
import { saveFile, toCsv, csvFilter } from '../lib/save.js';

export const PRESETS = {
  'Roll tracking': [['ATT', 'DesRoll'], ['ATT', 'Roll']],
  'Pitch tracking': [['ATT', 'DesPitch'], ['ATT', 'Pitch']],
  'Yaw / heading': [['ATT', 'DesYaw'], ['ATT', 'Yaw']],
  'Altitude': [['POS', 'RelHomeAlt'], ['BARO', 'Alt'], ['GPS', 'Alt']],
  'Speed': [['GPS', 'Spd'], ['CTUN', 'As'], ['CTUN', 'SAs']],
  'Servo outputs': [['RCOU', 'C1'], ['RCOU', 'C2'], ['RCOU', 'C3'], ['RCOU', 'C4']],
  'RC input': [['RCIN', 'C1'], ['RCIN', 'C2'], ['RCIN', 'C3'], ['RCIN', 'C4']],
  'Battery': [['BAT', 'Volt'], ['BAT', 'Curr']],
  'Vibration': [['VIBE', 'VibeX'], ['VIBE', 'VibeY'], ['VIBE', 'VibeZ']],
  'Gyro': [['IMU', 'GyrX'], ['IMU', 'GyrY'], ['IMU', 'GyrZ']],
  'Roll rate PID': [['PIDR', 'Tar'], ['PIDR', 'Act']],
  'Pitch rate PID': [['PIDP', 'Tar'], ['PIDP', 'Act']],
};

let pid = 1;
const newPanel = (series = []) => ({ id: pid++, series, title: '' });

function Panel({ panel, logs, selected, onSelect, onChange, onRemove, register, lockWindow }) {
  const multiLog = new Set(panel.series.map((s) => s.logId)).size > 1;
  const resolved = panel.series.map((s) => {
    const L = logs.find((l) => l.id === s.logId);
    return { ...s, L, S: L?.series(s.msg, s.field) };
  }).filter((s) => s.L && s.S);
  const data = useMemo(() => alignSeries(resolved.map((r) => r.S), undefined, undefined, 150000, resolved.map((r) => -r.L.timeOffset)),
    [panel.series, logs.map((l) => `${l.id}:${l.timeOffset}`).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const series = useMemo(() => resolved.map((r, i) => ({ label: `${r.msg}.${r.field}${multiLog ? ` [${r.L.name}]` : ''}`, color: PALETTE[i % PALETTE.length], dash: multiLog && i % 2 ? [6, 4] : undefined })), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const units = [...new Set(resolved.map((r) => unitLabel(r.S.unit)).filter(Boolean))];
  const yLabel = units.join(', ');
  const uRef = useRef(null);

  const exportCsv = () => {
    if (!data) return;
    const u = uRef.current;
    const lo = u?.scales.x.min ?? -Infinity; const hi = u?.scales.x.max ?? Infinity;
    const rows = [];
    for (let k = 0; k < data[0].length; k++) if (data[0][k] >= lo && data[0][k] <= hi) rows.push(data.map((col) => col[k]));
    saveFile(`plot_${panel.id}.csv`, toCsv(['t_s', ...series.map((s) => s.label)], rows), csvFilter);
  };
  const exportPng = () => {
    const u = uRef.current;
    exportJournalPng({ series, data, xLabel: 'Time (s)', yLabel, title: panel.title, xRange: u ? [u.scales.x.min, u.scales.x.max] : undefined }, `plot_${panel.id}.png`);
  };

  return (
    <div className={`card ${selected ? 'selected' : ''}`} onMouseDown={onSelect}>
      <div className="card-head">
        <input placeholder="Judul grafik (untuk ekspor)…" value={panel.title} onChange={(e) => onChange({ ...panel, title: e.target.value })} style={{ width: 220 }} />
        {panel.series.map((s, i) => (
          <span key={i} className="chip"><i style={{ background: PALETTE[i % PALETTE.length] }} />{s.msg}.{s.field}
            <button onClick={() => onChange({ ...panel, series: panel.series.filter((_, j) => j !== i) })}>×</button></span>
        ))}
        <div className="spacer" />
        <button className="btn small" onClick={exportCsv} disabled={!data}>CSV</button>
        <button className="btn small" onClick={exportPng} disabled={!data}>PNG</button>
        <button className="btn small" onClick={onRemove}>Hapus</button>
      </div>
      {panel.series.length === 0 ? (
        <div className="hint" style={{ padding: 30, textAlign: 'center' }}>Panel kosong — klik kolom di daftar kiri atau pilih preset.</div>
      ) : (
        <Chart data={data} series={series} height={260} yLabel={yLabel} syncKey="plot"
          onSeek={(t) => clock.set({ t })} onCreate={(u) => { uRef.current = u; register(u); }} onScale={(u) => register(u, true)} lockWindow={lockWindow} />
      )}
    </div>
  );
}

export default function PlotTab({ log, logs, registerSession }) {
  const defaultPanels = (id) => [
    newPanel([{ logId: id, msg: 'ATT', field: 'DesRoll' }, { logId: id, msg: 'ATT', field: 'Roll' }]),
    newPanel([{ logId: id, msg: 'ATT', field: 'DesPitch' }, { logId: id, msg: 'ATT', field: 'Pitch' }]),
  ];
  const [panels, setPanels] = useState(() => defaultPanels(log.id));
  const [sel, setSel] = useState(panels[0].id);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState({ ATT: true });
  const [treeLog, setTreeLog] = useState(log.id);
  const [, force] = useState(0);
  const [lockW, setLockW] = useState(0); // 0 = mati; >0 = lebar jendela (s) dengan garis waktu diam di tengah
  const L = logs.find((l) => l.id === treeLog) ?? log;

  // Bila file log lama ditutup/diganti seluruhnya sehingga semua panel kehilangan sumber log, arahkan ke log aktif
  useEffect(() => {
    setTreeLog((cur) => (logs.some((l) => l.id === cur) ? cur : log.id));
    setPanels((ps) => {
      const hasValid = ps.some((p) => p.series.some((s) => logs.some((l) => l.id === s.logId)));
      if (hasValid || ps.every((p) => p.series.length === 0)) return ps;
      const fresh = defaultPanels(log.id);
      setSel(fresh[0].id);
      return fresh;
    });
  }, [log.id, logs.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Registrasi hook Simpan / Muat Sesi (.aerolog.json)
  useEffect(() => {
    if (!registerSession) return undefined;
    registerSession('plot', {
      getState: () => ({
        lockW,
        panels: panels.map((p) => ({
          title: p.title,
          series: p.series.map((s) => ({
            msg: s.msg,
            field: s.field,
            logName: logs.find((l) => l.id === s.logId)?.name ?? log.name,
          })),
        })),
      }),
      setState: (st) => {
        if (!st) return;
        if (st.lockW !== undefined) setLockW(st.lockW);
        if (Array.isArray(st.panels) && st.panels.length) {
          const restored = st.panels.map((p) => {
            const np = newPanel((p.series || []).map((s) => {
              const target = logs.find((l) => l.name === s.logName) ?? log;
              return { logId: target.id, msg: s.msg, field: s.field };
            }));
            np.title = p.title || '';
            return np;
          });
          setPanels(restored);
          setSel(restored[0].id);
        }
      },
    });
    return () => registerSession('plot', null);
  });

  const autoSyncOffset = () => {
    if (L.id === log.id) { L.timeOffset = 0; force((x) => x + 1); return; }
    const refA = log.syncAnchor();
    const curA = L.syncAnchor();
    L.timeOffset = +(curA.t - refA.t).toFixed(2);
    force((x) => x + 1);
  };

  // sinkronisasi zoom sumbu-x antar panel
  const plots = useRef(new Set());
  const syncing = useRef(false);
  const register = (u, scaled) => {
    plots.current.add(u);
    for (const p of [...plots.current]) if (!p.root?.isConnected) plots.current.delete(p);
    if (!scaled || syncing.current) return;
    syncing.current = true;
    for (const p of plots.current) if (p !== u) p.setScale('x', { min: u.scales.x.min, max: u.scales.x.max });
    syncing.current = false;
  };

  const addSeries = (msg, field, logId = L.id) => {
    setPanels((ps) => {
      if (!ps.length) { const p = newPanel([{ logId, msg, field }]); setSel(p.id); return [p]; }
      return ps.map((p) => (p.id === sel || (!ps.some((x) => x.id === sel) && p === ps[0]) ? { ...p, series: [...p.series, { logId, msg, field }] } : p));
    });
  };
  const applyPreset = (name) => {
    const items = PRESETS[name].filter(([m, f]) => L.has(m, f)).map(([msg, field]) => ({ logId: L.id, msg, field }));
    const p = newPanel(items);
    p.title = name;
    setPanels((ps) => [...ps, p]);
    setSel(p.id);
  };
  const resetZoom = () => { for (const p of plots.current) p.setScale('x', { min: p.data[0][0], max: p.data[0][p.data[0].length - 1] }); };

  const msgs = L.messageList().filter((T) => !q || T.name.toLowerCase().includes(q.toLowerCase()) || T.columns.some((c) => c.toLowerCase().includes(q.toLowerCase())));

  return (
    <div className="page with-side">
      <div className="pane bordered">
        {logs.length > 1 && (
          <div className="field" style={{ marginBottom: 8 }} data-tour="plot-source">Sumber log
            <select value={L.id} onChange={(e) => setTreeLog(+e.target.value)}>{logs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
            <span>Time offset (s)</span>
            <div className="row" style={{ gap: 4 }}>
              <input type="number" step="0.1" value={L.timeOffset} onChange={(e) => { L.timeOffset = +e.target.value || 0; force((x) => x + 1); }} />
              <button className="btn small" onClick={autoSyncOffset} disabled={L.id === log.id} title="Selaraskan otomatis ke waktu Takeoff / perubahan mode closed-loop pertama log utama">⚡ Auto</button>
              <button className="btn small" onClick={() => { L.timeOffset = 0; force((x) => x + 1); }} disabled={!L.timeOffset} title="Reset offset ke 0">0</button>
            </div>
          </div>
        )}
        <div data-tour="plot-tree">
        <input placeholder="Cari pesan / kolom…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%', marginBottom: 8 }} />
        <div className="tree">
          {msgs.map((T) => (
            <div key={T.name}>
              <div className="msg" onClick={() => setOpen((o) => ({ ...o, [T.name]: !o[T.name] }))}><span>{open[T.name] || q ? '▾' : '▸'} {T.name}</span><small>{T.rows}</small></div>
              {(open[T.name] || q) && T.columns.filter((c) => c !== 'TimeUS' && T.cols[c] instanceof Float64Array).map((c) => (
                <div key={c} className="fld" onClick={() => addSeries(T.name, c)} title="Klik untuk menambah ke panel terpilih"><span>{c}</span><small>{unitLabel(T.units?.[c])}</small></div>
              ))}
            </div>
          ))}
        </div>
        </div>
      </div>
      <div className="pane">
        <div className="row" style={{ marginBottom: 10 }} data-tour="plot-toolbar">
          <button className="btn" onClick={() => { const p = newPanel(); setPanels((ps) => [...ps, p]); setSel(p.id); }}>+ Panel kosong</button>
          <select value="" onChange={(e) => e.target.value && applyPreset(e.target.value)}>
            <option value="">+ Preset…</option>
            {Object.keys(PRESETS).map((k) => <option key={k}>{k}</option>)}
          </select>
          <button className="btn" onClick={resetZoom} disabled={!!lockW}>Reset zoom</button>
          <button className={`btn ${lockW ? 'on' : ''}`} title="Garis waktu diam di tengah, grafik yang bergeser saat play" onClick={() => setLockW(lockW ? 0 : 20)}>⌖ Lock cursor</button>
          {!!lockW && <select value={lockW} onChange={(e) => setLockW(+e.target.value)} title="Lebar jendela waktu">{[5, 10, 20, 30, 60, 120].map((w) => <option key={w} value={w}>{w} s</option>)}</select>}
          <span className="hint">Drag = zoom (semua panel ikut) · double-click = pindah waktu replay · klik panel untuk memilih tujuan kolom</span>
        </div>
        <div data-tour="plot-panels">
        {panels.map((p) => (
          <Panel key={p.id} panel={p} logs={logs} selected={p.id === sel} onSelect={() => setSel(p.id)} register={register} lockWindow={lockW}
            onChange={(np) => setPanels((ps) => ps.map((x) => (x.id === p.id ? np : x)))}
            onRemove={() => setPanels((ps) => ps.filter((x) => x.id !== p.id))} />
        ))}
        </div>
      </div>
    </div>
  );
}
