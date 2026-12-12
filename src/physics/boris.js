// Интегратор Бориса для силы Лоренца F = q·(E + s·v×B), где s = ±1 — «знак силы».
// Работает с плоскими массивами (pos, vel) по смещению i, чтобы одинаково
// использоваться в тестах, в игре и в безрендерной проверке уровней.
//
// Схема: полушаг по E → поворот скорости вокруг B (точно сохраняет |v|) → полушаг по E.

/**
 * Один шаг Бориса.
 * @param {Float64Array|number[]} pos  позиции (x,y,z подряд)
 * @param {Float64Array|number[]} vel  скорости
 * @param {number} i   смещение частицы в массиве (индекс*3)
 * @param {number} qm  отношение заряда к массе q/m
 * @param {number[]} E поле E в точке [Ex,Ey,Ez]
 * @param {number[]} B поле B в точке [Bx,By,Bz]
 * @param {number} dt  шаг
 * @param {number} sign знак магнитной силы (+1 — обычный закон, -1 — перевёрнутый)
 */
export function borisStep(pos, vel, i, qm, E, B, dt, sign = 1) {
  const h = 0.5 * qm * dt;
  // полушаг электрического ускорения
  let vx = vel[i] + h * E[0];
  let vy = vel[i + 1] + h * E[1];
  let vz = vel[i + 2] + h * E[2];
  // поворот вокруг B
  const tx = h * sign * B[0];
  const ty = h * sign * B[1];
  const tz = h * sign * B[2];
  const t2 = tx * tx + ty * ty + tz * tz;
  const px = vx + (vy * tz - vz * ty);
  const py = vy + (vz * tx - vx * tz);
  const pz = vz + (vx * ty - vy * tx);
  const k = 2 / (1 + t2);
  const sx = tx * k, sy = ty * k, sz = tz * k;
  vx += py * sz - pz * sy;
  vy += pz * sx - px * sz;
  vz += px * sy - py * sx;
  // второй полушаг по E
  vx += h * E[0];
  vy += h * E[1];
  vz += h * E[2];
  vel[i] = vx; vel[i + 1] = vy; vel[i + 2] = vz;
  pos[i] += vx * dt;
  pos[i + 1] += vy * dt;
  pos[i + 2] += vz * dt;
}

/**
 * Сколько подшагов нужно частице, чтобы угол поворота за подшаг был мал
 * (ω·dt ≤ maxAngle) и смещение за подшаг не превышало maxMove.
 */
export function substepsFor(qmAbs, Bmag, speed, dt, maxAngle = 0.12, maxMove = 0.04) {
  const nA = (qmAbs * Bmag * dt) / maxAngle;
  const nM = (speed * dt) / maxMove;
  const n = Math.ceil(Math.max(nA, nM, 1));
  return n > 64 ? 64 : n;
}
