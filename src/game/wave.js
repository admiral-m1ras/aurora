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
export function makeSchedule(wave, seed = 1) {
  const rnd = mulberry32(seed);
  const list = [];
  const src = wave.source;
  for (const g of wave.groups) {
    const sp = SPECIES_ID[g.species];
    const t0 = g.delay ?? 0;
    const dur = g.duration ?? wave.duration;
    for (let k = 0; k < g.count; k++) {
      const t = t0 + ((k + rnd()) / g.count) * dur;
      // равномерно по диску пучка в плоскости YZ
      const ang = rnd() * Math.PI * 2;
      const rr = src.radius * Math.sqrt(rnd());
      const y = (g.y ?? src.y) + rr * Math.cos(ang);
      const z = (g.z ?? src.z) + rr * Math.sin(ang);
      const v = g.speed * (1 + (rnd() - 0.5) * (wave.speedSpread ?? 0.04));
      const sx = (rnd() - 0.5) * (wave.angleSpread ?? 0.02);
      const sz = (rnd() - 0.5) * (wave.angleSpread ?? 0.02);
      list.push({ t, sp, x: src.x, y, z, vx: v, vy: v * sx, vz: v * sz });
    }
  }
  list.sort((a, b) => a.t - b.t);
  return list;
}

/** Состояние одной волны: симуляция, расписание, счёт. */
export class WaveRun {
  constructor(level, layout, opts = {}) {
    this.level = level;
    this.planet = PLANETS[level.planet];
    this.sign = opts.sign ?? 1;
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
    };
    for (const p of sp) {
      const e = 0.5 * SPECIES[p.sp].m * (p.vx * p.vx + p.vy * p.vy + p.vz * p.vz);
      this.score.totalEnergy += e;
      this.score.totalBy[p.sp] += e;
    }
    this.colliders = [{ tag: 'planet', c: [0, 0, 0], r: this.planet.hitR ?? this.planet.R }];
    for (const sat of level.satellites ?? []) this.colliders.push({ tag: 'sat', c: sat.pos, r: sat.r });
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
    const e = kinetic(sim, i);
    if (tag === 'planet') {
      const o = i * 3;
      const x = sim.pos[o], y = sim.pos[o + 1], z = sim.pos[o + 2];
      const lat = magLatitude(this.field, x, y, z);
      s.hits++;
      if (this.protectPlanet) s.protected += e;
      if (lat >= OVAL_LAT) { s.north += e; s.northBy[sp] += e; this.onDeposit && this.onDeposit(0, magLongitude(this.field, x, y, z), e, sp); }
      else if (lat <= -OVAL_LAT) { s.south += e; s.southBy[sp] += e; this.onDeposit && this.onDeposit(1, magLongitude(this.field, x, y, z), e, sp); }
      else s.surface += e;
    } else if (tag === 'sat') {
      s.satHits++;
      s.protected += e;
    } else {
      s.escaped += e;
    }
    this.onDeath && this.onDeath(tag, i);
  }

  /** Один физический шаг PHYS_DT. */
  step() {
    const sim = this.sim;
    while (this.next < this.schedule.length && this.schedule[this.next].t <= this.time) {
      const p = this.schedule[this.next++];
      const i = sim.spawn(p.sp, p.x, p.y, p.z, p.vx, p.vy, p.vz);
      this.score.emitted++;
      if (i >= 0 && this.onSpawn) this.onSpawn(i);
    }
    sim.step(PHYS_DT, this.field, this.sign, this.colliders, this._event);
    this.time += PHYS_DT;
  }
}

/** Оценка уровня по счёту. Возвращает прогресс (0..1+), победу и звёзды. */
export function evaluate(level, score, layout, final) {
  const g = level.goal;
  const T = score.totalEnergy || 1;
  let value = 0;
  if (g.type === 'aurora' && g.each) {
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
    value = Math.min(score.northBy[0] / tp, score.southBy[1] / te);
  }
  const lower = g.type === 'shield'; // для щита чем меньше, тем лучше
  const progress = lower ? (final ? 1 : 0) : value / g.target;
  const win = lower ? value <= g.target : value >= g.target;
  const lossFrac = score.surface / T;
  const stars = !final || !win ? 0 : 1
    + (layout.length <= level.budget.par ? 1 : 0)
    + ((lower ? value <= g.high : value >= g.high) ? 1 : 0);
  return { value, progress, win, lossFrac, stars, final };
}

/** Безрендерный прогон уровня до конца волны. */
export function runHeadless(level, layout, opts = {}) {
  const run = new WaveRun(level, layout, opts);
  const maxSteps = Math.ceil((level.wave.duration + 30) / PHYS_DT);
  let k = 0;
  while (!run.finished && k < maxSteps) { run.step(); k++; }
  return { score: run.score, result: evaluate(level, run.score, layout, true), time: run.time };
}
