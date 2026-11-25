// Pembungkus uPlot: grafik time-series cepat dengan kursor waktu replay,
// penanda (marker), pita (band), seleksi rentang, dan ekspor PNG gaya jurnal.
import { useEffect, useRef } from 'react';
import uPlot from 'uplot';
import { clock } from '../lib/clock.js';
import { saveFile, pngFilter } from '../lib/save.js';

export const PALETTE = ['#3fa2ff', '#ff9f1c', '#2fbf71', '#e5484d', '#b07cff', '#00c2c7', '#ffd23f', '#ff6bb5', '#9aa6b8', '#7ee081'];
export const JOURNAL = ['#0b4f9c', '#d1495b', '#2a9d3f', '#e08a00', '#6a3d9a', '#008b8b', '#7f7f7f', '#b15928'];

function axisStyle(light, label, side) {
  return {
    label, side,
    stroke: light ? '#111' : '#b3bed1',
    grid: { stroke: light ? '#e3e3e3' : '#1a2338', width: 1 },
    ticks: { stroke: light ? '#999' : '#2a3856', width: 1 },
    font: light ? '22px "Times New Roman", serif' : '12px "Segoe UI", sans-serif',
    labelFont: light ? 'bold 24px "Times New Roman", serif' : '600 12.5px "Segoe UI", sans-serif',
    size: light ? 70 : 50,
    labelSize: light ? 40 : 24,
  };
}

/** Plugin: garis kursor replay, marker vertikal, band, garis horizontal. */
function overlayPlugin(getOpts) {
  return {
    hooks: {
      draw: (u) => {
        const o = getOpts();
        const { ctx } = u;
        const { left, top, width, height } = u.bbox;
        ctx.save();
        ctx.beginPath(); ctx.rect(left, top, width, height); ctx.clip();
        for (const b of o.bands || []) {
          const x0 = u.valToPos(b.t0, 'x', true); const x1 = u.valToPos(b.t1, 'x', true);
          ctx.fillStyle = b.color || 'rgba(63,162,255,0.12)';
          ctx.fillRect(x0, top, x1 - x0, height);
        }
        for (const h of o.hlines || []) {
          const y = u.valToPos(h.y, 'y', true);
          ctx.strokeStyle = h.color || '#888'; ctx.setLineDash(h.dash || [6, 4]); ctx.lineWidth = (h.width || 1) * uPlot.pxRatio;
          ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(left + width, y); ctx.stroke();
        }
        ctx.setLineDash([]);
        for (const m of o.markers || []) {
          const x = u.valToPos(m.t, 'x', true);
          ctx.strokeStyle = m.color || '#ffd23f'; ctx.lineWidth = uPlot.pxRatio * (m.width || 1);
          ctx.setLineDash(m.dash || [4, 3]);
          ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top + height); ctx.stroke();
          if (m.label) { ctx.setLineDash([]); ctx.fillStyle = m.color || '#ffd23f'; ctx.font = `${11 * uPlot.pxRatio}px sans-serif`; ctx.fillText(m.label, x + 4, top + 12 * uPlot.pxRatio); }
        }
        ctx.setLineDash([]);
        ctx.restore();
      },
    },
  };
}

function buildOpts({ width, height, series, xLabel, yLabel, light, xLog, yLog, yRange, xTime = true, syncKey, selectMode, onSelect, onScale, plugins = [] }) {
  const colors = light ? JOURNAL : PALETTE;
  return {
    width, height,
    pxAlign: 0,
    scales: {
      x: { time: false, distr: xLog ? 3 : 1 },
      y: { distr: yLog ? 3 : 1, ...(yRange ? { range: yRange } : {}) },
    },
    legend: { show: !light, live: true },
    cursor: {
      sync: syncKey ? { key: syncKey } : undefined,
      drag: { x: true, y: false, setScale: selectMode !== 'select' },
      points: { size: 6 },
    },
    select: { show: true },
    axes: [
      { ...axisStyle(light, xLabel ?? (xTime ? 'Time (s)' : ''), 2) },
      { ...axisStyle(light, yLabel ?? '', 3), ...(yLog ? { values: (u, vals) => vals.map((v) => (v == null ? '' : v < 0.01 ? v.toExponential(0) : String(+v.toPrecision(3)))) } : {}) },
    ],
    series: [
      { label: xTime ? 't (s)' : 'x', value: (u, v) => (v == null ? '—' : v.toFixed(xTime ? 2 : 2)) },
      ...series.map((s, i) => ({
        label: s.label,
        stroke: s.color || colors[i % colors.length],
        width: (s.width ?? 1.4) * (light ? 2 : 1),
        dash: s.dash,
        spanGaps: true,
        points: { show: false },
        value: (u, v) => (v == null ? '—' : Math.abs(v) >= 1000 ? v.toFixed(0) : v.toFixed(3)),
      })),
    ],
    hooks: {
      setScale: [(u, key) => { if (key === 'x') onScale?.(u); }],
      setSelect: [(u) => {
        if (selectMode === 'select' && onSelect && u.select.width > 2) {
          const a = u.posToVal(u.select.left, 'x');
          const b = u.posToVal(u.select.left + u.select.width, 'x');
          onSelect(a, b);
          u.setSelect({ left: 0, width: 0, top: 0, height: 0 }, false);
        }
      }],
    },
    plugins,
  };
}

