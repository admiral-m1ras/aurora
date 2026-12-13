// Звёздное небо и процедурный Млечный Путь.
import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { mulberry32 } from '../physics/sim.js';

const skyVert = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const skyFrag = /* glsl */ `
varying vec3 vDir;
${NOISE}
void main() {
  vec3 d = normalize(vDir);
  // плоскость галактики наклонена к сцене
  vec3 gN = normalize(vec3(0.25, 0.9, 0.35));
  float b = dot(d, gN);
  float band = exp(-b * b * 18.0);
  float dust = fbm(d * 6.0);
  float clouds = fbm(d * 3.0 + vec3(5.0));
  float lane = smoothstep(0.45, 0.7, fbm(d * 9.0 + vec3(2.0))) * exp(-b * b * 120.0);
  vec3 col = vec3(0.004, 0.006, 0.014);
  col += band * (0.025 + 0.06 * clouds) * mix(vec3(0.5, 0.55, 0.8), vec3(0.9, 0.75, 0.6), dust);
  col *= 1.0 - 0.7 * lane;
  col += vec3(0.02, 0.0, 0.03) * smoothstep(0.6, 0.85, fbm(d * 2.0 + vec3(9.0)));
  gl_FragColor = vec4(col, 1.0);
}`;

export function createSky() {
  const group = new THREE.Group();
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), new THREE.ShaderMaterial({
    vertexShader: skyVert, fragmentShader: skyFrag, side: THREE.BackSide, depthWrite: false,
  }));
  sphere.renderOrder = -10;
  group.add(sphere);

  const rnd = mulberry32(12345);
  const N = 6000;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const size = new Float32Array(N);
  const gN = new THREE.Vector3(0.25, 0.9, 0.35).normalize();
  for (let i = 0; i < N; i++) {
    let v;
    // чаще у полосы галактики
    for (;;) {
      v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
      const l = v.length();
      if (l > 1 || l < 0.01) continue;
      v.divideScalar(l);
      const b = v.dot(gN);
      if (rnd() < 0.35 + 0.65 * Math.exp(-b * b * 10)) break;
    }
    v.multiplyScalar(300);
    pos.set([v.x, v.y, v.z], i * 3);
    const t = rnd();
    const c = t < 0.15 ? [1, 0.75, 0.55] : t < 0.35 ? [0.7, 0.8, 1] : [1, 0.97, 0.92];
    const m = 0.3 + Math.pow(rnd(), 6) * 2.5;
    col.set([c[0] * m, c[1] * m, c[2] * m], i * 3);
    size[i] = 1.0 + Math.pow(rnd(), 8) * 3.0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const stars = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { pixelRatio: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float size; attribute vec3 color; varying vec3 vC; uniform float pixelRatio;
      void main() { vC = color; gl_PointSize = size * pixelRatio; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC;
      void main() { float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); gl_FragColor = vec4(vC * a, 1.0); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  stars.renderOrder = -9;
  group.add(stars);
  return {
    group,
    setPixelRatio(r) { stars.material.uniforms.pixelRatio.value = r; },
    follow(camera) { group.position.copy(camera.position); },
  };
}
