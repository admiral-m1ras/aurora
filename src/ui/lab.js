// Лабораторная панель: живые числа и формула радиуса.
const f2 = (x) => (isFinite(x) ? x.toFixed(2).replace('.', ',') : '∞');
const vec = (a) => `(${a.map((c) => f2(c)).join('; ')})`;

export function createLabPanel(root, onClose, onFollow) {
  const el = document.createElement('div');
  el.className = 'panel lab hidden';
  el.innerHTML = `
    <div class="lab-head"><b class="lab-title"></b><button class="lab-close" title="Закрыть (Esc)">✕</button></div>
    <div class="lab-grid">
      <span class="c-v">v</span><span class="lab-v"></span>
      <span class="c-b">B</span><span class="lab-b"></span>
      <span class="c-f">F</span><span class="lab-f"></span>
    </div>
    <div class="lab-formula"></div>
    <p class="lab-note"></p>
    <details><summary>Правило левой руки</summary>
      <p>Расположи левую ладонь так, чтобы линии B входили в ладонь, а четыре пальца показывали направление скорости положительной частицы.
      Отогнутый большой палец покажет силу. Для электрона пальцы направляют против скорости.</p></details>
    <button class="lab-follow">Лететь с частицей <kbd>V</kbd></button>
    <p class="lab-hint">Время замедлено. Пунктирная окружность — окружность кривизны в этой точке.</p>`;
  root.appendChild(el);
  el.querySelector('.lab-close').addEventListener('click', () => onClose());
  el.querySelector('.lab-follow').addEventListener('click', (e) => { e.currentTarget.blur(); if (onFollow) onFollow(); });
  return {
    get open() { return !el.classList.contains('hidden'); },
    show() { el.classList.remove('hidden'); },
    hide() { el.classList.add('hidden'); },
    update(m, sign, gone) {
      if (gone) {
        el.querySelector('.lab-note').textContent = gone;
        return;
      }
      const sp = m.species;
      const q = sp.q > 0 ? `+${sp.q}` : `${sp.q}`;
      const mass = sp.m === 1 / 16 ? '1/16' : `${sp.m}`;
      el.querySelector('.lab-title').textContent = `${sp.name[0].toUpperCase()}${sp.name.slice(1)}: q = ${q}, m = ${mass}`;
      el.querySelector('.lab-v').textContent = `|v| = ${f2(m.vm)}  ${vec(m.v)}`;
      el.querySelector('.lab-b').textContent = `|B| = ${f2(m.Bm)}  ${vec(m.B)}`;
      el.querySelector('.lab-f').textContent = `|F| = ${f2(m.Fm)}  ${vec(m.F)}`;
      const mv = sp.m === 1 / 16 ? '1/16' : f2(sp.m);
      el.querySelector('.lab-formula').innerHTML = m.Bm > 1e-3
        ? `r = m·v⊥ / (|q|·B) = ${mv}·${f2(m.vperp)} / (${Math.abs(sp.q)}·${f2(m.Bm)}) = <b>${f2(m.r)}</b>`
        : 'B ≈ 0: сила не действует, частица летит прямо';
      el.querySelector('.lab-note').textContent = sign > 0
        ? 'F = q·(E + v×B): сила перпендикулярна скорости и не меняет её модуль, только направление.'
        : 'Закон перевёрнут: F = q·(E − v×B). Частица закручивается в обратную сторону.';
    },
  };
}
