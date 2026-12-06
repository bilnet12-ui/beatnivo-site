(() => {
  'use strict';
  const grid = document.getElementById('sequencer');
  if (!grid) return;

  // ---- the instruments and the styles you can start from ----
  const TRACKS = [
    { name: 'Kick', key: 'kick' },
    { name: 'Snare', key: 'snare' },
    { name: 'Clap', key: 'clap' },
    { name: 'Hi-hat', key: 'hat' },
    { name: 'Open hat', key: 'open' },
    { name: '808 bass', key: 'bass' }
  ];
  const S = (...steps) => steps.map((n) => n - 1); // steps are written 1–16
  const PRESETS = {
    basic:  { bpm: 100, swing: 0,  tip: 'add an extra kick on step 11, between beats 3 and 4. Hear how the rhythm changes.',
      rows: [S(1,5,9,13), S(5,13), [], S(1,3,5,7,9,11,13,15), [], []] },
    hiphop: { bpm: 90, swing: 35, tip: 'move the second kick from step 11 to step 12. A small shift changes the groove a lot.',
      rows: [S(1,4,11), S(5,13), S(13), S(1,3,5,7,9,11,13,15), S(15), S(1,4,11)] },
    house:  { bpm: 124, swing: 10, tip: 'remove the kick on steps 5 and 13 and listen to the beat lose its drive. Then put them back.',
      rows: [S(1,5,9,13), [], S(5,13), S(1,2,5,6,9,10,13,14), S(3,7,11,15), S(3,8,11,16)] },
    trap:   { bpm: 140, swing: 0, tip: 'add hi-hats on every step from 13 to 16 to make a fast roll at the end.',
      rows: [S(1,8,11), [], S(9), S(1,3,5,7,8,9,11,13,15,16), [], S(1,8,11)] },
    empty:  { bpm: 100, swing: 0, tip: 'start with a kick on beats 1 and 3 (steps 1 and 9) and a snare on beats 2 and 4 (steps 5 and 13).',
      rows: [[], [], [], [], [], []] }
  };

  const play = document.getElementById('play');
  const tempo = document.getElementById('bpm');
  const swing = document.getElementById('swing');
  const status = document.getElementById('audio-status');
  const tip = document.getElementById('tip');
  const IDLE = 'Browser exercise · synthesized sounds · press Space to play or stop';
  const cells = [];
  let pattern = [];

  // ---- build the grid ----
  const ruler = document.createElement('div');
  ruler.className = 'seq-row';
  ruler.setAttribute('aria-hidden', 'true');
  ruler.append(document.createElement('span'));
  for (let i = 0; i < 16; i++) {
    const n = document.createElement('span');
    n.className = 'seq-num' + (i % 4 === 0 ? ' beat' : '');
    n.textContent = i % 4 === 0 ? String(i / 4 + 1) : '·';
    ruler.append(n);
  }
  grid.append(ruler);

  let painting = null; // true = adding, false = removing, null = not dragging
  TRACKS.forEach((tr, t) => {
    const row = document.createElement('div');
    row.className = 'seq-row';
    const label = document.createElement('button');
    label.type = 'button';
    label.className = 'seq-label';
    label.textContent = tr.name;
    label.title = 'Hear the ' + tr.name.toLowerCase();
    label.addEventListener('click', () => { audition(t); });
    row.append(label);
    cells[t] = [];
    for (let i = 0; i < 16; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'step' + (i % 4 === 0 && i !== 0 ? ' group' : '');
      b.dataset.track = t;
      b.dataset.step = i + 1;
      b.setAttribute('aria-label', `${tr.name}, step ${i + 1}`);
      b.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        painting = !pattern[t][i];
        setStep(t, i, painting, true);
      });
      b.addEventListener('pointerenter', () => { if (painting !== null) setStep(t, i, painting, false); });
      b.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setStep(t, i, !pattern[t][i], true); }
      });
      cells[t].push(b);
      row.append(b);
    }
    grid.append(row);
  });
  window.addEventListener('pointerup', () => { painting = null; });
  window.addEventListener('pointercancel', () => { painting = null; });
  // on touch screens the finger stays "captured" by the first square, so find the square under it
  grid.addEventListener('pointermove', (e) => {
    if (painting === null || e.pointerType === 'mouse') return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el && el.classList.contains('step')) setStep(+el.dataset.track, +el.dataset.step - 1, painting, false);
  });

  function setStep(t, i, on, preview) {
    if (pattern[t][i] === on) return;
    pattern[t][i] = on;
    cells[t][i].setAttribute('aria-pressed', String(on));
    if (on && preview && !playing) audition(t);
    markPreset(null);
  }

  function loadPreset(name) {
    const p = PRESETS[name];
    pattern = p.rows.map((row) => Array.from({ length: 16 }, (_, i) => row.includes(i)));
    cells.forEach((row, t) => row.forEach((b, i) => b.setAttribute('aria-pressed', String(pattern[t][i]))));
    tempo.value = String(p.bpm);
    swing.value = String(p.swing);
    document.getElementById('bpm-value').textContent = tempo.value;
    tip.innerHTML = '<b>Try this:</b> ' + p.tip;
    markPreset(name);
  }
  function markPreset(name) {
    document.querySelectorAll('.preset').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === name)));
  }
  document.querySelectorAll('.preset').forEach((b) => b.addEventListener('click', () => {
    loadPreset(b.dataset.preset);
    if (!playing) start();
  }));

  // ---- sound ----
  let ctx, master, comp, noise, timer, playing = false, current = 0, next = 0, starting = false, generation = 0;
  const visuals = new Set();

  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw Error('Audio unavailable');
    ctx = new Audio();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.15;
    master = ctx.createGain();
    master.gain.value = 0.7;
    master.connect(comp); comp.connect(ctx.destination);
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.6), ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function env(g, when, peak, len, attack = 0.002) {
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(peak, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + len);
  }
  function noiseHit(when, type, freq, q, peak, len, offset = 0) {
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
    src.connect(f); f.connect(g); g.connect(master);
    env(g, when + offset, peak, len);
    src.start(when + offset, Math.random() * 0.3); src.stop(when + offset + len + 0.02);
  }
  let openHat = null;
  function drum(t, when) {
    const key = TRACKS[t].key;
    if (key === 'kick') {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(150, when);
      o.frequency.exponentialRampToValueAtTime(48, when + 0.12);
      o.connect(g); g.connect(master);
      env(g, when, 1, 0.32);
      o.start(when); o.stop(when + 0.34);
      noiseHit(when, 'highpass', 3000, 0.7, 0.12, 0.012); // the click at the start
    } else if (key === 'snare') {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(220, when); o.frequency.exponentialRampToValueAtTime(160, when + 0.08);
      o.connect(g); g.connect(master); env(g, when, 0.35, 0.1);
      o.start(when); o.stop(when + 0.12);
      noiseHit(when, 'highpass', 1400, 0.6, 0.45, 0.17);
    } else if (key === 'clap') {
      [0, 0.011, 0.022].forEach((off) => noiseHit(when, 'bandpass', 1300, 1.2, 0.5, 0.02, off));
      noiseHit(when, 'bandpass', 1200, 1, 0.35, 0.16, 0.03);
    } else if (key === 'hat') {
      // a closed hi-hat cuts off a ringing open hat, like on a real drum kit
      if (openHat) { try { openHat.gain.cancelScheduledValues(when); openHat.gain.setTargetAtTime(0.0001, when, 0.005); } catch (e) {} openHat = null; }
      noiseHit(when, 'highpass', 7500, 0.8, 0.22, 0.045);
    } else if (key === 'open') {
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = noise; f.type = 'highpass'; f.frequency.value = 6500;
      src.connect(f); f.connect(g); g.connect(master);
      env(g, when, 0.2, 0.32);
      src.start(when, Math.random() * 0.2); src.stop(when + 0.34);
      openHat = g;
    } else if (key === 'bass') {
      const o = ctx.createOscillator(), g = ctx.createGain(), sh = ctx.createWaveShaper();
      const curve = new Float32Array(256);
      for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(2.2 * x); }
      sh.curve = curve;
      o.frequency.setValueAtTime(70, when);
      o.frequency.exponentialRampToValueAtTime(55, when + 0.06); // A1, with a small slide down
      o.connect(sh); sh.connect(g); g.connect(master);
      env(g, when, 0.55, 0.5, 0.004);
      o.start(when); o.stop(when + 0.52);
    }
  }
  async function audition(t) {
    try {
      if (!ctx) init();
      await ctx.resume();
      if (!playing) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0.7, ctx.currentTime); }
      drum(t, ctx.currentTime + 0.01);
    } catch (e) {}
  }

  function mark(i) { cells.forEach((row) => row.forEach((b, j) => b.classList.toggle('current', j === i))); }
  function stepLength() { return 60 / Number(tempo.value) / 4; }
  function schedule() {
    if (!playing) return;
    while (next < ctx.currentTime + 0.1) {
      const i = current;
      // swing pushes every second 16th note a little later
      const when = next + (i % 2 === 1 ? (Number(swing.value) / 100) * stepLength() * 0.5 : 0);
      pattern.forEach((row, t) => { if (row[i]) drum(t, when); });
      const id = setTimeout(() => { visuals.delete(id); if (playing) mark(i); }, Math.max(0, (when - ctx.currentTime) * 1000));
      visuals.add(id);
      next += stepLength();
      current = (current + 1) % 16;
    }
  }
  function stop() {
    generation++;
    playing = false;
    clearInterval(timer);
    visuals.forEach(clearTimeout); visuals.clear();
    mark(-1);
    if (master && ctx) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setValueAtTime(0, ctx.currentTime); }
    play.setAttribute('aria-pressed', 'false');
    play.innerHTML = '<span aria-hidden="true">▶</span> Play';
    status.textContent = IDLE;
  }
  async function start() {
    if (playing || starting) return;
    starting = true;
    const token = ++generation;
    try {
      if (!ctx) init();
      await ctx.resume();
      if (token !== generation) return;
      playing = true;
      document.body.classList.add('has-played');
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(0.7, ctx.currentTime);
      current = 0; next = ctx.currentTime + 0.05;
      play.setAttribute('aria-pressed', 'true');
      play.innerHTML = '<span aria-hidden="true">■</span> Stop';
      status.textContent = 'Playing · click squares to change the beat while it plays';
      schedule();
      timer = setInterval(schedule, 25);
    } catch (e) {
      stop();
      status.textContent = 'Audio could not start. Try another browser or check your sound settings.';
    } finally { starting = false; }
  }
  play.addEventListener('click', () => { if (playing) stop(); else start(); });
  tempo.addEventListener('input', () => { document.getElementById('bpm-value').textContent = tempo.value; markPreset(null); });
  swing.addEventListener('input', () => markPreset(null));
  document.getElementById('reset').addEventListener('click', () => { stop(); loadPreset('basic'); });

  // Space plays and stops while the drum machine is on screen (not while another control has focus)
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' || e.repeat) return;
    const el = document.activeElement;
    if (el && el !== document.body && el.id !== 'beat-demo' && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT|BUTTON|A|SUMMARY)$/.test(el.tagName))) return;
    const r = document.getElementById('beat-demo').getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    e.preventDefault();
    if (playing) stop(); else start();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  window.addEventListener('pagehide', stop);

  // ---- "Make your first beat": bring the drum machine into view and point at Play ----
  const startBtn = document.getElementById('start-beat');
  const demo = document.getElementById('beat-demo');
  if (startBtn) startBtn.addEventListener('click', (e) => {
    e.preventDefault();
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    demo.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    play.focus({ preventScroll: true });
    demo.classList.remove('spotlight'); void demo.offsetWidth; demo.classList.add('spotlight');
  });

  loadPreset('basic');
})();
