import { useEffect, useState } from 'react';
import { saveFile, toCsv, csvFilter } from '../lib/save.js';

export default function ParamsTab({ log, logs }) {
  const [q, setQ] = useState('');
  const [cmpId, setCmpId] = useState(logs.find((l) => l.id !== log.id)?.id ?? '');
  const [onlyDiff, setOnlyDiff] = useState(false);
  useEffect(() => {
    if (!cmpId || +cmpId === log.id || !logs.some((l) => l.id === +cmpId)) {
      setCmpId(logs.find((l) => l.id !== log.id)?.id ?? '');
    }
  }, [log.id, logs.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const other = logs.find((l) => l.id === +cmpId && l.id !== log.id);
  const names = [...new Set([...log.params.keys(), ...(other ? other.params.keys() : [])])].sort();
  const pv = (v) => (typeof v === 'number' ? +v.toPrecision(7) : v);
  const rows = names.filter((n) => !q || n.toLowerCase().includes(q.toLowerCase()))
    .map((n) => ({ n, a: pv(log.params.get(n)), b: pv(other?.params.get(n)) }))
    .filter((r) => !onlyDiff || (other && r.a !== r.b));

  const exportCsv = () => saveFile(`params_${log.name.replace(/\.[^.]+$/, '')}.csv`,
    toCsv(other ? ['Name', log.name, other.name] : ['Name', 'Value'], rows.map((r) => (other ? [r.n, r.a, r.b] : [r.n, r.a]))), csvFilter);

  return (
    <div className="pane" style={{ height: '100%' }}>
      <div className="row" style={{ marginBottom: 10 }}>
        <input placeholder="Cari parameter… (mis. RLL_RATE, PTCH, SERVO)" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 320 }} />
        {logs.length > 1 && (
          <>
            <span className="hint">Bandingkan dengan</span>
            <select value={cmpId} onChange={(e) => setCmpId(e.target.value)}>
              <option value="">—</option>
              {logs.filter((l) => l.id !== log.id).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
            <label className="row"><input type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} />Hanya yang berbeda</label>
          </>
        )}
        <div className="spacer" />
        <span className="hint">{rows.length} parameter</span>
        <button className="btn" onClick={exportCsv}>Export CSV</button>
      </div>
      <div className="card" style={{ padding: 0, maxHeight: 'calc(100% - 50px)', overflow: 'auto' }}>
        <table className="tbl">
          <thead><tr><th>Parameter</th><th>{other ? log.name : 'Value'}</th>{other && <th>{other.name}</th>}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.n} className={other && r.a !== r.b ? 'diff' : ''}><td>{r.n}</td><td className="num">{r.a ?? '—'}</td>{other && <td className="num">{r.b ?? '—'}</td>}</tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}
