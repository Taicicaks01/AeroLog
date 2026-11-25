// Tour / onboarding ringan tanpa library: overlay gelap dengan "lubang" sorotan di atas elemen
// target, plus kotak penjelasan dengan tombol Kembali / Lanjut / Lewati.
// Langkah yang targetnya tidak ada atau tersembunyi (mis. tab lain) otomatis dilewati.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Rich from './Rich.jsx';

const PAD = 6;
const GAP = 12;
const MARGIN = 12;

function findVisible(selector) {
  if (!selector) return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? el : null;
}

/** Posisi kotak penjelasan di sekitar target, dijaga tetap di dalam layar. */
function placeBox(rect, w, h, prefer) {
  const W = window.innerWidth; const H = window.innerHeight;
  if (!rect) return { left: (W - w) / 2, top: Math.max(MARGIN, (H - h) / 2) };
  const sp = { bottom: H - (rect.top + rect.height) - PAD - GAP, top: rect.top - PAD - GAP, right: W - (rect.left + rect.width) - PAD - GAP, left: rect.left - PAD - GAP };
  const fits = { bottom: sp.bottom >= h, top: sp.top >= h, right: sp.right >= w, left: sp.left >= w };
  const side = (prefer && fits[prefer] && prefer) || ['bottom', 'top', 'right', 'left'].find((s) => fits[s]) || 'center';
  let left; let top;
  const cx = rect.left + rect.width / 2; const cy = rect.top + rect.height / 2;
  if (side === 'bottom') { top = rect.top + rect.height + PAD + GAP; left = cx - w / 2; }
  else if (side === 'top') { top = rect.top - PAD - GAP - h; left = cx - w / 2; }
  else if (side === 'right') { left = rect.left + rect.width + PAD + GAP; top = cy - h / 2; }
  else if (side === 'left') { left = rect.left - PAD - GAP - w; top = cy - h / 2; }
  else { left = (W - w) / 2; top = (H - h) / 2; }
  return {
    left: Math.min(Math.max(MARGIN, left), W - w - MARGIN),
    top: Math.min(Math.max(MARGIN, top), H - h - MARGIN),
  };
}

/**
 * @param {{ tour: {title:string, steps:{target?:string,title:string,body:string,place?:string}[]}, onClose:(completed:boolean)=>void }} props
 */
export default function Tour({ tour, onClose }) {
  const [steps, setSteps] = useState(null);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState(null);
  const [pos, setPos] = useState(null);
  const boxRef = useRef(null);

  // Saring langkah setelah tata letak stabil (tab baru dipasang, grafik selesai dirender).
  useEffect(() => {
    const h = setTimeout(() => {
      const ok = tour.steps.filter((s) => !s.target || findVisible(s.target));
      if (!ok.length) onClose(false);
      else { setSteps(ok); setI(0); }
    }, 220);
    return () => clearTimeout(h);
  }, [tour]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = steps?.[i];
  const last = steps ? i === steps.length - 1 : false;

  // Ikuti posisi target (layout bisa berubah saat resize / scroll).
  useEffect(() => {
    if (!step) return undefined;
    const el0 = findVisible(step.target);
    el0?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    let raf; let prev = null;
    const tick = () => {
      const el = findVisible(step.target);
      const r = el ? el.getBoundingClientRect() : null;
      const key = r ? `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}` : '';
      if (key !== prev) { prev = key; setRect(r ? { left: r.left, top: r.top, width: r.width, height: r.height } : null); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [step]);

  useLayoutEffect(() => {
    if (!step || !boxRef.current) return;
    const b = boxRef.current.getBoundingClientRect();
    setPos(placeBox(rect, b.width, b.height, step.place));
  }, [rect, step]);

  const next = () => (last ? onClose(true) : setI((k) => Math.min(k + 1, steps.length - 1)));
  const back = () => setI((k) => Math.max(0, k - 1));

  // Keyboard: Esc = lewati, → / Enter = lanjut, ← = kembali. Event tidak diteruskan ke
  // shortcut aplikasi (Space/panah) selama tour terbuka.
  useEffect(() => {
    if (!steps) return undefined;
    const onKey = (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); onClose(false); }
      else if (e.key === 'ArrowRight' || (e.key === 'Enter' && e.target.tagName !== 'BUTTON')) { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); back(); }
      else if (e.key === ' ' && e.target.tagName !== 'BUTTON') e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  if (!steps || !step) return <div className="tour-block" />;

  return (
    <div className="tour-root" role="dialog" aria-modal="true" aria-label={tour.title}>
      <div className={`tour-block ${rect ? '' : 'dim'}`} onClick={(e) => e.stopPropagation()} />
      {rect && <div className="tour-spot" style={{ left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }} />}
      <div className="tour-box" ref={boxRef} style={pos ? { left: pos.left, top: pos.top } : { visibility: 'hidden' }}>
        <div className="tour-head">
          <span className="tour-kicker">{tour.title}</span>
          <span className="tour-count">{i + 1} / {steps.length}</span>
        </div>
        <h4>{step.title}</h4>
        <Rich text={step.body} />
        <div className="tour-dots">{steps.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}</div>
        <div className="tour-foot">
          <button className="btn small ghost" onClick={() => onClose(false)}>Lewati</button>
          <div className="spacer" />
          <button className="btn small" onClick={back} disabled={i === 0}>Kembali</button>
          <button className="btn small primary" onClick={next} autoFocus>{last ? 'Selesai' : 'Lanjut'}</button>
        </div>
      </div>
    </div>
  );
}
