// Pengaturan pengguna yang disimpan di localStorage. Semua kunci berawalan "aerolog."
// dan setiap akses dibungkus try/catch (localStorage bisa tidak tersedia / diblokir),
// sehingga aplikasi tetap jalan dengan nilai bawaan.
const PREFIX = 'aerolog.';

export function getPref(key, def) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null) return def;
    const v = JSON.parse(raw);
    return v === null || v === undefined ? def : v;
  } catch {
    return def;
  }
}

export function setPref(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* abaikan */ }
}

/** Hapus semua kunci yang berawalan aerolog.<prefix> */
export function clearPrefs(prefix) {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX + prefix)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch { /* abaikan */ }
}

// Status tour: aerolog.tour.auto (bool, bawaan true) dan aerolog.tour.seen.<id> (bool).
export const tourPrefs = {
  auto: () => getPref('tour.auto', true) !== false,
  setAuto: (on) => setPref('tour.auto', !!on),
  seen: (id) => getPref(`tour.seen.${id}`, false) === true,
  markSeen: (id) => setPref(`tour.seen.${id}`, true),
  resetSeen: () => clearPrefs('tour.seen.'),
};
