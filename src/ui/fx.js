// Эффекты интерфейса: заставка-загрузка, курсор в меню, «магнитные» кнопки, шторка переходов, счёт цифр.
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = () => matchMedia('(pointer: fine)').matches;

/** Заставка: счётчик 000 → 100 пока грузятся модели, потом шторка уходит вверх. */
export function runIntro(promise, minMs = 1100) {
  if (reduced()) return promise.catch(() => {});
  const el = document.createElement('div');
  el.className = 'intro';
  el.innerHTML = `<div class="in-row"><span>Станция «Аврора»</span><span class="in-status">Связь с Землёй</span></div>
    <div class="in-mid"><div class="in-count">000</div><div class="in-word">АВРОРА</div></div>
    <div class="in-bar"><i></i></div>
    <div class="in-row"><span>F = q·(E + v×B)</span><span>Солнечный ветер · 400 км/с</span></div>`;
  document.body.appendChild(el);
  const count = el.querySelector('.in-count'), bar = el.querySelector('.in-bar i'), status = el.querySelector('.in-status');
  const t0 = performance.now();
  let loaded = false, shown = 0, finish;
  const done = new Promise((r) => (finish = r));
  promise.catch(() => {}).finally(() => { loaded = true; status.textContent = 'Модели на борту'; });
  (function tick(now) {
    const k = Math.min(1, (now - t0) / minMs);
    const target = loaded ? 100 * k : Math.min(86, 100 * k);
    shown += (target - shown) * 0.18;
    if (loaded && k >= 1 && shown > 99.4) shown = 100;
    const v = Math.round(shown);
    count.textContent = String(v).padStart(3, '0');
    bar.style.transform = `scaleX(${shown / 100})`;
    if (v >= 100) {
      el.classList.add('out');
      finish();
      setTimeout(() => el.remove(), 1000);
      return;
    }
    requestAnimationFrame(tick);
  })(t0);
  return done;
}

/** Курсор-кольцо (только в меню и только с мышью) и «магнитные» кнопки. */
export function initCursor() {
  if (!fine()) return;
  const dot = document.createElement('div'), ring = document.createElement('div');
  dot.className = 'cur-dot'; ring.className = 'cur-ring';
  document.body.append(ring, dot);
  let x = -100, y = -100, rx = -100, ry = -100, magnet = null;
  addEventListener('mousemove', (e) => {
    x = e.clientX; y = e.clientY;
    if (magnet) {
      const r = magnet.getBoundingClientRect();
      const dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2);
      magnet.style.transform = `translate(${dx * 0.18}px, ${dy * 0.28}px)`;
    }
  }, { passive: true });
  addEventListener('mouseover', (e) => {
    const t = e.target.closest?.('button, a, summary, [data-m]');
    ring.classList.toggle('hover', !!t);
    const m = e.target.closest?.('.magnet');
    if (m !== magnet) { if (magnet) magnet.style.transform = ''; magnet = m; }
  });
  addEventListener('mousedown', () => ring.classList.add('down'));
  addEventListener('mouseup', () => ring.classList.remove('down'));
  document.addEventListener('mouseleave', () => { x = y = -100; });
  let last = performance.now();
  (function loop(now = performance.now()) {
    const k = 1 - Math.exp(-Math.min(0.1, (now - last) / 1000) * 16); // сглаживание по времени, а не по кадрам
    last = now;
    rx += (x - rx) * k; ry += (y - ry) * k;
    dot.style.transform = `translate(${x}px, ${y}px)`;
    ring.style.transform = `translate(${rx}px, ${ry}px)`;
    requestAnimationFrame(loop);
  })();
}

/** Включает курсор-кольцо, пока открыт экран меню. */
export function setMenuCursor(on) { document.body.classList.toggle('menu-cursor', !!on); }

let sweepEl = null;
/** Полоса сияния проходит через экран при смене экранов. */
export function sweep() {
  if (reduced()) return;
  if (!sweepEl) { sweepEl = document.createElement('div'); sweepEl.className = 'sweep'; document.body.appendChild(sweepEl); }
  sweepEl.classList.remove('go'); void sweepEl.offsetWidth; sweepEl.classList.add('go');
}

/** Плавный счёт чисел вида «46%», «12», «3×» внутри элементов. */
export function countUp(els, ms = 900, delay = 250) {
  for (const el of els) {
    const m = /^(\d+)(.*)$/.exec(el.textContent.trim());
    if (!m || reduced()) continue;
    const to = +m[1], tail = m[2];
    el.textContent = `0${tail}`;
    const t0 = performance.now() + delay;
    (function tick(now) {
      const k = Math.max(0, Math.min(1, (now - t0) / ms));
      el.textContent = `${Math.round(to * (1 - Math.pow(1 - k, 3)))}${tail}`;
      if (k < 1) requestAnimationFrame(tick);
    })(performance.now());
  }
}
