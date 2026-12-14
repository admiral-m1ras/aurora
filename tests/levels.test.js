import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/game/levels.js';
import { runHeadless } from '../src/game/wave.js';
import { SLOT_BY_ID } from '../src/game/slots.js';
import { keyOf } from '../src/game/state.js';

for (const level of LEVELS) {
  test(`уровень ${level.id} «${level.name}» проходим эталонным решением`, () => {
    const used = level.solution.length;
    const strength = level.solution.reduce((s, m) => s + m.strength, 0);
    assert.ok(used <= level.budget.modules, 'решение превышает бюджет модулей');
    assert.ok(strength <= level.budget.strength, 'решение превышает бюджет силы');
    const keys = new Set(level.solution.map((m) => keyOf(m.slot, m.kind ?? 'B')));
    assert.equal(keys.size, used, 'два модуля одного вида в одном слоте');
    for (const m of level.solution) {
      assert.ok(SLOT_BY_ID[m.slot], `нет слота ${m.slot}`);
      if (m.kind === 'E') assert.ok(level.budget.allowE, 'электрический модуль на уровне без них');
    }
    const r = runHeadless(level, level.solution, { flips: level.flips });
    assert.ok(r.result.win, `цель ${r.result.value.toFixed(3)} < ${level.goal.target}`);
  });
  test(`уровень ${level.id} не проходится без модулей`, () => {
    const r = runHeadless(level, []);
    assert.ok(!r.result.win);
  });
  if (level.flips?.length) {
    test(`уровень ${level.id}: без рычага «Знак силы» решение не проходит`, () => {
      const r = runHeadless(level, level.solution);
      assert.ok(!r.result.win);
    });
  }
}

test('кампания: максимальная сила — не ответ (дуга слишком тугая, поток врезается в планету)', () => {
  for (const id of [2, 3, 9]) {
    const lv = LEVELS.find((l) => l.id === id);
    const maxed = lv.solution.map((m) => ({ ...m, strength: 3 }));
    assert.equal(runHeadless(lv, maxed, { flips: lv.flips }).result.win, false, `миссия ${id}`);
  }
});
