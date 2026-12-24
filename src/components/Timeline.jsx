// Timeline: segmen flight mode, garis penanda event (takeoff, landing, top speed, top alt, warning),
// skala waktu, zoom (scroll mouse / tombol + −), geser (Shift+scroll, drag scrollbar), dan follow kursor.
import { useEffect, useMemo, useRef, useState } from 'react';
import { clock, useClock, fmtTime } from '../lib/clock.js';
import { modeColor } from '../lib/modes.js';
import { LEVEL_COLOR } from '../lib/alerts.js';
import { getPref, setPref } from '../lib/prefs.js';

const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 5, 10];
const MARK_KINDS = { takeoff: 'Takeoff', landing: 'Landing', topspeed: 'Top Speed', topalt: 'Top Alt', stall: 'Stall', waypoint: 'WP' };

function niceStep(span, px) {
  const target = span / Math.max(1, px / 90);
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1200];
  return steps.find((s) => s >= target) ?? 1800;
}

export default function Timeline({ log }) {
  const cursor = useRef(null);
  const timeText = useRef(null);
  const playing = useClock((s) => s.playing);
  const speed = useClock((s) => s.speed);
  const track = useRef(null);
  const D = log.duration || 1;
  const [view, setView] = useState([0, D]); // rentang waktu yang terlihat
  const [width, setWidth] = useState(1000);
  const [follow, setFollow] = useState(true);
  // lock = kursor diam di tengah, pita timeline yang bergerak (disimpan di aerolog.tl.lock)
  const [lock, setLock] = useState(() => getPref('tl.lock', false) === true);
  const lockRef = useRef(lock);
  lockRef.current = lock;
  const viewRef = useRef(view);
  viewRef.current = view;
  const toggleLock = () => {
    const nv = !lock;
    setLock(nv);
    setPref('tl.lock', nv);
    if (nv) { const s = Math.min(span, 60, D); const t = clock.get().t; setView([t - s / 2, t + s / 2]); }
    else setView(clampView(v0, v1));
  };
  useEffect(() => {
    if (lockRef.current) {
      const s = Math.min(60, D);
      const t = clock.get().t;
      setView([t - s / 2, t + s / 2]);
    } else setView([0, D]);
  }, [D]);
  useEffect(() => {
    const ro = new ResizeObserver(() => track.current && setWidth(track.current.clientWidth));
    ro.observe(track.current);
    return () => ro.disconnect();
  }, []);

  const [v0, v1] = view;
  const span = v1 - v0;
  const pos = (x) => ((x - v0) / span) * 100;
  const pct = (x) => `${pos(x)}%`;
  const clampView = (a, b) => {
    const s = Math.min(D, Math.max(2, b - a));
    let na = Math.max(0, Math.min(a, D - s));
    return [na, na + s];
  };

  // kursor & teks waktu diperbarui lewat ref (tanpa re-render React tiap frame); auto-scroll saat play
  useEffect(() => {
    let raf = 0;
    const upd = () => {
      raf = 0;
      const s = clock.get();
      const [a, b] = viewRef.current;
      if (timeText.current) timeText.current.textContent = `${fmtTime(s.t)} / ${fmtTime(D)}`;
      if (lockRef.current) {
        // mode kursor tetap: jendela waktu selalu berpusat di waktu sekarang
        const w = b - a;
        if (Math.abs((a + b) / 2 - s.t) > w * 1e-4) setView([s.t - w / 2, s.t + w / 2]);
        if (cursor.current) { cursor.current.style.left = '50%'; cursor.current.style.display = 'block'; }
        return;
      }
      if (cursor.current) { cursor.current.style.left = `${((s.t - a) / (b - a)) * 100}%`; cursor.current.style.display = s.t >= a && s.t <= b ? 'block' : 'none'; }
      if (follow && s.playing && (b - a) < D - 0.01 && (s.t > b - (b - a) * 0.1 || s.t < a)) {
        const w = b - a;
        setView(clampView(s.t - w * 0.2, s.t + w * 0.8));
      }
    };
    upd();
    const un = clock.subscribe(() => { if (!raf) raf = requestAnimationFrame(upd); });
    return () => { un(); cancelAnimationFrame(raf); };
  }, [D, view, follow]); // eslint-disable-line react-hooks/exhaustive-deps

  const timeAtX = (clientX) => {
    const r = track.current.getBoundingClientRect();
    return v0 + ((clientX - r.left) / r.width) * span;
  };
  const onDown = (e) => {
    if (e.button !== 0) return;
    if (lockRef.current) {
      // kursor tetap: drag menggeser pita timeline (seperti menggulung film); klik = loncat ke waktu itu
      const x0 = e.clientX; const t0 = clock.get().t; let moved = false;
      const W = track.current.clientWidth; const sp = viewRef.current[1] - viewRef.current[0];
      const move = (ev) => { if (Math.abs(ev.clientX - x0) > 3) moved = true; if (moved) clock.set({ t: t0 - ((ev.clientX - x0) / W) * sp }); };
      const up = (ev) => { if (!moved) clock.set({ t: timeAtX(ev.clientX) }); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      return;
    }
    clock.set({ t: timeAtX(e.clientX) });
    const move = (ev) => clock.set({ t: timeAtX(ev.clientX) });
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const zoomAt = (factor, center) => {
    const c = center ?? clock.get().t;
    const ns = Math.min(D, Math.max(2, span * factor));
    if (lockRef.current) { setView([c - ns / 2, c + ns / 2]); return; }
    const f = (c - v0) / span;
    setView(clampView(c - f * ns, c - f * ns + ns));
  };
  // listener wheel non-pasif (agar bisa preventDefault)
  useEffect(() => {
    const el = track.current;
    const onWheel = (e) => {
      e.preventDefault();
      const [a, b] = viewRef.current;
      const s = b - a;
      if (lockRef.current) {
        if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { clock.set({ t: clock.get().t + ((e.shiftKey ? e.deltaY : e.deltaX) / el.clientWidth) * s }); return; }
        const ns = Math.min(D, Math.max(2, s * (e.deltaY > 0 ? 1.25 : 0.8)));
        const t = clock.get().t;
        setView([t - ns / 2, t + ns / 2]);
        return;
      }
      if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        const d = ((e.shiftKey ? e.deltaY : e.deltaX) / el.clientWidth) * s;
        setView(clampView(a + d, b + d));
      } else {
        const r = el.getBoundingClientRect();
        const c = a + ((e.clientX - r.left) / r.width) * s;
        const ns = Math.min(D, Math.max(2, s * (e.deltaY > 0 ? 1.25 : 0.8)));
        const f = (c - a) / s;
        setView(clampView(c - f * ns, c - f * ns + ns));
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [D]); // eslint-disable-line react-hooks/exhaustive-deps

  // scrollbar
  const onThumbDown = (e) => {
    e.stopPropagation();
    const startX = e.clientX; const [a0] = view; const W = e.currentTarget.parentElement.clientWidth;
    const move = (ev) => { const d = ((ev.clientX - startX) / W) * D; setView(clampView(a0 + d, a0 + d + span)); };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  // segmen terbang
  const flying = useMemo(() => {
    const out = []; let s = null;
    for (const e of log.events) {
      if (e.kind === 'takeoff') s = e.t;
      if (e.kind === 'landing' && s !== null) { out.push([s, e.t]); s = null; }
    }
    if (s !== null) out.push([s, D]);
    return out;
  }, [log, D]);

  // penanda: event utama berlabel + tick kecil untuk warning/kritis
  const marks = useMemo(() => (log.alerts || []).filter((a) => MARK_KINDS[a.kind] && (a.kind !== 'waypoint' || /Reached/i.test(a.text))), [log]);
  const ticks = useMemo(() => (log.alerts || []).filter((a) => a.level === 'warn' || a.level === 'critical'), [log]);
  const visMarks = marks.filter((m) => m.t >= v0 && m.t <= v1);
  // susun label agar tidak bertumpuk
  const rows = [];
  const placed = visMarks.map((m) => {
    const x = (pos(m.t) / 100) * width;
    // waypoint diberi prioritas rendah: labelnya hanya tampil bila ada tempat
    const w = m.kind === 'waypoint' ? 36 : 74; // perkiraan lebar label (px)
    let row = 0;
    while (row < 2 && rows[row] !== undefined && rows[row] > x - 4) row++; // rows[row] = ujung kanan label terakhir
    if (row >= 2) return { ...m, row: -1 };
    rows[row] = x + w;
    return { ...m, row };
  });

  const step = niceStep(span, width);
  const scale = [];
  for (let s = Math.ceil(v0 / step) * step; s <= v1; s += step) scale.push(s);

  return (
    <footer className="timeline" data-tour="timeline">
      <div className="tl-controls" data-tour="tl-controls">
        <button className="btn" title="Mundur 5 s (←)" onClick={() => clock.set({ t: clock.get().t - 5 })}>⏪</button>
        <button className="btn play" title="Play/Pause (Space)" onClick={() => { const c = clock.get().t; clock.set({ playing: !playing, t: c >= D ? 0 : c }); }}>{playing ? '⏸' : '▶'}</button>
        <button className="btn" title="Maju 5 s (→)" onClick={() => clock.set({ t: clock.get().t + 5 })}>⏩</button>
        <div className="tl-time-box"><span className="hint">TIMELINE</span><span className="tl-time" ref={timeText} /></div>
      </div>
      <div className="tl-body">
        <div className="tl-track" ref={track} onPointerDown={onDown}>
          {log.modes.filter((m) => m.t1 >= v0 && m.t0 <= v1).map((m, i) => (
            <div key={i} className="tl-seg" style={{ left: pct(Math.max(m.t0, v0)), width: `${pos(Math.min(m.t1, v1)) - pos(Math.max(m.t0, v0))}%`, '--c': modeColor(m.name) }}><span>{m.name}</span></div>
          ))}
          {flying.map(([a, b], i) => <div key={i} className="tl-flying" style={{ left: pct(Math.max(a, v0)), width: `${pos(Math.min(b, v1)) - pos(Math.max(a, v0))}%` }} title="Sedang terbang" />)}
          {ticks.filter((a) => a.t >= v0 && a.t <= v1).map((a, i) => <div key={`k${i}`} className="tl-tick" style={{ left: pct(a.t), background: LEVEL_COLOR[a.level] }} title={`${fmtTime(a.t)} · ${a.text}`} />)}
          {placed.map((m, i) => (
            <div key={i} className={`tl-mark ${m.kind}`} style={{ left: pct(m.t), '--c': LEVEL_COLOR[m.level] }}>
              <div className="line" />
              {m.row >= 0 && <div className="lbl" style={{ top: 3 + m.row * 15 }} onPointerDown={(ev) => { ev.stopPropagation(); clock.set({ t: m.t }); }} title={`${fmtTime(m.t)} · ${m.text}`}>{MARK_KINDS[m.kind]}{m.kind === 'waypoint' ? (m.text.match(/#(\d+)/)?.[1] ?? '') : ''}</div>}
            </div>
          ))}
          {v0 < 0 && <div className="tl-void" style={{ left: 0, width: pct(0) }} />}
          {v1 > D && <div className="tl-void" style={{ left: pct(D), right: 0 }} />}
          <div className="tl-cursor" ref={cursor}><i /></div>
        </div>
        <div className="tl-scale">{scale.filter((s) => s >= 0 && s <= D).map((s) => <span key={s} style={{ left: pct(s) }}>{fmtTime(s)}</span>)}</div>
        <div className="tl-scroll" onPointerDown={(e) => { const r = e.currentTarget.getBoundingClientRect(); const c = ((e.clientX - r.left) / r.width) * D; setView(clampView(c - span / 2, c + span / 2)); }}>
          <div className="thumb" style={{ left: `${(Math.max(0, v0) / D) * 100}%`, width: `${((Math.min(D, v1) - Math.max(0, v0)) / D) * 100}%` }} onPointerDown={onThumbDown} />
        </div>
      </div>
      <div className="tl-right" data-tour="tl-right">
        <div className="row" style={{ gap: 4 }}>
          <button className="btn small" title="Zoom in (scroll ke atas di timeline)" onClick={() => zoomAt(0.5)}>＋</button>
          <button className="btn small" title="Zoom out" onClick={() => zoomAt(2)}>－</button>
          <button className="btn small" title="Tampilkan seluruh log" onClick={() => { if (lock) toggleLock(); setView([0, D]); }}>Fit</button>
          <button className={`btn small ${follow ? 'on' : ''}`} title="Timeline ikut bergeser mengikuti kursor saat play" onClick={() => setFollow(!follow)} disabled={lock}>Follow</button>
          <button className={`btn small ${lock ? 'on' : ''}`} title="Kursor diam di tengah, timeline yang bergerak" onClick={toggleLock}>⌖ Lock</button>
        </div>
        <div className="field">SPEED
          <select value={speed} onChange={(e) => clock.set({ speed: +e.target.value })}>
            {SPEEDS.map((s) => <option key={s} value={s}>{s}x</option>)}
          </select>
        </div>
      </div>
    </footer>
  );
}
