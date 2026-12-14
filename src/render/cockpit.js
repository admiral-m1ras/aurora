import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Кабина станции «Aurora» — настоящая 3D-кабина, закреплённая в мире у точки «Борт».
 * Игрок сидит в кресле пилота: впереди фонарь кабины и планета, внизу пульт, по бокам боковые окна.
 * Голову можно повернуть (main.js: перетаскивание мышью), кабина остаётся на месте — отсюда параллакс.
 *
 * На пульте — голограмма силы Лоренца: протон и электрон влетают со скоростью солнечного ветра
 * в поле выбранного модуля, и их движение считается вживую (тот же метод Бориса, что и в игре):
 * F = q·(E + v×B). Оси голограммы совпадают с осями мира — поле на голограмме направлено так же,
 * как поле модуля за окном. Рычаг «− v×B» переворачивает закон и на голограмме.
 * Всё нарисовано в коде, без внешних моделей. Только картинка: raycast выключен, клики по слотам не ловит.
 */

const noRay = (o) => { o.traverse((c) => { c.raycast = () => {}; }); return o; };

/** Текстура панелей обшивки: швы, болты, вентиляционные прорези, маркировка — и та же картинка как рельеф. */
function panelTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = '#8b93a0';
  g.fillRect(0, 0, S, S);
  // лёгкий шум, чтобы металл не был пластиком
  const img = g.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = '#4a515c';
  g.lineWidth = 4;
  const cells = [[0, 0, 256, 192], [256, 0, 256, 192], [0, 192, 192, 320], [192, 192, 320, 160], [192, 352, 320, 160]];
  for (const [x, y, w, h] of cells) {
    g.strokeRect(x + 3, y + 3, w - 6, h - 6);
    g.fillStyle = '#5d6470';
    for (const [bx, by] of [[x + 14, y + 14], [x + w - 14, y + 14], [x + 14, y + h - 14], [x + w - 14, y + h - 14]]) {
      g.beginPath(); g.arc(bx, by, 4, 0, Math.PI * 2); g.fill();
    }
  }
  g.fillStyle = '#5a616c';
  for (let i = 0; i < 9; i++) g.fillRect(222 + i * 30, 230, 14, 90);
  g.fillStyle = '#6d7480';
  g.font = '600 20px monospace';
  g.fillText('AURORA · FIELD OPS', 24, 170);
  g.fillText('B-07', 300, 170);
  g.fillStyle = '#b8873a';
  for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(20 + i * 30, 480); g.lineTo(36 + i * 30, 480); g.lineTo(24 + i * 30, 500); g.lineTo(8 + i * 30, 500); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.repeat.set(3, 2);
  return t;
}

function textSprite(text, color) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'italic 700 46px Georgia, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = color; g.shadowBlur = 10;
  g.fillStyle = color;
  g.fillText(text, 32, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
  s.scale.setScalar(0.016);
  return s;
}

/** Стрелка-вектор для голограммы: линия и конус, светятся. */
function arrow(color) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 0.95, depthWrite: false });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0009, 0.0009, 1, 6), mat);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.0032, 0.008, 10), mat);
  grp.add(shaft, head);
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  return {
    obj: grp, mat,
    set(from, vec, len) {
      if (len < 1e-4) { grp.visible = false; return; }
      grp.visible = true;
      grp.position.copy(from);
      q.setFromUnitVectors(up, vec);
      grp.quaternion.copy(q);
      shaft.scale.y = Math.max(0.001, len - 0.008);
      shaft.position.y = (len - 0.008) / 2;
      head.position.y = len - 0.004;
    },
  };
}

