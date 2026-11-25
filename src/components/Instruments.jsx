// Instrumen: artificial horizon (attitude indicator) dan tampilan stik RC.
import { useEffect, useRef } from 'react';
import { clock } from '../lib/clock.js';

function useClockDraw(draw, deps) {
  useEffect(() => {
    let raf = 0;
    const run = () => { raf = 0; draw(clock.get().t); };
    run();
    const unsub = clock.subscribe(() => { if (!raf) raf = requestAnimationFrame(run); });
    return () => { unsub(); cancelAnimationFrame(raf); };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}

export function AttitudeIndicator({ log, size = 260 }) {
  const cv = useRef(null);
  useClockDraw((t) => {
    const c = cv.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== size * dpr) { c.width = size * dpr; c.height = size * dpr; }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const roll = log.at('ATT', 'Roll', t) || 0;
    const pitch = log.at('ATT', 'Pitch', t) || 0;
    const desRoll = log.at('ATT', 'DesRoll', t);
    const desPitch = log.at('ATT', 'DesPitch', t);
    const R = size / 2 - 6;
    const cx = size / 2; const cy = size / 2;
    const ppd = R / 45; // piksel per derajat pitch
    g.clearRect(0, 0, size, size);
    g.save();
    g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
    g.translate(cx, cy);
    g.rotate((-roll * Math.PI) / 180);
    g.translate(0, pitch * ppd);
    g.fillStyle = '#4f8fd6'; g.fillRect(-size, -size * 2, size * 2, size * 2);
    g.fillStyle = '#7a4a24'; g.fillRect(-size, 0, size * 2, size * 2);
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(-size, 0); g.lineTo(size, 0); g.stroke();
    g.font = '11px sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 1.5;
    for (let p = -60; p <= 60; p += 5) {
      if (!p) continue;
      const y = -p * ppd;
      const w = p % 10 === 0 ? 34 : 16;
      g.beginPath(); g.moveTo(-w, y); g.lineTo(w, y); g.stroke();
      if (p % 10 === 0) { g.fillText(Math.abs(p), -w - 12, y); g.fillText(Math.abs(p), w + 12, y); }
    }
    // marker setpoint (target) pitch/roll — garis putus kuning
    if (Number.isFinite(desPitch) && Number.isFinite(desRoll)) {
      g.restore(); g.save();
      g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
      g.translate(cx, cy); g.rotate((-roll * Math.PI) / 180); g.rotate((desRoll * Math.PI) / 180);
      g.translate(0, (pitch - desPitch) * ppd);
      g.setLineDash([6, 4]); g.strokeStyle = '#ffd23f'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-60, 0); g.lineTo(60, 0); g.stroke(); g.setLineDash([]);
    }
    g.restore();
    // skala roll
    g.save(); g.translate(cx, cy);
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 2;
    for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
      g.save(); g.rotate((a * Math.PI) / 180);
      g.beginPath(); g.moveTo(0, -R); g.lineTo(0, -R + (a % 30 === 0 ? 14 : 8)); g.stroke();
      g.restore();
    }
    g.save(); g.rotate((-roll * Math.PI) / 180);
    g.fillStyle = '#ff9f1c'; g.beginPath(); g.moveTo(0, -R + 16); g.lineTo(-8, -R + 30); g.lineTo(8, -R + 30); g.closePath(); g.fill();
    g.restore();
    // simbol pesawat tetap
    g.strokeStyle = '#ff9f1c'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-70, 0); g.lineTo(-25, 0); g.lineTo(-25, 10); g.moveTo(70, 0); g.lineTo(25, 0); g.lineTo(25, 10); g.stroke();
    g.fillStyle = '#ff9f1c'; g.beginPath(); g.arc(0, 0, 4, 0, Math.PI * 2); g.fill();
    g.restore();
    g.strokeStyle = '#2a3856'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, R + 2, 0, Math.PI * 2); g.stroke();
  }, [log, size]);
  return <canvas ref={cv} style={{ width: size, height: size, display: 'block', margin: '0 auto' }} />;
}

export function RcSticks({ log }) {
  const cv = useRef(null);
  const W = 268; const H = 120;
  const map = { roll: log.param('RCMAP_ROLL', 1), pitch: log.param('RCMAP_PITCH', 2), thr: log.param('RCMAP_THROTTLE', 3), yaw: log.param('RCMAP_YAW', 4) };
  useClockDraw((t) => {
    const c = cv.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    if (c.width !== W * dpr) { c.width = W * dpr; c.height = H * dpr; }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const ch = (n) => log.last('RCIN', `C${n}`, t) ?? 1500;
    const norm = (v) => Math.max(-1, Math.min(1, (v - 1500) / 500));
    const sticks = [
      { x: norm(ch(map.yaw)), y: norm(ch(map.thr)), cx: W * 0.25, label: 'THR / YAW' },
      { x: norm(ch(map.roll)), y: -norm(ch(map.pitch)), cx: W * 0.75, label: 'PITCH / ROLL' },
    ];
    for (const s of sticks) {
      const r = 44; const cy = 52;
      g.fillStyle = '#0a0f1a'; g.strokeStyle = '#2a3856'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(s.cx, cy, r, 0, Math.PI * 2); g.fill(); g.stroke();
      g.strokeStyle = '#1f2a42'; g.beginPath(); g.moveTo(s.cx - r, cy); g.lineTo(s.cx + r, cy); g.moveTo(s.cx, cy - r); g.lineTo(s.cx, cy + r); g.stroke();
      const px = s.cx + s.x * (r - 8); const py = cy - s.y * (r - 8);
      g.strokeStyle = '#3fa2ff'; g.beginPath(); g.moveTo(s.cx, cy); g.lineTo(px, py); g.stroke();
      const grd = g.createRadialGradient(px - 3, py - 3, 1, px, py, 10);
      grd.addColorStop(0, '#fff'); grd.addColorStop(1, '#9aa6b8');
      g.fillStyle = grd; g.beginPath(); g.arc(px, py, 9, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#5d6a82'; g.font = '10px sans-serif'; g.textAlign = 'center'; g.fillText(s.label, s.cx, H - 6);
    }
  }, [log]);
  return <canvas ref={cv} style={{ width: W, height: H, display: 'block', margin: '0 auto' }} />;
}
