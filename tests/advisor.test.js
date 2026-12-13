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
  assert.match(a.why, /сила направлена вбок/);
  assert.match(a.why, /Нужна сила вниз/);
  assert.doesNotMatch(a.why, /<kbd>/); // клавиша — только в подсказке key
  assert.match(a.key, /\+Z/);
  a = runAdvice(adviseAim(L1, at(3, 1)));
  assert.equal(a.ready, false);
  assert.match(a.key, /\+Z.*<kbd>E<\/kbd> один раз/);
  a = runAdvice(adviseAim(L1, at(4, 1)));
  assert.equal(a.ready, false);
  assert.match(a.why, /Направление верное.*вниз.*m·v⊥/);
  assert.match(a.key, /<kbd>2<\/kbd>/);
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

test('селектор: причина поражения — лишние частицы, даже если res.bad не передан', async () => {
  const L7 = LEVELS[6];
  const lay = [{ slot: 'o30_0', kind: 'E', axis: 2, strength: 1 }, { slot: 'o30_0', kind: 'B', axis: 4, strength: 1 }];
  const r = runHeadless(L7, lay);
  assert.equal(r.result.win, false);
  assert.ok(r.result.value >= L7.goal.target, 'нужных хватает — проигрыш из-за лишних');
  assert.match(explainLoss(L7, r.score, r.result, 2), /Лишних частиц проходит/);
  const { selectorValues } = await import('../src/game/wave.js');
  assert.match(explainLoss(L7, r.score, { ...r.result, bad: selectorValues(L7, r.score).bad }, 2), /Лишних частиц проходит/);
});

test('тексты физики: масса электрона помечена как игровая, радиус — через v⊥', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/game/advisor.js', import.meta.url), 'utf8');
  assert.ok(!/m·v \/ \(\|q\|/.test(src), 'r = m·v/(|q|B) без v⊥');
  assert.match(src, /В нашей модели электрон в 16 раз легче/);
});

test('разделение зарядов (сценарий защиты): электроны мимо — совет развернуть поле, а не про массу', () => {
  const L2 = LEVELS[1];
  const lay = [{ slot: 's60_0', axis: 4, strength: 3 }, { slot: 's-60_0', axis: 5, strength: 1 }];
  const r = runHeadless(L2, lay);
  assert.equal(r.result.win, false);
  const t = explainLoss(L2, r.score, r.result, 2);
  assert.match(t, /электроны/);
  assert.match(t, /пролетели мимо планеты.*поверни поле/);
  assert.doesNotMatch(t, /хватит слабого поля/);
});
