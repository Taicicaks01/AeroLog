// Model 3D pesawat fixed-wing (glTF 2.0) yang dibangkitkan secara prosedural di JavaScript.
//
//  • Fuselage: loft penampang superelips (bukan kotak), spinner kerucut, kanopi, boom silinder.
//  • Sayap & ekor: penampang airfoil sungguhan (sayap ~Clark Y / NACA 4412, ekor NACA 0009),
//    planform tapered dengan trailing edge lurus → garis engsel (hinge line) lurus.
//  • Node terpisah yang dianimasikan dari log: prop, propdisc, aileron_l/r, elevator, rudder,
//    ruddervator_l/r (V-tail). Setiap node berpusat tepat di garis engselnya.
//  • Normal dihaluskan (smooth shading) agar permukaan tampak mulus.
//
// Sumbu badan saat membangun geometri: x = depan, y = atas, z = kanan (meter, bentang 1.0 m).
// Dikonversi ke konvensi glTF 2.0 (depan = +Z, atas = +Y, kiri = +X) yang dipakai Cesium.
// Di frame glTF: rotasi positif terhadap +X = trailing edge NAIK; terhadap +Y = trailing edge ke KANAN.

const toG = ([x, y, z]) => [-z, y, x];

// ---------------- warna (kontras tinggi terhadap citra satelit) ----------------
const C = {
  body: [1.0, 0.16, 0.56, 1],      // hot pink
  wing: [0.98, 0.98, 1.0, 1],      // putih
  surf: [0.0, 0.86, 1.0, 1],       // cyan neon — aileron/elevator/rudder/ruddervator
  tip: [1.0, 0.16, 0.56, 1],       // ujung sayap pink
  canopy: [0.08, 0.1, 0.18, 1],    // kanopi gelap (penanda arah depan/atas)
  boom: [0.32, 0.34, 0.4, 1],
  spinner: [0.98, 0.98, 1.0, 1],
  prop: [0.06, 0.06, 0.08, 1],
  blur: [1.0, 1.0, 1.0, 0.18],
};
const GLOW = 0.32; // emissive = warna × faktor ini, agar tetap terang di sisi yang tidak terkena cahaya

// ---------------- airfoil ----------------
// NACA 4 digit: m = camber maks, p = posisi camber, t = tebal relatif. x ∈ [0,1].
function naca(m, p, t) {
  const yt = (x) => 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
  const yc = (x) => (m === 0 ? 0 : x < p ? (m / (p * p)) * (2 * p * x - x * x) : (m / ((1 - p) ** 2)) * (1 - 2 * p + 2 * p * x - x * x));
  return { up: (x) => yc(x) + yt(x), lo: (x) => yc(x) - yt(x) };
}
const WING_AF = naca(0.04, 0.35, 0.117); // pendekatan Clark Y
const TAIL_AF = naca(0, 0, 0.09);        // NACA 0009

/** Penampang tertutup (loop) potongan chord u∈[a,b]: [ [u, sisi ±] ] → titik 2D (s = posisi chord, n = tebal). */
function sectionLoop(af, a, b, n = 14) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const u = a + (b - a) * (0.5 - 0.5 * Math.cos((Math.PI * i) / n)); pts.push([u, af.up(u)]); }
  for (let i = n - 1; i >= 1; i--) { const u = a + (b - a) * (0.5 - 0.5 * Math.cos((Math.PI * i) / n)); pts.push([u, af.lo(u)]); }
  return pts;
}

