// Интерфейс уровня (DOM). Тексты короткие и конкретные.
import { countUp } from './fx.js';
import { AXES } from '../physics/fields.js';
import { selectorValues, partValues, emptyScore } from '../game/wave.js';
import { PLANETS } from '../game/planets.js';
import { LEVELS } from '../game/levels.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const pct = (x) => `${Math.round(x * 100)}%`;
const pad = (n) => String(n).padStart(2, '0');

// иконки 20×20, обводка currentColor
const ico = (d) => `<svg class="ico" viewBox="0 0 20 20" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  play: ico('<path d="M6 4l10 6-10 6z" fill="currentColor"/>'),
  predict: ico('<path d="M2 15C7 15 9 5 18 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.5 2.5"/><circle cx="18" cy="4" r="1.6" fill="currentColor"/>'),
  slow: ico('<path d="M5 3h10M5 17h10M6 3c0 5 8 5 8 7s-8 2-8 7M14 3c0 5-8 5-8 7s8 2 8 7" fill="none" stroke="currentColor" stroke-width="1.5"/>'),
  lines: ico('<path d="M10 10C3 2 1 12 10 10C19 8 17 18 10 10M10 10C17 2 19 12 10 10C1 8 3 18 10 10" fill="none" stroke="currentColor" stroke-width="1.4"/>'),
  lever: ico('<path d="M4 10h12M10 4v12" stroke="currentColor" stroke-width="1.8"/><path d="M13 16h5" stroke="currentColor" stroke-width="1.8"/>'),
  restart: ico('<path d="M16 10a6 6 0 1 1-2-4.5M16 3v4h-4" fill="none" stroke="currentColor" stroke-width="1.7"/>'),
  help: ico('<circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7.6 7.6a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.5v.6" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="14.6" r="1" fill="currentColor"/>'),
  info: ico('<circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 9v5" stroke="currentColor" stroke-width="1.7"/><circle cx="10" cy="6.2" r="1.1" fill="currentColor"/>'),
  menu: ico('<path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.6"/>'),
  cam: ico('<rect x="2.5" y="5.5" width="15" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="10" cy="10.5" r="3" fill="none" stroke="currentColor" stroke-width="1.5"/>'),
};

/**
 * Что модуль сделает с протоном, летящим от Солнца (+X): подпись по действию, а не только по оси.
 * Магнитный: F = q·v×B — сила поперёк и скорости, и поля. Электрический: F = q·E — вдоль поля.
 */
export function effectText(kind, axis, sign = 1) {
  const v = AXES[axis].v;
  let f;
  if (kind === 'E') f = v;
  else f = [0, -v[2], v[1]].map((x) => x * sign); // x̂ × B
  const names = [
    [[1, 0, 0], 'быстрее'], [[-1, 0, 0], 'медленнее'],
    [[0, 1, 0], 'вверх (к северу)'], [[0, -1, 0], 'вниз (к югу)'],
    [[0, 0, 1], 'к камере «Сбоку»'], [[0, 0, -1], 'от камеры «Сбоку»'],
  ];
  if (!f[0] && !f[1] && !f[2]) return 'Поле вдоль полёта: протон из ветра не свернёт';
  const hit = names.find(([d]) => d[0] === f[0] && d[1] === f[1] && d[2] === f[2]);
  return `Протон из ветра: ${hit[1]}, электрон — наоборот`;
}

/** Шкалы прогресса для цели уровня. */
export function goalBars(level, score) {
  const g = level.goal;
  const T = score.totalEnergy || 1;
  const by = (arr, sp) => (score.totalBy?.[sp] ? arr[sp] / score.totalBy[sp] : 0);
  if (level.sandbox) return [
    { label: 'Северный овал', v: score.north / T, scale: 1 },
    { label: 'Южный овал', v: score.south / T, scale: 1 },
  ];
  if (g.type === 'split') return [
    { label: 'Протоны → север', v: by(score.northBy ?? [0], 0), target: g.target, high: g.high },
    { label: 'Электроны → юг', v: by(score.southBy ?? [0, 0], 1), target: g.target, high: g.high },
  ];
  if (g.type === 'selector') {
    const sv = score.gGate ? selectorValues(level, score) : { good: 0, bad: 0 };
    return [
      { label: 'Нужные в детекторе', v: sv.good, target: g.target, high: g.high },
      { label: 'Лишние в детекторе', v: sv.bad, target: g.maxBad, high: g.maxBad / 2, lower: true },
    ];
  }
  if (g.parts) {
    const pv = score.gEnergy ? partValues(level, score) : g.parts.map(() => 0);
    return g.parts.map((p, k) => (p.avoid
      ? { label: 'Буря → в планету', v: pv[k], target: p.max, high: p.max / 2, lower: true, storm: true }
      : { label: `Волна ${k + 1} → ${p.pole === 'north' ? 'северный' : p.pole === 'south' ? 'южный' : 'любой'} овал`, v: pv[k], target: g.target, high: g.high }));
  }
  if (g.type === 'shield') return [
    { label: g.protect === 'atmosphere' ? 'Потери атмосферы' : 'В спутники', v: (score.protected ?? 0) / T, target: g.target, high: g.high, lower: true },
  ];
  const label = g.pole === 'north' ? 'Северный овал' : g.pole === 'south' ? 'Южный овал' : 'Оба овала';
  return [{ label, v: g.balance ? (Math.min(score.north, score.south) / T) * 2 : (g.pole === 'north' ? score.north : g.pole === 'south' ? score.south : score.north + score.south) / T, target: g.target, high: g.high }];
}

/** Строки звёзд для брифинга и итогов. */
export function starRules(level) {
  const g = level.goal;
  const hi = g.type === 'shield' ? `потери до ${pct(g.high)}` : g.parts ? `волна 1 от ${pct(g.high)}` : `результат от ${pct(g.high)}`;
  return ['победа', `модулей не больше ${level.budget.par}`, hi + (g.type === 'selector' ? `, лишних до ${pct(g.maxBad / 2)}` : '')];
}

/** События шкалы времени волны: когда вылетает каждая группа. */
export function waveEvents(level) {
  const d = level.wave.duration;
  const seen = new Map();
  level.wave.groups.forEach((g) => {
    const t0 = g.delay ?? 0;
    const key = `${t0}|${!!g.storm}`;
    if (!seen.has(key)) seen.set(key, { t0, t1: t0 + d, storm: !!g.storm });
  });
  const ev = [...seen.values()].sort((a, b) => a.t0 - b.t0);
  let n = 0;
  ev.forEach((e) => { e.label = e.storm ? 'Буря' : ev.filter((x) => !x.storm).length > 1 ? `Волна ${++n}` : 'Волна'; });
  const total = Math.max(...ev.map((e) => e.t1)) + 5;
  return { ev, total };
}

export function createHud(root, actions) {
  const info = h(`<div class="panel hud-mission"><div class="eyebrow"><span class="m-no"></span><span class="m-planet"></span></div>
    <h1 class="m-name"></h1><p class="goal"></p><p class="hint"><span class="tag">совет</span><span class="hint-text"></span></p></div>`);
  const meter = h(`<div class="panel hud-goal"><div class="eyebrow">Цель</div><div class="bars"></div>
    <div class="stats">
      <span>Модули</span><b class="s-mod">0 / 1</b>
      <span>Бюджет силы</span><b class="s-str">0 / 3</b>
      <span>Частиц в полёте</span><b class="s-alive">0</b>
    </div></div>`);
  const center = h(`<div class="hud-center">
    <div class="formula" title="Сила Лоренца"><span class="f-eyebrow">закон</span><span class="f-body">F = q·(E + <span class="sign">v×B</span>)</span></div>
    <div class="timeline hidden"><div class="tl-track"><div class="tl-segs"></div><div class="tl-flips"></div><div class="tl-cursor"></div></div><div class="tl-labels"></div><span class="tl-now">0,0 с</span></div>
    <div class="comms" style="opacity:0"><span class="c-src">ЦУП</span><span class="c-text"></span></div></div>`);
  const tool = h(`<div class="panel hud-tool"><div class="eyebrow t-title">Модуль</div>
    <div class="seg t-kind-row"><button data-k="B" title="Магнитный модуль (G)">B · магнитный</button><button data-k="E" title="Электрический модуль (G)">E · электрический</button></div>
    <div class="t-axis"></div>
    <div class="t-effect"></div>
    <div class="t-row"><span class="t-lab">Поле</span><button class="sq" data-a="rotL" title="Повернуть (Q)">⟲</button><button class="sq" data-a="rotR" title="Повернуть (E)">⟳</button><span class="t-note">Q / E · колесо</span></div>
    <div class="t-row"><span class="t-lab">Сила</span><button class="sq" data-s="1">1</button><button class="sq" data-s="2">2</button><button class="sq" data-s="3">3</button></div>
    <div class="t-note">ЛКМ по слоту — поставить · ПКМ — убрать · клик по частице — лаборатория</div></div>`);
  const dock = h(`<div class="dock">
    <button class="launch" data-a="wave">${ICONS.play}<span>Пуск волны</span><kbd>Пробел</kbd></button>
    <div class="dock-sep"></div>
    <button class="tg" data-a="predict" title="Прогноз (F)">${ICONS.predict}<span>Прогноз</span><kbd>F</kbd></button>
    <button class="tg" data-a="slow" title="Замедление (P)">${ICONS.slow}<span>Слоу-мо</span><kbd>P</kbd></button>
    <button class="tg" data-a="lines" title="Силовые линии (T)">${ICONS.lines}<span>Линии</span><kbd>T</kbd></button>
    <button class="tg lever" data-a="lever" title="Рычаг закона (L)">${ICONS.lever}<span>Знак силы</span><kbd>L</kbd></button>
    <div class="dock-sep"></div>
    <button class="tg" data-a="restart" title="Заново (R)">${ICONS.restart}<span>Заново</span><kbd>R</kbd></button></div>`);
  const side = h(`<div class="hud-side">
    <button class="ib" data-a="help" title="Как играть (H)">${ICONS.help}</button>
    <button class="ib" data-a="dossier" title="Досье планеты (I)">${ICONS.info}</button>
    <button class="ib" data-a="pause" title="Меню (Esc)">${ICONS.menu}</button>
    <div class="cam-group"><span class="cg-label">${ICONS.cam}</span><button data-cam="side" title="Сбоку">Сбоку</button><button data-cam="sun" title="От Солнца">Солнце</button><button data-cam="pole" title="Над полюсом">Полюс</button></div></div>`);
  const alert = h(`<div class="alert hidden"><div class="al-eyebrow"></div><div class="al-text"></div><div class="al-bar"><i></i></div></div>`);
  const demo = h(`<div class="demo-badge hidden">ПОКАЗ · <kbd>[</kbd> <kbd>]</kbd> уровни · <kbd>D</kbd> выход</div>`);
  const flash = h(`<div class="flip-flash"></div>`);
  const result = h(`<div class="overlay result hidden"><div class="panel card debrief">
    <div class="eyebrow r-eyebrow"></div><h2></h2><div class="stars"></div>
    <div class="r-sci hidden"></div>
    <div class="r-stats"></div><p class="r-text"></p>
    <div class="r-debrief hidden"><div class="eyebrow">Разбор</div><p></p></div>
    <div class="row r-buttons"><button data-a="restart">Ещё раз <kbd>R</kbd></button><button data-a="levels">Карта миссий</button><button class="primary magnet" data-a="next">Следующая миссия <kbd>Enter</kbd></button></div></div></div>`);
  const hud = [info, meter, center, tool, dock, side];
  for (const el of hud) el.classList.add('hud-el');
  for (const el of [...hud, result, alert, demo, flash]) root.appendChild(el);

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.dataset.m || b.dataset.c) return;
    if (b.dataset.a || b.dataset.s || b.dataset.cam || b.dataset.k) actions.click?.();
    if (b.dataset.a) actions[b.dataset.a]?.();
    if (b.dataset.k) actions.kind?.(b.dataset.k);
    if (b.dataset.s) actions.strength?.(+b.dataset.s);
    if (b.dataset.cam) actions.camera?.(b.dataset.cam);
    b.blur();
  });

  let commsTimer = 0, alertTimer = 0, level = null, barEls = [], tl = null;
  const comms = center.querySelector('.comms');
  function say(src, msg, ms) {
    if (!result.classList.contains('hidden')) return; // поверх итога сообщения не показываем
    comms.querySelector('.c-src').textContent = src;
    const t = comms.querySelector('.c-text');
    t.textContent = msg;
    comms.classList.remove('typing'); void comms.offsetWidth; comms.classList.add('typing');
    comms.style.opacity = 1;
    clearTimeout(commsTimer);
    commsTimer = setTimeout(() => (comms.style.opacity = 0), ms);
  }

  return {
    setVisible(v) {
      const wasHidden = hud[0].classList.contains('hidden');
      for (const el of hud) el.classList.toggle('hidden', !v);
      if (!v) { result.classList.add('hidden'); alert.classList.add('hidden'); }
      else if (wasHidden) for (const el of hud) { el.classList.remove('hud-in'); void el.offsetWidth; el.classList.add('hud-in'); }
    },
    setLevel(lv) {
      level = lv;
      const pl = PLANETS[lv.planet];
      info.querySelector('.m-no').textContent = lv.sandbox ? 'Песочница' : `Миссия ${pad(lv.id)} / ${pad(LEVELS.length)}`;
      info.querySelector('.m-planet').textContent = pl.name;
      info.querySelector('.m-name').textContent = lv.name;
      info.querySelector('.goal').textContent = lv.text;
      info.querySelector('.hint-text').textContent = lv.hint ?? '';
      info.querySelector('.hint').classList.toggle('hidden', !lv.hint);
      result.classList.add('hidden');
      alert.classList.add('hidden');
      const bars = goalBars(lv, emptyScore(lv));
      tool.querySelector('.t-kind-row').classList.toggle('hidden', !lv.budget.allowE);
      dock.querySelector('[data-a=lever]').classList.toggle('hidden', !lv.lever);
      const box = meter.querySelector('.bars');
      box.innerHTML = '';
      barEls = bars.map((b) => {
        const el = h(`<div class="bar${b.storm ? ' storm' : ''}"><div class="meter-label"><span>${b.label}</span><span class="m-val">0%</span></div>
          <div class="meter"><div class="fill${b.lower ? ' bad' : ''}"></div><div class="mark"></div><div class="mark high"></div></div></div>`);
        box.appendChild(el);
        const scale = b.scale ?? (b.lower ? Math.max(b.target * 3, 0.1) : Math.max(b.target, b.high ?? 0) * 1.25);
        const marks = el.querySelectorAll('.mark');
        if (b.target == null) marks.forEach((m) => m.classList.add('hidden'));
        else {
          marks[0].style.left = `${(b.target / scale) * 100}%`;
          marks[1].style.left = `${((b.high ?? b.target) / scale) * 100}%`;
        }
        return { el, scale };
      });
      // шкала времени волны: когда вылетает каждая группа
      tl = waveEvents(lv);
      const segs = center.querySelector('.tl-segs'), labels = center.querySelector('.tl-labels');
      segs.innerHTML = ''; labels.innerHTML = '';
      for (const e of tl.ev) {
        const l = (e.t0 / tl.total) * 100, w = ((e.t1 - e.t0) / tl.total) * 100;
        segs.appendChild(h(`<i class="${e.storm ? 'storm' : ''}" style="left:${l}%;width:${w}%"></i>`));
        labels.appendChild(h(`<span class="${e.storm ? 'storm' : ''}" style="left:${l}%">${e.label} · ${e.t0} с</span>`));
      }
      center.querySelector('.timeline').classList.toggle('hidden', lv.sandbox || false);
      this.setTime(0, []);
    },
    /** Курсор шкалы времени и отметки рычага. */
    setTime(t, flips = []) {
      if (!tl) return;
      center.querySelector('.tl-cursor').style.left = `${Math.min(100, (t / tl.total) * 100)}%`;
      center.querySelector('.tl-now').textContent = `${t.toFixed(1).replace('.', ',')} с`;
      const f = center.querySelector('.tl-flips');
      if (f.childElementCount !== flips.length) f.innerHTML = flips.map((x) => `<i style="left:${Math.min(100, (x / tl.total) * 100)}%"></i>`).join('');
    },
    setBudget(st, sign = 1) {
      const b = st.level.budget;
      meter.querySelector('.s-mod').textContent = `${st.used} / ${b.modules}`;
      meter.querySelector('.s-str').textContent = `${st.strengthUsed} / ${b.strength}`;
      const sel = st.selected ? st.find(st.selected) : null;
      const cur = sel ?? st.draft;
      const kind = sel ? sel.kind ?? 'B' : st.allowE ? st.draft.kind : 'B';
      const ax = AXES[cur.axis];
      tool.querySelector('.t-title').textContent = `${sel ? 'Выбранный' : 'Новый'} модуль · ${kind === 'E' ? 'электрический' : 'магнитный'}`;
      tool.querySelector('.t-axis').innerHTML = `<b class="k-${kind}">${kind}</b> ${ax.name} <span>${ax.hint}</span> <em>сила ${cur.strength}</em>`;
      tool.querySelector('.t-effect').textContent = effectText(kind, cur.axis, sign);
      tool.querySelectorAll('[data-k]').forEach((x) => x.classList.toggle('on', x.dataset.k === kind));
      tool.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', +x.dataset.s === cur.strength));
    },
    setProgress(score, alive) {
      if (!level) return;
      const bars = goalBars(level, score);
      bars.forEach((b, k) => {
        const e = barEls[k];
        if (!e) return;
        e.el.querySelector('.fill').style.width = `${Math.min(1, b.v / e.scale) * 100}%`;
        e.el.querySelector('.m-val').textContent = b.target == null ? pct(b.v) : b.lower ? `${pct(b.v)} · допуск ${pct(b.target)}` : `${pct(b.v)} / ${pct(b.target)}`;
        e.el.classList.toggle('ok', b.target != null && (b.lower ? false : b.v >= b.target));
        e.el.classList.toggle('over', !!b.lower && b.v > b.target);
      });
      meter.querySelector('.s-alive').textContent = alive;
    },
    setToggles({ predict, slow, lines, running, blind }) {
      const pb = dock.querySelector('[data-a=predict]');
      pb.classList.toggle('on', predict && !blind);
      pb.classList.toggle('blind', !!blind);
      pb.querySelector('span').textContent = blind ? 'Без прогноза' : 'Прогноз';
      dock.querySelector('[data-a=slow]').classList.toggle('on', slow);
      dock.querySelector('[data-a=lines]').classList.toggle('on', lines);
      dock.querySelector('[data-a=wave]').disabled = running;
      dock.classList.toggle('running', running);
    },
    showResult(res, hasNext, debrief) {
      const card = result.querySelector('.card');
      const g = level.goal;
      const good = g.parts ? 'Закон перевёрнут вовремя' : { aurora: 'Сияние зажглось', split: 'Заряды разделены', selector: 'Фильтр настроен', shield: g.protect === 'atmosphere' ? 'Атмосфера цела' : level.satellites?.length === 1 ? 'Зонд цел' : 'Спутники целы' }[g.type];
      card.classList.toggle('lose', !res.win);
      card.querySelector('.r-eyebrow').textContent = `${res.win ? 'Миссия выполнена' : 'Миссия не выполнена'} · ${pad(level.id)} ${level.name}`;
      card.querySelector('h2').textContent = res.win ? good : 'Не вышло';
      const rules = starRules(level);
      card.querySelector('.stars').innerHTML = [1, 2, 3].map((i) => `<span class="star ${i <= res.stars ? 'on' : ''}" style="--i:${i}"><b>★</b><small>${rules[i - 1]}</small></span>`).join('');
      const v = pct(res.value), t = pct(g.target);
      let text, stats;
      const st = () => `${res.used ?? '—'} / ${level.budget.modules}`;
      if (g.type === 'split' && res.split) {
        const [p, e] = res.split.map(pct);
        stats = [['протоны → север', p], ['электроны → юг', e], ['модулей', st(res)]];
        text = res.win ? `Итог ${v} — считается по более слабому потоку (цель ${t} для каждого).` : `Нужно от ${t} и протонов на севере, и электронов на юге; итог считается по более слабому потоку.`;
      } else if (g.type === 'selector') {
        const bad = res.bad ?? 0;
        stats = [['нужных', v], ['лишних', pct(bad)], ['модулей', st(res)]];
        text = res.win ? '' : `Нужно от ${t} нужных и не больше ${pct(g.maxBad)} лишних. Проверь отношение E / B: прямо летят только частицы с v = E / B.`;
      } else if (g.parts) {
        stats = [['волна 1 в овале', v], ['буря в планету', pct(res.storm ?? 0)], ['рычаг', res.flips ? `${res.flips}×` : 'нет']];
        text = res.win ? '' : `Волне 1 нужно ${t} в северном овале, из бури в планету — не больше ${pct(g.parts[1].max)}. ${res.flips ? 'Попробуй дёрнуть рычаг в другой момент: после того как волна 1 долетела, но до бури.' : 'Рычаг L ты не трогал — без него буря летит туда же, куда волна 1.'}`;
      } else if (g.type === 'shield') {
        stats = [['потери', v], ['допуск', t], ['модулей', st(res)]];
        text = res.win ? '' : `Потери ${v}, а можно не больше ${t}. Включи «Прогноз» (F) и посмотри, куда летит поток.`;
      } else {
        stats = [['результат', v], ['цель', t], ['модулей', st(res)]];
        text = res.win ? '' : `Нужно ${t}. Наведи мышь на слоты: пунктир покажет, куда пойдут частицы с новым модулем.`;
      }
      // режим учёного: отметка за победу без прогноза
      const sci = card.querySelector('.r-sci');
      const sciText = { new: '◆ Отметка учёного — пройдено без прогноза', earned: '◆ Отметка учёного уже есть', peeked: '◆ Без прогноза не считается: прогноз уже видели на этой миссии. Перезапусти её с режимом учёного (X)', hint: '◆ Ещё одна цель: пройди без прогноза — клавиша X, «режим учёного»', demo: '◆ Раскладка взята из режима показа — звёзды не засчитаны. Убери модули и реши сам' }[res.sci] ?? '';
      sci.textContent = sciText;
      sci.className = `r-sci ${res.sci ?? ''} ${sciText && res.win ? '' : 'hidden'}`;
      card.querySelector('.r-stats').innerHTML = stats.map(([k, x]) => `<div><b>${x}</b><span>${k}</span></div>`).join('');
      countUp(card.querySelectorAll('.r-stats b'));
      card.querySelector('.r-text').textContent = text;
      card.querySelector('.r-text').classList.toggle('hidden', !text);
      const db = card.querySelector('.r-debrief');
      db.classList.toggle('hidden', !(res.win && debrief));
      db.querySelector('p').textContent = debrief ?? '';
      result.querySelector('[data-a=next]').classList.toggle('hidden', !res.win || !hasNext);
      result.classList.remove('hidden');
      this.hideComms();
      (result.querySelector('[data-a=next]:not(.hidden)') ?? result.querySelector('button')).focus();
    },
    hideResult() { result.classList.add('hidden'); },
    hideComms() { clearTimeout(commsTimer); comms.style.opacity = 0; },
    get resultOpen() { return !result.classList.contains('hidden'); },
    toast(msg, ms = 2200) { say('Станция', msg, ms); },
    comms(msg, ms = 3200) { say('ЦУП', msg, ms); },
    /** Крупное предупреждение по центру (буря). k — доля оставшегося времени для полоски. */
    alert(eyebrow, text, ms = 3000, kind = 'storm') {
      alert.className = `alert ${kind}`;
      alert.querySelector('.al-eyebrow').textContent = eyebrow;
      alert.querySelector('.al-text').innerHTML = text;
      const bar = alert.querySelector('.al-bar i');
      bar.style.transition = 'none'; bar.style.width = '100%'; void bar.offsetWidth;
      bar.style.transition = `width ${ms}ms linear`; bar.style.width = '0%';
      clearTimeout(alertTimer);
      alertTimer = setTimeout(() => alert.classList.add('hidden'), ms);
    },
    hideAlert() { alert.classList.add('hidden'); },
    setLeverPulse(on) { dock.querySelector('[data-a=lever]').classList.toggle('pulse', on); },
    setSign(sign) {
      center.querySelector('.f-body').innerHTML = sign > 0 ? 'F = q·(E + <span class="sign">v×B</span>)' : 'F = q·(E <b class="flipped">−</b> <span class="sign flipped">v×B</span>)';
      center.querySelector('.formula').classList.toggle('flipped', sign < 0);
      dock.querySelector('[data-a=lever]').classList.toggle('on', sign < 0);
    },
    /** Перезарядка рычага: 0 — готов, 1 — только что дёрнули. */
    setLeverCooldown(k) {
      const b = dock.querySelector('[data-a=lever]');
      b.style.setProperty('--cd', `${Math.round(k * 100)}%`);
      b.classList.toggle('cooling', k > 0);
    },
    flipFlash(sign) {
      flash.className = `flip-flash ${sign < 0 ? 'neg' : 'pos'}`;
      void flash.offsetWidth;
      flash.classList.add('go');
    },
    setDemo(on) { demo.classList.toggle('hidden', !on); },
    /** Экранные координаты элемента: для подсказок обучения. */
    rectOf(name) { const el = { wave: dock.querySelector('[data-a=wave]'), lever: dock.querySelector('[data-a=lever]'), tool, kind: tool.querySelector('.t-kind-row'), goal: meter, timeline: center.querySelector('.timeline') }[name]; return el?.getBoundingClientRect(); },
  };
}
