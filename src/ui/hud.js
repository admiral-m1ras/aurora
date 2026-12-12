// Интерфейс уровня (DOM). Тексты короткие и конкретные.
import { AXES } from '../physics/fields.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

export function createHud(root, actions) {
  const info = h(`<div class="panel top-left"><h1><span class="num"></span><span class="name"></span></h1><p class="goal"></p><p class="hint"></p></div>`);
  const meter = h(`<div class="panel top-right">
    <div class="meter-label"><span class="m-title">Сияние на севере</span><span class="m-val">0%</span></div>
    <div class="meter"><div class="fill"></div><div class="mark"></div><div class="mark high"></div></div>
    <div class="stats">
      <span>Модули</span><b class="s-mod">0 / 1</b>
      <span>Сила</span><b class="s-str">0 / 3</b>
      <span>Частиц в полёте</span><b class="s-alive">0</b>
      <span>Мимо цели</span><b class="s-loss">0%</b>
    </div></div>`);
  const formula = h(`<div class="panel formula" title="Сила Лоренца">F = q·(E + <span class="sign">v×B</span>)</div>`);
  const tool = h(`<div class="panel bottom-left"><h2>Новый модуль · выбранный модуль</h2>
    <div class="row">Поле: <b class="t-axis"></b></div>
    <div class="row"><button data-a="rotL" title="Q">⟲ <kbd>Q</kbd></button><button data-a="rotR" title="E">⟳ <kbd>E</kbd></button><span style="color:var(--dim);font-size:12px">или колесо над модулем</span></div>
    <div class="row">Сила: <button data-s="1">1</button><button data-s="2">2</button><button data-s="3">3</button></div>
    <div class="row" style="color:var(--dim);font-size:12px">Клик по слоту — поставить, правый клик — убрать</div></div>`);
  const bottom = h(`<div class="bottom">
    <button class="primary" data-a="wave">Пуск волны <kbd>Пробел</kbd></button>
    <button data-a="predict">Прогноз <kbd>F</kbd></button>
    <button data-a="slow">Слоу-мо <kbd>P</kbd></button>
    <button data-a="lines">Силовые линии <kbd>T</kbd></button>
    <button data-a="restart">Заново <kbd>R</kbd></button></div>`);
  const cam = h(`<div class="cam"><button data-cam="side">Сбоку <kbd>1</kbd>…</button><button data-cam="sun">От Солнца</button><button data-cam="pole">Над полюсом</button></div>`);
  cam.children[0].innerHTML = 'Сбоку';
  const toast = h(`<div class="panel toast" style="opacity:0"></div>`);
  const result = h(`<div class="overlay result hidden"><div class="panel card"><h2></h2><div class="stars"></div><p class="r-text"></p>
    <div class="row" style="justify-content:center"><button data-a="restart">Ещё раз <kbd>R</kbd></button><button class="primary" data-a="next">Дальше</button></div></div></div>`);
  for (const el of [info, meter, formula, tool, bottom, cam, toast, result]) root.appendChild(el);

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.a) actions[b.dataset.a]?.();
    if (b.dataset.s) actions.strength?.(+b.dataset.s);
    if (b.dataset.cam) actions.camera?.(b.dataset.cam);
    b.blur();
  });

  let toastTimer = 0;
  return {
    setLevel(level) {
      info.querySelector('.num').textContent = level.sandbox ? '' : `${level.id}.`;
      info.querySelector('.name').textContent = level.name;
      info.querySelector('.goal').textContent = level.text;
      info.querySelector('.hint').textContent = level.hint ?? '';
      const g = level.goal;
      meter.querySelector('.m-title').textContent = g.pole === 'north' ? 'Северный овал' : g.pole === 'south' ? 'Южный овал' : 'Оба овала';
      const scale = g.high * 1.25;
      meter.querySelector('.mark').style.left = `${(g.target / scale) * 100}%`;
      meter.querySelector('.mark.high').style.left = `${(g.high / scale) * 100}%`;
      meter.querySelectorAll('.mark').forEach((m) => m.classList.toggle('hidden', !!level.sandbox));
      this.sandbox = !!level.sandbox;
      this.scale = scale;
      result.classList.add('hidden');
    },
    setBudget(st) {
      const b = st.level.budget;
      meter.querySelector('.s-mod').textContent = `${st.used} / ${b.modules}`;
      meter.querySelector('.s-str').textContent = `${st.strengthUsed} / ${b.strength}`;
      const sel = st.selected ? st.find(st.selected) : null;
      const cur = sel ?? st.draft;
      const ax = AXES[cur.axis];
      tool.querySelector('.t-axis').textContent = `${ax.name} (${ax.hint}), сила ${cur.strength}${sel ? ' · выбран' : ''}`;
      tool.querySelectorAll('[data-s]').forEach((b) => b.classList.toggle('on', +b.dataset.s === cur.strength));
    },
    setProgress(res, alive) {
      const pct = Math.min(1, res.value / this.scale) * 100;
      meter.querySelector('.fill').style.width = `${pct}%`;
      meter.querySelector('.m-val').textContent = this.sandbox ? `${Math.round(res.value * 100)}%` : `${Math.round(res.value * 100)}% из ${Math.round(this.levelTarget * 100)}%`;
      meter.querySelector('.s-alive').textContent = alive;
      meter.querySelector('.s-loss').textContent = `${Math.round(res.lossFrac * 100)}%`;
    },
    set levelTarget(v) { this._t = v; }, get levelTarget() { return this._t; },
    setToggles({ predict, slow, lines, running }) {
      bottom.querySelector('[data-a=predict]').classList.toggle('on', predict);
      bottom.querySelector('[data-a=slow]').classList.toggle('on', slow);
      bottom.querySelector('[data-a=lines]').classList.toggle('on', lines);
      bottom.querySelector('[data-a=wave]').disabled = running;
    },
    showResult(res, hasNext) {
      const card = result.querySelector('.card');
      card.querySelector('h2').textContent = res.win ? 'Сияние зажглось' : 'Не вышло';
      card.querySelector('.stars').innerHTML = [1, 2, 3].map((i) => `<span class="${i <= res.stars ? '' : 'off'}">★</span>`).join('');
      card.querySelector('.r-text').textContent = res.win
        ? `В овал попало ${Math.round(res.value * 100)}% энергии ветра. Звёзды: победа, экономия модулей, яркое сияние.`
        : `В овал попало ${Math.round(res.value * 100)}% энергии, нужно ${Math.round(this.levelTarget * 100)}%. Посмотри «Прогноз» и поменяй модуль.`;
      result.querySelector('[data-a=next]').classList.toggle('hidden', !res.win || !hasNext);
      result.classList.remove('hidden');
      result.querySelector('button.primary:not(.hidden), button').focus();
    },
    hideResult() { result.classList.add('hidden'); },
    toast(msg) {
      toast.textContent = msg;
      toast.style.opacity = 1;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => (toast.style.opacity = 0), 1800);
    },
    setSign(sign) {
      formula.innerHTML = sign > 0 ? 'F = q·(E + <span class="sign">v×B</span>)' : 'F = q·(E − <span class="sign" style="color:var(--bad)">v×B</span>)';
    },
  };
}
