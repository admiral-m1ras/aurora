// Свободное размещение: любая точка оболочки — слот; перенос модуля; решения уровней не меняются.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SLOT_BY_ID, slotNear, slotPosition, slotShift, modulesFromLayout } from '../src/game/slots.js';
import { TUNING } from '../src/game/config.js';
import { LevelState } from '../src/game/state.js';
import { LEVELS } from '../src/game/levels.js';

test('свободная точка оболочки разбирается из id и лежит на сфере', () => {
  const s = SLOT_BY_ID['s37_112'];
  assert.ok(s && s.free);
  assert.equal(s.shell, 0);
  assert.ok(Math.abs(Math.hypot(...s.pos) - TUNING.shells[0]) < 1e-9);
  assert.equal(SLOT_BY_ID['o-12_300'].shell, 1);
  assert.equal(SLOT_BY_ID['x1_2'], undefined);
  assert.equal(SLOT_BY_ID['s95_0'], undefined);
  assert.equal(SLOT_BY_ID['s10_360'], undefined);
});

test('slotNear: обратное преобразование и притяжение к сетке и к соседу', () => {
  const p = slotPosition(41, 100, TUNING.shells[0]);
  assert.equal(slotNear(0, p), 's41_100');
  assert.equal(slotNear(0, slotPosition(59, 1, 2.6)), 's60_0'); // в 2° от узла — прилипает
  // из ревью: 56° и 54° не должны утягиваться на узел 60° — именно там результат 72% / 70%
  assert.equal(slotNear(0, slotPosition(56, 0, 2.6)), 's56_0');
  assert.equal(slotNear(0, slotPosition(54, 0, 2.6)), 's54_0');
  assert.equal(slotNear(0, slotPosition(59, 1, 2.6), [], 0, 0), 's59_1'); // Shift: без привязки
  assert.equal(slotNear(1, slotPosition(20, 200, 4.2), ['o22_203']), 'o22_203'); // к занятой точке (E и B в одно место)
  assert.equal(slotNear(0, [0, 5, 0]), 's90_0');
});

test('перенос модуля: в свободную точку можно, на модуль того же вида — нельзя', () => {
  const st = new LevelState(LEVELS[1]); // два модуля
  st.draft.strength = 1;
  st.place('s0_0');
  st.place('s30_0');
  assert.equal(st.move('s0_0', 's12_7'), true);
  assert.equal(st.layout[0].slot, 's12_7');
  assert.equal(st.move('s12_7', 's30_0'), false);
  assert.equal(modulesFromLayout(st.layout)[0].center, SLOT_BY_ID['s12_7'].pos);
});

test('эталонные решения уровней по-прежнему ссылаются на существующие слоты', () => {
  for (const lv of LEVELS) for (const m of lv.solution) assert.ok(SLOT_BY_ID[m.slot] && !SLOT_BY_ID[m.slot].free, `${lv.id}: ${m.slot}`);
});

test('точная позиция важна: на уровне 1 точка между ячейками бьёт ячейку', async () => {
  const { runHeadless } = await import('../src/game/wave.js');
  const lv = LEVELS[0];
  const grid = runHeadless(lv, lv.solution).result;
  const free = runHeadless(lv, [{ ...lv.solution[0], slot: 's56_0' }]).result;
  const off = runHeadless(lv, [{ ...lv.solution[0], slot: 's64_0' }]).result;
  assert.ok(free.win && free.value > grid.value, `${free.value} > ${grid.value}`);
  assert.ok(!off.win);
});

test('стрелки: сдвиг на градусы, у полюса долгота обнуляется', () => {
  assert.equal(slotShift('s56_0', 1, 0), 's57_0');
  assert.equal(slotShift('s56_0', 0, -1), 's56_359');
  assert.equal(slotShift('o89_40', 5, 0), 'o90_0');
});
