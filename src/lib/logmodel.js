// Model log: membungkus hasil parser menjadi fungsi-fungsi yang mudah dipakai UI.
import { modeName, detectVehicle } from './modes.js';

export const UNIT_LABEL = {
  deg: '°', degheading: '°', deglatitude: '°', deglongitude: '°', degC: '°C', 'rad/s': 'rad/s',
  'm/s/s': 'm/s²', instance: '', us: 'µs', satellites: '', s: 's', 'W.h': 'Wh', '%': '%',
};
export const unitLabel = (u) => (u == null ? '' : UNIT_LABEL[u] ?? u);

/** Cari indeks sampel terakhir dengan t[i] <= time (binary search). */
export function idxAt(t, time) {
  if (!t || t.length === 0) return -1;
  if (time < t[0]) return 0;
  let lo = 0;
  let hi = t.length - 1;
  if (time >= t[hi]) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= time) lo = mid; else hi = mid;
  }
  return lo;
}

/** Interpolasi linear nilai kolom pada waktu tertentu. */
export function lerpAt(t, v, time) {
  const i = idxAt(t, time);
  if (i < 0) return NaN;
  if (i >= t.length - 1 || time <= t[0]) return v[i];
  const a = t[i];
  const b = t[i + 1];
  const f = b > a ? (time - a) / (b - a) : 0;
  return v[i] + (v[i + 1] - v[i]) * Math.min(1, Math.max(0, f));
}

/** Interpolasi sudut (derajat) — menangani wrap 360. */
export function lerpAngleAt(t, v, time) {
  const i = idxAt(t, time);
  if (i < 0) return NaN;
  if (i >= t.length - 1 || time <= t[0]) return v[i];
  const f = (time - t[i]) / (t[i + 1] - t[i] || 1);
  let d = v[i + 1] - v[i];
  if (d > 180) d -= 360; else if (d < -180) d += 360;
  return v[i] + d * Math.min(1, Math.max(0, f));
}

// SERVOn_FUNCTION ArduPilot → peran permukaan kendali
const SERVO_FN = { 4: 'ail', 19: 'elev', 21: 'rudd', 70: 'thr', 77: 'elevonL', 78: 'elevonR', 79: 'vtailL', 80: 'vtailR' };

/**
 * Interpolasi kubik Hermite/Catmull-Rom (non-seragam) — kurva mulus melewati semua sampel, sehingga gerak 3D
 * tidak "patah-patah" walau data log hanya ~10–25 Hz. `angle` = tangani wrap 360°.
 */
export function smoothAt(t, v, time, angle = false) {
  const n = t.length;
  if (!n) return NaN;
  const i = idxAt(t, time);
  if (i <= 0 || i >= n - 2 || time <= t[0]) return angle ? lerpAngleAt(t, v, time) : lerpAt(t, v, time);
  const h = t[i + 1] - t[i] || 1;
  const f = Math.min(1, Math.max(0, (time - t[i]) / h));
  let p0 = v[i - 1], p1 = v[i], p2 = v[i + 1], p3 = v[i + 2];
  if (angle) {
    const un = (a, ref) => { let d = a - ref; while (d > 180) d -= 360; while (d < -180) d += 360; return ref + d; };
    p0 = un(p0, p1); p2 = un(p2, p1); p3 = un(p3, p2);
  }
  // Hermite kubik dengan tangen beda-hingga non-seragam (tahan terhadap jitter waktu sampling)
  const m1 = ((p2 - p0) / (t[i + 1] - t[i - 1] || 1)) * h;
  const m2 = ((p3 - p1) / (t[i + 2] - t[i] || 1)) * h;
  const f2 = f * f, f3 = f2 * f;
  return (2 * f3 - 3 * f2 + 1) * p1 + (f3 - 2 * f2 + f) * m1 + (-2 * f3 + 3 * f2) * p2 + (f3 - f2) * m2;
}

export class FlightLog {
  constructor(parsed, name, id) {
    this.id = id;
    this.name = name;
    this.types = parsed.types;
    this.duration = parsed.duration;
    this.messages = parsed.messages;
    this.skipped = parsed.skipped || 0;
    this.timeOffset = 0; // untuk perbandingan antar-log
    this.vehicle = detectVehicle(this);
    this.params = this.#buildParams();
    this.modes = this.#buildModes();
    this.path = this.#buildPath();
    this.mission = this.#buildMission();
    this.controlSource = this.#buildControls();
    const flyInfo = buildFlightSegments(this);
    this.flySegments = flyInfo.segments;
    this.flySource = flyInfo.source;
    this.events = this.#buildEvents();
    this.tail = [...Array(16)].some((_, n) => [79, 80].includes(this.param(`SERVO${n + 1}_FUNCTION`))) ? 'vtail' : 'ttail';
  }

