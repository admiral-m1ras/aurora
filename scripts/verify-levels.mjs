// Прогоняет эталонные решения всех уровней через физику без рендера.
// Для уровня с рычагом «Знак силы» решение содержит моменты переворота (flips).
import { LEVELS } from '../src/game/levels.js';
import { runHeadless, selectorValues } from '../src/game/wave.js';

let ok = true;
for (const level of LEVELS) {
  const t0 = Date.now();
  const empty = runHeadless(level, []);
  const r = runHeadless(level, level.solution, { flips: level.flips });
  const res = r.result;
  let pass = res.win && !empty.result.win;
  let note = '';
  if (level.goal.type === 'selector') {
    const pct = (x) => `${(x * 100).toFixed(0)}%`;
    note = `, лишних ${pct(selectorValues(level, r.score).bad)} (без модулей ${pct(selectorValues(level, empty.score).bad)})`;
  }
  if (level.flips?.length) {
    // без переворота знака то же решение не должно проходить
    const noFlip = runHeadless(level, level.solution);
    pass &&= !noFlip.result.win;
    note = `, без рычага ${(noFlip.result.value * 100).toFixed(0)}%`;
  }
  ok &&= pass;
  console.log(
    `${pass ? 'OK  ' : 'FAIL'} ${level.id}. ${level.name}: цель ${(res.value * 100).toFixed(0)}% ` +
    `(нужно ${(level.goal.target * 100).toFixed(0)}%), звёзд ${res.stars}, без модулей ${(empty.result.value * 100).toFixed(0)}%${note}, ${Date.now() - t0} мс`
  );
}
if (!ok) process.exit(1);
