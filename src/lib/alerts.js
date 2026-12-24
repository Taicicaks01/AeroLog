// Mesin notifikasi (alerts): mengubah data log menjadi daftar kejadian bertanda waktu
// untuk banner di Replay 3D, garis penanda di timeline, dan daftar pesan sistem.
//
// level: 'info' | 'success' | 'warn' | 'critical'
// Semua ambang batas diambil dari parameter log bila ada (ARSPD_FBW_MIN, LIM_ROLL_CD, dll.).
import { idxAt } from './logmodel.js';

/**
 * Pindai deret (t, v) dengan kondisi `cond(v, k)`. Hasilkan kejadian saat kondisi mulai benar
 * dan bertahan ≥ minDur detik. Setelah kondisi hilang, alarm baru boleh muncul lagi setelah `rearm` detik.
 */
function scan(t, n, cond, { minDur = 0.5, rearm = 5 } = {}) {
  const out = [];
  let start = null;
  let fired = false;
  let lastEnd = -Infinity;
  let peakK = -1;
  for (let k = 0; k < n; k++) {
    if (cond(k)) {
      if (start === null) { start = k; peakK = k; fired = false; }
      if (!fired && t[k] - t[start] >= minDur && t[start] - lastEnd >= rearm) { out.push({ k: start, peakK }); fired = true; }
    } else if (start !== null) {
      lastEnd = t[k];
      start = null;
    }
  }
  return out;
}

