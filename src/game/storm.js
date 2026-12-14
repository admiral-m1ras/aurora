// «Солнечный шторм»: бесконечные волны на Землю. Тот же WaveRun и та же физика, что в миссиях;
// здесь только расписание волн, урон атмосфере, очки и энергия модулей. Без рендера — проверяется в node.
import { mulberry32 } from '../physics/sim.js';
import { AXES } from '../physics/fields.js';
import { SLOT_BY_ID } from './slots.js';

export const STORM_LEVEL = {
  id: 'storm',
  name: 'Солнечный шторм',
  planet: 'earth',
  storm: true,
  goal: { type: 'aurora', pole: 'both', target: 1, high: 1 },
  text: 'Волна за волной. Поле Земли само держит медленный ветер, но быстрые протоны и ядра гелия его пробивают (красный пунктир) и рвут атмосферу. Отводи их модулями, а медленный ветер (зелёный) уводи в овалы — это очки.',
  hint: 'Потоки идут с пяти сторон, а модулей три: между волнами переноси щит туда, откуда придёт следующая. Атмосфера восстанавливается только после чистой волны. Править можно и во время волны — за энергию.',
  budget: { modules: 3, strength: 6, par: 3, allowE: false },
  lever: false,
  wave: { duration: 3, source: { x: -14, y: 1.5, z: 0, radius: 0.35 }, groups: [{ species: 'proton', count: 80, speed: 5 }] },
  solution: [],
};

export const STORM = {
  energyMax: 100,
  regen: 9, // энергии в секунду
  cost: { place: 25, turn: 8, strength: 6, move: 10, nudge: 2 },
  gap: 4, // секунд между волнами
  // атмосфера восстанавливается только после чистой волны (урон меньше clean): неподвижная «стена»,
  // которая каждый раз немного пропускает, не лечится — щит надо переносить под угрозу
  heal: 0.06, clean: 0.03,
  firstGap: 5,
};

// Магнитосфера Земли сама держит медленный ветер: долетают только энергичные частицы
// (быстрые протоны, ядра гелия) — у них большая жёсткость m·v / |q|, поле Земли их не заворачивает.
// Опасный поток идёт к Земле из одного из пяти секторов; медленный ветер выше — он даёт сияние.
// Сектора «с камеры», «из-за планеты», «сверху» и «снизу» обходят модуль, стоящий прямо перед Землёй.
// Модулей три, секторов пять: неподвижная «стена» не закрывает всё — щит надо переносить под угрозу.
const SECTORS = [
  { key: 'front', z: 0, dir: null, name: 'прямо от Солнца', slot: 's0_0' },
  // каждый поток пересекает ближнюю оболочку ровно в узле сетки (ромбе): щит ставится туда, куда показывает указатель
  { key: 'near', z: 14, dir: [1, 0, -1], name: 'наискось, со стороны корабля', slot: 's0_45' },
  { key: 'far', z: -14, dir: [1, 0, 1], name: 'наискось, из-за планеты', slot: 's0_315' },
  { key: 'north', y: 8.08, z: 0, dir: [1, -0.577, 0], polar: true, name: 'сверху, над северным полушарием', slot: 's30_0' },
  { key: 'south', y: -8.08, z: 0, dir: [1, 0.577, 0], polar: true, name: 'снизу, под южным полушарием', slot: 's-30_0' },
];
const EQUATOR = 3; // первые сектора — в плоскости экватора
const LANES = [-0.35, 0.35];