// ---------------- pembangun mesh ----------------
class Mesh {
  constructor() { this.pos = []; this.idx = []; }
  v(p) { this.pos.push(...p); return this.pos.length / 3 - 1; }
  tri(a, b, c) { this.idx.push(a, b, c); }
  /** Loft: rings = array cincin titik 3D (jumlah titik sama). closed = cincin tertutup. caps = tutup ujung. */
  loft(rings, { closed = true, capStart = true, capEnd = true } = {}) {
    const n = rings[0].length;
    const i0 = this.idx.length;
    const base = rings.map((r) => r.map((p) => this.v(p)));
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let j = 0; j < (closed ? n : n - 1); j++) {
        const a = base[i][j], b = base[i][(j + 1) % n], c = base[i + 1][(j + 1) % n], d = base[i + 1][j];
        this.tri(a, b, c); this.tri(a, c, d);
      }
    }
    const cap = (ring, flip) => {
      const cx = ring.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n, s[2] + p[2] / n], [0, 0, 0]);
      const c = this.v(cx);
      const ids = ring.map((p) => this.v(p)); // vertex terpisah → tepi tajam di tutup
      for (let j = 0; j < n; j++) { if (flip) this.tri(c, ids[(j + 1) % n], ids[j]); else this.tri(c, ids[j], ids[(j + 1) % n]); }
    };
    // tutup awal & akhir harus berlawanan arah agar konsisten dengan dinding loft
    if (capStart) cap(rings[0], true);
    if (capEnd) cap(rings[rings.length - 1], false);
    // Pastikan normal menghadap KELUAR: volume bertanda (signed volume) benda tertutup harus positif.
    // Bila negatif (urutan titik terbalik akibat pencerminan sumbu), balik winding semua segitiga loft ini.
    const P = this.pos;
    let vol = 0;
    for (let k = i0; k < this.idx.length; k += 3) {
      const a = this.idx[k] * 3, b = this.idx[k + 1] * 3, c = this.idx[k + 2] * 3;
      vol += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
    }
    if (vol < 0) for (let k = i0; k < this.idx.length; k += 3) { const t = this.idx[k + 1]; this.idx[k + 1] = this.idx[k + 2]; this.idx[k + 2] = t; }
    return this;
  }
  /** Normal halus: rata-rata normal segitiga yang berbagi vertex. */
  normals() {
    const N = new Float32Array(this.pos.length);
    const P = this.pos;
    for (let k = 0; k < this.idx.length; k += 3) {
      const [a, b, c] = [this.idx[k] * 3, this.idx[k + 1] * 3, this.idx[k + 2] * 3];
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const i of [a, b, c]) { N[i] += nx; N[i + 1] += ny; N[i + 2] += nz; }
    }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    return N;
  }
}

/** Mesh baru dengan titik dikurangi `origin` (agar berpusat di engsel node). */
const shifted = (rings, o) => rings.map((r) => r.map((p) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]]));

/**
 * Panel aerodinamis tapered (sayap/stabilizer/sirip) dengan trailing edge lurus di x = xTE
 * (leading edge di depannya: x = xTE + chord).
 * stations: posisi sepanjang bentang; chordAt(s); place(xChord, thick, s) → titik 3D.
 * cut(s) → [a,b] fraksi chord yang diambil pada stasiun s.
 */
function panel({ af, stations, chordAt, xTE, place, cut, n = 12 }) {
  return stations.map((s) => {
    const c = chordAt(s);
    const [a, b] = cut(s, c);
    return sectionLoop(af, a, b, n).map(([u, y]) => place(xTE + c * (1 - u), c * y, s));
  });
}
const lin = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));

