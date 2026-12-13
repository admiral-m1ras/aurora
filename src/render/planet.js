// Планеты: Земля (карта NASA + процедурные облака и огни), Марс, газовые и ледяные гиганты, кольца Сатурна; атмосфера по Френелю.
import * as THREE from 'three';
import { NOISE } from './glsl.js';
import jupiterUrl from '../assets/textures/jupiter.webp?inline';
import saturnUrl from '../assets/textures/saturn.webp?inline';
import uranusUrl from '../assets/textures/uranus.webp?inline';
import neptuneUrl from '../assets/textures/neptune.webp?inline';
import earthUrl from '../assets/textures/earth.webp?inline';

const TEXTURES = { earth: earthUrl, jupiter: jupiterUrl, saturn: saturnUrl, uranus: uranusUrl, neptune: neptuneUrl };

const surfaceVert = /* glsl */ `
varying vec3 vObj;
varying vec3 vN;
varying vec3 vW;
void main() {
  vObj = position;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const earthFrag = /* glsl */ `
uniform vec3 sunDir;
uniform float time;
uniform sampler2D map; uniform float useMap;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vW;
${NOISE}
void main() {
  vec3 p = normalize(vObj);
  float lat = abs(p.y);
  vec3 col; float land; float ice;
  if (useMap > 0.5) {
    // настоящая карта (NASA Blue Marble) в развёртке как у SphereGeometry (без зеркала);
    // на старте к Солнцу (−X) повёрнуты Африка и Европа. Шов прячем выбором производных
    vec2 uv = vec2(fract(1.0 - atan(p.z, p.x) / 6.2831853), 0.5 + asin(clamp(p.y, -1.0, 1.0)) / 3.14159265);
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    vec2 ub = vec2(fract(uv.x + 0.5), uv.y);
    vec2 dx2 = dFdx(ub), dy2 = dFdy(ub);
    if (abs(dx2.x) + abs(dy2.x) < abs(dx.x) + abs(dy.x)) { dx.x = dx2.x; dy.x = dy2.x; }
    vec3 tex = textureGrad(map, uv, dx, dy).rgb;
    // маска суши по цвету: океан синий и тёмный, суша зелёная или жёлтая, лёд белый
    vec3 s = sqrt(tex);
    land = smoothstep(0.004, 0.03, (s.r + s.g) * 0.5 - s.b);
    ice = smoothstep(0.55, 0.68, min(s.r, min(s.g, s.b)));
    land = max(land, ice);
    // океан на карте почти чёрный — немного поднимаем синеву
    col = tex * 1.1 + vec3(0.002, 0.009, 0.03) * (1.0 - land);
  } else {
    float h = fbm(p * 1.7 + vec3(3.0)) + 0.18 * fbm(p * 6.0);
    float sea = 0.62;
    land = smoothstep(sea, sea + 0.015, h);
    // океан: глубже — темнее
    vec3 deep = vec3(0.01, 0.05, 0.16);
    vec3 shallow = vec3(0.03, 0.22, 0.38);
    vec3 ocean = mix(deep, shallow, smoothstep(sea - 0.12, sea, h));
    // суша: зелень, степь, пустыня, горы
    float dry = fbm(p * 3.1 + vec3(7.0));
    vec3 green = vec3(0.07, 0.20, 0.06);
    vec3 steppe = vec3(0.30, 0.28, 0.13);
    vec3 desert = vec3(0.55, 0.42, 0.24);
    vec3 ground = mix(green, steppe, smoothstep(0.42, 0.58, dry));
    ground = mix(ground, desert, smoothstep(0.58, 0.68, dry) * (1.0 - smoothstep(0.35, 0.6, lat)));
    ground = mix(ground, vec3(0.35, 0.33, 0.31), smoothstep(0.78, 0.9, h));
    col = mix(ocean, ground, land);
    // полярные шапки
    ice = smoothstep(0.80, 0.86, lat + 0.06 * fbm(p * 8.0));
    col = mix(col, vec3(0.85, 0.9, 0.95), ice);
  }

  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float nd = dot(N, sunDir);
  float day = smoothstep(-0.12, 0.22, nd);
  vec3 lit = col * (0.03 + 1.0 * max(nd, 0.0));
  // блик на воде
  vec3 H = normalize(sunDir + V);
  float spec = pow(max(dot(N, H), 0.0), useMap > 0.5 ? 140.0 : 60.0) * (1.0 - land) * (1.0 - ice);
  lit += vec3(1.0, 0.9, 0.7) * spec * (useMap > 0.5 ? 0.35 : 0.6) * day;
  // огни городов на ночной стороне — только на суше без льда
  float cityMask = land * (1.0 - ice) * smoothstep(0.55, 0.75, fbm(p * 9.0 + vec3(2.0)));
  float sparks = smoothstep(0.62, 0.8, vnoise(p * 140.0)) * cityMask;
  vec3 night = vec3(1.0, 0.68, 0.3) * sparks * 1.4;
  col = lit * day + night * (1.0 - day) + col * 0.03;
  // красноватый край терминатора (только узкая полоса: без отрицательных значений,
  // иначе bloom разносит их красно-фиолетовыми пятнами)
  col += vec3(0.35, 0.12, 0.03) * max(1.0 - abs(nd) * 9.0, 0.0) * 0.035 * step(-0.12, nd);
  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
}`;

const marsFrag = /* glsl */ `
uniform vec3 sunDir;
uniform float time;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vW;
${NOISE}
// кратер: кольцевой вал и тёмное дно по ячеистому шуму
float craters(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  float d = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(float(x), float(y), float(z));
    vec3 o = vec3(hash31(i + g), hash31(i + g + 3.1), hash31(i + g + 7.7));
    d = min(d, length(g + o - f));
  }
  return d;
}
void main() {
  vec3 p = normalize(vObj);
  float h = fbm(p * 2.2 + vec3(1.3));
  float dark = smoothstep(0.48, 0.62, fbm(p * 1.6 + vec3(8.0)));
  vec3 rust = vec3(0.62, 0.27, 0.12);
  vec3 ochre = vec3(0.78, 0.48, 0.26);
  vec3 basalt = vec3(0.25, 0.12, 0.07);
  vec3 col = mix(rust, ochre, smoothstep(0.4, 0.7, h));
  col = mix(col, basalt, dark * 0.75);
  float c = craters(p * 7.0);
  col *= 0.85 + 0.3 * smoothstep(0.12, 0.2, c) - 0.25 * (1.0 - smoothstep(0.0, 0.15, c));
  float c2 = craters(p * 19.0);
  col *= 0.92 + 0.12 * smoothstep(0.1, 0.18, c2);
  // небольшие полярные шапки
  float ice = smoothstep(0.9, 0.94, abs(p.y) + 0.03 * fbm(p * 10.0));
  col = mix(col, vec3(0.9, 0.88, 0.85), ice);
  vec3 N = normalize(vN);
  float nd = dot(N, sunDir);
  float day = smoothstep(-0.08, 0.2, nd);
  vec3 lit = col * (0.02 + 1.05 * max(nd, 0.0));
  gl_FragColor = vec4(lit * day + col * 0.03, 1.0);
}`;

const cloudFrag = /* glsl */ `
uniform vec3 sunDir;
uniform float time;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vW;
${NOISE}
void main() {
  vec3 p = normalize(vObj);
  vec3 q = p * 2.6 + vec3(time * 0.01, 0.0, time * 0.006);
  float c = fbm(q + 0.6 * vec3(fbm(q * 1.3), fbm(q * 1.3 + 4.0), 0.0));
  float a = smoothstep(0.52, 0.78, c) * 0.85;
  vec3 N = normalize(vN);
  float nd = dot(N, sunDir);
  float day = smoothstep(-0.1, 0.25, nd);
  vec3 col = vec3(1.0) * (0.02 + 0.9 * max(nd, 0.0));
  gl_FragColor = vec4(col, a * (0.15 + 0.85 * day));
}`;


// Газовый или ледяной гигант: полосы по широте, завихрения на их границах, пятно-вихрь.
const gasFrag = /* glsl */ `
uniform vec3 sunDir;
uniform float time;
uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform vec3 c3;
uniform float bands; uniform float turb; uniform float spot; uniform float bright;
uniform sampler2D map; uniform float useMap; uniform float texGain; uniform vec3 texTint;
varying vec3 vObj;
varying vec3 vN;
varying vec3 vW;
${NOISE}
void main() {
  vec3 p = normalize(vObj);
  float lat = p.y;
  // завихрения: сдвигаем широту шумом, сильнее на границах полос
  float w = fbm(vec3(p.x * 3.0 + time * 0.01, p.y * 9.0, p.z * 3.0)) - 0.5;
  float sw = fbm(p * 14.0 + vec3(time * 0.02, 0.0, 0.0)) - 0.5;
  float y = lat + turb * (0.07 * w + 0.025 * sw);
  float b = y * bands;
  float t1 = 0.5 + 0.5 * sin(b * 3.14159);
  float t2 = 0.5 + 0.5 * sin(b * 1.7 + 1.3);
  vec3 col = mix(c0, c1, smoothstep(0.25, 0.75, t1));
  col = mix(col, c2, smoothstep(0.6, 0.95, t2) * 0.7);
  col = mix(col, c3, smoothstep(0.75, 1.0, abs(lat)) * 0.6);
  col *= 0.92 + 0.16 * fbm(vec3(p.x * 6.0, p.y * 40.0, p.z * 6.0));
  // большое пятно-вихрь в южном полушарии
  if (spot > 0.5) {
    vec3 sc = normalize(vec3(-0.75, -0.36, 0.55));
    vec3 dd = p - sc;
    float e = length(vec2(dot(dd, normalize(cross(vec3(0.0, 1.0, 0.0), sc))) * 0.55, dd.y));
    float sm = 1.0 - smoothstep(0.06, 0.11, e);
    float sw2 = 0.5 + 0.5 * sin(e * 90.0 - atan(dd.y, dd.x) * 2.0);
    col = mix(col, c3 * 1.25 * (0.8 + 0.2 * sw2), sm * 0.85);
  }
  // текстура-развёртка (если есть): долгота и широта точки сферы; шов прячем выбором производных
  if (useMap > 0.5) {
    vec2 uv = vec2(fract(atan(p.z, p.x) / 6.2831853 + 0.2), 0.5 + asin(clamp(p.y, -1.0, 1.0)) / 3.14159265);
    vec2 dx = dFdx(uv), dy = dFdy(uv);
    vec2 ub = vec2(fract(uv.x + 0.5), uv.y);
    vec2 dx2 = dFdx(ub), dy2 = dFdy(ub);
    if (abs(dx2.x) + abs(dy2.x) < abs(dx.x) + abs(dy.x)) { dx.x = dx2.x; dy.x = dy2.x; }
    col = textureGrad(map, uv, dx, dy).rgb * texGain * texTint;
  }
  vec3 N = normalize(vN);
  float nd = dot(N, sunDir);
  float day = smoothstep(-0.1, 0.25, nd);
  vec3 lit = col * bright * (0.025 + max(nd, 0.0));
  // потемнение к краю диска
  vec3 V = normalize(cameraPosition - vW);
  lit *= 0.55 + 0.45 * pow(max(dot(N, V), 0.0), 0.35);
  gl_FragColor = vec4(lit * day + col * 0.03, 1.0);
}`;

// Кольца: плотность по радиусу (с делением Кассини) и тень планеты.
const ringVert = /* glsl */ `
varying vec3 vW; varying vec3 vL;
void main() { vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const ringFrag = /* glsl */ `
uniform vec3 sunDir; uniform float inner; uniform float outer;
varying vec3 vW; varying vec3 vL;
${NOISE}
void main() {
  float r = length(vL.xy);
  float u = (r - inner) / (outer - inner);
  if (u < 0.0 || u > 1.0) discard;
  float dens = 0.35 + 0.65 * vnoise(vec3(r * 60.0, 0.0, 0.0));
  dens *= 0.6 + 0.4 * vnoise(vec3(r * 9.0, 1.0, 0.0));
  dens *= smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.93, 1.0, u));
  // деление Кассини около 1,95–2,03 радиуса Сатурна
  dens *= 1.0 - 0.85 * (smoothstep(1.93, 1.95, r) - smoothstep(2.02, 2.04, r));
  // внутреннее кольцо C прозрачнее
  dens *= mix(0.35, 1.0, smoothstep(1.48, 1.55, r));
  vec3 col = mix(vec3(0.75, 0.66, 0.5), vec3(0.95, 0.88, 0.72), vnoise(vec3(r * 25.0, 3.0, 0.0)));
  // тень планеты: точка за планетой относительно Солнца
  vec3 P = vW;
  float along = dot(P, sunDir);
  float perp = length(P - along * sunDir);
  float shadow = (along < 0.0 && perp < 1.0) ? 0.08 : 1.0;
  gl_FragColor = vec4(col * dens * shadow * 0.9, dens * 0.85);
}`;

const atmoFrag = /* glsl */ `
uniform vec3 sunDir;
uniform vec3 color;
uniform float power;
varying vec3 vN;
varying vec3 vW;
varying vec3 vObj;
void main() {
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float fr = 1.0 - max(dot(N, V), 0.0);
  float rim = pow(fr, power);
  float day = smoothstep(-0.35, 0.4, dot(N, sunDir));
  vec3 col = color * rim * (0.05 + 0.9 * day);
  gl_FragColor = vec4(col, 1.0);
}`;

export function createPlanet(def) {
  const group = new THREE.Group();
  const spin = new THREE.Group(); // вращается вокруг оси Y
  group.add(spin);
  const sunDir = new THREE.Vector3(-1, 0, 0);
  const uniforms = { sunDir: { value: sunDir }, time: { value: 0 } };

  const geo = new THREE.SphereGeometry(def.R, 128, 96);
  const isEarth = def.key === 'earth';
  const isGiant = def.style === 'gas' || def.style === 'ice';
  let surfaceMat;
  if (isGiant) {
    const pal = def.palette;
    surfaceMat = new THREE.ShaderMaterial({
      uniforms: {
        ...uniforms,
        c0: { value: new THREE.Vector3(...pal[0]) }, c1: { value: new THREE.Vector3(...pal[1]) },
        c2: { value: new THREE.Vector3(...pal[2]) }, c3: { value: new THREE.Vector3(...pal[3]) },
        bands: { value: def.bands ?? 6 }, bright: { value: def.brightness ?? 0.5 }, turb: { value: def.style === 'ice' ? 0.35 : 1 }, spot: { value: def.spot ? 1 : 0 },
        map: { value: null }, useMap: { value: 0 }, texGain: { value: def.texGain ?? 1.35 }, texTint: { value: new THREE.Vector3(...(def.texTint ?? [1, 1, 1])) },
      },
      vertexShader: surfaceVert, fragmentShader: gasFrag,
    });
  } else if (isEarth) {
    surfaceMat = new THREE.ShaderMaterial({ uniforms: { ...uniforms, map: { value: null }, useMap: { value: 0 } }, vertexShader: surfaceVert, fragmentShader: earthFrag });
  } else {
    surfaceMat = new THREE.ShaderMaterial({ uniforms, vertexShader: surfaceVert, fragmentShader: marsFrag });
  }
  if (TEXTURES[def.texture]) {
    // текстура встроена в сборку (data URL): без сетевых запросов
    new THREE.TextureLoader().load(TEXTURES[def.texture], (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      surfaceMat.uniforms.map.value = tex;
      surfaceMat.uniforms.useMap.value = 1;
    });
  }
  const surface = new THREE.Mesh(geo, surfaceMat);
  spin.add(surface);

  if (def.rings) {
    const { inner, outer } = def.rings;
    const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 256, 1), new THREE.ShaderMaterial({
      uniforms: { sunDir: uniforms.sunDir, inner: { value: inner }, outer: { value: outer } },
      vertexShader: ringVert, fragmentShader: ringFrag,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    ring.rotation.x = -Math.PI / 2; // в плоскости экватора y = 0
    group.add(ring);
  }

  let clouds = null;
  if (isEarth) {
    clouds = new THREE.Mesh(new THREE.SphereGeometry(def.R * 1.012, 96, 64), new THREE.ShaderMaterial({
      uniforms, vertexShader: surfaceVert, fragmentShader: cloudFrag,
      transparent: true, depthWrite: false,
    }));
    spin.add(clouds);
  }

  const atmoColor = def.atmo ? new THREE.Color(...def.atmo) : isEarth ? new THREE.Color(0.3, 0.6, 1.0) : new THREE.Color(0.9, 0.55, 0.4);
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(def.R * (isEarth ? 1.045 : isGiant ? 1.035 : 1.03), 96, 64), new THREE.ShaderMaterial({
    uniforms: { sunDir: uniforms.sunDir, color: { value: atmoColor }, power: { value: isEarth ? 3.2 : isGiant ? 3.8 : 4.5 } },
    vertexShader: surfaceVert, fragmentShader: atmoFrag,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  group.add(atmo);

  return {
    group,
    update(t, dt) {
      uniforms.time.value = t;
      spin.rotation.y += (dt * Math.PI * 2) / def.rotationPeriod;
      if (clouds) clouds.rotation.y += dt * 0.004;
    },
    setSunDir(v) { sunDir.copy(v).normalize(); },
    /** Яркость атмосферы (0..1) — для Марса показывает, сколько воздуха осталось. */
    setAtmosphere(k) { atmo.material.uniforms.color.value.copy(atmoColor).multiplyScalar(0.25 + 0.75 * k); },
    dispose() {
      surfaceMat.uniforms?.map?.value?.dispose();
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    },
  };
}