/** Описание волны n (1, 2, …): тип, сектор, предупреждение, состав. Детерминировано от seed и n. */
export function stormWave(n, seed = 1) {
  const rnd = mulberry32(seed * 7919 + n * 104729);
  const k = (n - 1) % 10;
  const loop = Math.floor((n - 1) / 10);
  const more = 1 + 0.25 * loop; // после десятой волны всё повторяется гуще и быстрее
  const fast = 1 + 0.15 * loop;
  const cnt = (c) => Math.round(c * more);
  // первые три волны — прямо от Солнца, до шестой — по экватору, дальше любой из пяти секторов
  // с седьмой волны 60% потоков — сверху или снизу: их неподвижная «стена» у экватора не ловит
  const pick = () => (n <= 6 || rnd() < 0.4 ? SECTORS[Math.floor(rnd() * EQUATOR)] : SECTORS[EQUATOR + Math.floor(rnd() * 2)]);
  const sec = n <= 3 ? SECTORS[0] : pick();
  // второй поток (двойные волны) — из другой плоскости: один по экватору, другой через полюс.
  // Неподвижная раскладка оба не закроет: модули приходится делить между ними.
  const equator = () => SECTORS[Math.floor(rnd() * EQUATOR)], polar = () => SECTORS[EQUATOR + Math.floor(rnd() * 2)];
  let sec2 = n <= 6 ? equator() : sec.polar ? equator() : polar();
  if (sec2 === sec) sec2 = SECTORS[(SECTORS.indexOf(sec) + 1) % EQUATOR];
  const twin = loop >= 1; // со второго круга одиночные волны идут вдвоём, из разных секторов
  const y = LANES[Math.floor(rnd() * 2)];
  const calm = rnd() < 0.5 ? 1.6 : -1.6; // медленный ветер — для сияния
  const W = (title, warn, groups, extra = {}) => ({
    n, kind: k, title, warn, sector: sec.key, sector2: extra.two ? sec2.key : null, calm: groups.some((g) => g.calm) ? calm : null,
    regen: extra.regen ?? STORM.regen,
    wave: { duration: extra.duration ?? 3, source: { x: -14, y: 0, z: 0, radius: extra.radius ?? 0.3 }, groups: groups.map(({ calm: c, ...g }) => g) },
  });
  // опасный поток из сектора: позиция и направление группы
  // у потоков сверху и снизу полоса смещена вбок (по z), у остальных — по высоте
  const hot = (species, count, speed, s = sec) => ({ species, count: cnt(count), speed: speed * fast, y: s.polar ? s.y : y, z: s.polar ? y : s.z, danger: species !== 'electron', ...(s.dir ? { dir: s.dir } : {}) });
  const slow = (c) => ({ species: 'proton', count: cnt(c), speed: 5, y: calm, calm: true });
  const where = sec.name;
  const two3 = sec.polar ? ' — с полюса одного модуля мало, поставь второй за первым' : '';
  switch (k) {
    case 0: return twin ? W('Быстрые протоны ×2', `Два потока быстрых протонов: ${where} и ${sec2.name}`, [hot('proton', 55, 8), hot('proton', 45, 8, sec2), slow(40)], { two: true })
      : W('Быстрые протоны', `Быстрые протоны ${where}. Поле Земли их не удержит — отведи модулем`, [hot('proton', 70, 8), slow(40)]);
    case 1: return twin ? W('Ядра гелия ×2', `Ядра гелия ${where} и протоны ${sec2.name}`, [hot('helium', 45, 5), hot('proton', 45, 8, sec2), slow(40)], { two: true })
      : W('Ядра гелия', `Ядра гелия ${where}: заряд 2, масса 4, пробивают магнитосферу`, [hot('helium', 50, 5), slow(40)]);
    case 2: return W('Смешанный поток', `Протоны и электроны ${where}. Электроны поле Земли удержит, протоны — нет`, [hot('proton', 60, 8), hot('electron', 60, 20 / fast), slow(30)]);
    case 3: return W('Выброс плазмы', `Корональный выброс ${where}: плотный широкий поток`, [hot('proton', 150, 8)], { radius: 0.5 });
    case 4: return twin ? W('Гелий и протоны', `Ядра гелия ${where}, протоны ${sec2.name}`, [hot('helium', 45, 5.5), hot('proton', 45, 8, sec2), slow(40)], { two: true })
      : W('Ядра гелия', `Ядра гелия ${where}`, [hot('helium', 55, 5.5), slow(40)]);
    case 5: return W('Мало энергии', `Энергия восстанавливается втрое медленнее. Протоны ${where}`, [hot('proton', 70, 8), slow(40)], { regen: STORM.regen / 3 });
    case 6: return W('Очень быстрые протоны', `Протоны вдвое быстрее ${where}: модулю нужна сила 3${two3}`, [hot('proton', 70, 11)]);
    case 7: return W('Два потока', `Сразу два потока: ${where} и ${sec2.name}`, [hot('proton', 55, 8), hot('proton', 55, 8, sec2)], { two: true });
    case 8: return W('Тяжёлый ветер', `Быстрые ядра гелия ${where}: нужна сила 3${two3}`, [hot('helium', 55, 6.5), slow(30)]);
    default: return W('Супербуря', `Супербуря: протоны ${where}, гелий ${sec2.name}`, [
      hot('proton', 70, 9), hot('electron', 40, 20 / fast), hot('helium', 40, 6, sec2), slow(40)], { duration: 4, radius: 0.4, two: true });
  }
}

/** Где стоит модуль, закрывающий сектор (для подсказок и проверки). */
export const SECTOR_SLOT = Object.fromEntries(SECTORS.map((s) => [s.key, s.slot]));
/** Куда ставить второй модуль «за первым» для тяжёлых потоков (выше по широте, на том же пути). */
export const SECTOR_STACK = { front: 's15_0', near: 's15_45', far: 's15_315', north: 's45_0', south: 's-45_0' };

