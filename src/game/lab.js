// Лабораторные величины для одной частицы: скорость, поле, сила, радиус кривизны.
import { SPECIES } from '../physics/sim.js';

/** Возвращает измерения частицы i. sign — знак магнитной силы. */
export function measure(sim, i, field, sign) {
  const o = i * 3;
  const x = [sim.pos[o], sim.pos[o + 1], sim.pos[o + 2]];
  const v = [sim.vel[o], sim.vel[o + 1], sim.vel[o + 2]];
  const sp = SPECIES[sim.species[i]];
  const B = field.B(x[0], x[1], x[2], [0, 0, 0]);
  const E = field.E(x[0], x[1], x[2], [0, 0, 0]);
  const vxB = [v[1] * B[2] - v[2] * B[1], v[2] * B[0] - v[0] * B[2], v[0] * B[1] - v[1] * B[0]];
  const Fm = vxB.map((c) => sp.q * sign * c);
  const F = [0, 1, 2].map((k) => sp.q * E[k] + Fm[k]);
  const vm = Math.hypot(...v), Bm = Math.hypot(...B), Fmm = Math.hypot(...Fm);
  // составляющая скорости поперёк B
  const vpar = Bm > 1e-9 ? (v[0] * B[0] + v[1] * B[1] + v[2] * B[2]) / Bm : 0;
  const vperp = Math.sqrt(Math.max(0, vm * vm - vpar * vpar));
  const r = Bm > 1e-6 ? (sp.m * vperp) / (Math.abs(sp.q) * Bm) : Infinity;
  // центр кривизны лежит по направлению магнитной силы на расстоянии r
  const n = Fmm > 1e-9 ? Fm.map((c) => c / Fmm) : [0, 0, 0];
  const center = [x[0] + n[0] * r, x[1] + n[1] * r, x[2] + n[2] * r];
  // плоскость окружности: v⊥ и n
  const vp = Bm > 1e-9 ? v.map((c, k) => c - (vpar * B[k]) / Bm) : v.slice();
  const vpm = Math.hypot(...vp) || 1;
  return {
    species: sp, x, v, B, E, F, vm, Bm, Fm: Math.hypot(...F), vperp, r, center, n,
    tangent: vp.map((c) => c / vpm), energy: 0.5 * sp.m * vm * vm,
  };
}
