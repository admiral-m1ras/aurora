// Оболочка слотов вокруг планеты. Слот задаётся широтой и долготой;
// долгота 0 — сторона, обращённая к Солнцу (−X), долгота растёт к +Z.

import { TUNING } from './config.js';

export const SHELL_RADIUS = TUNING.shells[0];
export const MODULE_RADIUS = TUNING.moduleRadius;
const SHELL_PREFIX = ['s', 'o', 'u'];
const LATS = [-60, -30, 0, 30, 60];
const LONS = [0, 45, 90, 135, 180, 225, 270, 315];

export function slotPosition(lat, lon, r = SHELL_RADIUS) {
  const la = (lat * Math.PI) / 180, lo = (lon * Math.PI) / 180;
  return [-r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), r * Math.cos(la) * Math.sin(lo)];
}

function makeSlots() {
  const list = [];
  TUNING.shells.forEach((r, k) => {
    const p = SHELL_PREFIX[k];
    for (const lat of LATS) for (const lon of LONS) {
      list.push({ id: `${p}${lat}_${lon}`, lat, lon, shell: k, pos: slotPosition(lat, lon, r) });
    }
    list.push({ id: `${p}90_0`, lat: 90, lon: 0, shell: k, pos: slotPosition(90, 0, r) });
    list.push({ id: `${p}-90_0`, lat: -90, lon: 0, shell: k, pos: slotPosition(-90, 0, r) });
  });
  return list;
}

export const SLOTS = makeSlots();
const PREFIX_SHELL = { s: 0, o: 1, u: 2 };
/** Свободная точка оболочки: тот же формат id («s37_112»), координаты считаются по запросу. */
function parseSlot(id) {
  const m = /^([sou])(-?\d+)_(\d+)$/.exec(id);
  if (!m) return undefined;
  const shell = PREFIX_SHELL[m[1]], r = TUNING.shells[shell];
  const lat = +m[2], lon = +m[3];
  if (r == null || lat < -90 || lat > 90 || lon >= 360) return undefined;
  return { id, lat, lon, shell, free: true, pos: slotPosition(lat, lon, r) };
}
const table = Object.fromEntries(SLOTS.map((s) => [s.id, s]));
/** Слоты по id: сетка из SLOTS и любые свободные точки оболочек (модуль можно перетащить куда угодно). */
export const SLOT_BY_ID = new Proxy(table, {
  get(t, id) {
    if (typeof id !== 'string') return undefined;
    if (!(id in t)) { const s = parseSlot(id); if (!s) return undefined; t[id] = s; }
    return t[id];
  },
});

/** Ближайшая точка оболочки shell к точке p (в целых градусах).
 *  Притяжение: к узлам сетки — в пределах gridDeg, к занятым точкам snapTo — occDeg (чтобы E и B встали в одно место).
 *  Нули — точное размещение без привязки (Shift). */
export function slotNear(shell, p, snapTo = [], gridDeg = 2, occDeg = 5) {
  const r = Math.hypot(p[0], p[1], p[2]) || 1;
  let lat = Math.round((Math.asin(Math.max(-1, Math.min(1, p[1] / r))) * 180) / Math.PI);
  let lon = Math.round((Math.atan2(p[2], -p[0]) * 180) / Math.PI);
  lon = ((lon % 360) + 360) % 360;
  if (Math.abs(lat) === 90) lon = 0;
  const id = `${SHELL_PREFIX[shell]}${lat}_${lon}`;
  // притяжение: узлы сетки этой оболочки и занятые точки (чтобы E и B встали в одно место)
  const here = slotPosition(lat, lon, 1);
  let best = null, bestDeg = Infinity;
  const consider = (cand, lim) => {
    const s = SLOT_BY_ID[cand];
    if (!s || s.shell !== shell || lim <= 0) return;
    const q = slotPosition(s.lat, s.lon, 1);
    const deg = (Math.acos(Math.max(-1, Math.min(1, here[0] * q[0] + here[1] * q[1] + here[2] * q[2]))) * 180) / Math.PI;
    if (deg <= lim && deg < bestDeg) { bestDeg = deg; best = cand; }
  };
  for (const s of SLOTS) if (s.shell === shell) consider(s.id, gridDeg);
  for (const cand of snapTo) consider(cand, occDeg);
  return best ?? id;
}

/** Сдвиг точки оболочки на dLat / dLon градусов (стрелки клавиатуры). */
export function slotShift(id, dLat, dLon) {
  const s = SLOT_BY_ID[id];
  if (!s) return id;
  const lat = Math.max(-90, Math.min(90, s.lat + dLat));
  const lon = Math.abs(lat) === 90 ? 0 : (((s.lon + dLon) % 360) + 360) % 360;
  return `${SHELL_PREFIX[s.shell]}${lat}_${lon}`;
}

/** Подпись слота для людей: «широта +30°, долгота 45°». */
export function slotLabel(id) {
  const s = SLOT_BY_ID[id];
  if (!s) return id;
  const lat = s.lat > 0 ? `+${s.lat}` : `${s.lat}`;
  return `шир. ${lat}°, долг. ${s.lon}°`;
}

/** Превращает раскладку уровня [{slot, axis, strength, kind}] в модули поля. */
export function modulesFromLayout(layout) {
  return layout.map((m) => ({
    kind: m.kind ?? 'B',
    center: SLOT_BY_ID[m.slot].pos,
    radius: MODULE_RADIUS,
    axis: m.axis,
    strength: m.strength,
  }));
}
