import { useCallback, useEffect, useRef, useState } from 'react';
import { loadLogBuffer } from './lib/loader.js';
import { clock } from './lib/clock.js';
import Timeline from './components/Timeline.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import ReplayView, { DEFAULT_REPLAY_UI } from './tabs/ReplayView.jsx';
import Logo from './components/Logo.jsx';
import PlotTab from './tabs/PlotTab.jsx';
import StepTab from './tabs/StepTab.jsx';
import PidTab from './tabs/PidTab.jsx';
import FftTab from './tabs/FftTab.jsx';
import ParamsTab from './tabs/ParamsTab.jsx';
import DataTab from './tabs/DataTab.jsx';
import SummaryTab from './tabs/SummaryTab.jsx';
import Tour from './components/Tour.jsx';
import Settings from './components/Settings.jsx';
import HelpPanel from './components/HelpPanel.jsx';
import Guide from './components/Guide.jsx';
import { TOURS, HELP } from './lib/helpContent.js';
import { tourPrefs } from './lib/prefs.js';

const TABS = [
  ['replay', 'Replay 3D'],
  ['plot', 'Plot'],
  ['step', 'Step Response'],
  ['pid', 'PID Terms'],
  ['fft', 'FFT / Vibration'],
  ['summary', 'Summary'],
  ['params', 'Params'],
  ['data', 'Data Raw'],
];

