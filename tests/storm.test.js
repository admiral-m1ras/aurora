import test from 'node:test';
import assert from 'node:assert/strict';
import { runHeadless } from '../src/game/wave.js';
import { stormWave, stormLevel, stormBeams, stormWhy, SECTOR_SLOT, STORM_LEVEL } from '../src/game/storm.js';
import { buildField } from '../src/physics/fields.js';
import { FIELD_UNITS } from '../src/game/wave.js';
import { PLANETS } from '../src/game/planets.js';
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

// Баланс (ревью 8): неподвижная раскладка не должна держать шторм так же долго, как перенос щита.
import { survive, expert, WALL } from '../scripts/storm-calib.mjs';

test('шторм: поток сверху или снизу обходит «стену» у экватора — щит в его секторе его отводит', () => {
  let n = 7, w = stormWave(n, 1);
  while (!['north', 'south'].includes(w.sector) || w.sector2) w = stormWave(++n, 1);
  const wall = frac(w, WALL);
  const shield = Math.min(...[2, 3, 4, 5].map((axis) => frac(w, [{ slot: SECTOR_SLOT[w.sector], axis, strength: 3 }])));
  assert.ok(wall > 0.3, `стена у экватора не должна ловить поток ${w.sector}: урон ${wall}`);
  assert.ok(shield < wall / 3, `щит в секторе ${w.sector} должен помогать: ${shield} против ${wall}`);
});

test('шторм: неподвижная «стена» из трёх модулей в среднем гибнет к 12-й волне', () => {
  const r = [1, 2, 3, 4, 5, 6].map((seed) => survive(seed, () => WALL, 22).died);
  const avg = r.reduce((x, y) => x + y, 0) / r.length;
  assert.ok(avg <= 12.5, `стена в среднем дожила до ${avg} (${r.join(', ')})`);
  assert.ok(Math.max(...r) <= 17, `стена дожила до ${Math.max(...r)}`);
});

test('шторм: перенос щита под угрозу держит 18 волн — гораздо дольше «стены»', () => {
  for (const seed of [1, 2]) {
    const wall = survive(seed, () => WALL, 18).died;
    const active = survive(seed, expert, 18).died;
    assert.ok(active > 18, `seed ${seed}: активная игра погибла на ${active}`);
    assert.ok(active >= wall + 3, `seed ${seed}: активная игра ${active}, стена ${wall}`);
  }
});

test('шторм: поле на север складывается с полем Земли и держит поток, на юг — хуже, чем без модуля', () => {
  const w = stormWave(1, 1);
  const none = frac(w, []);
  assert.ok(frac(w, [{ slot: 's0_0', axis: 2, strength: 3 }]) < 0.03, '+Y держит');
  assert.ok(frac(w, [{ slot: 's0_0', axis: 3, strength: 3 }]) > none + 0.05, '−Y ослабляет защиту');
  assert.ok(frac(w, [{ slot: 's0_0', axis: 0, strength: 3 }]) > none - 0.1, 'поле вдоль потока почти не действует: v×B = 0');
});

test('ЦУП объясняет причину по настоящей геометрии потока и поля Земли', () => {
  const eB = buildField(PLANETS.earth, [], FIELD_UNITS).B;
  const front = stormWave(1, 1), diag = stormWave(4, 2), polar = stormWave(7, 5);
  assert.equal(diag.sector, 'near');
  assert.equal(polar.sector, 'north');
  // поле +X вдоль прямого потока: v×B = 0
  assert.match(stormWhy(front, [{ slot: 's0_0', axis: 0, strength: 3 }], eB), /v×B = 0/);
  // у диагонального потока [1, 0, −1] поле +X — не «вдоль»: сила есть (ревью 9)
  assert.doesNotMatch(stormWhy(diag, [{ slot: 's0_45', axis: 0, strength: 3 }], eB), /v×B = 0/);
  // у экватора поле Земли на север: модуль на юг — против него
  assert.match(stormWhy(front, [{ slot: 's0_0', axis: 3, strength: 3 }], eB), /против поля Земли/);
  // на широте 45° поле Земли смотрит в основном вдоль X — «против» там не говорим
  assert.doesNotMatch(stormWhy(polar, [{ slot: 's45_0', axis: 3, strength: 3 }], eB), /против поля Земли/);
  // модуль далеко от потока
  assert.match(stormWhy(front, [{ slot: 's0_315', axis: 2, strength: 3 }], eB), /не было модуля/);
  // модуль за планетой — на прямой потока, но поток до него не долетает (ревью 10)
  assert.match(stormWhy(front, [{ slot: 's0_180', axis: 2, strength: 3 }], eB), /за планетой/);
  // запасная фраза: «прибавь силу» — только если сила не максимальная
  assert.match(stormWhy(diag, [{ slot: 's0_45', axis: 0, strength: 2 }], eB), /прибавь силу/);
  assert.doesNotMatch(stormWhy(diag, [{ slot: 's0_45', axis: 0, strength: 3 }], eB), /прибавь силу/);
  // жёсткий полярный поток, один модуль
  assert.match(stormWhy(polar, [{ slot: 's30_0', axis: 2, strength: 3 }], eB), /второй за первым/);
});
