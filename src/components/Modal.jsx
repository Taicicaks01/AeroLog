// Jendela modal sederhana (Esc atau klik latar = tutup). `side` = panel samping kanan.
import { useEffect } from 'react';

export default function Modal({ title, onClose, children, side = false, wide = false, actions = null }) {
  useEffect(() => {
    const onKey = (e) => {
      // jangan teruskan Space/panah ke shortcut playback selama modal terbuka
      if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT') e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className={`modal-back ${side ? 'side' : ''}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`modal ${side ? 'side' : ''} ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          <div className="spacer" />
          {actions}
          <button className="btn small" onClick={onClose} title="Tutup (Esc)">✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
