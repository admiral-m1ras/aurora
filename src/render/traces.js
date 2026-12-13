// «Прошлая попытка»: во время волны записываются настоящие пути части частиц,
// а на следующей попытке они рисуются тусклыми сплошными линиями — видно, что изменил новый модуль.
import * as THREE from 'three';
import { SPECIES_COLORS } from './particles.js';

const MAX_TRACKED = 60;

export function createTraces() {
  const group = new THREE.Group();
  group.renderOrder = -1;
  let rec = null; // запись текущей волны: uid → { sp, pts }

  function clearGroup() {
    for (const c of [...group.children]) { group.remove(c); c.geometry.dispose(); c.material.dispose(); }
  }

  return {
    group,
    /** Новая волна: записываем примерно каждую stride-ю частицу, не больше MAX_TRACKED. */
    begin(total) { rec = { stride: Math.max(1, Math.ceil(total / MAX_TRACKED)), n: 0, live: new Map(), done: [] }; },
    spawn(i, sim) {
      if (!rec) return;
      if (rec.n++ % rec.stride !== 0) return;
      const o = i * 3;
      rec.live.set(i, { uid: sim.uid[i], sp: sim.species[i], pts: [sim.pos[o], sim.pos[o + 1], sim.pos[o + 2]] });
    },
    /** Точка пути для всех записываемых частиц (вызывать раз в несколько шагов физики). */
    sample(sim) {
      if (!rec) return;
      for (const [i, r] of rec.live) {
        if (!sim.alive[i] || sim.uid[i] !== r.uid) continue;
        const o = i * 3;
        r.pts.push(sim.pos[o], sim.pos[o + 1], sim.pos[o + 2]);
      }
    },
    /** Частица погибла: последняя точка — место удара. */
    death(i, sim) {
      if (!rec) return;
      const r = rec.live.get(i);
      if (!r || sim.uid[i] !== r.uid) return;
      const o = i * 3;
      r.pts.push(sim.pos[o], sim.pos[o + 1], sim.pos[o + 2]);
      rec.live.delete(i);
      if (r.pts.length >= 6) rec.done.push({ sp: r.sp, pts: r.pts });
    },
    /** Конец волны: записанные пути. */
    finish() {
      if (!rec) return null;
      for (const r of rec.live.values()) if (r.pts.length >= 6) rec.done.push({ sp: r.sp, pts: r.pts });
      const out = rec.done;
      rec = null;
      return out.length ? out : null;
    },
    cancel() { rec = null; },
    show(paths) {
      clearGroup();
      if (!paths) return;
      for (const p of paths) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p.pts, 3));
        const c = SPECIES_COLORS[p.sp];
        // цвет вида, но бледнее: прошлое не спорит с нынешними частицами и пунктиром прогноза
        const col = new THREE.Color(c[0], c[1], c[2]).lerp(new THREE.Color(0.75, 0.8, 0.9), 0.45);
        group.add(new THREE.Line(g, new THREE.LineBasicMaterial({
          color: col, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false,
        })));
      }
    },
  };
}
