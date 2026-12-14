/**
 * Кабина станции «Aurora» для камеры «Борт»: каркас фонаря кабины, пульт с экраном силы Лоренца
 * и пилот, который сидит спиной к игроку и смотрит на планету. Нарисовано силуэтом (SVG поверх
 * картинки, без внешних моделей): тёмные формы с контровым светом от планеты, как кадр из кино.
 * Только картинка: на физику и клики по слотам не влияет (pointer-events: none).
 */
const SVG = `
<svg class="ck-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs>
    <linearGradient id="ckFrame" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#070b15"/><stop offset="0.55" stop-color="#04070d"/><stop offset="1" stop-color="#020307"/>
    </linearGradient>
    <linearGradient id="ckDesk" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#121e30"/><stop offset="0.3" stop-color="#070c16"/><stop offset="1" stop-color="#020308"/>
    </linearGradient>
    <linearGradient id="ckGlass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#9fe8ff" stop-opacity="0"/><stop offset="0.5" stop-color="#9fe8ff" stop-opacity="0.03"/><stop offset="1" stop-color="#9fe8ff" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="ckRim" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#7ff3e0" stop-opacity="0"/><stop offset="0.55" stop-color="#7ff3e0" stop-opacity="0.15"/><stop offset="1" stop-color="#bff9ff" stop-opacity="0.9"/>
    </linearGradient>
    <radialGradient id="ckHelm" cx="0.62" cy="0.3" r="0.8">
      <stop offset="0" stop-color="#1d2a3d"/><stop offset="0.45" stop-color="#0b111c"/><stop offset="1" stop-color="#04060b"/>
    </radialGradient>
    <linearGradient id="ckSuit" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#080d17"/><stop offset="1" stop-color="#020307"/>
    </linearGradient>
    <linearGradient id="ckScr" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#06202a" stop-opacity="0.95"/><stop offset="1" stop-color="#03101a" stop-opacity="0.95"/>
    </linearGradient>
    <filter id="ckGlow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
    <filter id="ckSoft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="2.2"/></filter>
  </defs>

  <!-- блик на стекле фонаря -->
  <path d="M 380 80 L 620 76 L 300 640 L 150 640 Z" fill="url(#ckGlass)"/>
  <path d="M 1180 84 L 1250 86 L 1060 620 L 1010 620 Z" fill="url(#ckGlass)" opacity="0.6"/>

  <!-- каркас фонаря: всё, кроме окна -->
  <path fill="url(#ckFrame)" fill-rule="evenodd" d="
    M -400 -200 H 2000 V 1100 H -400 Z
    M 260 74 Q 800 34 1340 74 L 1490 590 Q 1504 640 1452 648 Q 800 700 148 648 Q 96 640 110 590 Z"/>
  <path d="M 784 40 L 816 40 L 808 120 L 792 120 Z" fill="#070b14"/>
  <!-- кромка окна: контровой свет -->
  <path d="M 260 74 Q 800 34 1340 74 L 1490 590 Q 1504 640 1452 648 Q 800 700 148 648 Q 96 640 110 590 Z"
        fill="none" stroke="#7ff3e0" stroke-opacity="0.22" stroke-width="2"/>
  <path d="M 1340 74 L 1490 590" stroke="#bff9ff" stroke-opacity="0.35" stroke-width="3" filter="url(#ckSoft)"/>
  <g fill="#1a2536">
    <circle cx="210" cy="200" r="4"/><circle cx="170" cy="360" r="4"/><circle cx="135" cy="510" r="4"/>
    <circle cx="1390" cy="200" r="4"/><circle cx="1430" cy="360" r="4"/><circle cx="1465" cy="510" r="4"/>
  </g>
  <path d="M 60 90 L 200 40 M 1540 90 L 1400 40" stroke="#141d2c" stroke-width="3"/>

  <!-- пульт -->
  <path d="M -40 700 Q 800 664 1640 700 L 1700 960 L -100 960 Z" fill="url(#ckDesk)"/>
  <path d="M -40 700 Q 800 664 1640 700" fill="none" stroke="#7ff3e0" stroke-opacity="0.28" stroke-width="2"/>
  <g>
    <rect x="58" y="728" width="30" height="12" rx="2" fill="#3fd9c4"/>
    <rect x="98" y="728" width="30" height="12" rx="2" fill="#3fd9c4" opacity="0.4"/>
    <rect x="138" y="728" width="30" height="12" rx="2" fill="#ffb35c"/>
    <rect x="58" y="752" width="30" height="12" rx="2" fill="#3fd9c4" opacity="0.4"/>
    <rect x="98" y="752" width="30" height="12" rx="2" fill="#3fd9c4"/>
    <rect x="138" y="752" width="30" height="12" rx="2" fill="#3fd9c4" opacity="0.4"/>
  </g>
  <!-- радар -->
  <g transform="translate(230 800) scale(1 0.486)">
    <circle r="70" fill="#041218" stroke="#3fd9c4" stroke-opacity="0.5" stroke-width="3"/>
    <circle r="42" fill="none" stroke="#3fd9c4" stroke-opacity="0.25" stroke-width="2"/>
    <path class="ck-sweep" d="M 0 0 L 70 0 A 70 70 0 0 0 49.5 -49.5 Z" fill="#3fd9c4" opacity="0.35"/>
    <circle class="ck-blip" cx="28" cy="-22" r="4" fill="#7dffb0"/>
  </g>

  <!-- экран «Сила Лоренца» на пульте -->
  <g transform="translate(1010 712) skewX(-6)">
    <rect x="-8" y="-8" width="476" height="176" rx="10" fill="#3fd9c4" opacity="0.18" filter="url(#ckGlow)"/>
    <rect width="460" height="160" rx="6" fill="url(#ckScr)" stroke="#3fd9c4" stroke-opacity="0.75" stroke-width="2"/>
    <text class="ck-t0" x="20" y="30">СИЛА ЛОРЕНЦА</text>
    <text class="ck-f" x="20" y="74">F = q·(E + v×B)</text>
    <text class="ck-l" x="20" y="104"></text>
    <text class="ck-l" x="20" y="128"></text>
    <text class="ck-l" x="20" y="152"></text>
  </g>

  <!-- пилот: спиной к нам, смотрит на планету -->
  <g class="ck-pilot">
    <path d="M 352 900 C 362 800 446 752 600 748 C 754 752 838 800 848 900 Z" fill="url(#ckSuit)"/>
    <path d="M 600 748 C 754 752 838 800 848 900" fill="none" stroke="#bff9ff" stroke-opacity="0.55" stroke-width="3"/>
    <path d="M 600 748 C 446 752 362 800 352 900" fill="none" stroke="#ffd08a" stroke-opacity="0.22" stroke-width="2"/>
    <rect x="540" y="790" width="120" height="90" rx="12" fill="#0a111c" stroke="#18243a" stroke-width="2"/>
    <rect x="556" y="806" width="36" height="6" rx="2" fill="#3fd9c4" opacity="0.6"/>
    <rect x="556" y="818" width="22" height="6" rx="2" fill="#3fd9c4" opacity="0.3"/>
    <ellipse cx="600" cy="748" rx="92" ry="20" fill="#0c1422" stroke="#7ff3e0" stroke-opacity="0.35" stroke-width="2"/>
    <g class="ck-head">
      <circle cx="600" cy="652" r="104" fill="url(#ckHelm)"/>
      <path d="M 600 548 A 104 104 0 0 1 704 652" fill="none" stroke="url(#ckRim)" stroke-width="4"/>
      <path d="M 630 560 A 96 96 0 0 1 690 610" fill="none" stroke="#e6fbff" stroke-opacity="0.35" stroke-width="6" stroke-linecap="round" filter="url(#ckSoft)"/>
      <path d="M 496 652 A 104 104 0 0 1 560 556" fill="none" stroke="#ffd08a" stroke-opacity="0.25" stroke-width="3"/>
      <circle class="ck-led" cx="600" cy="600" r="5" fill="#ff5a6e"/>
    </g>
  </g>
</svg>`;

