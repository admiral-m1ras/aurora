// «Прогноз»: пробные частицы каждого вида считаются той же физикой и рисуются
// призрачными пунктирными линиями. Подсказка, а не победа.
import * as THREE from 'three';
import { ParticleSim, SPECIES_ID } from '../physics/sim.js';
import { PHYS_DT } from '../game/wave.js';
import { SPECIES_COLORS } from './particles.js';

export function computePrediction(level, field, sign, R) {
  const src = level.wave.source;
  const offsets = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const result = [];
  const sim = new ParticleSim(64);
  const seen = new Set();
  for (const g of level.wave.groups) {
    const key = `${g.species}:${g.speed}:${g.y ?? ''}:${g.z ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const sp = SPECIES_ID[g.species];
    for (const [a, b] of offsets) {
      const y = (g.y ?? src.y) + a * src.radius * 0.7;
      const z = (g.z ?? src.z) + b * src.radius * 0.7;
      sim.reset();
      const i = sim.spawn(sp, src.x, y, z, g.speed, 0, 0);
      const pts = [src.x, y, z];
      let end = null;
      const colliders = [{ tag: 'planet', c: [0, 0, 0], r: R }];
      for (let k = 0; k < 120 * 9 && sim.alive[i]; k++) {
        sim.step(PHYS_DT, field, sign, colliders, (tag) => { end = tag; });
        if (k % 2 === 0 || !sim.alive[i]) pts.push(sim.pos[i * 3], sim.pos[i * 3 + 1], sim.pos[i * 3 + 2]);
      }
      result.push({ species: sp, pts, end });
    }
  }
  return result;
}

export function createPredictionView() {
  const group = new THREE.Group();
  return {
    group,
    show(paths) {
      for (const c of [...group.children]) { group.remove(c); c.geometry.dispose(); c.material.dispose(); }
      if (!paths) return;
      for (const p of paths) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p.pts, 3));
        const c = SPECIES_COLORS[p.species];
        const line = new THREE.Line(g, new THREE.LineDashedMaterial({
          color: new THREE.Color(c[0], c[1], c[2]), dashSize: 0.18, gapSize: 0.1,
          transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        line.computeLineDistances();
        group.add(line);
        if (p.end === 'planet') {
          const n = p.pts.length;
          const dot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0], c[1], c[2]) }));
          dot.position.set(p.pts[n - 3], p.pts[n - 2], p.pts[n - 1]);
          group.add(dot);
        }
      }
    },
  };
}
