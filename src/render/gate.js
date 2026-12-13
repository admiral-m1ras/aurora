// Детектор уровня «Селектор»: кольцо поперёк пучка. Вспыхивает зелёным на нужную частицу и красным на лишнюю.
import * as THREE from 'three';
import { getModel } from './models.js';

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
  let device = null; // модель-рамка: создаётся при первом показе, когда модели уже разобраны
  function ensureDevice() {
    if (device) return;
    // рама светлая и стоит лицом к Солнцу: приглушаем цвет и свечение, чтобы не пересвечивала
    device = getModel('detector', 'dim', (m) => { const c = m.clone(); c.color.multiplyScalar(0.5); c.emissiveIntensity *= 0.35; return c; });
    if (!device) return;
    // отверстие модели — 0,65 её размера; кольцо попаданий (радиус 1) ложится в отверстие
    device.scale.setScalar(1 / 0.325);
    group.add(device);
    ring.scale.setScalar(0.96);
    ringMat.opacity = 0.55;
  }
  let flash = 0, flashColor = new THREE.Color();
  const base = new THREE.Color(0x66ffaa);
  return {
    group,
    set(gate) {
      group.visible = !!gate;
      if (!gate) return;
      ensureDevice();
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
