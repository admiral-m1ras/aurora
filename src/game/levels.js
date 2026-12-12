// Описания уровней — чистые данные. Эталонные решения (solution) проверяет
// scripts/verify-levels.mjs и тест tests/levels.test.js без рендера.

export const LEVELS = [
  {
    id: 1,
    name: 'Первый ветер',
    planet: 'earth',
    goal: { type: 'aurora', pole: 'north', target: 0.25, high: 0.5 },
    text: 'Поток протонов проходит над Землёй мимо. Поставь модуль на его пути и согни поток к северному полюсу.',
    hint: 'Протон в поле модуля движется по дуге. Попробуй «Прогноз» (F), чтобы увидеть траектории.',
    budget: { modules: 1, strength: 3, par: 1 },
    wave: {
      duration: 4,
      source: { x: -14, y: 2.5, z: 0, radius: 0.35 },
      groups: [{ species: 'proton', count: 160, speed: 5 }],
    },
    solution: [{ slot: 's60_0', axis: 4, strength: 2 }],
  },
];

export const LEVEL_BY_ID = Object.fromEntries(LEVELS.map((l) => [l.id, l]));

/** Песочница: без цели, все три вида частиц, большой бюджет. */
export const SANDBOX = {
  id: 'sandbox',
  name: 'Песочница',
  planet: 'earth',
  sandbox: true,
  goal: { type: 'aurora', pole: 'both', target: 1, high: 1 },
  text: 'Без цели. В пучке протоны, электроны и ядра гелия. Посмотри, как одна раскладка по-разному гнёт разные частицы.',
  hint: 'Протон — оранжевый круг, электрон — голубой ромб, ядро гелия — розовое кольцо.',
  budget: { modules: 6, strength: 12, par: 6 },
  wave: {
    duration: 4,
    source: { x: -14, y: 2.5, z: 0, radius: 0.35 },
    groups: [
      { species: 'proton', count: 120, speed: 5 },
      { species: 'electron', count: 120, speed: 20 },
      { species: 'helium', count: 60, speed: 5 },
    ],
  },
  solution: [],
};
