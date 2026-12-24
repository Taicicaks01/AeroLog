// Data mentah per pesan + ekspor CSV (satu pesan, atau semua pesan sekaligus).
import { useEffect, useState } from 'react';
import { clock } from '../lib/clock.js';
import { unitLabel } from '../lib/logmodel.js';
import { saveFile, toCsv, csvFilter } from '../lib/save.js';

const PAGE = 200;

function msgCsv(T) {
  const cols = T.columns;
  const rows = [];
  for (let k = 0; k < T.rows; k++) rows.push([T.t?.[k], ...cols.map((c) => T.cols[c][k])]);
  return toCsv(['t_s', ...cols.map((c) => (T.units?.[c] ? `${c} [${unitLabel(T.units[c])}]` : c))], rows);
}

export default function DataTab({ log }) {
  const list = log.messageList();
  const [name, setName] = useState(list.find((T) => T.name === 'ATT')?.name ?? list[0]?.name);
  const [page, setPage] = useState(0);
  useEffect(() => {
    setPage(0);
    if (!log.types[name]) setName(list.find((M) => M.name === 'ATT')?.name ?? list[0]?.name);
  }, [log.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const T = log.types[name] ?? list[0];
  const pages = T ? Math.ceil(T.rows / PAGE) : 0;
  const start = page * PAGE;

  const exportAll = async () => {
    // satu CSV per pesan digabung jadi satu file teks bertanda section — praktis untuk arsip
    const parts = list.map((M) => `# ${M.name}\n${msgCsv(M)}`);
    await saveFile(`${log.name.replace(/\.[^.]+$/, '')}_all_messages.csv`, parts.join('\n\n'), csvFilter);
  };

  return (
    <div className="page with-side">
      <div className="pane bordered">
        <div className="tree">
          {list.map((M) => (
            <div key={M.name} className="msg" style={name === M.name ? { background: 'var(--accent-2)', color: '#fff' } : undefined} onClick={() => { setName(M.name); setPage(0); }}>
              <span>{M.name}</span><small>{M.rows}</small>
            </div>
          ))}
        </div>
      </div>
      <div className="pane">
        {T && (
          <>
            <div className="row" style={{ marginBottom: 10 }}>
              <h3 style={{ margin: 0 }}>{T.name}</h3>
              <span className="hint">{T.rows} baris · {T.columns.length} kolom</span>
              <div className="spacer" />
              <button className="btn small" disabled={page === 0} onClick={() => setPage(page - 1)}>‹</button>
              <span className="hint">{page + 1} / {pages}</span>
              <button className="btn small" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>›</button>
              <button className="btn" onClick={() => saveFile(`${T.name}.csv`, msgCsv(T), csvFilter)}>Export {T.name}.csv</button>
              <button className="btn" onClick={exportAll}>Export semua pesan</button>
            </div>
            <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: 'calc(100% - 50px)' }}>
              <table className="tbl">
                <thead><tr><th>t (s)</th>{T.columns.map((c) => <th key={c}>{c}{T.units?.[c] && unitLabel(T.units[c]) ? ` [${unitLabel(T.units[c])}]` : ''}</th>)}</tr></thead>
                <tbody>
                  {Array.from({ length: Math.min(PAGE, T.rows - start) }, (_, i) => start + i).map((k) => (
                    <tr key={k} className="clickable" onClick={() => T.t && clock.set({ t: T.t[k] })}>
                      <td className="num">{T.t?.[k]?.toFixed(3)}</td>
                      {T.columns.map((c) => { const v = T.cols[c][k]; return <td key={c} className={typeof v === 'number' ? 'num' : ''}>{typeof v === 'number' ? +v.toPrecision(8) : v}</td>; })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
