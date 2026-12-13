// Волна солнечного ветра: расписание выпуска частиц, подсчёт попаданий, итог уровня.
// Один и тот же код работает в игре и в безрендерной проверке уровней.
import { ParticleSim, SPECIES, SPECIES_ID, mulberry32, kinetic } from '../physics/sim.js';
import { buildField, magLatitude, magLongitude } from '../physics/fields.js';
import { modulesFromLayout } from './slots.js';
import { PLANETS } from './planets.js';
import { TUNING } from './config.js';

export const PHYS_DT = 1 / 120;
export const OVAL_LAT = 65; // полярный овал: магнитная широта выше 65°
export const FIELD_UNITS = { bUnit: TUNING.bUnit, eUnit: TUNING.eUnit };

/** Расписание: заранее вычисленный список частиц волны. */
/** Базис пучка: направление d и две оси диска u, w. Пучок вдоль X: оси диска — Y и Z. */
export function beamBasis(src) {
  const d0 = src.dir ?? [1, 0, 0];
  const dl = Math.hypot(d0[0], d0[1], d0[2]);
  const d = [d0[0] / dl, d0[1] / dl, d0[2] / dl];
  if (Math.abs(d[0]) > 0.99) return { d, u: [0, 1, 0], w: [0, 0, 1], along: true };
  let u = [-d[1], d[0], 0];
  if (Math.hypot(u[0], u[1]) < 1e-6) u = [0, d[2], -d[1]];
  const ul = Math.hypot(...u);
  u = u.map((x) => x / ul);
  const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  return { d, u, w, along: false };
}

/** Препятствия уровня для симуляции: планета, кольца, спутники, детектор. */
export function levelColliders(level, planet) {
  const list = [{ tag: 'planet', c: [0, 0, 0], r: planet.hitR ?? planet.R }];
  for (const sat of level.satellites ?? []) list.push({ tag: 'sat', c: sat.pos, r: sat.r });
  if (planet.rings) list.push({ tag: 'ring', ring: [planet.rings.inner, planet.rings.outer] });
  if (level.gate) list.push({ tag: 'gate', c: level.gate.pos, r: level.gate.r });
  return list;
}

export function makeSchedule(wave, seed = 1) {
  const rnd = mulberry32(seed);
  const list = [];
  const src = wave.source;
  // направление пучка: по умолчанию от Солнца (+X); диск пучка перпендикулярен ему
  const base = beamBasis(src);
  wave.groups.forEach((g, gi) => {
    // у группы может быть своё направление (наискосок — в «Солнечном шторме»)
    const { d: [dx, dy, dz], u: [ux, uy, uz], w: [wx, wy, wz], along } = g.dir ? beamBasis({ dir: g.dir }) : base;
    const sp = SPECIES_ID[g.species];
    const t0 = g.delay ?? 0;
    const dur = g.duration ?? wave.duration;
    const cx = g.x ?? src.x, cy = g.y ?? src.y, cz = g.z ?? src.z;
    for (let k = 0; k < g.count; k++) {
      const t = t0 + ((k + rnd()) / g.count) * dur;
      // равномерно по диску пучка
      const ang = rnd() * Math.PI * 2;
      const rr = src.radius * Math.sqrt(rnd());
      const a = rr * Math.cos(ang), b = rr * Math.sin(ang);
      const v = g.speed * (1 + (rnd() - 0.5) * (wave.speedSpread ?? 0.04));
      const sx = (rnd() - 0.5) * (wave.angleSpread ?? 0.02);
      const sz = (rnd() - 0.5) * (wave.angleSpread ?? 0.02);
      if (along) {
        list.push({ t, sp, g: gi, x: cx, y: cy + a, z: cz + b, vx: v * dx, vy: v * sx, vz: v * sz });
      } else {
        list.push({
          t, sp, g: gi,
          x: cx + a * ux + b * wx, y: cy + a * uy + b * wy, z: cz + a * uz + b * wz,
          vx: v * (dx + sx * ux + sz * wx), vy: v * (dy + sx * uy + sz * wy), vz: v * (dz + sx * uz + sz * wz),
        });
      }
    }
  });
  list.sort((a, b) => a.t - b.t);
  return list;
}

/** Пустой счёт нужной формы — для шкал до пуска волны. */
export function emptyScore(level) {
  const z = () => level.wave.groups.map(() => 0);
  return {
    emitted: 0, totalEnergy: 1, north: 0, south: 0, northBy: [0, 0, 0], southBy: [0, 0, 0], surface: 0, escaped: 0,
    hits: 0, totalBy: [1, 1, 1], protected: 0, satHits: 0, ring: 0,
    gCount: z(), gEnergy: z(), gNorth: z(), gSouth: z(), gGate: z(), gSurf: z(),
  };
}

