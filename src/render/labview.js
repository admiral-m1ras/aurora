// 3D-подсказки лаборатории: окружность кривизны, векторы v, B и F у выбранной частицы.
import * as THREE from 'three';

function arrow(color) {
  const a = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, color, 0.14, 0.08);
  a.line.material.depthTest = false; a.cone.material.depthTest = false;
  a.renderOrder = 10;
  return a;
}

export function createLabView() {
  const group = new THREE.Group();
  group.visible = false;
  const N = 128;
  const circleGeo = new THREE.BufferGeometry();
  circleGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * 3), 3));
  const circle = new THREE.Line(circleGeo, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.08, gapSize: 0.06, transparent: true, opacity: 0.8, depthTest: false }));
  circle.renderOrder = 10;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.12, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, side: THREE.DoubleSide }));
  ring.renderOrder = 11;
  const av = arrow(0x7dffb0), ab = arrow(0x6fb8ff), af = arrow(0xffb36b);
  group.add(circle, ring, av, ab, af);
  const tmp = new THREE.Vector3();
  return {
    group,
    show(m, camera) {
      if (!m) { group.visible = false; return; }
      group.visible = true;
      const p = new THREE.Vector3(...m.x);
      ring.position.copy(p);
      ring.lookAt(camera.position);
      const set = (a, vec, len) => {
        tmp.set(...vec);
        const l = tmp.length();
        if (l < 1e-9) { a.visible = false; return; }
        a.visible = true;
        a.position.copy(p);
        a.setDirection(tmp.normalize());
        a.setLength(len, Math.min(0.14, len * 0.3), 0.08);
      };
      set(av, m.v, 0.9);
      set(ab, m.B, 0.7);
      set(af, m.F, 0.7);
      const pos = circleGeo.attributes.position;
      if (isFinite(m.r) && m.r < 25) {
        circle.visible = true;
        const c = new THREE.Vector3(...m.center);
        const u = new THREE.Vector3(...m.n).multiplyScalar(-m.r); // от центра к частице
        const w = new THREE.Vector3(...m.tangent).multiplyScalar(m.r);
        for (let k = 0; k <= N; k++) {
          const a = (k / N) * Math.PI * 2;
          pos.setXYZ(k, c.x + u.x * Math.cos(a) + w.x * Math.sin(a), c.y + u.y * Math.cos(a) + w.y * Math.sin(a), c.z + u.z * Math.cos(a) + w.z * Math.sin(a));
        }
        pos.needsUpdate = true;
        circle.computeLineDistances();
      } else circle.visible = false;
    },
  };
}
