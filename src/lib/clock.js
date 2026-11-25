// Jam replay global (waktu kursor, play/pause, kecepatan) sebagai external store
// sehingga panel-panel bisa berlangganan tanpa me-render ulang seluruh App.
import { useSyncExternalStore } from 'react';
let state = { t: 0, playing: false, speed: 1, duration: 0 };
const listeners = new Set();
export const clock = {
  get: () => state,
  set(patch) {
    state = { ...state, ...patch };
    if (state.t < 0) state.t = 0;
    if (state.duration && state.t > state.duration) state.t = state.duration;
    listeners.forEach((l) => l());
  },
  subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
};
export function useClock(sel = (s) => s) {
  return useSyncExternalStore(clock.subscribe, () => sel(state));
}
export const fmtTime = (s) => {
  if (!Number.isFinite(s)) return '--:--';
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};