/**
 * @param props.data  [xArray, y1Array, y2Array, …]
 * @param props.series [{label, color, width, dash}]
 */
export default function Chart({ data, series, height = 260, xLabel, yLabel, xLog, yLog, yRange, xTime = true, syncKey, selectMode = 'zoom', onSelect, onSeek, onScale, markers, bands, hlines, showClock = true, clockOffset = 0, onCreate, xRange, lockWindow = 0 }) {
  const wrap = useRef(null);
  const plot = useRef(null);
  const overlay = useRef({});
  overlay.current = { markers, bands, hlines, showClock, clockOffset };
  const cb = useRef({});
  // lockWindow (detik) > 0: garis waktu diam di tengah grafik, data yang bergeser
  const lockRef = useRef(lockWindow);
  lockRef.current = lockWindow;
  const driving = useRef(false);
  cb.current = { onSelect, onSeek, onScale: (u) => { if (!driving.current) onScale?.(u); } };

  useEffect(() => {
    if (!wrap.current || !data || !data[0]?.length) return undefined;
    const opts = buildOpts({
      width: wrap.current.clientWidth || 600, height, series, xLabel, yLabel, xLog, yLog, yRange, xTime, syncKey, selectMode,
      onSelect: (a, b) => cb.current.onSelect?.(a, b),
      onScale: (u) => cb.current.onScale?.(u),
      plugins: [overlayPlugin(() => overlay.current)],
    });
    const u = new uPlot(opts, data, wrap.current);
    if (xRange) u.setScale('x', { min: xRange[0], max: xRange[1] });
    plot.current = u;
    onCreate?.(u, { opts: { series, xLabel, yLabel, xLog, yLog, yRange, xTime }, data });
    const over = u.over;
    const onDbl = () => { if (cb.current.onSeek && u.cursor.idx != null) cb.current.onSeek(u.posToVal(u.cursor.left, 'x')); };
    over.addEventListener('dblclick', onDbl);
    const ro = new ResizeObserver(() => { if (wrap.current && wrap.current.clientWidth > 0) u.setSize({ width: wrap.current.clientWidth, height }); });
    ro.observe(wrap.current);
    // Legenda mengikuti waktu replay saat mouse tidak berada di atas grafik
    let hovering = false;
    const onEnter = () => { hovering = true; };
    const onLeave = () => { hovering = false; syncLegend(); };
    over.addEventListener('mouseenter', onEnter);
    over.addEventListener('mouseleave', onLeave);
    const xs = data[0];
    const syncLegend = () => {
      if (hovering || !showClock || !wrap.current?.offsetParent) return;
      const tt = clock.get().t + (overlay.current.clockOffset || 0);
      if (tt < xs[0] || tt > xs[xs.length - 1]) return;
      let lo = 0; let hi = xs.length - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m] <= tt) lo = m; else hi = m; }
      u.setLegend({ idx: tt - xs[lo] > xs[hi] - tt ? hi : lo });
    };
    let raf = 0;
    const applyLock = () => {
      const w = lockRef.current;
      if (!w) return false;
      const tt = clock.get().t + (overlay.current.clockOffset || 0);
      driving.current = true;
      u.setScale('x', { min: tt - w / 2, max: tt + w / 2 });
      driving.current = false;
      return true;
    };
    // Garis waktu replay sebagai elemen DOM di atas plot → saat play grafik TIDAK perlu digambar ulang
    // setiap frame (jauh lebih ringan untuk data ratusan ribu titik).
    const line = document.createElement('div');
    line.className = 'u-clock';
    over.appendChild(line);
    const placeLine = () => {
      const tt = clock.get().t + (overlay.current.clockOffset || 0);
      const x = u.valToPos(tt, 'x');
      const ok = Number.isFinite(x) && x >= 0 && x <= u.over.clientWidth;
      line.style.display = ok ? 'block' : 'none';
      if (ok) line.style.transform = `translateX(${Math.round(x)}px)`;
    };
    const tick = () => { raf = 0; if (!wrap.current?.offsetParent) return; applyLock(); placeLine(); syncLegend(); };
    const unsub = showClock ? clock.subscribe(() => { if (!raf) raf = requestAnimationFrame(tick); }) : () => {};
    if (!showClock) line.style.display = 'none';
    u.hooks.setScale = [...(u.hooks.setScale || []), () => showClock && placeLine()];
    u.hooks.setSize = [...(u.hooks.setSize || []), () => showClock && placeLine()];
    applyLock();
    if (showClock) placeLine();
    syncLegend();
    return () => { ro.disconnect(); unsub(); cancelAnimationFrame(raf); over.removeEventListener('dblclick', onDbl); over.removeEventListener('mouseenter', onEnter); over.removeEventListener('mouseleave', onLeave); u.destroy(); plot.current = null; };
  }, [data, series, height, xLabel, yLabel, xLog, yLog, yRange, syncKey, selectMode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { plot.current?.redraw(false, false); }, [markers, bands, hlines]);
  useEffect(() => {
    const u = plot.current;
    if (!u) return;
    driving.current = true;
    if (lockWindow) { const t = clock.get().t + clockOffset; u.setScale('x', { min: t - lockWindow / 2, max: t + lockWindow / 2 }); }
    else u.setScale('x', { min: u.data[0][0], max: u.data[0][u.data[0].length - 1] });
    driving.current = false;
  }, [lockWindow]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!data || !data[0]?.length) return <div className="hint" style={{ height, display: 'grid', placeItems: 'center' }}>Tidak ada data</div>;
  return <div ref={wrap} style={{ width: '100%' }} />;
}

