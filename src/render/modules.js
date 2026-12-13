// Слоты оболочки и модули поля: светящиеся точки, прозрачная сфера области и стрелки направления.
import * as THREE from 'three';
import { SLOTS, MODULE_RADIUS } from '../game/slots.js';
import { TUNING } from '../game/config.js';
import { AXES } from '../physics/fields.js';
import { keyOf } from '../game/state.js';
import { getModel, hasModel } from './models.js';

/** Варианты материалов модели: золотое свечение у E-модуля, полупрозрачный призрак. */
const variant = (kind, ghost) => (mat) => {
  const glow = mat.emissive && mat.emissive.getHex() !== 0;
  if (!(ghost || (kind === 'E' && glow))) return null;
  const m = mat.clone();
  if (kind === 'E' && glow) { m.emissive.set(0xffc94d); m.color.set(0xffc94d); }
  if (ghost) { m.transparent = true; m.opacity = 0.35; m.depthWrite = false; }
  return m;
};

const shellVert = /* glsl */ `
varying vec3 vN; varying vec3 vW;
void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const shellFrag = /* glsl */ `
uniform vec3 color; uniform float intensity;
varying vec3 vN; varying vec3 vW;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  float f = pow(1.0 - abs(dot(normalize(vN), V)), 2.5);
  gl_FragColor = vec4(color * (0.015 + f * 0.36) * intensity, 1.0);
}`;

const COLOR_B = new THREE.Color(0.35, 0.7, 1.0);
const COLOR_E = new THREE.Color(1.0, 0.85, 0.3);
const COLOR_SEL = new THREE.Color(1.0, 1.0, 1.0);

function makeArrow(color, len) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, len * 0.75, 10), mat);
  shaft.position.y = -len * 0.125;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.11, len * 0.25, 14), mat);
  head.position.y = len * 0.375;
  g.add(shaft, head);
  return g;
}

export function createModuleView() {
  const group = new THREE.Group();
  // --- слоты
  const slotMeshes = [];
  let slotsDim = false, slotFocus = null;
  function applyOpacity() {
    for (const s of slotMeshes) s.material.opacity = s.userData.baseOpacity * (slotsDim ? 0.15 : 1) * (slotFocus && s.userData.slot !== slotFocus ? 0.18 : 1);
  }
  const slotGeo = new THREE.OctahedronGeometry(0.06);
  const pickGeo = new THREE.SphereGeometry(0.3, 8, 6);
  const pickMat = new THREE.MeshBasicMaterial({ visible: false });
  const SLOT_COLORS = [0x3fb8e0, 0x9a7cff];
  for (const s of SLOTS) {
    const m = new THREE.Mesh(slotGeo, new THREE.MeshBasicMaterial({ color: SLOT_COLORS[s.shell] ?? 0x3fb8e0, transparent: true, opacity: s.shell ? 0.4 : 0.55 }));
    m.userData.baseColor = SLOT_COLORS[s.shell] ?? 0x3fb8e0;
    m.userData.baseOpacity = m.material.opacity;
    m.position.set(...s.pos);
    const pick = new THREE.Mesh(pickGeo, pickMat);
    pick.userData.slot = s.id;
    m.add(pick);
    m.userData.slot = s.id;
    group.add(m);
    slotMeshes.push(m);
  }

  // --- модули
  const modGroup = new THREE.Group();
  group.add(modGroup);
  const sphereGeo = new THREE.SphereGeometry(MODULE_RADIUS, 40, 28);
  const coreGeo = new THREE.SphereGeometry(MODULE_RADIUS * 0.7, 28, 20);
  const views = new Map(); // ключ модуля (keyOf) -> объект

  function buildModule(m, ghost = false) {
    const g = new THREE.Group();
    const color = m.kind === 'E' ? COLOR_E : COLOR_B;
    const shell = new THREE.Mesh(sphereGeo, new THREE.ShaderMaterial({
      uniforms: { color: { value: color.clone() }, intensity: { value: ghost ? 0.5 : 1 } },
      vertexShader: shellVert, fragmentShader: shellFrag,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    const core = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.06, depthWrite: false }));
    g.add(shell, core);
    if (m.kind === 'E') {
      // электрический модуль чуть меньше магнитного: оба видны, если стоят в одном слоте
      shell.scale.setScalar(0.9);
      core.scale.setScalar(0.9);
    }
    const arrows = new THREE.Group();
    const n = m.strength;
    const offs = n === 1 ? [[0, 0]] : n === 2 ? [[-0.22, 0], [0.22, 0]] : [[0, 0.25], [-0.22, -0.13], [0.22, -0.13]];
    for (const [ox, oz] of offs) {
      const a = makeArrow(color, m.kind === 'E' ? 0.9 : 1.1);
      a.position.set(ox, 0, oz);
      arrows.add(a);
    }
    const dir = new THREE.Vector3(...AXES[m.axis].v);
    arrows.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(arrows);
    g.userData = { shell, arrows, slot: m.slot, kind: m.kind ?? 'B' };
    shell.userData.slot = m.slot;
    shell.userData.kind = m.kind ?? 'B';
    if (ghost) g.traverse((o) => { if (o.material && o.material.opacity !== undefined) o.material.opacity *= 0.5; });
    // прибор-излучатель: ось катушек — вдоль поля, медленно вращается вокруг неё
    if (hasModel('module')) {
      const kind = m.kind ?? 'B';
      const device = getModel('module', `${kind}${ghost ? 'g' : ''}`, variant(kind, ghost));
      device.scale.setScalar(MODULE_RADIUS * (kind === 'E' ? 0.55 : 0.68));
      const holder = new THREE.Group();
      holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      holder.add(device);
      g.add(holder);
      g.userData.device = device;
      core.visible = false;
    }
    return g;
  }

  let ghost = null;
  let slotsOn = true, usedSlots = new Set();
  // сетка оболочки: видна, пока модуль тащат, — показывает, по какой сфере он ездит
  const guides = TUNING.shells.map((r, k) => {
    const g = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(r, 24, 12)),
      new THREE.LineBasicMaterial({ color: k ? 0x9a7cff : 0x3fb8e0, transparent: true, opacity: 0.1, depthWrite: false }));
    g.visible = false;
    group.add(g);
    return g;
  });
  return {
    group,
    pickables() {
      const list = [];
      for (const m of slotMeshes) if (m.visible) list.push(m.children[0]);
      for (const v of views.values()) list.push(v.userData.shell);
      return list;
    },
    /** Перестраивает модули по раскладке. */
    setLayout(layout, selected, slotPos) {
      for (const v of views.values()) modGroup.remove(v);
      views.clear();
      usedSlots = new Set(layout.map((m) => m.slot));
      for (const s of slotMeshes) s.visible = slotsOn && !usedSlots.has(s.userData.slot);
      for (const m of layout) {
        const v = buildModule(m);
        v.position.set(...slotPos(m.slot));
        const key = keyOf(m.slot, m.kind ?? 'B');
        if (key === selected) v.userData.shell.material.uniforms.color.value.lerp(COLOR_SEL, 0.55);
        modGroup.add(v);
        views.set(key, v);
      }
    },
    setGhost(m, pos) {
      if (ghost) { modGroup.remove(ghost); ghost = null; }
      if (!m) return;
      ghost = buildModule(m, true);
      ghost.position.set(...pos);
      modGroup.add(ghost);
    },
    setHover(slotId) {
      for (const s of slotMeshes) {
        const h = s.userData.slot === slotId;
        s.scale.setScalar(h ? 2.2 : 1);
        s.material.color.set(h ? 0xffffff : s.userData.baseColor);
      }
    },
    /** Во время волны слоты почти прозрачные, чтобы не спорить с частицами. */
    setSlotsDim(dim) { slotsDim = dim; applyOpacity(); },
    /** Обучение: выделить один слот, остальные приглушить (null — снять). */
    setSlotsFocus(id) { slotFocus = id; applyOpacity(); },
    /** Сетка оболочки shell (null — спрятать все). */
    showGuide(shell) { guides.forEach((g, k) => { g.visible = k === shell; }); },
    setSlotsVisible(v) { slotsOn = v; for (const s of slotMeshes) s.visible = v && !usedSlots.has(s.userData.slot); },
    update(t) {
      for (const s of slotMeshes) s.rotation.y = t * 0.8;
      for (const v of views.values()) {
        v.userData.arrows.children.forEach((a, i) => { a.children[1].scale.setScalar(1 + 0.08 * Math.sin(t * 4 + i)); });
        if (v.userData.device) v.userData.device.rotation.z = t * (v.userData.kind === 'E' ? -0.5 : 0.4);
      }
    },
  };
}
