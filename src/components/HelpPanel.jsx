// Panel bantuan per tab (tombol "?" di sebelah tab aktif, atau F1): fungsi tab, langkah pakai,
// arti kolom/metrik (Indonesia + istilah Inggris), dan contoh kasus. Isi dari lib/helpContent.js.
import Modal from './Modal.jsx';
import Rich, { richInline } from './Rich.jsx';
import { HELP, TOURS } from '../lib/helpContent.js';

export default function HelpPanel({ tab, onClose, onTour, onGuide }) {
  const h = HELP[tab];
  if (!h) return null;
  const hasTour = !!TOURS[`tab.${tab}`];
  return (
    <Modal side title={`Bantuan — ${h.title}`} onClose={onClose}
      actions={hasTour && <button className="btn small" onClick={onTour}>Tour tab ini</button>}>
      <div className="help">
        <div className="section-title" style={{ marginTop: 0 }}>Fungsi tab</div>
        <Rich text={h.fungsi} />

        <div className="section-title">Langkah pakai</div>
        <ol>{h.langkah.map((s, i) => <li key={i}>{richInline(s)}</li>)}</ol>

        {h.istilah?.length > 0 && (
          <>
            <div className="section-title">Arti kolom &amp; metrik</div>
            <dl className="help-terms">
              {h.istilah.map((x) => (
                <div key={x.k}>
                  <dt>{x.k}{x.en && <em> ({x.en})</em>}</dt>
                  <dd>{richInline(x.d)}</dd>
                </div>
              ))}
            </dl>
          </>
        )}

        {h.contoh?.length > 0 && (
          <>
            <div className="section-title">Contoh kasus</div>
            {h.contoh.map((c) => (
              <div key={c.judul} className="help-case"><b>{c.judul}</b><Rich text={c.isi} /></div>
            ))}
          </>
        )}

        <div className="hint" style={{ marginTop: 16 }}>
          Alur lengkap untuk data skripsi ada di <button className="linkbtn" onClick={onGuide}>Bantuan → Panduan analisis skripsi</button>.
        </div>
      </div>
    </Modal>
  );
}
