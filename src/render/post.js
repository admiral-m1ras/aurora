// Постобработка: bloom в половинном разрешении, тональная компрессия и «киноплёнка»:
// цветокоррекция (холодные тени, тёплые света), виньетка, лёгкая хроматическая аберрация по краям,
// зерно и импульс при ударе (aberration + вспышка). Только картинка: физику и счёт не трогает.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

const FilmShader = {
  uniforms: {
    tDiffuse: { value: null }, time: { value: 0 }, impact: { value: 0 }, aspect: { value: 1 },
    grade: { value: 1 }, vignette: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float time; uniform float impact; uniform float aspect;
    uniform float grade; uniform float vignette;
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 c = vUv - 0.5;
      vec2 cc = vec2(c.x * aspect, c.y);
      float r2 = dot(cc, cc);
      // хроматическая аберрация: почти незаметна в центре, сильнее по краям и при ударе
      vec2 off = c * (0.0025 * r2 * 4.0 + impact * 0.012);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;
      // цветокоррекция: тени чуть в бирюзу, света чуть в тёплое, лёгкий S-контраст
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.86, 1.0, 1.08);
      vec3 hiTint = vec3(1.06, 1.0, 0.92);
      vec3 graded = col * mix(shadowTint, hiTint, smoothstep(0.05, 0.7, l));
      graded = mix(graded, graded * graded * (3.0 - 2.0 * graded), 0.25);
      graded = mix(vec3(l), graded, 1.08); // чуть насыщеннее
      col = mix(col, max(graded, 0.0), grade);
      // виньетка
      col *= mix(1.0, smoothstep(1.05, 0.25, r2 * 1.6), 0.55 * vignette);
      // вспышка при ударе
      col += impact * 0.12 * vec3(1.0, 0.85, 0.7) * (1.0 - r2);
      // зерно
      float g = hash(vUv * vec2(1931.0, 1117.0) + fract(time * 7.13)) - 0.5;
      col += g * 0.028 * grade;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export function createPost(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.5, 0.8); // порог 0.8: светятся частицы, Солнце и сияние, а не освещённые модели
  const setSize = bloom.setSize.bind(bloom);
  let div = 2; // bloom в половинном разрешении, на слабом железе — в четверть
  bloom.setSize = (w, h) => setSize(Math.max(1, Math.round(w / div)), Math.max(1, Math.round(h / div)));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // плёнка — после вывода в sRGB, чтобы виньетка и зерно работали в видимой яркости
  const film = new ShaderPass(FilmShader);
  composer.addPass(film);
  let impact = 0;
  return {
    composer, bloom, film,
    setSize(w, h) { composer.setSize(w, h); film.uniforms.aspect.value = w / Math.max(1, h); },
    /** Качество свечения: 0 — выкл, 1 — четверть разрешения, 2 — половина. На низком — без плёнки. */
    setBloomLevel(level) {
      bloom.enabled = level > 0;
      film.enabled = level > 0;
      div = level >= 2 ? 2 : 4;
    },
    /** Импульс удара: 0…1, затухает сам. */
    hit(k = 1) { impact = Math.max(impact, Math.min(1, k)); },
    render(t = 0, dt = 0) {
      film.uniforms.time.value = t;
      impact *= Math.exp(-dt * 4);
      film.uniforms.impact.value = impact;
      composer.render();
    },
  };
}
