import { parseDataflash } from './dfparser.js';
self.onmessage = (e) => {
  const { buffer, name } = e.data;
  try {
    const r = parseDataflash(buffer, (p) => self.postMessage({ type: 'progress', p }));
    self.postMessage({ type: 'done', result: r, name });
  } catch (err) {
    self.postMessage({ type: 'error', error: String(err?.stack || err) });
  }
};
