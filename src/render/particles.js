// Отрисовка частиц (Points со свечением) и светящихся трасс для ограниченного числа частиц.
// Вид частицы различается и формой: протон — круг, электрон — маленький ромб, ядро гелия — кольцо.
import * as THREE from 'three';

export const SPECIES_COLORS = [
  [1.0, 0.55, 0.15], // протон — оранжевый
  [0.35, 0.8, 1.0], // электрон — голубой
  [1.0, 0.35, 0.75], // гелий — розовый
];
const SPECIES_SIZE = [0.16, 0.10, 0.22];
// при перевёрнутом законе цвета меняются: протон и электрон обмениваются цветом, гелий — в дополнительный.
// Форма остаётся прежней, чтобы вид частицы всё равно читался.
export const SPECIES_COLORS_FLIPPED = [SPECIES_COLORS[1], SPECIES_COLORS[0], [0.35, 1.0, 0.55]];

export function createParticleView(capacity, trailSlots = 160, trailLen = 28) {
  const group = new THREE.Group();
  // --- точки
  const pos = new Float32Array(capacity * 3);
  const type = new Float32Array(capacity);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aType', new THREE.BufferAttribute(type, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const uniforms = {
    scale: { value: 600 },
    colors: { value: SPECIES_COLORS.map((c) => new THREE.Vector3(...c)) },
    sizes: { value: SPECIES_SIZE },
    highlight: { value: -1 },
    stormColor: { value: new THREE.Vector3(1.0, 0.18, 0.32) },
    bright: { value: 1 }, maxSize: { value: 48 }, nearFade: { value: 0 }, // полёт с частицей: тусклее, мельче, вблизи камеры — прозрачнее
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aType;
      uniform float scale; uniform vec3 colors[3]; uniform float sizes[3]; uniform vec3 stormColor; uniform float bright, maxSize, nearFade;
      varying vec3 vC; varying float vT;
      void main() {
        float storm = step(2.5, aType);        // частицы бури: тип + 3
        float sp = aType - 3.0 * storm;
        int t = int(sp + 0.5);
        vT = sp;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vC = mix(colors[t], stormColor, storm) * bright * mix(1.0, smoothstep(0.2, 1.1, -mv.z), nearFade);
        gl_PointSize = clamp(sizes[t] * (1.0 + 0.35 * storm) * scale / -mv.z, 2.0, maxSize);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC; varying float vT;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float a;
        if (vT < 0.5) {            // протон: круг
          float r = length(p);
          a = smoothstep(1.0, 0.55, r) + 0.6 * smoothstep(0.5, 0.0, r);
        } else if (vT < 1.5) {     // электрон: ромб
          float r = abs(p.x) + abs(p.y);
          a = smoothstep(1.0, 0.6, r) + 0.6 * smoothstep(0.5, 0.0, r);
        } else {                   // ядро гелия: кольцо с ядром
          float r = length(p);
          a = smoothstep(0.15, 0.0, abs(r - 0.72)) + 0.8 * smoothstep(0.35, 0.0, r);
        }
        if (a < 0.01) discard;
        gl_FragColor = vec4(vC * a * 1.7, 1.0); // ярче порога свечения сцены: частицы светятся, модели — нет
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  group.add(points);

  // --- трассы
  const segs = trailSlots * (trailLen - 1);
  const tpos = new Float32Array(segs * 2 * 3);
  const tcol = new Float32Array(segs * 2 * 3);
  const tgeo = new THREE.BufferGeometry();
  tgeo.setAttribute('position', new THREE.BufferAttribute(tpos, 3).setUsage(THREE.DynamicDrawUsage));
  tgeo.setAttribute('color', new THREE.BufferAttribute(tcol, 3).setUsage(THREE.DynamicDrawUsage));
  const trails = new THREE.LineSegments(tgeo, new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  trails.frustumCulled = false;
  group.add(trails);

  const hist = new Float32Array(trailSlots * trailLen * 3);
  const head = new Int32Array(trailSlots);
  const filled = new Int32Array(trailSlots);
  const slotParticle = new Int32Array(trailSlots).fill(-1);
  const slotUid = new Int32Array(trailSlots);
  const slotSpecies = new Uint8Array(trailSlots);
  const slotFade = new Int32Array(trailSlots); // >0 — трасса догорает после гибели частицы
  const particleSlot = new Int32Array(capacity).fill(-1);
  let colorSign = 1;
  let palette = SPECIES_COLORS;
  let stormGroups = null; // группы волны, которые рисуются как буря
  let trailLimit = trailSlots; // сколько трасс рисовать (меньше на слабом железе)

  function track(i, sim) {
    for (let s = 0; s < trailLimit; s++) {
      if (slotParticle[s] === -1 && slotFade[s] === 0) {
        slotParticle[s] = i; slotUid[s] = sim.uid[i]; slotSpecies[s] = sim.species[i];
        head[s] = 0; filled[s] = 0; particleSlot[i] = s;
        return;
      }
    }
  }
  function untrack(i) {
    const s = particleSlot[i];
    if (s < 0) return;
    particleSlot[i] = -1;
    slotParticle[s] = -1;
    slotFade[s] = trailLen;
  }
  function clear() {
    slotParticle.fill(-1); slotFade.fill(0); particleSlot.fill(-1); filled.fill(0);
    geo.setDrawRange(0, 0); tgeo.setDrawRange(0, 0);
  }

  function pushHist(s, x, y, z) {
    head[s] = (head[s] + 1) % trailLen;
    const o = (s * trailLen + head[s]) * 3;
    hist[o] = x; hist[o + 1] = y; hist[o + 2] = z;
    if (filled[s] < trailLen) filled[s]++;
  }

  /** Обновляет буферы из симуляции. sample — добавлять ли точку в историю трасс. */
  function update(sim, sample) {
    let n = 0;
    for (let i = 0; i < sim.capacity; i++) {
      if (!sim.alive[i]) continue;
      const o = i * 3;
      pos[n * 3] = sim.pos[o]; pos[n * 3 + 1] = sim.pos[o + 1]; pos[n * 3 + 2] = sim.pos[o + 2];
      type[n] = sim.species[i] + (stormGroups && stormGroups[sim.group[i]] ? 3 : 0);
      n++;
    }
    geo.setDrawRange(0, n);
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aType.needsUpdate = true;

    if (sample) {
      for (let s = 0; s < trailSlots; s++) {
        const i = slotParticle[s];
        if (i >= 0) {
          const o = i * 3;
          pushHist(s, sim.pos[o], sim.pos[o + 1], sim.pos[o + 2]);
        } else if (slotFade[s] > 0) {
          const o = (s * trailLen + head[s]) * 3;
          pushHist(s, hist[o], hist[o + 1], hist[o + 2]);
          slotFade[s]--;
          if (slotFade[s] === 0) filled[s] = 0;
        }
      }
    }
    let v = 0;
    for (let s = 0; s < trailSlots; s++) {
      const f = filled[s];
      if (f < 2) continue;
      const c = palette[slotSpecies[s]];
      for (let k = 0; k < f - 1; k++) {
        const a = (s * trailLen + ((head[s] - k + trailLen) % trailLen)) * 3;
        const b = (s * trailLen + ((head[s] - k - 1 + trailLen) % trailLen)) * 3;
        const fa = (1 - k / (trailLen - 1)) * 0.45, fb = (1 - (k + 1) / (trailLen - 1)) * 0.45;
        tpos[v * 3] = hist[a]; tpos[v * 3 + 1] = hist[a + 1]; tpos[v * 3 + 2] = hist[a + 2];
        tcol[v * 3] = c[0] * fa; tcol[v * 3 + 1] = c[1] * fa; tcol[v * 3 + 2] = c[2] * fa;
        v++;
        tpos[v * 3] = hist[b]; tpos[v * 3 + 1] = hist[b + 1]; tpos[v * 3 + 2] = hist[b + 2];
        tcol[v * 3] = c[0] * fb; tcol[v * 3 + 1] = c[1] * fb; tcol[v * 3 + 2] = c[2] * fb;
        v++;
      }
    }
    tgeo.setDrawRange(0, v);
    tgeo.attributes.position.needsUpdate = true;
    tgeo.attributes.color.needsUpdate = true;
  }

  return {
    group, track, untrack, update, clear,
    setScale(h) { uniforms.scale.value = h; },
    /** k = 0…1: насколько приглушить точки (полёт с частицей — камера среди потока). */
    setFollowDim(k) { uniforms.bright.value = 1 - 0.45 * k; uniforms.maxSize.value = 48 - 32 * k; uniforms.nearFade.value = k; },
    setTrailLimit(n) { trailLimit = Math.max(0, Math.min(trailSlots, n)); },
    get colorSign() { return colorSign; },
    /** Знак силы: при −1 цвета точек и трасс меняются. */
    /** flags[g] = true — группа g волны рисуется красным, как буря. */
    setStormGroups(flags) { stormGroups = flags && flags.some(Boolean) ? flags : null; },
    setSign(sign) {
      colorSign = sign;
      palette = sign > 0 ? SPECIES_COLORS : SPECIES_COLORS_FLIPPED;
      palette.forEach((c, k) => uniforms.colors.value[k].set(...c));
    },
  };
}
