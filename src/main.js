// Точка входа: сцена, цикл, ввод. Физика — src/physics, правила — src/game, картинка — src/render.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './ui/style.css';
import { LEVELS, LEVEL_BY_ID, SANDBOX } from './game/levels.js';
import { PLANETS } from './game/planets.js';
import { WaveRun, evaluate, PHYS_DT, FIELD_UNITS, OVAL_LAT, emptyScore, selectorValues, partValues, levelColliders } from './game/wave.js';
import { LevelState, loadProgress, saveProgress, keyOf } from './game/state.js';
import { SLOT_BY_ID, modulesFromLayout, slotNear, slotShift } from './game/slots.js';
import { TUNING } from './game/config.js';
import { measure } from './game/lab.js';
import { buildField, magLatitude } from './physics/fields.js';
import { renderPlanetThumbs } from './render/thumbs.js';
import { ParticleSim, SPECIES } from './physics/sim.js';
import { createPlanet } from './render/planet.js';
import { createSun } from './render/sun.js';
import { createSky } from './render/sky.js';
import { createParticleView } from './render/particles.js';
import { createAurora } from './render/aurora.js';
import { createFieldLines } from './render/fieldlines.js';
import { createModuleView } from './render/modules.js';
import { computePrediction, createPredictionView } from './render/predict.js';
import { createTraces } from './render/traces.js';
import { createBeams } from './render/beams.js';
import { STORM_LEVEL, STORM, stormWave, stormLevel, stormDamage, stormPoints, stormBeams, stormWhy } from './game/storm.js';
import { createSatellites } from './render/satellites.js';
import { createLabView } from './render/labview.js';
import { createPost } from './render/post.js';
import { createGate } from './render/gate.js';
import { createShockwave } from './render/shockwave.js';
import { createQuality } from './render/quality.js';
import { loadModels, addModelLighting, getModel } from './render/models.js';
import { createHud, winTitle, effectText } from './ui/hud.js';
import { createCockpit } from './render/cockpit.js';
import { AXES } from './physics/fields.js';
import { createMenus } from './ui/menu.js';
import { runIntro, initCursor } from './ui/fx.js';
import { loadFonts } from './ui/fonts.js';
import { createCoach } from './ui/coach.js';
import { adviseAim, explainLoss } from './game/advisor.js';
import { BRIEFINGS, SCRIPT } from './game/briefings.js';
import { createLabPanel } from './ui/lab.js';
import { createAudio } from './audio/audio.js';

const SUN_POS = new THREE.Vector3(-20, 0, 0);
const LEVER_COOLDOWN = 2.5; // секунд между переворотами закона

function hasWebGL2() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