export default function App() {
  const [logs, setLogs] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [tab, setTab] = useState('replay');
  const [visited, setVisited] = useState({ replay: true });
  const [replayUi, setReplayUi] = useState(DEFAULT_REPLAY_UI);
  const goTab = (k) => { setTab(k); setVisited((v) => ({ ...v, [k]: true })); };
  const [progress, setProgress] = useState(null);
  const [toast, setToast] = useState(null);
  const [over, setOver] = useState(false);
  const fileInput = useRef(null);
  const addMode = useRef(false);
  // tour & bantuan
  const [tour, setTour] = useState(null); // { id, title, steps, key }
  const [modal, setModal] = useState(null); // 'settings' | 'help' | 'guide' | null
  const [helpMenu, setHelpMenu] = useState(false);
  const [tourAuto, setTourAutoState] = useState(() => tourPrefs.auto());
  const setTourAuto = (on) => { tourPrefs.setAuto(on); setTourAutoState(on); };

  const log = logs.find((l) => l.id === activeId) ?? null;

  const startTour = useCallback((id) => {
    const t = TOURS[id];
    if (t) { setModal(null); setHelpMenu(false); setTour({ id, ...t, key: Date.now() }); }
  }, []);
  const closeTour = useCallback((id) => { tourPrefs.markSeen(id); setTour(null); }, []);
  const replayTour = useCallback(() => startTour(log ? 'main' : 'welcome'), [startTour, log]);

  // Tour otomatis: "welcome" saat belum ada log, "main" setelah log pertama dibuka,
  // lalu tour per tab saat tab itu dibuka pertama kali. Masing-masing hanya sekali.
  useEffect(() => {
    if (!tourAuto || tour || modal || progress !== null) return undefined;
    const candidates = log ? ['main', `tab.${tab}`] : ['welcome'];
    const id = candidates.find((c) => TOURS[c] && !tourPrefs.seen(c));
    if (!id) return undefined;
    const h = setTimeout(() => startTour(id), 600);
    return () => clearTimeout(h);
  }, [tourAuto, tour, modal, progress, log, tab, startTour]);

  const notify = useCallback((msg, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), err ? 6000 : 2500);
  }, []);

  const ingest = useCallback(async (files, add) => {
    for (const f of files) {
      try {
        setProgress(0);
        const buf = f.data instanceof ArrayBuffer ? f.data : f.data.buffer ? f.data.buffer.slice(f.data.byteOffset, f.data.byteOffset + f.data.byteLength) : await f.data.arrayBuffer();
        const L = await loadLogBuffer(buf, f.name, setProgress);
        if (!L.messages) throw new Error('Tidak ada pesan DataFlash yang valid di file ini');
        setLogs((prev) => (add ? [...prev, L] : [L, ...prev.filter((p) => p.name !== L.name)]));
        if (!add) {
          setActiveId(L.id);
          clock.set({ t: L.events.find((e) => e.kind === 'takeoff')?.t ? Math.max(0, L.events.find((e) => e.kind === 'takeoff').t - 5) : 0, duration: L.duration, playing: false });
        } else notify(`${L.name} ditambahkan untuk perbandingan`);
      } catch (e) {
        notify(`Gagal membuka ${f.name}: ${e.message}`, true);
      } finally {
        setProgress(null);
      }
    }
  }, [notify]);

  const openDialog = useCallback(async (add = false) => {
    if (window.desktop?.openLog) {
      const files = await window.desktop.openLog(add);
      if (files.length) ingest(files, add && logs.length > 0);
    } else {
      addMode.current = add;
      fileInput.current?.click();
    }
  }, [ingest, logs.length]);

  // Perintah dari menu aplikasi (Electron). Lewat ref supaya selalu memakai state terbaru.
  const onMenuRef = useRef(null);
  onMenuRef.current = (cmd) => {
    if (cmd === 'open' || cmd === 'add') openDialog(cmd === 'add');
    else if (cmd === 'tour') replayTour();
    else if (cmd === 'settings') { setTour(null); setModal('settings'); }
    else if (cmd === 'guide') { setTour(null); setModal('guide'); }
    else if (cmd === 'help-tab') { if (log) { setTour(null); setModal('help'); } else setModal('guide'); }
  };
  useEffect(() => {
    window.desktop?.onMenu?.((cmd) => onMenuRef.current?.(cmd));
    window.desktop?.onOpenPath?.(async (p) => ingest([await window.desktop.readPath(p)], false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // loop playback
  useEffect(() => {
    let raf;
    let last = performance.now();
    const loop = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      const s = clock.get();
      if (s.playing) {
        const t = s.t + dt * s.speed;
        clock.set({ t, playing: t < s.duration });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => { if (log) clock.set({ duration: log.duration }); }, [log]);

  // shortcut keyboard
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      const s = clock.get();
      if (e.code === 'Space') { e.preventDefault(); clock.set({ playing: !s.playing }); }
      if (e.code === 'ArrowRight') clock.set({ t: s.t + (e.shiftKey ? 30 : 5) });
      if (e.code === 'ArrowLeft') clock.set({ t: s.t - (e.shiftKey ? 30 : 5) });
      if ((e.ctrlKey || e.metaKey) && e.key === 'o' && !window.desktop) { e.preventDefault(); openDialog(e.shiftKey); }
      if (e.key === 'F1' && !window.desktop) { e.preventDefault(); onMenuRef.current?.('help-tab'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openDialog]);

  const onDrop = (e) => {
    e.preventDefault();
    setOver(false);
    const files = [...e.dataTransfer.files].map((f) => ({ name: f.name, data: f }));
    if (files.length) ingest(files, logs.length > 0 && e.shiftKey);
  };

  const removeLog = (id) => {
    setLogs((prev) => prev.filter((l) => l.id !== id));
    if (id === activeId) setActiveId(logs.find((l) => l.id !== id)?.id ?? null);
  };

  return (
    <div className="app" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
      <input ref={fileInput} type="file" accept=".bin,.BIN" multiple hidden
        onChange={(e) => { ingest([...e.target.files].map((f) => ({ name: f.name, data: f })), addMode.current && logs.length > 0); e.target.value = ''; }} />
      <header className="topbar">
        <div className="brand"><Logo size={28} /><span>AeroLog<small>Flight Log Analyzer</small></span></div>
        {log && (
          <>
            {logs.length > 1 ? (
              <select className="log-select" value={activeId} onChange={(e) => { setActiveId(+e.target.value); clock.set({ t: 0 }); }}>
                {logs.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            ) : <span className="file-name" title={log.name}>{log.name}</span>}
            <nav className="tabs" data-tour="tabs">
              {TABS.map(([k, label]) => (
                <span key={k} className="tab-wrap">
                  <button className={`tab ${tab === k ? 'active' : ''}`} data-tour={`tab-${k}`} onClick={() => goTab(k)}>{label}</button>
                  {tab === k && HELP[k] && <button className="tab-help" data-tour="tab-help" title={`Bantuan tab ${label} (F1)`} onClick={() => setModal('help')}>?</button>}
                </span>
              ))}
            </nav>
          </>
        )}
        <div className="spacer" />
        {log && <button className="btn" data-tour="compare" onClick={() => openDialog(true)} title="Tambah log lain untuk dibandingkan (Ctrl+Shift+O)">+ Compare</button>}
        <button className="btn primary" data-tour="open" onClick={() => openDialog(false)}>Open .BIN</button>
        <div className="menu-wrap" data-tour="help">
          <button className={`btn ${helpMenu ? 'on' : ''}`} onClick={() => setHelpMenu((v) => !v)} title="Bantuan, tour, dan pengaturan">Bantuan ▾</button>
          {helpMenu && (
            <>
              <div className="menu-back" onMouseDown={() => setHelpMenu(false)} />
              <div className="menu">
                {log && HELP[tab] && <button onClick={() => { setHelpMenu(false); setModal('help'); }}>Bantuan tab ini <kbd>F1</kbd></button>}
                <button onClick={() => { setHelpMenu(false); setModal('guide'); }}>Panduan analisis skripsi</button>
                <hr />
                <button onClick={replayTour}>Tampilkan tour lagi</button>
                {log && TOURS[`tab.${tab}`] && <button onClick={() => startTour(`tab.${tab}`)}>Tour tab ini</button>}
                <hr />
                <button onClick={() => { setHelpMenu(false); setModal('settings'); }}>Pengaturan…</button>
              </div>
            </>
          )}
        </div>
      </header>

      <main className="main">
        {!log ? (
          <div className="empty">
            <div className={`drop ${over ? 'over' : ''}`} data-tour="drop">
              <Logo size={72} />
              <h1 style={{ marginTop: 14 }}>AeroLog</h1>
              <p style={{ marginTop: 0 }}>Flight Log Analyzer · ArduPilot DataFlash (.BIN)</p>
              <p>Buka log ArduPilot DataFlash: seret file <b>.BIN</b> ke sini, atau klik tombol di bawah. Semua diproses lokal di komputer ini.</p>
              <button className="btn primary" onClick={() => openDialog(false)}>Pilih file .BIN…</button>
              {progress !== null && <div className="progress"><i style={{ width: `${progress * 100}%` }} /></div>}
              <div className="features">
                <div><b>Replay 3D</b>Bird View, Follow, Tail Cam</div>
                <div><b>Step Response</b>Rise, settling, overshoot, e<sub>ss</sub></div>
                <div><b>Performance index</b>IAE, ISE, ITAE, RMSE</div>
                <div><b>PID Terms</b>P, I, D, FF per sumbu</div>
                <div><b>FFT</b>Spektrum gyro &amp; akselerometer</div>
                <div><b>Export</b>CSV &amp; PNG gaya jurnal</div>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Semua tab yang pernah dibuka tetap ter-mount (hanya disembunyikan), sehingga
                pengaturan (kamera, model, panel plot, hasil step, dll.) tidak hilang saat pindah tab. */}
            {TABS.map(([k]) => visited[k] && (
              <div key={`${k}:${activeId}`} className="tab-host" style={{ display: tab === k ? 'block' : 'none' }}>
                <ErrorBoundary resetKey={activeId}>
                  {k === 'replay' && <ReplayView log={log} active={tab === 'replay'} ui={replayUi} setUi={setReplayUi} />}
                  {k === 'plot' && <PlotTab log={log} logs={logs} active={tab === 'plot'} />}
                  {k === 'step' && <StepTab log={log} logs={logs} />}
                  {k === 'pid' && <PidTab log={log} />}
                  {k === 'fft' && <FftTab log={log} />}
                  {k === 'summary' && <SummaryTab log={log} logs={logs} onRemove={removeLog} onActivate={setActiveId} />}
                  {k === 'params' && <ParamsTab log={log} logs={logs} />}
                  {k === 'data' && <DataTab log={log} />}
                </ErrorBoundary>
              </div>
            ))}
          </>
        )}
        {progress !== null && log && <div className="toast">Memuat log… {(progress * 100).toFixed(0)}%</div>}
      </main>

      {log && <Timeline log={log} />}
      {toast && <div className={`toast ${toast.err ? 'err' : ''}`}>{toast.msg}</div>}
      {modal === 'help' && log && <HelpPanel tab={tab} onClose={() => setModal(null)} onTour={() => startTour(`tab.${tab}`)} onGuide={() => setModal('guide')} />}
      {modal === 'guide' && <Guide onClose={() => setModal(null)} />}
      {modal === 'settings' && <Settings onClose={() => setModal(null)} tourAuto={tourAuto} setTourAuto={setTourAuto} onStartTour={replayTour} />}
      {tour && <Tour key={tour.key} tour={tour} onClose={() => closeTour(tour.id)} />}
    </div>
  );
}
