// Адаптивное качество: если кадры долгие, снижаем плотность пикселей, свечение и число трасс.
// Физика и число частиц не меняются: от них зависит счёт уровня, он должен быть одинаковым на любом железе.
// Счётчик кадров для замеров: клавиша ` (Ё) или ?fps в адресе. Качество вручную: ?q=0|1|2.

export const LEVELS = [
  { name: 'низкое', pixelRatio: 0.75, bloom: 0, trails: 0 },
  { name: 'среднее', pixelRatio: 1, bloom: 1, trails: 80 },
  { name: 'высокое', pixelRatio: 2, bloom: 2, trails: 160 },
];

export function createQuality({ renderer, post, particles, onResize, root, forced = null, overlay = false }) {
  let level = forced ?? 2;
  let avg = 1 / 60; // скользящее среднее длительности кадра
  let slowTime = 0, fastTime = 0, cooldown = 2; // первые 2 с не судим: идёт компиляция шейдеров
  let last = performance.now();
  let frames = 0, fpsTime = 0, fps = 0, worst = 0, worstShown = 0;
  const box = document.createElement('div');
  box.className = 'fps-box hidden';
  root.appendChild(box);
  if (overlay) box.classList.remove('hidden');

  function apply() {
    const q = LEVELS[level];
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    post.setBloomLevel(q.bloom);
    particles.setTrailLimit(q.trails);
    onResize();
  }
  apply();

  return {
    get level() { return level; },
    get fps() { return fps; },
    get forced() { return forced; },
    toggleOverlay() { box.classList.toggle('hidden'); },
    /** Ручной уровень качества (0–2) или null — автоматически. */
    setForced(q) { forced = q; if (q != null) level = q; slowTime = 0; fastTime = 0; cooldown = 2; apply(); },
    /** Вызывать раз в кадр. */
    tick() {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      if (dt > 0.25) return; // вкладка была скрыта — не считаем
      avg += (dt - avg) * 0.05;
      frames++; fpsTime += dt; worst = Math.max(worst, dt);
      if (fpsTime >= 0.5) {
        fps = frames / fpsTime; worstShown = worst;
        frames = 0; fpsTime = 0; worst = 0;
        if (!box.classList.contains('hidden')) {
          box.textContent = `${fps.toFixed(0)} FPS · кадр ${(avg * 1000).toFixed(1)} мс (худший ${(worstShown * 1000).toFixed(0)}) · качество: ${LEVELS[level].name}${forced != null ? ' (вручную)' : ''} · пиксели ×${renderer.getPixelRatio().toFixed(2)}`;
        }
      }
      if (forced != null) return;
      cooldown -= dt;
      if (cooldown > 0) return;
      // меньше ~36 FPS две секунды подряд — ступенька вниз; больше ~70 FPS пять секунд — вверх
      if (avg > 1 / 36) { slowTime += dt; fastTime = 0; } else if (avg < 1 / 70) { fastTime += dt; slowTime = 0; } else { slowTime = 0; fastTime = 0; }
      if (slowTime > 2 && level > 0) { level--; apply(); slowTime = 0; cooldown = 3; }
      else if (fastTime > 5 && level < 2) { level++; apply(); fastTime = 0; cooldown = 3; }
    },
  };
}
