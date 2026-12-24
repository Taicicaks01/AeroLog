// Parser ArduPilot DataFlash (.BIN) — ditulis dari nol berdasarkan spesifikasi
// format log ArduPilot (pesan FMT mendeskripsikan setiap tipe pesan lain).
//
// Setiap pesan: 0xA3 0x95 <msgId:uint8> <payload sesuai format>
// Hasil: { types: { NAME: { name, columns, units, t: Float64Array, cols: {field: Float64Array|Array} } }, t0, t1 }

const HEAD1 = 0xa3;
const HEAD2 = 0x95;
const FMT_ID = 128;

// Konversi IEEE 754 binary16 (half-precision float, kode 'g' di ArduPilot 4.5+)
function readFloat16(dv, o) {
  const h = dv.getUint16(o, true);
  const s = (h & 0x8000) ? -1 : 1;
  const e = (h >> 10) & 0x1f;
  const f = h & 0x03ff;
  if (e === 0) return s * Math.pow(2, -14) * (f / 1024);
  if (e === 31) return f ? NaN : s * Infinity;
  return s * Math.pow(2, e - 15) * (1 + f / 1024);
}

// [ukuran byte, pembaca(dv, off) -> nilai, jenis]
const FIELD = {
  a: [64, (dv, o) => { const r = []; for (let i = 0; i < 32; i++) r.push(dv.getInt16(o + i * 2, true)); return r.join(' '); }, 's'],
  b: [1, (dv, o) => dv.getInt8(o)],
  B: [1, (dv, o) => dv.getUint8(o)],
  M: [1, (dv, o) => dv.getUint8(o)],
  h: [2, (dv, o) => dv.getInt16(o, true)],
  H: [2, (dv, o) => dv.getUint16(o, true)],
  i: [4, (dv, o) => dv.getInt32(o, true)],
  I: [4, (dv, o) => dv.getUint32(o, true)],
  f: [4, (dv, o) => dv.getFloat32(o, true)],
  g: [2, readFloat16],
  d: [8, (dv, o) => dv.getFloat64(o, true)],
  c: [2, (dv, o) => dv.getInt16(o, true) / 100],
  C: [2, (dv, o) => dv.getUint16(o, true) / 100],
  e: [4, (dv, o) => dv.getInt32(o, true) / 100],
  E: [4, (dv, o) => dv.getUint32(o, true) / 100],
  L: [4, (dv, o) => dv.getInt32(o, true) * 1e-7],
  q: [8, (dv, o) => Number(dv.getBigInt64(o, true))],
  Q: [8, (dv, o) => Number(dv.getBigUint64(o, true))],
  n: [4, null, 's'],
  N: [16, null, 's'],
  Z: [64, null, 's'],
};

const decoder = new TextDecoder('latin1');
function readStr(u8, off, len) {
  let end = off;
  const lim = off + len;
  while (end < lim && u8[end] !== 0) end++;
  return decoder.decode(u8.subarray(off, end));
}

function compileFormat(id, name, format, columns, length) {
  if (!Number.isInteger(length) || length < 3) return null;
  const fields = [];
  let off = 3;
  for (let i = 0; i < format.length; i++) {
    const ch = format[i];
    const spec = FIELD[ch];
    if (!spec) return null; // format tidak dikenal
    fields.push({ name: columns[i] || `F${i}`, ch, off, size: spec[0], read: spec[1], str: spec[2] === 's' });
    off += spec[0];
  }
  if (off > length) return null; // paket FMT korup (payload melebihi panjang pesan)
  return { id, name, length, fields, columns: fields.map((f) => f.name), rows: 0, store: null };
}

/**
 * Parse buffer .BIN.
 * @param {ArrayBuffer} buf
 * @param {(p:number)=>void} [onProgress]
 */
