import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/game/levels.js';
import { runHeadless } from '../src/game/wave.js';
import { SLOT_BY_ID } from '../src/game/slots.js';

for (const level of LEVELS) {
  test(`уровень ${level.id} «${level.name}» проходим эталонным решением`, () => {
    const used = level.solution.length;
    const strength = level.solution.reduce((s, m) => s + m.strength, 0);
    assert.ok(used <= level.budget.modules, 'решение превышает бюджет модулей');
    assert.ok(strength <= level.budget.strength, 'решение превышает бюджет силы');
    for (const m of level.solution) assert.ok(SLOT_BY_ID[m.slot], `нет слота ${m.slot}`);
    const r = runHeadless(level, level.solution);
    assert.ok(r.result.win, `цель ${r.result.value.toFixed(3)} < ${level.goal.target}`);
  });
  test(`уровень ${level.id} не проходится без модулей`, () => {
    const r = runHeadless(level, []);
    assert.ok(!r.result.win);
  });
}
