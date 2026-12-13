// Снимки планет для карты миссий: те же шейдеры и текстуры, что в игре, отрисованные в картинку.
// Отдельный маленький рендерер, чтобы не трогать кадр игры; после съёмки он освобождается.
import * as THREE from 'three';
import { createPlanet } from './planet.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Снимок на чёрном фоне → PNG с прозрачностью. Диск планеты непрозрачный (ночная сторона закрывает звёзды),
 * всё снаружи (атмосфера, кольца) получает прозрачность по яркости — как свечение поверх любого фона.
 */
function toAlpha(glCanvas, camera, R) {
  const n = glCanvas.width;
  const c2 = document.createElement('canvas');
  c2.width = c2.height = n;
  const ctx = c2.getContext('2d');
  ctx.drawImage(glCanvas, 0, 0);
  const img = ctx.getImageData(0, 0, n, n);
  const d = img.data;
  // центр и радиус диска планеты на картинке
  const ctr = new THREE.Vector3(0, 0, 0).project(camera);
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const dist = camera.position.length();
  const edge = right.multiplyScalar(R * dist / Math.sqrt(dist * dist - R * R)).project(camera); // касательная к сфере
  const cx = (ctr.x + 1) / 2 * n, cy = (1 - ctr.y) / 2 * n;
  const rad = Math.abs((edge.x - ctr.x) / 2 * n);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const m = Math.max(r, g, b);
      const disk = Math.min(1, Math.max(0, rad - 0.5 - Math.hypot(x + 0.5 - cx, y + 0.5 - cy))); // 1 внутри, сглаженный край
      const lumA = m / 255;
      const a = disk + (1 - disk) * lumA;
      if (a <= 0) { d[i + 3] = 0; continue; }
      // цвет до наложения: c·a = исходный (свечение на чёрном)
      d[i] = Math.min(255, r / a); d[i + 1] = Math.min(255, g / a); d[i + 2] = Math.min(255, b / a);
      d[i + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return c2.toDataURL('image/png');
}

/**
 * @param {object} planets  PLANETS: ключ → описание планеты
 * @param {number} size     сторона картинки в пикселях
 * @returns {Promise<Record<string, string>>} ключ планеты → data URL (PNG на чёрном фоне)
 */
export async function renderPlanetThumbs(planets, size = 384) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const sun = new THREE.Vector3(-1, 0.35, 0.75).normalize(); // свет слева-спереди: серп с тенью справа
  const made = Object.entries(planets).map(([key, def]) => {
    const p = createPlanet({ ...def, key });
    p.setSunDir(sun);
    p.update(0, 0);
    return { key, def, p };
  });
  const shoot = () => {
    const out = {};
    for (const { key, def, p } of made) {
      scene.add(p.group);
      // в кадр — диск планеты, у Сатурна — кольца; камера чуть сверху, чтобы кольца читались
      const r = def.rings ? def.rings.outer * 1.04 : def.R * 1.12;
      const dist = r / Math.tan((camera.fov * Math.PI) / 360);
      camera.position.set(0, dist * (def.rings ? 0.32 : 0.08), dist);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
      out[key] = toAlpha(canvas, camera, def.R);
      scene.remove(p.group);
    }
    return out;
  };
  await wait(60); // текстуры из data URL декодируются асинхронно
  let thumbs = shoot();
  await wait(500);
  thumbs = shoot(); // второй снимок — когда все текстуры точно на месте
  for (const { p } of made) p.dispose();
  renderer.dispose();
  renderer.forceContextLoss();
  return thumbs;
}
