import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/game/levels.js';
import { runHeadless } from '../src/game/wave.js';
import { adviseAim, runAdvice, explainLoss } from '../src/game/advisor.js';

const L1 = LEVELS[0];
const at = (axis, strength) => [{ slot: 's60_0', axis, strength }];

test('обучение: проигрышная раскладка не считается готовой, совет ведёт к победе', () => {
  // +Y сила 1 (как после постановки) → советует повернуть; −Y → ещё раз E к +Z; +Z сила 1 → сила 2; +Z сила 2 → готово
  let a = runAdvice(adviseAim(L1, at(2, 1)));
  assert.equal(a.ready, false);
  assert.match(a.text, /Поверни поле/);
  a = runAdvice(adviseAim(L1, at(3, 1)));
  assert.equal(a.ready, false);
  assert.match(a.text, /<kbd>E<\/kbd> один раз.*\+Z/);
  a = runAdvice(adviseAim(L1, at(4, 1)));
  assert.equal(a.ready, false);
  assert.match(a.text, /Направление верное.*<kbd>2<\/kbd>/);
  a = runAdvice(adviseAim(L1, at(4, 2)));
  assert.equal(a.ready, true);
  assert.ok(a.value >= L1.goal.target);
});

test('обучение: другое рабочее решение тоже принимается (s56_0)', () => {
  const a = runAdvice(adviseAim(L1, [{ slot: 's56_0', axis: 4, strength: 2 }]));
  assert.equal(a.ready, true);
});

test('разбор поражения называет причину', () => {
  const why = (lay) => { const r = runHeadless(L1, lay); return explainLoss(L1, r.score, r.result, lay.length); };
  assert.match(why([]), /Модулей нет/);
  assert.match(why(at(2, 1)), /пролетают мимо планеты/);
  assert.match(why([{ slot: 's50_0', axis: 4, strength: 3 }]), /врезаются в планету/);
  const r = runHeadless(L1, at(4, 2));
  assert.equal(explainLoss(L1, r.score, r.result, 1), '');
});

test('разбор поражения есть для каждой миссии без модулей и не падает', () => {
  for (const level of LEVELS) {
    const r = runHeadless(level, []);
    const t = explainLoss(level, r.score, r.result, 0);
    assert.equal(typeof t, 'string');
  }
});
