// Экраны: главное меню, карта миссий, брифинг, пауза, досье, «Как играть», настройки, авторы.
import { DOSSIER, SCALE_NOTE } from '../game/dossier.js';
import { PLANETS } from '../game/planets.js';
import { BRIEFINGS, DIAGRAMS, HELP, PARTICLES_LEGEND, CONTROLS } from '../game/briefings.js';
import { CREDITS, THREE_LICENSE } from './credits.js';
import { starRules } from './hud.js';
import { setMenuCursor, sweep } from './fx.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const pad = (n) => String(n).padStart(2, '0');
const pct = (x) => `${Math.round(x * 100)}%`;
const sphere = (key, size = '') => `<span class="sphere pl-${key} ${size}"></span>`;
// пункт главного меню: текст «прокручивается» при наведении (копия в data-t)
const mi = (m, no, title, sub, extra = '') => `<button class="mi ${extra}" data-m="${m}"><span class="mi-no">${no}</span><span class="mi-body"><b class="mi-title" data-t="${title}"><span>${title}</span></b><small class="mi-sub">${sub}</small></span><span class="mi-arrow">→</span></button>`;
// факты для бегущей строки на титульном экране
const TICKER = ['Солнечный ветер — 300–800 км/с', 'Электрон легче протона в 1836 раз', 'Сияния светят на высоте 100–300 км',
  'Кислород светится зелёным и красным, азот — синим и фиолетовым', 'Свет Солнца идёт до Земли 8 минут 20 секунд',
  'Магнитный момент Юпитера в 20 000 раз больше земного', 'Ось поля Урана наклонена на 59°', 'Марс потерял глобальное поле около 4 млрд лет назад'];
// размер сферы планеты на карте
const NODE_SIZE = { earth: 46, mars: 40, jupiter: 70, saturn: 62, uranus: 54, neptune: 54 };

