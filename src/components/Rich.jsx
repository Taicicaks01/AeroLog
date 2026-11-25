// Penampil teks bantuan sederhana: baris baru = baris baru, **tebal**, `kode`.
// Sengaja tanpa HTML mentah supaya isi helpContent.js aman dan mudah diedit.
function inline(text) {
  const out = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`/g;
  let last = 0; let m; let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(m[1] !== undefined ? <b key={k++}>{m[1]}</b> : <code key={k++}>{m[2]}</code>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export default function Rich({ text, className }) {
  if (!text) return null;
  const paras = String(text).split(/\n{2,}/);
  return (
    <div className={`rich ${className ?? ''}`}>
      {paras.map((p, i) => (
        <p key={i}>{p.split('\n').map((line, j) => <span key={j}>{j > 0 && <br />}{inline(line)}</span>)}</p>
      ))}
    </div>
  );
}

export { inline as richInline };