/**
 * Ekspor grafik ke PNG dengan gaya jurnal (latar putih, font serif, legenda di dalam gambar).
 * `spec` = { series, data, xLabel, yLabel, xLog, yLog, yRange, xRange, title, markers, bands, hlines }
 */
export async function exportJournalPng(spec, filename) {
  const W = 1800; const H = 900;
  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-99999px;top:0;width:${W}px;background:#fff`;
  document.body.appendChild(host);
  const overlayOpts = { markers: spec.markers, bands: spec.bands?.map((b) => ({ ...b, color: 'rgba(11,79,156,0.08)' })), hlines: spec.hlines, showClock: false };
  const opts = buildOpts({ width: W, height: H, series: spec.series.map((s) => ({ ...s, color: undefined })), xLabel: spec.xLabel, yLabel: spec.yLabel, light: true, xLog: spec.xLog, yLog: spec.yLog, yRange: spec.yRange, xTime: spec.xTime ?? true, plugins: [overlayPlugin(() => overlayOpts)] });
  opts.cursor = { show: false };
  const u = new uPlot(opts, spec.data, host);
  if (spec.xRange) u.setScale('x', { min: spec.xRange[0], max: spec.xRange[1] });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const src = u.ctx.canvas;
  const pr = uPlot.pxRatio || 1;
  const titleH = spec.title ? 60 * pr : 0;
  const out = document.createElement('canvas');
  out.width = src.width; out.height = src.height + titleH;
  const g = out.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height);
  if (spec.title) { g.fillStyle = '#000'; g.font = `bold ${30 * pr}px "Times New Roman", serif`; g.textAlign = 'center'; g.fillText(spec.title, out.width / 2, 42 * pr); }
  g.drawImage(src, 0, titleH);
  // legenda di pojok kanan atas area plot
  const { left, top, width } = u.bbox;
  const items = spec.series.map((s, i) => ({ label: s.label, color: JOURNAL[i % JOURNAL.length], dash: s.dash }));
  g.font = `${22 * pr}px "Times New Roman", serif`;
  g.textAlign = 'left';
  const lw = Math.max(...items.map((it) => g.measureText(it.label).width)) + 80 * pr;
  const lh = 32 * pr;
  const lx = left + width - lw - 16 * pr; const ly = titleH + top + 16 * pr;
  g.fillStyle = 'rgba(255,255,255,0.92)'; g.strokeStyle = '#999'; g.lineWidth = pr;
  g.fillRect(lx, ly, lw, lh * items.length + 12 * pr); g.strokeRect(lx, ly, lw, lh * items.length + 12 * pr);
  items.forEach((it, i) => {
    const y = ly + 6 * pr + lh * i + lh / 2;
    g.strokeStyle = it.color; g.lineWidth = 3 * pr; g.setLineDash((it.dash || []).map((d) => d * pr * 2));
    g.beginPath(); g.moveTo(lx + 12 * pr, y); g.lineTo(lx + 56 * pr, y); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#000'; g.textBaseline = 'middle'; g.fillText(it.label, lx + 66 * pr, y);
  });
  u.destroy(); host.remove();
  const blob = await new Promise((r) => out.toBlob(r, 'image/png'));
  return saveFile(filename, blob, pngFilter);
}
