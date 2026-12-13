// Обучение по шагам: кольцо-указатель на нужном месте экрана и карточка с текстом.
// Шаг заканчивается событием игры (until) или кнопкой «Дальше».

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

export function createCoach(root, { onSkip, avoid, avoidScreen } = {}) {
  const ring = h('<div class="coach-ring hidden"></div>');
  const card = h(`<div class="coach hidden"><div class="eyebrow c-step"></div><p class="c-text"></p><p class="c-tip hidden"></p>
    <div class="row"><button class="primary c-next" data-c="next">Дальше</button><button class="c-skip" data-c="skip">Пропустить обучение</button></div></div>`);
  root.appendChild(ring); root.appendChild(card);
  let steps = [], k = -1, title = 'Обучение';

  card.addEventListener('click', (e) => {
    const b = e.target.closest('[data-c]');
    if (!b) return;
    if (b.dataset.c === 'next') next();
    else { stop(); onSkip?.(); }
    b.blur();
  });

  function show() {
    const s = steps[k];
    card.querySelector('.c-step').textContent = steps.length > 1 ? `${title} · ${k + 1} / ${steps.length}` : title;
    card.querySelector('.c-text').innerHTML = typeof s.text === 'function' ? s.text() : s.text;
    tip('');
    card.querySelector('.c-next').classList.toggle('hidden', !!s.until && !s.manual);
    card.querySelector('.c-next').textContent = k === steps.length - 1 ? 'Понятно' : 'Дальше';
    card.querySelector('.c-skip').classList.toggle('hidden', steps.length < 2);
    card.classList.remove('hidden', 'pop'); void card.offsetWidth; card.classList.add('pop');
    place();
  }
  function next() { k++; if (k >= steps.length) stop(); else show(); }
  /** Живая подсказка под текстом шага (например, совет по прогнозу); '' — скрыть. */
  function tip(html) {
    const t = card.querySelector('.c-tip');
    if (t.innerHTML === html) return;
    t.innerHTML = html;
    t.classList.toggle('hidden', !html);
    if (html) { t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash'); }
  }
  function stop() { k = -1; steps = []; ring.classList.add('hidden'); card.classList.add('hidden'); }

  /** Пересчитать положение кольца и карточки (раз в кадр). */
  function place() {
    if (k < 0) return;
    const s = steps[k];
    const z = parseFloat(root.style.zoom) || 1; // интерфейс уменьшен: координаты экрана → координаты внутри него
    const a0 = s.anchor?.();
    const a = a0 && [a0[0] / z, a0[1] / z, (a0[2] ?? 26 * z) / z];
    const W = innerWidth / z, H = innerHeight / z;
    const cw = card.offsetWidth || 340, ch = card.offsetHeight || 140;
    if (!a) {
      ring.classList.add('hidden');
      card.style.left = `${(W - cw) / 2}px`; card.style.top = `${H * 0.16}px`;
      return;
    }
    const [x, y, r = 26] = a;
    ring.classList.remove('hidden');
    ring.style.left = `${x}px`; ring.style.top = `${y}px`; ring.style.setProperty('--r', `${r}px`);
    // карточка — рядом с целью, внутри экрана и по возможности не поверх панелей интерфейса
    const clampX = (v) => Math.max(16, Math.min(W - cw - 16, v));
    const clampY = (v) => Math.max(16, Math.min(H - ch - 100, v));
    const cands = [];
    if (s.below) cands.push([x - cw / 2, y - r - ch - 22]);
    if (s.under) cands.push([x - cw / 2, y + r + 22]);
    cands.push([x + r + 24, y - ch / 2], [x - r - 24 - cw, y - ch / 2], [x - cw / 2, y + r + 22], [x - cw / 2, y - r - ch - 22],
      [W - cw - 24, H * 0.3], [W - cw - 24, H * 0.45], [24, H * 0.3]); // запасные места у краёв экрана
    const rects = [...(avoid?.() ?? [])].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0).map((b) => [b.left / z, b.top / z, b.right / z, b.bottom / z]);
    for (const q of avoidScreen?.() ?? []) rects.push(q.map((v) => v / z)); // например, сама планета — главный объект кадра
    const cost = ([cx, cy]) => {
      let c = 0;
      const l = clampX(cx), t = clampY(cy);
      for (const [a, b, c2, d] of rects) c += Math.max(0, Math.min(l + cw, c2) - Math.max(l, a)) * Math.max(0, Math.min(t + ch, d) - Math.max(t, b));
      // не закрывать саму цель
      c += Math.max(0, Math.min(l + cw, x + r) - Math.max(l, x - r)) * Math.max(0, Math.min(t + ch, y + r) - Math.max(t, y - r)) * 4;
      return c;
    };
    let best = cands[0], bc = cost(best);
    for (const p of cands.slice(1)) { const c = cost(p); if (c < bc - 1) { best = p; bc = c; } }
    card.style.left = `${clampX(best[0])}px`;
    card.style.top = `${clampY(best[1])}px`;
  }

  return {
    start(list, name = 'Обучение') { steps = list; title = name; k = -1; next(); },
    /** Событие игры: если текущий шаг его ждёт — следующий шаг. */
    event(name) { if (k >= 0 && steps[k].until === name) next(); },
    /** Перейти к шагу по id (например, назад, если раскладку испортили). */
    goto(id) { const i = steps.findIndex((x) => x.id === id); if (i >= 0 && i !== k) { k = i; show(); } },
    tip,
    stop, place,
    get active() { return k >= 0; },
    get step() { return k >= 0 ? steps[k].id : null; },
    hide(v) { card.classList.toggle('muted', v); ring.classList.toggle('muted', v); },
  };
}
