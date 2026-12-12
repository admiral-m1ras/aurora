// Экраны: заставка, выбор уровня, пауза, досье.
import { DOSSIER, SCALE_NOTE } from '../game/dossier.js';
import { PLANETS } from '../game/planets.js';
import { CREDITS, THREE_LICENSE } from './credits.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

export function createMenus(root, actions) {
  const title = h(`<div class="overlay title-screen"><div class="title-card">
    <h1>АВРОРА</h1>
    <p class="sub">Сила Лоренца ведёт солнечный ветер к полюсам. Поставь магнитные модули — и зажги сияние.</p>
    <p class="law">F = q·(E + v×B)</p>
    <div class="row center"><button class="primary big" data-m="levels">Играть</button><button class="big" data-m="sandbox">Песочница</button></div>
    <div class="row center"><button data-m="mute" class="mute-btn"></button><button data-m="credits">Авторы</button></div>
    <p class="small">Мышь — камера и модули. Пробел — волна. Esc — пауза.</p></div></div>`);
  const levels = h(`<div class="overlay hidden"><div class="panel card wide"><h2>Уровни</h2><div class="level-grid"></div>
    <div class="row center"><button data-m="title">Назад</button><button data-m="sandbox">Песочница</button></div></div></div>`);
  const pause = h(`<div class="overlay hidden"><div class="panel card"><h2>Пауза</h2>
    <div class="col"><button class="primary" data-m="resume">Продолжить <kbd>Esc</kbd></button>
    <button data-m="restart">Заново <kbd>R</kbd></button>
    <button data-m="dossier">Досье планеты <kbd>I</kbd></button>
    <button data-m="levels">Выбор уровня</button>
    <button data-m="mute" class="mute-btn"></button>
    <button data-m="credits">Авторы</button>
    <button data-m="title">В главное меню</button></div></div></div>`);
  const dossier = h(`<div class="overlay hidden"><div class="panel card wide dossier"><h2 class="d-title"></h2><ul class="d-facts"></ul>
    <p class="d-note"></p><p class="d-src"></p><div class="row center"><button class="primary" data-m="closeDossier">Закрыть</button></div></div></div>`);
  const credits = h(`<div class="overlay hidden"><div class="panel card wide dossier"><h2>Авторы</h2><dl class="credits"></dl>
    <pre class="license"></pre><div class="row center"><button class="primary" data-m="closeCredits">Закрыть</button></div></div></div>`);
  credits.querySelector('.credits').innerHTML = CREDITS.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  credits.querySelector('.license').textContent = THREE_LICENSE;
  for (const el of [title, levels, pause, dossier, credits]) root.appendChild(el);

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-m]');
    if (!b) return;
    actions.click?.();
    const m = b.dataset.m;
    if (m === 'level') actions.level(+b.dataset.id);
    else actions[m]?.();
    b.blur();
  });

  function setMuteLabels(muted) {
    root.querySelectorAll('.mute-btn').forEach((b) => (b.textContent = muted ? 'Звук: выкл (M)' : 'Звук: вкл (M)'));
  }

  const all = [title, levels, pause, dossier, credits];
  function only(el) { for (const x of all) x.classList.toggle('hidden', x !== el); if (el) el.querySelector('button')?.focus(); }

  return {
    setMuteLabels,
    showTitle() { only(title); },
    showLevels(list, stars) {
      const grid = levels.querySelector('.level-grid');
      grid.innerHTML = '';
      for (const lv of list) {
        const n = stars[lv.id] ?? 0;
        const b = h(`<button class="level-card" data-m="level" data-id="${lv.id}">
          <span class="lc-num">${lv.id}</span><span class="lc-name">${lv.name}</span>
          <span class="lc-planet">${PLANETS[lv.planet].name}</span>
          <span class="lc-stars">${[1, 2, 3].map((i) => `<span class="${i <= n ? '' : 'off'}">★</span>`).join('')}</span></button>`);
        grid.appendChild(b);
      }
      only(levels);
    },
    showPause() { only(pause); },
    showDossier(planetKey) {
      const d = DOSSIER[planetKey];
      dossier.querySelector('.d-title').textContent = `Досье: ${d.title}`;
      dossier.querySelector('.d-facts').innerHTML = d.facts.map((f) => `<li>${f}</li>`).join('');
      dossier.querySelector('.d-note').textContent = SCALE_NOTE;
      dossier.querySelector('.d-src').textContent = `Источники: ${d.sources.join('; ')}.`;
      only(dossier);
    },
    hideAll() { only(null); },
    get anyOpen() { return all.some((x) => !x.classList.contains('hidden')); },
    get titleOpen() { return !title.classList.contains('hidden'); },
    get pauseOpen() { return !pause.classList.contains('hidden'); },
    showCredits() { only(credits); credits.querySelector('button').focus(); },
    get creditsOpen() { return !credits.classList.contains('hidden'); },
    get dossierOpen() { return !dossier.classList.contains('hidden'); },
  };
}
