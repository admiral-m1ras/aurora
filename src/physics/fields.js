// Поля сцены: диполь планеты, пятна намагниченной коры (Марс) и модули игрока.
// Всё описывается простыми объектами-данными, чтобы уровни можно было
// хранить в JSON и прогонять без рендера.

/** Нормирует вектор (новый массив). */
export function norm3(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** smoothstep как в GLSL. */
export function smoothstep(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Доля радиуса модуля, где поле ещё полное; дальше — плавный спад до нуля. */
export const MODULE_CORE = 0.7;

/** Вес поля модуля на расстоянии d от центра при радиусе a. */
export function moduleWeight(d, a) {
  return 1 - smoothstep(MODULE_CORE * a, a, d);
}

/** Шесть осей, по которым можно направить поле модуля. */
export const AXES = [
  { v: [1, 0, 0], name: '+X', hint: 'от Солнца' },
  { v: [-1, 0, 0], name: '−X', hint: 'к Солнцу' },
  { v: [0, 1, 0], name: '+Y', hint: 'на север' },
  { v: [0, -1, 0], name: '−Y', hint: 'на юг' },
  { v: [0, 0, 1], name: '+Z', hint: 'к точке старта корабля' },
  { v: [0, 0, -1], name: '−Z', hint: 'от точки старта корабля' },
];

/**
 * Собирает функцию поля.
 * @param {object} planet  { R, B0, axis, polarity, offset, patches? }
 * @param {object[]} modules [{ kind:'B'|'E', center, radius, axis (индекс AXES), strength }]
 * @param {object} units { bUnit, eUnit } — поле одного деления силы модуля
 */
export function buildField(planet, modules = [], units = { bUnit: 1, eUnit: 1 }) {
  const R = planet.R ?? 1;
  const B0 = planet.B0 ?? 0;
  const ax = norm3(planet.axis ?? [0, 1, 0]);
  const pol = planet.polarity ?? 1;
  const mx = ax[0] * pol, my = ax[1] * pol, mz = ax[2] * pol;
  const off = planet.offset ?? [0, 0, 0];
  const ox = off[0], oy = off[1], oz = off[2];
  const R3B0 = B0 * R * R * R;
  // радиус смягчения: внутри него поле не растёт. У смещённых диполей он меньше R,
  // иначе пропала бы сильная сторона поля у поверхности.
  const Rc = planet.coreR ?? R;

  // Однородные области: модули игрока и пятна коры. Храним плоско для скорости.
  const regionsB = [];
  const regionsE = [];
  for (const p of planet.patches ?? []) {
    const d = norm3(p.dir);
    regionsB.push([p.center[0], p.center[1], p.center[2], p.radius, d[0] * p.B, d[1] * p.B, d[2] * p.B]);
  }
  for (const m of modules) {
    const d = AXES[m.axis].v;
    const a = m.radius;
    if (m.kind === 'E') {
      const s = m.strength * units.eUnit;
      regionsE.push([m.center[0], m.center[1], m.center[2], a, d[0] * s, d[1] * s, d[2] * s]);
    } else {
      const s = m.strength * units.bUnit;
      regionsB.push([m.center[0], m.center[1], m.center[2], a, d[0] * s, d[1] * s, d[2] * s]);
    }
  }
  const nB = regionsB.length, nE = regionsE.length;
  const fB = new Float64Array(nB * 7);
  regionsB.forEach((r, i) => fB.set(r, i * 7));
  const fE = new Float64Array(nE * 7);
  regionsE.forEach((r, i) => fE.set(r, i * 7));

  function addRegions(arr, n, x, y, z, out) {
    for (let k = 0; k < n; k++) {
      const o = k * 7;
      const dx = x - arr[o], dy = y - arr[o + 1], dz = z - arr[o + 2];
      const a = arr[o + 3];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= a * a) continue;
      const w = moduleWeight(Math.sqrt(d2), a);
      out[0] += w * arr[o + 4];
      out[1] += w * arr[o + 5];
      out[2] += w * arr[o + 6];
    }
  }

  /** Магнитное поле в точке; результат в out [Bx,By,Bz]. */
  function B(x, y, z, out) {
    out[0] = 0; out[1] = 0; out[2] = 0;
    if (B0 !== 0) {
      const rx = x - ox, ry = y - oy, rz = z - oz;
      let r = Math.sqrt(rx * rx + ry * ry + rz * rz);
      if (r < 1e-9) r = 1e-9;
      const ux = rx / r, uy = ry / r, uz = rz / r;
      const re = r < Rc ? Rc : r; // смягчение: поле не растёт внутри планеты
      const f = R3B0 / (re * re * re);
      const md = mx * ux + my * uy + mz * uz;
      out[0] = f * (3 * md * ux - mx);
      out[1] = f * (3 * md * uy - my);
      out[2] = f * (3 * md * uz - mz);
    }
    if (nB) addRegions(fB, nB, x, y, z, out);
    return out;
  }

  /** Электрическое поле в точке. */
  function E(x, y, z, out) {
    out[0] = 0; out[1] = 0; out[2] = 0;
    if (nE) addRegions(fE, nE, x, y, z, out);
    return out;
  }

  return { B, E, hasE: nE > 0, R, B0, axis: ax, offset: off };
}

/** Магнитная широта точки (градусы) относительно оси диполя, со знаком: + север. */
export function magLatitude(field, x, y, z) {
  const o = field.offset, a = field.axis;
  const rx = x - o[0], ry = y - o[1], rz = z - o[2];
  const r = Math.hypot(rx, ry, rz) || 1;
  const s = (rx * a[0] + ry * a[1] + rz * a[2]) / r;
  return (Math.asin(Math.max(-1, Math.min(1, s))) * 180) / Math.PI;
}

/** Магнитная долгота (радианы, 0..2π) — угол вокруг оси диполя. */
export function magLongitude(field, x, y, z) {
  const a = field.axis;
  // базис в плоскости магнитного экватора
  let ex = [1, 0, 0];
  if (Math.abs(a[0]) > 0.9) ex = [0, 0, 1];
  const d = ex[0] * a[0] + ex[1] * a[1] + ex[2] * a[2];
  const e1 = norm3([ex[0] - d * a[0], ex[1] - d * a[1], ex[2] - d * a[2]]);
  const e2 = [a[1] * e1[2] - a[2] * e1[1], a[2] * e1[0] - a[0] * e1[2], a[0] * e1[1] - a[1] * e1[0]];
  const o = field.offset;
  const rx = x - o[0], ry = y - o[1], rz = z - o[2];
  let ang = Math.atan2(rx * e2[0] + ry * e2[1] + rz * e2[2], rx * e1[0] + ry * e1[1] + rz * e1[2]);
  if (ang < 0) ang += Math.PI * 2;
  return ang;
}

/** Базис магнитной системы (ось, e1, e2) — для рендера овалов. */
export function magBasis(axis) {
  const a = norm3(axis);
  let ex = [1, 0, 0];
  if (Math.abs(a[0]) > 0.9) ex = [0, 0, 1];
  const d = ex[0] * a[0] + ex[1] * a[1] + ex[2] * a[2];
  const e1 = norm3([ex[0] - d * a[0], ex[1] - d * a[1], ex[2] - d * a[2]]);
  const e2 = [a[1] * e1[2] - a[2] * e1[1], a[2] * e1[0] - a[0] * e1[2], a[0] * e1[1] - a[1] * e1[0]];
  return { a, e1, e2 };
}
