// Полярное сияние по реальным попаданиям: накопленная энергия по магнитной долготе
// для каждого полюса → складчатые занавесы вдоль овала.
import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { magBasis } from '../physics/fields.js';
import { OVAL_LAT } from '../game/wave.js';

const BINS = 256;

const vert = /* glsl */ `
attribute float aPhi;
attribute float aH;
uniform vec3 axisA; uniform vec3 axisE1; uniform vec3 axisE2;
uniform float colat; uniform float R; uniform float height; uniform float time; uniform vec3 off;
varying float vPhi; varying float vH; varying vec3 vW;
${NOISE}
void main() {
  float phi = aPhi * 6.2831853;
  // складки занавеса: колебания широты вдоль овала
  float fold = 0.045 * sin(phi * 7.0 + time * 0.4) + 0.03 * (vnoise(vec3(phi * 3.0, time * 0.15, 0.0)) - 0.5);
  float th = colat + fold + aH * 0.02;
  float r = R * (1.012 + aH * height);
  vec3 dir = cos(th) * axisA + sin(th) * (cos(phi) * axisE1 + sin(phi) * axisE2);
  // луч из центра диполя (он может быть смещён) до сферы радиуса r
  float od = dot(off, dir);
  float t = -od + sqrt(max(od * od - dot(off, off) + r * r, 0.0));
  vec4 w = modelMatrix * vec4(off + dir * t, 1.0);
  vW = w.xyz; vPhi = aPhi; vH = aH;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const frag = /* glsl */ `