/** Состояние одной волны: симуляция, расписание, счёт. */
export class WaveRun {
  constructor(level, layout, opts = {}) {
    this.level = level;
    this.planet = PLANETS[level.planet];
    this.sign = opts.sign ?? 1;
    // моменты переворота знака силы (для безрендерной проверки уровня 10)
    this.flips = [...(opts.flips ?? [])].sort((a, b) => a - b);
    this.flipCount = 0;
    this.sim = opts.sim ?? new ParticleSim(opts.capacity ?? 2400);
    this.sim.reset();
    this.setLayout(layout);
    this.schedule = makeSchedule(level.wave, opts.seed ?? level.seed ?? 7);
    this.next = 0;
    this.time = 0;
    this.onDeposit = opts.onDeposit ?? null; // (pole, maglon, energy, species)
    this.onSpawn = opts.onSpawn ?? null;
    this.onDeath = opts.onDeath ?? null;
    const sp = this.schedule;
    this.score = {
      emitted: 0, totalEnergy: 0,
      north: 0, south: 0, // энергия в овалах
      northBy: [0, 0, 0], southBy: [0, 0, 0],
      surface: 0, // попали в планету вне овалов
      escaped: 0,
      hits: 0,
      totalBy: [0, 0, 0],
      protected: 0, // энергия, попавшая в то, что надо защитить
      satHits: 0,
      ring: 0, // энергия, поглощённая кольцами
      // по группам волны: число частиц, энергия, энергия в овалах, попадания в детектор
      gCount: level.wave.groups.map(() => 0),
      gEnergy: level.wave.groups.map(() => 0),
      gNorth: level.wave.groups.map(() => 0),
      gSouth: level.wave.groups.map(() => 0),
      gGate: level.wave.groups.map(() => 0),
      gSurf: level.wave.groups.map(() => 0),
    };
    for (const p of sp) {
      const e = 0.5 * SPECIES[p.sp].m * (p.vx * p.vx + p.vy * p.vy + p.vz * p.vz);
      this.score.totalEnergy += e;
      this.score.totalBy[p.sp] += e;
      this.score.gCount[p.g]++;
      this.score.gEnergy[p.g] += e;
    }
    this.colliders = levelColliders(level, this.planet);
    this.protectPlanet = level.goal.type === 'shield' && level.goal.protect === 'atmosphere';
    this._event = (tag, i) => this.handleEvent(tag, i);
  }

  setLayout(layout) {
    this.layout = layout;
    this.field = buildField(this.planet, modulesFromLayout(layout), FIELD_UNITS);
  }

  get spawnDone() { return this.next >= this.schedule.length; }
  get finished() { return this.spawnDone && this.sim.count === 0; }

  handleEvent(tag, i) {
    const s = this.score;
    const sim = this.sim;
    const sp = sim.species[i];
    const gi = sim.group[i];
    const e = kinetic(sim, i);
    if (tag === 'planet') {
      const o = i * 3;
      const x = sim.pos[o], y = sim.pos[o + 1], z = sim.pos[o + 2];
      const lat = magLatitude(this.field, x, y, z);
      s.hits++;
      if (this.protectPlanet) s.protected += e;
      if (lat >= OVAL_LAT) { s.north += e; s.northBy[sp] += e; s.gNorth[gi] += e; this.onDeposit && this.onDeposit(0, magLongitude(this.field, x, y, z), e, sp); }
      else if (lat <= -OVAL_LAT) { s.south += e; s.southBy[sp] += e; s.gSouth[gi] += e; this.onDeposit && this.onDeposit(1, magLongitude(this.field, x, y, z), e, sp); }
      else { s.surface += e; s.gSurf[gi] += e; }
    } else if (tag === 'sat') {
      s.satHits++;
      s.protected += e;
    } else if (tag === 'ring') {
      s.ring += e;
    } else if (tag === 'gate') {
      s.gGate[gi]++;
    } else {
      s.escaped += e;
    }
    this.onDeath && this.onDeath(tag, i);
  }

  /** Переворот знака магнитной силы: F = q·(E ± v×B). */
  flip() { this.sign = -this.sign; this.flipCount++; }

  /** Один физический шаг PHYS_DT. */
  step() {
    const sim = this.sim;
    while (this.flips.length && this.flips[0] <= this.time) { this.flips.shift(); this.flip(); }
    while (this.next < this.schedule.length && this.schedule[this.next].t <= this.time) {
      const p = this.schedule[this.next++];
      const i = sim.spawn(p.sp, p.x, p.y, p.z, p.vx, p.vy, p.vz, p.g);
      this.score.emitted++;
      if (i >= 0 && this.onSpawn) this.onSpawn(i);
    }
    sim.step(PHYS_DT, this.field, this.sign, this.colliders, this._event);
    this.time += PHYS_DT;
  }
}

