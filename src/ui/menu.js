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
        ${mi('sandbox', '03', 'Песочница', 'без цели, все частицы и модули')}
        ${mi('help', '04', 'Как играть', 'правила, частицы, клавиши')}
        ${mi('settings', '05', 'Настройки', 'звук, графика, прогресс')}
        ${mi('credits', '06', 'Авторы', 'и лицензии')}
      </nav></div>
    <footer class="title-foot"><span><kbd>Enter</kbd> начать</span><span><kbd>D</kbd> режим показа</span><span><kbd>H</kbd> помощь</span>
      <div class="ticker" aria-hidden="true"><div class="tk-track">${[0, 1].map(() => `<span>${TICKER.map((t) => `<em>${t}</em>`).join('<i>✦</i>')}<i>✦</i></span>`).join('')}</div></div><span class="tf-live"><i></i>вживую: первая миссия на фоне</span></footer></div>`);

  const map = h(`<div class="overlay screen map-screen hidden">
    <header class="screen-head"><button class="back" data-m="title">← Меню</button><div><div class="eyebrow">Карта миссий</div><h2>Путь через Солнечную систему</h2></div><span class="map-prog"></span></header>
    <div class="route"><svg class="route-line" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline class="rl-all"/><polyline class="rl-done"/></svg><div class="nodes"></div></div>
    <div class="map-detail panel"></div></div>`);

  const brief = h(`<div class="overlay screen brief-screen hidden"><div class="brief">
    <div class="eyebrow b-eyebrow"></div>
    <div class="b-planet"></div>
    <h2 class="b-title"></h2>
    <p class="b-story"></p>
    <section class="b-task"><div class="eyebrow">Задача</div><p class="b-goal"></p><ul class="b-stars"></ul></section>
    <section class="b-new"><div class="eyebrow">Новое</div><div class="b-new-grid"><div><h3></h3><p></p></div><div class="b-dg"></div></div></section>
    <div class="row b-buttons"><button class="primary big magnet" data-m="go">Начать миссию <kbd>Enter</kbd></button><button data-m="dossier">Досье планеты</button><button data-m="levels">Карта</button></div>
  </div></div>`);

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
    <div class="set-row"><span>Миссии</span><button class="chip" data-m="unlockAll">Открыть все</button></div>
    <div class="set-row"><span>Прогресс</span><button class="chip danger" data-m="reset">Сбросить звёзды</button></div>
    <p class="set-note">Счётчик кадров — клавиша <kbd>\`</kbd> (Ё). Крупнее для проектора — <kbd>Ctrl</kbd> <kbd>+</kbd>.</p>
    <div class="row center"><button class="primary" data-m="closeSettings">Готово <kbd>Esc</kbd></button></div></div></div>`);

  const credits = h(`<div class="overlay screen hidden"><div class="panel card wide dossier"><div class="eyebrow">Титры</div><h2>Авторы</h2><dl class="credits"></dl>
    <pre class="license"></pre><div class="row center"><button class="primary" data-m="closeCredits">Закрыть <kbd>Esc</kbd></button></div></div></div>`);
  credits.querySelector('.credits').innerHTML = CREDITS.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  credits.querySelector('.license').textContent = THREE_LICENSE;

  const all = [title, map, brief, pause, dossier, help, settings, credits];
  for (const el of all) root.appendChild(el);

  let selectedId = 1, mapData = null, resetArmed = false;
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    actions.click?.();
    const m = b.dataset.m;
    if (m === 'node') selectNode(+b.dataset.id);
    else if (m === 'brief') actions.brief(+b.dataset.id);
    else if (m === 'quality') actions.quality(b.dataset.q === 'auto' ? null : +b.dataset.q);
    else if (m === 'reset') {
      if (!resetArmed) { resetArmed = true; b.textContent = 'Точно? Нажми ещё раз'; setTimeout(() => { resetArmed = false; b.textContent = 'Сбросить звёзды'; }, 3000); }
      else { resetArmed = false; b.textContent = 'Сброшено'; actions.reset(); }
    } else actions[m]?.();
    b.blur();
  });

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

  function selectNode(id) {
    const d = mapData;
    const lv = d.list.find((x) => x.id === id);
    if (!lv) return;
    selectedId = id;
    map.querySelectorAll('.node').forEach((n) => n.classList.toggle('sel', +n.dataset.id === id));
    const open = d.unlocked(id), n = d.stars[id] ?? 0, pl = PLANETS[lv.planet];
    const det = map.querySelector('.map-detail');
    det.dataset.no = pad(id);
    det.classList.remove('swap'); void det.offsetWidth; det.classList.add('swap');
    det.innerHTML = `<div class="md-left">${sphere(lv.planet, 'lg')}</div>
      <div class="md-body"><div class="eyebrow">Миссия ${pad(id)} · ${pl.name}</div><h3>${lv.name}</h3>
      <p>${open ? goalLine(lv) : 'Пройди предыдущую миссию, чтобы открыть эту.'}</p>
      <div class="md-stars">${starRules(lv).map((r, i) => `<span class="${i < n ? 'on' : ''}">★ ${r}</span>`).join('')}${lv.sandbox ? '' : `<span class="sci ${d.sci?.[id] ? 'on' : ''}">◆ без прогноза — отметка учёного (X)</span>`}</div></div>
      <div class="md-go">${open ? `<button class="primary big magnet" data-m="brief" data-id="${id}">Брифинг <span class="mi-arrow">→</span></button>` : '<span class="lock-note">Закрыто</span>'}</div>`;
  }

  return {
    setMuteLabels,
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
      const nodes = map.querySelector('.nodes');
      nodes.innerHTML = '';
      const pts = data.list.map((lv, i) => [6 + i * (88 / (data.list.length - 1)), i % 2 ? 62 : 36]);
      map.querySelector('.rl-all').setAttribute('points', pts.map((p) => p.join(',')).join(' '));
      const reach = data.list.reduce((m, lv, i) => (data.unlocked(lv.id) ? i : m), 0);
      map.querySelector('.rl-done').setAttribute('points', pts.slice(0, reach + 1).map((p) => p.join(',')).join(' '));
      data.list.forEach((lv, i) => {
        const n = data.stars[lv.id] ?? 0, open = data.unlocked(lv.id);
        nodes.appendChild(h(`<button class="node ${open ? '' : 'locked'} ${n ? 'done' : ''}" data-m="node" data-id="${lv.id}" style="left:${pts[i][0]}%;top:${pts[i][1]}%;--d:${i * 50}ms;--s:${NODE_SIZE[lv.planet] ?? 46}px">
          <span class="orb">${sphere(lv.planet)}</span><span class="n-no">${pad(lv.id)}</span><span class="n-name">${lv.name}</span>
          <span class="n-stars">${[1, 2, 3].map((k) => `<i class="${k <= n ? 'on' : ''}">★</i>`).join('')}${data.sci?.[lv.id] ? '<i class="on sci">◆</i>' : ''}</span></button>`));
      });
      const done = data.list.filter((l) => data.stars[l.id]).length;
      map.querySelector('.map-prog').innerHTML = `<b>${done}</b> / ${data.list.length} пройдено`;
      only(map);
      selectNode(data.unlocked(data.focus) ? data.focus : 1);
      map.querySelector(`.node[data-id="${selectedId}"]`)?.focus({ preventScroll: true });
    },
    showBriefing(lv, total) {
      const b = BRIEFINGS[lv.id];
      const pl = PLANETS[lv.planet];
      brief.querySelector('.b-eyebrow').textContent = `Брифинг · миссия ${pad(lv.id)} / ${pad(total)}`;
      brief.querySelector('.b-planet').innerHTML = `${sphere(lv.planet)}<span>${pl.name}</span>`;
      brief.querySelector('.b-title').textContent = lv.name;
      brief.querySelector('.b-story').textContent = b?.story ?? lv.text;
      brief.querySelector('.b-goal').textContent = goalLine(lv) + `. Модулей до ${lv.budget.modules}, бюджет силы ${lv.budget.strength}.`;
      brief.querySelector('.b-stars').innerHTML = starRules(lv).map((r) => `<li>★ ${r}</li>`).join('') + '<li class="sci">◆ без прогноза — отметка учёного (X)</li>';
      const nw = brief.querySelector('.b-new');
      nw.classList.toggle('hidden', !b?.fresh);
      if (b?.fresh) {
        nw.querySelector('h3').textContent = b.fresh.title;
        nw.querySelector('p').textContent = b.fresh.text;
        nw.querySelector('.b-dg').innerHTML = DIAGRAMS[b.fresh.diagram] ?? '';
      }
      brief.classList.toggle('storm', !!lv.goal.parts);
      brief.dataset.no = pad(lv.id);
      only(brief);
    },
    showPause(lv) {
      pause.querySelector('.p-eyebrow').textContent = lv.sandbox ? 'Пауза · песочница' : `Пауза · миссия ${pad(lv.id)}`;
      pause.querySelector('.p-title').textContent = lv.name;
      pause.querySelector('[data-m=briefAgain]').classList.toggle('hidden', !!lv.sandbox);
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