  /** Nilai kolom dengan interpolasi kubik (untuk animasi 3D). */
  smooth(name, field, time, angle = false) {
    const T = this.type(name);
    if (!T || !T.t || !T.cols[field]) return NaN;
    return smoothAt(T.t, T.cols[field], time, angle);
  }

  smoothPosition(time) {
    const p = this.path;
    if (!p) return null;
    return { lat: smoothAt(p.t, p.lat, time), lng: smoothAt(p.t, p.lng, time), rel: smoothAt(p.t, p.rel, time) };
  }

  // Sumber perintah kendali untuk animasi permukaan kendali & propeller.
  // Prioritas: AETR (perintah aileron/elevator/throttle/rudder ±4500) → RCOU + SERVOn_FUNCTION → RCIN.
  #buildControls() {
    if (this.types.AETR?.cols.Ail) return { kind: 'AETR' };
    const ch = {};
    for (let n = 1; n <= 16; n++) {
      const fn = this.param(`SERVO${n}_FUNCTION`);
      if (fn === undefined) continue;
      const m = { n, min: this.param(`SERVO${n}_MIN`, 1100), trim: this.param(`SERVO${n}_TRIM`, 1500), max: this.param(`SERVO${n}_MAX`, 1900), rev: this.param(`SERVO${n}_REVERSED`, 0) ? -1 : 1 };
      const key = SERVO_FN[fn];
      if (key && !ch[key]) ch[key] = m;
    }
    if (this.types.RCOU && Object.keys(ch).length) return { kind: 'RCOU', ch };
    if (this.types.RCIN) return { kind: 'RCIN' };
    return { kind: 'none' };
  }

  /** Perintah kendali ternormalisasi pada waktu t: ail/elev/rudd ∈ [-1,1] (+ = roll kanan / pitch naik / yaw kanan), thr ∈ [0,1]. */
  controls(t) {
    const c = this.controlSource;
    const clamp = (x, a = -1, b = 1) => (Number.isFinite(x) ? Math.max(a, Math.min(b, x)) : 0);
    if (c.kind === 'AETR') {
      return { ail: clamp(this.at('AETR', 'Ail', t) / 4500), elev: clamp(this.at('AETR', 'Elev', t) / 4500), rudd: clamp(this.at('AETR', 'Rudd', t) / 4500), thr: clamp(this.at('AETR', 'Thr', t) / 100, 0, 1) };
    }
    if (c.kind === 'RCOU') {
      const norm = (m) => {
        if (!m) return 0;
        const pwm = this.at('RCOU', `C${m.n}`, t);
        const d = pwm >= m.trim ? (pwm - m.trim) / (m.max - m.trim || 1) : (pwm - m.trim) / (m.trim - m.min || 1);
        return clamp(d * m.rev);
      };
      const thrM = c.ch.thr;
      const thr = thrM ? clamp((this.at('RCOU', `C${thrM.n}`, t) - thrM.min) / (thrM.max - thrM.min || 1), 0, 1) : clamp(this.at('CTUN', 'ThO', t) / 100, 0, 1);
      let ail = norm(c.ch.ail), elev = norm(c.ch.elev), rudd = norm(c.ch.rudd);
      if (c.ch.vtailL && c.ch.vtailR) { const l = norm(c.ch.vtailL), r = norm(c.ch.vtailR); elev = (l + r) / 2; rudd = (l - r) / 2; }
      if (c.ch.elevonL && c.ch.elevonR) { const l = norm(c.ch.elevonL), r = norm(c.ch.elevonR); elev = (l + r) / 2; ail = (l - r) / 2; }
      return { ail, elev, rudd, thr };
    }
    if (c.kind === 'RCIN') {
      const rc = (p, d) => (this.at('RCIN', `C${this.param(p, d)}`, t) - 1500) / 500;
      return { ail: clamp(rc('RCMAP_ROLL', 1)), elev: clamp(-rc('RCMAP_PITCH', 2)), rudd: clamp(rc('RCMAP_YAW', 4)), thr: clamp((rc('RCMAP_THROTTLE', 3) + 1) / 2, 0, 1) };
    }
    return { ail: 0, elev: 0, rudd: 0, thr: 0 };
  }

  /** Ambil tipe pesan; "IMU" fallback ke "IMU[0]" bila multi-instance. */
  type(name) {
    const T = this.types[name];
    if (T && !T.multiInstance) return T;
    return this.types[`${name}[0]`] ?? T ?? null;
  }

  has(name, field) {
    const T = this.type(name);
    return !!(T && T.t && (!field || T.cols[field]));
  }

  series(name, field) {
    const T = this.type(name);
    if (!T || !T.t || !T.cols[field]) return null;
    return { t: T.t, v: T.cols[field], unit: T.units?.[field] };
  }

  /** Nilai kolom pada waktu `time` (interpolasi linear). */
  at(name, field, time, angle = false) {
    const T = this.type(name);
    if (!T || !T.t || !T.cols[field]) return NaN;
    return angle ? lerpAngleAt(T.t, T.cols[field], time) : lerpAt(T.t, T.cols[field], time);
  }

  /** Nilai sampel terakhir (tanpa interpolasi) — untuk data diskrit. */
  last(name, field, time) {
    const T = this.type(name);
    if (!T || !T.t || !T.cols[field]) return undefined;
    return T.cols[field][idxAt(T.t, time)];
  }

  param(name, def) {
    return this.params.has(name) ? this.params.get(name) : def;
  }

  messageList() {
    return Object.values(this.types)
      .filter((T) => T.hasTime && !T.multiInstance && T.name !== 'FMT')
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  #buildParams() {
    const m = new Map();
    const P = this.types.PARM;
    if (P) for (let k = 0; k < P.rows; k++) m.set(P.cols.Name[k], P.cols.Value[k]);
    return m;
  }

  #buildModes() {
    const M = this.types.MODE;
    const segs = [];
    if (!M) return segs;
    const field = M.cols.ModeNum ? 'ModeNum' : 'Mode';
    for (let k = 0; k < M.rows; k++) {
      const num = M.cols[field][k];
      const t0 = k === 0 ? 0 : M.t[k];
      const t1 = k + 1 < M.rows ? M.t[k + 1] : this.duration;
      if (segs.length && segs[segs.length - 1].num === num) { segs[segs.length - 1].t1 = t1; continue; }
      segs.push({ t0, t1, num, name: modeName(this.vehicle, num) });
    }
    return segs;
  }

  modeAt(time) {
    for (const s of this.modes) if (time >= s.t0 && time < s.t1) return s;
    return this.modes[this.modes.length - 1] ?? { name: '—', num: -1 };
  }

  #buildPath() {
    const src = this.has('POS', 'Lat') ? 'POS' : this.has('GPS', 'Lat') ? 'GPS' : this.has('AHR2', 'Lat') ? 'AHR2' : null;
    if (!src) return null;
    const T = this.type(src);
    const lat = [];
    const lng = [];
    const alt = [];
    const t = [];
    for (let k = 0; k < T.rows; k++) {
      const la = T.cols.Lat[k];
      const lo = T.cols.Lng[k];
      if (!la || !lo || Math.abs(la) > 90) continue; // belum ada fix
      lat.push(la); lng.push(lo); alt.push(T.cols.Alt[k]); t.push(T.t[k]);
    }
    if (!t.length) return null;
    const O = this.types.ORGN;
    let homeAlt = alt[0];
    let home = { lat: lat[0], lng: lng[0] };
    if (O && O.rows) {
      home = { lat: O.cols.Lat[0], lng: O.cols.Lng[0] };
      if (Math.abs(alt[0] - O.cols.Alt[0]) < 50) homeAlt = O.cols.Alt[0];
    }
    let rel;
    if (src === 'POS' && T.cols.RelHomeAlt) {
      rel = [];
      for (let k = 0; k < T.rows; k++) {
        const la = T.cols.Lat[k]; const lo = T.cols.Lng[k];
        if (!la || !lo || Math.abs(la) > 90) continue;
        rel.push(T.cols.RelHomeAlt[k]);
      }
    } else {
      rel = alt.map((a) => a - homeAlt);
    }
    return { src, t: Float64Array.from(t), lat: Float64Array.from(lat), lng: Float64Array.from(lng), alt: Float64Array.from(alt), rel: Float64Array.from(rel), home, homeAlt };
  }

  position(time) {
    const p = this.path;
    if (!p) return null;
    return { lat: lerpAt(p.t, p.lat, time), lng: lerpAt(p.t, p.lng, time), alt: lerpAt(p.t, p.alt, time), rel: lerpAt(p.t, p.rel, time) };
  }

  #buildMission() {
    const C = this.types.CMD;
    if (!C) return [];
    const items = new Map();
    for (let k = 0; k < C.rows; k++) {
      items.set(C.cols.CNum[k], { num: C.cols.CNum[k], cmd: C.cols.CId[k], lat: C.cols.Lat[k], lng: C.cols.Lng[k], alt: C.cols.Alt[k] });
    }
    return [...items.values()].sort((a, b) => a.num - b.num);
  }

  #buildEvents() {
    const ev = [];
    if (this.flySource === 'STAT') {
      const S = this.types.STAT;
      let prev = 0;
      for (let k = 0; k < S.rows; k++) {
        const f = S.cols.isFlying[k];
        if (f !== prev) ev.push({ t: S.t[k], label: f ? 'Takeoff' : 'Landing', kind: f ? 'takeoff' : 'landing' });
        prev = f;
      }
    } else if (this.flySource === 'estimasi') {
      for (const [a, b] of this.flySegments) {
        ev.push({ t: a, label: 'Takeoff (estimasi)', kind: 'takeoff', estimated: true });
        if (b < this.duration - 0.5) ev.push({ t: b, label: 'Landing (estimasi)', kind: 'landing', estimated: true });
      }
    }
    if (this.path) {
      let iMax = 0;
      for (let k = 1; k < this.path.rel.length; k++) if (this.path.rel[k] > this.path.rel[iMax]) iMax = k;
      ev.push({ t: this.path.t[iMax], label: `Top Alt ${this.path.rel[iMax].toFixed(0)} m`, kind: 'stat' });
    }
    const G = this.type('GPS');
    if (G && G.cols.Spd) {
      let iMax = 0;
      for (let k = 1; k < G.rows; k++) if (G.cols.Spd[k] > G.cols.Spd[iMax]) iMax = k;
      ev.push({ t: G.t[iMax], label: `Top Speed ${G.cols.Spd[iMax].toFixed(1)} m/s`, kind: 'stat' });
    }
    const E = this.types.EV;
    if (E) {
      const names = { 10: 'Armed', 11: 'Disarmed', 15: 'Auto Armed', 18: 'Land Complete', 28: 'Not Landed' };
      for (let k = 0; k < E.rows; k++) {
        const id = E.cols.Id[k];
        if (names[id]) ev.push({ t: E.t[k], label: names[id], kind: 'ev' });
      }
    }
    const ERR = this.types.ERR;
    if (ERR) for (let k = 0; k < ERR.rows; k++) ev.push({ t: ERR.t[k], label: `ERR ${ERR.cols.Subsys[k]}/${ERR.cols.ECode[k]}`, kind: 'err' });
    return ev.sort((a, b) => a.t - b.t);
  }

  isArmed(time) {
    const S = this.types.STAT;
    if (S && S.cols.Armed) return !!S.cols.Armed[idxAt(S.t, time)];
    return undefined;
  }

  isFlying(time) {
    const S = this.types.STAT;
    if (S && S.cols.isFlying) return !!S.cols.isFlying[idxAt(S.t, time)];
    if (this.flySource === 'estimasi') return this.flySegments.some(([a, b]) => time >= a && time <= b);
    return undefined;
  }

  /** Titik jangkar waktu untuk auto-align perbandingan antar-log (takeoff → mode non-MANUAL → 0). */
  syncAnchor() {
    const tk = this.events.find((e) => e.kind === 'takeoff');
    if (tk) return { t: tk.t, reason: tk.estimated ? 'Takeoff (estimasi)' : 'Takeoff' };
    const cl = this.modes.find((m, i) => i > 0 && m.name !== 'MANUAL');
    if (cl) return { t: cl.t0, reason: `Mode → ${cl.name}` };
    return { t: 0, reason: 'Awal log' };
  }

  /** Daftar teks MSG */
  textMessages() {
    const M = this.types.MSG;
    if (!M) return [];
    const r = [];
    for (let k = 0; k < M.rows; k++) r.push({ t: M.t[k], text: M.cols.Message[k] });
    return r;
  }
}

