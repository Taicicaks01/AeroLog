// Memuat file log di Web Worker agar UI tidak membeku.
import { FlightLog } from './logmodel.js';
import { buildAlerts } from './alerts.js';
let nextId = 1;
export function loadLogBuffer(buffer, name, onProgress) {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./parser.worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'progress') onProgress?.(m.p);
      else if (m.type === 'done') { w.terminate(); const L = new FlightLog(m.result, name, nextId++);
        L.alerts = buildAlerts(L);
        L.alertTimes = Float64Array.from(L.alerts, (a) => a.t);
        resolve(L); }
      else if (m.type === 'error') { w.terminate(); reject(new Error(m.error)); }
    };
    w.onerror = (e) => { w.terminate(); reject(new Error(e.message)); };
    w.postMessage({ buffer, name }, [buffer]);
  });
}
