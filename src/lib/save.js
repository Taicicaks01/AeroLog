// Simpan file: di Electron pakai dialog Save As, di browser pakai unduhan.
export async function saveFile(defaultName, data, filters = [{ name: 'All', extensions: ['*'] }]) {
  if (window.desktop?.saveFile) {
    let payload = data;
    if (data instanceof Blob) payload = new Uint8Array(await data.arrayBuffer());
    return window.desktop.saveFile({ defaultName, data: payload, filters });
  }
  const blob = data instanceof Blob ? data : new Blob([data]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = defaultName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return defaultName;
}

export function toCsv(header, rows) {
  const esc = (v) => {
    if (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v))) return '';
    const s = typeof v === 'number' ? String(+v.toPrecision(10)) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
}

export const csvFilter = [{ name: 'CSV', extensions: ['csv'] }];
export const pngFilter = [{ name: 'PNG', extensions: ['png'] }];
export const jsonFilter = [{ name: 'AeroLog Session', extensions: ['json'] }];
export const texFilter = [{ name: 'LaTeX Table', extensions: ['tex'] }];

/** Buka file teks (mis. sesi analisis .aerolog.json) baik di Electron maupun browser. */
export async function openTextFile(title = 'Buka sesi analisis', filters = jsonFilter) {
  if (window.desktop?.openText) {
    return window.desktop.openText({ title, filters });
  }
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.json,application/json';
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) { resolve(null); return; }
      resolve({ name: f.name, text: await f.text() });
    };
    inp.oncancel = () => resolve(null);
    inp.click();
  });
}