export function buildAlerts(log) {
  const A = [];
  const add = (t, level, text, kind, extra = {}) => A.push({ t, level, text, kind, ...extra });
  const flyingAt = (t) => log.isFlying(t) !== false;
  const isPlane = log.vehicle === 'plane';

  // ---- flight mode ----
  log.modes.forEach((m, i) => add(i === 0 ? Math.max(0, log.types.MODE?.t?.[0] ?? 0) : m.t0, 'info', `Flight mode: ${m.name}`, 'mode', { mode: m.name }));

  // ---- arm / disarm, takeoff / landing ----
  const S = log.types.STAT;
  if (S?.cols.Armed) {
    let prev = null;
    for (let k = 0; k < S.rows; k++) {
      const a = S.cols.Armed[k];
      if (prev !== null && a !== prev) add(S.t[k], a ? 'warn' : 'info', a ? 'Armed' : 'Disarmed', 'arm');
      prev = a;
    }
  }
  for (const e of log.events) {
    if (e.kind === 'takeoff') add(e.t, 'success', e.label || 'Takeoff', 'takeoff');
    if (e.kind === 'landing') add(e.t, 'success', e.label || 'Landing', 'landing');
    if (e.kind === 'err') add(e.t, 'critical', e.label, 'err');
    if (e.kind === 'ev') add(e.t, 'info', e.label, 'ev');
  }

  // ---- puncak: kecepatan & ketinggian ----
  const G = log.type('GPS');
  if (G?.cols.Spd) {
    let i = 0;
    for (let k = 1; k < G.rows; k++) if (G.cols.Spd[k] > G.cols.Spd[i]) i = k;
    add(G.t[i], 'info', `Top speed reached: ${G.cols.Spd[i].toFixed(1)} m/s`, 'topspeed', { marker: 'Top Speed' });
  }
  if (log.path) {
    let i = 0;
    for (let k = 1; k < log.path.rel.length; k++) if (log.path.rel[k] > log.path.rel[i]) i = k;
    add(log.path.t[i], 'info', `Top altitude reached: ${log.path.rel[i].toFixed(1)} m`, 'topalt', { marker: 'Top Alt' });
  }

  // ---- pesan sistem (MSG) ----
  for (const m of log.textMessages()) {
    const tx = m.text;
    let level = 'info';
    let kind = 'msg';
    if (/reached (waypoint|wp)|waypoint.*reached|orbits complete/i.test(tx)) { level = 'success'; kind = 'waypoint'; }
    if (/fail|error|crash|lost|bad|unhealthy|emergency|critical|glitch|EKF.*(variance|fail)/i.test(tx)) level = 'critical';
    else if (/warn|low|check|timeout|disabled/i.test(tx)) level = 'warn';
    add(m.t, level, tx, kind);
  }

  // ---- kondisi kritis (dihitung dari data) ----
  // 1) Stall risk (pesawat fixed-wing): airspeed di bawah ARSPD_FBW_MIN saat terbang & di atas 3 m
  if (isPlane) {
    const src = log.has('ARSP', 'Airspeed') ? ['ARSP', 'Airspeed'] : log.has('CTUN', 'As') ? ['CTUN', 'As'] : null;
    const tTakeoff = log.events.find((e) => e.kind === 'takeoff')?.t;
    const vmin = log.param('ARSPD_FBW_MIN') || log.param('AIRSPEED_MIN') || 9;
    if (src) {
      const T = log.type(src[0]);
      const v = T.cols[src[1]];
      const hits = scan(T.t, T.rows, (k) => {
        const t = T.t[k];
        if (!flyingAt(t)) return false;
        if (tTakeoff !== undefined && t < tTakeoff + 3) return false; // abaikan fase lempar/takeoff
        const p = log.position(t);
        return v[k] < vmin * 0.85 && (!p || p.rel > 5);
      }, { minDur: 0.6, rearm: 6 });
      for (const h of hits) add(T.t[h.k], 'critical', `STALL RISK — airspeed ${v[h.k].toFixed(1)} m/s < min ${vmin} m/s`, 'stall');
    }
  }
  // 2) Bank / pitch berlebih dibanding batas parameter
  const ATT = log.type('ATT');
  if (ATT?.cols.Roll) {
    const lr = (log.param('LIM_ROLL_CD', isPlane ? 4500 : 4500) / 100) + 10;
    const pmax = (log.param('LIM_PITCH_MAX', 2000) / 100) + 10;
    const pmin = (log.param('LIM_PITCH_MIN', -2500) / 100) - 10;
    for (const h of scan(ATT.t, ATT.rows, (k) => flyingAt(ATT.t[k]) && Math.abs(ATT.cols.Roll[k]) > lr, { minDur: 0.3, rearm: 5 }))
      add(ATT.t[h.k], 'warn', `Excessive bank: roll ${ATT.cols.Roll[h.k].toFixed(0)}° (limit ±${(lr - 10).toFixed(0)}°)`, 'bank');
    for (const h of scan(ATT.t, ATT.rows, (k) => flyingAt(ATT.t[k]) && (ATT.cols.Pitch[k] > pmax || ATT.cols.Pitch[k] < pmin), { minDur: 0.3, rearm: 5 }))
      add(ATT.t[h.k], 'warn', `Pitch out of limit: ${ATT.cols.Pitch[h.k].toFixed(0)}°`, 'pitch');
  }
  // 3) Baterai
  const B = log.type('BAT');
  if (B?.cols.Volt) {
    const low = log.param('BATT_LOW_VOLT', 0);
    const crt = log.param('BATT_CRT_VOLT', 0);
    if (low > 0) for (const h of scan(B.t, B.rows, (k) => B.cols.Volt[k] < low, { minDur: 2, rearm: 30 })) add(B.t[h.k], 'warn', `Battery low: ${B.cols.Volt[h.k].toFixed(2)} V`, 'battery');
    if (crt > 0) for (const h of scan(B.t, B.rows, (k) => B.cols.Volt[k] < crt, { minDur: 2, rearm: 30 })) add(B.t[h.k], 'critical', `Battery CRITICAL: ${B.cols.Volt[h.k].toFixed(2)} V`, 'battery');
    if (B.cols.RemPct) {
      const crossed = new Set();
      for (let k = 1; k < B.rows; k++) {
        const prev = B.cols.RemPct[k - 1];
        const cur = B.cols.RemPct[k];
        if (prev <= 0 || cur <= 0) continue;
        for (const lvl of [30, 20, 10]) {
          if (!crossed.has(lvl) && prev > lvl && cur <= lvl) {
            crossed.add(lvl);
            add(B.t[k], lvl <= 10 ? 'critical' : 'warn', `Battery ${lvl}% remaining`, 'battery');
          }
        }
      }
      if (!crossed.size && B.rows > 0 && B.cols.RemPct[0] > 0 && B.cols.RemPct[0] <= 30) {
        const init = B.cols.RemPct[0];
        const lvl = init <= 10 ? 10 : init <= 20 ? 20 : 30;
        add(B.t[0], lvl <= 10 ? 'critical' : 'warn', `Battery ${init.toFixed(0)}% remaining at start`, 'battery');
      }
    }
  }
  // 4) Getaran
  const V = log.type('VIBE');
  if (V?.cols.VibeX) {
    const mx = (k) => Math.max(V.cols.VibeX[k], V.cols.VibeY[k], V.cols.VibeZ[k]);
    for (const h of scan(V.t, V.rows, (k) => mx(k) > 30, { minDur: 0.5, rearm: 10 })) add(V.t[h.k], mx(h.k) > 60 ? 'critical' : 'warn', `High vibration: ${mx(h.k).toFixed(0)} m/s²`, 'vibe');
    if (V.cols.Clip) {
      let prev = V.cols.Clip[0];
      let lastT = -Infinity;
      for (let k = 1; k < V.rows; k++) {
        if (V.cols.Clip[k] > prev && V.t[k] - lastT > 10) { add(V.t[k], 'warn', `Accelerometer clipping (total ${V.cols.Clip[k]})`, 'vibe'); lastT = V.t[k]; }
        prev = V.cols.Clip[k];
      }
    }
  }
  // 5) GPS
  if (G?.cols.NSats) {
    for (const h of scan(G.t, G.rows, (k) => flyingAt(G.t[k]) && (G.cols.NSats[k] < 6 || (G.cols.Status && G.cols.Status[k] < 3)), { minDur: 1, rearm: 15 }))
      add(G.t[h.k], 'critical', `GPS degraded: ${G.cols.NSats[h.k]} sats`, 'gps');
  }
  // 6) Laju turun tinggi di dekat tanah
  if (log.path) {
    const P = log.path;
    for (let k = 5, last = -Infinity; k < P.t.length; k++) {
      const dt = P.t[k] - P.t[k - 5];
      if (dt <= 0) continue;
      const vz = (P.rel[k] - P.rel[k - 5]) / dt;
      if (vz < -8 && P.rel[k] < 20 && flyingAt(P.t[k]) && P.t[k] - last > 8) { add(P.t[k], 'critical', `High sink rate near ground: ${vz.toFixed(1)} m/s at ${P.rel[k].toFixed(0)} m`, 'sink'); last = P.t[k]; }
    }
  }
  return A.sort((a, b) => a.t - b.t);
}

export const LEVEL_COLOR = { info: '#3fa2ff', success: '#2fbf71', warn: '#f5a524', critical: '#ff3b5c' };
export const LEVEL_ICON = { info: 'ℹ', success: '✓', warn: '⚠', critical: '⛔' };

/** Alert yang "aktif" (baru terjadi) pada waktu t — untuk banner. */
export function activeAlerts(alerts, times, t, windowS = 4) {
  const out = [];
  if (!alerts.length || t < times[0]) return out;
  const i = idxAt(times, t);
  for (let k = i; k >= 0 && k > i - 30; k--) {
    const a = alerts[k];
    if (a && a.t <= t && t - a.t < (a.level === 'critical' ? windowS * 1.5 : windowS)) out.push(a);
  }
  return out.slice(0, 4);
}
