// Nama flight mode ArduPilot per jenis wahana (sumber: dokumentasi ArduPilot).
export const PLANE_MODES = {
  0: 'MANUAL', 1: 'CIRCLE', 2: 'STABILIZE', 3: 'TRAINING', 4: 'ACRO', 5: 'FBWA', 6: 'FBWB', 7: 'CRUISE',
  8: 'AUTOTUNE', 10: 'AUTO', 11: 'RTL', 12: 'LOITER', 13: 'TAKEOFF', 14: 'AVOID_ADSB', 15: 'GUIDED',
  17: 'QSTABILIZE', 18: 'QHOVER', 19: 'QLOITER', 20: 'QLAND', 21: 'QRTL', 22: 'QAUTOTUNE', 23: 'QACRO',
  24: 'THERMAL', 25: 'LOITER_ALT_QLAND',
};
export const COPTER_MODES = {
  0: 'STABILIZE', 1: 'ACRO', 2: 'ALT_HOLD', 3: 'AUTO', 4: 'GUIDED', 5: 'LOITER', 6: 'RTL', 7: 'CIRCLE',
  9: 'LAND', 11: 'DRIFT', 13: 'SPORT', 14: 'FLIP', 15: 'AUTOTUNE', 16: 'POSHOLD', 17: 'BRAKE', 18: 'THROW',
  19: 'AVOID_ADSB', 20: 'GUIDED_NOGPS', 21: 'SMART_RTL', 22: 'FLOWHOLD', 23: 'FOLLOW', 24: 'ZIGZAG',
  25: 'SYSTEMID', 26: 'AUTOROTATE', 27: 'AUTO_RTL',
};
export const ROVER_MODES = { 0: 'MANUAL', 1: 'ACRO', 3: 'STEERING', 4: 'HOLD', 5: 'LOITER', 6: 'FOLLOW', 7: 'SIMPLE', 10: 'AUTO', 11: 'RTL', 12: 'SMART_RTL', 15: 'GUIDED' };

export function detectVehicle(log) {
  const texts = [];
  const V = log.types.VER;
  if (V?.cols.FWS) texts.push(V.cols.FWS[0]);
  const M = log.types.MSG;
  if (M) for (let k = 0; k < Math.min(M.rows, 30); k++) texts.push(M.cols.Message[k]);
  const s = texts.join(' ');
  if (/ArduCopter|Copter/i.test(s)) return 'copter';
  if (/Rover/i.test(s)) return 'rover';
  if (/ArduPlane|Plane/i.test(s)) return 'plane';
  return log.types.CTUN?.cols?.NavRoll ? 'plane' : 'copter';
}

export function modeName(vehicle, num) {
  const t = vehicle === 'copter' ? COPTER_MODES : vehicle === 'rover' ? ROVER_MODES : PLANE_MODES;
  return t[num] ?? `MODE ${num}`;
}

// Warna segmen mode di timeline dan lintasan.
const MODE_COLORS = {
  MANUAL: '#e5484d', STABILIZE: '#f76b15', FBWA: '#30a46c', FBWB: '#46a758', CRUISE: '#0090ff',
  AUTO: '#8e4ec6', RTL: '#ffb224', LOITER: '#12a594', CIRCLE: '#d6409f', TAKEOFF: '#3e63dd', GUIDED: '#00a2c7',
  ACRO: '#e54666', AUTOTUNE: '#ab4aba', TRAINING: '#ad7f58', ALT_HOLD: '#30a46c', LAND: '#ffb224', POSHOLD: '#12a594',
};
export function modeColor(name) {
  if (MODE_COLORS[name]) return MODE_COLORS[name];
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 60% 55%)`;
}

export const MAV_CMD = { 16: 'WAYPOINT', 17: 'LOITER_UNLIM', 18: 'LOITER_TURNS', 19: 'LOITER_TIME', 20: 'RTL', 21: 'LAND', 22: 'TAKEOFF', 177: 'DO_JUMP', 178: 'DO_CHANGE_SPEED', 183: 'DO_SET_SERVO' };