uniform sampler2D energy; uniform float row; uniform float time;
uniform vec3 lowC; uniform vec3 mainC; uniform vec3 topC; uniform float gain;
varying float vPhi; varying float vH; varying vec3 vW;
${NOISE}
void main() {
  float e = texture2D(energy, vec2(vPhi, row)).r;
  float rays = 0.45 + 0.75 * vnoise(vec3(vPhi * 160.0, time * 0.6, 0.0));
  rays *= 0.7 + 0.3 * sin(vPhi * 900.0 + time);
  vec3 c = mix(lowC, mainC, smoothstep(0.0, 0.12, vH));
  c = mix(c, topC, smoothstep(0.45, 0.85, vH));
  float a = smoothstep(0.0, 0.05, vH) * (1.0 - smoothstep(0.55, 1.0, vH));
  a *= 1.0 - 0.6 * smoothstep(0.2, 1.0, vH);
  float I = e * gain * rays * a;
  gl_FragColor = vec4(c * I, 1.0);
}`;

/** Расстояние вдоль луча из точки o (внутри сферы) по направлению d до сферы радиуса r. */
export function rayToSphere(o, d, r) {
  const od = o[0] * d[0] + o[1] * d[1] + o[2] * d[2];
  const oo = o[0] * o[0] + o[1] * o[1] + o[2] * o[2];
  return -od + Math.sqrt(Math.max(od * od - oo + r * r, 0));
}

export function createAurora(planet, field) {
  const off = field.offset ?? [0, 0, 0];
  const group = new THREE.Group();
  const data = new Uint8Array(BINS * 2 * 4);
  const tex = new THREE.DataTexture(data, BINS, 2, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  const acc = [new Float32Array(BINS), new Float32Array(BINS)];
  const { a, e1, e2 } = magBasis(field.axis);
  const colatDeg = 90 - (OVAL_LAT + 5);
  const time = { value: 0 };

  const N = 384, M = 14;
  const aPhi = new Float32Array((N + 1) * (M + 1));
  const aH = new Float32Array((N + 1) * (M + 1));
  const idx = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    aPhi[i * (M + 1) + j] = i / N; aH[i * (M + 1) + j] = j / M;
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const p = i * (M + 1) + j, q = (i + 1) * (M + 1) + j;
    idx.push(p, q, p + 1, q, q + 1, p + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((N + 1) * (M + 1) * 3), 3));
  geo.setAttribute('aPhi', new THREE.BufferAttribute(aPhi, 1));
  geo.setAttribute('aH', new THREE.BufferAttribute(aH, 1));
  geo.setIndex(idx);

  const col = planet.aurora;
  const meshes = [];
  for (let pole = 0; pole < 2; pole++) {
    const s = pole === 0 ? 1 : -1;
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      uniforms: {
        axisA: { value: new THREE.Vector3(a[0] * s, a[1] * s, a[2] * s) },
        axisE1: { value: new THREE.Vector3(...e1) },
        axisE2: { value: new THREE.Vector3(...e2) },
        colat: { value: (colatDeg * Math.PI) / 180 },
        R: { value: planet.R }, height: { value: 0.42 }, time,
        off: { value: new THREE.Vector3(...(field.offset ?? [0, 0, 0])) },
        energy: { value: tex }, row: { value: pole === 0 ? 0.25 : 0.75 },
        lowC: { value: new THREE.Vector3(...col.lowColor) },
        mainC: { value: new THREE.Vector3(...col.mainColor) },
        topC: { value: new THREE.Vector3(...col.topColor) },
        gain: { value: planet.auroraGain ?? 2.6 },
      },
      vertexShader: vert, fragmentShader: frag,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
    m.frustumCulled = false;
    meshes.push(m);
    group.add(m);
  }

  // кольца-цели: где начинается полярный овал (65° магнитной широты)
  const rings = [];
  for (let pole = 0; pole < 2; pole++) {
    const s = pole === 0 ? 1 : -1;
    const th = ((90 - OVAL_LAT) * Math.PI) / 180;
    const pts = [];
    for (let i = 0; i <= 128; i++) {
      const phi = (i / 128) * Math.PI * 2;
      const r = planet.R * 1.004;
      const d = [0, 1, 2].map((k) => Math.cos(th) * a[k] * s + Math.sin(th) * (Math.cos(phi) * e1[k] + Math.sin(phi) * e2[k]));
      const t = rayToSphere(off, d, r);
      pts.push(new THREE.Vector3(off[0] + d[0] * t, off[1] + d[1] * t, off[2] + d[2] * t));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({
      color: 0x66ffaa, dashSize: 0.05, gapSize: 0.04, transparent: true, opacity: 0.0, depthWrite: false,
    }));
    line.computeLineDistances();
    rings.push(line);
    group.add(line);
  }

  let total = 0, boost = 0;
  const baseGain = meshes[0].material.uniforms.gain.value;
  return {
    group,
    /** Попадание частицы в овал: полюс, магнитная долгота, энергия. */
    deposit(pole, lon, energy) {
      const b = Math.floor((lon / (Math.PI * 2)) * BINS) % BINS;
      const arr = acc[pole];
      // размазываем по соседним ячейкам
      for (let k = -16; k <= 16; k++) {
        const w = Math.exp(-(k * k) / 60) * 0.35;
        arr[(b + k + BINS) % BINS] += energy * w;
      }
      total += energy;
    },
    setTargets(north, south) {
      rings[0].material.opacity = north ? 0.55 : 0;
      rings[1].material.opacity = south ? 0.55 : 0;
    },
    reset() { acc[0].fill(0); acc[1].fill(0); total = 0; boost = 0; },
    /** Победа: сияние вспыхивает и гаснет медленнее обычного. */
    flare() { boost = 1.6; },
    /** scale — энергия, при которой ячейка светит на полную. */
    update(t, dt, scale) {
      time.value = t;
      boost = Math.max(0, boost - dt * 0.3);
      for (const m of meshes) m.material.uniforms.gain.value = baseGain * (1 + boost);
      const decay = Math.exp(-dt / (6 * (1 + boost * 3)));
      for (let pole = 0; pole < 2; pole++) {
        const arr = acc[pole];
        for (let i = 0; i < BINS; i++) {
          arr[i] *= decay;
          const v = 1 - Math.exp(-arr[i] / scale);
          data[(pole * BINS + i) * 4] = Math.min(255, v * 255);
        }
      }
      tex.needsUpdate = true;
      const pulse = 0.4 + 0.25 * Math.sin(t * 3);
      for (const r of rings) if (r.material.opacity > 0) r.material.opacity = pulse;
    },
  };
}
