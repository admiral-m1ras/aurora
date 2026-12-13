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
export const SLOT_BY_ID = Object.fromEntries(SLOTS.map((s) => [s.id, s]));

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
