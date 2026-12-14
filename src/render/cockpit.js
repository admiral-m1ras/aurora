import * as THREE from 'three';

/**
 * Кабина станции «Aurora» для камеры «Борт»: каркас окна, пульт с экраном силы Лоренца и пилот,
 * который сидит спиной к игроку и смотрит на планету. Всё процедурное (без внешних моделей),
 * прикреплено к камере — только картинка, на физику и клики по слотам не влияет (raycast выключен).
 */
export function createCockpit(camera) {
  const group = new THREE.Group();
  group.visible = false;
  group.renderOrder = 10;
  camera.add(group);

  const metal = new THREE.MeshStandardMaterial({ color: 0x0e131e, metalness: 0.4, roughness: 0.7 });
  const metalDark = new THREE.MeshStandardMaterial({ color: 0x080b14, metalness: 0.3, roughness: 0.8 });
  const trim = new THREE.MeshBasicMaterial({ color: 0x1f6f66, transparent: true, opacity: 0.7 });
  const suit = new THREE.MeshStandardMaterial({ color: 0x141b2b, metalness: 0.1, roughness: 0.85 });
  const shell = new THREE.MeshStandardMaterial({ color: 0x4a5568, metalness: 0.3, roughness: 0.5 });
  const patch = new THREE.MeshBasicMaterial({ color: 0x8a5524 });

  // --- экран пульта: формула и что сейчас делает поле выбранного модуля
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 256;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, toneMapped: true });
  let lastInfo = '';
  function setInfo(lines, flipped = false) {
    const key = lines.join('|') + flipped;
    if (key === lastInfo) return;
    lastInfo = key;
    ctx.clearRect(0, 0, 512, 256);
    ctx.fillStyle = 'rgba(6, 14, 24, 0.92)';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = 'rgba(63, 217, 196, 0.7)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 504, 248);
    ctx.fillStyle = 'rgba(63, 217, 196, 0.85)';
    ctx.font = '600 22px monospace';
    ctx.fillText('СИЛА ЛОРЕНЦА', 24, 42);
    ctx.fillStyle = flipped ? '#ff6f8f' : '#7dffb0';
    ctx.font = 'italic 46px Georgia, serif';
    ctx.fillText(flipped ? 'F = q·(E − v×B)' : 'F = q·(E + v×B)', 24, 104);
    ctx.fillStyle = '#dfe8f5';
    ctx.font = '500 24px sans-serif';
    lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, 24, 156 + i * 34));
    tex.needsUpdate = true;
  }

  const parts = new THREE.Group();
  group.add(parts);
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, to = parts) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.raycast = () => {};
    to.add(m);
    return m;
  };

  // каркас окна: строится на глубине D, ширина подстраивается под пропорции экрана (setAspect)
  const D = 0.4;
  const frame = new THREE.Group();
  parts.add(frame);
  const top = add(new THREE.BoxGeometry(1, 0.03, 0.02), metal, 0, 0, -D, 0, 0, 0, frame);
  const topTrim = add(new THREE.BoxGeometry(1, 0.002, 0.021), trim, 0, 0, -D + 0.001, 0, 0, 0, frame);
  const pillarL = add(new THREE.BoxGeometry(0.03, 1, 0.02), metal, 0, 0, -D, 0, 0, 0, frame);
  const pillarR = add(new THREE.BoxGeometry(0.03, 1, 0.02), metal, 0, 0, -D, 0, 0, 0, frame);
  const console_ = add(new THREE.BoxGeometry(1, 0.08, 0.12), metalDark, 0, 0, -D + 0.02, -0.55, 0, 0, frame);
  const consoleTrim = add(new THREE.BoxGeometry(1, 0.002, 0.002), trim, 0, 0, -D + 0.06, 0, 0, 0, frame);
  const screen = add(new THREE.PlaneGeometry(0.09, 0.045), screenMat, 0, 0, -D + 0.07, -0.35, 0, 0, frame);
  const lamps = [];
  for (let i = 0; i < 6; i++) {
    const lm = new THREE.MeshBasicMaterial({ color: i % 3 === 0 ? 0x7a4a1c : 0x1a6a60 });
    lamps.push(add(new THREE.CircleGeometry(0.0025, 10), lm, 0, 0, -D + 0.07, -0.35, 0, 0, frame));
  }

  // пилот: шлем и плечи, спиной к игроку, чуть левее центра
  const pilot = new THREE.Group();
  parts.add(pilot);
  const helmet = add(new THREE.SphereGeometry(0.04, 28, 20), shell, 0, 0.03, 0, 0, 0, 0, pilot);
  add(new THREE.TorusGeometry(0.041, 0.0035, 8, 32), trim, 0, 0.012, 0, Math.PI / 2, 0, 0, pilot);
  add(new THREE.CircleGeometry(0.008, 16), patch, 0, 0.04, 0.0405, 0, 0, 0, pilot);
  const shoulders = add(new THREE.CapsuleGeometry(0.032, 0.09, 6, 16), suit, 0, -0.035, 0.005, 0, 0, Math.PI / 2, pilot);
  add(new THREE.BoxGeometry(0.03, 0.05, 0.03), suit, 0, -0.005, 0.005, 0, 0, 0, pilot);
  add(new THREE.BoxGeometry(0.17, 0.006, 0.006), trim, 0, -0.012, 0.036, 0, 0, 0, pilot);
  const seatL = add(new THREE.BoxGeometry(0.025, 0.09, 0.03), metalDark, -0.1, -0.04, 0.01, 0, 0, 0.12, pilot);
  const seatR = add(new THREE.BoxGeometry(0.025, 0.09, 0.03), metalDark, 0.1, -0.04, 0.01, 0, 0, -0.12, pilot);
  void helmet; void shoulders; void seatL; void seatR; void top; void topTrim; void consoleTrim;

  // мягкий свет в кабине — чтобы пилот и пульт читались и на ночной стороне
  const fill = new THREE.PointLight(0x9fd8ff, 0.08, 0.6, 2);
  fill.position.set(0.05, 0.05, -0.1);
  group.add(fill);

  function setAspect(aspect) {
    const halfH = D * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const halfW = halfH * aspect;
    top.scale.x = topTrim.scale.x = halfW * 2.4;
    top.position.y = topTrim.position.y = halfH - 0.004;
    topTrim.position.y -= 0.016;
    for (const [p, s] of [[pillarL, -1], [pillarR, 1]]) {
      const x0 = s * halfW * 1.02, y0 = halfH, x1 = s * halfW * 0.72, y1 = -halfH * 0.5;
      const len = Math.hypot(x1 - x0, y1 - y0);
      p.scale.y = len;
      p.position.set((x0 + x1) / 2, (y0 + y1) / 2, -D);
      p.rotation.z = Math.atan2(x1 - x0, y0 - y1) * -1;
    }
    console_.scale.x = consoleTrim.scale.x = halfW * 2.4;
    console_.position.y = -halfH + 0.01;
    consoleTrim.position.y = -halfH + 0.048;
    screen.position.set(halfW * 0.38, -halfH + 0.075, -D + 0.07);
    lamps.forEach((l, i) => l.position.set(halfW * 0.12 + i * 0.016, -halfH + 0.045, -D + 0.075));
    // пилот на глубине 0.3: голова в нижней трети кадра, левее центра
    const h3 = 0.3 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    pilot.position.set(-h3 * aspect * 0.42, -h3 * 0.74, -0.3);
    pilot.scale.setScalar(0.62);
  }
  setAspect(camera.aspect);

  function update(t) {
    pilot.rotation.y = 0.18 + Math.sin(t * 0.4) * 0.05; // пилот смотрит на планету и чуть поворачивает голову
    pilot.position.y += Math.sin(t * 1.3) * 0.00004;
    lamps.forEach((l, i) => { l.material.opacity = 1; l.visible = ((t * 1.5 + i * 0.37) % 2) > 0.35; });
  }

  return { group, setAspect, setInfo, update, set visible(v) { group.visible = v; }, get visible() { return group.visible; } };
}
