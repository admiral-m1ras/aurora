// Параметры планет для игры. Числа поля — игровые (масштаб условный),
// углы наклона и сдвига взяты из «Досье» (см. src/game/dossier.js в этапе B).
import { norm3 } from '../physics/fields.js';
import { TUNING } from './config.js';

function tiltAxis(deg, azimuthDeg = 0) {
  const t = (deg * Math.PI) / 180, a = (azimuthDeg * Math.PI) / 180;
  // ось вращения — +Y; наклоняем в сторону азимута (0 — к Солнцу, −X)
  return norm3([-Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)]);
}

export const PLANETS = {
  earth: {
    key: 'earth',
    name: 'Земля',
    R: 1,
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
};
