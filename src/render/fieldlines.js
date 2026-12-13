// Силовые линии поля B: трассировка вдоль направления поля (RK2) от затравок
// на поверхности планеты и внутри модулей.
import * as THREE from 'three';
import { magBasis } from '../physics/fields.js';
import { rayToSphere } from './aurora.js';

function trace(field, start, dir, R, maxSteps = 500, h = 0.04, clip = null) {
  const pts = [];
  const p = start.slice();
  const B = [0, 0, 0], B2 = [0, 0, 0];
  for (let k = 0; k < maxSteps; k++) {
    pts.push(p[0], p[1], p[2], Math.hypot(...field.B(p[0], p[1], p[2], B)));
    const m = Math.hypot(B[0], B[1], B[2]);
    if (m < 1e-4) break;
    const mx = p[0] + (dir * h * 0.5 * B[0]) / m, my = p[1] + (dir * h * 0.5 * B[1]) / m, mz = p[2] + (dir * h * 0.5 * B[2]) / m;
    field.B(mx, my, mz, B2);
    const m2 = Math.hypot(B2[0], B2[1], B2[2]) || 1;
    p[0] += (dir * h * B2[0]) / m2; p[1] += (dir * h * B2[1]) / m2; p[2] += (dir * h * B2[2]) / m2;
    const r = Math.hypot(p[0], p[1], p[2]);
    if (r < R * 0.999 || r > 9) { pts.push(p[0], p[1], p[2], m2); break; }
    if (clip && Math.hypot(p[0] - clip[0], p[1] - clip[1], p[2] - clip[2]) > clip[3]) break;
  }
  return pts;
}

export function createFieldLines() {
  const group = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  let lines = null;
  function rebuild(field, modules, R, patches = []) {
    if (lines) { group.remove(lines); lines.geometry.dispose(); }
    const seeds = [];
    const { a, e1, e2 } = magBasis(field.axis);
    const o = field.offset;
    for (const lat of [25, 40, 55, 68]) for (let k = 0; k < 10; k++) {
      const phi = (k / 10) * Math.PI * 2 + lat * 0.05;
      const th = ((90 - lat) * Math.PI) / 180;
      for (const s of [1, -1]) {
        const d = [0, 1, 2].map((i) => Math.cos(th) * a[i] * s + Math.sin(th) * (Math.cos(phi) * e1[i] + Math.sin(phi) * e2[i]));
        const t = rayToSphere(o, d, R * 1.01);
        seeds.push([o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]);
      }
    }
    const clipFor = new Map();
    if (field.B0 === 0) seeds.length = 0; // нет диполя — нет его линий
    for (const m of [...modules, ...patches.map((p) => ({ center: p.center, radius: p.radius }))]) {
      const c = m.center;
      for (const off of [[0, 0, 0], [0.45, 0, 0], [-0.45, 0, 0], [0, 0.45, 0], [0, -0.45, 0], [0, 0, 0.45], [0, 0, -0.45]]) {
        const sd = [c[0] + off[0], c[1] + off[1], c[2] + off[2]];
        clipFor.set(sd, [c[0], c[1], c[2], m.radius * 1.15]);
        seeds.push(sd);
      }
    }
    const pos = [], col = [];
    for (const s of seeds) {
      for (const dir of [1, -1]) {
        const pts = trace(field, s, dir, R, 500, 0.04, clipFor.get(s) ?? null);
        for (let k = 0; k + 4 < pts.length; k += 4) {
          for (const j of [k, k + 4]) {
            pos.push(pts[j], pts[j + 1], pts[j + 2]);
            const b = Math.min(1, Math.log(1 + pts[j + 3]) / 2.5);
            const r = Math.hypot(pts[j], pts[j + 1], pts[j + 2]);
            const fade = Math.max(0, 1 - (r - 2) / 8) * 0.26;
            col.push((0.25 + 0.3 * b) * fade, (0.45 + 0.35 * b) * fade, (0.9) * fade);
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    lines = new THREE.LineSegments(g, mat);
    group.add(lines);
  }
  return { group, rebuild };
}
