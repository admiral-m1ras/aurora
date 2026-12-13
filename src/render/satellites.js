// Спутники: корпус и солнечные панели. При попадании частицы — вспышка.
import * as THREE from 'three';
import { getModel } from './models.js';

export function createSatellites() {
  const group = new THREE.Group();
  const items = [];
  const bodyGeo = new THREE.BoxGeometry(1, 0.7, 0.7);
  const panelGeo = new THREE.BoxGeometry(0.05, 0.5, 1.4);
  const haloGeo = new THREE.SphereGeometry(1, 24, 16);
  return {
    group,
    set(list) {
      for (const it of items) group.remove(it.obj);
      items.length = 0;
      for (const s of list ?? []) {
        const obj = new THREE.Group();
        obj.position.set(...s.pos);
        const k = s.r * 0.75;
        const body = new THREE.Mesh(bodyGeo, new THREE.MeshBasicMaterial({ color: 0x8c96a8 }));
        body.scale.setScalar(k);
        const panelMat = new THREE.MeshBasicMaterial({ color: 0x2a4f9a });
        const p1 = new THREE.Mesh(panelGeo, panelMat); p1.scale.setScalar(k); p1.position.z = k * 1.1;
        const p2 = new THREE.Mesh(panelGeo, panelMat); p2.scale.setScalar(k); p2.position.z = -k * 1.1;
        const halo = new THREE.Mesh(haloGeo, new THREE.MeshBasicMaterial({
          color: 0x66ccff, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, wireframe: true,
        }));
        halo.scale.setScalar(s.r);
        // модель автора: зонд Juno или спутник связи; без неё — простые коробки
        const model = getModel(s.name === 'Juno' ? 'probe' : items.length % 2 ? 'weather' : 'satellite');
        if (model) {
          model.scale.setScalar(s.r * 2.3);
          model.rotation.set(0.35, 0, 0.15);
          obj.add(model, halo);
        } else obj.add(body, p1, p2, halo);
        group.add(obj);
        items.push({ obj, halo, pos: s.pos, r: s.r, flash: 0 });
      }
    },
    /** Попадание в ближайший к точке спутник. */
    hit(x, y, z) {
      let best = null, bd = Infinity;
      for (const it of items) {
        const d = Math.hypot(x - it.pos[0], y - it.pos[1], z - it.pos[2]);
        if (d < bd) { bd = d; best = it; }
      }
      if (best) best.flash = 1;
    },
    reset() { for (const it of items) it.flash = 0; },
    update(t, dt) {
      for (const it of items) {
        it.flash = Math.max(0, it.flash - dt * 2);
        it.obj.rotation.y = t * 0.3;
        it.halo.material.color.setRGB(0.4 + it.flash * 0.6, 0.8 - it.flash * 0.5, 1 - it.flash * 0.7);
        it.halo.material.opacity = 0.05 + it.flash * 0.5;
      }
    },
  };
}
