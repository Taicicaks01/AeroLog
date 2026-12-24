// Ringkasan penerbangan (flight report): durasi, jarak, ketinggian, baterai,
// waktu per mode, getaran, GPS, pesan sistem, dan misi.
import { useMemo } from 'react';
import { stats, fmt } from '../lib/analysis.js';
import { fmtTime, clock } from '../lib/clock.js';
import { MAV_CMD } from '../lib/modes.js';
import { saveFile, toCsv, csvFilter } from '../lib/save.js';
import { checkReadiness } from '../lib/readiness.js';

function dist(P, t0, t1) {
  let d = 0; const r = Math.PI / 180;
  for (let k = 1; k < P.t.length; k++) {
    if (P.t[k] < t0 || P.t[k] > t1) continue;
    const dLa = (P.lat[k] - P.lat[k - 1]) * r; const dLo = (P.lng[k] - P.lng[k - 1]) * r;
    const h = Math.sin(dLa / 2) ** 2 + Math.cos(P.lat[k] * r) ** 2 * Math.sin(dLo / 2) ** 2;
    d += 2 * 6371000 * Math.asin(Math.sqrt(h));
  }
  return d;
}

export default function SummaryTab({ log, logs, onRemove, onActivate }) {
  const s = useMemo(() => {
    const segs = log.flySegments?.length ? log.flySegments : null;
    const fly = segs ? [segs[0][0], segs[segs.length - 1][1]] : [0, log.duration];
    const flightTime = segs ? segs.reduce((acc, [a, b]) => acc + (b - a), 0) : null;
    const S = (m, f, a = -Infinity, b = Infinity) => (log.has(m, f) ? stats(log.series(m, f), a, b) : null);
    const fw = log.types.VER?.cols.FWS?.[0] ?? log.textMessages().find((m) => /Ardu|PX4|ESP32|V\d/i.test(m.text))?.text ?? '—';
    const clSegs = log.modes.filter((m) => m.name !== 'MANUAL');
    const errStats = (desField, actField, onlyClosedLoop = false) => {
      if (!log.has('ATT', actField) || !log.has('ATT', desField)) return null;
      const r = log.series('ATT', desField);
      const y = log.series('ATT', actField);
      const n = Math.min(r.v.length, y.v.length);
      if (onlyClosedLoop) {
        if (!clSegs.length) return null;
        const tArr = []; const vArr = [];
        for (let i = 0; i < n; i++) {
          const ti = r.t[i];
          if (ti < fly[0] || ti > fly[1]) continue;
          if (clSegs.some((m) => ti >= m.t0 && ti <= m.t1)) { tArr.push(ti); vArr.push(r.v[i] - y.v[i]); }
        }
        return tArr.length ? stats({ t: Float64Array.from(tArr), v: Float64Array.from(vArr) }) : null;
      }
      const e = { t: r.t.subarray(0, n), v: Float64Array.from({ length: n }, (_, i) => r.v[i] - y.v[i]) };
      return stats(e, ...fly);
    };
    return {
      fw, fly, flightTime, flyEst: log.flySource === 'estimasi',
      distance: log.path ? dist(log.path, ...fly) : null,
      alt: log.path ? stats({ t: log.path.t, v: log.path.rel }) : (log.has('BARO', 'Alt') ? (() => { const b = log.series('BARO', 'Alt'); const b0 = b.v[0] || 0; return stats({ t: b.t, v: Float64Array.from(b.v, (x) => x - b0) }); })() : null),
      gs: S('GPS', 'Spd', ...fly), as: log.has('ARSP', 'Airspeed') ? S('ARSP', 'Airspeed', ...fly) : S('CTUN', 'As', ...fly),
      volt: S('BAT', 'Volt'), curr: S('BAT', 'Curr'), mah: log.has('BAT', 'CurrTot') ? stats(log.series('BAT', 'CurrTot')).max : null,
      vx: S('VIBE', 'VibeX', ...fly), vy: S('VIBE', 'VibeY', ...fly), vz: S('VIBE', 'VibeZ', ...fly), clip: S('VIBE', 'Clip'),
      sats: S('GPS', 'NSats'), hdop: S('GPS', 'HDop'),
      rollErr: errStats('DesRoll', 'Roll', false),
      pitchErr: errStats('DesPitch', 'Pitch', false),
      rollErrCl: errStats('DesRoll', 'Roll', true),
      pitchErrCl: errStats('DesPitch', 'Pitch', true),
    };
  }, [log]);

  const rows = [
    ['File', log.name], ['Firmware', s.fw], ['Vehicle', log.vehicle], ['Log duration', fmtTime(log.duration)],
    [`Flight time${s.flyEst ? ' (estimasi otomatis)' : ' (takeoff→landing)'}`, s.flightTime != null ? `${fmtTime(s.flightTime)} (${fmt(s.flightTime, 1)} s)` : '—'],
    ['Distance flown', s.distance != null ? `${fmt(s.distance, 0)} m` : '—'],
    ['Max altitude (rel. home)', s.alt ? `${fmt(s.alt.max, 1)} m` : '—'],
    ['Groundspeed mean / max', s.gs ? `${fmt(s.gs.mean, 1)} / ${fmt(s.gs.max, 1)} m/s` : '—'],
    ['Airspeed mean / max', s.as ? `${fmt(s.as.mean, 1)} / ${fmt(s.as.max, 1)} m/s` : '—'],
    ['Battery voltage max / min', s.volt ? `${fmt(s.volt.max, 2)} / ${fmt(s.volt.min, 2)} V` : '—'],
    ['Current mean / max', s.curr ? `${fmt(s.curr.mean, 1)} / ${fmt(s.curr.max, 1)} A` : '—'],
    ['Consumed', s.mah != null ? `${fmt(s.mah, 0)} mAh` : '—'],
    ['Vibration mean X / Y / Z', s.vx ? `${fmt(s.vx.mean, 1)} / ${fmt(s.vy.mean, 1)} / ${fmt(s.vz.mean, 1)} m/s²` : '—'],
    ['Vibration max X / Y / Z', s.vx ? `${fmt(s.vx.max, 1)} / ${fmt(s.vy.max, 1)} / ${fmt(s.vz.max, 1)} m/s²` : '—'],
    ['Accelerometer clipping', s.clip ? fmt(s.clip.max, 0) : '—'],
    ['GPS sats min / HDOP max', s.sats ? `${fmt(s.sats.min, 0)} / ${fmt(s.hdop?.max, 2)}` : '—'],
    ['Roll tracking error RMS (terbang)', s.rollErr ? `${fmt(s.rollErr.rms, 2)}°` : '—'],
    ['Pitch tracking error RMS (terbang)', s.pitchErr ? `${fmt(s.pitchErr.rms, 2)}°` : '—'],
    ...(s.rollErrCl || s.pitchErrCl ? [
      ['Roll tracking error RMS (closed-loop)', s.rollErrCl ? `${fmt(s.rollErrCl.rms, 2)}°` : '—'],
      ['Pitch tracking error RMS (closed-loop)', s.pitchErrCl ? `${fmt(s.pitchErrCl.rms, 2)}°` : '—'],
    ] : []),
  ];
  const ready = useMemo(() => checkReadiness(log), [log]);
  const ICON = { ok: '✅', warn: '⚠️', fail: '❌', info: 'ℹ️' };
  const nFail = ready.filter((r) => r.status === 'fail').length;
  const nWarn = ready.filter((r) => r.status === 'warn').length;
  const modeTime = {};
  for (const m of log.modes) modeTime[m.name] = (modeTime[m.name] || 0) + (m.t1 - m.t0);

  const exportCsv = () => saveFile(`summary_${log.name.replace(/\.[^.]+$/, '')}.csv`, toCsv(['Item', 'Value'], [...rows, ...Object.entries(modeTime).map(([k, v]) => [`Time in ${k} (s)`, v.toFixed(1)])]), csvFilter);

  return (
    <div className="pane" style={{ height: '100%' }}>
      <div className="row" style={{ marginBottom: 10 }}><h3 style={{ margin: 0 }}>Flight summary</h3><div className="spacer" /><button className="btn" data-tour="sum-export" onClick={exportCsv}>Export CSV</button></div>
      <div className="card" data-tour="sum-ready" style={{ borderColor: nFail ? 'var(--bad)' : nWarn ? 'var(--warn)' : 'var(--good)' }}>
        <div className="card-head">
          <h3>Kesiapan data untuk analisis kendali roll/pitch</h3>
          <span className={`pill ${nFail ? 'bad' : nWarn ? 'neutral' : 'good'}`}>{nFail ? `${nFail} masalah` : nWarn ? `${nWarn} catatan` : 'Siap dianalisis'}</span>
          <div className="spacer" />
          <span className="hint">Cek ini setiap selesai uji terbang, sebelum data dipakai di BAB 4</span>
        </div>
        <table className="tbl"><tbody>{ready.map((r, i) => (
          <tr key={i}><td style={{ width: 26 }}>{ICON[r.status]}</td><td><b>{r.name}</b></td><td className="num" style={{ textAlign: 'left' }}>{r.detail}</td><td className="hint" style={{ whiteSpace: 'normal' }}>{r.why}</td></tr>
        ))}</tbody></table>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(380px,1.2fr) 1fr', gap: 12 }}>
        <div className="card" style={{ padding: 0 }} data-tour="sum-stats">
          <table className="tbl"><tbody>{rows.map(([k, v]) => <tr key={k}><td style={{ color: 'var(--muted)' }}>{k}</td><td><b>{v}</b></td></tr>)}</tbody></table>
        </div>
        <div>
          <div className="card" data-tour="sum-modes">
            <div className="card-head"><h3>Waktu per flight mode</h3></div>
            <table className="tbl"><tbody>{Object.entries(modeTime).map(([k, v]) => <tr key={k}><td>{k}</td><td className="num">{fmt(v, 1)} s</td><td className="num">{fmt((v / log.duration) * 100, 1)}%</td></tr>)}</tbody></table>
          </div>
          <div className="card">
            <div className="card-head"><h3>Event &amp; pesan sistem</h3></div>
            <div style={{ maxHeight: 220, overflow: 'auto' }}>
              <table className="tbl"><tbody>
                {[...log.events.map((e) => ({ t: e.t, text: e.label })), ...log.textMessages(), ...log.modes.map((m) => ({ t: m.t0, text: `Mode → ${m.name}` }))].sort((a, b) => a.t - b.t).map((m, i) => (
                  <tr key={i} className="clickable" onClick={() => clock.set({ t: m.t })}><td className="num">{fmtTime(m.t)}</td><td>{m.text}</td></tr>
                ))}
              </tbody></table>
            </div>
          </div>
          {log.mission.length > 0 && (
            <div className="card">
              <div className="card-head"><h3>Misi (CMD)</h3></div>
              <table className="tbl"><thead><tr><th>#</th><th>Command</th><th>Lat</th><th>Lng</th><th>Alt</th></tr></thead><tbody>
                {log.mission.map((m) => <tr key={m.num}><td>{m.num}</td><td>{MAV_CMD[m.cmd] ?? m.cmd}</td><td className="num">{fmt(m.lat, 7)}</td><td className="num">{fmt(m.lng, 7)}</td><td className="num">{fmt(m.alt, 1)}</td></tr>)}
              </tbody></table>
            </div>
          )}
          <div className="card" data-tour="sum-logs">
            <div className="card-head"><h3>Log yang dimuat ({logs.length})</h3></div>
            <table className="tbl"><tbody>{logs.map((l) => (
              <tr key={l.id}><td>{l.name}</td><td className="num">{fmtTime(l.duration)}</td>
                <td><button className="btn small" disabled={l.id === log.id} onClick={() => onActivate(l.id)}>Aktifkan</button> <button className="btn small" onClick={() => onRemove(l.id)}>Tutup</button></td></tr>
            ))}</tbody></table>
          </div>
        </div>
      </div>
    </div>
  );
}
