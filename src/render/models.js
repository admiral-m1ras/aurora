// 3D-модели автора игры (Blender, скрипты от ChatGPT): модуль поля, спутники, зонд, станция, детектор.
// Файлы .glb встроены в сборку как base64 (?inline): никаких сетевых запросов, работает и по file://.
// Если модель не разобралась, игра рисует прежние простые фигуры.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import moduleUrl from '../assets/models/module.glb?inline';
import satelliteUrl from '../assets/models/satellite.glb?inline';
import probeUrl from '../assets/models/probe.glb?inline';
import stationUrl from '../assets/models/station.glb?inline';
import detectorUrl from '../assets/models/detector.glb?inline';
import weatherUrl from '../assets/models/weather.glb?inline';

const SOURCES = { module: moduleUrl, satellite: satelliteUrl, probe: probeUrl, station: stationUrl, detector: detectorUrl, weather: weatherUrl };
const templates = {};

function toBuffer(dataUrl) {
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** Разбирает все модели; ошибки не роняют игру. */
export function loadModels() {
  const loader = new GLTFLoader();
  return Promise.all(Object.entries(SOURCES).map(([name, url]) => new Promise((resolve) => {
    try {
      loader.parse(toBuffer(url), '', (gltf) => {
        const root = gltf.scene;
        // свечение в моделях задано силой 3–4: со свечением сцены (bloom) огоньки расплывались в пятна
        const seen = new Set();
        root.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = false; o.receiveShadow = false;
          for (const m of [].concat(o.material)) {
            if (seen.has(m)) continue;
            seen.add(m);
            // огоньки моделей: не ярче порога, иначе свечение сцены раздувает их в белые пятна
            if (m.emissiveIntensity > 0.5) m.emissiveIntensity = name === 'module' || name === 'station' ? 0.45 : Math.min(m.emissiveIntensity * 0.45, 0.9);
            // почти белая «керамика» (кольца модуля, обод станции) под Солнцем и окружением давала блики ярче
            // порога свечения сцены — кольца горели белым. Темнее и матовее — видна форма, а не пятно.
            const glow = m.emissive && m.emissive.getHex() !== 0;
            if (!glow && m.color && m.color.r + m.color.g + m.color.b > 1.8) {
              m.color.multiplyScalar(0.5);
              m.roughness = Math.max(m.roughness ?? 0, 0.55);
              m.metalness = Math.min(m.metalness ?? 0, 0.4);
            }
          }
        });
        templates[name] = root;
        resolve();
      }, (err) => { console.warn(`модель ${name} не загрузилась`, err); resolve(); });
    } catch (err) { console.warn(`модель ${name} не загрузилась`, err); resolve(); }
  })));
}

export const hasModel = (name) => !!templates[name];

/**
 * Копия модели. Геометрия общая. variant(material) может вернуть замену материала
 * (замены кешируются по ключу, чтобы не плодить материалы при каждой перестройке).
 */
const variantCache = new Map();
export function getModel(name, key = '', variant = null) {
  const t = templates[name];
  if (!t) return null;
  const obj = t.clone(true);
  if (variant) {
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const id = `${name}|${key}|${o.material.uuid}`;
      if (!variantCache.has(id)) variantCache.set(id, variant(o.material) ?? o.material);
      o.material = variantCache.get(id);
    });
  }
  return obj;
}

/** Свет для моделей: Солнце слева, мягкая заливка и отражения от процедурной «комнаты». */
export function addModelLighting(renderer, scene, sunPos) {
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.8);
  sun.position.copy(sunPos);
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0x9cc8ff, 0x0a0f1e, 0.35));
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;
  pmrem.dispose();
}
