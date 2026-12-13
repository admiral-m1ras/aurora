// Баланс «Солнечного шторма»: доля энергии волны в поверхность (урон) и в овалы (очки)
// без модулей, с одним модулем-щитом в нужном секторе и со статичной «стеной» из трёх модулей силы 2.
import { runHeadless } from '../src/game/wave.js';
import { stormWave, stormLevel, stormDamage, SECTOR_SLOT } from '../src/game/storm.js';

const N = +(process.argv[2] ?? 10), seed = +(process.argv[3] ?? 1);
const f = (x) => `${Math.round(x * 100)}%`.padStart(4);
const wall = [{ slot: 's0_0', axis: 2, strength: 2 }, { slot: 's0_45', axis: 2, strength: 2 }, { slot: 's0_315', axis: 2, strength: 2 }];
let hpNone = 1, hpWall = 1;
for (let n = 1; n <= N; n++) {
  const w = stormWave(n, seed);
  const lv = stormLevel(w);
  const run = (layout) => { const { score: s } = runHeadless(lv, layout); const T = s.totalEnergy || 1; return { o: (s.north + s.south) / T, s: s.surface / T }; };
  const none = run([]);
  const shield = [{ slot: SECTOR_SLOT[w.sector], axis: 2, strength: 3 }];
  if (w.sector2) shield.push({ slot: SECTOR_SLOT[w.sector2], axis: 2, strength: 3 });
  const one = run(shield);
  const wl = run(wall);
  hpNone -= none.s * stormDamage(n); hpWall -= wl.s * stormDamage(n);
  console.log(`${String(n).padStart(2)} ${w.title.padEnd(22)} ${w.sector.padEnd(5)} | нет: урон ${f(none.s * stormDamage(n))} | щит: урон ${f(one.s * stormDamage(n))} овал ${f(one.o)} | стена: урон ${f(wl.s * stormDamage(n))} | атм. без модулей ${f(Math.max(0, hpNone))}, стена ${f(Math.max(0, hpWall))}`);
}
