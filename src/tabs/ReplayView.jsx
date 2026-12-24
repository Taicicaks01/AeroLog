import { useEffect, useRef, useState } from 'react';
import { useClock, clock, fmtTime } from '../lib/clock.js';
import { activeAlerts, LEVEL_COLOR, LEVEL_ICON } from '../lib/alerts.js';
import { modeColor } from '../lib/modes.js';
import Viewer3D from '../components/Viewer3D.jsx';
import MapView from '../components/MapView.jsx';
import { AttitudeIndicator, RcSticks } from '../components/Instruments.jsx';

const f = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '—');

function Stat({ k, v, u, big }) {
  return <div className={`stat ${big ? 'big' : ''}`}><div className="k">{k}</div><div className="v">{v}{u && <small>{u}</small>}</div></div>;
}

function haversine(a, b) {
  const R = 6371000; const r = Math.PI / 180;
  const dLa = (b.lat - a.lat) * r; const dLo = (b.lng - a.lng) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function TelemetryPanel({ log }) {
  const t = useClock((s) => Math.round(s.t * 10) / 10);
  const p = log.position(t);
  const spd = log.at('GPS', 'Spd', t);
  const mode = log.modeAt(t);
  const yaw = log.at('ATT', 'Yaw', t, true);
  const dist = p && log.path ? haversine(p, log.path.home) : NaN;
  return (
    <aside className="side">
      <h2>CONTROL &amp; TELEMETRY</h2>
      <div className="grid2">
        <Stat k="Altitude (rel)" v={f(p?.rel)} u="m" big />
        <Stat k="Groundspeed" v={f(spd)} u="m/s" big />
      </div>
      <div className="mode-box"><div className="k hint" style={{ letterSpacing: 2 }}>FLIGHT MODE</div><div className="v">{mode.name}</div></div>
      <div className="grid3" style={{ marginTop: 8 }}>
        <Stat k="Heading" v={f(((yaw % 360) + 360) % 360, 0)} u="°" />
        <Stat k="Dist home" v={f(dist, 0)} u="m" />
        <Stat k="Sats" v={f(log.last('GPS', 'NSats', t), 0)} />
      </div>
      <div className="section-title"><span className="ic" />Attitude</div>
      <AttitudeIndicator log={log} size={250} />
      <div className="grid3" style={{ marginTop: 8 }}>
        <Stat k="Roll" v={f(log.at('ATT', 'Roll', t))} u="°" />
        <Stat k="Pitch" v={f(log.at('ATT', 'Pitch', t))} u="°" />
        <Stat k="Yaw" v={f(yaw, 0)} u="°" />
      </div>
      <div className="hint" style={{ marginTop: 6 }}>Garis putus kuning = setpoint (DesRoll/DesPitch)</div>
      <div className="section-title"><span className="ic" />RC Input (transmitter)</div>
      <RcSticks log={log} />
    </aside>
  );
}

function Tune({ label, target, actual, range }) {
  const pos = (v) => `${50 + (Math.max(-range, Math.min(range, v)) / range) * 50}%`;
  return (
    <div className="tune-row">
      <div className="lbl"><span>{label}</span><b><span style={{ color: '#3fa2ff' }}>T:{f(target)}°</span> / <span style={{ color: '#ff9f1c' }}>A:{f(actual)}°</span></b></div>
      <div className="tune-track"><div className="mid" />
        {Number.isFinite(target) && <div className="mk" style={{ left: pos(target), background: '#3fa2ff' }} />}
        {Number.isFinite(actual) && <div className="mk" style={{ left: pos(actual), background: '#ff9f1c' }} />}
      </div>
    </div>
  );
}

function VibeBar({ label, v }) {
  const col = v > 60 ? 'var(--bad)' : v > 30 ? 'var(--warn)' : 'var(--good)';
  return (
    <div className="row" style={{ margin: '6px 0' }}>
      <span style={{ width: 14, color: 'var(--muted)' }}>{label}</span>
      <div className="bar" style={{ flex: 1 }}><i style={{ width: `${Math.min(100, (v / 60) * 100)}%`, background: col }} /></div>
    </div>
  );
}

function DiagnosticsPanel({ log }) {
  const t = useClock((s) => Math.round(s.t * 10) / 10);
  const pct = log.last('BAT', 'RemPct', t);
  const vx = log.at('VIBE', 'VibeX', t); const vy = log.at('VIBE', 'VibeY', t); const vz = log.at('VIBE', 'VibeZ', t);
  const crt = log.has('BARO', 'CRt') ? log.at('BARO', 'CRt', t) : -log.at('XKF1', 'VD', t);
  const thr = log.at('CTUN', 'ThO', t);
  const aspd = log.has('ARSP', 'Airspeed') ? log.at('ARSP', 'Airspeed', t) : log.at('CTUN', 'As', t);
  const servo = [1, 2, 3, 4].map((c) => log.last('RCOU', `C${c}`, t));
  return (
    <aside className="side right">
      <h2>DIAGNOSTICS</h2>
      <div className="section-title"><span className="ic" style={{ background: 'var(--good)' }} />Battery</div>
      <div className="row" style={{ justifyContent: 'space-between' }}><span>Charge</span><b style={{ color: 'var(--good)', fontFamily: 'var(--mono)' }}>{f(pct, 0)}%</b></div>
      <div className="bar" style={{ margin: '6px 0 10px' }}><i style={{ width: `${pct || 0}%` }} /></div>
      <div className="grid3">
        <Stat k="Voltage" v={f(log.at('BAT', 'Volt', t), 2)} u="V" />
        <Stat k="Current" v={f(log.at('BAT', 'Curr', t))} u="A" />
        <Stat k="Used" v={f(log.at('BAT', 'CurrTot', t), 0)} u="mAh" />
      </div>
      <div className="section-title"><span className="ic" />Barometer</div>
      <div className="grid3">
        <Stat k="Baro alt" v={f(log.at('BARO', 'Alt', t))} u="m" />
        <Stat k="Temp" v={f(log.at('BARO', 'Temp', t))} u="°C" />
        <Stat k="Climb" v={f(crt, 2)} u="m/s" />
      </div>
      <div className="section-title"><span className="ic" style={{ background: '#ff9f1c' }} />Control tuning</div>
      <Tune label="Roll" target={log.at('ATT', 'DesRoll', t)} actual={log.at('ATT', 'Roll', t)} range={60} />
      <Tune label="Pitch" target={log.at('ATT', 'DesPitch', t)} actual={log.at('ATT', 'Pitch', t)} range={45} />
      <div className="grid2">
        <Stat k="Throttle out" v={f(thr, 0)} u="%" />
        <Stat k="Airspeed" v={f(aspd)} u="m/s" />
      </div>
      <div className="section-title"><span className="ic" style={{ background: '#8e4ec6' }} />Servo out (RCOU)</div>
      <div className="grid2">
        {servo.map((v, i) => <Stat key={i} k={`C${i + 1}`} v={f(v, 0)} u="µs" />)}
      </div>
      <div className="section-title"><span className="ic" style={{ background: 'var(--warn)' }} />Vibration</div>
      <div className="grid3">
        <Stat k="VibeX" v={f(vx)} /><Stat k="VibeY" v={f(vy)} /><Stat k="VibeZ" v={f(vz)} />
      </div>
      <VibeBar label="X" v={vx} /><VibeBar label="Y" v={vy} /><VibeBar label="Z" v={vz} />
      <div className="hint">Clip: {f(log.last('VIBE', 'Clip', t), 0)} · batas aman &lt; 30 m/s²</div>
    </aside>
  );
}

const CAMS = [
  ['follow', 'Follow', 'Mengikuti pesawat · drag kiri = putar · scroll = zoom · drag kanan/tengah = tilt'],
  ['chase', 'Chase', 'Di belakang pesawat, ikut heading · scroll = jarak kamera'],
  ['tail', 'Tail Cam', 'Menempel di ekor, ikut roll & pitch · scroll = jarak kamera'],
  ['bird', 'Bird View', 'Dari atas mengikuti pesawat · drag = putar · scroll = zoom'],
  ['free', 'Free', 'Kamera bebas · drag kiri = geser peta · scroll = zoom · drag tengah/Ctrl+drag = tilt'],
];

// HUD kecil: posisi aileron / elevator / rudder / throttle yang sedang dianimasikan di model 3D
function ControlHud({ log, defl, setDefl }) {
  const t = useClock((s) => Math.round(s.t * 15) / 15);
  const c = log.controls(t);
  const Bar = ({ k, v, uni }) => (
    <div className="hud-row"><span>{k}</span>
      <div className="hud-track">{uni ? <i style={{ left: 0, width: `${v * 100}%` }} /> : <i style={{ left: v >= 0 ? '50%' : `${50 + v * 50}%`, width: `${Math.abs(v) * 50}%` }} />}{!uni && <b />}</div>
      <em>{uni ? `${(v * 100).toFixed(0)}%` : `${(v * 100).toFixed(0)}`}</em></div>
  );
  return (
    <div className="ctl-hud glass">
      <div className="hint" style={{ marginBottom: 4 }}>Control surface · {log.controlSource.kind}</div>
      <Bar k="AIL" v={c.ail} /><Bar k="ELEV" v={c.elev} /><Bar k="RUD" v={c.rudd} /><Bar k="THR" v={c.thr} uni />
      <div className="row" style={{ marginTop: 6, gap: 4 }}>
        <span className="hint">Defleksi 3D</span>
        {[1, 2, 3].map((k) => <button key={k} className={`btn small ${defl === k ? 'on' : ''}`} onClick={() => setDefl(k)} title={k === 1 ? 'Skala asli (±25° visual)' : `Diperbesar ×${k} agar gerakan kecil terlihat`}>×{k}</button>)}
      </div>
    </div>
  );
}

// Banner notifikasi di atas tampilan 3D (mode, waypoint, top speed, stall, dll.)
function AlertBanners({ log }) {
  const t = useClock((s) => Math.round(s.t * 8) / 8);
  const mode = log.modeAt(t);
  const list = activeAlerts(log.alerts || [], log.alertTimes || [], t).filter((a) => a.kind !== 'mode');
  return (
    <div className="banners">
      <div className="banner mode" style={{ '--c': modeColor(mode.name) }}><span className="dot" />FLIGHT MODE: <b>{mode.name}</b></div>
      {list.map((a) => (
        <div key={`${a.t}-${a.text}`} className={`banner ${a.level}`} style={{ '--c': LEVEL_COLOR[a.level] }}>
          <span className="ico">{LEVEL_ICON[a.level]}</span>{a.text}
        </div>
      ))}
    </div>
  );
}

// Daftar semua pesan sistem & notifikasi; klik = loncat ke waktu tersebut
function MessageLog({ log, onClose }) {
  const t = useClock((s) => Math.round(s.t));
  // gulir otomatis ke pesan terakhir yang sudah lewat
  useEffect(() => {
    const el = box.current?.querySelectorAll('.msgrow.past');
    const last = el?.[el.length - 1];
    if (last) last.scrollIntoView({ block: 'nearest' });
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const [filter, setFilter] = useState('all');
  const box = useRef(null);
  const list = (log.alerts || []).filter((a) => filter === 'all' || (filter === 'msg' ? ['msg', 'waypoint'].includes(a.kind) : filter === 'warn' ? ['warn', 'critical'].includes(a.level) : true));
  return (
    <div className="msglog glass">
      <div className="row" style={{ marginBottom: 6 }}>
        <b>System messages &amp; events</b><div className="spacer" />
        <button className="btn small" onClick={onClose}>✕</button>
      </div>
      <div className="seg" style={{ padding: 0, marginBottom: 6 }}>
        {[['all', 'Semua'], ['msg', 'MSG'], ['warn', 'Warning/Kritis']].map(([k, l]) => <button key={k} className={`btn small ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      <div className="msglog-list" ref={box}>
        {list.map((a, i) => (
          <div key={i} className={`msgrow ${a.t <= t ? 'past' : ''}`} onClick={() => clock.set({ t: a.t })}>
            <span className="tm">{fmtTime(a.t)}</span><span className="lv" style={{ background: LEVEL_COLOR[a.level] }} /><span>{a.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ReplayView({ log, active = true, ui, setUi }) {
  // ui = state yang dipertahankan saat pindah tab (disimpan di App)
  const { cam, tail, swap, showLog } = ui;
  const set = (patch) => setUi((u) => ({ ...u, ...patch }));
  const viewer = useRef(null);
  const t = useClock((s) => Math.round(s.t * 4) / 4);
  const armed = log.isArmed(t);
  const flying = log.isFlying(t);


  return (
    <div className="replay">
      <TelemetryPanel log={log} />
      <section className="center">
        {/* dua tampilan selalu ter-mount; tombol swap hanya menukar posisi besar/kecil */}
        <div className={swap ? 'view-mini' : 'view-main'}>
          <Viewer3D log={log} camMode={cam} tail={tail} active={active} deflScale={ui.defl ?? 1} quality={ui.quality ?? 'high'} onReady={(v) => { viewer.current = v; }} />
          {swap && <button className="mini-click" onClick={() => set({ swap: false })} title="Tampilkan 3D di layar utama" />}
        </div>
        {log.path && (
          <div className={swap ? 'view-main map-main' : 'view-mini'}>
            <MapView log={log} follow={!swap} compact={!swap} />
            {!swap && <button className="mini-click" onClick={() => set({ swap: true })} title="Tampilkan peta 2D di layar utama" />}
          </div>
        )}
        {log.path && (
          <button className="btn small glass swap-btn" style={swap ? undefined : undefined} onClick={() => set({ swap: !swap })}>
            {swap ? '⇄ 3D View' : '⇄ 2D Map'}
          </button>
        )}

        <div className="view-toolbar">
          <span className={`pill ${armed ? 'bad' : 'good'}`}><span className="dot" />{armed === undefined ? 'ARM ?' : armed ? 'ARMED' : 'DISARMED'}</span>
          <span className={`pill ${flying ? 'info' : 'neutral'}`}>{flying ? '✈ FLYING' : 'GROUNDED'}</span>
          <div className="spacer" />
          {!swap && (
            <div className="glass seg">
              {CAMS.map(([k, l, tip]) => (
                <button key={k} title={tip} className={`btn small ${cam === k ? 'on' : ''}`} onClick={() => set({ cam: k })}>{l}</button>
              ))}
            </div>
          )}
          {!swap && (
            <select className="glass" value={tail} onChange={(e) => set({ tail: e.target.value })} title="Bentuk ekor model 3D (Auto = dari parameter SERVOn_FUNCTION)">
              <option value="auto">Model: Auto ({log.tail === 'vtail' ? 'V-tail' : 'T-tail'})</option>
              <option value="ttail">Model: T-tail</option>
              <option value="vtail">Model: V-tail</option>
            </select>
          )}
          {!swap && (
            <select className="glass" value={ui.quality ?? 'high'} onChange={(e) => set({ quality: e.target.value })} title="Kualitas render 3D">
              <option value="high">3D: Tajam</option>
              <option value="fast">3D: Ringan</option>
            </select>
          )}
          <button className={`btn small glass ${showLog ? 'on' : ''}`} onClick={() => set({ showLog: !showLog })} title="Pesan sistem & event">☰ Messages ({(log.alerts || []).length})</button>
        </div>
        <AlertBanners log={log} />
        {showLog && <MessageLog log={log} onClose={() => set({ showLog: false })} />}
        {!swap && <div className="cam-hint glass">{CAMS.find((c) => c[0] === cam)?.[2]}</div>}
        {!swap && <ControlHud log={log} defl={ui.defl ?? 1} setDefl={(k) => set({ defl: k })} />}
        {!log.path && <div className="event-toast glass">Mode Bench / Rig Test 3D — tanpa GPS (sikap ATT &amp; servo tetap dianimasikan)</div>}
      </section>
      <DiagnosticsPanel log={log} />
    </div>
  );
}

export const DEFAULT_REPLAY_UI = { cam: 'follow', tail: 'auto', swap: false, showLog: false, defl: 1, quality: 'high' };