/**
 * Доли по частям волны (уровень 10): для части с полюсом — энергия в нужном овале / энергия части;
 * для части с avoid — доля энергии, попавшей в планету (чем меньше, тем лучше).
 */
export function partValues(level, score) {
  const g = level.goal;
  return g.parts.map((part, k) => {
    let got = 0, tot = 0;
    level.wave.groups.forEach((gr, gi) => {
      if ((gr.part ?? 0) !== k) return;
      tot += score.gEnergy[gi];
      if (part.avoid) { got += score.gNorth[gi] + score.gSouth[gi] + score.gSurf[gi]; return; }
      got += part.pole === 'north' ? score.gNorth[gi] : part.pole === 'south' ? score.gSouth[gi] : score.gNorth[gi] + score.gSouth[gi];
    });
    return tot ? got / tot : 0;
  });
}

/** Детектор (уровень 7): доля нужных и лишних частиц, попавших в него (по числу частиц). */
export function selectorValues(level, score) {
  let good = 0, goodN = 0, bad = 0, badN = 0;
  level.wave.groups.forEach((gr, gi) => {
    if (gr.good) { good += score.gGate[gi]; goodN += score.gCount[gi]; }
    else { bad += score.gGate[gi]; badN += score.gCount[gi]; }
  });
  return { good: goodN ? good / goodN : 0, bad: badN ? bad / badN : 0 };
}

/** Оценка уровня по счёту. Возвращает прогресс (0..1+), победу и звёзды. */
export function evaluate(level, score, layout, final) {
  const g = level.goal;
  const T = score.totalEnergy || 1;
  let value = 0;
  let extraOk = true, extraHigh = true;
  let split = null; // для разделения зарядов: [протоны на севере, электроны на юге]
  if (g.type === 'aurora' && g.parts) {
    // несколько частей волны: у одних — свой полюс (считается худшая), другие должны пройти мимо планеты
    const pv = partValues(level, score);
    value = Math.min(...pv.filter((_, k) => !g.parts[k].avoid));
    g.parts.forEach((p, k) => {
      if (!p.avoid) return;
      extraOk &&= pv[k] <= p.max;
      extraHigh &&= pv[k] <= p.max / 2;
    });
  } else if (g.type === 'aurora' && g.each) {
    // каждый вид частиц по отдельности: считается худший
    value = Infinity;
    for (let sp = 0; sp < 3; sp++) {
      const t = score.totalBy[sp];
      if (!t) continue;
      const got = g.pole === 'north' ? score.northBy[sp] : g.pole === 'south' ? score.southBy[sp] : score.northBy[sp] + score.southBy[sp];
      value = Math.min(value, got / t);
    }
    if (value === Infinity) value = 0;
  } else if (g.type === 'aurora' && g.pole === 'both' && g.balance) {
    // оба полюса одинаково: считается более слабый
    value = Math.min(score.north, score.south) / T * 2;
  } else if (g.type === 'aurora') {
    if (g.pole === 'north') value = score.north / T;
    else if (g.pole === 'south') value = score.south / T;
    else value = (score.north + score.south) / T;
  } else if (g.type === 'shield') {
    value = score.protected / T;
  } else if (g.type === 'split') {
    // протоны — на север, электроны — на юг; считается худший из двух
    const tp = score.totalBy[0] || 1, te = score.totalBy[1] || 1;
    split = [score.northBy[0] / tp, score.southBy[1] / te];
    value = Math.min(...split);
  } else if (g.type === 'selector') {
    // нужная скорость — в детектор, лишние — мимо
    const sv = selectorValues(level, score);
    value = sv.good;
    extraOk = sv.bad <= g.maxBad;
    extraHigh = sv.bad <= g.maxBad / 2;
  }
  const lower = g.type === 'shield'; // для щита чем меньше, тем лучше
  const progress = lower ? (final ? 1 : 0) : value / g.target;
  const win = (lower ? value <= g.target : value >= g.target) && extraOk;
  const lossFrac = score.surface / T;
  const stars = !final || !win ? 0 : 1
    + (layout.length <= level.budget.par ? 1 : 0)
    + ((lower ? value <= g.high : value >= g.high) && extraHigh ? 1 : 0);
  return { value, progress, win, lossFrac, stars, final, ...(split ? { split } : {}) };
}

/** Безрендерный прогон уровня до конца волны. */
export function runHeadless(level, layout, opts = {}) {
  const run = new WaveRun(level, layout, opts);
  const last = Math.max(level.wave.duration, ...level.wave.groups.map((g) => (g.delay ?? 0) + (g.duration ?? level.wave.duration)));
  const maxSteps = Math.ceil((last + 30) / PHYS_DT);
  let k = 0;
  while (!run.finished && k < maxSteps) { run.step(); k++; }
  return { score: run.score, result: evaluate(level, run.score, layout, true), time: run.time };
}
