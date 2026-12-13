import test from 'node:test';
import assert from 'node:assert/strict';
import { runHeadless } from '../src/game/wave.js';
import { stormWave, stormLevel, stormBeams, SECTOR_SLOT, STORM_LEVEL } from '../src/game/storm.js';
import { SLOT_BY_ID } from '../src/game/slots.js';

const frac = (w, layout) => {
  const { score } = runHeadless(stormLevel(w), layout);
  return score.surface / score.totalEnergy;
};

test('шторм: волны детерминированы от seed и номера', () => {
  assert.deepEqual(stormWave(5, 3), stormWave(5, 3));
  assert.notDeepEqual(stormWave(5, 3).wave, stormWave(5, 4).wave);
});

test('шторм: в каждой волне есть опасный поток и указатель на него', () => {
  for (let n = 1; n <= 20; n++) {
    const w = stormWave(n, 1);
    assert.ok(w.wave.groups.some((g) => g.danger), `волна ${n} без опасного потока`);
    assert.ok(stormBeams(w).some((b) => b.danger), `волна ${n} без красного указателя`);
    assert.ok(SLOT_BY_ID[SECTOR_SLOT[w.sector]], `нет слота для сектора ${w.sector}`);
  }
  assert.equal(stormWave(1, 1).sector, 'front', 'первые волны — прямо от Солнца');
});

test('шторм: без модулей первая волна бьёт в атмосферу, модуль-щит её отводит', () => {
  const w = stormWave(1, 1);
  assert.ok(frac(w, []) > 0.3, 'без модулей быстрые протоны должны пробивать магнитосферу');
  assert.ok(frac(w, [{ slot: SECTOR_SLOT[w.sector], axis: 2, strength: 3 }]) < 0.02, 'щит в секторе потока должен отвести волну');
});

test('шторм: поток наискось обходит щит перед Землёй — модуль надо переносить', () => {
  let n = 4;
  while (stormWave(n, 1).sector === 'front' || stormWave(n, 1).sector2) n++;
  const w = stormWave(n, 1);
  const front = frac(w, [{ slot: 's0_0', axis: 2, strength: 3 }]);
  const moved = frac(w, [{ slot: SECTOR_SLOT[w.sector], axis: 2, strength: 3 }]);
  assert.ok(moved < front, `перенос щита должен помогать: ${moved} < ${front}`);
});

test('шторм: бюджет как у обычного уровня, прогноза и рычага нет', () => {
  assert.equal(STORM_LEVEL.budget.modules, 3);
  assert.equal(STORM_LEVEL.lever, false);
});
