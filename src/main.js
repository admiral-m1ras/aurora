// Точка входа: сцена, цикл, ввод. Физика — src/physics, правила — src/game, картинка — src/render.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './ui/style.css';
import { LEVELS, LEVEL_BY_ID, SANDBOX } from './game/levels.js';
import { PLANETS } from './game/planets.js';
import { WaveRun, evaluate, PHYS_DT, FIELD_UNITS, emptyScore, selectorValues, partValues } from './game/wave.js';
import { LevelState, loadProgress, saveProgress, keyOf } from './game/state.js';
import { SLOT_BY_ID, modulesFromLayout } from './game/slots.js';
import { measure } from './game/lab.js';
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
import { createSatellites } from './render/satellites.js';
import { createLabView } from './render/labview.js';
import { createPost } from './render/post.js';
import { createGate } from './render/gate.js';
import { createShockwave } from './render/shockwave.js';
import { createQuality } from './render/quality.js';
import { createHud } from './ui/hud.js';
import { createMenus } from './ui/menu.js';
import { createLabPanel } from './ui/lab.js';
import { createAudio } from './audio/audio.js';

const SUN_POS = new THREE.Vector3(-20, 0, 0);
const LEVER_COOLDOWN = 2.5; // секунд между переворотами закона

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
  app.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 1000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 2.5;
  controls.maxDistance = 45;
  controls.autoRotateSpeed = 0.35;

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
  fieldLines.group.visible = false;
  scene.add(fieldLines.group);
  const predictView = createPredictionView();
  scene.add(predictView.group);
  const satellites = createSatellites();
  scene.add(satellites.group);
  const labView = createLabView();
  scene.add(labView.group);
  const gate = createGate();
  scene.add(gate.group);
  const shock = createShockwave();
  scene.add(shock.group);

  const progress = loadProgress();
  const ui = document.getElementById('ui');
  const audio = createAudio();

  // --- состояние
  let mode = 'title'; // title — заставка с роликом, play — игра
  let level = null, st = null, planetDef = null, planet = null, aurora = null;
  let wave = null, field = null, phase = 'edit';
  let showPredict = false, slow = false, showLines = false, sign = 1;
  let hoverSlot = null, hoverModule = null, previewKey = '';
  let acc = 0, simSteps = 0, auroraLit = false;
  let labUid = 0, labIdx = -1;
  let leverCd = 0, announced = new Set();
  const params = new URLSearchParams(location.search);
  let demo = params.has('demo');

  const hud = createHud(ui, {
    click: () => audio.click(),
    wave: () => startWave(),
    predict: () => togglePredict(),
    slow: () => toggleSlow(),
    lines: () => toggleLines(),
    lever: () => flipSign(),
    kind: (k) => setKind(k),
    restart: () => restart(),
    next: () => nextLevel(),
    levels: () => openLevels(),
    pause: () => openPause(),
    dossier: () => openDossier(),
    rotL: () => rotate(-1),
    rotR: () => rotate(1),
    strength: (n) => setStrength(n),
    camera: (name) => flyTo(name),
  });
  const menus = createMenus(ui, {
    click: () => audio.click(),
    levels: () => openLevels(),
    sandbox: () => startLevel(SANDBOX),
    level: (id) => startLevel(LEVEL_BY_ID[id]),
    title: () => showTitle(),
    resume: () => menus.hideAll(),
    restart: () => { menus.hideAll(); restart(); },
    dossier: () => openDossier(),
    closeDossier: () => (mode === 'play' ? menus.hideAll() : showTitle()),
    mute: () => toggleMute(),
    credits: () => menus.showCredits(),
    closeCredits: () => (mode === 'play' ? menus.showPause() : menus.showTitle()),
  });
  menus.setMuteLabels(audio.muted);
  const lab = createLabPanel(ui, () => closeLab());

  // --- уровни
  function loadLevel(lv) {
    level = lv;
    st = new LevelState(lv);
    const def = PLANETS[lv.planet];
    if (def !== planetDef || !planet) {
      if (planet) { scene.remove(planet.group); planet.dispose(); }
      planet = createPlanet(def);
      planet.setSunDir(SUN_POS.clone().normalize());
      scene.add(planet.group);
    }
    planetDef = def;
    field = buildField(planetDef, [], FIELD_UNITS);
    if (aurora) scene.remove(aurora.group);
    aurora = createAurora(planetDef, field);
    const g = lv.goal;
    const north = (g.type === 'aurora' && g.pole !== 'south') || g.type === 'split';
    const south = (g.type === 'aurora' && g.pole !== 'north') || g.type === 'split';
    const north2 = north || !!g.parts?.some((p) => p.pole === 'north');
    aurora.setTargets(north2 && planetDef.B0 > 0, south && planetDef.B0 > 0);
    scene.add(aurora.group);
    satellites.set(lv.satellites);
    gate.set(lv.gate);
    hud.setLevel(lv);
    closeLab();
    restart();
  }

  function startLevel(lv) {
    mode = 'play';
    controls.autoRotate = false;
    menus.hideAll();
    hud.setVisible(true);
    moduleView.setSlotsVisible(true);
    loadLevel(lv);
    if (demo && !lv.sandbox) {
      // режим показа: готовая раскладка уровня, можно сразу пускать волну
      placeList(lv.demo ?? lv.solution);
      st.selected = null;
      layoutChanged();
    }
    // облёт при старте уровня: камера заходит издалека, со стороны Солнца
    camera.position.set(-16, 7, 20);
    controls.target.set(-4, 0, 0);
    flyTo('side', demo ? 0.8 : 2.4, 2.5);
    hud.toast(lv.sandbox ? 'Песочница: ставь модули и запускай волну' : `Уровень ${lv.id}: ${lv.name}${demo ? ' · раскладка готова, Пробел — волна' : ''}`, 2200);
    try { history.replaceState(null, '', lv.sandbox ? '?sandbox' : `?level=${lv.id}`); } catch { /* file:// */ }
  }

  function showTitle() {
    mode = 'title';
    hud.setVisible(false);
    lab.hide();
    // ролик: уровень 1 с эталонным решением, волны идут сами
    loadLevel(LEVELS[0]);
    placeList(LEVELS[0].solution);
    st.selected = null;
    layoutChanged();
    moduleView.setSlotsVisible(false);
    camera.position.set(1.5, 3.2, 8.5);
    controls.target.set(-1.2, 1.0, 0);
    controls.autoRotate = true;
    menus.showTitle();
    startWave();
  }

  function openLevels() { menus.showLevels(LEVELS, progress.stars); }
  function openPause() { if (mode === 'play') menus.showPause(); }
  function openDossier() { menus.showDossier(planetDef.key); }

  function currentModules() { return modulesFromLayout(st.layout); }
  function placeList(list) {
    for (const m of list) {
      st.draft.axis = m.axis; st.draft.strength = m.strength; st.draft.kind = m.kind ?? 'B';
      st.place(m.slot);
    }
    st.draft.kind = 'B';
  }

  function layoutChanged() {
    field = buildField(planetDef, currentModules(), FIELD_UNITS);
    moduleView.setLayout(st.layout, st.selected, (id) => SLOT_BY_ID[id].pos);
    if (showLines) fieldLines.rebuild(field, currentModules(), planetDef.R, planetDef.patches);
    hud.setBudget(st, sign);
    previewKey = '';
    updateGhost();
  }

  function restart() {
    if (mode === 'play') controls.autoRotate = false;
    phase = 'edit';
    wave = null;
    setSignQuiet(1);
    sim.reset();
    particleView.clear();
    aurora.reset();
    satellites.reset();
    gate.reset();
    planet.setAtmosphere(1);
    hud.hideResult();
    closeLab();
    layoutChanged();
    hud.setProgress(emptyScore(level), 0);
    syncToggles();
  }

  function startWave() {
    if (phase === 'running') return;
    if (phase === 'done') restart();
    sim.reset();
    particleView.clear();
    aurora.reset();
    satellites.reset();
    gate.reset();
    auroraLit = false;
    announced = new Set();
    wave = new WaveRun(level, st.layout, {
      sim, sign,
      onSpawn: (i) => particleView.track(i, sim),
      onDeath: (tag, i) => {
        particleView.untrack(i);
        if (tag === 'sat') { const o = i * 3; satellites.hit(sim.pos[o], sim.pos[o + 1], sim.pos[o + 2]); }
        if (tag === 'gate') gate.hit(!!level.wave.groups[sim.group[i]]?.good);
      },
      onDeposit: (pole, lon, e) => { aurora.deposit(pole, lon, e); if (mode === 'play') audio.ping(pole); },
    });
    phase = 'running';
    sun.flare();
    if (mode === 'play') audio.wave();
    previewKey = '';
    updateGhost();
    syncToggles();
  }

  function finishWave() {
    phase = 'done';
    const flips = wave.flipCount;
    setSignQuiet(1); // каждая попытка начинается с обычного закона
    if (mode === 'title') { setTimeout(() => { if (mode === 'title') startWave(); }, 1500); return; }
    const res = evaluate(level, wave.score, st.layout, true);
    res.flips = flips;
    if (level.goal.type === 'selector') res.bad = selectorValues(level, wave.score).bad;
    if (level.goal.parts) res.storm = partValues(level, wave.score)[level.goal.parts.findIndex((p) => p.avoid)];
    if (level.sandbox) {
      const T = wave.score.totalEnergy || 1;
      hud.toast(`Волна прошла: север ${Math.round((wave.score.north / T) * 100)}%, юг ${Math.round((wave.score.south / T) * 100)}%. R — ещё раз`, 3500);
      syncToggles();
      return;
    }
    if (res.win) {
      audio.win();
      victoryShot();
      const prev = progress.stars[level.id] ?? 0;
      if (res.stars > prev) { progress.stars[level.id] = res.stars; saveProgress(progress); }
    } else audio.lose();
    const idx = LEVELS.indexOf(level);
    hud.showResult(res, idx >= 0 && idx < LEVELS.length - 1);
    syncToggles();
  }

  function toggleDemo() {
    demo = mode === 'title' ? true : !demo; // на заставке D всегда начинает показ
    hud.setDemo(demo);
    hud.toast(demo ? 'Режим показа: готовые раскладки, [ ] — соседний уровень' : 'Режим показа выключен', 2200);
    if (demo && mode === 'title') startLevel(LEVEL_BY_ID[2]);
    else if (demo && mode === 'play' && !level.sandbox && st.used === 0) startLevel(level);
  }
  function jumpLevel(step) {
    const idx = Math.max(0, LEVELS.indexOf(level));
    startLevel(LEVELS[(idx + step + LEVELS.length) % LEVELS.length]);
  }
  function nextLevel() {
    const idx = LEVELS.indexOf(level);
    if (idx >= 0 && idx < LEVELS.length - 1) startLevel(LEVELS[idx + 1]);
  }

  // --- правка раскладки
  function editable() {
    if (phase === 'running') { hud.toast('Во время волны модули не трогаем. R — заново.'); return false; }
    if (phase === 'done') restart();
    return true;
  }
  function rotate(step) {
    if (st.selected && !editable()) return;
    st.rotate(step);
    audio.tick();
    layoutChanged();
  }
  function setStrength(n) {
    const sel = st.selected ? st.find(st.selected) : null;
    if (sel && !editable()) return;
    if (sel && !st.setStrength(n)) { hud.toast('Не хватает бюджета силы'); return; }
    if (!sel) st.setStrength(n);
    audio.tick();
    layoutChanged();
  }
  function setKind(k) {
    if (!st.allowE) return;
    if (st.draft.kind !== k) st.toggleKind();
    hud.toast(k === 'E' ? 'Электрический модуль: F = q·E, сила вдоль поля' : 'Магнитный модуль: F = q·v×B, сила поперёк поля и скорости');
    layoutChanged();
  }
  function toggleKind() {
    if (!st.allowE) { hud.toast('Электрические модули появятся на уровне 6'); return; }
    setKind(st.draft.kind === 'E' ? 'B' : 'E');
  }
  /** Знак без эффектов: при перезапуске и в конце волны. */
  function setSignQuiet(v) {
    sign = v;
    if (wave) wave.sign = v;
    hud.setSign(v);
    particleView.setSign(v);
  }
  /** Рычаг «Знак силы»: F = q·(E + v×B) ↔ q·(E − v×B) для всех частиц сразу. */
  function flipSign() {
    if (!level.lever) { hud.toast('Рычаг «Знак силы» появится на уровне 7'); return; }
    if (leverCd > 0) { hud.toast('Рычаг перезаряжается'); return; }
    sign = -sign;
    if (wave && phase === 'running') wave.flip(); else if (wave) wave.sign = sign;
    leverCd = LEVER_COOLDOWN;
    hud.setSign(sign);
    hud.flipFlash(sign);
    particleView.setSign(sign);
    shock.fire(planet.group.position, sign);
    audio.flip();
    hud.toast(sign < 0 ? 'Закон перевёрнут: F = q·(E − v×B). Закрутка сменилась на обратную' : 'Закон снова обычный: F = q·(E + v×B)', 2600);
    previewKey = '';
    updateGhost();
    hud.setBudget(st, sign);
  }
  function togglePredict() {
    showPredict = !showPredict;
    previewKey = '';
    updateGhost();
    syncToggles();
  }
  function toggleSlow() { slow = !slow; syncToggles(); }
  function toggleLines() {
    showLines = !showLines;
    fieldLines.group.visible = showLines;
    if (showLines) fieldLines.rebuild(field, currentModules(), planetDef.R, planetDef.patches);
    syncToggles();
  }
  function toggleMute() { menus.setMuteLabels(audio.toggleMute()); }
  function syncToggles() { hud.setToggles({ predict: showPredict, slow, lines: showLines, running: phase === 'running' }); }

  /** Призрак модуля под курсором и живой прогноз траекторий для него. */
  function updateGhost() {
    if (mode !== 'play') { moduleView.setGhost(null); predictView.show(null); return; }
    const canGhost = hoverSlot && phase !== 'running' && st.canPlace(1);
    let ghost = null;
    if (canGhost) {
      ghost = { ...st.draft, kind: st.allowE ? st.draft.kind : 'B', slot: hoverSlot, strength: Math.min(st.draft.strength, level.budget.strength - st.strengthUsed) };
      moduleView.setGhost(ghost, SLOT_BY_ID[hoverSlot].pos);
    } else moduleView.setGhost(null);
    // прогноз: при наведении на слот или модуль, либо если включён F
    const wantPreview = phase !== 'running' && (ghost || hoverModule || showPredict);
    const layout = ghost ? [...st.layout, ghost] : st.layout;
    const key = wantPreview ? JSON.stringify(layout) + sign : 'none';
    if (key === previewKey) return;
    previewKey = key;
    if (!wantPreview) { predictView.show(null); return; }
    const f = ghost ? buildField(planetDef, modulesFromLayout(layout), FIELD_UNITS) : field;
    predictView.show(computePrediction(level, f, sign, planetDef));
  }

  // --- лаборатория
  function openLab(i) {
    labUid = sim.uid[i]; labIdx = i;
    lab.show();
    lab.update(measure(sim, i, wave.field, sign), sign);
  }
  function closeLab() { labUid = 0; labIdx = -1; lab.hide(); labView.show(null); }
  function updateLab() {
    if (!labUid) return;
    if (labIdx < 0 || !sim.alive[labIdx] || sim.uid[labIdx] !== labUid) {
      if (labIdx >= 0) lab.update(null, sign, 'Частица долетела. Кликни по другой частице.');
      labIdx = -1;
      labView.show(null);
      return;
    }
    const m = measure(sim, labIdx, wave.field, sign);
    lab.update(m, sign);
    labView.show(m, camera);
  }
  function pickParticle(cx, cy) {
    if (!wave) return -1;
    const r = renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector3();
    let best = -1, bd = 18 * 18;
    for (let i = 0; i < sim.capacity; i++) {
      if (!sim.alive[i]) continue;
      const o = i * 3;
      v.set(sim.pos[o], sim.pos[o + 1], sim.pos[o + 2]).project(camera);
      if (v.z > 1) continue;
      const sx = r.left + ((v.x + 1) / 2) * r.width, sy = r.top + ((1 - v.y) / 2) * r.height;
      const d = (sx - cx) ** 2 + (sy - cy) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  // --- камера
  const PRESETS = {
    side: { pos: [-2.4, 1.4, 12.5], target: [-2.6, 0.1, 0] },
    sun: { pos: [-9, 2.6, 2.2], target: [0, 0.4, 0] },
    pole: { pos: [-1.2, 11, 1.2], target: [-1.2, 0, 0] },
  };
  const presetOrder = ['side', 'sun', 'pole'];
  let presetIdx = 0;
  let fly = null;
  function flyTo(name, dur, arc = 0) {
    const p = PRESETS[name];
    presetIdx = presetOrder.indexOf(name);
    flyToPos(p.pos, p.target, dur, arc);
  }
  function flyToPos(pos, target, dur = demo ? 0.55 : 0.9, arc = 0) {
    controls.autoRotate = false;
    fly = { t: 0, dur, arc, from: camera.position.clone(), fromT: controls.target.clone(), to: new THREE.Vector3(...pos), toT: new THREE.Vector3(...target) };
  }
  /** Кадр победы: камера уходит к овалу, где горит сияние, и медленно облетает планету. */
  function victoryShot() {
    const g = level.goal;
    const ax = new THREE.Vector3(...field.axis);
    const pole = (g.type === 'aurora' && g.pole === 'south') ? -1 : 1;
    const auroraGoal = (g.type === 'aurora' || g.type === 'split') && planetDef.B0 > 0;
    if (auroraGoal && !(g.pole === 'both' || g.type === 'split')) {
      const a = ax.clone().multiplyScalar(pole);
      const side = new THREE.Vector3(-0.6, 0, 0.8).addScaledVector(a, -new THREE.Vector3(-0.6, 0, 0.8).dot(a)).normalize();
      // сверху-сбоку на овал; сдвиг вверх опускает планету в кадре ниже карточки результата
      const lift = new THREE.Vector3(0, 1.4, 0);
      const pos = a.clone().multiplyScalar(5.2).addScaledVector(side, 3.2).add(lift);
      const tgt = a.clone().multiplyScalar(0.8).add(lift);
      flyToPos(pos.toArray(), tgt.toArray(), 1.8, 0.6);
    } else {
      flyToPos([-5.5, 2.2, 8.5], [-0.6, 0, 0], 1.8, 0.8);
    }
    fly.after = () => { controls.autoRotate = true; };
  }

  // --- ввод
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let downAt = null;
  function pick(ev) {
    if (mode !== 'play') return;
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(moduleView.pickables(), false);
    const prevS = hoverSlot, prevM = hoverModule;
    hoverSlot = null; hoverModule = null;
    const kind = st.allowE ? st.draft.kind : 'B';
    for (const hh of hits) {
      const slot = hh.object.userData.slot;
      if (!slot) continue;
      // в слоте может стоять модуль нужного вида — тогда это он; если там только модуль
      // другого вида, а на уровне есть оба вида, слот остаётся местом для нового модуля
      if (st.at(slot, kind)) hoverModule = keyOf(slot, kind);
      else if (st.occupied(slot) && !st.allowE) hoverModule = keyOf(slot, 'B');
      else if (st.occupied(slot) && !st.canPlace(1)) hoverModule = keyOf(slot, kind === 'E' ? 'B' : 'E');
      else hoverSlot = slot;
      break;
    }
    if (prevS !== hoverSlot) moduleView.setHover(hoverSlot);
    renderer.domElement.style.cursor = hoverSlot || hoverModule ? 'pointer' : '';
    if (prevS !== hoverSlot || prevM !== hoverModule) updateGhost();
  }
  const canvas = renderer.domElement;
  canvas.addEventListener('pointermove', (e) => pick(e));
  canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY, e.button]; if (mode === 'play') controls.autoRotate = false; });
  canvas.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) { downAt = null; return; }
    const button = downAt[2];
    downAt = null;
    if (mode !== 'play') return;
    pick(e);
    if (button === 0) {
      if (phase === 'running' || (phase === 'done' && !hoverSlot && !hoverModule)) {
        const i = pickParticle(e.clientX, e.clientY);
        if (i >= 0) { openLab(i); audio.tick(); return; }
      }
      if (hoverModule) {
        const m = st.find(hoverModule);
        st.selected = hoverModule; st.draft.axis = m.axis; st.draft.strength = m.strength;
        layoutChanged();
      } else if (hoverSlot) {
        if (!editable()) return;
        if (!st.canPlace(1)) { hud.toast(`Бюджет: не больше ${level.budget.modules} мод. и силы ${level.budget.strength}`); return; }
        st.place(hoverSlot);
        audio.place();
        hoverModule = st.selected; hoverSlot = null;
        moduleView.setHover(null);
        layoutChanged();
      } else if (st.selected) { st.selected = null; layoutChanged(); }
    } else if (button === 2 && (hoverModule || (hoverSlot && st.occupied(hoverSlot)))) {
      if (!editable()) return;
      let key = hoverModule;
      if (!key) { const m = st.layout.find((x) => x.slot === hoverSlot); key = keyOf(m.slot, m.kind ?? 'B'); }
      st.remove(key);
      audio.remove();
      hoverModule = null;
      layoutChanged();
    }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    if (mode !== 'play' || !(hoverModule || hoverSlot)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (hoverModule) {
      if (!editable()) return;
      st.selected = hoverModule;
    }
    st.rotate(e.deltaY > 0 ? 1 : -1);
    audio.tick();
    layoutChanged();
  }, { capture: true, passive: false });

  const startAudio = () => audio.start();
  window.addEventListener('pointerdown', startAudio);
  window.addEventListener('keydown', startAudio);

  window.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    const k = e.code;
    if (k === 'KeyM') { toggleMute(); return; }
    if (k === 'Backquote') { quality.toggleOverlay(); return; }
    if (k === 'Escape') {
      if (lab.open) closeLab();
      else if (menus.creditsOpen) mode === 'play' ? menus.showPause() : menus.showTitle();
      else if (menus.dossierOpen) mode === 'play' ? menus.hideAll() : showTitle();
      else if (menus.pauseOpen) menus.hideAll();
      else if (mode === 'play' && menus.anyOpen) menus.showPause();
      else if (mode === 'play') openPause();
      return;
    }
    if (k === 'KeyI' && mode === 'play') { openDossier(); return; }
    if (k === 'KeyD' && !e.ctrlKey && !e.metaKey) { toggleDemo(); return; }
    if (mode !== 'play' || menus.anyOpen) return;
    if (k === 'Space') { e.preventDefault(); startWave(); }
    else if (k === 'KeyF') togglePredict();
    else if (k === 'KeyP') toggleSlow();
    else if (k === 'KeyT') toggleLines();
    else if (k === 'KeyR') { if (e.shiftKey) st.clear(); restart(); }
    else if (k === 'KeyG') toggleKind();
    else if (k === 'KeyL') flipSign();
    else if (k === 'BracketRight' && demo) jumpLevel(1);
    else if (k === 'BracketLeft' && demo) jumpLevel(-1);
    else if (k === 'KeyQ') rotate(-1);
    else if (k === 'KeyE') rotate(1);
    else if (k === 'Digit1' || k === 'Digit2' || k === 'Digit3') setStrength(+k.slice(-1));
    else if (k === 'KeyC') flyTo(presetOrder[(presetIdx + 1) % presetOrder.length]);
    else if ((k === 'Delete' || k === 'Backspace') && st.selected) { if (editable()) { st.remove(st.selected); audio.remove(); layoutChanged(); } }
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
  const qParam = params.get('q');
  const quality = createQuality({
    renderer, post, particles: particleView, onResize: resize, root: ui,
    forced: qParam != null && /^[012]$/.test(qParam) ? +qParam : null,
    overlay: params.has('fps'),
  });

  // --- цикл
  const timer = new THREE.Timer();
  timer.connect(document);
  let t = 0, uiTimer = 0;
  function frame(ts) {
    timer.update(ts);
    quality.tick();
    const dt = Math.min(timer.getDelta(), 0.1);
    t += dt;
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / (fly.dur ?? (demo ? 0.55 : 0.9)));
      const k = fly.t * fly.t * (3 - 2 * fly.t);
      camera.position.lerpVectors(fly.from, fly.to, k);
      if (fly.arc) camera.position.y += Math.sin(Math.PI * k) * fly.arc;
      controls.target.lerpVectors(fly.fromT, fly.toT, k);
      if (fly.t >= 1) { const after = fly.after; fly = null; after && after(); }
    }
    controls.update();
    sky.follow(camera);

    const paused = mode === 'play' && menus.anyOpen;
    let sampled = false;
    if (phase === 'running' && wave && !paused) {
      const scale = lab.open ? 0.12 : slow ? 0.2 : 1;
      acc += dt * scale;
      let n = 0;
      while (acc >= PHYS_DT && n < 6) {
        wave.step(); acc -= PHYS_DT; n++; simSteps++;
        if (simSteps % 2 === 0) sampled = true;
      }
      if (n === 6) acc = 0;
      announceStorm();
      if (wave.finished) finishWave();
    }
    particleView.update(sim, sampled);
    updateLab();

    planet.update(t, dt);
    sun.update(t, dt);
    moduleView.update(t);
    satellites.update(t, dt);
    gate.update(t, dt);
    shock.update(dt);
    if (leverCd > 0) { leverCd = Math.max(0, leverCd - dt); hud.setLeverCooldown(leverCd / LEVER_COOLDOWN); }
    const scaleE = wave ? (wave.score.totalEnergy / Math.max(1, wave.schedule.length)) * 2.5 : 50;
    aurora.update(t, dt, scaleE);
    audio.update(phase === 'running' && mode === 'play' && !paused ? sim.count : 0, slow || lab.open);

    uiTimer -= dt;
    if (uiTimer <= 0 && wave && mode === 'play') {
      uiTimer = 0.1;
      hud.setProgress(wave.score, sim.count);
      const g = level.goal;
      if (!level.sandbox && (g.type === 'aurora' || g.type === 'split') && !auroraLit && evaluate(level, wave.score, st.layout, false).value >= g.target) {
        auroraLit = true;
        audio.aurora();
      }
      if (g.type === 'shield' && g.protect === 'atmosphere') {
        planet.setAtmosphere(1 - Math.min(1, wave.score.protected / wave.score.totalEnergy / (g.target * 2)));
      }
    }
    post.render();
    requestAnimationFrame(frame);
  }

  /** Уровень 10: предупреждения о буре. */
  function announceStorm() {
    if (mode !== 'play') return;
    level.wave.groups.forEach((g, gi) => {
      if (!g.storm) return;
      const t0 = g.delay ?? 0;
      if (wave.time >= t0 - 3 && !announced.has(`${gi}a`)) {
        announced.add(`${gi}a`);
        hud.toast(sign > 0 ? 'Буря через 3 секунды! Тот же поток при том же законе ударит в планету. Жми L' : 'Буря через 3 секунды. Закон уже перевёрнут', 3000);
      }
      if (wave.time >= t0 && !announced.has(`${gi}b`)) { announced.add(`${gi}b`); hud.toast('Буря пошла', 1500); }
    });
  }

  // отладка и автотесты в браузере
  window.__aurora = {
    screenOf(id) { const v = new THREE.Vector3(...SLOT_BY_ID[id].pos).project(camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; },
    particleScreen() {
      let best = null, bd = Infinity;
      for (let i = 0; i < sim.capacity; i++) if (sim.alive[i]) { const o = i * 3; const v = new THREE.Vector3(sim.pos[o], sim.pos[o + 1], sim.pos[o + 2]).project(camera); const d = v.x * v.x + v.y * v.y; if (d < bd) { bd = d; best = [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; } }
      return best;
    },
    advance(sec) { for (let k = 0; k < sec / PHYS_DT && wave && !wave.finished; k++) { wave.step(); particleView.update(sim, k % 2 === 0); } },
    cam(p, tg) { fly = null; camera.position.set(...p); controls.target.set(...tg); },
    place(list) { placeList(list); layoutChanged(); },
    flipSign, toggleKind, get sign() { return sign; }, get quality() { return quality.level; }, get fps() { return quality.fps; }, get demo() { return demo; }, toggleDemo,
    startLevel: (id) => startLevel(id === 'sandbox' ? SANDBOX : LEVEL_BY_ID[id]),
    get audioState() { return audio.state; },
    get phase() { return phase; }, get st() { return st; }, get wave() { return wave; }, get mode() { return mode; },
    startWave, restart, layoutChanged, togglePredict, toggleLines, flyTo, showTitle,
  };

  hud.setDemo(demo);
  if (params.has('sandbox')) startLevel(SANDBOX);
  else if (LEVEL_BY_ID[+params.get('level')]) startLevel(LEVEL_BY_ID[+params.get('level')]);
  else showTitle();
  requestAnimationFrame(frame);
}

boot();