export function createCockpit(scene) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const panelTex = panelTexture();
  const hull = new THREE.MeshStandardMaterial({ color: 0xc4ccd8, map: panelTex, bumpMap: panelTex, bumpScale: 1.2, roughness: 0.62, metalness: 0.25 });
  const hullDark = new THREE.MeshStandardMaterial({ color: 0x2a313d, roughness: 0.5, metalness: 0.45 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3a4250, roughness: 0.4, metalness: 0.6 });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x14181f, roughness: 0.9, metalness: 0 });
  const glowTeal = new THREE.MeshBasicMaterial({ color: 0x3fd9c4, toneMapped: false });
  const glowAmber = new THREE.MeshBasicMaterial({ color: 0xffa040, toneMapped: false });
  const add = (geo, mat, x, y, z, parent = group) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };

  // --- пульт: корпус со скруглёнными краями, светящаяся кромка
  const desk = add(new RoundedBoxGeometry(1.1, 0.5, 0.36, 4, 0.03), hull, 0, -0.41, -0.53);
  desk.material = hull;
  add(new RoundedBoxGeometry(1.12, 0.03, 0.38, 2, 0.012), hullDark, 0, -0.155, -0.53);
  add(new THREE.BoxGeometry(0.9, 0.003, 0.003), glowTeal, 0, -0.139, -0.7);
  // кнопки и тумблеры на пульте
  const btnGeo = new THREE.BoxGeometry(0.014, 0.006, 0.01);
  const btnMats = [0x3fd9c4, 0x1d4f48, 0xffa040, 0x1d4f48, 0x7dffb0, 0xff5a6e].map((c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
  const buttons = [];
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const b = add(btnGeo, btnMats[(i + j * 2 + (side > 0 ? 3 : 0)) % btnMats.length], side * (0.36 + i * 0.024), -0.137, -0.46 - j * 0.022);
      buttons.push(b);
    }
  }
  const knobGeo = new THREE.CylinderGeometry(0.009, 0.01, 0.012, 16);
  for (const x of [-0.42, 0.42]) add(knobGeo, frameMat, x, -0.131, -0.41);

  // экраны пульта: слева — радар потока, справа — сила выбранного модуля
  function screen(w, h, cw, ch) {
    const cv = document.createElement('canvas');
    cv.width = cw; cv.height = ch;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const holder = new THREE.Group();
    const bezel = new THREE.Mesh(new RoundedBoxGeometry(w + 0.016, h + 0.016, 0.012, 2, 0.004), hullDark);
    bezel.position.z = -0.0065;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    holder.add(bezel, face);
    group.add(holder);
    return { holder, ctx: cv.getContext('2d'), tex, cw, ch };
  }
  const right = screen(0.15, 0.084, 512, 286);
  right.holder.position.set(0.23, -0.095, -0.56);
  const left = screen(0.115, 0.07, 384, 236);
  left.holder.position.set(-0.25, -0.1, -0.56);
  for (const s of [right, left]) { s.holder.lookAt(0, 0.02, 0); }

  // --- фонарь кабины: арка рамы, верхняя балка, боковые стойки, рёбра назад
  const tube = (pts, r, mat = frameMat) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), 48, r, 10, false), mat, 0, 0, 0);
  tube([[-0.44, -0.16, -0.7], [-0.41, 0.04, -0.7], [-0.32, 0.17, -0.66], [0, 0.21, -0.63], [0.32, 0.17, -0.66], [0.41, 0.04, -0.7], [0.44, -0.16, -0.7]], 0.02);
  tube([[0, 0.21, -0.63], [0, 0.32, -0.3], [0, 0.36, 0.1]], 0.018);
  for (const s of [-1, 1]) {
    tube([[s * 0.32, 0.17, -0.66], [s * 0.5, 0.3, -0.25], [s * 0.56, 0.3, 0.2]], 0.016);
    tube([[s * 0.44, -0.16, -0.7], [s * 0.66, -0.12, -0.25], [s * 0.7, -0.1, 0.2]], 0.02);
  }
  // верхняя панель над головой: обшивка и светящаяся полоса
  const ceiling = add(new RoundedBoxGeometry(1.3, 0.06, 0.9, 3, 0.02), hull, 0, 0.42, -0.05);
  ceiling.rotation.x = -0.12;
  const strip = add(new THREE.BoxGeometry(0.5, 0.006, 0.01), glowTeal, 0, 0.385, -0.42);
  strip.rotation.x = -0.12;
  // боковые стены с иллюминаторами
  for (const s of [-1, 1]) {
    const sh = new THREE.Shape();
    sh.moveTo(-0.6, -0.7); sh.lineTo(0.5, -0.7); sh.lineTo(0.5, 0.5); sh.lineTo(-0.6, 0.5); sh.lineTo(-0.6, -0.7);
    const hole = new THREE.Path();
    hole.absellipse(-0.1, 0.05, 0.16, 0.12, 0, Math.PI * 2, false);
    sh.holes.push(hole);
    const wall = add(new THREE.ShapeGeometry(sh, 24), hull, s * 0.74, 0, 0);
    wall.rotation.y = -Math.PI / 2;
    wall.material = hull.clone();
    wall.material.side = THREE.DoubleSide;
    const ring = add(new THREE.TorusGeometry(1, 0.1, 10, 48), frameMat, s * 0.735, 0.05, -0.1);
    ring.scale.set(0.16, 0.12, 0.16);
    ring.rotation.y = Math.PI / 2;
    // поручень вдоль стены
    tube([[s * 0.7, -0.2, -0.4], [s * 0.7, -0.22, 0.0], [s * 0.7, -0.2, 0.3]], 0.008, rubber);
    // светящийся индикатор на стене
    add(new THREE.BoxGeometry(0.004, 0.006, 0.14), glowAmber, s * 0.735, -0.18, -0.12);
  }
  // стекло фонаря: едва заметный блик (аддитивно, не мешает видеть планету)
  const glassMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float time;
      void main(){
        float d = vUv.x * 0.8 + vUv.y * 0.6;
        float streak = smoothstep(0.06, 0.0, abs(d - 0.42)) * 0.05 + smoothstep(0.02, 0.0, abs(d - 0.52)) * 0.03;
        float edge = pow(max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)) * 2.0, 6.0) * 0.06;
        gl_FragColor = vec4(vec3(0.55, 0.85, 0.95) * (streak + edge), 1.0);
      }`,
  });
  add(new THREE.PlaneGeometry(0.86, 0.38), glassMat, 0, 0.02, -0.71);

  // --- голограмма силы Лоренца над проектором на пульте
  const holoRoot = new THREE.Group();
  holoRoot.position.set(-0.06, -0.083, -0.54);
  group.add(holoRoot);
  const projector = add(new THREE.CylinderGeometry(0.03, 0.036, 0.012, 32), hullDark, 0, -0.054, 0, holoRoot);
  void projector;
  add(new THREE.TorusGeometry(0.03, 0.0015, 8, 40), glowTeal, 0, -0.047, 0, holoRoot).rotation.x = Math.PI / 2;
  const coneMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float time;
      void main(){
        float a = (1.0 - vUv.y) * 0.16 * (0.85 + 0.15 * sin(time * 9.0 + vUv.y * 40.0));
        gl_FragColor = vec4(vec3(0.25, 0.85, 0.8) * a, 1.0);
      }`,
  });
  add(new THREE.CylinderGeometry(0.05, 0.03, 0.05, 32, 1, true), coneMat, 0, -0.022, 0, holoRoot);
  // сама голограмма: оси совпадают с осями мира (кабина повёрнута — голограмму поворачиваем обратно)
  const holo = new THREE.Group();
  holo.position.y = 0.022;
  holo.scale.setScalar(0.95);
  holoRoot.add(holo);
  const holoMat = (c, o = 0.6) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, toneMapped: false, depthWrite: false });
  // линии поля B: решётка 3×3 стрелок вдоль поля
  const fieldGroup = new THREE.Group();
  holo.add(fieldGroup);
  const fieldArrows = [];
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const a = arrow(0x3ce0ff);
    a.mat.opacity = 0.22;
    fieldGroup.add(a.obj);
    fieldArrows.push({ a, i, j });
  }
  // частицы: протон (тёплый) и электрон (голубой), след — кольцевой буфер точек
  const TRAIL = 90;
  const mkParticle = (color, q) => {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0032, 12, 8), new THREE.MeshBasicMaterial({ color, toneMapped: false }));
    holo.add(ball);
    const pos = new Float32Array(TRAIL * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const line = new THREE.Line(geo, holoMat(color, 0.95));
    holo.add(line);
    const vA = arrow(0xffd76b), fA = arrow(0xff5a9e);
    holo.add(vA.obj, fA.obj);
    return { q, ball, pos, geo, line, n: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), vA, fA };
  };
  const parts = [mkParticle(0xffb35c, 1), mkParticle(0x6fc8ff, -1)];
  const labV = textSprite('v', '#ffd76b'), labB = textSprite('B', '#3ce0ff'), labF = textSprite('F', '#ff5a9e');
  holo.add(labV, labB, labF);
  const frameRing = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(
    Array.from({ length: 48 }, (_, i) => new THREE.Vector3(Math.cos(i / 48 * Math.PI * 2) * 0.05, 0, Math.sin(i / 48 * Math.PI * 2) * 0.05))), holoMat(0x3fd9c4, 0.25));
  holoRoot.add(frameRing);
  frameRing.position.y = -0.035;

  // поле голограммы: направление и знак закона приходят из игры
  const field = { kind: 'B', dir: new THREE.Vector3(0, 0, -1), strength: 1, sign: 1, none: true };
  const V0 = 0.05; // скорость «ветра» на голограмме
  const OMEGA = 2.2; // частота вращения при силе 1
  let simT = 0;
  function resetParticles() {
    simT = 0;
    parts.forEach((p, k) => {
      p.p.set(-0.045, (k ? -1 : 1) * 0.004, 0);
      p.v.set(V0, 0, 0); // ветер летит от Солнца: +X мира
      p.n = 0;
      p.pos.fill(0);
      for (let i = 0; i < TRAIL; i++) p.pos.set([p.p.x, p.p.y, p.p.z], i * 3);
      p.geo.attributes.position.needsUpdate = true;
    });
  }
  resetParticles();
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), Bv = new THREE.Vector3(), Ev = new THREE.Vector3(), F = new THREE.Vector3();
  function stepHolo(dt) {
    const k = OMEGA * (0.6 + 0.4 * field.strength) * field.sign;
    if (field.kind === 'B') { Bv.copy(field.dir).multiplyScalar(k); Ev.set(0, 0, 0); } else { Ev.copy(field.dir).multiplyScalar(0.06 * (0.6 + 0.4 * field.strength)); Bv.set(0, 0, 0); }
    simT += dt;
    const n = 4, h = dt / n;
    for (const p of parts) {
      for (let s = 0; s < n; s++) {
        // метод Бориса: полшага E, поворот в B, полшага E (как в физике игры)
        tmp.copy(Ev).multiplyScalar(p.q * h / 2); p.v.add(tmp);
        const tv = tmp.copy(Bv).multiplyScalar(p.q * h / 2);
        const vPrime = tmp2.copy(p.v).add(F.copy(p.v).cross(tv));
        const sv = tv.clone().multiplyScalar(2 / (1 + tv.lengthSq()));
        p.v.add(vPrime.cross(sv));
        tmp.copy(Ev).multiplyScalar(p.q * h / 2); p.v.add(tmp);
        p.p.addScaledVector(p.v, h);
      }
      p.n++;
      p.pos.copyWithin(3, 0, (TRAIL - 1) * 3);
      p.pos.set([p.p.x, p.p.y, p.p.z], 0);
      p.geo.attributes.position.needsUpdate = true;
      p.ball.position.copy(p.p);
      // стрелки: скорость и сила F = q(E + v×B)
      F.copy(p.v).cross(Bv).add(Ev).multiplyScalar(p.q);
      p.vA.set(p.p, tmp.copy(p.v).normalize(), 0.022);
      const fl = F.length();
      p.fA.set(p.p, tmp2.copy(F).normalize(), fl > 1e-6 ? 0.02 : 0);
    }
    // ушли за край голограммы или сделали пару оборотов — запускаем снова
    if (parts.some((p) => p.p.length() > 0.075) || simT > 6) resetParticles();
    const p0 = parts[0];
    labV.position.copy(p0.p).addScaledVector(tmp.copy(p0.v).normalize(), 0.03);
    labF.visible = p0.fA.obj.visible;
    if (labF.visible) labF.position.copy(p0.p).addScaledVector(F.copy(p0.v).cross(Bv).add(Ev).multiplyScalar(p0.q).normalize(), 0.03);
  }
  function layoutField() {
    const d = field.dir;
    // решётка стрелок перпендикулярно полю
    const a = Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
    const u = a.clone().cross(d).normalize(), w = d.clone().cross(u).normalize();
    const shown = field.sign < 0 ? d.clone().negate() : d.clone();
    for (const { a: ar, i, j } of fieldArrows) {
      const from = u.clone().multiplyScalar(i * 0.024).addScaledVector(w, j * 0.024).addScaledVector(shown, -0.032);
      ar.set(from, shown, 0.064);
      ar.mat.color.set(field.kind === 'B' ? 0x3ce0ff : 0x7dffb0);
    }
    labB.material.map.image.getContext('2d');
    labB.position.copy(shown).multiplyScalar(0.055).addScaledVector(u, 0.035);
  }
  layoutField();

  /** Поле выбранного модуля (направление — вектор оси мира), знак закона (рычаг). */
  function setField(kind, dirArr, strength, sign, none = false) {
    const key = `${kind}|${dirArr}|${strength}|${sign}|${none}`;
    if (key === field.key) return;
    field.key = key;
    field.kind = kind; field.dir.set(...dirArr).normalize(); field.strength = strength; field.sign = sign; field.none = none;
    layoutField();
    resetParticles();
  }

  // --- текст на экранах
  let lastInfo = '';
  function setInfo(lines, flipped = false) {
    const key = lines.join('|') + flipped;
    if (key === lastInfo) return;
    lastInfo = key;
    const { ctx, cw, ch, tex } = right;
    ctx.fillStyle = '#04121a'; ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = 'rgba(63,217,196,0.6)'; ctx.lineWidth = 4; ctx.strokeRect(6, 6, cw - 12, ch - 12);
    ctx.fillStyle = '#3fd9c4'; ctx.font = '600 24px monospace'; ctx.fillText('СИЛА ЛОРЕНЦА', 26, 46);
    ctx.fillStyle = flipped ? '#ff6f8f' : '#7dffb0'; ctx.font = 'italic 52px Georgia, serif';
    ctx.fillText(flipped ? 'F = q·(E − v×B)' : 'F = q·(E + v×B)', 26, 112);
    ctx.fillStyle = '#dfe8f5'; ctx.font = '500 26px monospace';
    lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, 26, 164 + i * 38));
    tex.needsUpdate = true;
  }
  let radarT = 0;
  function drawRadar(t, count) {
    const { ctx, cw, ch, tex } = left;
    ctx.fillStyle = '#04121a'; ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = 'rgba(63,217,196,0.6)'; ctx.lineWidth = 4; ctx.strokeRect(6, 6, cw - 12, ch - 12);
    ctx.fillStyle = '#3fd9c4'; ctx.font = '600 22px monospace'; ctx.fillText('ПОТОК ВЕТРА', 22, 40);
    const cx = 110, cy = 140, r = 70;
    ctx.strokeStyle = 'rgba(63,217,196,0.35)'; ctx.lineWidth = 2;
    for (const k of [1, 0.6, 0.3]) { ctx.beginPath(); ctx.arc(cx, cy, r * k, 0, Math.PI * 2); ctx.stroke(); }
    const a = t * 1.8;
    const grd = ctx.createConicGradient ? ctx.createConicGradient(a - 0.8, cx, cy) : null;
    if (grd) { grd.addColorStop(0, 'rgba(63,217,196,0)'); grd.addColorStop(0.12, 'rgba(63,217,196,0.5)'); grd.addColorStop(0.13, 'rgba(63,217,196,0)'); ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#ffb35c';
    for (let i = 0; i < Math.min(24, Math.round(count / 20)); i++) {
      const ang = i * 2.4 + 0.3, rr = r * (0.2 + ((i * 0.37) % 0.75));
      ctx.beginPath(); ctx.arc(cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr, 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#dfe8f5'; ctx.font = '500 22px monospace';
    ctx.fillText(count > 0 ? `частиц: ${count}` : 'ветер спокоен', 200, 120);
    ctx.fillStyle = '#7dffb0';
    ctx.fillText('Солнце ←', 200, 160);
    tex.needsUpdate = true;
  }

  // свет в кабине: холодный сверху, тёплый от пульта
  const fill = new THREE.PointLight(0xbfe6ff, 0.35, 1.6, 2);
  fill.position.set(0, 0.3, -0.15);
  group.add(fill);
  const deskLight = new THREE.PointLight(0x3fd9c4, 0.12, 0.6, 2);
  deskLight.position.set(0, -0.06, -0.4);
  group.add(deskLight);
  noRay(group);

  // --- поза кабины в мире: глаз пилота в pos, взгляд на target
  const m4 = new THREE.Matrix4(), inv = new THREE.Quaternion();
  function setPose(pos, target) {
    group.position.set(...pos);
    m4.lookAt(new THREE.Vector3(...pos), new THREE.Vector3(...target), new THREE.Vector3(0, 1, 0));
    group.quaternion.setFromRotationMatrix(m4);
    // голограмма — в осях мира
    inv.copy(group.quaternion).invert();
    holo.quaternion.copy(inv);
    group.updateMatrixWorld(true);
  }

  /** Кабина летит вместе с кораблём: поза глаза пилота = поза камеры. */
  function setFromCamera(cam) {
    group.position.copy(cam.position);
    group.quaternion.copy(cam.quaternion);
    inv.copy(group.quaternion).invert();
    holo.quaternion.copy(inv);
  }

  let visible = false;
  function update(t, dt, count = 0) {
    if (!visible) return;
    glassMat.uniforms.time.value = t;
    coneMat.uniforms.time.value = t;
    stepHolo(Math.min(dt, 0.05));
    holo.visible = !(Math.sin(t * 23) > 0.985); // редкое мерцание голограммы
    radarT -= dt;
    if (radarT <= 0) { radarT = 0.1; drawRadar(t, count); }
    buttons.forEach((b, i) => { b.visible = ((t * 0.7 + i * 0.61) % 3) > 0.25; });
  }

  return {
    group, setPose, setFromCamera, setInfo, setField, update,
    setAspect() {},
    set visible(v) { visible = v; group.visible = v; },
    get visible() { return visible; },
  };
}
