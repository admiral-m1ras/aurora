// Интерфейс уровня (DOM). Тексты короткие и конкретные.
import { AXES } from '../physics/fields.js';
import { selectorValues, partValues, emptyScore } from '../game/wave.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const pct = (x) => `${Math.round(x * 100)}%`;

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
      ? { label: 'Буря → в планету', v: pv[k], target: p.max, high: p.max / 2, lower: true }
      : { label: `Волна ${k + 1} → ${p.pole === 'north' ? 'северный' : p.pole === 'south' ? 'южный' : 'любой'} овал`, v: pv[k], target: g.target, high: g.high }));
  }
  if (g.type === 'shield') return [
    { label: g.protect === 'atmosphere' ? 'Потери атмосферы' : 'В спутники', v: (score.protected ?? 0) / T, target: g.target, high: g.high, lower: true },
  ];
  const label = g.pole === 'north' ? 'Северный овал' : g.pole === 'south' ? 'Южный овал' : 'Оба овала';
  return [{ label, v: g.balance ? (Math.min(score.north, score.south) / T) * 2 : (g.pole === 'north' ? score.north : g.pole === 'south' ? score.south : score.north + score.south) / T, target: g.target, high: g.high }];
}

export function createHud(root, actions) {
  const info = h(`<div class="panel top-left"><h1><span class="num"></span><span class="name"></span></h1><p class="goal"></p><p class="hint"></p></div>`);
  const meter = h(`<div class="panel top-right multi"><div class="bars"></div>
    <div class="stats">
      <span>Модули</span><b class="s-mod">0 / 1</b>
      <span>Сила</span><b class="s-str">0 / 3</b>
      <span>Частиц в полёте</span><b class="s-alive">0</b>
    </div></div>`);
  const formula = h(`<div class="panel formula" title="Сила Лоренца">F = q·(E + <span class="sign">v×B</span>)</div>`);
  const tool = h(`<div class="panel bottom-left"><h2>Модуль поля</h2>
    <div class="row t-kind-row">Вид: <button data-k="B" title="Магнитный модуль (G)">B · магн.</button><button data-k="E" title="Электрический модуль (G)">E · электр.</button><kbd>G</kbd></div>
    <div class="row">Поле: <b class="t-axis"></b></div>
    <div class="row t-effect"></div>
    <div class="row"><button data-a="rotL" title="Q">⟲ <kbd>Q</kbd></button><button data-a="rotR" title="E">⟳ <kbd>E</kbd></button><span style="color:var(--dim);font-size:12px">или колесо над модулем</span></div>
    <div class="row">Сила: <button data-s="1">1</button><button data-s="2">2</button><button data-s="3">3</button></div>
    <div class="row" style="color:var(--dim);font-size:12px">Клик по слоту — поставить, правый клик — убрать. Клик по частице — лаборатория.</div></div>`);
  const bottom = h(`<div class="bottom">
    <button class="primary" data-a="wave">Пуск волны <kbd>Пробел</kbd></button>
    <button data-a="predict">Прогноз <kbd>F</kbd></button>
    <button data-a="slow">Слоу-мо <kbd>P</kbd></button>
    <button data-a="lines">Силовые линии <kbd>T</kbd></button>
    <button data-a="lever" class="lever">Знак силы <kbd>L</kbd></button>
    <button data-a="restart">Заново <kbd>R</kbd></button></div>`);
  const cam = h(`<div class="cam"><button data-a="dossier">Досье <kbd>I</kbd></button><button data-a="pause">Меню <kbd>Esc</kbd></button><button data-cam="side">Сбоку</button><button data-cam="sun">От Солнца</button><button data-cam="pole">Над полюсом</button></div>`);
  const toast = h(`<div class="panel toast" style="opacity:0"></div>`);
  const demo = h(`<div class="demo-badge hidden">ПОКАЗ · <kbd>[</kbd> <kbd>]</kbd> уровни · <kbd>D</kbd> выход</div>`);
  const flash = h(`<div class="flip-flash"></div>`);
  const result = h(`<div class="overlay result hidden"><div class="panel card"><h2></h2><div class="stars"></div><p class="r-text"></p>
    <div class="row" style="justify-content:center"><button data-a="restart">Ещё раз <kbd>R</kbd></button><button data-a="levels">Уровни</button><button class="primary" data-a="next">Дальше</button></div></div></div>`);
  const hud = [info, meter, formula, tool, bottom, cam, toast];
  for (const el of [...hud, result, demo, flash]) root.appendChild(el);

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.dataset.m) return;
    if (b.dataset.a || b.dataset.s || b.dataset.cam || b.dataset.k) actions.click?.();
    if (b.dataset.a) actions[b.dataset.a]?.();
    if (b.dataset.k) actions.kind?.(b.dataset.k);
    if (b.dataset.s) actions.strength?.(+b.dataset.s);
    if (b.dataset.cam) actions.camera?.(b.dataset.cam);
    b.blur();
  });

  let toastTimer = 0, level = null, barEls = [];
  return {
    setVisible(v) { for (const el of hud) el.classList.toggle('hidden', !v); if (!v) result.classList.add('hidden'); },
    setLevel(lv) {
      level = lv;
      info.querySelector('.num').textContent = lv.sandbox ? '' : `${lv.id}.`;
      info.querySelector('.name').textContent = lv.name;
      info.querySelector('.goal').textContent = lv.text;
      info.querySelector('.hint').textContent = lv.hint ?? '';
      result.classList.add('hidden');
      const bars = goalBars(lv, emptyScore(lv));
      tool.querySelector('.t-kind-row').classList.toggle('hidden', !lv.budget.allowE);
      bottom.querySelector('[data-a=lever]').classList.toggle('hidden', !lv.lever);
      const box = meter.querySelector('.bars');
      box.innerHTML = '';
      barEls = bars.map((b) => {
        const el = h(`<div><div class="meter-label"><span>${b.label}</span><span class="m-val">0%</span></div>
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
    },
    setBudget(st, sign = 1) {
      const b = st.level.budget;
      meter.querySelector('.s-mod').textContent = `${st.used} / ${b.modules}`;
      meter.querySelector('.s-str').textContent = `${st.strengthUsed} / ${b.strength}`;
      const sel = st.selected ? st.find(st.selected) : null;
      const cur = sel ?? st.draft;
      const kind = sel ? sel.kind ?? 'B' : st.allowE ? st.draft.kind : 'B';
      const ax = AXES[cur.axis];
      tool.querySelector('h2').textContent = `${sel ? 'Выбранный' : 'Новый'} модуль: ${kind === 'E' ? 'электрический' : 'магнитный'}`;
      tool.querySelector('.t-axis').textContent = `${kind}: ${ax.name} (${ax.hint}), сила ${cur.strength}`;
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
        e.el.querySelector('.m-val').textContent = b.target == null ? pct(b.v) : b.lower ? `${pct(b.v)} (до ${pct(b.target)})` : `${pct(b.v)} из ${pct(b.target)}`;
      });
      meter.querySelector('.s-alive').textContent = alive;
    },
    setToggles({ predict, slow, lines, running }) {
      bottom.querySelector('[data-a=predict]').classList.toggle('on', predict);
      bottom.querySelector('[data-a=slow]').classList.toggle('on', slow);
      bottom.querySelector('[data-a=lines]').classList.toggle('on', lines);
      bottom.querySelector('[data-a=wave]').disabled = running;
    },
    showResult(res, hasNext) {
      const card = result.querySelector('.card');
      const g = level.goal;
      const good = g.parts ? 'Закон перевёрнут вовремя' : { aurora: 'Сияние зажглось', split: 'Заряды разделены', selector: 'Фильтр настроен', shield: g.protect === 'atmosphere' ? 'Атмосфера цела' : level.satellites?.length === 1 ? 'Зонд цел' : 'Спутники целы' }[g.type];
      card.querySelector('h2').textContent = res.win ? good : 'Не вышло';
      card.querySelector('.stars').innerHTML = [1, 2, 3].map((i) => `<span class="${i <= res.stars ? '' : 'off'}">★</span>`).join('');
      const v = pct(res.value), t = pct(g.target);
      let text;
      if (g.type === 'selector') {
        const bad = res.bad ?? 0;
        text = res.win ? `В детекторе ${v} нужных и ${pct(bad)} лишних.` : `Нужных в детекторе ${v} (надо ${t}), лишних ${pct(bad)} (можно до ${pct(g.maxBad)}). Проверь отношение E / B.`;
      } else if (g.parts) {
        text = res.win ? `Волна 1: ${v} в овале, буря прошла мимо.` : `Волна 1: ${v} в овале (надо ${t}); из бури в планету ${pct(res.storm ?? 0)} (можно до ${pct(g.parts[1].max)}). ${res.flips ? '' : 'Рычаг L ты не трогал.'}`;
      } else if (g.type === 'shield') text = res.win ? `Потери ${v} при допуске ${t}.` : `Потери ${v}, а можно не больше ${t}. Включи «Прогноз» и посмотри, куда летит поток.`;
      else text = res.win ? `Результат ${v} при цели ${t}.` : `Результат ${v}, нужно ${t}. Наведи мышь на слоты: пунктир покажет новые траектории.`;
      if (res.win) text += ` Звёзды: ★ победа, ★ модулей не больше ${level.budget.par}, ★ ${g.type === 'shield' ? `потери до ${pct(g.high)}` : `результат от ${pct(g.high)}`}${g.type === 'selector' ? ` и лишних до ${pct(g.maxBad / 2)}` : ''}.`;
      card.querySelector('.r-text').textContent = text;
      result.querySelector('[data-a=next]').classList.toggle('hidden', !res.win || !hasNext);
      result.classList.remove('hidden');
      (result.querySelector('[data-a=next]:not(.hidden)') ?? result.querySelector('button')).focus();
    },
    hideResult() { result.classList.add('hidden'); },
    toast(msg, ms = 1800) {
      toast.textContent = msg;
      toast.style.opacity = 1;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => (toast.style.opacity = 0), ms);
    },
    setSign(sign) {
      formula.innerHTML = sign > 0 ? 'F = q·(E + <span class="sign">v×B</span>)' : 'F = q·(E <b class="flipped">−</b> <span class="sign flipped">v×B</span>)';
      formula.classList.toggle('flipped', sign < 0);
      bottom.querySelector('[data-a=lever]').classList.toggle('on', sign < 0);
    },
    /** Перезарядка рычага: 0 — готов, 1 — только что дёрнули. */
    setLeverCooldown(k) {
      const b = bottom.querySelector('[data-a=lever]');
      b.style.setProperty('--cd', `${Math.round(k * 100)}%`);
      b.classList.toggle('cooling', k > 0);
    },
    flipFlash(sign) {
      flash.className = `flip-flash ${sign < 0 ? 'neg' : 'pos'}`;
      void flash.offsetWidth;
      flash.classList.add('go');
    },
    setDemo(on) { demo.classList.toggle('hidden', !on); },
  };
}
