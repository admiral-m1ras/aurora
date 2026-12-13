import test from 'node:test';
import assert from 'node:assert/strict';
import { borisStep } from '../src/physics/boris.js';

function circleFit(points) {
  // Центр окружности в плоскости XY: среднее по точкам полного оборота
  let cx = 0, cy = 0;
  for (const [x, y] of points) { cx += x; cy += y; }
  cx /= points.length; cy /= points.length;
  let r = 0;
  for (const [x, y] of points) r += Math.hypot(x - cx, y - cy);
  return r / points.length;
}

test('радиус в однородном B равен m·v/(|q|·B) с точностью 1%', () => {
  const cases = [
    { q: 1, m: 1, v: 5, B: 2 },
    { q: -1, m: 1 / 16, v: 20, B: 3 },
    { q: 2, m: 4, v: 5, B: 1.5 },
  ];
  for (const c of cases) {
    const pos = [0, 0, 0], vel = [c.v, 0, 0];
    const omega = (Math.abs(c.q) * c.B) / c.m;
    const T = (2 * Math.PI) / omega;
    const steps = 2000;
    const dt = T / steps;
    const pts = [];
    for (let k = 0; k < steps; k++) {
      borisStep(pos, vel, 0, c.q / c.m, [0, 0, 0], [0, 0, c.B], dt, 1);
      pts.push([pos[0], pos[1]]);
    }
    const r = circleFit(pts);
    const expected = (c.m * c.v) / (Math.abs(c.q) * c.B);
    assert.ok(Math.abs(r - expected) / expected < 0.01, `r=${r} ожидалось ${expected}`);
  }
});

test('модуль скорости в чистом B сохраняется до 1e-6 за 10000 шагов', () => {
  const pos = [0, 0, 0], vel = [3, -1, 2];
  const v0 = Math.hypot(...vel);
  for (let k = 0; k < 10000; k++) {
    // неоднородное поле, чтобы проверка была честной
    const B = [0.3 + 0.1 * Math.sin(pos[1]), 1.5, 2 + 0.5 * Math.cos(pos[0])];
    borisStep(pos, vel, 0, 1, [0, 0, 0], B, 0.01, 1);
  }
  const v1 = Math.hypot(...vel);
  assert.ok(Math.abs(v1 - v0) / v0 < 1e-6, `|v| ${v0} → ${v1}`);
});

test('в скрещённых E и B частица со скоростью E/B летит прямо', () => {
  const Bz = 2, Ey = 3; // v×B должен компенсировать E: v = E/B вдоль +x
  const v = Ey / Bz;
  for (const [q, m] of [[1, 1], [-1, 1 / 16], [2, 4]]) {
    const pos = [0, 0, 0], vel = [v, 0, 0];
    for (let k = 0; k < 5000; k++) borisStep(pos, vel, 0, q / m, [0, Ey, 0], [0, 0, Bz], 0.002, 1);
    assert.ok(Math.abs(pos[1]) < 1e-9 && Math.abs(pos[2]) < 1e-9, `уход ${pos[1]}, ${pos[2]}`);
    assert.ok(Math.abs(pos[0] - v * 10) < 1e-6);
  }
});

test('переворот знака силы меняет направление закрутки', () => {
  const run = (sign) => {
    const pos = [0, 0, 0], vel = [1, 0, 0];
    for (let k = 0; k < 100; k++) borisStep(pos, vel, 0, 1, [0, 0, 0], [0, 0, 1], 0.01, sign);
    return pos[1];
  };
  // F = q v×B: v=+x, B=+z → x×z = −y
  assert.ok(run(1) < 0);
  assert.ok(run(-1) > 0);
});
