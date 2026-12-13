// Весь звук — синтез WebAudio, без файлов. Запускается после первого клика.
const KEY = 'aurora-muted';

export function createAudio() {
  let ctx = null, master = null, drone = null, whistle = null, whistleGain = null;
  let muted = false;
  // фоновая музыка: медленные аккорды пэда с эхом, синтез без файлов
  let padIn = null, padLp = null, nextChord = 0, chordNo = 0, mood = 'calm';
  const CALM = [[220, 261.63, 329.63, 493.88], [174.61, 220, 261.63, 392], [130.81, 196, 261.63, 329.63], [196, 246.94, 293.66, 440]]; // Am9 · Fmaj7 · C · G
  const STORM = [[207.65, 246.94, 293.66, 349.23], [220, 261.63, 311.13, 415.3]]; // уменьшённые: напряжение бури
  try { muted = localStorage.getItem(KEY) === '1'; } catch { /* без хранилища */ }

  function noiseBuffer(sec = 2) {
    const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  function start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);

    // космический гул: две расстроенные пилы через фильтр с медленным LFO
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 2;
    const g = ctx.createGain(); g.gain.value = 0.055;
    for (const [f, type] of [[55, 'sawtooth'], [55.4, 'sawtooth'], [82.5, 'sine'], [110.2, 'triangle']]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(lp); o.start();
    }
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoG = ctx.createGain(); lfoG.gain.value = 140;
    lfo.connect(lfoG).connect(lp.frequency); lfo.start();
    lp.connect(g).connect(master);
    drone = g;

    // свист частиц: полосовой шум, громкость от числа частиц
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(); src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 6;
    whistleGain = ctx.createGain(); whistleGain.gain.value = 0;
    src.connect(bp).connect(whistleGain).connect(master); src.start();
    whistle = bp;

    // пэд: аккорды → фильтр → сухой сигнал и эхо с обратной связью
    padLp = ctx.createBiquadFilter(); padLp.type = 'lowpass'; padLp.frequency.value = 1100; padLp.Q.value = 0.5;
    padIn = ctx.createGain(); padIn.gain.value = 0;
    padIn.gain.setTargetAtTime(1, ctx.currentTime + 0.5, 2.5); // музыка входит плавно
    const echo = ctx.createDelay(1.5); echo.delayTime.value = 0.62;
    const fb = ctx.createGain(); fb.gain.value = 0.38;
    const wet = ctx.createGain(); wet.gain.value = 0.5;
    padLp.connect(padIn);
    padIn.connect(master);
    padIn.connect(echo); echo.connect(fb).connect(echo); echo.connect(wet).connect(master);
    nextChord = ctx.currentTime + 0.3;
  }

  function chord(t, notes, len, vol) {
    for (const f of notes) {
      for (const det of [-5, 5]) {
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = det;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + len * 0.35);
        g.gain.setValueAtTime(vol, t + len * 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, t + len * 1.25);
        o.connect(g).connect(padLp); o.start(t); o.stop(t + len * 1.25 + 0.1);
      }
    }
  }
  function music() {
    if (nextChord < ctx.currentTime) nextChord = ctx.currentTime + 0.1; // вкладка была скрыта: не догоняем пропущенные аккорды
    if (ctx.currentTime < nextChord - 0.2) return;
    const storm = mood === 'storm';
    const set = storm ? STORM : CALM;
    const len = storm ? 3.2 : 8;
    chord(nextChord, set[chordNo++ % set.length], len, storm ? 0.036 : 0.028);
    nextChord += len;
  }

  function env(node, t, a, peak, d) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
  function tone(freq, { type = 'sine', a = 0.01, d = 0.25, vol = 0.15, to = null, delay = 0 } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + d);
    const g = ctx.createGain(); env(g, t, a, vol, d);
    o.connect(g).connect(master); o.start(t); o.stop(t + a + d + 0.05);
  }
  function whoosh(from, to, dur, vol = 0.2) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer(dur + 0.1);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = ctx.createGain(); env(g, t, dur * 0.3, vol, dur * 0.7);
    s.connect(f).connect(g).connect(master); s.start(t); s.stop(t + dur + 0.1);
  }

  let lastPing = 0;
  return {
    start,
    get state() { return ctx ? ctx.state : 'none'; },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* ok */ }
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.05);
      return muted;
    },
    /** Каждый кадр: громкость свиста от числа частиц. */
    update(alive, slow) {
      if (!ctx) return;
      music();
      const v = Math.min(0.05, Math.sqrt(alive) * 0.003);
      whistleGain.gain.setTargetAtTime(v, ctx.currentTime, 0.2);
      whistle.frequency.setTargetAtTime(slow ? 900 : 2200, ctx.currentTime, 0.3);
    },
    place() { tone(520, { to: 880, d: 0.12, vol: 0.12, type: 'triangle' }); },
    remove() { tone(600, { to: 300, d: 0.15, vol: 0.1, type: 'triangle' }); },
    tick() { tone(1400, { d: 0.03, vol: 0.05, type: 'square' }); },
    wave() { whoosh(200, 2400, 1.4, 0.18); tone(110, { a: 0.3, d: 1.2, vol: 0.12, type: 'sawtooth', to: 220 }); },
    /** Мягкий звон при попадании в овал (не чаще 12 раз в секунду). */
    ping(pole) {
      if (!ctx || ctx.currentTime - lastPing < 0.08) return;
      lastPing = ctx.currentTime;
      const base = pole === 0 ? 880 : 660;
      tone(base * (1 + Math.floor(Math.random() * 3) * 0.25), { d: 0.5, vol: 0.025 });
    },
    /** Аккорд зажигания сияния. */
    aurora() {
      [220, 277.18, 329.63, 440, 554.37].forEach((f, i) => tone(f, { a: 0.6, d: 3.2, vol: 0.06, delay: i * 0.09 }));
    },
    win() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, { d: 0.6, vol: 0.09, delay: i * 0.12, type: 'triangle' })); },
    /** Кульминация победы: медленно нарастающий мажорный аккорд и высокий отблеск. */
    climax() {
      [220, 277.18, 329.63, 440, 554.37].forEach((f, i) => tone(f, { a: 1.1, d: 2.4, vol: 0.03, delay: 0.5 + i * 0.05 }));
      [1318.5, 1760].forEach((f, i) => tone(f, { a: 0.7, d: 1.6, vol: 0.012, delay: 0.9 + i * 0.25, type: 'triangle' }));
    },
    /** Вступление катсцены: низкий гул нарастает, ветер проходит мимо камеры. */
    intro(storm = false) {
      tone(storm ? 49 : 55, { a: 1.4, d: 3.4, vol: 0.1, type: 'sine', to: storm ? 46 : 82.4 });
      tone(storm ? 98 : 110, { a: 1.8, d: 3, vol: 0.035, type: 'triangle', delay: 0.3 });
      whoosh(150, 1800, 2.4, 0.1);
    },
    /** Реплика в эфире: короткий двойной сигнал рации. */
    blip() { tone(1760, { d: 0.05, vol: 0.022 }); tone(1320, { d: 0.06, vol: 0.02, delay: 0.07 }); },
    /** Удар монтажной склейки. */
    hit() { tone(70, { d: 0.5, vol: 0.12, type: 'sine', to: 40 }); whoosh(2400, 300, 0.4, 0.06); },
    lose() { [392, 329.63, 261.63].forEach((f, i) => tone(f, { d: 0.5, vol: 0.08, delay: i * 0.18, type: 'triangle' })); },
    /** Переворот знака силы: свист вниз и обращённый аккорд. */
    flip() {
      whoosh(3000, 150, 1.2, 0.25);
      [554.37, 440, 329.63, 220].forEach((f, i) => tone(f, { a: 0.05, d: 0.7, vol: 0.07, delay: i * 0.07, type: 'sawtooth' }));
    },
    click() { tone(900, { d: 0.04, vol: 0.05 }); },
    /** Настроение музыки: calm — спокойные аккорды, storm — напряжение перед бурей. */
    mood(m) {
      if (m === mood) return;
      mood = m; chordNo = 0;
      if (!ctx) return;
      padLp.frequency.setTargetAtTime(m === 'storm' ? 2200 : 1100, ctx.currentTime, 0.8);
      nextChord = Math.min(nextChord, ctx.currentTime + 0.4); // новое настроение — со следующей доли
    },
  };
}