// ---------------- geometri pesawat ----------------
function geometry(tail) {
  const parts = []; // { node, color, rings | mesh-builder }
  const add = (node, color, rings, opt) => parts.push({ node, color, rings, opt });

  // Fuselage pod: loft superelips dari ekor pod ke hidung
  const fus = [[-0.27, 0.012, 0.012], [-0.2, 0.03, 0.032], [-0.06, 0.05, 0.056], [0.12, 0.06, 0.068], [0.3, 0.06, 0.066], [0.42, 0.052, 0.056], [0.49, 0.038, 0.04], [0.505, 0.034, 0.035]];
  const ring = (x, w, h, n = 24, yOff = 0) => Array.from({ length: n }, (_, j) => {
    const t = (2 * Math.PI * j) / n; const e = 2 / 2.6;
    const c = Math.cos(t), s = Math.sin(t);
    return [x, yOff + h * Math.sign(s) * Math.abs(s) ** e, w * Math.sign(c) * Math.abs(c) ** e];
  });
  add('body', C.body, fus.map(([x, w, h]) => ring(x, w, h)));
  // kanopi (penanda depan & atas)
  add('body', C.canopy, [[0.16, 0.001, 0.001], [0.22, 0.03, 0.018], [0.31, 0.034, 0.022], [0.38, 0.026, 0.016], [0.42, 0.001, 0.001]].map(([x, w, h]) => ring(x, w, h, 16, 0.058)));
  // boom aluminium
  add('body', C.boom, lin(-0.25, -0.69, 2).map((x) => ring(x, 0.012, 0.012, 14)));
  // spinner
  add('body', C.spinner, [[0.5, 0.034], [0.53, 0.03], [0.555, 0.02], [0.57, 0.008], [0.575, 0.001]].map(([x, r]) => ring(x, r, r, 18)));

  // ---- sayap (high wing di atas pod), TE lurus di x = -0.03; LE di depan (x = xTE + chord) ----
  const W = { xTE: -0.03, y0: 0.068, cRoot: 0.21, cTip: 0.16, half: 0.5, ailC: 0.045, ail0: 0.18, ail1: 0.46, gap: 0.004 };
  const chordW = (z) => W.cRoot + (W.cTip - W.cRoot) * (Math.abs(z) / W.half);
  const placeW = (x, y, z) => [x, W.y0 + y, z];
  const hingeFrac = (c) => 1 - W.ailC / c;
  const wingSt = [...lin(-W.half, W.half, 21)];
  add('body', C.wing, panel({ af: WING_AF, stations: wingSt, chordAt: chordW, xTE: W.xTE, place: placeW, cut: (s, c) => [0, hingeFrac(c)] }));
  // bagian trailing edge yang tetap: tengah & ujung
  for (const [z0, z1] of [[-W.ail0, W.ail0], [W.ail1, W.half], [-W.half, -W.ail1]]) {
    add('body', z0 === -W.ail0 ? C.wing : C.tip,
      panel({ af: WING_AF, stations: lin(z0, z1, 4), chordAt: chordW, xTE: W.xTE, place: placeW, cut: (s, c) => [hingeFrac(c), 1] }));
  }
  // ujung sayap pink (winglet kecil penanda)
  for (const side of [-1, 1]) add('body', C.tip, panel({ af: WING_AF, stations: [side * (W.half - 0.025), side * W.half], chordAt: chordW, xTE: W.xTE, place: (x, y, z) => [x, W.y0 + y * 1.15, z], cut: (s, c) => [0, hingeFrac(c)] }));
  // aileron: node berpusat di engsel (x = xTE + ailC, y = y0); permukaan berada di belakang engsel
  const hingeW = [W.xTE + W.ailC, W.y0, 0];
  for (const side of [-1, 1]) {
    const z0 = side * (W.ail0 + W.gap), z1 = side * (W.ail1 - W.gap);
    const o = [hingeW[0], hingeW[1], (z0 + z1) / 2];
    add(side > 0 ? 'aileron_r' : 'aileron_l', C.surf, shifted(panel({ af: WING_AF, stations: lin(Math.min(z0, z1), Math.max(z0, z1), 5), chordAt: chordW, xTE: W.xTE, place: placeW, cut: (s, c) => [hingeFrac(c) + W.gap / c, 1] }), o), { origin: o });
  }

  // ---- ekor ----
  const xTEt = -0.7;
  if (tail === 'vtail') {
    const dih = (35 * Math.PI) / 180;
    const V = { cRoot: 0.12, cTip: 0.085, span: 0.22, rvC: 0.042, y: 0.01 };
    const chordV = (s) => V.cRoot + (V.cTip - V.cRoot) * (Math.abs(s) / V.span);
    for (const side of [-1, 1]) {
      const sfx = side > 0 ? 'r' : 'l';
      const o = [xTEt + V.rvC, V.y, 0];
      const q = [0, 0, Math.sin((-side * dih) / 2), Math.cos((-side * dih) / 2)]; // panel kanan di -X glTF → sudut negatif agar naik
      const placeV = (x, y, s) => [x, V.y + y, s];
      const st = lin(side * 0.01, side * V.span, 6).sort((a, b) => a - b);
      add(`vtail_${sfx}_base`, C.wing, shifted(panel({ af: TAIL_AF, stations: st, chordAt: chordV, xTE: xTEt, place: placeV, cut: (s, c) => [0, 1 - V.rvC / c] }), o), { origin: o, rotation: q });
      add(`ruddervator_${sfx}`, C.surf, shifted(panel({ af: TAIL_AF, stations: st.map((s) => s * 0.98), chordAt: chordV, xTE: xTEt, place: placeV, cut: (s, c) => [1 - V.rvC / c + 0.004 / c, 1] }), o), { origin: [0, 0, 0], parent: `vtail_${sfx}_base` });
    }
  } else {
    // sirip vertikal: penampang NACA0009 di bidang x–z, diekstrusi sepanjang y
    const F = { cBot: 0.14, cTop: 0.1, y0: 0.005, y1: 0.2, rC: 0.045 };
    const chordF = (y) => F.cBot + (F.cTop - F.cBot) * ((y - F.y0) / (F.y1 - F.y0));
    const placeF = (x, t, y) => [x, y, t];
    add('body', C.body, panel({ af: TAIL_AF, stations: lin(F.y0, F.y1, 5), chordAt: chordF, xTE: xTEt, place: placeF, cut: (s, c) => [0, 1 - F.rC / c] }));
    const oR = [xTEt + F.rC, (F.y0 + F.y1) / 2, 0];
    add('rudder', C.surf, shifted(panel({ af: TAIL_AF, stations: lin(F.y0 + 0.01, F.y1 - 0.012, 5), chordAt: chordF, xTE: xTEt, place: placeF, cut: (s, c) => [1 - F.rC / c + 0.004 / c, 1] }), oR), { origin: oR });
    // stabilizer horizontal di puncak sirip (T-tail)
    const S = { cRoot: 0.11, cTip: 0.08, half: 0.19, eC: 0.04, y: 0.205 };
    const chordS = (z) => S.cRoot + (S.cTip - S.cRoot) * (Math.abs(z) / S.half);
    const placeS = (x, y, z) => [x, S.y + y, z];
    add('body', C.wing, panel({ af: TAIL_AF, stations: lin(-S.half, S.half, 9), chordAt: chordS, xTE: xTEt, place: placeS, cut: (s, c) => [0, 1 - S.eC / c] }));
    const oE = [xTEt + S.eC, S.y, 0];
    add('elevator', C.surf, shifted(panel({ af: TAIL_AF, stations: lin(-S.half + 0.004, S.half - 0.004, 9), chordAt: chordS, xTE: xTEt, place: placeS, cut: (s, c) => [1 - S.eC / c + 0.004 / c, 1] }), oE), { origin: oE });
  }

  // ---- propeller 9 inci (2 bilah, sedikit pitch) + cakram blur ----
  const oP = [0.56, 0, 0];
  const blade = (dir) => lin(0.014, 0.114, 8).map((r) => {
    const ch = 0.024 - 0.012 * (r / 0.114) ** 1.5; const th = 0.0035; const pitch = 0.55 - 2.2 * r;
    return Array.from({ length: 10 }, (_, j) => {
      const t = (2 * Math.PI * j) / 10; const cz = (ch / 2) * Math.cos(t); const cx = (th / 2) * Math.sin(t);
      return [cx * Math.cos(pitch) - cz * Math.sin(pitch) * 0.6, dir * r, cz * Math.cos(pitch) + cx * Math.sin(pitch)];
    });
  });
  add('prop', C.prop, blade(1), { origin: [0, 0, 0], translate: oP });
  add('prop', C.prop, blade(-1), { origin: [0, 0, 0], translate: oP });
  add('propdisc', C.blur, [Array.from({ length: 40 }, (_, j) => [0, Math.cos((2 * Math.PI * j) / 40) * 0.114, Math.sin((2 * Math.PI * j) / 40) * 0.114]), Array.from({ length: 40 }, (_, j) => [0.001, Math.cos((2 * Math.PI * j) / 40) * 0.114, Math.sin((2 * Math.PI * j) / 40) * 0.114])], { origin: [0, 0, 0], translate: [0.565, 0, 0] });
  return parts;
}

