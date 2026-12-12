// Инструмент дизайна уровней: параллельно прогоняет много раскладок через физику без рендера.
// Использование из других скриптов: import { searchLayouts } from './level-search.mjs'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import os from 'node:os';
import { runHeadless } from '../src/game/wave.js';

function summarize(level, layout) {
  const r = runHeadless(level, layout);
  const s = r.score, T = s.totalEnergy || 1;
  const by = (arr, sp) => (s.totalBy[sp] ? arr[sp] / s.totalBy[sp] : null);
  return {
    layout, value: r.result.value, win: r.result.win, stars: r.result.stars,
    north: s.north / T, south: s.south / T, surface: s.surface / T, prot: s.protected / T, sat: s.satHits,
    pN: by(s.northBy, 0), pS: by(s.southBy, 0), eN: by(s.northBy, 1), eS: by(s.southBy, 1), hN: by(s.northBy, 2), hS: by(s.southBy, 2),
  };
}

if (!isMainThread) {
  const { level, layouts, planets } = workerData;
  if (planets) {
    const { PLANETS } = await import('../src/game/planets.js');
    for (const [k, v] of Object.entries(planets)) Object.assign(PLANETS[k], v);
  }
  parentPort.postMessage(layouts.map((l) => summarize(level, l)));
}

/** Прогоняет раскладки на всех ядрах. planets — необязательные правки параметров планет. */
export async function searchLayouts(level, layouts, planets = null) {
  const n = Math.max(1, Math.min(os.cpus().length, layouts.length));
  const chunks = Array.from({ length: n }, () => []);
  layouts.forEach((l, i) => chunks[i % n].push(l));
  const parts = await Promise.all(chunks.map((c) => new Promise((res, rej) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { level, layouts: c, planets } });
    w.once('message', res); w.once('error', rej);
  })));
  return parts.flat();
}

export { summarize };
