// Советчик: объясняет поражение по настоящему счёту волны и в обучении подсказывает
// следующий шаг, прогоняя ту же физику для соседних вариантов поля. Без рендера — тестируется в node.
import { runHeadless, evaluate, selectorValues, beamBasis } from './wave.js';
import { AXES } from '../physics/fields.js';

const pct = (x) => `${Math.round(x * 100)}%`;
const SPECIES_PL = ['протоны', 'электроны', 'ядра гелия'];
const SPECIES_IDX = { proton: 0, electron: 1, helium: 2 };
/** Как назвать поток: «протоны», если в волне один вид, иначе «частицы». */
function who(level) {
  const kinds = new Set(level.wave.groups.map((g) => g.species));
  return kinds.size === 1 ? SPECIES_PL[SPECIES_IDX[[...kinds][0]]] ?? 'частицы' : 'частицы';
}

/** Копия уровня с меньшим числом частиц — для быстрых пробных прогонов (порядок, не точный счёт). */
export function quickLevel(level, total = 48) {
  const all = level.wave.groups.reduce((s, g) => s + g.count, 0) || 1;
  const k = Math.min(1, total / all);
  return { ...level, wave: { ...level.wave, groups: level.wave.groups.map((g) => ({ ...g, count: Math.max(6, Math.round(g.count * k)) })) } };
}

/** Куда ушла энергия волны: доли от всей энергии. */
function shares(score) {
  const T = score.totalEnergy || 1;
  return { north: score.north / T, south: score.south / T, surface: score.surface / T, escaped: score.escaped / T, ring: (score.ring ?? 0) / T };
}

/** Что сейчас происходит с потоком — короткой фразой («протоны пролетают мимо планеты»). */
export function streamCause(level, score, who = 'частицы') {
  const s = shares(score);
  const pole = level.goal.pole;
  if (pole === 'north' && s.south > s.north && s.south > 0.05) return `${who} уходят к южному полюсу, а не к северному`;
  if (pole === 'south' && s.north > s.south && s.north > 0.05) return `${who} уходят к северному полюсу, а не к южному`;
  if (s.surface > 0.15 && s.surface >= s.escaped) return `${who} врезаются в планету мимо овала (${pct(s.surface)} энергии)`;
  if (s.escaped > 0.5) return `${who} пролетают мимо планеты (${pct(s.escaped)} энергии)`;
  return `${who} почти не доходят до овала`;
}

/**
 * Почему миссия не выполнена — одна-две фразы по реальному счёту. Пустая строка, если сказать нечего.
 * res — результат evaluate(); used — сколько модулей стояло.
 */
