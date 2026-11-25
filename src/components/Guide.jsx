// Panduan analisis skripsi: alur skenario A (step otomatis) dan skenario B (pemulihan gangguan)
// sampai ekspor CSV dan PNG. Isi dari lib/helpContent.js (GUIDE).
import { useState } from 'react';
import Modal from './Modal.jsx';
import Rich, { richInline } from './Rich.jsx';
import { GUIDE } from '../lib/helpContent.js';

export default function Guide({ onClose }) {
  const [sec, setSec] = useState(0);
  const s = GUIDE.sections[sec];
  return (
    <Modal wide title={GUIDE.title} onClose={onClose}>
      <Rich text={GUIDE.intro} className="guide-intro" />
      <div className="glass seg guide-tabs">
        {GUIDE.sections.map((x, i) => <button key={x.title} className={`btn small ${i === sec ? 'on' : ''}`} onClick={() => setSec(i)}>{x.title}</button>)}
      </div>
      {s.lead && <Rich text={s.lead} />}
      <ol className="guide-steps">
        {s.steps.map((st, i) => (
          <li key={i}>
            <b>{st.title}</b>
            <Rich text={st.body} />
          </li>
        ))}
      </ol>
      {s.notes?.length > 0 && (
        <div className="guide-notes">
          <b>Catatan</b>
          <ul>{s.notes.map((n, i) => <li key={i}>{richInline(n)}</li>)}</ul>
        </div>
      )}
    </Modal>
  );
}