export function createCockpit() {
  const el = document.createElement('div');
  el.className = 'cockpit';
  el.innerHTML = SVG;
  document.getElementById('app').after(el);

  const f = el.querySelector('.ck-f');
  const lines = [...el.querySelectorAll('.ck-l')];
  const head = el.querySelector('.ck-head');
  const pilot = el.querySelector('.ck-pilot');
  const led = el.querySelector('.ck-led');
  const sweep = el.querySelector('.ck-sweep');
  const blip = el.querySelector('.ck-blip');
  let lastInfo = '';
  let visible = false;

  function setInfo(ls, flipped = false) {
    const key = ls.join('|') + flipped;
    if (key === lastInfo) return;
    lastInfo = key;
    f.textContent = flipped ? 'F = q·(E − v×B)' : 'F = q·(E + v×B)';
    f.classList.toggle('bad', flipped);
    lines.forEach((l, i) => { l.textContent = ls[i] ?? ''; });
  }

  function update(t) {
    if (!visible) return;
    // пилот чуть поворачивает голову и дышит, радар крутится, лампа на шлеме мигает
    head.setAttribute('transform', `rotate(${(Math.sin(t * 0.4) * 2.2).toFixed(2)} 600 748)`);
    pilot.setAttribute('transform', `translate(0 ${(Math.sin(t * 1.3) * 1.6).toFixed(2)})`);
    led.style.opacity = (t % 1.6) < 0.25 ? 1 : 0.15;
    sweep.setAttribute('transform', `rotate(${((t * 90) % 360).toFixed(1)})`);
    blip.style.opacity = 0.3 + 0.7 * Math.max(0, Math.sin(t * 1.6));
  }

  return {
    group: el, setAspect() {}, setInfo, update,
    set visible(v) { visible = v; el.classList.toggle('on', v); },
    get visible() { return visible; },
  };
}
