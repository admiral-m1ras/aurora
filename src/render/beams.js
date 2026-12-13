// Указатели потоков «Солнечного шторма»: откуда пойдёт следующая волна.
// Красный пунктир — энергичные частицы (урон), зелёный — медленный ветер (сияние).
import * as THREE from 'three';

const DANGER = new THREE.Color(1.0, 0.32, 0.38);
const CALM = new THREE.Color(0.45, 1.0, 0.62);

export function createBeams() {
  const group = new THREE.Group();
  const mats = [];
  function clear() {
    for (const c of [...group.children]) { group.remove(c); c.geometry.dispose(); }
    for (const m of mats) m.dispose();
    mats.length = 0;
  }
  return {
    group,
    /** list: [{ pos:[x,y,z], dir:[x,y,z], danger }] или null. */
    show(list) {
      clear();
      if (!list) return;
      for (const b of list) {
        const d = new THREE.Vector3(...b.dir).normalize();
        const p0 = new THREE.Vector3(...b.pos);
        // до входа в оболочку слотов: x ≈ −4
        const len = Math.max(2, (-4.2 - p0.x) / Math.max(0.2, d.x));
        const p1 = p0.clone().addScaledVector(d, len);
        const col = b.danger ? DANGER : CALM;
        const lm = new THREE.LineDashedMaterial({ color: col, dashSize: 0.35, gapSize: 0.22, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
        const cm = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
        mats.push(lm, cm);
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([p0, p1]), lm);
        line.computeLineDistances();
        group.add(line);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 14), cm);
        cone.position.copy(p1);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
        group.add(cone);
      }
    },
    update(t) {
      // мягкая пульсация, чтобы указатель читался как предупреждение
      const k = 0.55 + 0.4 * Math.sin(t * 5);
      for (const m of mats) m.opacity = k;
    },
  };
}
