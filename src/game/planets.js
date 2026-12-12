// Параметры планет для игры. Числа поля — игровые (масштаб условный),
// углы наклона и сдвига взяты из «Досье» (см. src/game/dossier.js в этапе B).
import { norm3 } from '../physics/fields.js';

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
    B0: 8,
    // ось поля наклонена примерно на 10° к оси вращения
    axis: tiltAxis(10, 60),
    // магнитный момент Земли направлен к югу: силовые линии входят в планету у северного полюса
    polarity: -1,
    offset: [0, 0, 0],
    rotationPeriod: 90, // секунд на оборот — только для картинки
    aurora: { lowColor: [0.55, 0.25, 1.0], mainColor: [0.2, 1.0, 0.45], topColor: [1.0, 0.25, 0.3] },
  },
};
