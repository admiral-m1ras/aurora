// Прогоняет эталонные решения всех уровней через физику без рендера.
import { LEVELS } from '../src/game/levels.js';
import { runHeadless } from '../src/game/wave.js';

let ok = true;
for (const level of LEVELS) {
  const t0 = Date.now();
  const empty = runHeadless(level, []);
  const r = runHeadless(level, level.solution);
  const res = r.result;
  const pass = res.win && !empty.result.win;
  ok &&= pass;
  console.log(
    `${pass ? 'OK  ' : 'FAIL'} ${level.id}. ${level.name}: цель ${(res.value * 100).toFixed(0)}% ` +
    `(нужно ${(level.goal.target * 100).toFixed(0)}%), звёзд ${res.stars}, без модулей ${(empty.result.value * 100).toFixed(0)}%, ${Date.now() - t0} мс`
  );
}
if (!ok) process.exit(1);
