// Точка входа: сцена, цикл, ввод. Физика — src/physics, правила — src/game, картинка — src/render.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './ui/style.css';
import { LEVELS, LEVEL_BY_ID, SANDBOX } from './game/levels.js';
import { PLANETS } from './game/planets.js';
import { WaveRun, evaluate, PHYS_DT, FIELD_UNITS } from './game/wave.js';
import { LevelState, loadProgress, saveProgress } from './game/state.js';
import { SLOT_BY_ID, modulesFromLayout } from './game/slots.js';
import { buildField } from './physics/fields.js';
import { ParticleSim } from './physics/sim.js';
import { createPlanet } from './render/planet.js';
import { createSun } from './render/sun.js';
import { createSky } from './render/sky.js';
import { createParticleView } from './render/particles.js';
import { createAurora } from './render/aurora.js';
import { createFieldLines } from './render/fieldlines.js';
import { createModuleView } from './render/modules.js';
import { computePrediction, createPredictionView } from './render/predict.js';
import { createPost } from './render/post.js';
import { createHud } from './ui/hud.js';

const SUN_POS = new THREE.Vector3(-20, 0, 0);

function hasWebGL2() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

function boot() {
  if (!hasWebGL2()) {
    document.body.innerHTML = '<div class="nowebgl"><div>Браузер не поддерживает WebGL2, без него «Аврора» не запустится.<br>Откройте игру в свежем Chrome или Edge и проверьте, что аппаратное ускорение включено (Настройки → Система).</div></div>';
    return;
  }
  const app = document.getElementById('app');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  app.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 1000);
  camera.position.set(-2.2, 2.6, 11.5);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(-2.4, 0.9, 0);
  controls.enableDamping = true;
  controls.minDistance = 3;
  controls.maxDistance = 45;

  const post = createPost(renderer, scene, camera);
  const sky = createSky();
  scene.add(sky.group);
  const sun = createSun(3.5);
  sun.group.position.copy(SUN_POS);
  scene.add(sun.group);

  const sim = new ParticleSim(2400);
  const particleView = createParticleView(sim.capacity);
  scene.add(particleView.group);
  const moduleView = createModuleView();
  scene.add(moduleView.group);
  const fieldLines = createFieldLines();
  scene.add(fieldLines.group);
  const predictView = createPredictionView();
  scene.add(predictView.group);

  const progress = loadProgress();
  const ui = document.getElementById('ui');

  // --- состояние
  let level = null, st = null, planetDef = null, planet = null, aurora = null;
  let wave = null, field = null, phase = 'edit';
  let showPredict = false, slow = false, showLines = false, sign = 1;
  let hoverSlot = null, hoverModule = null;
  let acc = 0, simSteps = 0;

  const hud = createHud(ui, {
    wave: () => startWave(),
    predict: () => togglePredict(),
    slow: () => toggleSlow(),
    lines: () => toggleLines(),
    restart: () => restart(),
    next: () => nextLevel(),
    rotL: () => rotate(-1),
    rotR: () => rotate(1),
    strength: (n) => setStrength(n),
    camera: (name) => flyTo(name),
  });

  function loadLevel(lv) {
    level = lv;
    st = new LevelState(lv);
    planetDef = PLANETS[lv.planet];
    if (planet) scene.remove(planet.group);
    planet = createPlanet(planetDef);
    planet.setSunDir(SUN_POS.clone().normalize());
    scene.add(planet.group);
    field = buildField(planetDef, [], FIELD_UNITS);
    if (aurora) scene.remove(aurora.group);
    aurora = createAurora(planetDef, field);
    aurora.setTargets(lv.goal.pole !== 'south', lv.goal.pole !== 'north');
    scene.add(aurora.group);
    hud.levelTarget = lv.goal.target;
    hud.setLevel(lv);
    restart();
  }

  function layoutChanged() {
    field = buildField(planetDef, modulesFromLayout(st.layout), FIELD_UNITS);
    moduleView.setLayout(st.layout, st.selected, (id) => SLOT_BY_ID[id].pos);
    if (showLines) fieldLines.rebuild(field, modulesFromLayout(st.layout), planetDef.R);
    if (showPredict) predictView.show(computePrediction(level, field, sign, planetDef.R));
    hud.setBudget(st);
    updateGhost();
  }

  function restart() {
    phase = 'edit';
    wave = null;
    sim.reset();
    particleView.clear();
    aurora.reset();
    hud.hideResult();
    layoutChanged();
    hud.setProgress(evaluate(level, emptyScore(), st.layout, false), 0);
    syncToggles();
  }

  function emptyScore() { return { totalEnergy: 1, north: 0, south: 0, surface: 0, escaped: 0 }; }

  function startWave() {
    if (phase === 'running') return;
    if (phase === 'done') restart();
    sim.reset();
    particleView.clear();
    aurora.reset();
    wave = new WaveRun(level, st.layout, {
      sim, sign,
      onSpawn: (i) => particleView.track(i, sim),
      onDeath: (tag, i) => particleView.untrack(i),
      onDeposit: (pole, lon, e) => aurora.deposit(pole, lon, e),
    });
    phase = 'running';
    sun.flare();
    syncToggles();
  }

  function finishWave() {
    phase = 'done';
    const res = evaluate(level, wave.score, st.layout, true);
    if (level.sandbox) {
      const T = wave.score.totalEnergy || 1;
      hud.toast(`Волна прошла: север ${Math.round((wave.score.north / T) * 100)}%, юг ${Math.round((wave.score.south / T) * 100)}%. R — ещё раз`);
      syncToggles();
      return;
    }
    if (res.win) {
      const prev = progress.stars[level.id] ?? 0;
      if (res.stars > prev) { progress.stars[level.id] = res.stars; saveProgress(progress); }
    }
    const idx = LEVELS.indexOf(level);
    hud.showResult(res, idx < LEVELS.length - 1);
    syncToggles();
  }

  function nextLevel() {
    const idx = LEVELS.indexOf(level);
    if (idx >= 0 && idx < LEVELS.length - 1) loadLevel(LEVELS[idx + 1]);
  }

  function editable() {
    if (phase !== 'edit') { hud.toast('Во время волны модули не трогаем. R — заново.'); return false; }
    return true;
  }
  function rotate(step) {
    if (st.selected && !editable()) return;
    st.rotate(step);
    layoutChanged();
  }
  function setStrength(n) {
    if (st.selected && !editable()) return;
    const sel = st.selected ? st.find(st.selected) : null;
    if (sel && !st.setStrength(n)) { hud.toast('Не хватает бюджета силы'); return; }
    if (!sel) st.setStrength(n);
    layoutChanged();
  }
  function togglePredict() {
    showPredict = !showPredict;
    predictView.show(showPredict ? computePrediction(level, field, sign, planetDef.R) : null);
    syncToggles();
  }
  function toggleSlow() { slow = !slow; syncToggles(); }
  function toggleLines() {
    showLines = !showLines;
    fieldLines.group.visible = showLines;
    if (showLines) fieldLines.rebuild(field, modulesFromLayout(st.layout), planetDef.R);
    syncToggles();
  }
  function syncToggles() { hud.setToggles({ predict: showPredict, slow, lines: showLines, running: phase === 'running' }); }

  // --- камера
  const PRESETS = {
    side: { pos: [-2.2, 2.6, 11.5], target: [-2.4, 0.9, 0] },
    sun: { pos: [-9, 2.6, 2.2], target: [0, 0.8, 0] },
    pole: { pos: [-1.2, 11, 1.2], target: [-1.2, 0, 0] },
  };
  const presetOrder = ['side', 'sun', 'pole'];
  let presetIdx = 0;
  let fly = null;
  function flyTo(name) {
    const p = PRESETS[name];
    presetIdx = presetOrder.indexOf(name);
    fly = { t: 0, from: camera.position.clone(), fromT: controls.target.clone(), to: new THREE.Vector3(...p.pos), toT: new THREE.Vector3(...p.target) };
  }

  // --- ввод
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let downAt = null;
  function pick(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(moduleView.pickables(), false);
    hoverSlot = null; hoverModule = null;
    for (const h of hits) {
      const slot = h.object.userData.slot;
      if (!slot) continue;
      if (st.find(slot)) { hoverModule = slot; break; }
      hoverSlot = slot; break;
    }
    moduleView.setHover(hoverSlot);
    renderer.domElement.style.cursor = hoverSlot || hoverModule ? 'pointer' : '';
    updateGhost();
  }
  function updateGhost() {
    if (hoverSlot && phase === 'edit' && st.canPlace(1)) {
      moduleView.setGhost({ ...st.draft, slot: hoverSlot, strength: Math.min(st.draft.strength, level.budget.strength - st.strengthUsed) }, SLOT_BY_ID[hoverSlot].pos);
    } else moduleView.setGhost(null);
  }
  renderer.domElement.addEventListener('pointermove', (e) => pick(e));
  renderer.domElement.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY, e.button]; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) { downAt = null; return; }
    const button = downAt[2];
    downAt = null;
    pick(e);
    if (button === 0) {
      if (hoverModule) { st.selected = hoverModule; st.draft.axis = st.find(hoverModule).axis; layoutChanged(); }
      else if (hoverSlot) {
        if (!editable()) return;
        if (!st.canPlace(1)) { hud.toast(`Бюджет: не больше ${level.budget.modules} мод. и силы ${level.budget.strength}`); return; }
        st.place(hoverSlot);
        hoverModule = hoverSlot; hoverSlot = null;
        layoutChanged();
      } else if (st.selected) { st.selected = null; layoutChanged(); }
    } else if (button === 2 && hoverModule) {
      if (!editable()) return;
      st.remove(hoverModule);
      hoverModule = null;
      layoutChanged();
    }
  });
  renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  renderer.domElement.addEventListener('wheel', (e) => {
    if (!hoverModule) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!editable()) return;
    st.selected = hoverModule;
    st.rotate(e.deltaY > 0 ? 1 : -1);
    layoutChanged();
  }, { capture: true, passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    const k = e.code;
    if (k === 'Space') { e.preventDefault(); startWave(); }
    else if (k === 'KeyF') togglePredict();
    else if (k === 'KeyP') toggleSlow();
    else if (k === 'KeyT') toggleLines();
    else if (k === 'KeyR') { if (e.shiftKey) { st.clear(); } restart(); }
    else if (k === 'KeyQ') rotate(-1);
    else if (k === 'KeyE') rotate(1);
    else if (k === 'Digit1' || k === 'Digit2' || k === 'Digit3') setStrength(+k.slice(-1));
    else if (k === 'KeyC') flyTo(presetOrder[(presetIdx + 1) % presetOrder.length]);
    else if ((k === 'Delete' || k === 'Backspace') && st.selected) { if (editable()) { st.remove(st.selected); layoutChanged(); } }
    else if (k === 'Escape') { st.selected = null; layoutChanged(); }
  });

  function resize() {
    const w = window.innerWidth, hgt = window.innerHeight;
    renderer.setSize(w, hgt);
    post.setSize(w, hgt);
    camera.aspect = w / hgt;
    camera.updateProjectionMatrix();
    particleView.setScale(hgt * renderer.getPixelRatio() * 0.9);
    sky.setPixelRatio(renderer.getPixelRatio());
  }
  window.addEventListener('resize', resize);
  resize();

  // --- цикл
  const timer = new THREE.Timer();
  timer.connect(document);
  let t = 0, uiTimer = 0;
  function frame(ts) {
    timer.update(ts);
    const dt = Math.min(timer.getDelta(), 0.1);
    t += dt;
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / 0.9);
      const k = fly.t * fly.t * (3 - 2 * fly.t);
      camera.position.lerpVectors(fly.from, fly.to, k);
      controls.target.lerpVectors(fly.fromT, fly.toT, k);
      if (fly.t >= 1) fly = null;
    }
    controls.update();
    sky.follow(camera);

    let sampled = false;
    if (phase === 'running' && wave) {
      acc += dt * (slow ? 0.2 : 1);
      let n = 0;
      while (acc >= PHYS_DT && n < 6) {
        wave.step(); acc -= PHYS_DT; n++; simSteps++;
        if (simSteps % 2 === 0) sampled = true;
      }
      if (n === 6) acc = 0;
      if (wave.finished) finishWave();
    }
    particleView.update(sim, sampled);

    planet.update(t, dt);
    sun.update(t, dt);
    moduleView.update(t);
    const scaleE = wave ? (wave.score.totalEnergy / Math.max(1, wave.schedule.length)) * 2.5 : 50;
    aurora.update(t, dt, scaleE);

    uiTimer -= dt;
    if (uiTimer <= 0 && wave) {
      uiTimer = 0.1;
      hud.setProgress(evaluate(level, wave.score, st.layout, false), sim.count);
    }
    post.render();
    requestAnimationFrame(frame);
  }

  // экспорт для отладки и автотестов в браузере
  window.__aurora = {
    screenOf(id) { const v = new THREE.Vector3(...SLOT_BY_ID[id].pos).project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; },
    advance(sec) { for (let k = 0; k < sec / PHYS_DT && wave && !wave.finished; k++) { wave.step(); particleView.update(sim, k % 2 === 0); } },
    cam(p, t) { camera.position.set(...p); controls.target.set(...t); },
    get phase() { return phase; }, get st() { return st; }, get wave() { return wave; }, startWave, restart, layoutChanged, togglePredict, toggleLines, flyTo, renderer };

  const params = new URLSearchParams(location.search);
  const startLevel = params.has('sandbox') ? SANDBOX : LEVEL_BY_ID[+params.get('level')] ?? LEVELS[0];
  loadLevel(startLevel);
  requestAnimationFrame(frame);
}

boot();
