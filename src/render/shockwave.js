// Волна переворота закона: расширяющаяся светящаяся сфера проходит через всю сцену.
import * as THREE from 'three';

const vert = /* glsl */ `
varying vec3 vN; varying vec3 vW;
void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const frag = /* glsl */ `
uniform vec3 color; uniform float alpha; uniform float fill;
varying vec3 vN; varying vec3 vW;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  float f = pow(1.0 - abs(dot(normalize(vN), V)), 3.0);
  gl_FragColor = vec4(color * (fill + f) * alpha, 1.0);
}`;

export function createShockwave() {
  const mat = new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color() }, alpha: { value: 0 }, fill: { value: 0.05 } },
    vertexShader: vert, fragmentShader: frag,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), mat);
  mesh.visible = false;
  mesh.frustumCulled = false;
  let t = -1, peak = 1.6;
  const DUR = 1.4;
  return {
    group: mesh,
    /** Запуск из точки from; цвет зависит от нового знака (или задан явно: фронт выброса плазмы). */
    fire(from, sign, color) {
      t = 0;
      mesh.position.copy(from);
      mat.uniforms.color.value.set(color ?? (sign > 0 ? 0x66ccff : 0xff4a8a));
      // фронт выброса — только светящийся край, без заливки: иначе он похож на второе Солнце
      mat.uniforms.fill.value = color == null ? 0.05 : 0;
      peak = color == null ? 1.6 : 1.1;
      mesh.visible = true;
    },
    update(dt) {
      if (t < 0) return;
      t += dt;
      const k = t / DUR;
      if (k >= 1) { t = -1; mesh.visible = false; return; }
      mesh.scale.setScalar(0.5 + k * 34);
      mat.uniforms.alpha.value = peak * (1 - k) * Math.min(1, k * 8);
    },
  };
}
