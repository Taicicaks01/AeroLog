// Uji metrik step response terhadap sistem orde-2 analitik (hasil teori diketahui).
//   ζ = 0.5, ωn = 4 rad/s, step 0 -> 20°
//   Overshoot teori = exp(-ζπ/√(1-ζ²)) = 16.30 %,  peak time = π/(ωn√(1-ζ²)) = 0.907 s
import { stepMetrics, detectSteps } from '../src/lib/analysis.js';
const z = 0.5, wn = 4, A = 20, tStep = 2;
const wd = wn * Math.sqrt(1 - z * z), phi = Math.acos(z);
const t = [], r = [], y = [];
for (let k = 0; k <= 1000; k++) {
  const tk = k * 0.01; t.push(tk);
  const s = tk - tStep;
  r.push(s >= 0 ? A : 0);
  y.push(s >= 0 ? A * (1 - Math.exp(-z * wn * s) / Math.sqrt(1 - z * z) * Math.sin(wd * s + phi)) : 0);
}
const R = { t: Float64Array.from(t), v: r }, Y = { t: Float64Array.from(t), v: y };
const m = stepMetrics(R, Y, tStep, 8, { band: 0.02 });
const OS = Math.exp(-z * Math.PI / Math.sqrt(1 - z * z)) * 100, Tp = Math.PI / wd;
console.log('overshoot', m.overshoot.toFixed(2), 'teori', OS.toFixed(2));
console.log('peakTime ', m.peakTime.toFixed(3), 'teori', Tp.toFixed(3));
console.log('rise10-90', m.riseTime.toFixed(3), ' settling2%', m.settlingTime?.toFixed(3), ' ess', m.ess.toFixed(4));
console.log('IAE', m.iae.toFixed(3), 'ISE', m.ise.toFixed(2), 'ITAE', m.itae.toFixed(3), 'RMSE', m.rmse.toFixed(3));
const ok = Math.abs(m.overshoot - OS) < 0.3 && Math.abs(m.peakTime - Tp) < 0.02;
console.log('detectSteps:', JSON.stringify(detectSteps(R)));
console.log(ok ? 'PASS' : 'FAIL'); process.exit(ok ? 0 : 1);
