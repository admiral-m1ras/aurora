// «Прогноз»: пробные частицы каждого вида считаются той же физикой и рисуются
// призрачными пунктирными линиями. Подсказка, а не победа.
import * as THREE from 'three';
import { ParticleSim, SPECIES_ID } from '../physics/sim.js';
import { PHYS_DT, beamBasis, levelColliders } from '../game/wave.js';
import { SPECIES_COLORS } from './particles.js';

export function computePrediction(level, field, sign, planet) {
  const src = level.wave.source;
  const { d, u, w } = beamBasis(src);
  const colliders = levelColliders(level, planet);
  const offsets = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const result = [];
  const sim = new ParticleSim(64);
  const seen = new Set();
  for (const g of level.wave.groups) {
    const key = `${g.species}:${g.speed}:${g.x ?? ''}:${g.y ?? ''}:${g.z ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const sp = SPECIES_ID[g.species];
    for (const [a, b] of offsets) {
      const k0 = src.radius * 0.7;
      const x = (g.x ?? src.x) + (a * u[0] + b * w[0]) * k0;
      const y = (g.y ?? src.y) + (a * u[1] + b * w[1]) * k0;
      const z = (g.z ?? src.z) + (a * u[2] + b * w[2]) * k0;
      sim.reset();
      const i = sim.spawn(sp, x, y, z, g.speed * d[0], g.speed * d[1], g.speed * d[2]);
      const pts = [x, y, z];
      let end = null;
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
