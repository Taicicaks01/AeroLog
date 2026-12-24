// Validasi menyeluruh AeroLog.
//   npm run validate                -> uji unit saja (tanpa file log)
//   npm run validate -- LOG.BIN     -> + uji parser & metrik terhadap referensi independen
// Referensi Python (opsional, otomatis dipakai bila tersedia): pymavlink + numpy
//   pip install pymavlink numpy
// Hasil ditulis ke VALIDATION_REPORT.md
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import unitResults from './unit.mjs';
import { parseDataflash } from '../../src/lib/dfparser.js';
import { FlightLog } from '../../src/lib/logmodel.js';
import { buildAlerts } from '../../src/lib/alerts.js';
import { detectSteps, stepMetrics, chattering } from '../../src/lib/analysis.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const sections = [];
const all = [];
const section = (title, rows, note = '') => { sections.push({ title, rows, note }); all.push(...rows); };
section('1. Uji unit algoritma (solusi analitik)', unitResults);

function findPython() {
  for (const py of ['python3', 'python', 'py']) {
    try { execFileSync(py, ['-c', 'import pymavlink, numpy'], { stdio: 'ignore' }); return py; } catch { /* lanjut */ }
  }
  return null;
}

const binPath = process.argv[2];
let logInfo = '';
if (binPath) {
  const buf = readFileSync(binPath);
  const t0 = performance.now();
  const parsed = parseDataflash(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const parseMs = performance.now() - t0;
  const L = new FlightLog(parsed, basename(binPath), 1);
  L.alerts = buildAlerts(L);
  logInfo = `File: \`${basename(binPath)}\` (${(buf.length / 1e6).toFixed(2)} MB, ${parsed.messages} pesan, ${Object.keys(parsed.types).length} tipe, durasi ${parsed.duration.toFixed(1)} s, parse ${parseMs.toFixed(0)} ms, firmware: ${L.types.VER?.cols.FWS?.[0] ?? '?'})`;

  // ---- 2. konsistensi internal parser ----
  const rows = [];
  rows.push({ name: 'Tidak ada byte yang dilewati (sinkronisasi header 0xA3 0x95)', ok: parsed.skipped === 0, detail: `${parsed.skipped} byte` });
  let nonMono = [];
  for (const T of Object.values(parsed.types)) {
    if (!T.t || T.instanceOf || T.multiInstance) continue;
    let bad = 0;
    for (let k = 1; k < T.t.length; k++) if (T.t[k] < T.t[k - 1]) bad++;
    if (bad) nonMono.push(`${T.name}(${bad})`);
  }
  rows.push({ name: 'Timestamp TimeUS monoton naik per tipe pesan', ok: nonMono.length === 0, detail: nonMono.join(', ') || 'semua monoton' });
  const M = L.types.MODE;
  rows.push({ name: 'Segmen flight mode = jumlah perubahan MODE', ok: !M || L.modes.length === new Set([...M.cols.ModeNum ?? M.cols.Mode].map((_, i, a) => (i === 0 || a[i] !== a[i - 1] ? i : -1)).filter((x) => x >= 0)).size, detail: L.modes.map((m) => `${m.name}@${m.t0.toFixed(1)}`).join(' → ') });
  rows.push({ name: 'Semua pesan MSG muncul di daftar notifikasi', ok: L.textMessages().every((m) => L.alerts.some((a) => a.t === m.t && a.text === m.text)), detail: `${L.textMessages().length} MSG` });
  section('2. Konsistensi internal parser & model', rows);

  // ---- 3. tanda perintah kendali (untuk animasi permukaan kendali) ----
  const cr = [];
  if (L.has('PIDR', 'Tar') && L.has('PIDP', 'Tar')) {
    let sa = 0, se = 0, n = 0;
    for (let t = 0; t < L.duration; t += 0.05) { const c = L.controls(t); const a = L.at('PIDR', 'Tar', t); const p = L.at('PIDP', 'Tar', t); if (Number.isFinite(a) && Number.isFinite(p)) { sa += c.ail * a; se += c.elev * p; n++; } }
    cr.push({ name: 'Aileron + searah roll-rate target (roll kanan → aileron kanan naik)', ok: sa > 0, detail: `korelasi tanda ${Math.sign(sa)} (${n} titik), sumber ${L.controlSource.kind}` });
    cr.push({ name: 'Elevator + searah pitch-rate target (pitch naik → elevator naik)', ok: se > 0, detail: `korelasi tanda ${Math.sign(se)}` });
    section('3. Arah gerak permukaan kendali (model 3D)', cr);
  }

  const py = findPython();
  if (!py) {
    section('4. Parser vs pymavlink', [], 'DILEWATI: Python + pymavlink + numpy tidak ditemukan (pip install pymavlink numpy).');
  } else {
    const tmp = mkdtempSync(join(tmpdir(), 'aerolog-'));
    // ---- 4. parser vs pymavlink ----
    const refPath = join(tmp, 'ref.json');
    execFileSync(py, [join(HERE, 'ref_pymavlink.py'), binPath, refPath], { stdio: 'ignore' });
    const ref = JSON.parse(readFileSync(refPath, 'utf8'));
    const prow = [];
    let compared = 0, mism = [];
    for (const [name, R] of Object.entries(ref)) {
      const T = parsed.types[name];
      if (!T) { mism.push(`${name}: tidak ada`); continue; }
      if (T.rows !== R.count) mism.push(`${name}: rows ${T.rows} vs ${R.count}`);
      for (const s of R.samples) {
        for (const [c, v] of Object.entries(s.v)) {
          if (v === null || !T.cols[c]) continue;
          const mine = T.cols[c][s.i];
          compared++;
          if (typeof v === 'number') {
            const tol = Math.max(1e-6 * Math.abs(v), 1e-9);
            if (!(Math.abs(mine - v) <= tol)) mism.push(`${name}.${c}[${s.i}]: ${mine} vs ${v}`);
          } else if (String(mine) !== String(v).replace(/\0+$/, '')) mism.push(`${name}.${c}[${s.i}]: "${mine}" vs "${v}"`);
        }
      }
    }
    prow.push({ name: `Jumlah tipe pesan sama (${Object.keys(ref).length} tipe)`, ok: Object.keys(ref).every((n) => parsed.types[n]), detail: '' });
    prow.push({ name: `Jumlah baris & ${compared} nilai sampel identik dengan pymavlink`, ok: mism.length === 0, detail: mism.slice(0, 8).join('; ') || 'tidak ada selisih' });
    section('4. Parser vs pymavlink (referensi resmi ArduPilot)', prow);

    // ---- 5. metrik step vs implementasi numpy independen ----
    const windows = [];
    const mine = [];
    for (const [ax, rf, yf] of [['Roll', 'DesRoll', 'Roll'], ['Pitch', 'DesPitch', 'Pitch']]) {
      const rS = L.series('ATT', rf); const yS = L.series('ATT', yf);
      if (!rS) continue;
      // kanal RCOU untuk uji chattering (C1 = aileron, C2 = elevator bawaan ArduPlane)
      const cS = L.series('RCOU', ax === 'Roll' ? 'C1' : 'C2');
      for (const s of detectSteps(rS, { minAmp: 5 })) {
        // dua definisi lama (tanpa pita minimum, e_ss 20% akhir) + definisi BAB III (pita min 1°, e_ss 1 s)
        for (const cfg of [{ band: 0.02 }, { band: 0.05 }, { band: 0.05, minBand: 1, essWin: 1 }]) {
          const m = stepMetrics(rS, yS, s.tStep, s.tEnd, { ...cfg, pre: 0.3 });
          if (m.error) continue;
          const i0 = Math.max(0, rS.t.findIndex((x) => x >= s.tStep - 2)); const i1 = rS.t.findIndex((x) => x > s.tEnd + 1);
          const sl = (S) => ({ t: Array.from(S.t.subarray(i0, i1 < 0 ? undefined : i1)), v: Array.from(S.v.subarray(i0, i1 < 0 ? undefined : i1)) });
          const a = sl(rS), b = sl(yS);
          const w = { axis: ax, tStep: s.tStep, tEnd: s.tEnd, band: cfg.band, minBand: cfg.minBand ?? 0, essWin: cfg.essWin ?? 0, pre: 0.3, rt: a.t, rv: a.v, yt: b.t, yv: b.v };
          if (cS) {
            const j0 = Math.max(0, cS.t.findIndex((x) => x >= s.tStep - 1)); const j1 = cS.t.findIndex((x) => x > s.tEnd + 1);
            w.ct = Array.from(cS.t.subarray(j0, j1 < 0 ? undefined : j1)); w.cv = Array.from(cS.v.subarray(j0, j1 < 0 ? undefined : j1));
            m.chatter = chattering(cS, [s.tStep, s.tEnd]).sd;
            if (!Number.isFinite(m.chatter)) m.chatter = null;
          }
          windows.push(w);
          mine.push(m);
        }
      }
    }
    const inP = join(tmp, 'win.json'); const outP = join(tmp, 'np.json');
    writeFileSync(inP, JSON.stringify({ windows }));
    execFileSync(py, [join(HERE, 'ref_metrics.py'), inP, outP], { stdio: 'ignore' });
    const np = JSON.parse(readFileSync(outP, 'utf8'));
    const keys = ['riseTime', 'peakTime', 'overshoot', 'settlingTime', 'ess', 'iae', 'ise', 'itae', 'rmse', 'chatter'];
    const mrows = [];
    windows.forEach((w, i) => {
      const diffs = keys.filter((k) => {
        const a = mine[i][k] ?? null, b = np[i][k] ?? null;
        if (a === null || b === null) return (a === null) !== (b === null);
        return Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(b));
      });
      mrows.push({ name: `${w.axis} step t=${w.tStep.toFixed(2)} s, band ±${w.band * 100}%${w.minBand ? `, pita min ${w.minBand}°, e_ss ${w.essWin} s` : ''}`, ok: diffs.length === 0, detail: diffs.length ? `beda: ${diffs.join(', ')}` : `Tr=${mine[i].riseTime?.toFixed(3)} Mp=${mine[i].overshoot.toFixed(2)}% Ts=${mine[i].settlingTime?.toFixed(3) ?? 'n/s'} ess=${mine[i].ess.toFixed(3)} IAE=${mine[i].iae.toFixed(3)}` });
    });
    section('5. Metrik step response vs implementasi numpy independen (data log nyata)', mrows);
  }
}

// ---- laporan ----
const pass = all.filter((r) => r.ok).length;
let md = `# Laporan Validasi AeroLog\n\nDibuat: ${new Date().toISOString()}  \n${logInfo}\n\n**Hasil: ${pass}/${all.length} uji LULUS**\n\n`;
for (const s of sections) {
  md += `## ${s.title}\n\n${s.note ? `${s.note}\n\n` : ''}`;
  if (s.rows.length) md += `| Status | Uji | Detail |\n|---|---|---|\n${s.rows.map((r) => `| ${r.ok ? '✅ PASS' : '❌ FAIL'} | ${r.name} | ${String(r.detail).replace(/\|/g, '/')} |`).join('\n')}\n\n`;
}
writeFileSync('VALIDATION_REPORT.md', md);
for (const s of sections) { console.log(`\n== ${s.title}`); if (s.note) console.log(s.note); for (const r of s.rows) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  ${r.detail}`); }
console.log(`\n${pass}/${all.length} uji lulus → VALIDATION_REPORT.md`);
process.exit(pass === all.length ? 0 : 1);
