// Солнце: шейдер с грануляцией, корона-билборд, вспышки при выпуске волны.
import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { Lensflare, LensflareElement } from 'three/examples/jsm/objects/Lensflare.js';

/** Текстура блика объектива: мягкий круг или шестиугольник (как от диафрагмы), нарисовано в коде. */
function flareTex(kind, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const h = size / 2;
  if (kind === 'hex') {
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i + Math.PI / 6; g.lineTo(h + Math.cos(a) * h * 0.9, h + Math.sin(a) * h * 0.9); }
    g.closePath();
    const gr = g.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0.2)');
    g.fillStyle = gr; g.fill();
  } else if (kind === 'ring') {
    const gr = g.createRadialGradient(h, h, h * 0.6, h, h, h);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
  } else {
    const gr = g.createRadialGradient(h, h, 0, h, h, h);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const sunVert = /* glsl */ `
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
void main() {
  vObj = position; vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const sunFrag = /* glsl */ `
uniform float time; uniform float flare;
varying vec3 vObj; varying vec3 vN; varying vec3 vW;
${NOISE}
void main() {
  vec3 p = normalize(vObj);
  float g = fbm(p * 9.0 + vec3(0.0, time * 0.05, 0.0));
  float cells = vnoise(p * 38.0 + vec3(time * 0.2));
  float spots = smoothstep(0.72, 0.8, fbm(p * 2.5 + vec3(time * 0.01)));
  vec3 V = normalize(cameraPosition - vW);
  float mu = max(dot(normalize(vN), V), 0.0);
  float limb = 0.45 + 0.55 * pow(mu, 0.6); // потемнение к краю диска
  vec3 col = mix(vec3(1.0, 0.45, 0.08), vec3(1.0, 0.85, 0.45), g * 0.9 + cells * 0.25);
  col *= (1.0 - 0.6 * spots);
  col *= limb * (1.15 + flare * 1.0);
  gl_FragColor = vec4(col, 1.0);
}`;
const coronaVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv * 2.0 - 1.0;
  // билборд: всегда лицом к камере
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  mv.xy += position.xy;
  gl_Position = projectionMatrix * mv;
}`;
const coronaFrag = /* glsl */ `
uniform float time; uniform float flare; uniform float inner;
varying vec2 vUv;
${NOISE}
void main() {
  float r = length(vUv);
  float a = atan(vUv.y, vUv.x);
  float streams = fbm3(vec3(cos(a) * 3.0, sin(a) * 3.0, r * 2.0 - time * 0.15));
  float glow = pow(max(1.0 - (r - inner) / (1.0 - inner), 0.0), 2.4);
  glow *= 0.55 + 0.9 * streams;
  glow += 0.25 * pow(max(1.0 - r, 0.0), 6.0);
  vec3 col = mix(vec3(1.0, 0.45, 0.12), vec3(1.0, 0.8, 0.5), streams) * glow * 0.32 * (1.0 + flare * 1.5);
  gl_FragColor = vec4(col, 1.0);
}`;

export function createSun(radius = 3.5) {
  const group = new THREE.Group();
  const uniforms = { time: { value: 0 }, flare: { value: 0 } };
  const ball = new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 48), new THREE.ShaderMaterial({
    uniforms, vertexShader: sunVert, fragmentShader: sunFrag,
  }));
  group.add(ball);
  const size = radius * 2.6;
  const corona = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size * 2), new THREE.ShaderMaterial({
    uniforms: { ...uniforms, inner: { value: radius / size * 0.9 } },
    vertexShader: coronaVert, fragmentShader: coronaFrag,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  corona.renderOrder = -1;
  group.add(corona);
  // блики объектива: Солнце за планетой — блики гаснут сами (проверка глубины в Lensflare)
  const glow = flareTex('glow', 256), hex = flareTex('hex'), ring = flareTex('ring');
  const lens = new Lensflare();
  lens.addElement(new LensflareElement(glow, 420, 0, new THREE.Color(1.0, 0.72, 0.4)));
  lens.addElement(new LensflareElement(hex, 60, 0.35, new THREE.Color(0.2, 0.55, 0.5)));
  lens.addElement(new LensflareElement(hex, 90, 0.55, new THREE.Color(0.55, 0.33, 0.15)));
  lens.addElement(new LensflareElement(ring, 170, 0.75, new THREE.Color(0.18, 0.3, 0.55)));
  lens.addElement(new LensflareElement(hex, 45, 0.92, new THREE.Color(0.3, 0.6, 0.42)));
  lens.addElement(new LensflareElement(glow, 120, 1.15, new THREE.Color(0.55, 0.4, 0.3)));
  lens.raycast = () => {};
  group.add(lens);
  let flare = 0;
  return {
    group,
    flare(k = 1) { flare = Math.max(flare, k); },
    update(t, dt) {
      uniforms.time.value = t;
      flare = Math.max(0, flare - dt * 0.6);
      uniforms.flare.value = flare;
      ball.rotation.y += dt * 0.02;
    },
  };
}