/**
 * Deteksi segmen terbang [[t0, t1], ...]:
 * 1) Dari STAT.isFlying bila tersedia (standar ArduPilot).
 * 2) Estimasi otomatis untuk firmware kustom tanpa STAT (mis. ESP32-S3 FC) berdasarkan
 *    kombinasi ketinggian relatif (BARO / POS / GPS), ground/airspeed, dan bukaan throttle.
 */
export function buildFlightSegments(log) {
  const S = log.types?.STAT;
  if (S && S.cols?.isFlying) {
    const segs = [];
    let start = null;
    for (let k = 0; k < S.rows; k++) {
      const f = !!S.cols.isFlying[k];
      if (f && start === null) start = S.t[k];
      else if (!f && start !== null) { segs.push([start, S.t[k]]); start = null; }
    }
    if (start !== null) segs.push([start, log.duration]);
    return { segments: segs, source: 'STAT' };
  }

  const D = log.duration || 0;
  if (D < 3) return { segments: [], source: 'none' };
  const hasBaro = log.has('BARO', 'Alt');
  const hasPath = !!log.path;
  const hasGpsSpd = log.has('GPS', 'Spd');
  const hasArsp = log.has('ARSP', 'Airspeed') || log.has('CTUN', 'As');
  const hasKinematics = hasBaro || hasPath || hasGpsSpd || hasArsp;
  const hasRcouThr = log.has('RCOU', 'C3') || (log.controlSource?.kind === 'RCOU' && !!log.controlSource.ch?.thr);
  const hasThr = hasRcouThr || log.controlSource?.kind === 'AETR' || log.has('CTUN', 'ThO');
  if (!hasKinematics && !hasThr) return { segments: [], source: 'none' };

  // Baseline ketinggian tanah dari 1 detik awal data BARO
  let baroBase = 0;
  if (hasBaro) {
    const B = log.type('BARO');
    const init = [];
    for (let k = 0; k < B.rows && B.t[k] <= B.t[0] + 1.5; k++) if (Number.isFinite(B.cols.Alt[k])) init.push(B.cols.Alt[k]);
    init.sort((a, b) => a - b);
    baroBase = init.length ? init[init.length >> 1] : (B.cols.Alt[0] || 0);
  }

  const dt = 0.25;
  const segs = [];
  let flying = false;
  let candStart = null;
  let lastAir = -Infinity;
  let segStart = 0;

  for (let t = 0; t <= D; t += dt) {
    const altRel = hasPath ? log.position(t)?.rel : hasBaro ? log.at('BARO', 'Alt', t) - baroBase : NaN;
    const spd = hasArsp ? (log.has('ARSP', 'Airspeed') ? log.at('ARSP', 'Airspeed', t) : log.at('CTUN', 'As', t)) : hasGpsSpd ? log.at('GPS', 'Spd', t) : NaN;
    let thr = log.controls ? log.controls(t).thr : 0;
    if (!thr && log.has('RCOU', 'C3')) thr = Math.max(0, (log.at('RCOU', 'C3', t) - 1100) / 800);

    const altAir = Number.isFinite(altRel) && altRel > 3.0;
    const spdAir = Number.isFinite(spd) && spd > 3.5;
    const thrAir = Number.isFinite(thr) && thr > 0.22;
    const airborne = hasKinematics ? (altAir || spdAir || (thrAir && (!Number.isFinite(altRel) || altRel > 1.0))) : thrAir;

    if (!flying) {
      // Untuk takeoff butuh dorongan throttle atau kenaikan nyata ketinggian/kecepatan selama >= 2.0 s
      const launch = hasKinematics ? ((altAir || spdAir) && (thrAir || !hasThr || altRel > 5 || spd > 5)) : thrAir;
      if (launch) {
        if (candStart === null) candStart = t;
        if (t - candStart >= 2.0) { flying = true; segStart = candStart; lastAir = t; candStart = null; }
      } else {
        candStart = null;
      }
    } else {
      if (airborne) lastAir = t;
      else if (t - lastAir >= 3.0) {
        segs.push([segStart, lastAir]);
        flying = false;
      }
    }
  }
  if (flying) segs.push([segStart, D]);
  return { segments: segs, source: segs.length ? 'estimasi' : 'none' };
}