export function explainLoss(level, score, res, used = 1) {
  if (res.win) return '';
  const g = level.goal;
  if (g.parts) return ''; // у бури свой подробный текст на карточке
  if (!used) return 'Модулей нет — поток летит по прямой и проходит мимо. Поставь хотя бы один модуль на его пути.';
  const close = g.type !== 'shield' && res.value >= g.target * 0.6;
  if (g.type === 'shield') {
    const s = shares(score);
    return `В цель всё ещё попадает ${pct(res.value)} энергии при допуске ${pct(g.target)}. Поле должно уводить поток в сторону — посмотри прогноз (F) и поверни модуль, чтобы пунктир обходил цель.${s.escaped < 0.3 ? ' Сейчас почти ничего не пролетает мимо.' : ''}`;
  }
  if (g.type === 'split' && res.split) {
    const [p, e] = res.split;
    const sp = p <= e ? 0 : 1; // отстающий вид: 0 — протоны (нужен север), 1 — электроны (нужен юг)
    const name = sp ? 'электроны' : 'протоны';
    const want = sp ? 'южный' : 'северный';
    // судьба этого вида по группам волны: в нужный овал, в другой, в планету, мимо
    let E = 0, N = 0, S = 0, F = 0;
    level.wave.groups.forEach((gr, k) => {
      if (SPECIES_IDX[gr.species] !== sp) return;
      E += score.gEnergy[k]; N += score.gNorth[k]; S += score.gSouth[k]; F += score.gSurf[k];
    });
    E = E || 1;
    const wrong = sp ? N : S, miss = Math.max(0, 1 - (N + S + F) / E);
    const head = `Слабее всего — ${name} (${pct(Math.min(p, e))} в ${want} овал при цели ${pct(g.target)}).`;
    let tip;
    if (wrong / E > 0.1) tip = `${pct(wrong / E)} из них ушли к другому полюсу — поле на их пути гнёт не туда: разверни этот модуль.`;
    else if (F / E > 0.2) tip = `${pct(F / E)} врезались в планету мимо овала — изгиб слишком крутой: ослабь поле или сдвинь модуль.`;
    else if (miss > 0.6) tip = `${pct(miss)} пролетели мимо планеты — сила q·v×B уводит их от неё. У ${sp ? 'электрона' : 'протона'} заряд ${sp ? 'отрицательный' : 'положительный'}: поверни поле модуля на их пути.`;
    else tip = sp ? 'В нашей модели электрон в 16 раз легче протона (в природе — в 1836), поэтому его траектория изгибается сильнее: ему хватит слабого поля.' : 'Протон тяжелее — ему нужен изгиб сильнее или модуль ближе к потоку.';
    return `${head} ${tip}`;
  }
  if (g.type === 'selector') {
    const bad = res.bad ?? selectorValues(level, score).bad; // не зависим от порядка вызова
    if (bad > g.maxBad) return `Лишних частиц проходит ${pct(bad)} — поле пропускает не только нужную скорость.`;
    return `Нужных частиц дошло ${pct(res.value)} при цели ${pct(g.target)} — прямо летят только те, у кого v = E / B.`;
  }
  if (g.type === 'aurora' && g.each) {
    let worst = 0, wv = Infinity;
    for (let sp = 0; sp < 3; sp++) {
      const t = score.totalBy[sp];
      if (!t) continue;
      const got = g.pole === 'north' ? score.northBy[sp] : g.pole === 'south' ? score.southBy[sp] : score.northBy[sp] + score.southBy[sp];
      if (got / t < wv) { wv = got / t; worst = sp; }
    }
    return `Хуже всего дошли ${SPECIES_PL[worst]}: ${pct(wv)} при цели ${pct(g.target)}. Радиус дуги r = m·v⊥ / (|q|·B) у разных частиц разный — подбирай поле под самый «упрямый» вид.`;
  }
  if (close) return `Почти: ${pct(res.value)} при цели ${pct(g.target)}. Подстрой силу (1–3) или сдвинь модуль на пару градусов стрелками.`;
  const cause = streamCause(level, score, who(level));
  const s = shares(score);
  const wrongPole = (g.pole === 'north' && s.south > s.north && s.south > 0.05) || (g.pole === 'south' && s.north > s.south && s.north > 0.05);
  const tip = wrongPole ? 'Поле гнёт в обратную сторону — разверни его на противоположное (например, +Z → −Z).'
    : s.surface > 0.15 && s.surface >= s.escaped ? 'Изгиб слишком крутой или не туда: ослабь силу или сдвинь модуль.'
      : 'Поле не достаёт до пути потока или гнёт его от планеты: поставь модуль ближе к потоку или поверни поле.';
  return `В этой волне ${cause}. ${tip}`;
}

/** Направление: сколько нажатий E (или Q) до оси b от оси a. */
function turns(a, b) {
  const e = (b - a + 6) % 6, q = (a - b + 6) % 6;
  return e <= q ? { key: 'E', n: e } : { key: 'Q', n: q };
}
const times = (n) => (n === 1 ? 'один раз' : n === 2 ? 'два раза' : `${n} раза`);

/**
 * Подсказка для обучения: готова ли раскладка и что поменять, если нет.
 * Генератор: каждый yield — один пробный прогон (~10 мс), чтобы вызывающий мог растянуть
 * перебор на несколько кадров. Возвращает { ready, value, text }.
 */
