// Точка входа: сцена, цикл, ввод. Физика — src/physics, правила — src/game, картинка — src/render.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './ui/style.css';
import { LEVELS, LEVEL_BY_ID, SANDBOX } from './game/levels.js';
import { PLANETS } from './game/planets.js';
import { WaveRun, evaluate, PHYS_DT, FIELD_UNITS, OVAL_LAT, emptyScore, selectorValues, partValues, levelColliders } from './game/wave.js';
import { LevelState, loadProgress, saveProgress, keyOf } from './game/state.js';
import { SLOT_BY_ID, modulesFromLayout } from './game/slots.js';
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
import { STORM_LEVEL, STORM, stormWave, stormLevel, stormDamage, stormPoints, stormBeams } from './game/storm.js';
import { createSatellites } from './render/satellites.js';
import { createLabView } from './render/labview.js';
import { createPost } from './render/post.js';
import { createGate } from './render/gate.js';
import { createShockwave } from './render/shockwave.js';
import { createQuality } from './render/quality.js';
import { loadModels, addModelLighting, getModel } from './render/models.js';
import { createHud, winTitle } from './ui/hud.js';
import { createMenus } from './ui/menu.js';
import { runIntro, initCursor } from './ui/fx.js';
import { loadFonts } from './ui/fonts.js';
import { createCoach } from './ui/coach.js';
import { BRIEFINGS } from './game/briefings.js';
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
  let leverCd = 0, announced = new Set(), flipTimes = [], commsIdx = 0, waveNotes = new Set();
  let returnTo = null; // куда вернуться из помощи, досье, настроек
  const params = new URLSearchParams(location.search);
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
    settings: () => { returnTo = backFn(); menus.showSettings(); menus.setQuality(quality.forced); },
    closeSettings: () => goBack(),
    quality: (q) => { quality.setForced(q); progress.quality = q; saveProgress(progress); menus.setQuality(q); },
    unlockAll: () => { progress.unlockAll = true; saveProgress(progress); hud.toast('Все миссии открыты'); },
    reset: () => { progress.stars = {}; progress.sci = {}; progress.unlockAll = false; progress.seen = {}; saveProgress(progress); },
    mute: () => toggleMute(),
    credits: () => { returnTo = backFn(); menus.showCredits(); },
    closeCredits: () => goBack(),
  });
  const coach = createCoach(ui, { onSkip: () => { progress.seen = { ...(progress.seen ?? {}), tutorial: true }; saveProgress(progress); } });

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
    else if (lv.storm) hud.comms('Солнечный шторм. Красный пунктир — поток, который пробьёт атмосферу: поставь модуль на его пути. Пробел — начать', 5200);
    else hud.toast(lv.sandbox ? 'Песочница: ставь модули и запускай волну' : `Миссия ${lv.id}: ${lv.name}${demo ? ' · раскладка готова, Пробел — волна' : ''}`, 2600);
    try { history.replaceState(null, '', lv.storm ? '?storm' : lv.sandbox ? '?sandbox' : `?level=${lv.id}`); } catch { /* file:// */ }
  }

  /** Брифинг прочитан: в бой. Обучающие подсказки — один раз. */
  function beginMission() {
    menus.hideAll();
    hud.setVisible(true);
    const seen = progress.seen ?? (progress.seen = {});
    const slotAt = (id, r = 30) => () => { const v = new THREE.Vector3(...SLOT_BY_ID[id].pos).project(camera); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight, r]; };
    const rectAt = (name, under) => () => { const r = hud.rectOf(name); return r ? [r.left + r.width / 2, under ? r.bottom - 8 : r.top + r.height / 2, under ? r.height / 2 + 10 : Math.min(70, Math.max(r.width, r.height) / 2 + 6)] : null; };
    if (level.id === 1 && !seen.tutorial) {
      coach.start([
        { id: 'hover', until: 'hover', anchor: slotAt('s60_0'), text: 'Наведи курсор на <b>светящийся слот</b> над планетой. Призрак модуля и пунктир покажут, куда полетят протоны.' },
        { id: 'place', until: 'place', anchor: slotAt('s60_0'), text: '<b>Клик</b> — поставить модуль сюда.' },
        { id: 'aim', until: 'aim', manual: true, anchor: slotAt('s60_0'), text: 'Пунктир должен упереться в <b style="color:var(--a1)">зелёное кольцо</b> — северный овал. <kbd>Q</kbd> / <kbd>E</kbd> или колесо мыши поворачивают поле, <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> — сила.' },
        { id: 'wave', until: 'wave', anchor: rectAt('wave'), below: true, text: 'Готово? <kbd>Пробел</kbd> — пустить волну. Модули во время волны не трогаем, <kbd>R</kbd> — начать заново.' },
        { id: 'watch', until: 'end', anchor: null, text: 'Смотри, как поле закручивает протоны. <b>Клик по частице</b> откроет лабораторию: там считается радиус дуги r = m·v⊥ / (|q|·B).' },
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
    sun.flare();
    audio.wave();
    audio.mood(w.kind === 9 || w.kind === 8 ? 'storm' : 'calm');
    hud.comms(`Волна ${storm.n}: ${w.title}. ${w.regen < STORM.regen ? 'Энергия восстанавливается медленно.' : ''}`, 2600);
  }
  function stormTick(dt) {
    storm.energy = Math.min(STORM.energyMax, storm.energy + storm.regen * dt);
    if (!wave) {
      storm.gap -= dt;
      if (storm.gap <= 0) stormLaunch();
      return;
    }
    const sc = wave.score, T = sc.totalEnergy || 1;
    if (sc.surface > storm.lastSurf) {
      const d = ((sc.surface - storm.lastSurf) / T) * stormDamage(storm.n);
      storm.lastSurf = sc.surface;
      storm.hp -= d; storm.waveDmg += d; storm.hitAcc += d;
    }
    const ov = sc.north + sc.south;
    if (ov > storm.lastOval) { storm.score += ((ov - storm.lastOval) / T) * stormPoints(storm.n); storm.lastOval = ov; }
    // вспышка по краям не чаще нескольких раз в секунду: сила — по накопленному урону
    if (storm.hitAcc > 0.004) { hud.hit(storm.hitAcc * 20); audio.tick(); storm.hitAcc = 0; }
    planet.setAtmosphere(Math.max(0, storm.hp));
    if (storm.hp <= 0) stormOver();
  }
  function stormWaveDone() {
    const clean = storm.waveDmg < 0.02;
    const bonus = Math.round(100 * storm.n * (clean ? 1 : 0.3));
    storm.score += bonus;
    storm.hp = Math.min(1, storm.hp + 0.04); // атмосфера понемногу восстанавливается
    wave = null;
    closeLab();
    stopFollow(true);
    storm.gap = STORM.gap;
    beams.show(stormBeams(storm.next));
    audio.mood('calm');
    hud.comms(clean ? `Волна ${storm.n} отражена без потерь: +${bonus}` : `Волна ${storm.n} прошла: атмосфера −${Math.round(storm.waveDmg * 100)}%. +${bonus}`, 2400);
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
    hud.showStormResult({
      survived: storm.n - 1, score: storm.score, best, newBest,
      explain: 'Магнитное поле Земли само заворачивает медленный ветер: радиус дуги r = m·v⊥ / (|q|·B) мал, частица уходит вдоль линий поля. У быстрых протонов и тяжёлых ядер гелия радиус больше Земли — их отводят модули. Поле, наведённое на поток, гнёт его так же, как в миссиях.',
    });
    syncToggles();
  }

  /** Кадр победы: полосы кино, интерфейс уходит, камера у сияния, крупный заголовок; потом карточка итога.
   *  Пробел, Enter, Esc или клик — сразу к карточке. */
  let cine = null;
  function startCine(res, then) {
    hud.cine(`Миссия выполнена · ${String(level.id).padStart(2, '0')}`, winTitle(level), res.stars);
    audio.climax();
    cine = { then, timer: setTimeout(endCine, demo ? 2600 : 3400) };
  }
  function endCine() {
    if (!cine) return;
    clearTimeout(cine.timer);
    const then = cine.then;
    cine = null;
    hud.endCine();
    then();
  }
  function cancelCine() { if (!cine) return; clearTimeout(cine.timer); cine = null; hud.endCine(); }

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
    if (res.win) startCine(res, showCard); else showCard();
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
  function editable(action = 'turn') {
    if (storm) {
      // шторм: модули меняются и во время волны, но каждое действие стоит энергии
      if (storm.over) return false;
      if (!storm.started) return true;
      const c = STORM.cost[action] ?? 0;
      if (storm.energy < c) { hud.toast(`Мало энергии: нужно ${c}, есть ${Math.floor(storm.energy)}`, 1400); hud.energyLow(); return false; }
      storm.energy -= c;
      return true;
    }
    if (phase === 'running') { hud.toast('Во время волны модули не трогаем. R — заново.'); return false; }
    if (phase === 'done') restart();
    return true;
  }
  function rotate(step) {
    if (st.selected && !editable()) return;
    st.rotate(step);
    audio.tick();
    coach.event('aim');
    layoutChanged();
  }
  function setStrength(n) {
    const sel = st.selected ? st.find(st.selected) : null;
    if (sel && sel.strength !== n && !editable('strength')) return;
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
    if (wave && phase === 'running') { wave.flip(); flipTimes.push(wave.time); } else if (wave) wave.sign = sign;
    hud.setLeverPulse(false);
    leverCd = LEVER_COOLDOWN;
    hud.setSign(sign);
    hud.flipFlash(sign);
    particleView.setSign(sign);
    shock.fire(planet.group.position, sign);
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
  function syncToggles() { hud.setToggles({ predict: showPredict, slow, lines: showLines, running: phase === 'running', blind: !!progress.blind, compare: showCompare && !!lastTraces, canCompare: !!lastTraces }); }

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
  };
  const presetOrder = ['side', 'sun', 'pole'];
  let presetIdx = 0;
  let fly = null;
  function flyTo(name, dur, arc = 0) {
    if (follow) stopFollow(false);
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
    controls.minDistance = 2.5;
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
    renderer.domElement.style.cursor = hoverSlot || hoverModule ? 'pointer' : '';
    if (prevS !== hoverSlot || prevM !== hoverModule) updateGhost();
  }
  const canvas = renderer.domElement;
  canvas.addEventListener('pointermove', (e) => pick(e));
  window.addEventListener('pointerdown', () => { if (cine) endCine(); }, true);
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
        if (!editable('place')) return;
        st.place(hoverSlot);
        audio.place();
        coach.event('place');
        hoverModule = st.selected; hoverSlot = null;
        moduleView.setHover(null);
        layoutChanged();
      } else if (st.selected) { st.selected = null; layoutChanged(); }
    } else if (button === 2 && (hoverModule || (hoverSlot && st.occupied(hoverSlot)))) {
      if (!editable('remove')) return;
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
    if (cine && (k === 'Space' || k === 'Enter' || k === 'NumpadEnter' || k === 'Escape')) { e.preventDefault(); endCine(); return; }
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
    else if (k === 'KeyR') { if (e.shiftKey) st.clear(); restart(); }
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
    else if (k === 'KeyC') flyTo(presetOrder[(presetIdx + 1) % presetOrder.length]);
    else if ((k === 'Delete' || k === 'Backspace') && st.selected) { if (editable('remove')) { st.remove(st.selected); audio.remove(); layoutChanged(); } }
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
    // окно меньше 1280×720 (встраивание на страницу, маленький ноутбук): интерфейс уменьшается целиком,
    // раскладка внутри остаётся проверенной 1280×720
    const z = Math.min(1, w / 1280, hgt / 720);
    const uz = z < 0.999 ? Math.max(0.5, z) : 1;
    ui.style.zoom = uz < 1 ? String(uz) : '';
    ui.style.setProperty('--vw', uz < 1 ? `${w / uz / 100}px` : '1vw');
    ui.style.setProperty('--vh', uz < 1 ? `${hgt / uz / 100}px` : '1vh');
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
    controls.update();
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
      const scale = storm ? 1 : follow ? 0.3 : lab.open ? 0.12 : slow ? 0.2 : 1;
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
    if (coach.active) { coach.hide(menus.anyOpen || hud.resultOpen); coach.place(); }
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
        note('aurora', g.parts ? 'Северный овал горит. Теперь — буря.' : 'Есть сияние! Овал набрал цель.');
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
        audio.mood('storm');
        if (sign > 0) { hud.alert('Буря через 3 секунды', 'Тот же поток при том же законе ударит в Нептун.<br>Дёрни рычаг: <kbd>L</kbd>', 3000); hud.setLeverPulse(true); }
        else hud.alert('Буря через 3 секунды', 'Закон уже перевёрнут — буря уйдёт мимо', 3000, 'calm');
      }
      if (wave.time >= t0 && !announced.has(`${gi}b`)) {
        announced.add(`${gi}b`);
        hud.setLeverPulse(false);
        hud.comms(sign > 0 ? 'Буря пошла. Закон обычный — она летит в планету.' : 'Буря пошла. Закон перевёрнут — закрутка обратная.', 3000);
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
    get storm() { return storm; },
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
