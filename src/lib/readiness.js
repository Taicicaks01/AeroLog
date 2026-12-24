// Pemeriksa kesiapan data log untuk analisis sistem kendali roll/pitch (BAB 4):
// apakah log dari firmware (mis. ESP32-S3 FC) berisi data yang cukup dan benar untuk
// menghitung rise time, settling time, overshoot, galat tunak (steady-state error), IAE/ISE/ITAE.
// status: 'ok' | 'warn' | 'fail' | 'info'
import { medianDt, detectSteps } from './analysis.js';

export function checkReadiness(log) {
  const out = [];
  const add = (status, name, detail, why = '') => out.push({ status, name, detail, why });
  const fly = (() => {
    const tk = log.events.find((e) => e.kind === 'takeoff')?.t;
    const ld = [...log.events].reverse().find((e) => e.kind === 'landing')?.t;
    return tk !== undefined ? [tk, ld ?? log.duration] : [0, log.duration];
  })();

  // 1. Integritas file
  add(log.skipped ? 'warn' : 'ok', 'File log utuh (tidak ada byte rusak)', log.skipped ? `${log.skipped} byte tidak terbaca` : `${log.messages} pesan terbaca`,
    'Byte rusak biasanya akibat penulisan SD card terputus (power hilang / buffer tidak di-flush).');

  // 2. Pesan ATT
  const need = ['DesRoll', 'Roll', 'DesPitch', 'Pitch'];
  const T = log.type('ATT');
  const missing = need.filter((c) => !T?.cols[c]);
  add(missing.length ? 'fail' : 'ok', 'Pesan ATT berisi setpoint & aktual roll/pitch', missing.length ? `kolom hilang: ${missing.join(', ')}` : 'ATT.DesRoll, Roll, DesPitch, Pitch ada',
    'Inilah data utama untuk grafik respons dan semua metrik kendali.');
  if (!T || missing.length) return out;

  // 3. Laju sampling
  const hz = 1 / medianDt(T.t);
  add(hz >= 50 ? 'ok' : hz >= 20 ? 'warn' : 'fail', 'Laju logging ATT', `${hz.toFixed(1)} Hz (resolusi waktu ±${(1000 / hz).toFixed(0)} ms)`,
    'Disarankan ≥ 50 Hz agar rise time (~0,2–0,5 s) terukur dengan galat < 10%.');

  // 4. Celah data saat terbang
  let gaps = 0; let maxGap = 0;
  for (let k = 1; k < T.t.length; k++) {
    if (T.t[k] < fly[0] || T.t[k] > fly[1]) continue;
    const d = T.t[k] - T.t[k - 1];
    if (d > 10 / hz && d > 0.1) { gaps++; maxGap = Math.max(maxGap, d); }
  }
  add(gaps ? 'warn' : 'ok', 'Tidak ada celah (dropout) data saat terbang', gaps ? `${gaps} celah, terpanjang ${maxGap.toFixed(2)} s` : 'kontinu',
    'Celah muncul bila task logging kalah prioritas dari task lain di RTOS atau SD card lambat.');

  // 5. Satuan sudut
  let mx = 0;
  for (let k = 0; k < T.rows; k++) mx = Math.max(mx, Math.abs(T.cols.Roll[k]), Math.abs(T.cols.Pitch[k]));
  add(mx > 3.5 ? 'ok' : 'fail', 'Satuan sudut derajat (bukan radian)', `|sudut| maks ${mx.toFixed(1)}`, 'ArduPilot menulis ATT dalam derajat; nilai maks < 3,5 menandakan masih radian.');

  // 6. Arah (tanda) setpoint vs aktual
  for (const [ax, r, y] of [['Roll', 'DesRoll', 'Roll'], ['Pitch', 'DesPitch', 'Pitch']]) {
    let sxy = 0, sxx = 0, syy = 0, n = 0, mr = 0, my = 0;
    const idx = [];
    for (let k = 0; k < T.rows; k++) if (T.t[k] >= fly[0] && T.t[k] <= fly[1]) idx.push(k);
    for (const k of idx) { mr += T.cols[r][k]; my += T.cols[y][k]; }
    mr /= idx.length || 1; my /= idx.length || 1;
    for (const k of idx) { const a = T.cols[r][k] - mr, b = T.cols[y][k] - my; sxy += a * b; sxx += a * a; syy += b * b; n++; }
    const rho = sxx && syy ? sxy / Math.sqrt(sxx * syy) : NaN;
    add(!Number.isFinite(rho) ? 'warn' : rho > 0.5 ? 'ok' : rho > 0 ? 'warn' : 'fail', `Setpoint & aktual ${ax} searah`, Number.isFinite(rho) ? `korelasi ${rho.toFixed(2)}` : 'setpoint konstan',
      'Korelasi negatif = tanda (sign) sumbu di firmware terbalik; rendah = tracking buruk atau setpoint jarang berubah.');
  }

  // 7. Mode terbang
  const modes = [...new Set(log.modes.map((m) => m.name))];
  add(log.types.MODE ? 'ok' : 'warn', 'Pesan MODE tercatat', modes.join(', ') || 'tidak ada', 'Dibutuhkan untuk memisahkan segmen Manual dan FBWA (closed-loop).');
  if (log.types.MODE) add(modes.some((m) => m !== 'MANUAL') ? 'ok' : 'warn', 'Ada segmen mode closed-loop (mis. FBWA)', modes.filter((m) => m !== 'MANUAL').join(', ') || '—', 'Metrik PID hanya bermakna saat kontroler aktif.');

  // 8. Jumlah step untuk statistik
  for (const [ax, r] of [['Roll', 'DesRoll'], ['Pitch', 'DesPitch']]) {
    const st = detectSteps(log.series('ATT', r), { minAmp: 8 }).filter((s) => s.tStep >= fly[0] && s.tStep <= fly[1]);
    add(st.length >= 3 ? 'ok' : st.length ? 'warn' : 'warn', `Step ${ax} terdeteksi otomatis (≥ 3 untuk mean ± SD)`, `${st.length} step`,
      'Bila 0: setpoint dari stik pilot terlalu landai. Lakukan input step yang tegas & ditahan ≥ 1 s, atau pilih jendela manual di tab Step Response (juga untuk skenario recovery dari defleksi awal).');
  }

  // 9. Gain tercatat
  const gains = [...log.params.keys()].filter((p) => /(RLL|PTCH|ROLL|PITCH|PID).*(_P|_I|_D|_FF|KP|KI|KD)$/i.test(p));
  add(gains.length ? 'ok' : 'warn', 'Gain PID tercatat di PARM', gains.length ? gains.slice(0, 6).join(', ') + (gains.length > 6 ? ', …' : '') : 'tidak ditemukan',
    'Dengan gain di dalam log, setiap file otomatis terdokumentasi (gain mana yang dipakai di penerbangan itu).');

  // 10. Opsional
  add(log.has('PIDR', 'P') ? 'ok' : 'info', 'PIDR/PIDP (suku P, I, D) — opsional', log.has('PIDR', 'P') ? 'ada' : 'tidak ada', 'Berguna untuk membahas kontribusi tiap suku PID di BAB 4.');
  add(log.types.RCOU ? 'ok' : 'info', 'RCOU (output servo) — opsional', log.types.RCOU ? 'ada' : 'tidak ada', 'Menunjukkan usaha kendali (control effort) dan saturasi servo.');
  add(log.path ? 'ok' : 'info', 'Posisi GPS/POS — opsional', log.path ? `${log.path.src}` : 'tidak ada', 'Untuk replay 3D/peta; tidak wajib untuk metrik kendali.');
  const statDetail = log.types.STAT
    ? 'ada (STAT.isFlying)'
    : log.flySource === 'estimasi'
      ? `tidak ada → fase terbang diestimasi otomatis (${log.flySegments.map(([a, b]) => `${a.toFixed(1)}–${b.toFixed(1)} s`).join(', ')})`
      : 'tidak ada → seluruh log dianggap terbang';
  add(log.types.STAT ? 'ok' : 'info', 'STAT (takeoff/landing) — opsional', statDetail, 'Memudahkan memotong data hanya saat terbang.');
  return out;
}
