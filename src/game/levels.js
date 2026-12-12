// Описания уровней — чистые данные. Эталонные решения (solution) проверяет
// scripts/verify-levels.mjs и тест tests/levels.test.js без рендера.

export const LEVELS = [
  {
    id: 1,
    name: 'Первый ветер',
    planet: 'earth',
    goal: { type: 'aurora', pole: 'north', target: 0.2, high: 0.4 },
    text: 'Поток протонов летит к Земле, немного ниже её центра. Поставь модуль рядом с его путём и согни поток к северному полюсу.',
    hint: 'Наведи мышь на светящийся слот над планетой со стороны Солнца: призрак и пунктир покажут, куда пойдут протоны. Q/E меняют направление поля, 1/2/3 — силу.',
    budget: { modules: 1, strength: 3, par: 1 },
    wave: {
      duration: 4,
      source: { x: -14, y: 1.5, z: 0, radius: 0.35 },
      groups: [{ species: 'proton', count: 160, speed: 5 }],
    },
    solution: [{ slot: 's60_0', axis: 4, strength: 2 }],
  },
  {
    id: 2,
    name: 'Две стороны',
    planet: 'earth',
    goal: { type: 'split', target: 0.22, high: 0.3 },
    text: 'Два потока, сверху и снизу. В каждом протоны (+) и электроны (−). Протоны — в северный овал, электроны — в южный.',
    hint: 'Сила q·v×B меняет знак вместе с зарядом: одно и то же поле гнёт протон и электрон в разные стороны. Электрон лёгкий — его радиус меньше.',
    budget: { modules: 2, strength: 5, par: 2 },
    wave: {
      duration: 4,
      source: { x: -14, y: 0, z: 0, radius: 0.35 },
      groups: [
        { species: 'proton', count: 70, speed: 5, y: 2.5 },
        { species: 'electron', count: 70, speed: 20, y: 2.5 },
        { species: 'proton', count: 70, speed: 5, y: -2.5 },
        { species: 'electron', count: 70, speed: 20, y: -2.5 },
      ],
    },
    solution: [{ slot: 's60_0', axis: 4, strength: 3 }, { slot: 's-60_0', axis: 4, strength: 1 }],
  },
  {
    id: 3,
    name: 'Тяжёлые и лёгкие',
    planet: 'earth',
    goal: { type: 'aurora', pole: 'north', target: 0.26, high: 0.33 },
    text: 'В потоке появились ядра гелия: заряд +2, масса 4. Они несут больше энергии. Набери 26% энергии ветра в северном овале.',
    hint: 'r = m·v / (|q|·B). У гелия m/q вдвое больше, чем у протона: чтобы согнуть его так же, поле нужно вдвое сильнее.',
    budget: { modules: 2, strength: 4, par: 2 },
    wave: {
      duration: 4,
      source: { x: -14, y: 2.0, z: 0, radius: 0.35 },
      groups: [
        { species: 'proton', count: 140, speed: 5 },
        { species: 'helium', count: 70, speed: 5 },
      ],
    },
    solution: [{ slot: 'o30_0', axis: 4, strength: 2 }, { slot: 's60_0', axis: 4, strength: 1 }],
  },
  {
    id: 4,
    name: 'Спутники под защитой',
    planet: 'earth',
    goal: { type: 'shield', protect: 'satellites', target: 0.05, high: 0.02 },
    text: 'Два потока летят прямо в спутники. Отведи их так, чтобы в спутники попало не больше 5% энергии ветра.',
    hint: 'Отклонённый поток может задеть соседний спутник. Смотри пунктир прогноза.',
    budget: { modules: 2, strength: 5, par: 2 },
    satellites: [
      { pos: [-1.95, 0.6, 0.0], r: 0.25 },
      { pos: [-1.6, -1.35, 0.0], r: 0.25 },
      { pos: [-0.9, 1.75, 0.6], r: 0.25 },
      { pos: [-0.8, 0.0, 1.9], r: 0.25 },
      { pos: [-0.8, 0.0, -1.9], r: 0.25 },
    ],
    wave: {
      duration: 4,
      source: { x: -14, y: 0, z: 0, radius: 0.35 },
      groups: [
        { species: 'proton', count: 60, speed: 5, y: 0.6 },
        { species: 'electron', count: 60, speed: 20, y: 0.6 },
        { species: 'proton', count: 60, speed: 5, y: -1.35 },
        { species: 'electron', count: 60, speed: 20, y: -1.35 },
      ],
    },
    solution: [{ slot: 's-30_0', axis: 2, strength: 3 }, { slot: 'o0_0', axis: 4, strength: 1 }],
  },
  {
    id: 5,
    name: 'Планета без щита',
    planet: 'mars',
    goal: { type: 'shield', protect: 'atmosphere', target: 0.15, high: 0.05 },
    text: 'У Марса нет общего магнитного поля, только слабые пятна намагниченной коры. Ветер бьёт прямо в атмосферу. Не дай ему сорвать больше 15% энергии.',
    hint: 'Широкий поток: модуль должен накрыть его целиком. Сильное поле поперёк скорости уводит частицы в сторону.',
    budget: { modules: 1, strength: 3, par: 1 },
    wave: {
      duration: 4,
      source: { x: -14, y: 0, z: 0, radius: 0.95 },
      groups: [
        { species: 'proton', count: 200, speed: 5 },
        { species: 'electron', count: 120, speed: 20 },
      ],
    },
    solution: [{ slot: 'o0_0', axis: 5, strength: 3 }],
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
