// Замер стоимости физики на CPU: сколько мс занимает один кадр (2 шага по 1/120 с) при N частицах.
import { WaveRun } from '../src/game/wave.js';
import { LEVELS } from '../src/game/levels.js';

const base = LEVELS[0];
for (const [species, speed] of [['proton', 5], ['electron', 20]]) {
  const level = { ...base, wave: { ...base.wave, duration: 2, groups: [{ species, count: 2000, speed }] } };
  const run = new WaveRun(level, base.solution);
  // разгоняем, пока все частицы не вылетят и не дойдут до модуля и планеты
  for (let k = 0; k < 120 * 2.6; k++) run.step();
  const alive = run.sim.count;
  const t0 = performance.now();
  const frames = 60;
  for (let k = 0; k < frames * 2; k++) run.step();
  const ms = (performance.now() - t0) / frames;
  console.log(`${species}: активных ${alive}, физика ${ms.toFixed(2)} мс на кадр (60 FPS)`);
}