export function parseDataflash(buf, onProgress) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  const n = u8.length;
  const fmts = new Map();
  fmts.set(FMT_ID, compileFormat(FMT_ID, 'FMT', 'BBnNZ', ['Type', 'Length', 'Name', 'Format', 'Columns'], 89));

  // ---- Pass 1: kumpulkan FMT & hitung jumlah baris per tipe ----
  const offsets = []; // [offset, id] pasangan, disimpan datar
  let i = 0;
  let skipped = 0;
  while (i < n - 3) {
    if (u8[i] !== HEAD1 || u8[i + 1] !== HEAD2) { i++; skipped++; continue; }
    const id = u8[i + 2];
    const f = fmts.get(id);
    if (!f) { i++; skipped++; continue; }
    if (i + f.length > n) break;
    if (id === FMT_ID) {
      const type = u8[i + 3];
      const length = u8[i + 4];
      const name = readStr(u8, i + 5, 4);
      const format = readStr(u8, i + 9, 16);
      const cols = readStr(u8, i + 25, 64).split(',');
      if (type !== FMT_ID) {
        const c = compileFormat(type, name, format, cols, length);
        if (c) fmts.set(type, c);
      }
    }
    offsets.push(i, id);
    f.rows++;
    i += f.length;
  }

  // ---- Alokasi kolom ----
  for (const f of fmts.values()) {
    if (!f.rows) continue;
    f.store = {};
    for (const fl of f.fields) f.store[fl.name] = fl.str ? new Array(f.rows) : new Float64Array(f.rows);
    f.k = 0;
  }

  // ---- Pass 2: decode ----
  const total = offsets.length / 2;
  const step = Math.max(1, Math.floor(total / 50));
  for (let m = 0; m < total; m++) {
    const off = offsets[2 * m];
    const f = fmts.get(offsets[2 * m + 1]);
    const k = f.k++;
    for (const fl of f.fields) {
      const o = off + fl.off;
      if (fl.read) f.store[fl.name][k] = fl.read(dv, o);
      else f.store[fl.name][k] = readStr(u8, o, fl.size);
    }
    if (onProgress && m % step === 0) onProgress(m / total);
  }

  // ---- Unit dari FMTU/UNIT/MULT (opsional) ----
  const unitMap = {};
  const multMap = {};
  const U = [...fmts.values()].find((f) => f.name === 'UNIT');
  if (U?.store) for (let k = 0; k < U.rows; k++) unitMap[String.fromCharCode(U.store.Id[k])] = U.store.Label[k];
  const ML = [...fmts.values()].find((f) => f.name === 'MULT');
  if (ML?.store) for (let k = 0; k < ML.rows; k++) multMap[String.fromCharCode(ML.store.Id[k])] = ML.store.Mult[k];
  const unitsByType = {};
  const multsByType = {};
  const FU = [...fmts.values()].find((f) => f.name === 'FMTU');
  if (FU?.store) for (let k = 0; k < FU.rows; k++) { unitsByType[FU.store.FmtType[k]] = FU.store.UnitIds[k]; multsByType[FU.store.FmtType[k]] = FU.store.MultIds[k]; }
  // Prefiks dari multiplier FMTU — hanya untuk kolom yang belum diskalakan oleh tipe formatnya (c/C/e/E/L)
  const PREFIX = [[1e-3, 'm'], [1e-6, 'µ'], [1e3, 'k']];
  const prefixOf = (m) => PREFIX.find(([v]) => Math.abs(m - v) / v < 1e-4)?.[1];

  // ---- Bangun hasil ----
  let t0 = Infinity;
  let t1 = -Infinity;
  const types = {};
  for (const f of fmts.values()) {
    if (!f.store || f.rows === 0) continue;
    const cols = f.store;
    const tus = cols.TimeUS;
    const unitIds = unitsByType[f.id];
    const units = {};
    const multIds = multsByType[f.id];
    if (unitIds) f.columns.forEach((c, idx) => {
      let u = unitMap[unitIds[idx]];
      if (!u) return;
      const mult = multIds ? multMap[multIds[idx]] : undefined;
      const ch = f.fields[idx]?.ch;
      const pre = mult ? prefixOf(mult) : undefined;
      if (pre && !'cCeELn'.includes(ch) && c !== 'TimeUS') u = pre + u;
      units[c] = u;
    });
    if (tus) {
      for (let k = 0; k < tus.length; k++) {
        const v = tus[k];
        if (v > 0 && v < t0) t0 = v;
        if (v > t1) t1 = v;
      }
    }
    types[f.name] = { name: f.name, id: f.id, columns: f.columns, units, rows: f.rows, cols, hasTime: !!tus };
  }
  if (!isFinite(t0)) { t0 = 0; t1 = 0; }
  for (const T of Object.values(types)) {
    if (!T.hasTime) continue;
    const tus = T.cols.TimeUS;
    const t = new Float64Array(tus.length);
    for (let k = 0; k < tus.length; k++) t[k] = tus[k] > 0 ? Math.max(0, (tus[k] - t0) / 1e6) : 0;
    T.t = t;
  }
  splitInstances(types);
  return { types, t0, duration: (t1 - t0) / 1e6, skipped, messages: total };
}

// Pesan multi-instance (IMU, BARO, GPS, BAT, XKF*) dipisah jadi TYPE[0], TYPE[1], …
const INSTANCE_COLS = ['I', 'Instance', 'C', 'IMU', 'Inst'];
function splitInstances(types) {
  for (const name of Object.keys(types)) {
    const T = types[name];
    if (!T.hasTime) continue;
    const instCol = T.columns[1];
    if (!INSTANCE_COLS.includes(instCol)) continue;
    const inst = T.cols[instCol];
    const uniq = [...new Set(inst)];
    if (uniq.length <= 1) continue;
    for (const u of uniq) {
      const idx = [];
      for (let k = 0; k < inst.length; k++) if (inst[k] === u) idx.push(k);
      const cols = {};
      for (const c of T.columns) {
        const src = T.cols[c];
        const dst = src instanceof Float64Array ? new Float64Array(idx.length) : new Array(idx.length);
        for (let j = 0; j < idx.length; j++) dst[j] = src[idx[j]];
        cols[c] = dst;
      }
      const t = new Float64Array(idx.length);
      for (let j = 0; j < idx.length; j++) t[j] = T.t[idx[j]];
      types[`${name}[${u}]`] = { ...T, name: `${name}[${u}]`, rows: idx.length, cols, t, instanceOf: name };
    }
    T.multiInstance = true;
  }
}
