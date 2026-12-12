// Детектор уровня «Селектор»: кольцо поперёк пучка. Вспыхивает зелёным на нужную частицу и красным на лишнюю.
import * as THREE from 'three';

export function createGate() {
  const group = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x66ffaa, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 12, 64), ringMat);
  ring.rotation.y = Math.PI / 2; // ось кольца вдоль X — навстречу пучку
  const discMat = new THREE.MeshBasicMaterial({ color: 0x66ffaa, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), discMat);
  disc.rotation.y = Math.PI / 2;
  group.add(ring, disc);
  group.visible = false;
  let flash = 0, flashColor = new THREE.Color();
  const base = new THREE.Color(0x66ffaa);
  return {
    group,
    set(gate) {
      group.visible = !!gate;
      if (!gate) return;
      group.position.set(...gate.pos);
      group.scale.setScalar(gate.r);
    },
    hit(good) { flash = 1; flashColor.set(good ? 0x9dffb8 : 0xff5a5a); },
    reset() { flash = 0; },
    update(t, dt) {
      flash = Math.max(0, flash - dt * 4);
      ringMat.color.copy(base).lerp(flashColor, flash);
      discMat.opacity = 0.06 + 0.25 * flash + 0.03 * Math.sin(t * 3);
    },
  };
}
