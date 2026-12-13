// Система частиц на типизированных массивах. Чистый JS, без рендера.
import { borisStep, substepsFor } from './boris.js';

/** Виды частиц. Масштаб масс условный (см. «Досье» и DECISIONS.md). */
export const SPECIES = [
  { key: 'proton', name: 'протон', q: 1, m: 1 },
  { key: 'electron', name: 'электрон', q: -1, m: 1 / 16 },
  { key: 'helium', name: 'ядро гелия', q: 2, m: 4 },
];
export const SPECIES_ID = { proton: 0, electron: 1, helium: 2 };

export class ParticleSim {
  constructor(capacity = 2400) {
    this.capacity = capacity;
    this.pos = new Float64Array(capacity * 3);
    this.vel = new Float64Array(capacity * 3);
    this.species = new Uint8Array(capacity);
    this.alive = new Uint8Array(capacity);
    this.age = new Float32Array(capacity);
    this.uid = new Int32Array(capacity);
    this.group = new Uint8Array(capacity); // номер группы волны (для целей уровня)
    this.free = [];
    for (let i = capacity - 1; i >= 0; i--) this.free.push(i);
    this.count = 0;
    this.nextUid = 1;
    this._E = [0, 0, 0];
    this._B = [0, 0, 0];
    this.maxAge = 10;
    this.bound = 40;
  }

  reset() {
    this.alive.fill(0);
    this.free.length = 0;
    for (let i = this.capacity - 1; i >= 0; i--) this.free.push(i);
    this.count = 0;
  }

  spawn(sp, x, y, z, vx, vy, vz, group = 0) {
    if (!this.free.length) return -1;
    const i = this.free.pop();
    const o = i * 3;
    this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z;
    this.vel[o] = vx; this.vel[o + 1] = vy; this.vel[o + 2] = vz;
    this.species[i] = sp;
    this.group[i] = group;
    this.alive[i] = 1;
    this.age[i] = 0;
    this.uid[i] = this.nextUid++;
    this.count++;
    return i;
  }

  kill(i) {
    if (!this.alive[i]) return;
    this.alive[i] = 0;
    this.free.push(i);
    this.count--;
  }

  /**
   * Шаг всех частиц.
   * @param {number} dt
   * @param {object} field результат buildField
   * @param {number} sign знак магнитной силы
   * @param {object[]} colliders [{ tag, c:[x,y,z], r }] — первая сфера, которой коснулась частица;
   *   либо кольцо { tag, ring:[r1, r2] } в плоскости y = 0 (кольца Сатурна)
   * @param {(tag:string, i:number)=>void} onEvent вызывается до удаления частицы
   */
  step(dt, field, sign, colliders, onEvent) {
    const { pos, vel, species, alive, age } = this;
    const E = this._E, B = this._B;
    const nc = colliders.length;
    const bound2 = this.bound * this.bound;
    for (let i = 0; i < this.capacity; i++) {
      if (!alive[i]) continue;
      const o = i * 3;
      const sp = SPECIES[species[i]];
      const qm = sp.q / sp.m;
      field.B(pos[o], pos[o + 1], pos[o + 2], B);
      const bm = Math.hypot(B[0], B[1], B[2]);
      const spd = Math.hypot(vel[o], vel[o + 1], vel[o + 2]);
      const n = substepsFor(Math.abs(qm), bm, spd, dt);
      const h = dt / n;
      let dead = null;
      for (let s = 0; s < n; s++) {
        if (s > 0) field.B(pos[o], pos[o + 1], pos[o + 2], B);
        if (field.hasE) field.E(pos[o], pos[o + 1], pos[o + 2], E);
        else { E[0] = 0; E[1] = 0; E[2] = 0; }
        const py = pos[o + 1];
        borisStep(pos, vel, o, qm, E, B, h, sign);
        const x = pos[o], y = pos[o + 1], z = pos[o + 2];
        for (let c = 0; c < nc; c++) {
          const C = colliders[c];
          if (C.ring) {
            if ((py > 0) !== (y > 0)) {
              const rr = Math.hypot(x, z);
              if (rr > C.ring[0] && rr < C.ring[1]) { dead = C.tag; break; }
            }
            continue;
          }
          const dx = x - C.c[0], dy = y - C.c[1], dz = z - C.c[2];
          if (dx * dx + dy * dy + dz * dz < C.r * C.r) { dead = C.tag; break; }
        }
        if (dead) break;
      }
      age[i] += dt;
      if (!dead) {
        const x = pos[o], y = pos[o + 1], z = pos[o + 2];
        if (x * x + y * y + z * z > bound2 || age[i] > this.maxAge) dead = 'escape';
      }
      if (dead) {
        onEvent && onEvent(dead, i);
        this.kill(i);
      }
    }
  }
}

/** Детерминированный генератор случайных чисел. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Кинетическая энергия частицы i. */
export function kinetic(sim, i) {
  const o = i * 3;
  const sp = SPECIES[sim.species[i]];
  const v2 = sim.vel[o] ** 2 + sim.vel[o + 1] ** 2 + sim.vel[o + 2] ** 2;
  return 0.5 * sp.m * v2;
}