function boot() {
  if (!hasWebGL2()) {
    document.body.innerHTML = '<div class="nowebgl"><div>Браузер не поддерживает WebGL2, без него «Aurora» не запустится.<br>Откройте игру в свежем Chrome или Edge и проверьте, что аппаратное ускорение включено (Настройки → Система).</div></div>';
    return;
  }
  const SHIP_MIN = 5.4, SHIP_PITCH = -0.1; // корабль не подлетает ближе внешней оболочки слотов
  let shipHinted = false;
  const app = document.getElementById('app');
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  app.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.05, 1000);
  const cockpit = createCockpit(scene);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = SHIP_MIN;
  controls.maxDistance = 45;
  controls.enablePan = false; // правая кнопка — оглядеться в кабине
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
  const traces = createTraces(); // прошлая попытка: настоящие пути частиц
  scene.add(traces.group);
  const beams = createBeams(); // шторм: откуда пойдёт волна
  scene.add(beams.group);
  const satellites = createSatellites();
  scene.add(satellites.group);
  const labView = createLabView();
  scene.add(labView.group);
  const gate = createGate();
  scene.add(gate.group);
  const shock = createShockwave();
  scene.add(shock.group);
  addModelLighting(renderer, scene, SUN_POS);
  let station = null; // станция «Aurora» на заставке

  const progress = loadProgress();
  const ui = document.getElementById('ui');
  const audio = createAudio();

  // --- состояние
  let mode = 'title'; // title — заставка с роликом, play — игра
  let level = null, st = null, planetDef = null, planet = null, aurora = null;
  let wave = null, field = null, phase = 'edit';
  let showPredict = false, slow = false, showLines = false, sign = 1;
  let peeked = false; // на этой миссии уже видели прогноз траекторий
  let demoLayout = false; // на поле готовая раскладка из режима показа: результат в прогресс не идёт
  let lastTraces = null, showCompare = true; // пути частиц последней волны на этой миссии
  let storm = null; // состояние «Солнечного шторма», когда он открыт
  let lastWin = false; // последняя волна выиграна: только тогда Enter ведёт к следующей миссии
  let hoverSlot = null, hoverModule = null, previewKey = '';
  let acc = 0, simSteps = 0, auroraLit = false;
  let labUid = 0, labIdx = -1;
  const UNDO_MAX = 40;
  let undoStack = []; // снимки раскладки для отмены (Z)
  let leverCd = 0, announced = new Set(), flipTimes = [], commsIdx = 0, waveNotes = new Set();
  let returnTo = null; // куда вернуться из помощи, досье, настроек
  const params = new URLSearchParams(location.search);
  // крупный интерфейс для проектора: настройка или ?ui=150
  const uiParam = params.get('ui');
  let uiScale = uiParam && /^(100|125|150)$/.test(uiParam) ? +uiParam / 100 : (progress.uiScale ?? 1);
  let uiFit = 1; // во сколько раз интерфейс может вырасти на этом экране (раскладка 1280×720 должна поместиться)
  let demo = params.has('demo');

  const hud = createHud(ui, {
    click: () => audio.click(),
    wave: () => startWave(),
    predict: () => togglePredict(),
    slow: () => toggleSlow(),
    lines: () => toggleLines(),
    compare: () => toggleCompare(),
    lever: () => flipSign(),
    kind: (k) => setKind(k),
    restart: () => restart(),
    next: () => nextLevel(),
    levels: () => openLevels(),
    pause: () => openPause(),
    dossier: () => openDossier(),
    help: () => openHelp(),
    rotL: () => rotate(-1),
    rotR: () => rotate(1),
    strength: (n) => setStrength(n),
    camera: (name) => flyTo(name),
  });
  const menus = createMenus(ui, {
    click: () => audio.click(),
    levels: () => openLevels(),
    continue: () => startLevel(nextOpenLevel()),
    sandbox: () => startLevel(SANDBOX, { brief: false }),
    storm: () => startLevel(STORM_LEVEL, { brief: false }),
    brief: (id) => startLevel(LEVEL_BY_ID[id]),
    go: () => beginMission(),
    briefAgain: () => showBriefing(),
    title: () => showTitle(),
    resume: () => { menus.hideAll(); hud.setVisible(true); },
    restart: () => { menus.hideAll(); restart(); },
    dossier: () => openDossier(),
    closeDossier: () => goBack(),
    help: () => openHelp(),
    closeHelp: () => goBack(),
    settings: () => { returnTo = backFn(); menus.showSettings(); menus.setQuality(quality.forced); menus.setUiScale(uiScale, uiFit); },
    closeSettings: () => goBack(),
    quality: (q) => { quality.setForced(q); progress.quality = q; saveProgress(progress); menus.setQuality(q); },
    uiScale: (z) => { uiScale = z; progress.uiScale = z; saveProgress(progress); resize(); },
    unlockAll: () => { progress.unlockAll = true; saveProgress(progress); hud.toast('Все миссии открыты'); },
    reset: () => { progress.stars = {}; progress.sci = {}; progress.unlockAll = false; progress.seen = {}; saveProgress(progress); },
    mute: () => toggleMute(),
    credits: () => { returnTo = backFn(); menus.showCredits(); },
    closeCredits: () => goBack(),
  });
  const coach = createCoach(ui, {
    onSkip: () => { progress.seen = { ...(progress.seen ?? {}), tutorial: true }; saveProgress(progress); },
    avoid: () => ui.querySelectorAll('.hud-mission, .hud-goal, .hud-tool, .dock, .hud-side, .hud-center .formula'),
    avoidScreen: () => {
      // планета на экране: проекция центра и радиуса
      if (!planet) return [];
      const c = planet.group.position.clone().project(camera);
      const e = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(planetDef.R).add(planet.group.position).project(camera);
      const cx = ((c.x + 1) / 2) * innerWidth, cy = ((1 - c.y) / 2) * innerHeight;
      const rr = Math.hypot((e.x - c.x) / 2 * innerWidth, (e.y - c.y) / 2 * innerHeight);
      return [[cx - rr, cy - rr, cx + rr, cy + rr]];
    },
  });
  // Обучение миссии 1 проверяет раскладку настоящей физикой: «Пускай волну» — только когда прогноз проходит цель.
  // Перебор вариантов растянут на кадры (генератор adviseAim), чтобы не было подвисаний.
  const aim = { key: '', gen: null, wait: 0, ready: null, adv: null };
  // Совет: сначала физика (почему так), клавиша — только если игрок затрудняется: через 7 с или после двух правок без прогресса.
  const KEY_DELAY = 7000;
  function showAdvice() {
    const v = aim.adv;
    if (!v) return;
    v.shown = v.edits >= 2 || performance.now() - v.t0 > KEY_DELAY;
    coach.tip(`${v.why}<span class="c-key ${v.shown ? '' : 'later'}">${v.shown ? v.key : 'Подумай сам — если не выйдет, через пару секунд подскажу клавишу.'}</span>`);
  }
  function updateAimAdvice(dt) {
    const step = coach.step;
    if (mode !== 'play' || (step !== 'aim' && step !== 'wave') || phase === 'running') { aim.gen = null; return; }
    const key = JSON.stringify(st.layout) + sign;
    if (key !== aim.key) { aim.key = key; aim.wait = 0.15; aim.gen = null; if (step === 'aim' && !aim.adv) coach.tip(st.used ? 'Считаю прогноз…' : ''); }
    if (aim.wait > 0) { aim.wait -= dt; if (aim.wait <= 0 && st.used) aim.gen = adviseAim(level, st.layout, Math.max(0, st.layout.findIndex((m) => keyOf(m.slot, m.kind ?? 'B') === st.selected)), { sign }); return; }
    if (!aim.gen) { if (aim.adv && !aim.adv.shown && step === 'aim' && performance.now() - aim.adv.t0 > KEY_DELAY) showAdvice(); return; }
    // несколько пробных прогонов за кадр, но не дольше ~14 мс
    const t0 = performance.now();
    let r;
    do {
      r = aim.gen.next();
      if (r.value?.stage === 'full' && !r.value.ready) { aim.ready = null; if (coach.step === 'wave') { coach.goto('aim'); aim.adv = null; } if (!aim.adv) coach.tip('Прогноз ниже цели — подбираю подсказку…'); }
    } while (!r.done && performance.now() - t0 < 14);
    if (!r.done) return;
    aim.gen = null;
    const a = r.value;
    if (a.ready) {
      aim.ready = a.value;
      aim.adv = null;
      if (step === 'aim') coach.event('ready');
    } else {
      aim.ready = null;
      if (step === 'wave') coach.goto('aim');
      // тот же совет, что и раньше, — правка не помогла; новый совет — игрок продвинулся, снова сначала «почему»
      if (aim.adv?.sig === a.key) { aim.adv.edits++; aim.adv.why = a.why; }
      else aim.adv = { sig: a.key, why: a.why, key: a.key, t0: performance.now(), edits: 0, shown: false };
      showAdvice();
    }
  }

  // Первая миссия с обучением: лишние кнопки, камеры и шкала времени спрятаны, чужие слоты приглушены,
  // пока игрок ставит первый модуль. Всё возвращается, когда обучение закончено или пропущено.
  let liteOn = false, liteFocus = null;
  function syncLite() {
    const step = coach.step;
    const on = mode === 'play' && level?.id === 1 && !!step && ['hover', 'place', 'aim', 'wave', 'watch'].includes(step);
    const focus = on && (step === 'hover' || step === 'place') ? 's60_0' : null;
    if (on !== liteOn) { liteOn = on; ui.classList.toggle('lite', on); }
    if (focus !== liteFocus) { liteFocus = focus; moduleView.setSlotsFocus(focus); }
  }

  /** Какой экран показать после помощи, досье, настроек. */
  function backFn() {
    if (mode !== 'play') return () => showTitle();
    if (menus.is('brief')) return () => showBriefing();
    if (menus.is('pause')) return () => menus.showPause(level);
    return () => menus.hideAll();
  }
  function showBriefing() { hud.setVisible(false); menus.showBriefing(level, LEVELS.length); }
  function goBack() { const f = returnTo ?? backFn(); returnTo = null; f(); }
  function openHelp() { returnTo = backFn(); menus.showHelp(); }
  function unlocked(id) { return demo || progress.unlockAll || id === 1 || (progress.stars[id - 1] ?? 0) > 0 || (progress.stars[id] ?? 0) > 0; }
  function nextOpenLevel() {
    const open = LEVELS.filter((l) => unlocked(l.id));
    return open.find((l) => !progress.stars[l.id]) ?? open[open.length - 1];
  }
  menus.setMuteLabels(audio.muted);
  const lab = createLabPanel(ui, () => closeLab(), () => startFollow());

  // --- уровни
  function loadLevel(lv) {
    peeked = false;
    undoStack = [];
    demoLayout = false;
    lastWin = false;
    storm = null;
    beams.show(null);
    lastTraces = null;
    traces.cancel();
    traces.show(null);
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
    particleView.setStormGroups(lv.wave.groups.map((g) => !!g.storm));
    hud.setLevel(lv);
    closeLab();
    restart();
  }

  function startLevel(lv, { brief = true } = {}) {
    toggleClean(false);
    mode = 'play';
    applyViewOffset();
    controls.autoRotate = false;
    menus.hideAll();
    coach.stop();
    hud.setVisible(true);
    moduleView.setSlotsVisible(true);
    loadLevel(lv);
    if (demo && !lv.sandbox && !lv.storm) {
      // режим показа: готовая раскладка уровня, можно сразу пускать волну
      placeList(lv.demo ?? lv.solution);
      demoLayout = true;
      st.selected = null;
      layoutChanged();
    }
    // облёт при старте уровня: камера заходит издалека, со стороны Солнца
    camera.position.set(-16, 7, 20);
    controls.target.set(-4, 0, 0);
    flyTo('side', demo ? 0.8 : 2.4, 2.5);
    if (brief && !demo && !lv.sandbox && !lv.storm) showBriefing();
    else if (lv.storm) introCut(() => hud.comms('Солнечный шторм. Красный пунктир — поток, который пробьёт атмосферу: поставь модуль на его пути. Пробел — начать', 5200));
    else if (demo && !lv.sandbox) introCut(() => hud.toast(`Миссия ${lv.id}: ${lv.name} · раскладка готова, Пробел — волна`, 2600));
    else hud.toast(lv.sandbox ? 'Песочница: ставь модули и запускай волну' : `Миссия ${lv.id}: ${lv.name}${demo ? ' · раскладка готова, Пробел — волна' : ''}`, 2600);
    try { history.replaceState(null, '', lv.storm ? '?storm' : lv.sandbox ? '?sandbox' : `?level=${lv.id}`); } catch { /* file:// */ }
  }

  /** Брифинг прочитан: в бой. Обучающие подсказки — один раз. */
  function beginMission() {
    menus.hideAll();
    hud.setVisible(true);
    introCut(beginCoach);
  }
  function beginCoach() {
    if (mode !== 'play') return;
    const seen = progress.seen ?? (progress.seen = {});
    const slotAt = (id, r = 30) => () => { const v = new THREE.Vector3(...SLOT_BY_ID[id].pos).project(camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight, r]; };
    const rectAt = (name, under) => () => { const r = hud.rectOf(name); return r ? [r.left + r.width / 2, under ? r.bottom - 8 : r.top + r.height / 2, under ? r.height / 2 + 10 : Math.min(70, Math.max(r.width, r.height) / 2 + 6)] : null; };
    if (level.id === 1 && !seen.tutorial) {
      coach.start([
        { id: 'hover', until: 'hover', anchor: slotAt('s60_0'), text: 'Наведи курсор на <b>светящийся слот</b> над планетой.' },
        { id: 'place', until: 'place', anchor: slotAt('s60_0'), text: '<b>Клик</b> — поставить модуль.' },
        { id: 'aim', until: 'ready', anchor: slotAt('s60_0'), text: 'Крути поле <kbd>Q</kbd> <kbd>E</kbd>, пока пунктир не попадёт в <b style="color:var(--a1)">зелёное кольцо</b>.' },
        { id: 'wave', until: 'wave', anchor: rectAt('wave'), below: true, text: () => `<b>Есть!</b> Прогноз ≈${Math.round((aim.ready ?? 0) * 100)}%, цель ${Math.round(level.goal.target * 100)}%. <kbd>Пробел</kbd> — волна.` },
        { id: 'watch', until: 'end', anchor: null, text: 'Поле гнёт протоны к полюсу — это сила Лоренца.' },
      ]);
    } else if (level.id === 6 && !seen.e) {
      seen.e = true;
      coach.start([{ id: 'e', manual: true, until: 'wave', anchor: rectAt('kind'), text: 'Новый модуль — <b style="color:var(--gold)">электрический</b>. Переключай вид кнопками здесь или клавишей <kbd>G</kbd>. B и E можно поставить в один слот.' }], 'Новое');
    } else if (level.id === 7 && !seen.lever) {
      seen.lever = true;
      coach.start([{ id: 'l', manual: true, until: 'wave', anchor: rectAt('lever'), below: true, text: 'Рычаг закона <kbd>L</kbd> меняет знак v×B. Включи прогноз <kbd>F</kbd> и дёрни рычаг — пунктир закрутится в другую сторону.' }], 'Новое');
    } else if (level.id === 10 && !seen.storm) {
      seen.storm = true;
      coach.start([{ id: 's', manual: true, until: 'wave', anchor: rectAt('timeline', true), under: true, text: 'Шкала времени волны: <b style="color:#ffa060">оранжевое</b> — волна 1, <b style="color:#ff6080">красное</b> — буря. Рычаг <kbd>L</kbd> нужно дёрнуть между ними, когда волна 1 уже у планеты.' }], 'Буря');
    }
    saveProgress(progress);
  }

  function showTitle() {
    stopFollow(false);
    setBort(false);
    toggleClean(false);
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
    applyViewOffset();
    coach.stop();
    const total = LEVELS.length;
    const stars = LEVELS.reduce((a, l) => a + (progress.stars[l.id] ?? 0), 0);
    menus.showTitle({ next: nextOpenLevel(), done: LEVELS.filter((l) => progress.stars[l.id]).length, total, stars, maxStars: total * 3 });
    try { history.replaceState(null, '', location.pathname + (demo ? '?demo' : '')); } catch { /* file:// */ }
    startWave();
  }

  function openLevels() {
    coach.stop();
    menus.showMap({ list: LEVELS, stars: progress.stars, sci: progress.sci ?? {}, unlocked, focus: mode === 'play' && !level.sandbox && !level.storm ? level.id : nextOpenLevel().id });
  }
  function openPause() { if (mode === 'play') menus.showPause(level); }
  function openDossier() { returnTo = backFn(); menus.showDossier(planetDef.key); }

  function currentModules() { return modulesFromLayout(st.layout); }
  function placeList(list) {
    for (const m of list) {
      st.draft.axis = m.axis; st.draft.strength = m.strength; st.draft.kind = m.kind ?? 'B';
      st.place(m.slot);
    }
    st.draft.kind = 'B';
  }

  function layoutChanged() {
    if (st.used === 0) demoLayout = false; // поле очищено — дальше решение своё
    field = buildField(planetDef, currentModules(), FIELD_UNITS);
    if (storm && wave) wave.setLayout(st.layout); // шторм: новое поле действует сразу
    moduleView.setLayout(st.layout, st.selected, (id) => SLOT_BY_ID[id].pos);
    if (showLines) fieldLines.rebuild(field, currentModules(), planetDef.R, planetDef.patches);
    hud.setBudget(st, sign);
    previewKey = '';
    updateGhost();
  }

  function restart() {
    cancelCine();
    stopFollow(true);
    audio.mood('calm');
    if (mode === 'play') controls.autoRotate = false;
    phase = 'edit';
    moduleView.setSlotsDim(false);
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
    traces.show(mode === 'play' && showCompare ? lastTraces : null);
    layoutChanged();
    hud.setProgress(emptyScore(level), 0);
    flipTimes = [];
    hud.setTime(0, flipTimes);
    hud.hideAlert();
    hud.setLeverPulse(false);
    if (level.storm) stormReset();
    syncToggles();
  }

  // --- Солнечный шторм: волна за волной, урон атмосфере, очки за сияние, энергия модулей
  function stormReset() {
    storm = {
      seed: demo ? 1 : 1 + Math.floor(Math.random() * 9973), n: 0, hp: 1, energy: STORM.energyMax, regen: STORM.regen,
      score: 0, gap: 0, started: false, over: false, next: null, w: null, lastSurf: 0, lastOval: 0, waveDmg: 0, hitAcc: 0,
    };
    storm.next = stormWave(1, storm.seed);
    beams.show(stormBeams(storm.next));
    planet.setAtmosphere(1);
    stormHud();
  }
  function stormHud() {
    hud.setStorm({
      n: storm.n, hp: storm.hp, energy: storm.energy, energyMax: STORM.energyMax, score: storm.score, best: progress.stormBest ?? 0,
      used: st.used, mods: level.budget.modules, str: st.strengthUsed, strMax: level.budget.strength,
      next: storm.over ? '' : wave ? `Волна ${storm.n}: ${storm.w.warn}` : `Волна ${storm.n + 1}: ${storm.next.warn}`, now: !!wave,
      gap: storm.started && !wave ? Math.max(0, storm.gap) : 0, started: storm.started, low: storm.energy < STORM.cost.turn,
    });
  }
  const cmeFrom = new THREE.Vector3();
  function stormLaunch() {
    storm.n++;
    const w = storm.next;
    storm.w = w;
    storm.regen = w.regen;
    storm.lastSurf = 0; storm.lastOval = 0; storm.waveDmg = 0;
    sim.reset();
    particleView.clear();
    particleView.setStormGroups(w.wave.groups.map((g) => !!g.danger));
    wave = new WaveRun(stormLevel(w), st.layout, {
      sim, sign: 1, seed: storm.seed * 1000 + storm.n,
      onSpawn: (i) => particleView.track(i, sim),
      onDeath: (tag, i) => { particleView.untrack(i); if (follow && follow.idx === i) follow.lost = Math.max(follow.lost, 0); },
      onDeposit: (pole, lon, e) => { aurora.deposit(pole, lon, e); audio.ping(pole); },
    });
    storm.next = stormWave(storm.n + 1, storm.seed);
    beams.show(stormBeams(w));
    sun.flare(w.kind === 9 ? 2.2 : 1);
    if (w.kind === 3 || w.kind === 9) {
      // корональный выброс и супербуря: фронт ударной волны от Солнца проходит через Землю, сияние вспыхивает
      cmeFrom.set(w.wave.source.x, w.wave.source.y, w.wave.source.z);
      shock.fire(cmeFrom, 0, w.kind === 9 ? 0xff7a3a : 0xffb35c);
      hud.flipFlash(0);
      audio.hit();
      aurora.flare();
      shake = Math.max(shake, 0.8);
    }
    audio.wave();
    audio.mood(w.kind === 9 || w.kind === 8 ? 'storm' : 'calm');
    if (w.regen < STORM.regen) hud.comms(`Волна ${storm.n}: энергия модулей восстанавливается медленно.`, 2600);
    hud.banner(`Волна ${storm.n}`, w.title, w.kind >= 6 ? 'storm' : 'calm');
    shake = Math.max(shake, w.kind >= 6 ? 0.5 : 0.25);
  }
  function stormTick(dt) {
    storm.energy = Math.min(STORM.energyMax, storm.energy + storm.regen * dt);
    if (!wave) {
      storm.gap -= dt;
      if (storm.gap <= 0) stormLaunch();
      return;
    }
    stormAccount();
    if (storm.hp <= 0) stormOver();
  }
  /** Урон и очки по приросту счёта волны с прошлого кадра. */
  function stormAccount() {
    const sc = wave.score, T = sc.totalEnergy || 1;
    if (sc.surface > storm.lastSurf) {
      const d = ((sc.surface - storm.lastSurf) / T) * stormDamage(storm.n);
      storm.lastSurf = sc.surface;
      storm.hp -= d; storm.waveDmg += d; storm.hitAcc += d;
    }
    const ov = sc.north + sc.south;
    if (ov > storm.lastOval) { storm.score += ((ov - storm.lastOval) / T) * stormPoints(storm.n); storm.lastOval = ov; }
    // вспышка по краям не чаще нескольких раз в секунду: сила — по накопленному урону
    if (storm.hitAcc > 0.004) { hud.hit(storm.hitAcc * 20); audio.tick(); shake = Math.max(shake, Math.min(0.6, storm.hitAcc * 25)); storm.hitAcc = 0; }
    planet.setAtmosphere(Math.max(0, storm.hp));
  }
  function stormWaveDone() {
    // волна могла закончиться в том же кадре, где последние частицы упали в атмосферу: досчитать до решения «чисто или нет»
    stormAccount();
    if (storm.hp <= 0) { stormOver(); return; }
    const clean = storm.waveDmg < STORM.clean;
    const bonus = Math.round(100 * storm.n * (clean ? 1 : 0.3));
    storm.score += bonus;
    if (clean) storm.hp = Math.min(1, storm.hp + STORM.heal); // восстанавливается только после чистой волны
    wave = null;
    closeLab();
    stopFollow(true);
    storm.gap = STORM.gap;
    beams.show(stormBeams(storm.next));
    audio.mood('calm');
    const why = clean || storm.waveDmg < 0.08 ? '' : stormWhy(storm.w, st.layout, buildField(planetDef, [], FIELD_UNITS).B);
    hud.comms(clean ? `Волна ${storm.n} отражена чисто: +${bonus}, атмосфера +${Math.round(STORM.heal * 100)}%` : `Волна ${storm.n} прошла: атмосфера −${Math.round(storm.waveDmg * 100)}%, без восстановления.${why ? ` ${why}` : ` +${bonus}`}`, why ? 3900 : 2600);
    hud.alert(`Волна ${storm.n + 1} через ${STORM.gap} с · ${storm.next.title}`, storm.next.warn, STORM.gap * 1000, storm.next.kind >= 6 ? 'storm' : 'calm');
  }
  function stormOver() {
    storm.over = true;
    storm.hp = 0;
    phase = 'done';
    stopFollow(false);
    const best = progress.stormBest ?? 0;
    const newBest = storm.score > best;
    if (newBest && !demo) { progress.stormBest = Math.round(storm.score); saveProgress(progress); }
    beams.show(null);
    hud.hideAlert();
    audio.lose();
    audio.mood('calm');
    planet.setAtmosphere(0);
    stormHud();
    const n = storm.n - 1, score = Math.round(storm.score);
    const showRes = () => hud.showStormResult({
      survived: n, score: storm.score, best, newBest,
      explain: 'Магнитное поле Земли само заворачивает медленный ветер: радиус дуги r = m·v⊥ / (|q|·B) мал, частица уходит вдоль линий поля. У быстрых протонов и тяжёлых ядер гелия радиус больше Земли — их отводят модули. Поле, наведённое на поток, гнёт его так же, как в миссиях. Модулей три, а потоки идут с пяти сторон: щит надо переносить туда, откуда идёт следующая волна, — атмосфера восстанавливается только после чистой волны.',
    });
    // катсцена конца шторма: камера отъезжает, планета без атмосферы
    const lines = [['ЦУП', `Атмосфера потеряна. Отражено волн: ${n}. Счёт — ${score}.`]];
    if (newBest && !demo) lines.push(['Борт', 'Это новый рекорд станции.']);
    lines.push(['Наука', 'Без магнитного щита быстрые частицы срывают верхние слои — так когда-то Марс потерял свою атмосферу.']);
    const { subs, end } = subsTimeline(demo ? lines.slice(0, 1) : lines, 1.2);
    const D = Math.max(demo ? 3 : 4.5, end + 0.3);
    shake = 1;
    playCut({ kind: 'over', dur: D, subs, onSub: () => audio.blip(), eyebrow: `Солнечный шторм · волна ${storm.n}`, title: 'Атмосфера потеряна', loc: 'орбита Земли' },
      [{ at: 0, to: [[-7, 3.4, 14], [-0.6, 0, 0]], dur: D, fov: [fovBase, fovBase + 6] }], showRes);
    syncToggles();
  }

  // --- Катсцены: вступление миссии, кадр победы, финал, шторм. Пробел, Enter, Esc или клик — пропустить.
  let cine = null;
  const fovBase = camera.fov;
  let fovAnim = null, shake = 0, bullet = 0;
  const shakeOff = new THREE.Vector3();
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Субтитры по очереди: время на строку — по длине текста, как в кино. */
  function subsTimeline(lines, start = 1.1) {
    let t = start;
    const out = lines.map(([who, text]) => { const at = t; t += Math.min(3.8, 1.2 + text.length * 0.042); return [at, who, text]; });
    return { subs: out, end: t };
  }
  /** shots: [{ at, cut: [pos, target] | null, to: [pos, target], dur, arc, fov: [from, to] }] */
  function playCut(opts, shots, then, onSkip) {
    cancelCine();
    hud.cut(opts);
    moduleView.setSlotsVisible(false);
    cine = { then, onSkip, timers: [] };
    for (const sh of shots) {
      const run = () => {
        if (sh.cut) { setBort(false); fly = null; camera.position.set(...sh.cut[0]); controls.target.set(...sh.cut[1]); controls.autoRotate = false; if (sh.at > 0) { hud.cutFlash(); audio.hit(); } }
        if (sh.to) flyToPos(sh.to[0], sh.to[1], sh.dur, sh.arc ?? 0);
        if (sh.bort) setBort(true);
        if (sh.after) { if (fly) fly.after = sh.after; else sh.after(); }
        if (sh.fov) fovAnim = { from: sh.fov[0], to: sh.fov[1], t: 0, dur: sh.fovDur ?? sh.dur };
      };
      if (sh.at <= 0) run(); else cine.timers.push(setTimeout(run, sh.at * 1000));
    }
    cine.timers.push(setTimeout(() => endCine(false), opts.dur * 1000));
  }
  function endCine(skipped = true) {
    if (!cine) return;
    const { then, onSkip, timers } = cine;
    timers.forEach(clearTimeout);
    cine = null;
    hud.endCut();
    if (mode === 'play' && !clean) moduleView.setSlotsVisible(true);
    fovAnim = camera.fov !== fovBase ? { from: camera.fov, to: fovBase, t: 0, dur: 0.9 } : null; // объектив возвращается плавно
    if (skipped && onSkip) onSkip();
    then && then();
  }
  function cancelCine() { if (!cine) return; cine.timers.forEach(clearTimeout); cine = null; hud.endCut(); resetFov(); if (mode === 'play' && !clean) moduleView.setSlotsVisible(true); }
  function resetFov() { fovAnim = null; if (camera.fov !== fovBase) { camera.fov = fovBase; camera.updateProjectionMatrix(); } }
  const PLANET_LOC = { earth: 'орбита Земли', mars: 'орбита Марса', jupiter: 'орбита Юпитера', saturn: 'орбита Сатурна', uranus: 'орбита Урана', neptune: 'орбита Нептуна' };
  /** Планы вступления: широкий от Солнца → склейка на полюс → облёт к рабочему виду. */
  function introShots(D) {
    const ax = new THREE.Vector3(...field.axis);
    const a = ax.y >= 0 ? ax : ax.clone().negate();
    const side = new THREE.Vector3(-0.7, 0, 0.7).addScaledVector(a, -new THREE.Vector3(-0.7, 0, 0.7).dot(a)).normalize();
    const p1 = a.clone().multiplyScalar(4.6).addScaledVector(side, 3.6), p1b = a.clone().multiplyScalar(4).addScaledVector(side, 4.4).add(new THREE.Vector3(0, 0, 0.8));
    const tg = a.clone().multiplyScalar(0.7);
    const sideP = PRESETS.side;
    return [
      { at: 0, cut: [[-17, 1.2, 4.5], [0, 0, 0]], to: [[-12, 2.6, 8.5], [-0.5, 0, 0]], dur: D * 0.42, fov: [28, 38] },
      { at: D * 0.42, cut: [p1.toArray(), tg.toArray()], to: [p1b.toArray(), tg.toArray()], dur: D * 0.3, fov: [36, 40] },
      { at: D * 0.72, to: [sideP.pos, sideP.target], dur: D * 0.28, arc: 1.6, fov: [40, fovBase] },
    ];
  }
  function prologueCut(then) {
    const { subs, end } = subsTimeline(SCRIPT[level.id].prologue, 1.6);
    const D = end + 0.8;
    const p = PRESETS.bort;
    // камера медленно подаётся вперёд внутри кабины — к креслу пилота
    const back = new THREE.Vector3(...p.pos).sub(new THREE.Vector3(...p.target)).normalize().multiplyScalar(0.3).add(new THREE.Vector3(...p.pos));
    back.y += 0.06;
    sun.flare(1.6);
    audio.intro(false);
    playCut({ onSub: () => audio.blip(), kind: 'intro', dur: D, titleOut: 3.4, subs, eyebrow: 'Пролог', title: 'Станция «Aurora»', tag: '', loc: 'орбита Земли' },
      [{ at: 0, cut: [back.toArray(), p.target], to: [p.pos, p.target], dur: D, bort: true }], then, then);
  }
  function introCut(then) {
    const isStorm = !!level.storm;
    const lines = (isStorm ? SCRIPT.storm : SCRIPT[level.id])?.intro ?? [];
    // пролог: один раз, перед самой первой миссией — из кабины станции «Aurora», потом обычное вступление
    const seen = progress.seen ?? (progress.seen = {});
    if (!isStorm && !demo && SCRIPT[level.id]?.prologue && !seen.prologue) {
      seen.prologue = true;
      saveProgress(progress);
      prologueCut(() => introCut(then));
      return;
    }
    const { subs, end } = subsTimeline(demo ? lines.slice(0, 1) : lines, demo ? 0.8 : 1.3);
    const D = Math.max(demo ? 3.2 : 5, end + 0.4);
    sun.flare();
    audio.intro(isStorm);
    playCut({ onSub: () => audio.blip(),
      kind: isStorm ? 'storm' : 'intro', dur: D, titleOut: Math.min(3.2, D * 0.45), subs,
      eyebrow: isStorm ? 'Режим выживания · Земля' : `Миссия ${String(level.id).padStart(2, '0')} · ${planetDef.name}`,
      title: isStorm ? 'Солнечный шторм' : level.name, tag: isStorm ? 'держи атмосферу' : '', loc: isStorm ? 'орбита Земли · выброс' : PLANET_LOC[planetDef.key] ?? '',
    }, introShots(D), then, () => flyTo('side', 0.7));
    cine.intro = true;
  }
  /** Кадр победы: камера у сияния, титр, звёзды, субтитры с итогом; на миссии 10 — финал. */
  function startCine(res, then) {
    const lines = [];
    const g = level.goal;
    const v = Math.round(res.value * 100);
    if (res.split) lines.push(['Наука', `Протонов на севере — ${Math.round(res.split[0] * 100)}%, электронов на юге — ${Math.round(res.split[1] * 100)}%.`]);
    else if (g.type === 'shield') lines.push(['Борт', `До цели дошло ${v}% энергии потока. Допуск — ${Math.round(g.target * 100)}%.`]);
    else if (g.type === 'selector') lines.push(['Борт', `В детекторе ${v}% нужных частиц. Лишних — ${Math.round((res.bad ?? 0) * 100)}%.`]);
    else lines.push(['Борт', `В овал дошло ${v}% энергии волны. Цель — ${Math.round(g.target * 100)}%.`]);
    lines.push(...(SCRIPT[level.id]?.win ?? []));
    const finale = !demo && level.id === LEVELS[LEVELS.length - 1].id;
    if (finale) lines.push(...SCRIPT[level.id].finale);
    const { subs, end } = subsTimeline(demo ? lines.slice(0, 2) : lines, 1.6);
    const D = Math.max(demo ? 3.6 : 5.2, end + 0.3);
    const opts = {
      kind: finale ? 'finale' : 'win', dur: D, subs, stars: res.stars, onSub: () => audio.blip(),
      eyebrow: finale ? 'Финал · миссия 10' : `Миссия выполнена · ${String(level.id).padStart(2, '0')}`,
      title: winTitle(level), loc: PLANET_LOC[planetDef.key] ?? '',
      titleOut: finale ? 4.2 : null,
    };
    // финал: после титра — общий облёт планеты, потом дальний план от Солнца
    const shots = finale ? [
      { at: 4.4, cut: [[-3.6, 2.6, 11.5], [0, 0.2, 0]], to: [[-0.8, 3.6, 12.4], [0, 0.2, 0]], dur: 4.8, fov: [fovBase + 4, fovBase] },
      { at: 9.4, cut: [[-10, 1.4, 3.6], [0, 0.1, 0]], to: [[-11.5, 2.6, 7], [0, 0.1, 0]], dur: D - 9.4, fov: [30, 36] },
    ] : [];
    playCut(opts, shots, then);
    if (!finale) fovAnim = { from: fovBase, to: fovBase + 6, t: 0, dur: D }; // медленный отъезд: в кадр входит вся планета
    audio.climax();
  }
  function startWave() {
    if (storm) {
      if (storm.over) { restart(); return; }
      if (storm.started) return;
      storm.started = true;
      storm.gap = 0.01;
      phase = 'running';
      hud.hideComms();
      syncToggles();
      return;
    }
    if (phase === 'running') return;
    if (phase === 'done') restart();
    sim.reset();
    particleView.clear();
    aurora.reset();
    satellites.reset();
    gate.reset();
    auroraLit = false;
    announced = new Set();
    flipTimes = []; commsIdx = 0; waveNotes = new Set();
    hud.hideAlert();
    if (mode === 'play') { coach.event('hover'); coach.event('place'); coach.event('aim'); coach.event('wave'); }
    wave = new WaveRun(level, st.layout, {
      sim, sign,
      onSpawn: (i) => { particleView.track(i, sim); traces.spawn(i, sim); },
      onDeath: (tag, i) => {
        traces.death(i, sim);
        particleView.untrack(i);
        if (tag === 'sat') { const o = i * 3; satellites.hit(sim.pos[o], sim.pos[o + 1], sim.pos[o + 2]); note('sat', level.satellites?.length === 1 ? 'Попадание в зонд! Поток надо увести.' : 'Попадание в спутник!'); }
        if (tag === 'gate') {
          const good = !!level.wave.groups[sim.group[i]]?.good;
          gate.hit(good);
          note(good ? 'good' : 'bad', good ? 'Детектор: нужные частицы пошли.' : 'Детектор: лишние частицы! Проверь E / B.');
        }
      },
      onDeposit: (pole, lon, e) => { aurora.deposit(pole, lon, e); if (mode === 'play') audio.ping(pole); },
    });
    traces.begin(wave.schedule.length);
    traces.show(mode === 'play' && showCompare ? lastTraces : null);
    phase = 'running';
    moduleView.setSlotsDim(true); // ромбы слотов не спорят с частицами
    sun.flare();
    if (mode === 'play') audio.wave();
    previewKey = '';
    updateGhost();
    syncToggles();
  }

  function finishWave() {
    phase = 'done';
    const wasFollowing = !!follow;
    stopFollow(false);
    audio.mood('calm');
    const flips = wave.flipCount;
    const tr = traces.finish();
    if (tr && mode === 'play') lastTraces = tr;
    traces.show(null); // в кадре победы линий нет; прошлая попытка появится при правке и следующей волне
    setSignQuiet(1); // каждая попытка начинается с обычного закона
    if (mode === 'title') { setTimeout(() => { if (mode === 'title') startWave(); }, 1500); return; }
    const res = evaluate(level, wave.score, st.layout, true);
    lastWin = !!res.win;
    const counts = !demo && !demoLayout; // готовую раскладку показа (даже после выхода из показа) не засчитываем
    res.flips = flips;
    res.used = st.used;
    coach.event('end');
    hud.setLeverPulse(false);
    if (level.goal.type === 'selector') res.bad = selectorValues(level, wave.score).bad;
    if (level.goal.parts) res.storm = partValues(level, wave.score)[level.goal.parts.findIndex((p) => p.avoid)];
    res.why = explainLoss(level, wave.score, res, st.used); // после res.bad / res.storm: советчику нужны все показатели
    if (level.sandbox) {
      if (wasFollowing) flyTo('side', 1.4, 0.6);
      const T = wave.score.totalEnergy || 1;
      hud.toast(`Волна прошла: север ${Math.round((wave.score.north / T) * 100)}%, юг ${Math.round((wave.score.south / T) * 100)}%. R — ещё раз`, 3500);
      syncToggles();
      return;
    }
    if (res.win) {
      audio.win();
      aurora.flare();
      victoryShot();
      const prev = progress.stars[level.id] ?? 0;
      // в режиме показа раскладки готовые: звёзды и обучение в обычный прогресс не пишем
      if (counts && res.stars > prev) { progress.stars[level.id] = res.stars; saveProgress(progress); }
      const sci = progress.sci ?? (progress.sci = {});
      if (sci[level.id]) res.sci = 'earned';
      else if (!demo && demoLayout) res.sci = 'demo';
      else if (progress.blind && !peeked) { res.sci = 'new'; if (counts) { sci[level.id] = true; saveProgress(progress); } }
      else res.sci = progress.blind ? 'peeked' : 'hint';
    } else { audio.lose(); if (wasFollowing) flyTo('side', 1.4, 0.6); }
    const idx = LEVELS.indexOf(level);
    const showCard = () => hud.showResult(res, idx >= 0 && idx < LEVELS.length - 1, BRIEFINGS[level.id]?.debrief);
    if (res.win) startCine(res, () => { if (mode === 'play') victoryShot(true, 0.9); showCard(); }); else showCard();
    if (counts && res.win && level.id === 1) { progress.seen = { ...(progress.seen ?? {}), tutorial: true }; saveProgress(progress); }
    syncToggles();
  }

  function toggleDemo() {
    demo = mode === 'title' ? true : !demo; // на заставке D всегда начинает показ
    hud.setDemo(demo);
    hud.toast(demo ? 'Режим показа: готовые раскладки, [ ] — соседний уровень' : 'Режим показа выключен', 2200);
    if (demo && mode === 'title') startLevel(LEVEL_BY_ID[2]);
    else if (demo && mode === 'play' && menus.is('brief')) { menus.hideAll(); hud.setVisible(true); placeList(level.demo ?? level.solution); demoLayout = true; st.selected = null; layoutChanged(); }
    else if (demo && mode === 'play' && !level.sandbox && st.used === 0) startLevel(level);
  }
  function jumpLevel(step) {
    // режим показа: после десятой миссии — «Солнечный шторм»
    const list = [...LEVELS, STORM_LEVEL];
    const idx = Math.max(0, list.indexOf(level));
    startLevel(list[(idx + step + list.length) % list.length]);
  }
  function nextLevel() {
    if (!lastWin) return; // после поражения дальше не пускаем — ни кнопкой, ни Enter
    const idx = LEVELS.indexOf(level);
    if (idx >= 0 && idx < LEVELS.length - 1) startLevel(LEVELS[idx + 1]);
  }

  // --- правка раскладки
  /** Можно ли сейчас править раскладку. Энергию шторма не списывает: см. charge(). */
  function canEdit(action = 'turn') {
    if (storm) {
      // шторм: модули меняются и во время волны, но каждое действие стоит энергии
      if (storm.over) return false;
      if (!storm.started) return true;
      const c = STORM.cost[action] ?? 0;
      if (storm.energy < c) { hud.toast(`Мало энергии: нужно ${c}, есть ${Math.floor(storm.energy)}`, 1400); hud.energyLow(); return false; }
      return true;
    }
    if (phase === 'running') { hud.toast('Во время волны модули не трогаем. R — заново.'); return false; }
    if (phase === 'done') restart();
    return true;
  }
  /** Списать энергию шторма — только за действие, которое действительно выполнено. */
  function charge(action = 'turn') {
    if (storm && storm.started && !storm.over) storm.energy = Math.max(0, storm.energy - (STORM.cost[action] ?? 0));
  }
  /** Для действий, которые не могут сорваться (поворот, удаление): проверка и списание сразу. */
  function editable(action = 'turn') { if (!canEdit(action)) return false; charge(action); return true; }
  // отмена (Z): снимки раскладки до каждой правки
  // Снимок хранит и раскладку, и её происхождение: иначе Z после Shift+R вернул бы
  // демо-решение со снятым флагом demoLayout, и звёзды засчитались бы.
  const snap = () => JSON.stringify({ layout: st.layout, demoLayout });
  /** Единственная точка записи истории: предел UNDO_MAX шагов; в идущем шторме истории нет. */
  function pushUndo(s = snap()) {
    if (storm && storm.started) return;
    undoStack.push(s);
    if (undoStack.length > UNDO_MAX) undoStack.shift();
  }
  function undo() {
    if (storm && storm.started) { hud.toast('В шторме отмены нет — действуй'); return; }
    if (!undoStack.length) { hud.toast('Отменять нечего'); return; }
    if (!canEdit()) return;
    const shot = JSON.parse(undoStack.pop());
    st.layout = shot.layout;
    demoLayout = !!shot.demoLayout;
    st.selected = null;
    audio.remove();
    hud.toast('Отменено · Z — ещё шаг назад', 1400);
    layoutChanged();
  }
  /** Сдвиг выбранного модуля стрелками: 1°, с Shift — 5°. */
  function nudge(dLat, dLon) {
    const m = st.find(st.selected);
    if (!m) { hud.toast('Выбери модуль кликом, потом двигай стрелками'); return; }
    if (!canEdit('nudge')) return;
    const id = slotShift(m.slot, dLat, dLon);
    const before = snap();
    if (!st.move(st.selected, id)) { hud.toast('Здесь уже стоит такой модуль'); return; }
    pushUndo(before);
    charge('nudge');
    audio.tick();
    coach.event('aim');
    layoutChanged();
  }
  function rotate(step) {
    if (st.selected && !editable()) return;
    if (st.selected) pushUndo();
    st.rotate(step);
    audio.tick();
    coach.event('aim');
    layoutChanged();
  }
  function setStrength(n) {
    const sel = st.selected ? st.find(st.selected) : null;
    if (sel && sel.strength === n) return; // та же сила — ничего не меняется, без ложного «не хватает бюджета»
    if (sel && !canEdit('strength')) return;
    const before = snap();
    const was = sel?.strength;
    if (sel && (!st.setStrength(n) || sel.strength === was)) { hud.toast(`Не хватает бюджета силы: свободно ${st.level.budget.strength - st.strengthUsed}`); return; } // энергию за неудачу не берём
    if (sel) { pushUndo(before); charge('strength'); }
    else st.setStrength(n);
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
    if (wave && phase === 'running') { wave.flip(); flipTimes.push(wave.time); } else if (wave) wave.sign = sign;
    hud.setLeverPulse(false);
    leverCd = LEVER_COOLDOWN;
    hud.setSign(sign);
    hud.flipFlash(sign);
    particleView.setSign(sign);
    shock.fire(planet.group.position, sign);
    shake = Math.max(shake, 0.4);
    audio.flip();
    hud.toast(sign < 0 ? 'Закон перевёрнут: F = q·(E − v×B). Закрутка сменилась на обратную' : 'Закон снова обычный: F = q·(E + v×B)', 2600);
    if (level.goal.parts && phase === 'running' && sign < 0 && !announced.has('flipok')) { announced.add('flipok'); hud.alert('Закон перевёрнут', 'Буря закрутится в обратную сторону', 1800, 'calm'); }
    previewKey = '';
    updateGhost();
    hud.setBudget(st, sign);
  }
  function togglePredict() {
    if (storm) { hud.toast('В шторме прогноза нет: смотри на пунктир потока и действуй'); return; }
    if (progress.blind) { hud.toast('Режим учёного: прогноз выключен. X — включить'); return; }
    showPredict = !showPredict;
    previewKey = '';
    updateGhost();
    syncToggles();
  }
  /** Сравнение с прошлой попыткой: тусклые линии — настоящие пути частиц последней волны. */
  function toggleCompare() {
    if (!lastTraces) { hud.toast('Сравнение появится после первой волны: запусти её пробелом'); return; }
    showCompare = !showCompare;
    traces.show(showCompare ? lastTraces : null);
    syncToggles();
    hud.toast(showCompare ? 'Тусклые линии — как летели частицы в прошлой попытке. Меняй поле и сравнивай' : 'Сравнение скрыто. B — вернуть', 2600);
  }
  function toggleSlow() {
    if (storm) { hud.toast('В шторме время не замедляется'); return; }
    slow = !slow; syncToggles();
  }
  function toggleLines() {
    showLines = !showLines;
    fieldLines.group.visible = showLines;
    if (showLines) fieldLines.rebuild(field, currentModules(), planetDef.R, planetDef.patches);
    syncToggles();
  }
  function toggleMute() { menus.setMuteLabels(audio.toggleMute()); }
  function syncToggles() { hud.setToggles({ predict: showPredict, slow, lines: showLines, running: phase === 'running', blind: !!progress.blind, compare: showCompare && !!lastTraces, canCompare: !!lastTraces, storm: !!storm }); }

  /** Призрак модуля под курсором и живой прогноз траекторий для него. */
  function updateGhost() {
    if (mode !== 'play') { moduleView.setGhost(null); predictView.show(null); return; }
    const canGhost = hoverSlot && (phase !== 'running' || storm) && st.canPlace(1);
    let ghost = null;
    if (canGhost) {
      ghost = { ...st.draft, kind: st.allowE ? st.draft.kind : 'B', slot: hoverSlot, strength: Math.min(st.draft.strength, level.budget.strength - st.strengthUsed) };
      moduleView.setGhost(ghost, SLOT_BY_ID[hoverSlot].pos);
    } else moduleView.setGhost(null);
    // прогноз: при наведении на слот или модуль, либо если включён F
    const wantPreview = !storm && !progress.blind && phase !== 'running' && (ghost || hoverModule || showPredict);
    const layout = ghost ? [...st.layout, ghost] : st.layout;
    const key = wantPreview ? JSON.stringify(layout) + sign : 'none';
    if (key === previewKey) return;
    previewKey = key;
    if (!wantPreview) { predictView.show(null); return; }
    const f = ghost ? buildField(planetDef, modulesFromLayout(layout), FIELD_UNITS) : field;
    predictView.show(computePrediction(level, f, sign, planetDef));
    peeked = true;
  }
  /** Режим учёного: прогноз траекторий выключен, победа даёт отметку ◆. */
  function toggleBlind() {
    progress.blind = !progress.blind;
    if (!demo) saveProgress(progress);
    previewKey = '';
    updateGhost();
    syncToggles();
    hud.toast(progress.blind ? 'Режим учёного: прогноза нет. Рассуждай по правилу F = q·v×B. X — вернуть прогноз' : 'Прогноз снова включён', 3200);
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
    if (!follow) labView.show(m, camera);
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
    bort: { pos: [4.2, 2.6, 6.2], target: [-2.2, -0.2, -0.6] },
  };
  const presetOrder = ['side', 'sun', 'pole', 'bort'];
  cockpit.setPose(PRESETS.bort.pos, PRESETS.bort.target);
  const bortEye = new THREE.Vector3(...PRESETS.bort.pos);
  const look = { yaw: 0, pitch: 0, ty: 0, tp: 0, drag: null };
  let presetIdx = 0;
  let fly = null;
  // --- «Борт»: вид из кабины станции — рамка иллюминатора и лёгкое покачивание (только картинка, физика не меняется)
  const bortFrame = document.createElement('div');
  bortFrame.className = 'bort-frame';
  app.after(bortFrame);
  let bort = false;
  const bortSway = new THREE.Vector3();
  function setBort(v) {
    if (bort === v) return;
    bort = v;
    look.yaw = look.pitch = look.ty = look.tp = 0; look.drag = null;
    if (!v) { camera.position.sub(bortSway); bortSway.set(0, 0, 0); }
  }
  function flyTo(name, dur, arc = 0) {
    if (follow) stopFollow(false);
    const p = PRESETS[name];
    presetIdx = presetOrder.indexOf(name);
    flyToPos(p.pos, p.target, dur ?? (name === 'bort' ? 1.4 : undefined), name === 'bort' && !arc ? 0.8 : arc);
    if (name === 'bort') {
      setBort(true);
      if (mode === 'play' && !cine) hud.toast('Ты в кабине станции «Aurora». Тяни мышью — оглядеться. C — другие камеры', 3000);
    }
  }
  function flyToPos(pos, target, dur = demo ? 0.55 : 0.9, arc = 0) {
    setBort(false);
    controls.autoRotate = false;
    fly = { t: 0, dur, arc, from: camera.position.clone(), fromT: controls.target.clone(), to: new THREE.Vector3(...pos), toT: new THREE.Vector3(...target) };
  }
  /** Кадр победы: камера уходит к овалу, где горит сияние, и медленно облетает планету.
   *  forCard — сдвиг вверх, чтобы карточка итога не закрывала планету; без него — планета целиком в кадре катсцены. */
  function victoryShot(forCard = false, dur = 1.8) {
    const g = level.goal;
    const ax = new THREE.Vector3(...field.axis);
    const pole = (g.type === 'aurora' && g.pole === 'south') ? -1 : 1;
    const auroraGoal = (g.type === 'aurora' || g.type === 'split') && planetDef.B0 > 0;
    const lift = new THREE.Vector3(0, forCard ? 1.4 : 0.55, 0);
    if (auroraGoal && !(g.pole === 'both' || g.type === 'split')) {
      const a = ax.clone().multiplyScalar(pole);
      const side = new THREE.Vector3(-0.6, 0, 0.8).addScaledVector(a, -new THREE.Vector3(-0.6, 0, 0.8).dot(a)).normalize();
      const pos = a.clone().multiplyScalar(forCard ? 5.2 : 5.6).addScaledVector(side, forCard ? 3.2 : 3.8).add(lift);
      const tgt = a.clone().multiplyScalar(0.8).add(lift);
      flyToPos(pos.toArray(), tgt.toArray(), dur, forCard ? 0 : 0.6);
    } else {
      flyToPos(forCard ? [-5.5, 2.2, 8.5] : [-5.8, 1.6, 9.6], forCard ? [-0.6, 0, 0] : [-0.6, 0.45, 0], dur, forCard ? 0 : 0.8);
    }
    fly.after = () => { controls.autoRotate = true; };
  }

  // --- полёт с частицей: камера идёт следом, чуть сзади и сверху
  let follow = null;
  const fP = new THREE.Vector3(), fV = new THREE.Vector3(), fUp = new THREE.Vector3(), fCam = new THREE.Vector3(), fTgt = new THREE.Vector3();
  /** Частица для полёта: открытая в лаборатории, иначе молодой протон, который долетит до полярного овала
   *  (проверяем пробным расчётом той же физикой), чтобы полёт закончился сиянием, а не уходом в космос. */
  const probe = new ParticleSim(1);
  function reachesOval(i) {
    const o = i * 3;
    probe.reset();
    const j = probe.spawn(sim.species[i], sim.pos[o], sim.pos[o + 1], sim.pos[o + 2], sim.vel[o], sim.vel[o + 1], sim.vel[o + 2]);
    const cols = levelColliders(level, planetDef);
    let end = null;
    for (let k = 0; k < 120 * 8 && probe.alive[j]; k++) probe.step(PHYS_DT, wave.field, wave.sign, cols, (tag) => { end = tag; });
    if (end !== 'planet') return false;
    return Math.abs(magLatitude(wave.field, probe.pos[0], probe.pos[1], probe.pos[2])) >= OVAL_LAT;
  }
  function followCandidate(fallback = true) {
    if (labIdx >= 0 && sim.alive[labIdx] && sim.uid[labIdx] === labUid) return labIdx;
    const alive = [];
    for (let i = 0; i < sim.capacity; i++) if (sim.alive[i]) alive.push(i);
    if (!alive.length) return -1;
    // протоны вперёд, внутри — от молодых к старым; первые 14 проверяем пробным расчётом
    alive.sort((a, b) => (sim.species[a] !== 0) - (sim.species[b] !== 0) || sim.age[a] - sim.age[b]);
    for (const i of alive.slice(0, 14)) if (reachesOval(i)) return i;
    return fallback ? alive[0] : -1;
  }
  function startFollow() {
    if (mode !== 'play' || phase !== 'running' || !wave) { hud.toast('Полёт с частицей — во время волны: Пробел, затем V'); return; }
    if (follow || followWait) { followWait = null; stopFollow(true); return; }
    const i = followCandidate(false);
    if (i >= 0) { beginFollow(i); return; }
    // сейчас никто не долетит до сияния: ждём подходящую частицу из следующих порций волны
    followWait = { t: 0, next: 0.25 };
    hud.toast('Жду частицу, которая долетит до сияния…', 1600);
  }
  let followWait = null;
  let followDim = 0; // 0…1, плавно — приглушение кадра в полёте
  function updateFollowWait(dt) {
    if (phase !== 'running' || !wave) { followWait = null; return; }
    followWait.t += dt;
    if (followWait.t < followWait.next) return;
    followWait.next = followWait.t + 0.25;
    const late = followWait.t > 3.5; // за 3,5 с так и не нашли — летим с любой
    const i = followCandidate(late);
    if (i >= 0) { followWait = null; beginFollow(i); }
    else if (late) followWait = null;
  }
  function beginFollow(i) {
    setBort(false);
    const o = i * 3;
    follow = {
      idx: i, uid: sim.uid[i], blend: 0, lost: 0,
      dir: new THREE.Vector3(sim.vel[o], sim.vel[o + 1], sim.vel[o + 2]).normalize(),
      fromPos: camera.position.clone(), fromT: controls.target.clone(),
    };
    fly = null;
    controls.enabled = false;
    controls.autoRotate = false;
    controls.minDistance = 0.05;
    labView.show(null);
    document.body.classList.add('following');
    hud.toast(`Летим с частицей: ${SPECIES[sim.species[i]].name}. V или Esc — вернуть камеру`, 3200);
  }
  /** Чистый вид: без интерфейса и слотов — для показа и скриншотов. */
  let clean = false;
  function toggleClean(v = !clean) {
    if (v === clean) return;
    clean = v;
    ui.classList.toggle('clean', clean);
    moduleView.setSlotsVisible(!clean);
    if (clean) hud.toast('Чистый вид. U — вернуть интерфейс', 2200);
  }
  function stopFollow(flyBack) {
    followWait = null;
    if (!follow) return;
    follow = null;
    controls.enabled = true;
    controls.minDistance = SHIP_MIN;
    document.body.classList.remove('following');
    if (flyBack) flyTo('side', 1.4, 0.6);
  }
  function updateFollow(dt) {
    const i = follow.idx;
    if (!(sim.alive[i] && sim.uid[i] === follow.uid)) {
      // частица долетела: камера ещё немного смотрит на место попадания
      follow.lost += dt;
      if (follow.lost > 1.8) stopFollow(true);
      return;
    }
    const o = i * 3;
    fP.set(sim.pos[o], sim.pos[o + 1], sim.pos[o + 2]);
    fV.set(sim.vel[o], sim.vel[o + 1], sim.vel[o + 2]).normalize();
    // направление сглажено: на тугих витках камера не крутится вместе с частицей
    follow.dir.lerp(fV, 1 - Math.exp(-dt * 2.2)).normalize();
    fUp.set(0, 1, 0).addScaledVector(follow.dir, -follow.dir.y);
    if (fUp.lengthSq() < 1e-4) fUp.set(0, 0, 1); else fUp.normalize();
    fCam.copy(fP).addScaledVector(follow.dir, -0.8).addScaledVector(fUp, 0.3);
    fTgt.copy(fP).addScaledVector(follow.dir, 0.7);
    follow.blend = Math.min(1, follow.blend + dt / 1.2);
    const k = follow.blend * follow.blend * (3 - 2 * follow.blend);
    camera.position.lerpVectors(follow.fromPos, fCam, k);
    controls.target.lerpVectors(follow.fromT, fTgt, k);
  }

  // --- ввод
  let drag = null; // модуль, который тащат мышью (см. ниже)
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
    if (hoverSlot) coach.event('hover');
    if (!drag) renderer.domElement.style.cursor = hoverModule ? 'grab' : hoverSlot ? 'pointer' : '';
    if (prevS !== hoverSlot || prevM !== hoverModule) updateGhost();
  }
  const canvas = renderer.domElement;
  canvas.addEventListener('pointermove', (e) => pick(e));
  // клик по катсцене только пропускает её: в игру он не проходит (камера уже улетает, слот под курсором другой)
  window.addEventListener('pointerdown', (e) => { if (!cine) return; e.stopPropagation(); e.preventDefault(); downAt = null; endCine(); }, true);
  canvas.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY, e.button]; if (mode === 'play') controls.autoRotate = false; });
  canvas.addEventListener('pointerup', (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) { downAt = null; return; }
    const button = downAt[2];
    downAt = null;
    if (mode !== 'play') return;
    pick(e);
    if (button === 0) {
      // в шторме модули ставят во время волны: клик по слоту важнее частицы рядом
      if ((phase === 'running' && !(storm && (hoverSlot || hoverModule))) || (phase === 'done' && !hoverSlot && !hoverModule)) {
        const i = pickParticle(e.clientX, e.clientY);
        if (i >= 0) { openLab(i); audio.tick(); return; }
      }
      if (hoverModule) {
        const m = st.find(hoverModule);
        st.selected = hoverModule; st.draft.axis = m.axis; st.draft.strength = m.strength;
        layoutChanged();
      } else if (hoverSlot) {
        if (!st.canPlace(1)) { hud.toast(`Бюджет: не больше ${level.budget.modules} мод. и силы ${level.budget.strength}`); return; }
        if (!canEdit('place')) return;
        const before = snap();
        if (!st.place(hoverSlot)) return;
        pushUndo(before);
        charge('place');
        audio.place();
        coach.event('place');
        hoverModule = st.selected; hoverSlot = null;
        moduleView.setHover(null);
        layoutChanged();
      } else if (st.selected) { st.selected = null; layoutChanged(); }
    } else if (button === 2 && (hoverModule || (hoverSlot && st.occupied(hoverSlot)))) {
      if (!editable('remove')) return;
      pushUndo();
      let key = hoverModule;
      if (!key) { const m = st.layout.find((x) => x.slot === hoverSlot); key = keyOf(m.slot, m.kind ?? 'B'); }
      st.remove(key);
      audio.remove();
      hoverModule = null;
      layoutChanged();
    }
  });
  // --- перетаскивание модуля по своей оболочке: ячейки — только удобные точки, модуль можно увести куда угодно.
  // Прогноз и силовые линии пересчитываются на ходу — видно, как поле гнёт траекторию.
  const dragSphere = new THREE.Sphere(new THREE.Vector3(), 1), dragHit = new THREE.Vector3();
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || mode !== 'play' || cine || follow) return;
    pick(e);
    const fromSlot = !hoverModule && hoverSlot && st.canPlace(1) ? hoverSlot : null; // из пустой ячейки — поставить и сразу тащить
    if (!hoverModule && !fromSlot) return;
    drag = { key: hoverModule, fromSlot, x: e.clientX, y: e.clientY, started: false, lastApply: 0, lastTick: 0, pending: false,
      blocked: phase === 'running' && !storm };
    if (!drag.blocked) { try { canvas.setPointerCapture(e.pointerId); } catch { /* нет захвата — хватит window */ } }
    if (!drag.blocked) controls.enabled = false; // камера не крутится, пока держим модуль (во время волны — крутится)
  }, { capture: true });
  function applyDrag() { drag.pending = false; drag.lastApply = performance.now(); layoutChanged(); }
  window.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.started) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      if (drag.blocked) { if (!waveNotes.has('drag')) { waveNotes.add('drag'); hud.toast('Во время волны модули не трогаем. R — заново, потом двигай.', 2200); } endDrag(); return; }
      if (drag.fromSlot) {
        if (!canEdit('place')) { endDrag(); return; }
        const before = snap();
        if (!st.place(drag.fromSlot)) { endDrag(); return; }
        pushUndo(before);
        charge('place');
        drag.charged = true; // перенос сразу после постановки — бесплатно
        drag.key = st.selected;
        audio.place();
        coach.event('place');
        layoutChanged();
      } else if (!canEdit('move')) { endDrag(); return; }
      if (!st.find(drag.key)) { endDrag(); return; }
      drag.before = snap();
      drag.started = true;
      drag.shell = SLOT_BY_ID[st.find(drag.key).slot].shell;
      st.selected = drag.key;
      moduleView.showGuide(drag.shell);
      moduleView.setHover(null);
      canvas.style.cursor = 'grabbing';
      closeLab();
    }
    const r = canvas.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(mouse, camera);
    dragSphere.radius = TUNING.shells[drag.shell];
    // курсор над сферой — точка на её лицевой стороне; за краем — ближайшая точка обода
    const p = raycaster.ray.intersectSphere(dragSphere, dragHit) ?? raycaster.ray.closestPointToPoint(dragSphere.center, dragHit);
    const m = st.find(drag.key);
    // Shift — точно, без привязки к узлам и соседям
    const id = slotNear(drag.shell, p.toArray(), st.layout.filter((x) => x !== m).map((x) => x.slot), e.shiftKey ? 0 : 2, e.shiftKey ? 0 : 5);
    if (id !== m.slot && st.move(drag.key, id)) {
      if (!drag.charged) { drag.charged = true; charge('move'); pushUndo(drag.before); } // энергия — только если модуль сдвинулся
      drag.key = keyOf(id, m.kind ?? 'B');
      drag.pending = true;
      const now = performance.now();
      if (now - drag.lastTick > 70) { audio.tick(); drag.lastTick = now; }
      if (now - drag.lastApply > 40) applyDrag();
    }
  });
  function endDrag() {
    if (!drag) return;
    const d = drag;
    if (d.pending) applyDrag();
    drag = null;
    controls.enabled = true;
    moduleView.showGuide(null);
    canvas.style.cursor = '';
    if (d.started) {
      downAt = null; // это было перетаскивание, а не клик
      audio.place();
      coach.event('aim');
      const s = SLOT_BY_ID[st.find(d.key)?.slot];
      if (s) hud.toast(`Модуль: шир. ${s.lat > 0 ? '+' : ''}${s.lat}°, долг. ${s.lon}° · Shift — точно · стрелки — по 1° · Z — отмена`, 2400);
    }
  }
  window.addEventListener('pointerup', endDrag, true);
  window.addEventListener('pointercancel', endDrag, true);
  window.addEventListener('blur', endDrag);

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // кабина: перетаскивание мышью поворачивает голову пилота (модуль под курсором по-прежнему тащится)
  canvas.addEventListener('pointerdown', (e) => { if (e.button === 2 && mode === 'play' && !drag && !cine) look.drag = [e.clientX, e.clientY, look.ty, look.tp]; });
  window.addEventListener('pointermove', (e) => {
    if (!look.drag || drag) return;
    look.ty = THREE.MathUtils.clamp(look.drag[2] - (e.clientX - look.drag[0]) * 0.004, -1.1, 1.1);
    look.tp = THREE.MathUtils.clamp(look.drag[3] - (e.clientY - look.drag[1]) * 0.004, -0.55, 0.45);
  });
  window.addEventListener('pointerup', () => { look.drag = null; });
  canvas.addEventListener('wheel', (e) => {
    if (mode !== 'play' || !(hoverModule || hoverSlot)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (hoverModule) {
      if (!editable()) return;
      pushUndo();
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
    if (cine && (k === 'Space' || k === 'Enter' || k === 'NumpadEnter' || k === 'Escape')) {
      e.preventDefault();
      const intro = cine.intro;
      endCine();
      // режим показа: Пробел на вступлении — сразу волна, как в сценарии выступления
      if (intro && demo && k === 'Space' && mode === 'play') startWave();
      return;
    }
    if (k === 'Escape') {
      if (follow) stopFollow(true);
      else if (lab.open) closeLab();
      else if (menus.is('help') || menus.is('settings') || menus.is('credits') || menus.is('dossier')) goBack();
      else if (menus.is('map')) mode === 'play' ? (hud.resultOpen ? menus.hideAll() : menus.showPause(level)) : showTitle();
      else if (menus.is('brief')) openLevels();
      else if (menus.pauseOpen) menus.hideAll();
      else if (mode === 'play') openPause();
      return;
    }
    const onButton = e.target instanceof HTMLButtonElement;
    if ((k === 'Enter' || k === 'NumpadEnter') && !onButton) {
      if (menus.titleOpen) { startLevel(nextOpenLevel()); return; }
      if (menus.is('brief')) { beginMission(); return; }
      if (mode === 'play' && hud.resultOpen && !menus.anyOpen) { nextLevel(); return; }
    }
    if (k === 'KeyH' && (mode === 'play' || menus.titleOpen) && !menus.is('help')) { openHelp(); return; }
    if (k === 'KeyI' && mode === 'play' && !menus.anyOpen) { openDossier(); return; }
    if (k === 'KeyD' && !e.ctrlKey && !e.metaKey) { toggleDemo(); return; }
    if (mode !== 'play' || menus.anyOpen) return;
    if (k === 'Space') { e.preventDefault(); startWave(); }
    else if (k === 'KeyF') togglePredict();
    else if (k === 'KeyP') toggleSlow();
    else if (k === 'KeyT') toggleLines();
    else if (k === 'KeyR') { if (e.shiftKey) { pushUndo(); st.clear(); } restart(); }
    else if (k === 'KeyZ') undo();
    else if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault();
      const d = e.shiftKey ? 5 : 1;
      nudge(k === 'ArrowUp' ? d : k === 'ArrowDown' ? -d : 0, k === 'ArrowRight' ? d : k === 'ArrowLeft' ? -d : 0);
    }
    else if (k === 'KeyG') toggleKind();
    else if (k === 'KeyL') flipSign();
    else if (k === 'BracketRight' && demo) jumpLevel(1);
    else if (k === 'BracketLeft' && demo) jumpLevel(-1);
    else if (k === 'KeyQ') rotate(-1);
    else if (k === 'KeyE') rotate(1);
    else if (k === 'Digit1' || k === 'Digit2' || k === 'Digit3') { setStrength(+k.slice(-1)); coach.event('aim'); }
    else if (k === 'KeyV') startFollow();
    else if (k === 'KeyU') toggleClean();
    else if (k === 'KeyX') toggleBlind();
    else if (k === 'KeyB') toggleCompare();
    else if (k === 'KeyC') { flyTo('side', 1.2, 0.6); hud.toast('Корабль вернулся на исходную точку', 1800); }
    else if ((k === 'Delete' || k === 'Backspace') && st.selected) { if (editable('remove')) { pushUndo(); st.remove(st.selected); audio.remove(); layoutChanged(); } }
  });

  /** На заставке сцена сдвинута вправо, слева — меню. */
  function applyViewOffset() {
    const w = window.innerWidth, hgt = window.innerHeight;
    ui.classList.toggle('on-title', mode === 'title');
    if (mode === 'title' && w > 900) camera.setViewOffset(w, hgt, -w * 0.22, 0, w, hgt); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }
  function resize() {
    const w = window.innerWidth, hgt = window.innerHeight;
    renderer.setSize(w, hgt);
    post.setSize(w, hgt);
    camera.aspect = w / hgt;
    cockpit.setAspect(camera.aspect);
    // окно меньше 1280×720 (встраивание на страницу, маленький ноутбук): интерфейс уменьшается целиком,
    // раскладка внутри остаётся проверенной 1280×720. «Интерфейс 125/150%» (проектор) увеличивает его,
    // но не сильнее, чем помещается: внутри всегда не меньше тех же 1280×720
    const fit = Math.min(w / 1280, hgt / 720);
    uiFit = Math.max(1, fit);
    menus.setUiScale(uiScale, uiFit);
    const uz = fit < 0.999 ? Math.max(0.5, fit) : Math.max(1, Math.min(uiScale, fit));
    const zoomed = Math.abs(uz - 1) > 0.001;
    ui.style.zoom = zoomed ? String(uz) : '';
    ui.style.setProperty('--vw', zoomed ? `${w / uz / 100}px` : '1vw');
    ui.style.setProperty('--vh', zoomed ? `${hgt / uz / 100}px` : '1vh');
    applyViewOffset();
    particleView.setScale(hgt * renderer.getPixelRatio() * 0.9);
    sky.setPixelRatio(renderer.getPixelRatio());
  }
  window.addEventListener('resize', resize);
  resize();
  const qParam = params.get('q');
  const quality = createQuality({
    renderer, post, particles: particleView, onResize: resize, root: ui,
    forced: qParam != null && /^[012]$/.test(qParam) ? +qParam : (progress.quality ?? null),
    overlay: params.has('fps'),
  });

  // --- цикл
  const timer = new THREE.Timer();
  timer.connect(document);
  let t = 0, uiTimer = 0;
  const bc = new THREE.Vector3(), be = new THREE.Vector3();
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
    if (follow) updateFollow(dt);
    else if (followWait) updateFollowWait(dt);
    camera.position.sub(bortSway); bortSway.set(0, 0, 0);
    controls.update();
    // корабль: в игре камера — это всегда глаз пилота в кабине. Мышь — лететь вокруг планеты (OrbitControls),
    // колесо — ближе/дальше, правая кнопка — повернуть голову. В катсценах — внешние кадры (кроме кадров из кабины).
    const ship = mode === 'play' && !follow && !followWait && (!cine || bort) && camera.position.distanceTo(controls.target) > SHIP_MIN - 0.6;
    cockpit.visible = ship;
    if (ship) {
      camera.rotateX(SHIP_PITCH); // нос корабля чуть ниже планеты: пульт не закрывает нижние слоты
      cockpit.setFromCamera(camera);
      if (!shipHinted && !cine && !menus.anyOpen) { shipHinted = true; hud.toast('Ты в кабине корабля. Тяни мышью — лети вокруг планеты, колесо — ближе/дальше, правая кнопка — оглядеться, C — на исходную', 5200); }
      const lk = 1 - Math.exp(-dt * 10);
      look.yaw += (look.ty - look.yaw) * lk; look.pitch += (look.tp - look.pitch) * lk;
      camera.rotateY(look.yaw); camera.rotateX(look.pitch);
      cockpit.update(t, dt, sim?.count ?? 0);
      const sel = st?.find(st.selected) ?? st?.layout?.[0];
      cockpit.setField(sel?.kind ?? 'B', sel ? AXES[sel.axis].v : [0, 0, -1], sel?.strength ?? 1, sign, !sel);
      cockpit.setInfo(sel ? [`Модуль ${sel.kind ?? 'B'} · ${AXES[sel.axis].name} · сила ${sel.strength}`, ...effectText(sel.kind ?? 'B', sel.axis, sign).split(', ')]
        : wave ? ['Волна идёт: поле поворачивает', 'заряды, а не разгоняет их'] : ['Выбери модуль —', 'здесь будет его сила'], sign < 0);
    }
    if (ship && !fly) {
      bortSway.set(Math.sin(t * 0.53) * 0.006, Math.sin(t * 0.71 + 1) * 0.004, Math.cos(t * 0.37) * 0.005);
      camera.position.add(bortSway);
    }
    // объектив катсцены: плавный наезд или отъезд
    if (fovAnim) {
      fovAnim.t = Math.min(1, fovAnim.t + dt / Math.max(0.01, fovAnim.dur));
      const k = fovAnim.t * fovAnim.t * (3 - 2 * fovAnim.t);
      camera.fov = fovAnim.from + (fovAnim.to - fovAnim.from) * k;
      camera.updateProjectionMatrix();
      if (fovAnim.t >= 1) fovAnim = null;
    }
    // тряска: смещение только на время отрисовки кадра, OrbitControls его не накапливает
    const shk = shake > 0.01 && !reducedMotion ? shake * 0.07 : 0;
    if (shk) shakeOff.set((Math.random() - 0.5) * shk, (Math.random() - 0.5) * shk, (Math.random() - 0.5) * shk);
    shake *= Math.exp(-dt * 5);
    if (menus.is('brief')) {
      // прицел брифинга — на планете, пока камера подлетает
      const z = +ui.style.zoom || 1;
      bc.copy(planet.group.position).project(camera);
      be.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(planetDef.R).add(planet.group.position).project(camera);
      const sx = ((bc.x + 1) / 2) * innerWidth, sy = ((1 - bc.y) / 2) * innerHeight;
      const r = Math.hypot(((be.x + 1) / 2) * innerWidth - sx, ((1 - be.y) / 2) * innerHeight - sy);
      menus.setBriefTarget(sx / z, sy / z, r / z);
    }
    sky.follow(camera);

    const paused = mode === 'play' && menus.anyOpen;
    let sampled = false;
    if (phase === 'running' && wave && !paused) {
      // замедление в момент, когда загорается сияние (только темп показа: физика идёт тем же шагом)
      const bt = bullet > 0 && !reducedMotion ? 0.28 + 0.72 * Math.max(0, 1 - bullet / 1.2) ** 2 : 1;
      if (bullet > 0) bullet -= dt;
      const scale = (storm ? 1 : follow ? 0.3 : lab.open ? 0.12 : slow ? 0.2 : 1) * bt;
      acc += dt * scale;
      let n = 0;
      while (acc >= PHYS_DT && n < 6) {
        wave.step(); acc -= PHYS_DT; n++; simSteps++;
        if (simSteps % 3 === 0) traces.sample(sim);
        if (simSteps % 2 === 0) sampled = true;
      }
      if (n === 6) acc = 0;
      announceStorm();
      runComms();
      if (wave.finished) { if (storm) stormWaveDone(); else finishWave(); }
    }
    if (storm && storm.started && !storm.over && mode === 'play' && !paused) stormTick(dt);
    beams.update(t);
    particleView.update(sim, sampled);
    updateLab();
    syncLite();
    if (coach.active) { coach.hide(menus.anyOpen || hud.resultOpen || !!follow || !!followWait || hud.cutOn); coach.place(); updateAimAdvice(dt); }
    if (wave && mode === 'play') hud.setTime(wave.time, flipTimes);

    planet.update(t, dt);
    sun.update(t, dt);
    moduleView.update(t);
    satellites.update(t, dt);
    if (station) { station.visible = mode === 'title'; station.rotation.y = t * 0.12; }
    gate.update(t, dt);
    shock.update(dt);
    if (leverCd > 0) { leverCd = Math.max(0, leverCd - dt); hud.setLeverCooldown(leverCd / LEVER_COOLDOWN); }
    const scaleE = wave ? (wave.score.totalEnergy / Math.max(1, wave.schedule.length)) * 2.5 : 50;
    aurora.update(t, dt, scaleE);
    audio.update(phase === 'running' && mode === 'play' && !paused ? sim.count : 0, slow || lab.open);

    uiTimer -= dt;
    if (uiTimer <= 0 && storm && mode === 'play') stormHud();
    if (uiTimer <= 0 && wave && mode === 'play') {
      uiTimer = 0.1;
      hud.setProgress(wave.score, sim.count);
      const g = level.goal;
      if (!level.sandbox && !level.storm && (g.type === 'aurora' || g.type === 'split') && !auroraLit && evaluate(level, wave.score, st.layout, false).value >= g.target) {
        auroraLit = true;
        audio.aurora();
        bullet = 1.6; post.hit(0.9); shake = Math.max(shake, 0.35);
        note('aurora', g.parts ? 'Северный овал горит. Теперь — буря.' : 'Есть сияние! Овал набрал цель.');
        hud.banner('Есть сияние', 'овал набрал цель', 'good', 1700);
      }
      if (g.type === 'shield' && g.protect === 'atmosphere') {
        planet.setAtmosphere(1 - Math.min(1, wave.score.protected / wave.score.totalEnergy / (g.target * 2)));
      }
    }
    // полёт с частицей: камера внутри потока — меньше свечения и экспозиции, точки мельче, чтобы кадр не пересвечивало
    const fk = followDim + ((follow ? 1 : 0) - followDim) * (1 - Math.exp(-dt * 3));
    if (Math.abs(fk - followDim) > 1e-3 || (fk === 0) !== (followDim === 0)) {
      followDim = fk < 1e-3 ? 0 : fk;
      particleView.setFollowDim(followDim);
      post.bloom.strength = 0.75 - 0.35 * followDim;
      renderer.toneMappingExposure = 1 - 0.2 * followDim;
    }
    if (shk) { camera.position.add(shakeOff); post.hit(shake * 0.7); }
    post.render(t, dt);
    if (shk) camera.position.sub(shakeOff);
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
        audio.mood('storm');
        if (sign > 0) { hud.alert('Буря через 3 секунды', 'Тот же поток при том же законе ударит в Нептун.<br>Дёрни рычаг: <kbd>L</kbd>', 3000); hud.setLeverPulse(true); }
        else hud.alert('Буря через 3 секунды', 'Закон уже перевёрнут — буря уйдёт мимо', 3000, 'calm');
      }
      if (wave.time >= t0 && !announced.has(`${gi}b`)) {
        announced.add(`${gi}b`);
        hud.setLeverPulse(false);
        hud.comms(sign > 0 ? 'Буря пошла. Закон обычный — она летит в планету.' : 'Буря пошла. Закон перевёрнут — закрутка обратная.', 3000);
        hud.banner('Буря', sign > 0 ? 'летит в Нептун' : 'уходит мимо', sign > 0 ? 'storm' : 'good');
        shake = Math.max(shake, 0.45);
      }
    });
  }

  /** Реплики ЦУП: по времени волны из брифинга и по событиям (один раз за волну). */
  function runComms() {
    if (mode !== 'play') return;
    const list = BRIEFINGS[level.id]?.comms ?? [];
    while (commsIdx < list.length && wave.time >= list[commsIdx][0]) hud.comms(list[commsIdx++][1]);
  }
  function note(key, text) {
    if (mode !== 'play' || waveNotes.has(key)) return;
    waveNotes.add(key);
    hud.comms(text, 2600);
  }

  // отладка и автотесты в браузере
  window.__aurora = {
    screenOf(id) { const v = new THREE.Vector3(...SLOT_BY_ID[id].pos).project(camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; },
    particleScreen() {
      let best = null, bd = Infinity;
      for (let i = 0; i < sim.capacity; i++) if (sim.alive[i]) { const o = i * 3; const v = new THREE.Vector3(sim.pos[o], sim.pos[o + 1], sim.pos[o + 2]).project(camera); const d = v.x * v.x + v.y * v.y; if (d < bd) { bd = d; best = [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]; } }
      return best;
    },
    advance(sec) { for (let k = 0; k < sec / PHYS_DT && wave && !wave.finished; k++) { wave.step(); if (k % 3 === 0) traces.sample(sim); particleView.update(sim, k % 2 === 0); } },
    cam(p, tg) { fly = null; camera.position.set(...p); controls.target.set(...tg); },
    place(list) { placeList(list); layoutChanged(); },
    flipSign, toggleKind, get sign() { return sign; }, get quality() { return quality.level; }, get fps() { return quality.fps; }, get demo() { return demo; }, toggleDemo,
    startLevel: (id, brief = false) => startLevel(id === 'sandbox' ? SANDBOX : id === 'storm' ? STORM_LEVEL : LEVEL_BY_ID[id], { brief }),
    get storm() { return storm; }, get demoLayout() { return demoLayout; }, get undoDepth() { return undoStack.length; },
    beginMission, openLevels, get menu() { return ['title', 'map', 'brief', 'pause', 'dossier', 'help', 'settings', 'credits'].find((n) => menus.is(n)) ?? null; },
    get coach() { return coach.step; },
    get audioState() { return audio.state; },
    get phase() { return phase; }, get st() { return st; }, get wave() { return wave; }, get mode() { return mode; },
    get cine() { return !!cine; }, skipCine: () => endCine(),
    startWave, restart, layoutChanged, togglePredict, toggleLines, flyTo, showTitle,
  };

  hud.setDemo(demo);
  initCursor();
  const fontsReady = loadFonts();
  // модели встроены в сборку; разбор занимает доли секунды, потом — первый экран
  const ready = Promise.all([loadModels(), fontsReady]).then(() => {
    station = getModel('station');
    if (station) { station.scale.setScalar(1.15); station.position.set(1.2, 2.3, 0.9); station.rotation.x = 0.35; scene.add(station); }
  }).finally(() => {
    if (params.has('storm')) startLevel(STORM_LEVEL, { brief: false });
    else if (params.has('sandbox')) startLevel(SANDBOX, { brief: false });
    else if (LEVEL_BY_ID[+params.get('level')]) startLevel(LEVEL_BY_ID[+params.get('level')]);
    else showTitle();
    requestAnimationFrame(frame);
    // снимки планет для карты миссий — после старта, чтобы не задерживать первый кадр
    setTimeout(() => renderPlanetThumbs(PLANETS).then((t) => menus.setThumbs(t)).catch(() => { /* останутся CSS-сферы */ }), 900);
  });
  // заставка со счётчиком закрывает первый кадр; при прямом входе в уровень её нет
  if (!params.has('sandbox') && !params.has('storm') && !LEVEL_BY_ID[+params.get('level')]) runIntro(ready).then(() => menus.replay());
}

boot();