export function* adviseAim(level, layout, index = 0, opts = {}) {
  const g = level.goal;
  const full = runHeadless(level, layout, opts);
  yield { stage: 'full', ready: full.result.win, value: full.result.value }; // итог ясен сразу — перебор только для совета
  if (full.result.win) return { ready: true, value: full.result.value, text: '' };
  const m = layout[index];
  if (!m) return { ready: false, value: 0, text: 'Поставь модуль на пути потока.' };
  const ql = quickLevel(level);
  const others = layout.reduce((s, x, k) => s + (k === index ? 0 : x.strength), 0);
  const maxS = Math.max(1, Math.min(3, level.budget.strength - others));
  const table = [];
  for (let axis = 0; axis < 6; axis++) {
    for (let strength = 1; strength <= maxS; strength++) {
      const lay = layout.map((x, k) => (k === index ? { ...x, axis, strength } : x));
      const r = runHeadless(ql, lay, opts);
      table.push({ axis, strength, value: evaluate(ql, r.score, lay, true).value });
      yield;
    }
  }
  const ok = table.filter((t) => t.value >= g.target * 1.15);
  const cause = streamCause(level, full.score, 'протоны');
  const value = full.result.value;
  // ответ из двух частей: why — физика (показывается сразу), key — конкретная клавиша (если игрок затрудняется)
  const pack = (why, key) => ({ ready: false, value, why, key, text: `${why} ${key}` });
  if (!ok.length) return pack(`Сейчас ${cause}. С этого места поток к овалу не согнуть.`, '<b>Перетащи модуль</b> ближе к пути потока.');
  const d = beamBasis(level.wave.source).d;
  const same = ok.filter((t) => t.axis === m.axis);
  if (same.length) {
    const best = same.reduce((a, b) => (Math.abs(b.strength - m.strength) < Math.abs(a.strength - m.strength) || (Math.abs(b.strength - m.strength) === Math.abs(a.strength - m.strength) && b.value > a.value) ? b : a));
    const more = best.strength > m.strength;
    const why = `<b>Направление верное:</b> сила q·v×B тянет поток ${forceWord(d, m.axis, opts.sign ?? 1)}. Но ${cause}. `
      + (more ? 'Изгиб слабый: радиус дуги r = m·v⊥ / (|q|·B) — чем сильнее поле, тем круче поворот.' : 'Изгиб слишком крутой: при слабом поле радиус дуги r = m·v⊥ / (|q|·B) больше.');
    return pack(why, `Подсказка: сила <b>${best.strength}</b> — клавиша <kbd>${best.strength}</kbd>.`);
  }
  // ближайшее по нажатиям направление из тех, что работают
  const best = ok.reduce((a, b) => {
    const ta = turns(m.axis, a.axis).n, tb = turns(m.axis, b.axis).n;
    return tb < ta || (tb === ta && b.value > a.value) ? b : a;
  });
  const t = turns(m.axis, best.axis);
  const sign = opts.sign ?? 1;
  const now = forceWord(d, m.axis, sign);
  const why = `Протон заряжен положительно: сила F = q·v×B смотрит туда же, куда v×B. Поток летит ${dirWord(d)}, поле ${AXES[m.axis].name} — `
    + (now === null ? `оно вдоль полёта, v×B = 0, ${cause}. ` : `сила направлена ${now}, ${cause}. `)
    + `Нужна сила ${forceWord(d, best.axis, sign)}, к полюсу: какое поле B её даст?`;
  return pack(why, `Подсказка: поле <b>${AXES[best.axis].name}</b> — нажми <kbd>${t.key}</kbd> ${times(t.n)}.`);
}

const WORDS = [[[1, 0, 0], 'от Солнца'], [[-1, 0, 0], 'к Солнцу'], [[0, 1, 0], 'вверх'], [[0, -1, 0], 'вниз'], [[0, 0, 1], 'вбок, к точке старта корабля'], [[0, 0, -1], 'вбок, от точки старта корабля']];
/** Словами: куда смотрит вектор (ближайшая ось). */
function dirWord(v) {
  let best = WORDS[0], bd = -Infinity;
  for (const w of WORDS) { const dot = w[0][0] * v[0] + w[0][1] * v[1] + w[0][2] * v[2]; if (dot > bd) { bd = dot; best = w; } }
  return best[1];
}
/** Куда магнитное поле оси axis толкает положительный заряд, летящий вдоль d (F ∥ d × B); null — поле вдоль полёта. */
export function forceWord(d, axis, sign = 1) {
  const b = AXES[axis].v;
  const f = [d[1] * b[2] - d[2] * b[1], d[2] * b[0] - d[0] * b[2], d[0] * b[1] - d[1] * b[0]].map((x) => x * sign);
  if (Math.hypot(...f) < 1e-6) return null;
  return dirWord(f);
}

/** Прогнать генератор до конца (для тестов и мгновенной проверки). */
export function runAdvice(gen) { let r; do r = gen.next(); while (!r.done); return r.value; }

