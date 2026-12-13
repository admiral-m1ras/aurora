// «Солнечный шторм»: бесконечные волны на Землю. Тот же WaveRun и та же физика, что в миссиях;
// здесь только расписание волн, урон атмосфере, очки и энергия модулей. Без рендера — проверяется в node.
import { mulberry32 } from '../physics/sim.js';

export const STORM_LEVEL = {
  id: 'storm',
  name: 'Солнечный шторм',
  planet: 'earth',
  storm: true,
  goal: { type: 'aurora', pole: 'both', target: 1, high: 1 },
  text: 'Волна за волной. Поле Земли само держит медленный ветер, но быстрые протоны и ядра гелия его пробивают (красный пунктир) и рвут атмосферу. Отводи их модулями, а медленный ветер (зелёный) уводи в овалы — это очки.',
  hint: 'Модули можно крутить прямо во время волны (Q/E, 1–3), но каждое действие тратит энергию. Энергия восстанавливается сама.',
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
  firstGap: 5,
};

// Магнитосфера Земли сама держит медленный ветер: долетают только энергичные частицы
// (быстрые протоны, ядра гелия) — у них большая жёсткость m·v / |q|, поле Земли их не заворачивает.
// Опасный поток идёт к экватору из одного из трёх секторов; медленный ветер выше — он даёт сияние.
// Сектор «с камеры» и «из-за планеты» обходит модуль, стоящий прямо перед Землёй: его надо переносить.
const SECTORS = [
  { key: 'front', z: 0, dir: null, name: 'прямо от Солнца', slot: 's0_0' },
  { key: 'near', z: 7, dir: [1, 0, -0.5], name: 'наискось, со стороны камеры', slot: 's0_45' },
  { key: 'far', z: -7, dir: [1, 0, 0.5], name: 'наискось, из-за планеты', slot: 's0_315' },
];
const LANES = [-0.35, 0.35];

/** Описание волны n (1, 2, …): тип, сектор, предупреждение, состав. Детерминировано от seed и n. */
export function stormWave(n, seed = 1) {
  const rnd = mulberry32(seed * 7919 + n * 104729);
  const k = (n - 1) % 10;
  const loop = Math.floor((n - 1) / 10);
  const more = 1 + 0.25 * loop; // после десятой волны всё повторяется гуще и быстрее
  const fast = 1 + 0.15 * loop;
  const cnt = (c) => Math.round(c * more);
  // первые три волны — прямо от Солнца, дальше сектор случайный
  const sec = n <= 3 ? SECTORS[0] : SECTORS[Math.floor(rnd() * 3)];
  let sec2 = SECTORS[Math.floor(rnd() * 3)];
  if (sec2 === sec) sec2 = SECTORS[(SECTORS.indexOf(sec) + 1) % 3];
  const y = LANES[Math.floor(rnd() * 2)];
  const calm = rnd() < 0.5 ? 1.6 : -1.6; // медленный ветер — для сияния
  const W = (title, warn, groups, extra = {}) => ({
    n, kind: k, title, warn, sector: sec.key, sector2: extra.two ? sec2.key : null, calm: groups.some((g) => g.calm) ? calm : null,
    regen: extra.regen ?? STORM.regen,
    wave: { duration: extra.duration ?? 3, source: { x: -14, y: 0, z: 0, radius: extra.radius ?? 0.3 }, groups: groups.map(({ calm: c, ...g }) => g) },
  });
  // опасный поток из сектора: позиция и направление группы
  const hot = (species, count, speed, s = sec) => ({ species, count: cnt(count), speed: speed * fast, y, z: s.z, danger: species !== 'electron', ...(s.dir ? { dir: s.dir } : {}) });
  const slow = (c) => ({ species: 'proton', count: cnt(c), speed: 5, y: calm, calm: true });
  const where = sec.name;
  switch (k) {
    case 0: return W('Быстрые протоны', `Быстрые протоны ${where}. Поле Земли их не удержит — отведи модулем`, [hot('proton', 70, 8), slow(40)]);
    case 1: return W('Ядра гелия', `Ядра гелия ${where}: заряд 2, масса 4, пробивают магнитосферу`, [hot('helium', 50, 5), slow(40)]);
    case 2: return W('Смешанный поток', `Протоны и электроны ${where}. Электроны поле Земли удержит, протоны — нет`, [hot('proton', 60, 8), hot('electron', 60, 20 / fast), slow(30)]);
    case 3: return W('Выброс плазмы', `Корональный выброс ${where}: плотный широкий поток`, [hot('proton', 150, 8)], { radius: 0.5 });
    case 4: return W('Ядра гелия', `Ядра гелия ${where}`, [hot('helium', 55, 5.5), slow(40)]);
    case 5: return W('Мало энергии', `Энергия восстанавливается втрое медленнее. Протоны ${where}`, [hot('proton', 70, 8), slow(40)], { regen: STORM.regen / 3 });
    case 6: return W('Очень быстрые протоны', `Протоны вдвое быстрее ${where}: модулю нужна сила 3`, [hot('proton', 70, 11)]);
    case 7: return W('Два потока', `Сразу два потока: ${where} и ${sec2.name}`, [hot('proton', 55, 8), hot('proton', 55, 8, sec2)], { two: true });
    case 8: return W('Тяжёлый ветер', `Быстрые ядра гелия ${where}: нужна сила 3`, [hot('helium', 55, 6.5), slow(30)]);
    default: return W('Супербуря', `Супербуря: протоны ${where}, гелий ${sec2.name}`, [
      hot('proton', 70, 9), hot('electron', 40, 20 / fast), hot('helium', 40, 6, sec2), slow(40)], { duration: 4, radius: 0.4, two: true });
  }
}

/** Где стоит модуль, закрывающий сектор (для подсказок и проверки). */
export const SECTOR_SLOT = Object.fromEntries(SECTORS.map((s) => [s.key, s.slot]));

function side(y) { return y > 0.5 ? 'выше экватора' : y > 0 ? 'чуть выше экватора' : y > -0.5 ? 'чуть ниже экватора' : 'ниже экватора'; }

/** Уровень для WaveRun: общий шаблон шторма с волной n. */
export function stormLevel(w) { return { ...STORM_LEVEL, wave: w.wave }; }

/** Урон и очки по итогам волны (или по приросту за кадр): доли энергии волны. */
export function stormDamage(n) { return 0.25 + 0.015 * Math.min(n, 20); }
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
