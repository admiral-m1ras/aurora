// Параметры планет для игры. Числа поля — игровые (масштаб условный),
// углы наклона и сдвига взяты из «Досье» (см. src/game/dossier.js в этапе B).
import { norm3 } from '../physics/fields.js';
import { TUNING } from './config.js';

export function tiltAxis(deg, azimuthDeg = 0) {
  const t = (deg * Math.PI) / 180, a = (azimuthDeg * Math.PI) / 180;
  // ось вращения — +Y; наклоняем в сторону азимута (0 — к Солнцу, −X)
  return norm3([-Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)]);
}

export const PLANETS = {
  earth: {
    key: 'earth',
    name: 'Земля',
    R: 1,
    texture: 'earth', // NASA Visible Earth, Blue Marble — общественное достояние
    // поле на магнитном экваторе у поверхности, игровые единицы
    B0: TUNING.earthB0,
    // ось поля наклонена примерно на 10° к оси вращения
    axis: tiltAxis(10, 60),
    // магнитный момент Земли направлен к югу: силовые линии входят в планету у северного полюса
    polarity: -1,
    offset: [0, 0, 0],
    rotationPeriod: 90, // секунд на оборот — только для картинки
    aurora: { lowColor: [0.55, 0.25, 1.0], mainColor: [0.2, 1.0, 0.45], topColor: [1.0, 0.25, 0.3] },
  },
  mars: {
    key: 'mars',
    name: 'Марс',
    R: 1,
    // глобального поля нет
    B0: 0,
    axis: [0, 1, 0],
    polarity: 1,
    offset: [0, 0, 0],
    // атмосфера: частица, долетевшая до r = 1,08, считается сорвавшей частицу воздуха
    hitR: 1.08,
    // остаточная намагниченность коры: несколько локальных участков, сильнее на юге
    patches: [
      { center: [-0.95, -0.75, 0.35], radius: 0.6, dir: [0, 0, 1], B: 2.4 },
      { center: [-0.7, -1.0, -0.55], radius: 0.5, dir: [0.3, 1, 0], B: 2.0 },
      { center: [-1.15, 0.1, -0.6], radius: 0.4, dir: [0, -1, 0.4], B: 1.6 },
    ],
    rotationPeriod: 95,
    aurora: { lowColor: [0.3, 0.3, 1.0], mainColor: [0.3, 0.9, 0.6], topColor: [0.9, 0.3, 0.4] },
  },
  jupiter: {
    key: 'jupiter',
    name: 'Юпитер',
    style: 'gas',
    R: 1,
    // самое сильное поле: в игре в 4 раза сильнее земного
    B0: TUNING.earthB0 * 4,
    axis: tiltAxis(10, 200),
    polarity: 1, // момент Юпитера смотрит на север, в отличие от земного
    offset: [0, 0.1, 0],
    rotationPeriod: 40,
    palette: [[0.86, 0.78, 0.66], [0.70, 0.50, 0.34], [0.93, 0.89, 0.80], [0.55, 0.36, 0.24]],
    bands: 9, spot: true,
    texture: 'jupiter', // развёртка автора игры (src/assets/textures/jupiter.webp)
    brightness: 0.5,
    atmo: [0.95, 0.75, 0.5],
    aurora: { lowColor: [0.4, 0.3, 1.0], mainColor: [0.55, 0.45, 1.0], topColor: [1.0, 0.4, 0.8] },
  },
  saturn: {
    key: 'saturn',
    name: 'Сатурн',
    style: 'gas',
    R: 1,
    B0: TUNING.earthB0,
    axis: [0, 1, 0], // ось поля совпадает с осью вращения
    polarity: 1,
    offset: [0, 0, 0],
    rotationPeriod: 45,
    palette: [[0.90, 0.82, 0.62], [0.80, 0.68, 0.46], [0.95, 0.90, 0.74], [0.72, 0.60, 0.42]],
    bands: 7,
    rings: { inner: 1.24, outer: 2.27 },
    texture: 'saturn', // развёртка автора игры (src/assets/textures/saturn.webp)
    brightness: 0.45,
    auroraGain: 2.0,
    atmo: [0.95, 0.85, 0.6],
    aurora: { lowColor: [0.6, 0.3, 1.0], mainColor: [1.0, 0.45, 0.75], topColor: [1.0, 0.3, 0.4] },
  },
  uranus: {
    key: 'uranus',
    name: 'Уран',
    style: 'ice',
    R: 1,
    B0: TUNING.earthB0,
    axis: tiltAxis(59, 30), // диполь наклонён на 59°
    polarity: 1,
    offset: [0, -0.3, 0], // и смещён примерно на 0,3 радиуса
    coreR: 0.8,
    rotationPeriod: 60,
    palette: [[0.62, 0.86, 0.88], [0.55, 0.80, 0.84], [0.70, 0.90, 0.90], [0.50, 0.76, 0.82]],
    bands: 4,
    texture: 'uranus', // развёртка автора игры (src/assets/textures/uranus.webp)
    texGain: 1.0, texTint: [0.62, 0.95, 1.0], // текстура очень светлая: без подкраски Уран выходит серым
    brightness: 0.55,
    auroraGain: 1.1,
    atmo: [0.6, 0.95, 1.0],
    aurora: { lowColor: [0.3, 0.5, 1.0], mainColor: [0.35, 0.9, 1.0], topColor: [0.9, 0.5, 1.0] },
  },
  neptune: {
    key: 'neptune',
    name: 'Нептун',
    style: 'ice',
    R: 1,
    B0: TUNING.earthB0,
    axis: tiltAxis(47, 330), // наклон 47°
    polarity: 1,
    offset: [-0.426, -0.307, 0.165], // смещение 0,55 радиуса поперёк оси диполя
    coreR: 0.7,
    rotationPeriod: 55,
    palette: [[0.22, 0.38, 0.85], [0.16, 0.30, 0.75], [0.35, 0.52, 0.95], [0.12, 0.24, 0.62]],
    bands: 5, spot: true,
    texture: 'neptune', // развёртка автора игры (src/assets/textures/neptune.webp)
    brightness: 0.6,
    auroraGain: 1.4,
    atmo: [0.4, 0.6, 1.0],
    aurora: { lowColor: [0.3, 0.4, 1.0], mainColor: [0.3, 1.0, 0.9], topColor: [0.8, 0.4, 1.0] },
  },
};