// ---------------- glTF ----------------
export function buildPlaneGltf(tail = 'ttail') {
  const parts = geometry(tail);
  const materials = [];
  const matIndex = (color) => {
    const key = color.join();
    let i = materials.findIndex((m) => m._k === key);
    if (i < 0) {
      i = materials.length;
      materials.push({ _k: key, pbrMetallicRoughness: { baseColorFactor: color, metallicFactor: 0.0, roughnessFactor: color[3] < 1 ? 0.9 : 0.42 }, emissiveFactor: color.slice(0, 3).map((c) => c * GLOW), alphaMode: color[3] < 1 ? 'BLEND' : 'OPAQUE', doubleSided: color[3] < 1 });
    }
    return i;
  };
  const chunks = [];
  let byteLen = 0;
  const bufferViews = [];
  const accessors = [];
  const addView = (arr, target) => {
    const pad = (4 - (byteLen % 4)) % 4;
    if (pad) { chunks.push(new Uint8Array(pad)); byteLen += pad; }
    bufferViews.push({ buffer: 0, byteOffset: byteLen, byteLength: arr.byteLength, target });
    chunks.push(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength));
    byteLen += arr.byteLength;
    return bufferViews.length - 1;
  };

  // kelompokkan part per node, lalu per warna → primitive
  const nodeDefs = new Map();
  for (const p of parts) {
    if (!nodeDefs.has(p.node)) nodeDefs.set(p.node, { name: p.node, origin: p.opt?.origin ?? [0, 0, 0], translate: p.opt?.translate, rotation: p.opt?.rotation, parent: p.opt?.parent, byColor: new Map() });
    const nd = nodeDefs.get(p.node);
    const key = p.color.join();
    if (!nd.byColor.has(key)) nd.byColor.set(key, { color: p.color, mesh: new Mesh() });
    const m = nd.byColor.get(key).mesh;
    m.loft(p.rings, { closed: true, capStart: true, capEnd: true });
  }
  const meshes = [];
  const gNodes = [];
  const nodeIndex = new Map();
  for (const nd of nodeDefs.values()) {
    const prims = [];
    for (const { color, mesh } of nd.byColor.values()) {
      const P = new Float32Array(mesh.pos.length);
      for (let i = 0; i < mesh.pos.length; i += 3) { const g = toG([mesh.pos[i], mesh.pos[i + 1], mesh.pos[i + 2]]); P[i] = g[0]; P[i + 1] = g[1]; P[i + 2] = g[2]; }
      const N0 = mesh.normals();
      const N = new Float32Array(N0.length);
      for (let i = 0; i < N0.length; i += 3) { const g = toG([N0[i], N0[i + 1], N0[i + 2]]); N[i] = g[0]; N[i + 1] = g[1]; N[i + 2] = g[2]; }
      const I = P.length / 3 > 65535 ? new Uint32Array(mesh.idx) : new Uint16Array(mesh.idx);
      const min = [Infinity, Infinity, Infinity]; const max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < P.length; i += 3) for (let a = 0; a < 3; a++) { min[a] = Math.min(min[a], P[i + a]); max[a] = Math.max(max[a], P[i + a]); }
      accessors.push({ bufferView: addView(P, 34962), componentType: 5126, count: P.length / 3, type: 'VEC3', min, max });
      const aP = accessors.length - 1;
      accessors.push({ bufferView: addView(N, 34962), componentType: 5126, count: N.length / 3, type: 'VEC3' });
      const aN = accessors.length - 1;
      accessors.push({ bufferView: addView(I, 34963), componentType: I instanceof Uint32Array ? 5125 : 5123, count: I.length, type: 'SCALAR' });
      prims.push({ attributes: { POSITION: aP, NORMAL: aN }, indices: accessors.length - 1, material: matIndex(color) });
    }
    meshes.push({ primitives: prims });
    const t = nd.translate ?? nd.origin;
    const node = { name: nd.name, mesh: meshes.length - 1 };
    if (t.some((x) => x !== 0)) node.translation = toG(t);
    if (nd.rotation) node.rotation = nd.rotation;
    nodeIndex.set(nd.name, gNodes.length);
    gNodes.push(node);
  }
  // hirarki: semua node anak dari "body", kecuali yang punya parent eksplisit
  const body = gNodes[nodeIndex.get('body')];
  body.children = [];
  for (const nd of nodeDefs.values()) {
    if (nd.name === 'body') continue;
    const parent = nd.parent ? gNodes[nodeIndex.get(nd.parent)] : body;
    (parent.children ||= []).push(nodeIndex.get(nd.name));
  }

  const bytes = new Uint8Array(byteLen);
  let off = 0;
  for (const c of chunks) { bytes.set(c, off); off += c.byteLength; }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  materials.forEach((m) => delete m._k);
  return {
    asset: { version: '2.0', generator: 'AeroLog' },
    scene: 0,
    scenes: [{ nodes: [nodeIndex.get('body')] }],
    nodes: gNodes,
    meshes,
    materials,
    buffers: [{ byteLength: bytes.length, uri: `data:application/octet-stream;base64,${btoa(bin)}` }],
    bufferViews,
    accessors,
  };
}

const cache = {};
export function planeModelUrl(tail = 'ttail') {
  if (!cache[tail]) cache[tail] = URL.createObjectURL(new Blob([JSON.stringify(buildPlaneGltf(tail))], { type: 'model/gltf+json' }));
  return cache[tail];
}
