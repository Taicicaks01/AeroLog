// Halaman Pengaturan: sakelar tour otomatis dan reset status tour.
import { useState } from 'react';
import Modal from './Modal.jsx';
import { tourPrefs } from '../lib/prefs.js';

export default function Settings({ onClose, tourAuto, setTourAuto, onStartTour }) {
  const [resetDone, setResetDone] = useState(false);
  return (
    <Modal title="Pengaturan" onClose={onClose}>
      <div className="section-title" style={{ marginTop: 0 }}>Tour &amp; bantuan</div>
      <label className="setting-row">
        <span>
          <b>Tampilkan tour otomatis</b>
          <small>Tour utama muncul saat aplikasi/log pertama kali dibuka, dan tour singkat muncul saat sebuah tab dibuka pertama kali.</small>
        </span>
        <input type="checkbox" className="switch" checked={tourAuto} onChange={(e) => setTourAuto(e.target.checked)} />
      </label>
      <div className="setting-row">
        <span>
          <b>Tampilkan ulang semua tour</b>
          <small>Menghapus tanda "sudah dilihat" sehingga setiap tour muncul lagi (bila tour otomatis aktif).</small>
        </span>
        <button className="btn small" onClick={() => { tourPrefs.resetSeen(); setResetDone(true); }}>{resetDone ? 'Sudah direset ✓' : 'Reset'}</button>
      </div>
      <div className="setting-row">
        <span>
          <b>Mulai tour sekarang</b>
          <small>Sama dengan menu Bantuan → Tampilkan tour lagi.</small>
        </span>
        <button className="btn small" onClick={onStartTour}>Mulai</button>
      </div>
      <div className="hint" style={{ marginTop: 14 }}>Pengaturan disimpan di komputer ini (localStorage, kunci <code>aerolog.tour.*</code>).</div>
    </Modal>
  );
}