function side(y) { return y > 0.5 ? 'выше экватора' : y > 0 ? 'чуть выше экватора' : y > -0.5 ? 'чуть ниже экватора' : 'ниже экватора'; }

/** Уровень для WaveRun: общий шаблон шторма с волной n. */
export function stormLevel(w) { return { ...STORM_LEVEL, wave: w.wave }; }

/** Урон и очки по итогам волны (или по приросту за кадр): доли энергии волны. */
export function stormDamage(n) { return 0.3 + 0.03 * Math.min(n, 20); } // растёт с номером волны: утечки к концу дороже
export function stormPoints(n) { return 1000 * (1 + 0.15 * (n - 1)); }

/** Указатели потоков волны: откуда и куда, опасный или нет (одинаковые не повторяем). */
export function stormBeams(w) {
  const src = w.wave.source;
  const out = [], seen = new Set();
  for (const g of w.wave.groups) {
    const pos = [g.x ?? src.x, g.y ?? src.y, g.z ?? src.z];
    const key = pos.join(',') + (g.danger ? 'd' : '');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ pos, dir: g.dir ?? [1, 0, 0], danger: !!g.danger });
  }
  // опасный и спокойный из одной точки: рисуем опасный
  return out.filter((b) => b.danger || !out.some((o) => o.danger && o.pos.join(',') === b.pos.join(',')));
}

const cos3 = (a, b) => (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(a[0], a[1], a[2]) * Math.hypot(b[0], b[1], b[2]) || 1);

/**
 * Почему волна прошла — для ЦУП: что с магнитными модулями на пути опасного потока.
 * Сравнивает поле модуля с настоящим направлением потока (у диагональных потоков поле ±X — не «вдоль»)
 * и с полем планеты в точке модуля (у экватора оно на север, у ±45° уже нет).
 * @param {object} w волна stormWave; layout — раскладка [{slot, axis, strength, kind}]
 * @param {(x:number, y:number, z:number, out:number[]) => number[]} earthB поле планеты без модулей
 */
export function stormWhy(w, layout, earthB) {
  const src = w.wave.source;
  const lines = w.wave.groups.filter((g) => g.danger).map((g) => {
    const d = g.dir ?? [1, 0, 0], k = Math.hypot(d[0], d[1], d[2]);
    return [[g.x ?? src.x, g.y ?? src.y, g.z ?? src.z], [d[0] / k, d[1] / k, d[2] / k]];
  });
  const near = [];
  let behind = false;
  for (const m of layout) {
    if ((m.kind ?? 'B') !== 'B') continue;
    const c = SLOT_BY_ID[m.slot].pos;
    for (const [p, d] of lines) {
      const r = [c[0] - p[0], c[1] - p[1], c[2] - p[2]], t = r[0] * d[0] + r[1] * d[1] + r[2] * d[2];
      // поток проходит через область модуля (радиус 1,2)…
      if (Math.hypot(r[0] - t * d[0], r[1] - t * d[1], r[2] - t * d[2]) >= 1.25) continue;
      // …но только до планеты (она в начале координат): модуль за ней поток уже не застанет
      const tp = -(p[0] * d[0] + p[1] * d[1] + p[2] * d[2]);
      if (t > tp) { behind = true; continue; }
      near.push({ m, c, d, b: AXES[m.axis].v });
      break;
    }
  }
  if (!near.length) return behind ? 'Модуль за планетой: поток долетает до Земли раньше. Ставь модуль между Солнцем и Землёй.' : 'На пути потока не было модуля.';
  const be = [0, 0, 0];
  if (near.some(({ c, b }) => cos3(b, earthB(c[0], c[1], c[2], be)) < -0.5)) return 'Поле модуля против поля Земли: они гнут поток в разные стороны, и он доходит до планеты.';
  if (near.every(({ d, b }) => Math.abs(cos3(b, d)) > 0.9)) return 'Поле вдоль потока: v×B = 0 — сила не действует.';
  if (w.kind >= 6 && near.every(({ m }) => m.strength < 3)) return 'Поток жёсткий: радиус дуги велик — нужна сила 3.';
  if ((w.sector === 'north' || w.sector === 'south') && near.length < 2) return 'С полюса одного модуля мало — поставь второй за первым.';
  return near.some(({ m }) => m.strength < 3)
    ? 'Сила q·v×B уводит поток от Земли недостаточно — поверни поле или прибавь силу.'
    : 'Сила q·v×B уводит поток от Земли недостаточно — поверни поле или поставь на пути второй модуль.';
}