/** Короткая формулировка цели для карточек. */
/** Текст «расшифровывается»: случайные знаки по одному сменяются настоящими. */
const GLYPHS = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЭЮЯ0123456789·/<>#';
function scramble(el, text, dur = 700) {
  clearInterval(el._scr);
  const t0 = performance.now();
  el._scr = setInterval(() => {
    const k = Math.min(1, (performance.now() - t0) / dur);
    const n = Math.floor(text.length * k);
    el.textContent = text.slice(0, n) + [...text.slice(n)].map((c) => (c === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join('');
    if (k >= 1) { clearInterval(el._scr); el.textContent = text; }
  }, 40);
}
/** Числа считаются от нуля до data-to. */
function countUp(els, dur = 900) {
  const t0 = performance.now();
  const step = () => {
    const k = Math.min(1, (performance.now() - t0) / dur);
    const e = 1 - (1 - k) ** 3;
    els.forEach((el) => { el.textContent = Math.round(+el.dataset.to * e); });
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
/** Схема «Новое»: траектории рисуются, затем по ним бегут частицы. */
function animateDiagram(svgEl) {
  if (!svgEl) return;
  let k = 0;
  svgEl.querySelectorAll('path[marker-end]').forEach((p) => {
    const d = p.getAttribute('d');
    if (!d || p.getAttribute('stroke-dasharray')) return;
    p.setAttribute('pathLength', '1');
    p.classList.add('draw');
    p.style.setProperty('--d', `${0.5 + k * 0.25}s`);
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('r', '2.6');
    c.setAttribute('fill', p.getAttribute('stroke'));
    c.setAttribute('class', 'dg-run');
    c.style.setProperty('--d', `${1.4 + k * 0.25}s`);
    const m = document.createElementNS('http://www.w3.org/2000/svg', 'animateMotion');
    m.setAttribute('dur', `${2.2 + (k % 3) * 0.3}s`);
    m.setAttribute('repeatCount', 'indefinite');
    m.setAttribute('begin', `${1.4 + k * 0.25}s`);
    m.setAttribute('path', d);
    c.appendChild(m);
    p.parentNode.appendChild(c);
    k++;
  });
}

export function goalLine(lv) {
  const g = lv.goal;
  if (g.parts) return `Волна 1 — северный овал от ${pct(g.target)}, буря — мимо планеты`;
  if (g.type === 'split') return `Протоны на север, электроны на юг — от ${pct(g.target)} каждых`;
  if (g.type === 'selector') return `В детектор — от ${pct(g.target)} нужных, лишних до ${pct(g.maxBad)}`;
  if (g.type === 'shield') return g.protect === 'atmosphere' ? `Потери атмосферы — не больше ${pct(g.target)}` : `В ${lv.satellites?.length === 1 ? 'зонд' : 'спутники'} — не больше ${pct(g.target)} энергии`;
  const pole = g.pole === 'north' ? 'северный овал' : g.pole === 'south' ? 'южный овал' : 'оба овала поровну';
  return `${pole[0].toUpperCase() + pole.slice(1)} — от ${pct(g.target)}${g.each ? ' и протонов, и электронов' : ' энергии ветра'}`;
}

export function createMenus(root, actions) {
  const title = h(`<div class="overlay screen title-screen">
    <header class="topbar"><div class="brand"><span class="logo"></span><span>Станция «Aurora»</span></div>
      <div class="tb-right"><span class="tb-prog"></span><button class="chip mute-btn" data-m="mute"></button></div></header>
    <div class="title-main">
      <div class="eyebrow">Головоломка о силе Лоренца</div>
      <h1 class="wordmark" aria-label="Aurora">AURORA</h1>
      <p class="sub">Солнечный ветер — это заряженные частицы. Ставь модули поля, гни их пути силой Лоренца и зажигай полярные сияния на шести планетах.</p>
      <div class="law-line"><span class="law">F = q·(E + v×B)</span><span class="law-note">главный закон игры</span></div>
      <nav class="menu-list">
        ${mi('continue', '01', 'Начать миссию', '', 'primary')}
        ${mi('levels', '02', 'Карта миссий', '10 миссий · от Земли до Нептуна')}
        ${mi('storm', '03', 'Солнечный шторм', 'волна за волной · защити атмосферу Земли')}
        ${mi('sandbox', '04', 'Песочница', 'без цели, все частицы и модули')}
        ${mi('help', '05', 'Как играть', 'правила, частицы, клавиши')}
        ${mi('settings', '06', 'Настройки', 'звук, графика, прогресс')}
        ${mi('credits', '07', 'Авторы', 'и лицензии')}
      </nav></div>
    <footer class="title-foot"><span><kbd>Enter</kbd> начать</span><span><kbd>D</kbd> режим показа</span><span><kbd>H</kbd> помощь</span>
      <div class="ticker" aria-hidden="true"><div class="tk-track">${[0, 1].map(() => `<span>${TICKER.map((t) => `<em>${t}</em>`).join('<i>✦</i>')}<i>✦</i></span>`).join('')}</div></div><span class="tf-live"><i></i>вживую: первая миссия на фоне</span></footer></div>`);

  const map = h(`<div class="overlay screen map-screen hidden">
    <header class="screen-head"><button class="back" data-m="title">← Меню</button><div><div class="eyebrow">Карта миссий</div><h2>Путь через Солнечную систему</h2></div><span class="map-prog"></span></header>
    <div class="slider"><button class="sl-arrow prev" data-m="slPrev" aria-label="Предыдущая миссия">←</button><div class="sl-track"></div><button class="sl-arrow next" data-m="slNext" aria-label="Следующая миссия">→</button></div>
    <div class="sl-info"></div>
    <nav class="sl-dots"><i class="sl-fill"></i></nav></div>`);

  const brief = h(`<div class="overlay screen brief-screen hidden">
    <div class="b-scan" aria-hidden="true"></div>
    <div class="b-reticle" aria-hidden="true"><i class="rt-ring r1"></i><i class="rt-ring r2"></i><i class="rt-ring r3"></i><i class="rt-sweep"></i><i class="rt-ticks"></i>
      <span class="rt-label"><b class="rt-name"></b><em class="rt-coord"></em></span></div>
    <div class="brief">
    <div class="b-top"><div class="eyebrow b-eyebrow"></div><span class="b-live"><i></i><i></i><i></i><i></i>приём · ЦУП</span></div>
    <div class="b-planet"></div>
    <h2 class="b-title"></h2>
    <p class="b-story"></p>
    <section class="b-task"><div class="eyebrow">Задача</div><p class="b-goal"></p>
      <div class="b-tele"></div><ul class="b-stars"></ul></section>
    <section class="b-new"><div class="eyebrow">Новое</div><div class="b-new-grid"><div><h3></h3><p></p></div><div class="b-dg"></div></div></section>
    <div class="row b-buttons"><button class="primary big magnet" data-m="go">Начать миссию <kbd>Enter</kbd></button><button data-m="dossier">Досье планеты</button><button data-m="levels">Карта</button></div>
  </div></div>`);

  // подпись прицела: реальный наклон оси магнитного поля к оси вращения (в игре оси наклонены так же)
  const FIELD_TILT = { earth: 'ось поля ≈ 11°', mars: 'глобального поля нет', jupiter: 'ось поля ≈ 10°', saturn: 'ось поля < 1°', uranus: 'ось поля 59°', neptune: 'ось поля 47°' };

  /** Высота содержимого брифинга по раскладке (без transform-анимаций) против видимой высоты. */
  function fitBrief() {
    const box = brief.querySelector('.brief');
    brief.classList.remove('tight', 'tighter');
    const over = () => { const last = box.lastElementChild; return last.offsetTop + last.offsetHeight > box.clientHeight + 1; };
    if (over()) brief.classList.add('tight');
    if (over()) brief.classList.add('tighter');
  }
  window.addEventListener('resize', () => { if (!brief.classList.contains('hidden')) fitBrief(); });

  const pause = h(`<div class="overlay screen pause-screen hidden"><div class="panel card pause-card">
    <div class="eyebrow p-eyebrow">Пауза</div><h2 class="p-title">Пауза</h2>
    <div class="col">
      <button class="primary" data-m="resume">Продолжить <kbd>Esc</kbd></button>
      <button data-m="restart">Заново <kbd>R</kbd></button>
      <button data-m="briefAgain">Брифинг миссии</button>
      <button data-m="help">Как играть <kbd>H</kbd></button>
      <button data-m="dossier">Досье планеты <kbd>I</kbd></button>
      <button data-m="levels">Карта миссий</button>
      <button data-m="settings">Настройки</button>
      <button data-m="title">Главное меню</button></div></div></div>`);

  const dossier = h(`<div class="overlay screen hidden"><div class="panel card wide dossier"><div class="d-head"><span class="d-sphere"></span><div><div class="eyebrow">Досье планеты</div><h2 class="d-title"></h2></div></div><ul class="d-facts"></ul>
    <p class="d-note"></p><p class="d-src"></p><div class="row center"><button class="primary" data-m="closeDossier">Закрыть <kbd>Esc</kbd></button></div></div></div>`);

  const help = h(`<div class="overlay screen help-screen hidden"><div class="panel card wide help">
    <div class="eyebrow">Инструктаж</div><h2>Как играть</h2>
    <div class="help-grid">${HELP.map((x, i) => `<article><div class="hg-no">${pad(i + 1)}</div><h3>${x.title}</h3><p>${x.text}</p>${DIAGRAMS[x.diagram]}</article>`).join('')}</div>
    <div class="help-cols"><div><div class="eyebrow">Частицы</div><ul class="legend">${PARTICLES_LEGEND.map(([k, n, d]) => `<li><i class="pt pt-${k}"></i><b>${n}</b><span>${d}</span></li>`).join('')}</ul></div>
    <div><div class="eyebrow">Управление</div><dl class="keys">${CONTROLS.map(([k, d]) => `<dt>${k}</dt><dd>${d}</dd>`).join('')}</dl></div></div>
    <div class="row center"><button class="primary" data-m="closeHelp">Понятно <kbd>Esc</kbd></button></div></div></div>`);

  const settings = h(`<div class="overlay screen hidden"><div class="panel card settings">
    <div class="eyebrow">Настройки</div><h2>Станция</h2>
    <div class="set-row"><span>Звук</span><button class="chip mute-btn" data-m="mute"></button></div>
    <div class="set-row"><span>Графика</span><div class="seg q-seg">${[['auto', 'Авто'], ['0', 'Низкая'], ['1', 'Средняя'], ['2', 'Высокая']].map(([v, n]) => `<button data-m="quality" data-q="${v}">${n}</button>`).join('')}</div></div>
    <div class="set-row"><span>Интерфейс</span><div class="seg z-seg">${[100, 125, 150].map((v) => `<button data-m="uiScale" data-z="${v}">${v}%</button>`).join('')}</div></div>
    <div class="set-row"><span>Миссии</span><button class="chip" data-m="unlockAll">Открыть все</button></div>
    <div class="set-row"><span>Прогресс</span><button class="chip danger" data-m="reset">Сбросить звёзды</button></div>
    <p class="set-note z-note"></p>
    <p class="set-note">Для проектора — «Интерфейс 150%»: надписи крупнее, раскладка та же (на экране 1920×1080 — во всю ширину). Счётчик кадров — клавиша <kbd>\`</kbd> (Ё).</p>
    <div class="row center"><button class="primary" data-m="closeSettings">Готово <kbd>Esc</kbd></button></div></div></div>`);

  const credits = h(`<div class="overlay screen hidden"><div class="panel card wide dossier"><div class="eyebrow">Титры</div><h2>Авторы</h2><dl class="credits"></dl>
    <pre class="license"></pre><div class="row center"><button class="primary" data-m="closeCredits">Закрыть <kbd>Esc</kbd></button></div></div></div>`);
  credits.querySelector('.credits').innerHTML = CREDITS.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  credits.querySelector('.license').textContent = THREE_LICENSE;

  const all = [title, map, brief, pause, dossier, help, settings, credits];
  for (const el of all) root.appendChild(el);

  let selectedId = 1, mapData = null, resetArmed = false, thumbs = null;
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    actions.click?.();
    const m = b.dataset.m;
    if (m === 'node') { if (+b.dataset.id === selectedId && b.classList.contains('slide') && mapData.unlocked(selectedId)) actions.brief(selectedId); else selectNode(+b.dataset.id); }
    else if (m === 'slPrev') stepMap(-1);
    else if (m === 'slNext') stepMap(1);
    else if (m === 'brief') actions.brief(+b.dataset.id);
    else if (m === 'quality') actions.quality(b.dataset.q === 'auto' ? null : +b.dataset.q);
    else if (m === 'uiScale') actions.uiScale(+b.dataset.z / 100);
    else if (m === 'reset') {
      if (!resetArmed) { resetArmed = true; b.textContent = 'Точно? Нажми ещё раз'; setTimeout(() => { resetArmed = false; b.textContent = 'Сбросить звёзды'; }, 3000); }
      else { resetArmed = false; b.textContent = 'Сброшено'; actions.reset(); }
    } else actions[m]?.();
    b.blur();
  });

  // слайдер карты: клавиши, колесо, перетаскивание
  window.addEventListener('keydown', (e) => {
    if (current !== map || !mapData) return;
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { e.preventDefault(); stepMap(e.code === 'ArrowLeft' ? -1 : 1); }
    else if (e.code === 'Home' || e.code === 'End') { e.preventDefault(); selectNode((e.code === 'Home' ? mapData.list[0] : mapData.list[mapData.list.length - 1]).id); }
    else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && mapData.unlocked(selectedId)) { e.preventDefault(); e.stopImmediatePropagation(); actions.brief(selectedId); }
  }, true);
  let wheelAcc = 0, wheelAt = 0;
  map.addEventListener('wheel', (e) => {
    e.preventDefault();
    const now = performance.now();
    if (now - wheelAt > 260) wheelAcc = 0;
    wheelAcc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(wheelAcc) > 40 && now - wheelAt > 260) { stepMap(Math.sign(wheelAcc)); wheelAcc = 0; wheelAt = now; }
  }, { passive: false });
  let dragX = null;
  const slider = map.querySelector('.slider');
  slider.addEventListener('pointerdown', (e) => { dragX = e.clientX; });
  window.addEventListener('pointerup', (e) => {
    if (dragX == null) return;
    const dx = e.clientX - dragX; dragX = null;
    if (Math.abs(dx) > 60) { stepMap(dx < 0 ? 1 : -1); slider.dataset.dragged = '1'; setTimeout(() => delete slider.dataset.dragged, 0); }
  });
  slider.addEventListener('click', (e) => { if (slider.dataset.dragged) { e.stopPropagation(); e.preventDefault(); } }, true);

  function setMuteLabels(muted) {
    root.querySelectorAll('.mute-btn').forEach((b) => (b.innerHTML = muted ? '<i class="snd off"></i>Звук выкл · M' : '<i class="snd"></i>Звук вкл · M'));
  }
  let current = null;
  function only(el) {
    const big = (x) => x === title || x === map || x === brief;
    if (el !== current && (big(el) || big(current))) sweep();
    setMenuCursor(!!el);
    current = el;
    for (const x of all) x.classList.toggle('hidden', x !== el);
    if (el) { el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); (el.querySelector('button.primary') ?? el.querySelector('button'))?.focus({ preventScroll: true }); }
  }

  /** Картинка планеты: снимок из игры, пока его нет — CSS-сфера. */
  const planetImg = (key, cls = '') => (thumbs?.[key] ? `<img class="pimg ${cls}" src="${thumbs[key]}" alt="" draggable="false">` : sphere(key, 'lg'));
  // относительный размер планет в слайдере
  const SLIDE_SCALE = { earth: 0.86, mars: 0.7, jupiter: 1.05, saturn: 1.12, uranus: 0.9, neptune: 0.9 };

  /** Слайдер миссий: выбранная — в центре, соседи — по бокам, дальше — прозрачные. */
  function layoutSlides() {
    const d = mapData;
    const idx = d.list.findIndex((x) => x.id === selectedId);
    map.querySelectorAll('.slide').forEach((el, i) => {
      const k = i - idx, a = Math.abs(k);
      el.style.setProperty('--k', k);
      el.style.setProperty('--a', Math.min(a, 4));
      el.classList.toggle('sel', k === 0);
      el.classList.toggle('far', a > 2);
      el.tabIndex = k === 0 ? 0 : -1;
    });
    map.querySelectorAll('.dot').forEach((el) => el.classList.toggle('sel', +el.dataset.id === selectedId));
  }
  function stepMap(dir) {
    const list = mapData.list;
    const idx = list.findIndex((x) => x.id === selectedId);
    const next = list[Math.max(0, Math.min(list.length - 1, idx + dir))];
    if (next && next.id !== selectedId) { actions.click?.(); selectNode(next.id); }
  }
  function selectNode(id) {
    const d = mapData;
    const lv = d.list.find((x) => x.id === id);
    if (!lv) return;
    selectedId = id;
    layoutSlides();
    const open = d.unlocked(id), n = d.stars[id] ?? 0, pl = PLANETS[lv.planet];
    const info = map.querySelector('.sl-info');
    info.classList.remove('swap'); void info.offsetWidth; info.classList.add('swap');
    const prevLocked = d.list[d.list.indexOf(lv) - 1];
    info.innerHTML = `<div class="eyebrow">Миссия ${pad(id)} / ${pad(d.list.length)} · ${pl.name}</div>
      <h3>${lv.name}</h3>
      <p>${open ? goalLine(lv) : `Закрыто: сначала пройди миссию ${pad(prevLocked?.id ?? 1)}.`}</p>
      <div class="md-stars">${starRules(lv).map((r, i) => `<span class="${i < n ? 'on' : ''}">★ ${r}</span>`).join('')}<span class="sci ${d.sci?.[id] ? 'on' : ''}">◆ без прогноза — отметка учёного (X)</span></div>
      <div class="sl-go">${open ? `<button class="primary big magnet" data-m="brief" data-id="${id}">Брифинг <kbd>Enter</kbd></button>` : '<span class="lock-note">Закрыто</span>'}</div>`;
  }


  return {
    setMuteLabels,
    /** Масштаб интерфейса; больше fit на этом экране не поместится — такие кнопки приглушены. */
    setUiScale(z, fit = 2) {
      settings.querySelectorAll('[data-z]').forEach((b) => {
        b.classList.toggle('on', +b.dataset.z === Math.round(z * 100));
        b.classList.toggle('na', +b.dataset.z / 100 > fit + 0.01);
      });
      settings.querySelector('.z-note').textContent = fit < 1.24
        ? `На этом экране (${innerWidth}×${innerHeight}) интерфейс уже во всю высоту — крупнее не станет.`
        : `Помещается до ${Math.min(150, Math.floor(fit * 100))}%.`;
    },
    setQuality(q) { settings.querySelectorAll('[data-q]').forEach((b) => b.classList.toggle('on', b.dataset.q === (q == null ? 'auto' : String(q)))); },
    showTitle({ next, done, total, stars, maxStars }) {
      const t = done === 0 ? 'Начать миссию' : done >= total ? 'Пройти миссию снова' : 'Продолжить';
      const mt = title.querySelector('.mi-title');
      mt.dataset.t = t; mt.firstElementChild.textContent = t;
      title.querySelector('.mi-sub').textContent = `Миссия ${pad(next.id)} · ${next.name} · ${PLANETS[next.planet].name}`;
      title.querySelector('.tb-prog').innerHTML = `<b>${done}</b>/${total} миссий · <b>★ ${stars}</b>/${maxStars}`;
      only(title);
    },
    showMap(data) {
      mapData = data;
      const track = map.querySelector('.sl-track');
      track.innerHTML = '';
      const dots = map.querySelector('.sl-dots');
      dots.querySelectorAll('.dot').forEach((x) => x.remove());
      data.list.forEach((lv, i) => {
        const n = data.stars[lv.id] ?? 0, open = data.unlocked(lv.id);
        const marks = `${[1, 2, 3].map((k) => `<i class="${k <= n ? 'on' : ''}">★</i>`).join('')}${data.sci?.[lv.id] ? '<i class="on sci">◆</i>' : ''}`;
        track.appendChild(h(`<button class="slide ${open ? '' : 'locked'} ${n ? 'done' : ''}" data-m="node" data-id="${lv.id}" style="--ps:${SLIDE_SCALE[lv.planet] ?? 0.9};--i:${i}">
          <span class="sl-no">${pad(lv.id)}</span><span class="sl-planet ${lv.planet}">${planetImg(lv.planet)}</span>
          <span class="sl-name">${lv.name}</span><span class="n-stars">${marks}</span></button>`));
        dots.appendChild(h(`<button class="dot ${open ? '' : 'locked'} ${n ? 'done' : ''}" data-m="node" data-id="${lv.id}" title="${pad(lv.id)} · ${lv.name}"><b>${pad(lv.id)}</b></button>`));
      });
      const reach = data.list.reduce((m, lv, i) => (data.unlocked(lv.id) ? i : m), 0);
      dots.querySelector('.sl-fill').style.setProperty('--f', data.list.length > 1 ? reach / (data.list.length - 1) : 0);
      const done = data.list.filter((l) => data.stars[l.id]).length;
      map.querySelector('.map-prog').innerHTML = `<b>${done}</b> / ${data.list.length} пройдено`;
      only(map);
      selectNode(data.unlocked(data.focus) ? data.focus : 1);
      map.querySelector('.sl-go button')?.focus({ preventScroll: true });
    },
    /** Снимки планет готовы: подменить CSS-сферы на них. */
    setThumbs(t) {
      thumbs = t;
      if (!mapData) return;
      map.querySelectorAll('.slide').forEach((el) => { const key = mapData.list.find((x) => x.id === +el.dataset.id)?.planet; const box = el.querySelector('.sl-planet'); if (key && box) box.innerHTML = planetImg(key); });
    },

    /** Если брифинг не влезает по высоте — уплотняем раскладку, чтобы кнопка старта была видна без прокрутки. */
    fitBrief: () => fitBrief(),
    showBriefing(lv, total) {
      const b = BRIEFINGS[lv.id];
      const pl = PLANETS[lv.planet];
      scramble(brief.querySelector('.b-eyebrow'), `Брифинг · миссия ${pad(lv.id)} / ${pad(total)}`);
      brief.querySelector('.b-planet').innerHTML = `${planetImg(lv.planet, 'b-pimg')}<span>${pl.name}</span>`;
      // заголовок — по буквам, рассказ — по словам: появляются волной
      let ci = 0;
      brief.querySelector('.b-title').innerHTML = lv.name.split(' ').map((w) => `<span class="w">${[...w].map((c) => `<span class="ch" style="--i:${ci++}">${c}</span>`).join('')}</span>`).join(' ');
      brief.querySelector('.b-story').innerHTML = (b?.story ?? lv.text).split(' ').map((w, i) => `<span class="wd" style="--i:${i}">${w}</span>`).join(' ');
      brief.querySelector('.b-goal').textContent = goalLine(lv) + '.';
      const g = lv.goal;
      const goalPct = Math.round(g.target * 100);
      const parts = lv.wave.groups.reduce((n, x) => n + x.count, 0);
      const tele = [
        [g.type === 'shield' ? 'допуск потерь' : g.type === 'selector' ? 'нужных в детектор' : 'цель', goalPct, '%', g.type === 'shield' ? 1 - g.target : g.target],
        ['модулей', lv.budget.modules, '', lv.budget.modules / 3],
        ['бюджет силы', lv.budget.strength, '', lv.budget.strength / 12],
        ['частиц в волне', parts, '', Math.min(1, parts / 300)],
      ];
      brief.querySelector('.b-tele').innerHTML = tele.map(([k, v, u, f], i) =>
        `<div class="tl-c" style="--i:${i}"><b data-to="${v}">0</b><small>${u}</small><span>${k}</span><i style="--f:${Math.max(0.06, Math.min(1, f))}"></i></div>`).join('');
      setTimeout(() => countUp(brief.querySelectorAll('.b-tele b')), 650);
      brief.querySelector('.b-stars').innerHTML = starRules(lv).map((r, i) => `<li style="--i:${i}">★ ${r}</li>`).join('') + '<li class="sci" style="--i:3">◆ без прогноза — отметка учёного (X)</li>';
      brief.querySelector('.rt-name').textContent = `цель · ${pl.name}`;
      brief.querySelector('.rt-coord').textContent = FIELD_TILT[lv.planet] ?? '';
      const nw = brief.querySelector('.b-new');
      nw.classList.toggle('hidden', !b?.fresh);
      if (b?.fresh) {
        nw.querySelector('h3').textContent = b.fresh.title;
        nw.querySelector('p').textContent = b.fresh.text;
        nw.querySelector('.b-dg').innerHTML = DIAGRAMS[b.fresh.diagram] ?? '';
        animateDiagram(nw.querySelector('.b-dg svg'));
      }
      brief.classList.toggle('storm', !!lv.goal.parts);
      brief.dataset.no = pad(lv.id);
      only(brief);
      fitBrief();
    },
    /** Прицел брифинга следует за планетой на экране (координаты в пикселях интерфейса). */
    setBriefTarget(x, y, r) {
      brief.style.setProperty('--px', `${x}px`);
      brief.style.setProperty('--py', `${y}px`);
      brief.style.setProperty('--pr', `${Math.max(40, r)}px`);
    },
    showPause(lv) {
      pause.querySelector('.p-eyebrow').textContent = lv.storm ? 'Пауза · солнечный шторм' : lv.sandbox ? 'Пауза · песочница' : `Пауза · миссия ${pad(lv.id)}`;
      pause.querySelector('.p-title').textContent = lv.name;
      pause.querySelector('[data-m=briefAgain]').classList.toggle('hidden', !!(lv.sandbox || lv.storm));
      only(pause);
    },
    showDossier(planetKey) {
      const d = DOSSIER[planetKey];
      dossier.querySelector('.d-sphere').innerHTML = sphere(planetKey, 'lg');
      dossier.querySelector('.d-title').textContent = d.title;
      dossier.querySelector('.d-facts').innerHTML = d.facts.map((f) => `<li>${f}</li>`).join('');
      dossier.querySelector('.d-note').textContent = SCALE_NOTE;
      dossier.querySelector('.d-src').textContent = `Источники: ${d.sources.join('; ')}.`;
      only(dossier);
    },
    showHelp() { only(help); },
    showSettings() { only(settings); },
    showCredits() { only(credits); },
    hideAll() { only(null); },
    /** Повторить анимацию появления текущего экрана (после заставки). */
    replay() { if (current) { current.classList.remove('enter'); void current.offsetWidth; current.classList.add('enter'); } },
    get current() { return current; },
    is(name) { return current === { title, map, brief, pause, dossier, help, settings, credits }[name]; },
    get anyOpen() { return current != null; },
    get titleOpen() { return current === title; },
    get pauseOpen() { return current === pause; },
    get creditsOpen() { return current === credits; },
    get dossierOpen() { return current === dossier; },
  };
}
