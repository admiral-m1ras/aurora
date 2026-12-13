// Баланс «Солнечного шторма»: на какой волне гибнет атмосфера при разной игре.
//   нет     — без модулей;
//   стена   — три модуля силы 2 по сторонам Земли, ни разу не тронутые (лучшая неподвижная раскладка
//             из перебора 1 100 вариантов; её нашёл и ревьюер);
//   эксперт — перед каждой волной щит силы 3 в секторе каждого потока (один поток — можно второй модуль за первым),
//             направление поля — лучшее из четырёх.
// Запуск: node scripts/storm-calib.mjs [волн=24] [seed,seed,...]
import { runHeadless } from '../src/game/wave.js';
import { stormWave, stormLevel, stormDamage, SECTOR_SLOT, SECTOR_STACK, STORM } from '../src/game/storm.js';

const MAXN = +(process.argv[2] ?? 24);
const seeds = (process.argv[3] ?? '1,2,3,4,5,11,22,33,44,55').split(',').map(Number);
const quick = (lv) => ({ ...lv, wave: { ...lv.wave, groups: lv.wave.groups.map((g) => ({ ...g, count: Math.max(8, Math.round(g.count / 3)) })) } });
export const WALL = [{ slot: 's0_0', axis: 2, strength: 2 }, { slot: 's0_45', axis: 2, strength: 2 }, { slot: 's0_315', axis: 2, strength: 2 }];

export function expert(w) {
  const lv = quick(stormLevel(w));
  const slots = [SECTOR_SLOT[w.sector], ...(w.sector2 ? [SECTOR_SLOT[w.sector2]] : [])];
  const axes = [2, 3, 4, 5];
  const combos = slots.length === 1 ? axes.map((a) => [a]) : axes.flatMap((a) => axes.map((b) => [a, b]));
  const lays = combos.map((c) => slots.map((slot, i) => ({ slot, axis: c[i], strength: 3 })));
  if (slots.length === 1) for (const a of axes) lays.push([{ slot: slots[0], axis: a, strength: 3 }, { slot: SECTOR_STACK[w.sector], axis: a, strength: 3 }]);
  let best = null, bd = Infinity;
  for (const lay of lays) {
    const s = runHeadless(lv, lay).score;
    const d = s.surface / (s.totalEnergy || 1);
    if (d < bd) { bd = d; best = lay; }
  }
  return best;
}

/** На какой волне атмосфера кончается (MAXN + 1 — дожила), и сколько её осталось. */
export function survive(seed, policy, maxN = MAXN) {
  let hp = 1;
  for (let n = 1; n <= maxN; n++) {
    const w = stormWave(n, seed);
    const { score: s } = runHeadless(stormLevel(w), policy(w));
    const dmg = (s.surface / (s.totalEnergy || 1)) * stormDamage(n);
    hp -= dmg;
    if (hp <= 0) return { died: n, hp: 0 };
    if (dmg < STORM.clean) hp = Math.min(1, hp + STORM.heal);
  }
  return { died: maxN + 1, hp };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const policies = { 'нет': () => [], 'стена': () => WALL, 'эксперт': expert };
  for (const [name, p] of Object.entries(policies)) {
    const r = seeds.map((s) => survive(s, p));
    const avg = r.reduce((a, x) => a + Math.min(x.died, MAXN), 0) / r.length;
    console.log(`${name.padEnd(8)} средн. ${avg.toFixed(1)} | ${r.map((x) => (x.died > MAXN ? `жив(${Math.round(x.hp * 100)}%)` : x.died)).join(' ')}`);
  }
}
