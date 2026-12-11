/* Ember & Ripple, a Beatnivo Original. Rendering, interface, sound and saving. */
(function () {
  'use strict';
  var C = window.ERCore, T = C.T, LEVELS = C.LEVELS;
  var params = BN.params;
  var DEMO = params.get('autoplay') === '1';
  var CLEAN = !!params.get('clean');
  var OVERVIEW = params.get('overview') === '1';
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('cv'), ctx = cv.getContext('2d');
  var VW = 0, VH = 0, DPR = 1;
  var WINGS = ['Brass Halls', 'Steam Works', 'Frost Vaults', 'Spire Heart'];
  var CHC = { a: '#ffd23f', b: '#c77dff', c: '#5ef0c8', d: '#ff6fae' };
  var SAVE_KEY = 'er-save';
  var save = { done: {}, music: true, sfx: true, seenHelp: false };

  /* ---------------- canvas ---------------- */
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    VW = window.innerWidth; VH = window.innerHeight;
    cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
  }
  window.addEventListener('resize', resize); resize();

  /* ---------------- input ---------------- */
  var keys = {};
  var KMAP = { KeyA: [0, 'l'], KeyD: [0, 'r'], KeyW: [0, 'j'], ArrowLeft: [1, 'l'], ArrowRight: [1, 'r'], ArrowUp: [1, 'j'] };
  window.addEventListener('keydown', function (e) {
    unlockAudio();
    if (KMAP[e.code] || e.code === 'Space' || e.code === 'ArrowDown') e.preventDefault();
    if (e.repeat) { keys[e.code] = true; return; }
    keys[e.code] = true;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'play') pause(true); else if (mode === 'paused') pause(false);
      else if (mode === 'levels') showMenu(); else if (!$('helpOv').hidden) closeHelp();
    } else if (e.code === 'KeyR' && mode === 'play') restart(true);
    else if (e.code === 'Enter' && mode === 'won' && winShown) { if (!$('wNext').hidden) $('wNext').click(); }
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  window.addEventListener('blur', function () { keys = {}; if (mode === 'play') pause(true); });
  function inputs() {
    var a = { l: !!keys.KeyA, r: !!keys.KeyD, j: !!keys.KeyW }, b = { l: !!keys.ArrowLeft, r: !!keys.ArrowRight, j: !!keys.ArrowUp };
    return [a, b];
  }

  /* ---------------- audio ---------------- */
  var AC = null, sfxBus = null, musBus = null, musLP = null, delay = null;
  function unlockAudio() {
    if (AC) { if (AC.state === 'suspended' && !BN.muted && !BN.paused) AC.resume(); return; }
    AC = BN.audio.ctx(); if (!AC) return;
    sfxBus = AC.createGain(); sfxBus.gain.value = save.sfx ? 0.5 : 0; sfxBus.connect(AC.destination);
    musBus = AC.createGain(); musBus.gain.value = save.music ? 0.32 : 0;
    musLP = AC.createBiquadFilter(); musLP.type = 'lowpass'; musLP.frequency.value = 5200;
    musBus.connect(musLP); musLP.connect(AC.destination);
    delay = AC.createDelay(1); delay.delayTime.value = 0.49; var fb = AC.createGain(); fb.gain.value = 0.32; var dl = AC.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2200;
    delay.connect(dl); dl.connect(fb); fb.connect(delay); dl.connect(musBus);
    startMusic();
  }
  function canPlay() { return AC && !BN.muted && !BN.paused; }
  function tone(f, dur, type, vol, slide, when, bus) {
    if (!canPlay()) return;
    var t = (when || AC.currentTime), o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol == null ? 0.3 : vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus || sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  var noiseBuf = null;
  function noise(dur, vol, fType, freq, when, bus, q) {
    if (!canPlay()) return;
    if (!noiseBuf) { noiseBuf = AC.createBuffer(1, AC.sampleRate * 1.5, AC.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var t = when || AC.currentTime, s = AC.createBufferSource(), g = AC.createGain(), f = AC.createBiquadFilter();
    s.buffer = noiseBuf; f.type = fType || 'lowpass'; f.frequency.value = freq || 1200; if (q) f.Q.value = q;
    g.gain.setValueAtTime(vol == null ? 0.3 : vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus || sfxBus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  var SFX = {
    jump: function (el) { if (el === 0) { tone(260, 0.16, 'triangle', 0.22, 560); noise(0.08, 0.08, 'highpass', 3000); } else { tone(380, 0.15, 'sine', 0.3, 840); } },
    land: function () { noise(0.07, 0.12, 'lowpass', 500); },
    gem: function (el) { var b = el === 0 ? [784, 988, 1319] : [880, 1109, 1480]; b.forEach(function (f, i) { tone(f, 0.22, el === 0 ? 'triangle' : 'sine', 0.2, null, AC.currentTime + i * 0.06); }); },
    plateOn: function () { tone(520, 0.08, 'square', 0.08); tone(780, 0.1, 'sine', 0.12, null, AC.currentTime + 0.03); },
    plateOff: function () { tone(420, 0.08, 'square', 0.06, 300); },
    lever: function () { noise(0.05, 0.2, 'bandpass', 1800, null, null, 3); tone(330, 0.12, 'square', 0.08, 220); },
    gate: function () { noise(0.5, 0.16, 'lowpass', 260); tone(70, 0.45, 'sawtooth', 0.05, 55); },
    lift: function () { noise(0.4, 0.1, 'lowpass', 340); tone(110, 0.3, 'triangle', 0.08, 150); },
    melt: function () { noise(0.35, 0.18, 'highpass', 2600); tone(1200, 0.25, 'sine', 0.05, 500); },
    douse: function () { noise(0.4, 0.22, 'bandpass', 1500, null, null, 1); tone(200, 0.2, 'sine', 0.06, 90); },
    crack: function () { noise(0.06, 0.12, 'bandpass', 900, null, null, 4); },
    crumble: function () { noise(0.3, 0.22, 'lowpass', 700); },
    restore: function () { tone(300, 0.15, 'triangle', 0.05, 450); },
    die: function () { tone(520, 0.55, 'sawtooth', 0.12, 70); noise(0.5, 0.25, 'lowpass', 1500); },
    door: function (el) { tone(el === 0 ? 660 : 740, 0.3, 'sine', 0.15); tone(el === 0 ? 990 : 1110, 0.4, 'sine', 0.1, null, AC.currentTime + 0.08); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.45, 'triangle', 0.18, null, AC.currentTime + i * 0.09); tone(f / 2, 0.5, 'sine', 0.08, null, AC.currentTime + i * 0.09); }); },
    click: function () { tone(700, 0.05, 'triangle', 0.1); }
  };
  function sfx(name, a) { if (!AC || !save.sfx) return; try { SFX[name](a); } catch (e) { /* ignore */ } }

  /* generative background music: A minor, slow and warm */
  var mus = { next: 0, step: 0, timer: null, seed: 7 };
  var CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]];
  var mtof = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
  function rnd() { mus.seed = (mus.seed * 16807) % 2147483647; return mus.seed / 2147483647; }
  function startMusic() {
    if (mus.timer) return;
    mus.next = AC.currentTime + 0.2;
    mus.timer = setInterval(schedule, 60);
  }
  function schedule() {
    if (!AC || AC.state !== 'running') return;
    var e8 = 60 / 88 / 2; // eighth notes at 88 bpm
    while (mus.next < AC.currentTime + 0.3) {
      var s = mus.step, bar = Math.floor(s / 8) % CHORDS.length, pos = s % 8, ch = CHORDS[bar], t = mus.next;
      var on = save.music && !BN.muted;
      if (on) {
        if (pos === 0) {
          ch.forEach(function (m) { pad(mtof(m), e8 * 8, t); });
          tone(mtof(ch[0] - 24), e8 * 3.6, 'sine', 0.22, null, t, musBus);
        }
        if (pos === 4) tone(mtof(ch[0] - 24 + (bar % 2 ? 7 : 0)), e8 * 3, 'sine', 0.16, null, t, musBus);
        var pat = (Math.floor(s / 32) % 2) ? [0, 2, 1, 2, 0, 2, 1, 3] : [0, 1, 2, 1, 3, 2, 1, 2];
        var idx = pat[pos], note = idx === 3 ? ch[0] + 12 : ch[idx];
        tone(mtof(note + 12), e8 * 1.6, 'triangle', 0.07, null, t, musBus);
        if (delay) { var dg = AC.createGain(); dg.gain.value = 0.5; }
        if (pos % 2 === 1) noise(0.04, 0.025, 'highpass', 7000, t, musBus);
        if ((pos === 3 || pos === 6) && rnd() < 0.35) {
          var pent = [69, 72, 74, 76, 79, 81, 84], m = pent[Math.floor(rnd() * pent.length)];
          bell(mtof(m), t);
        }
      }
      mus.step++; mus.next += e8;
    }
  }
  function pad(f, dur, t) {
    var o = AC.createOscillator(), o2 = AC.createOscillator(), g = AC.createGain(), lp = AC.createBiquadFilter();
    o.type = 'triangle'; o2.type = 'sawtooth'; o.frequency.value = f; o2.frequency.value = f * 1.003;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(1100, t + dur * 0.5); lp.frequency.linearRampToValueAtTime(600, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.045, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(musBus); o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  function bell(f, t) {
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = 'sine'; o.frequency.value = f * 2;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    o.connect(g); g.connect(musBus); g.connect(delay); o.start(t); o.stop(t + 1.5);
  }
  function applyVolumes() {
    if (!AC) return;
    var pausedDuck = mode === 'paused' ? 0.45 : 1;
    sfxBus.gain.setTargetAtTime(save.sfx ? 0.5 : 0, AC.currentTime, 0.05);
    musBus.gain.setTargetAtTime(save.music ? 0.32 * pausedDuck : 0, AC.currentTime, 0.1);
  }

  /* ---------------- sprites: cached glows ---------------- */
  var glowCache = {};
  function glow(color) {
    if (glowCache[color]) return glowCache[color];
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, color); gr.addColorStop(0.35, color.replace(/[\d.]+\)$/, function (a) { return (parseFloat(a) * 0.45) + ')'; })); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    return (glowCache[color] = c);
  }
  function drawGlow(color, x, y, r, a) { ctx.globalAlpha = a == null ? 1 : a; ctx.drawImage(glow(color), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; }

  /* ---------------- static level layers ---------------- */
  var layers = null;
  function hash(x, y) { var h = (x * 374761393 + y * 668265263) ^ 0x5bf03635; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  function isSolidStatic(c) { return c === '#' || c === 'L' || c === 'W'; }
  function buildLayers(w) {
    var S = Math.min(2, 4096 / Math.max(w.W * T, w.H * T));
    var LW = w.W * T, LH = w.H * T;
    function mk() { var c = document.createElement('canvas'); c.width = Math.ceil(LW * S); c.height = Math.ceil(LH * S); var g = c.getContext('2d'); g.scale(S, S); return { c: c, g: g }; }
    var back = mk(), front = mk();
    var g = back.g;
    // back wall
    var bg = g.createLinearGradient(0, 0, 0, LH); bg.addColorStop(0, '#1b1631'); bg.addColorStop(1, '#110e20');
    g.fillStyle = bg; g.fillRect(0, 0, LW, LH);
    for (var y = 0; y < w.H * 2; y++) for (var x = -1; x < w.W * 1.4; x++) {
      var bw = T * 1.4, bh = T / 2, ox = (y % 2) * bw / 2, px = x * bw + ox, py = y * bh;
      var v = hash(x, y);
      g.fillStyle = 'rgba(' + (60 + v * 18 | 0) + ',' + (50 + v * 14 | 0) + ',' + (92 + v * 20 | 0) + ',' + (0.07 + v * 0.07) + ')';
      g.fillRect(px + 1, py + 1, bw - 2, bh - 2);
      if (v > 0.93) { g.strokeStyle = 'rgba(10,8,20,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(px + 6, py + 3); g.lineTo(px + 14, py + 9); g.lineTo(px + 11, py + bh - 2); g.stroke(); }
    }
    // pipes and portholes
    var rng = (function (s) { return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(w.idx * 97 + 13);
    for (var p = 0; p < 3; p++) {
      var py2 = (2 + rng() * (w.H - 5)) * T, x0 = rng() * LW * 0.3, x1 = x0 + LW * (0.35 + rng() * 0.5);
      g.fillStyle = 'rgba(160,120,70,.20)'; g.fillRect(x0, py2, x1 - x0, 9);
      g.fillStyle = 'rgba(255,220,150,.08)'; g.fillRect(x0, py2 + 1, x1 - x0, 2);
      for (var jx = x0 + 40; jx < x1; jx += 120 + rng() * 80) { g.fillStyle = 'rgba(190,150,90,.25)'; g.fillRect(jx, py2 - 3, 10, 15); }
      if (rng() < 0.6) { g.fillStyle = 'rgba(160,120,70,.18)'; g.fillRect(x1 - 9, py2, 9, LH - py2); }
    }
    for (var q = 0; q < 4; q++) {
      var cx = (2 + rng() * (w.W - 4)) * T, cy = (2 + rng() * (w.H - 6)) * T, r = 22 + rng() * 18;
      g.save(); g.translate(cx, cy);
      g.fillStyle = 'rgba(120,95,60,.25)'; g.beginPath(); g.arc(0, 0, r + 6, 0, 7); g.fill();
      var wg = g.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r); wg.addColorStop(0, 'rgba(140,170,255,.22)'); wg.addColorStop(1, 'rgba(40,40,90,.25)');
      g.fillStyle = wg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
      g.strokeStyle = 'rgba(200,160,100,.3)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.moveTo(0, -r); g.lineTo(0, r); g.stroke();
      g.restore();
    }
    // tiles (front layer)
    var f = front.g;
    for (var ty = 0; ty < w.H; ty++) for (var tx = 0; tx < w.W; tx++) {
      var c = C.tileAt(w, tx, ty), X = tx * T, Y = ty * T;
      if (isSolidStatic(c)) drawStone(f, w, tx, ty, X, Y);
      else if (c === '=') drawCatwalk(f, w, tx, ty, X, Y);
      else if (c === '^') drawSpikes(f, X, Y);
    }
    return { back: back.c, front: front.c, S: S };
  }
  function solidAt(w, tx, ty) { var c = C.tileAt(w, tx, ty); return c === '#' || c === 'L' || c === 'W' || c === 'C' || c === 'I' || c === 'K' || c === 'c'; }
  function drawStone(g, w, tx, ty, X, Y) {
    var v = hash(tx, ty), v2 = hash(ty + 7, tx * 3);
    var up = solidAt(w, tx, ty - 1), dn = solidAt(w, tx, ty + 1), lf = solidAt(w, tx - 1, ty), rt = solidAt(w, tx + 1, ty);
    var r = 92 + v * 16, gg = 80 + v * 12, b = 128 + v * 16;
    g.fillStyle = 'rgb(' + (r | 0) + ',' + (gg | 0) + ',' + (b | 0) + ')'; g.fillRect(X, Y, T, T);
    // one cut stone per tile with a soft bevel
    var gr = g.createLinearGradient(X, Y, X + T, Y + T);
    gr.addColorStop(0, 'rgba(255,255,255,.10)'); gr.addColorStop(1, 'rgba(0,0,0,.22)');
    g.fillStyle = gr; g.fillRect(X + 1, Y + 1, T - 2, T - 2);
    g.fillStyle = 'rgba(255,255,255,.13)'; g.fillRect(X + 1, Y + 1, T - 2, 1.5); g.fillRect(X + 1, Y + 1, 1.5, T - 2);
    g.fillStyle = 'rgba(20,12,40,.45)'; g.fillRect(X, Y + T - 1.5, T, 1.5); g.fillRect(X + T - 1.5, Y, 1.5, T);
    if (v2 > 0.7) { g.fillStyle = 'rgba(30,20,60,.35)'; g.beginPath(); g.moveTo(X + 6 + v * 12, Y + 4); g.lineTo(X + 12 + v * 10, Y + 13); g.lineTo(X + 9 + v * 12, Y + 22); g.lineTo(X + 10 + v * 12, Y + 22); g.lineTo(X + 13 + v * 10, Y + 13); g.lineTo(X + 7 + v * 12, Y + 4); g.fill(); }
    if (v2 < 0.12) { g.fillStyle = 'rgba(120,170,90,.35)'; g.fillRect(X + 3, Y + T - 6, 8 + v * 10, 3); }
    // edges facing open space
    if (!up) {
      g.fillStyle = '#c99a4a'; g.fillRect(X, Y, T, 5);
      g.fillStyle = '#ffe3a1'; g.fillRect(X, Y, T, 1.5);
      g.fillStyle = '#6c4a1f'; g.fillRect(X, Y + 5, T, 2);
      if ((tx % 3) === 1) { g.fillStyle = '#fff0c8'; g.beginPath(); g.arc(X + 16, Y + 2.8, 1.3, 0, 7); g.fill(); }
    }
    if (!dn) { g.fillStyle = 'rgba(10,6,22,.6)'; g.fillRect(X, Y + T - 5, T, 5); }
    if (!lf) { g.fillStyle = 'rgba(255,240,210,.16)'; g.fillRect(X, Y, 2.5, T); }
    if (!rt) { g.fillStyle = 'rgba(10,6,22,.5)'; g.fillRect(X + T - 3.5, Y, 3.5, T); }
  }
  function drawCatwalk(g, w, tx, ty, X, Y) {
    g.fillStyle = '#5b4a33'; g.fillRect(X, Y + 2, T, 7);
    g.fillStyle = '#d7a956'; g.fillRect(X, Y, T, 3);
    g.fillStyle = '#ffe1a0'; g.fillRect(X, Y, T, 1);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(X, Y + 9, T, 2);
    g.strokeStyle = 'rgba(180,140,80,.45)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(X + 4, Y + 9); g.lineTo(X + 16, Y + 18); g.lineTo(X + 28, Y + 9); g.stroke();
    g.fillStyle = '#3a2c1c'; g.beginPath(); g.arc(X + 6, Y + 5, 1.4, 0, 7); g.arc(X + 26, Y + 5, 1.4, 0, 7); g.fill();
  }
  function drawSpikes(g, X, Y) {
    g.fillStyle = '#2a2440'; g.fillRect(X, Y + T - 5, T, 5);
    for (var i = 0; i < 4; i++) {
      var sx = X + i * 8;
      var gr = g.createLinearGradient(sx, Y + T - 16, sx + 8, Y + T);
      gr.addColorStop(0, '#f4f3ff'); gr.addColorStop(1, '#7f7aa0');
      g.fillStyle = gr; g.beginPath(); g.moveTo(sx, Y + T - 4); g.lineTo(sx + 4, Y + T - 17); g.lineTo(sx + 8, Y + T - 4); g.fill();
    }
    g.fillStyle = 'rgba(255,90,110,.35)'; g.fillRect(X, Y + T - 5, T, 1);
  }

  /* ---------------- particles ---------------- */
  var parts = [];
  function puff(x, y, n, o) {
    for (var i = 0; i < n; i++) {
      var a = (o.a != null ? o.a : -Math.PI / 2) + (Math.random() - 0.5) * (o.spread == null ? Math.PI * 2 : o.spread);
      var sp = (o.sp || 120) * (0.4 + Math.random() * 0.8);
      parts.push({ x: x + (Math.random() - 0.5) * (o.w || 0), y: y + (Math.random() - 0.5) * (o.h || 0), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: (o.life || 0.6) * (0.6 + Math.random() * 0.7), size: (o.size || 3) * (0.6 + Math.random() * 0.8), col: o.col, g: o.g == null ? 300 : o.g, add: !!o.add, kind: o.kind || 'dot' });
    }
  }
  function updParts(dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i]; p.life += dt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }
      p.vy += p.g * dt; p.vx *= 1 - dt * 1.5; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    if (parts.length > 900) parts.splice(0, parts.length - 900);
  }
  function drawParts(additive) {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i]; if (p.add !== additive) continue;
      var k = 1 - p.life / p.max;
      ctx.globalAlpha = Math.min(1, k * 1.4);
      ctx.fillStyle = p.col;
      if (p.kind === 'sq') ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + k * 0.6), 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }

  /* ---------------- game state ---------------- */
  var mode = 'boot', world = null, levelIdx = 0, acc = 0, last = 0, time = 0;
  var cam = { x: 0, y: 0, z: 1 }, deadT = 0, winShown = false, winT = 0, bannerTimer = null, demoT = 0;
  var menuWorld = null;

  function loadWorld(i, opts) {
    var w = C.createWorld(i, opts);
    layers = buildLayers(w);
    return w;
  }
  function fitZoom(w) { return Math.min(VW / (w.W * T), VH / (w.H * T)); }
  function snapCam(w) { var t = camTarget(w); cam.x = t.x; cam.y = t.y; cam.z = t.z; }
  function camTarget(w) {
    var z0 = fitZoom(w), a = w.players[0], b = w.players[1];
    if (OVERVIEW) return { x: w.W * T / 2, y: w.H * T / 2, z: z0 };
    if (DEMO && mode === 'play') return { x: Math.max(VW / (2 * z0 * 1.9), (a.x + b.x) / 2 + 40), y: 17.4 * T, z: z0 * 1.9 };
    var minX = Math.min(a.x, b.x), maxX = Math.max(a.x + a.w, b.x + b.w), minY = Math.min(a.y, b.y), maxY = Math.max(a.y + a.h, b.y + b.h);
    var bw = maxX - minX + T * 14, bh = maxY - minY + T * 9;
    var z = Math.max(z0, Math.min(z0 * 1.3, VW / bw, VH / bh));
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    var hw = VW / (2 * z), hh = VH / (2 * z), LW = w.W * T, LH = w.H * T;
    cx = LW <= hw * 2 ? LW / 2 : Math.max(hw, Math.min(LW - hw, cx));
    cy = LH <= hh * 2 ? LH / 2 : Math.max(hh, Math.min(LH - hh, cy));
    return { x: cx, y: cy, z: z };
  }

  function startLevel(i, fromRestart) {
    levelIdx = i;
    world = loadWorld(i, { god: DEMO });
    snapCam(world);
    parts = []; deadT = 0; winShown = false; winT = 0; acc = 0;
    mode = 'play';
    show('menu', false); show('levels', false); show('winOv', false); show('pauseOv', false); show('helpOv', false);
    show('hud', !CLEAN); show('toast', false);
    $('hName').textContent = (i + 1) + ' · ' + LEVELS[i].name;
    updHud();
    if (!DEMO) { BN.levelStart(i + 1); BN.gameplayStart(); }
    if (!CLEAN) showBanner(i, fromRestart);
  }
  function restart(user) { if (user) sfx('click'); startLevel(levelIdx, true); }
  function showBanner(i, short) {
    var b = $('banner'); clearTimeout(bannerTimer);
    $('bNum').textContent = 'Chamber ' + (i + 1) + ' · ' + WINGS[LEVELS[i].wing];
    $('bName').textContent = LEVELS[i].name;
    $('bHint').textContent = LEVELS[i].hint;
    $('bHint').hidden = !!short;
    b.classList.remove('out'); b.hidden = false; void b.offsetWidth;
    bannerTimer = setTimeout(function () { b.classList.add('out'); bannerTimer = setTimeout(function () { b.hidden = true; }, 650); }, short ? 1200 : 4200);
  }
  function show(id, on) { $(id).hidden = !on; }

  function fmt(t) { var m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1); }
  function updHud() {
    if (!world) return;
    $('hE').textContent = world.got[0] + '/' + world.total[0];
    $('hR').textContent = world.got[1] + '/' + world.total[1];
    $('hTime').textContent = fmt(world.time);
    $('hTime').parentNode.classList.toggle('over', world.time > LEVELS[levelIdx].par);
  }

  function pause(on) {
    if (on && mode === 'play') { mode = 'paused'; show('pauseOv', true); BN.gameplayStop(); $('pResume').focus(); applyVolumes(); }
    else if (!on && mode === 'paused') { mode = 'play'; show('pauseOv', false); BN.gameplayStart(); last = performance.now(); applyVolumes(); }
  }

  function starsFor(i, time, allGems) { return 1 + (allGems ? 1 : 0) + (time <= LEVELS[i].par ? 1 : 0); }
  function totalStars() { var n = 0; for (var k in save.done) n += save.done[k].stars || 0; return n; }
  function persist() { BN.save(SAVE_KEY, save); }

  function onWin() {
    var w = world, allGems = w.got[0] === w.total[0] && w.got[1] === w.total[1];
    var st = starsFor(levelIdx, w.time, allGems);
    var prev = save.done[levelIdx];
    var rec = { stars: Math.max(st, prev ? prev.stars : 0), time: prev && prev.time < w.time ? prev.time : w.time, gems: [Math.max(w.got[0], prev ? prev.gems[0] : 0), Math.max(w.got[1], prev ? prev.gems[1] : 0)] };
    save.done[levelIdx] = rec; persist();
    BN.levelComplete(levelIdx + 1); BN.gameplayStop(); BN.score(totalStars(), 'Stars', true);
    if (st === 3) BN.happyTime();
    var last = levelIdx === LEVELS.length - 1;
    $('wNum').textContent = 'Chamber ' + (levelIdx + 1) + ' · ' + LEVELS[levelIdx].name;
    $('wTitle').textContent = last ? 'The Spire is yours!' : (st === 3 ? 'Perfect run!' : 'Chamber cleared!');
    var se = $('wStars'); se.innerHTML = '';
    for (var i = 0; i < 3; i++) { var s = document.createElement('i'); s.textContent = '★'; if (i < st) s.className = 'on'; s.style.animationDelay = (0.15 + i * 0.18) + 's'; se.appendChild(s); }
    var gl = $('wGoals'); gl.innerHTML = '';
    function goal(ok, label, val) { var li = document.createElement('li'); if (ok) li.className = 'ok'; li.innerHTML = '<span class="ck">' + (ok ? '✓' : '') + '</span><span></span><b></b>'; li.children[1].textContent = label; li.children[2].textContent = val; gl.appendChild(li); }
    goal(true, 'Both of you reached your doors', '');
    goal(allGems, 'Collect every gem', 'Ember ' + w.got[0] + '/' + w.total[0] + ' · Ripple ' + w.got[1] + '/' + w.total[1]);
    goal(w.time <= LEVELS[levelIdx].par, 'Beat the target time ' + fmt(LEVELS[levelIdx].par), fmt(w.time));
    $('wNext').hidden = last;
    $('wNext').textContent = 'Next chamber';
    mode = 'won'; winShown = true; show('winOv', true); show('hud', false);
    setTimeout(function () { ($('wNext').hidden ? $('wLevels') : $('wNext')).focus(); }, 50);
  }

  /* ---------------- menus ---------------- */
  function firstOpen() { for (var i = 0; i < LEVELS.length; i++) if (!save.done[i]) return i; return 0; }
  function unlocked(i) { return i === 0 || !!save.done[i - 1] || !!save.done[i]; }
  function showMenu() {
    mode = 'menu'; BN.gameplayStop();
    show('hud', false); show('levels', false); show('winOv', false); show('pauseOv', false); show('banner', false); show('toast', false);
    show('menu', true);
    $('starTotal').textContent = totalStars();
    var nxt = firstOpen();
    $('playBtn').textContent = Object.keys(save.done).length ? 'PLAY · ' + (nxt + 1) : 'PLAY';
    if (!menuWorld) { menuWorld = C.createWorld(1, { god: true }); }
    world = menuWorld; layers = buildLayers(world); demoT = 0; snapCam(world); parts = [];
    setTimeout(function () { $('playBtn').focus(); }, 30);
  }
  function showLevels() {
    mode = 'levels'; BN.gameplayStop();
    show('menu', false); show('winOv', false); show('pauseOv', false); show('hud', false); show('banner', false);
    var box = $('wings'); box.innerHTML = '';
    var nxt = firstOpen();
    for (var wi = 0; wi < WINGS.length; wi++) {
      var sec = document.createElement('div'); sec.className = 'wing';
      var h = document.createElement('h3'); h.textContent = WINGS[wi]; var sm = document.createElement('small'); sm.textContent = 'Chambers ' + (wi * 5 + 1) + '–' + (wi * 5 + 5); h.appendChild(sm); sec.appendChild(h);
      var gridEl = document.createElement('div'); gridEl.className = 'lvgrid';
      for (var i = wi * 5; i < wi * 5 + 5 && i < LEVELS.length; i++) {
        var d = save.done[i], b = document.createElement('button');
        b.className = 'lv' + (i === nxt && unlocked(i) && !d ? ' next' : '');
        b.disabled = !unlocked(i);
        var st = d ? d.stars : 0, stars = '';
        for (var k = 0; k < 3; k++) stars += k < st ? '<i>★</i>' : '★';
        b.innerHTML = '<span class="n">' + (i + 1) + '</span><span class="nm"></span><span class="st">' + stars + '</span>' + (d ? '<span class="bt">' + fmt(d.time) + '</span>' : '');
        b.querySelector('.nm').textContent = LEVELS[i].name;
        b.setAttribute('aria-label', 'Chamber ' + (i + 1) + ', ' + LEVELS[i].name + (b.disabled ? ', locked' : ', ' + st + ' stars'));
        (function (idx) { b.addEventListener('click', function () { sfx('click'); startLevel(idx); }); })(i);
        gridEl.appendChild(b);
      }
      sec.appendChild(gridEl); box.appendChild(sec);
    }
    $('starTotal2').textContent = totalStars();
    show('levels', true);
    var focusBtn = box.querySelector('.lv.next') || box.querySelector('.lv:not(:disabled)');
    if (focusBtn) setTimeout(function () { focusBtn.focus(); }, 30);
  }
  function openHelp() { show('helpOv', true); $('helpClose').focus(); }
  function closeHelp() { show('helpOv', false); save.seenHelp = true; persist(); if (mode === 'menu') $('playBtn').focus(); }
  function setToggle(kind, on) {
    save[kind] = on; persist();
    [kind + 'Tg', kind + 'Tg2'].forEach(function (id) { $(id).setAttribute('aria-pressed', on ? 'true' : 'false'); });
    applyVolumes();
  }

  $('playBtn').addEventListener('click', function () { unlockAudio(); sfx('click'); if (!save.seenHelp) { openHelp(); $('helpClose').dataset.start = '1'; return; } startLevel(firstOpen()); });
  $('levelsBtn').addEventListener('click', function () { unlockAudio(); sfx('click'); showLevels(); });
  $('helpBtn').addEventListener('click', function () { unlockAudio(); sfx('click'); openHelp(); });
  $('helpClose').addEventListener('click', function () { sfx('click'); closeHelp(); if ($('helpClose').dataset.start) { delete $('helpClose').dataset.start; startLevel(firstOpen()); } });
  $('lvBack').addEventListener('click', function () { sfx('click'); showMenu(); });
  $('restartBtn').addEventListener('click', function () { restart(true); cv.focus(); });
  $('pauseBtn').addEventListener('click', function () { sfx('click'); pause(true); });
  $('pResume').addEventListener('click', function () { sfx('click'); pause(false); });
  $('pRestart').addEventListener('click', function () { show('pauseOv', false); restart(true); });
  $('pLevels').addEventListener('click', function () { sfx('click'); showLevels(); });
  $('pMenu').addEventListener('click', function () { sfx('click'); showMenu(); });
  $('wLevels').addEventListener('click', function () { sfx('click'); showLevels(); });
  $('wRetry').addEventListener('click', function () { sfx('click'); startLevel(levelIdx); });
  $('wNext').addEventListener('click', function () { sfx('click'); startLevel(Math.min(levelIdx + 1, LEVELS.length - 1)); });
  ['musicTg', 'musicTg2'].forEach(function (id) { $(id).addEventListener('click', function () { unlockAudio(); setToggle('music', !save.music); }); });
  ['sfxTg', 'sfxTg2'].forEach(function (id) { $(id).addEventListener('click', function () { unlockAudio(); setToggle('sfx', !save.sfx); sfx('click'); }); });
  document.addEventListener('pointerdown', function () { unlockAudio(); });

  /* ---------------- events → sound and particles ---------------- */
  var DEATH = { lava: ' boiled away in the lava', water: ' was put out by the water', spikes: ' hit the spikes', saw: ' was caught by a saw', fall: ' fell out of the spire' };
  function handleEvents(w) {
    for (var i = 0; i < w.ev.length; i++) {
      var e = w.ev[i];
      if (w === menuWorld && e.t !== 'jump' && e.t !== 'land') continue;
      switch (e.t) {
        case 'jump': if (w !== menuWorld) sfx('jump', e.el); puff(e.x, e.y, 5, { col: e.el ? '#9fe3ff' : '#ffb05c', a: -Math.PI / 2, spread: 2.4, sp: 70, life: 0.35, size: 2.5, g: 200 }); break;
        case 'land': if (w !== menuWorld) sfx('land'); puff(e.x, e.y, 7, { col: e.el ? '#bfeaff' : '#ffc47a', a: -Math.PI / 2, spread: 2.8, sp: 80, life: 0.3, size: 2.4, g: 300 }); break;
        case 'gem': sfx('gem', e.el); puff(e.x, e.y, 18, { col: e.el ? '#9fe8ff' : '#ffd36a', sp: 160, life: 0.6, size: 2.6, g: 0, add: true }); break;
        case 'plateOn': sfx('plateOn'); break;
        case 'plateOff': sfx('plateOff'); break;
        case 'lever': sfx('lever'); puff(e.x, e.y, 6, { col: '#ffe3a0', sp: 90, life: 0.3, size: 2, add: true }); break;
        case 'gate': sfx('gate'); break;
        case 'lift': sfx('lift'); break;
        case 'melt': sfx('melt'); puff(e.x, e.y, 16, { col: '#dff6ff', sp: 110, life: 0.7, size: 3, g: 200, w: 26, h: 26 }); puff(e.x, e.y, 8, { col: 'rgba(230,240,255,.6)', sp: 40, life: 1, size: 6, g: -80, w: 20, h: 20 }); break;
        case 'douse': sfx('douse'); puff(e.x, e.y, 14, { col: 'rgba(200,200,210,.7)', sp: 50, life: 1.1, size: 7, g: -90, w: 26, h: 26 }); puff(e.x, e.y, 10, { col: '#ff8a3a', sp: 120, life: 0.4, size: 2, add: true }); break;
        case 'crack': sfx('crack'); puff(e.x, e.y, 4, { col: '#8a7fb0', a: Math.PI / 2, spread: 2, sp: 50, life: 0.4, size: 2, kind: 'sq' }); break;
        case 'crumble': sfx('crumble'); puff(e.x, e.y, 14, { col: '#6e6494', sp: 90, life: 0.9, size: 4, g: 700, w: 28, h: 28, kind: 'sq' }); break;
        case 'restore': sfx('restore'); puff(e.x, e.y, 8, { col: '#b8a6ff', sp: 40, life: 0.5, size: 2, g: 0, w: 28, h: 28, add: true }); break;
        case 'door': sfx('door', e.el); break;
        case 'die':
          sfx('die');
          puff(e.x, e.y, 34, e.el ? { col: '#7fd0ff', sp: 260, life: 0.9, size: 3.5, g: 500 } : { col: '#ff8a3a', sp: 240, life: 0.8, size: 3, g: -60, add: true });
          puff(e.x, e.y, 14, { col: 'rgba(210,210,225,.6)', sp: 60, life: 1.3, size: 8, g: -70 });
          if (w !== menuWorld && !DEMO) { var t = $('toast'); t.textContent = (e.el ? 'Ripple' : 'Ember') + (DEATH[e.why] || ' was lost') + '. Try again!'; t.hidden = false; }
          break;
        case 'win': sfx('win'); break;
      }
    }
    w.ev.length = 0;
  }

  /* ---------------- demo bots (menu and autoplay) ---------------- */
  function demoInputs(w, t) {
    var out = [{ l: false, r: false, j: false }, { l: false, r: false, j: false }];
    if (DEMO && mode === 'play') {
      var e = w.players[0], r = w.players[1];
      out[0].r = t > 0.15; out[1].r = t > 0.45;
      out[0].j = (e.x > 9.2 * T && e.x < 10.2 * T) || (e.x > 13.3 * T && e.x < 14 * T) || (e.x > 20.6 * T && e.x < 21.2 * T);
      out[1].j = (r.x > 7.3 * T && r.x < 8 * T) || (r.x > 15.4 * T && r.x < 16.2 * T) || (r.x > 20.8 * T && r.x < 21.4 * T);
    } else if (w.idx === 1) {
      var ph = t % 16;
      out[0].l = ph < 7.5; out[0].r = ph >= 8 && ph < 15.5;
      out[1].r = ph < 7.5; out[1].l = ph >= 8 && ph < 15.5;
      out[0].j = Math.floor(t * 1.3) % 3 === 0 && (t * 1.3 % 1) < 0.25;
      out[1].j = Math.floor(t * 1.1 + 1) % 3 === 0 && (t * 1.1 % 1) < 0.25;
    }
    return out;
  }

  /* ---------------- drawing ---------------- */
  function drawBackground(w, t) {
    var g = ctx.createLinearGradient(0, 0, 0, VH);
    g.addColorStop(0, '#1a1430'); g.addColorStop(1, '#0d0a1a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    // big slow gears in the distance
    ctx.save();
    for (var i = 0; i < 4; i++) {
      var gx = ((i * 0.31 + 0.12) * VW) - (cam.x * 0.05) % 200, gy = ((i % 2) * 0.55 + 0.25) * VH - cam.y * 0.04, r = 90 + i * 30;
      drawGear(gx, gy, r, t * (i % 2 ? 0.05 : -0.04), 'rgba(90,70,140,.10)', 12 + i * 2);
    }
    ctx.restore();
  }
  function drawGear(x, y, r, a, col, teeth) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = col; ctx.beginPath();
    for (var i = 0; i < teeth * 2; i++) { var ang = i / (teeth * 2) * Math.PI * 2, rr = i % 2 ? r : r * 0.86; ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr); }
    ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(0, 0, r * 0.35, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }

  function render(w, t) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawBackground(w, t);
    var z = cam.z;
    ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (VW / 2 - cam.x * z), DPR * (VH / 2 - cam.y * z));
    var LW = w.W * T, LH = w.H * T;
    ctx.drawImage(layers.back, 0, 0, LW, LH);
    // light shafts
    ctx.globalCompositeOperation = 'lighter';
    for (var s = 0; s < 3; s++) {
      var sx = ((s * 0.37 + 0.15) * LW + Math.sin(t * 0.1 + s) * 30);
      var gr = ctx.createLinearGradient(sx, 0, sx + 260, LH);
      gr.addColorStop(0, 'rgba(180,160,255,0.06)'); gr.addColorStop(1, 'rgba(180,160,255,0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx + 90, 0); ctx.lineTo(sx + 330, LH); ctx.lineTo(sx + 170, LH); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    // tracks for movers and saws
    w.movers.forEach(function (m) { if (m.kind !== 'gate') drawTrack(m); });
    w.saws.forEach(function (sv) { if (sv.len > 1) { ctx.strokeStyle = 'rgba(20,14,40,.6)'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(sv.ax, sv.ay); ctx.lineTo(sv.bx, sv.by); ctx.stroke(); ctx.strokeStyle = 'rgba(160,140,200,.25)'; ctx.lineWidth = 2; ctx.stroke(); } });
    w.movers.forEach(function (m) { if (m.kind === 'gate') drawGate(m, w); });
    ctx.drawImage(layers.front, 0, 0, LW, LH);
    drawDynTiles(w, t);
    w.doors.forEach(function (d) { drawDoor(d, w, t); });
    w.fans.forEach(function (f) { drawFan(f, w, t); });
    w.plates.forEach(drawPlate);
    w.levers.forEach(drawLever);
    w.movers.forEach(function (m) { if (m.kind !== 'gate') drawPlatform(m, w, t); });
    w.boxes.forEach(drawBox);
    w.gems.forEach(function (g) { if (!g.got) drawGem(g, t); });
    w.saws.forEach(function (sv) { drawSaw(sv); });
    var fade = w.won || (w.winT > 0) ? Math.max(0, 1 - winT * 1.6) : 1;
    w.players.forEach(function (p) { if (!(w.dead && w.dead.who === p.el)) drawPlayer(p, w, t, fade); });
    drawLiquids(w, t);
    drawParts(false);
    // glows
    ctx.globalCompositeOperation = 'lighter';
    drawLiquidGlow(w, t);
    w.players.forEach(function (p) {
      if (w.dead && w.dead.who === p.el) return;
      var cx = p.x + p.w / 2, cy = p.y + p.h / 2;
      if (p.el === 0) drawGlow('rgba(255,140,50,0.55)', cx, cy, 95 + Math.sin(t * 9) * 4, 0.55 * fade);
      else drawGlow('rgba(80,180,255,0.45)', cx, cy, 75, 0.45 * fade);
    });
    w.gems.forEach(function (g) { if (!g.got) drawGlow(g.el ? 'rgba(90,190,255,0.6)' : 'rgba(255,170,60,0.6)', g.x, g.y + Math.sin(t * 2.5 + g.t) * 3, 34, 0.6); });
    w.doors.forEach(function (d) { if (d.open > 0.02) drawGlow(d.el ? 'rgba(90,190,255,0.6)' : 'rgba(255,150,60,0.6)', d.x + d.w / 2, d.y + d.h * 0.55, 60, d.open * 0.6); });
    w.plates.forEach(function (p) { if (p.on) drawGlow(hexA(CHC[p.ch], 0.6), p.x + p.w / 2, p.y + 2, 26, 0.6); });
    drawParts(true);
    ctx.globalCompositeOperation = 'source-over';
    // vignette
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var vg = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.35, VW / 2, VH / 2, Math.max(VW, VH) * 0.75);
    vg.addColorStop(0, 'rgba(5,3,12,0)'); vg.addColorStop(1, 'rgba(5,3,12,.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, VW, VH);
    if (w.dead) { ctx.fillStyle = 'rgba(40,0,10,' + Math.min(0.35, w.dead.t * 0.5) + ')'; ctx.fillRect(0, 0, VW, VH); }
  }
  function hexA(hex, a) { var n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }

  function drawTrack(m) {
    var x0 = m.ax + m.w / 2, y0 = m.ay + m.h / 2, x1 = m.bx + m.w / 2, y1 = m.by + m.h / 2;
    if (Math.abs(x0 - x1) + Math.abs(y0 - y1) < 1) return;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(15,10,30,.55)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = m.ch ? hexA(CHC[m.ch], 0.22) : 'rgba(200,170,110,.18)'; ctx.lineWidth = 2; ctx.stroke();
  }
  function drawGate(m, w) {
    var x = m.x, y = m.y;
    ctx.fillStyle = '#2b2546'; ctx.fillRect(x + 3, y, m.w - 6, m.h);
    for (var i = 0; i < 3; i++) {
      var bx = x + 6 + i * ((m.w - 12) / 2.2);
      var gr = ctx.createLinearGradient(bx, 0, bx + 6, 0); gr.addColorStop(0, '#9c96c4'); gr.addColorStop(1, '#4d4775');
      ctx.fillStyle = gr; ctx.fillRect(bx, y, 5, m.h);
    }
    var col = CHC[m.ch] || '#ccc';
    for (var yy = y + 10; yy < y + m.h - 4; yy += 26) { ctx.fillStyle = '#3a3460'; ctx.fillRect(x + 2, yy, m.w - 4, 6); ctx.fillStyle = col; ctx.fillRect(x + 4, yy + 2, m.w - 8, 2); }
    ctx.fillStyle = col; ctx.fillRect(x + 2, y + m.h - 5, m.w - 4, 5);
    if (m.need === 'all') { ctx.fillStyle = '#120f22'; ctx.fillRect(x + m.w / 2 - 6, y + m.h - 22, 12, 12); ctx.fillStyle = col; ctx.fillRect(x + m.w / 2 - 4, y + m.h - 20, 3, 8); ctx.fillRect(x + m.w / 2 + 1, y + m.h - 20, 3, 8); }
  }
  function drawPlatform(m, w, t) {
    var x = m.x, y = m.y, col = m.ch ? CHC[m.ch] : '#e2b85c';
    var h = Math.min(m.h, 16);
    var gr = ctx.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, '#8f86bd'); gr.addColorStop(1, '#4a4372');
    ctx.fillStyle = gr; roundRect(x, y, m.w, h, 4); ctx.fill();
    ctx.fillStyle = col; ctx.fillRect(x + 4, y + 2, m.w - 8, 2);
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x + 4, y, m.w - 8, 1);
    if (m.h > 16) {
      ctx.fillStyle = '#2b2546'; ctx.fillRect(x + 6, y + h, m.w - 12, m.h - h);
      ctx.strokeStyle = 'rgba(160,150,210,.35)'; ctx.lineWidth = 2; ctx.beginPath();
      for (var k = x + 10; k < x + m.w - 10; k += 14) { ctx.moveTo(k, y + h); ctx.lineTo(k + 7, y + m.h); }
      ctx.stroke();
    }
    // lamps
    var lit = m.ch ? m.p > 0.01 && m.p < 0.99 : true;
    for (var i = 0; i < 2; i++) {
      var lx = i ? x + m.w - 9 : x + 9;
      ctx.fillStyle = lit ? col : hexA(col, 0.4); ctx.beginPath(); ctx.arc(lx, y + h / 2 + 1, 3, 0, 7); ctx.fill();
    }
    if (!m.ch) { // little cogs at both ends
      for (var j = 0; j < 2; j++) { ctx.save(); ctx.translate(j ? x + m.w : x, y + h / 2); ctx.rotate(t * 3 * (j ? -1 : 1)); ctx.fillStyle = '#c9a04f'; ctx.beginPath(); for (var q = 0; q < 12; q++) { var a = q / 12 * Math.PI * 2, r = q % 2 ? 7 : 5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.fill(); ctx.fillStyle = '#3a2c1c'; ctx.beginPath(); ctx.arc(0, 0, 2, 0, 7); ctx.fill(); ctx.restore(); }
    }
  }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath(); }
  function drawPlate(p) {
    var col = CHC[p.ch] || '#fff', d = p.on ? 4 : 0;
    ctx.fillStyle = '#3a3156'; ctx.fillRect(p.x - 3, p.y + p.h - 3, p.w + 6, 3);
    ctx.fillStyle = p.on ? col : hexA(col, 0.75); roundRect(p.x, p.y + d, p.w, p.h - d, 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(p.x + 2, p.y + d, p.w - 4, 1.5);
  }
  function drawLever(l) {
    var bx = l.x + 16, by = l.y + 32, col = CHC[l.ch] || '#fff';
    var ang = l.a * 0.7;
    ctx.save(); ctx.translate(bx, by - 6);
    ctx.rotate(ang); ctx.strokeStyle = '#d9d2f0'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -20); ctx.stroke();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, -21, 5, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(-1.5, -22.5, 1.6, 0, 7); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#4a4270'; roundRect(bx - 11, by - 9, 22, 9, 4); ctx.fill();
    ctx.fillStyle = l.on ? col : '#2a2446'; ctx.fillRect(bx - 6, by - 6, 12, 2);
  }
  function drawDoor(d, w, t) {
    var x = d.x + 4, y = d.y + 2, dw = d.w - 8, dh = d.h - 2, el = d.el;
    var main = el ? '#3fb8ff' : '#ff7a2f';
    ctx.save();
    ctx.beginPath(); ctx.moveTo(x, y + dh); ctx.lineTo(x, y + 14); ctx.quadraticCurveTo(x + dw / 2, y - 10, x + dw, y + 14); ctx.lineTo(x + dw, y + dh); ctx.closePath();
    ctx.fillStyle = '#0d0a19'; ctx.fill();
    ctx.clip();
    var ig = ctx.createLinearGradient(0, y, 0, y + dh); ig.addColorStop(0, el ? 'rgba(120,210,255,.9)' : 'rgba(255,190,90,.9)'); ig.addColorStop(1, el ? 'rgba(30,80,200,.4)' : 'rgba(200,60,20,.4)');
    ctx.globalAlpha = 0.25 + d.open * 0.75; ctx.fillStyle = ig; ctx.fillRect(x, y - 10, dw, dh + 10); ctx.globalAlpha = 1;
    var o = d.open * (dw / 2 - 2);
    var pg = ctx.createLinearGradient(x, 0, x + dw, 0); pg.addColorStop(0, '#4a4170'); pg.addColorStop(0.5, '#6d64a0'); pg.addColorStop(1, '#4a4170');
    ctx.fillStyle = pg;
    ctx.fillRect(x - o, y - 10, dw / 2, dh + 10); ctx.fillRect(x + dw / 2 + o, y - 10, dw / 2, dh + 10);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(x + dw / 2 - 1 - o, y - 10, 2, dh + 10); ctx.fillRect(x + dw / 2 - 1 + o, y - 10, 2, dh + 10);
    ctx.restore();
    // frame
    ctx.strokeStyle = '#e2b85c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x, y + dh); ctx.lineTo(x, y + 14); ctx.quadraticCurveTo(x + dw / 2, y - 10, x + dw, y + 14); ctx.lineTo(x + dw, y + dh); ctx.stroke();
    // emblem
    ctx.save(); ctx.translate(x + dw / 2, y + 6); ctx.fillStyle = main;
    if (el === 0) { ctx.beginPath(); ctx.moveTo(0, -7); ctx.quadraticCurveTo(7, 0, 4, 6); ctx.quadraticCurveTo(0, 9, -4, 6); ctx.quadraticCurveTo(-7, 0, 0, -7); ctx.fill(); ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(0, 3, 2.4, 0, 7); ctx.fill(); }
    else { ctx.beginPath(); ctx.moveTo(0, -7); ctx.quadraticCurveTo(7, 2, 0, 7); ctx.quadraticCurveTo(-7, 2, 0, -7); ctx.fill(); ctx.fillStyle = '#d8f6ff'; ctx.beginPath(); ctx.arc(-1.5, 2, 1.8, 0, 7); ctx.fill(); }
    ctx.restore();
    if (d.inside) { ctx.fillStyle = main; ctx.globalAlpha = 0.5 + Math.sin(t * 8) * 0.3; ctx.fillRect(x + 4, y + dh - 3, dw - 8, 3); ctx.globalAlpha = 1; }
  }
  function drawFan(f, w, t) {
    var col = f.ch ? CHC[f.ch] : '#e2b85c';
    f.spin += (f.on ? 0.5 : 0.02);
    // housing
    ctx.fillStyle = '#3a3358'; roundRect(f.x - 2, f.base - 10, f.w + 4, 10, 3); ctx.fill();
    ctx.fillStyle = '#8f86bd'; ctx.fillRect(f.x, f.base - 10, f.w, 2);
    ctx.strokeStyle = 'rgba(15,10,30,.8)'; ctx.lineWidth = 2; ctx.beginPath();
    for (var i = 0; i < 6; i++) { var px = f.x + ((i / 6 + f.spin * 0.05) % 1) * f.w; ctx.moveTo(px, f.base - 8); ctx.lineTo(px + 4, f.base - 1); }
    ctx.stroke();
    ctx.fillStyle = f.on ? col : hexA(col, 0.35); ctx.fillRect(f.x + f.w / 2 - 5, f.base - 4, 10, 2);
    if (f.on) {
      ctx.globalCompositeOperation = 'lighter';
      var h = f.base - f.top;
      for (var k = 0; k < 7; k++) {
        var ph = ((t * 0.9 + k / 7) % 1), yy = f.base - 10 - ph * h, xx = f.x + 6 + ((k * 37) % Math.max(1, f.w - 12));
        ctx.strokeStyle = 'rgba(220,230,255,' + (0.18 * (1 - ph)) + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(xx + Math.sin(t * 6 + k) * 3, yy); ctx.lineTo(xx + Math.sin(t * 6 + k + 1) * 3, yy - 22); ctx.stroke();
      }
      var fg = ctx.createLinearGradient(0, f.base, 0, f.top);
      fg.addColorStop(0, 'rgba(200,220,255,.10)'); fg.addColorStop(1, 'rgba(200,220,255,0)');
      ctx.fillStyle = fg; ctx.fillRect(f.x, f.top, f.w, f.base - f.top - 10);
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  function drawBox(b) {
    var x = b.x, y = b.y, s = b.w;
    var gr = ctx.createLinearGradient(x, y, x, y + s); gr.addColorStop(0, '#a8743e'); gr.addColorStop(1, '#6e4421');
    ctx.fillStyle = gr; ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = '#4a2c12'; ctx.lineWidth = 2; ctx.strokeRect(x + 1, y + 1, s - 2, s - 2);
    ctx.beginPath(); ctx.moveTo(x + 3, y + 3); ctx.lineTo(x + s - 3, y + s - 3); ctx.moveTo(x + s - 3, y + 3); ctx.lineTo(x + 3, y + s - 3); ctx.stroke();
    ctx.fillStyle = '#e2b85c'; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (c) { ctx.fillRect(x + c[0] * (s - 7), y + c[1] * (s - 7), 7, 7); });
    ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(x + 2, y + 2, s - 4, 2);
  }
  function drawGem(g, t) {
    var y = g.y + Math.sin(t * 2.5 + g.t) * 3, x = g.x, s = 9 + Math.sin(t * 3 + g.t) * 0.6;
    var c1 = g.el ? '#eafcff' : '#fff3b0', c2 = g.el ? '#3fb8ff' : '#ff8a2f', c3 = g.el ? '#1c4fc0' : '#c2361b';
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = c3; ctx.beginPath(); ctx.moveTo(0, -s * 1.2); ctx.lineTo(s, 0); ctx.lineTo(0, s * 1.2); ctx.lineTo(-s, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c2; ctx.beginPath(); ctx.moveTo(0, -s * 1.2); ctx.lineTo(s, 0); ctx.lineTo(0, s * 0.3); ctx.lineTo(-s, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(0, -s * 1.2); ctx.lineTo(s * 0.45, -s * 0.2); ctx.lineTo(0, 0); ctx.lineTo(-s * 0.45, -s * 0.2); ctx.closePath(); ctx.fill();
    var sh = (t * 0.7 + g.t) % 3; if (sh < 0.4) { ctx.globalAlpha = 1 - sh / 0.4; ctx.fillStyle = '#fff'; ctx.fillRect(-1, -s * 1.6, 2, s * 3.2); ctx.fillRect(-s * 1.2, -1, s * 2.4, 2); ctx.globalAlpha = 1; }
    ctx.restore();
  }
  function drawSaw(sv) {
    ctx.save(); ctx.translate(sv.x, sv.y); ctx.rotate(sv.rot);
    var r = sv.r;
    ctx.fillStyle = '#c9c6dc'; ctx.beginPath();
    for (var i = 0; i < 24; i++) { var a = i / 24 * Math.PI * 2, rr = i % 2 ? r : r * 0.8; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a86a6'; ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, 7); ctx.fill();
    ctx.fillStyle = '#e04a5f'; ctx.beginPath(); ctx.arc(0, 0, r * 0.26, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, r * 0.45, 0.3, 1.6); ctx.stroke();
    ctx.restore();
  }
  function drawDynTiles(w, t) {
    var x0 = Math.max(0, Math.floor((cam.x - VW / 2 / cam.z) / T) - 1), x1 = Math.min(w.W - 1, Math.ceil((cam.x + VW / 2 / cam.z) / T) + 1);
    var y0 = Math.max(0, Math.floor((cam.y - VH / 2 / cam.z) / T) - 1), y1 = Math.min(w.H - 1, Math.ceil((cam.y + VH / 2 / cam.z) / T) + 1);
    for (var ty = y0; ty <= y1; ty++) for (var tx = x0; tx <= x1; tx++) {
      var c = w.tiles[ty][tx], X = tx * T, Y = ty * T, st = w.ts[tx + ',' + ty];
      if (c === 'C') {
        var sh = st && st.c > 0 ? (Math.random() - 0.5) * 3 : 0;
        ctx.fillStyle = '#4b4270'; ctx.fillRect(X + sh, Y, T, T);
        ctx.fillStyle = '#6a5f95'; ctx.fillRect(X + sh, Y, T, 4);
        ctx.strokeStyle = 'rgba(20,12,40,.7)'; ctx.lineWidth = 1.5; ctx.beginPath();
        ctx.moveTo(X + sh + 8, Y + 4); ctx.lineTo(X + sh + 14, Y + 14); ctx.lineTo(X + sh + 10, Y + 24); ctx.moveTo(X + sh + 14, Y + 14); ctx.lineTo(X + sh + 24, Y + 18); ctx.lineTo(X + sh + 22, Y + 30);
        ctx.stroke();
        ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(X + sh, Y + T - 3, T, 3);
      } else if (c === 'c') {
        ctx.strokeStyle = 'rgba(150,130,220,.22)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.strokeRect(X + 1.5, Y + 1.5, T - 3, T - 3); ctx.setLineDash([]);
      } else if (c === 'I') {
        var m = st ? st.m / C.P.melt : 0;
        var gi = ctx.createLinearGradient(X, Y, X + T, Y + T); gi.addColorStop(0, '#f2fbff'); gi.addColorStop(1, '#8fd2f5');
        ctx.globalAlpha = 0.92 - m * 0.4; ctx.fillStyle = gi; ctx.fillRect(X + 1, Y + 1, T - 2, T - 2); ctx.globalAlpha = 1;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(X + 6, Y + 8); ctx.lineTo(X + 14, Y + 14); ctx.lineTo(X + 22, Y + 6); ctx.moveTo(X + 14, Y + 14); ctx.lineTo(X + 14, Y + 26); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(X + 3, Y + 3, T - 10, 2);
        ctx.strokeStyle = 'rgba(70,140,200,.6)'; ctx.strokeRect(X + 1.5, Y + 1.5, T - 3, T - 3);
      } else if (c === 'K') {
        ctx.fillStyle = '#2a1a1e'; ctx.fillRect(X + 1, Y + 1, T - 2, T - 2);
        var pulse = 0.55 + Math.sin(t * 3 + tx * 1.3 + ty) * 0.25;
        ctx.strokeStyle = 'rgba(255,' + (110 + pulse * 60 | 0) + ',40,' + pulse + ')'; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(X + 4, Y + 10); ctx.lineTo(X + 12, Y + 14); ctx.lineTo(X + 18, Y + 8); ctx.lineTo(X + 28, Y + 12); ctx.moveTo(X + 12, Y + 14); ctx.lineTo(X + 10, Y + 24); ctx.lineTo(X + 20, Y + 28); ctx.stroke();
        ctx.fillStyle = 'rgba(255,120,40,.35)'; ctx.fillRect(X + 2, Y + T - 5, T - 4, 3);
        if (Math.random() < 0.02) puff(X + 16, Y + 4, 1, { col: 'rgba(120,110,120,.5)', a: -Math.PI / 2, spread: 0.6, sp: 25, life: 1.4, size: 5, g: -30, w: 20 });
        if (Math.random() < 0.03) puff(X + 16, Y + 8, 1, { col: '#ffb04a', a: -Math.PI / 2, spread: 0.8, sp: 50, life: 0.6, size: 1.6, g: -40, w: 24, add: true });
      }
    }
  }
  function drawLiquids(w, t) {
    for (var ty = 0; ty < w.H; ty++) {
      var row = w.tiles[ty];
      for (var tx = 0; tx < w.W; tx++) {
        var c = row[tx]; if (c !== 'L' && c !== 'W') continue;
        var X = tx * T, Y = ty * T, lava = c === 'L';
        var gr = ctx.createLinearGradient(0, Y - 4, 0, Y + T);
        if (lava) { gr.addColorStop(0, '#ffe066'); gr.addColorStop(0.25, '#ff8a1f'); gr.addColorStop(1, '#b3200e'); }
        else { gr.addColorStop(0, 'rgba(190,240,255,.95)'); gr.addColorStop(0.25, 'rgba(60,170,255,.9)'); gr.addColorStop(1, 'rgba(20,60,170,.95)'); }
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.moveTo(X, Y + T);
        for (var i = 0; i <= 8; i++) {
          var xx = X + i * 4, wx = tx * 8 + i;
          var yy = Y - 3 + Math.sin(wx * 0.55 + t * (lava ? 2.2 : 3.4)) * (lava ? 1.6 : 2.2) + Math.sin(wx * 0.23 - t * 1.7) * 1.2;
          ctx.lineTo(xx, yy);
        }
        ctx.lineTo(X + T, Y + T); ctx.closePath(); ctx.fill();
        // surface shine
        ctx.fillStyle = lava ? 'rgba(255,250,200,.55)' : 'rgba(255,255,255,.55)';
        var sx = X + ((t * (lava ? 8 : 18) + tx * 11) % T);
        ctx.fillRect(sx, Y - 1, 5, 1.5);
        if (lava) {
          // crust blobs
          ctx.fillStyle = 'rgba(120,20,10,.45)'; var bx = X + ((tx * 13 + Math.floor(t * 0.5) * 7) % 26); ctx.fillRect(bx, Y + 12, 6, 3);
          if (Math.random() < 0.012) puff(X + Math.random() * T, Y, 2, { col: '#ffc04a', a: -Math.PI / 2, spread: 0.9, sp: 90, life: 0.7, size: 2, g: 260, add: true });
        } else {
          if (Math.random() < 0.006) puff(X + Math.random() * T, Y + 20, 1, { col: 'rgba(210,245,255,.7)', a: -Math.PI / 2, spread: 0.3, sp: 25, life: 0.8, size: 2, g: -20 });
        }
        // neighbours that are solid get a rim so the pool looks set into the floor
        if (row[tx - 1] !== c) { ctx.fillStyle = '#c99a4a'; ctx.fillRect(X - 1, Y - 3, 3, 9); }
        if (row[tx + 1] !== c) { ctx.fillStyle = '#c99a4a'; ctx.fillRect(X + T - 2, Y - 3, 3, 9); }
      }
    }
  }
  function drawLiquidGlow(w, t) {
    for (var ty = 0; ty < w.H; ty++) {
      var row = w.tiles[ty];
      for (var tx = 0; tx < w.W; tx += 1) {
        if (row[tx] === 'L') drawGlow('rgba(255,120,30,0.5)', tx * T + 16, ty * T, 52 + Math.sin(t * 2 + tx) * 4, 0.5);
        else if (row[tx] === 'W' && tx % 2 === 0) drawGlow('rgba(60,150,255,0.35)', tx * T + 16, ty * T, 40, 0.35);
      }
    }
  }

  function drawPlayer(p, w, t, fade) {
    var cx = p.x + p.w / 2, by = p.y + p.h;
    var speed = Math.abs(p.vx), run = p.ground && speed > 30;
    p.anim += (run ? speed / 235 : 0.2) * 0.016 * 12;
    p.land = Math.max(0, p.land - 0.08);
    var stretch = p.ground ? 1 : Math.max(0.88, Math.min(1.14, 1 - p.vy / 4000));
    var sy = stretch * (1 - p.land * 0.22), sx = 1 / Math.sqrt(sy);
    var bob = run ? Math.abs(Math.sin(p.anim)) * 2 : Math.sin(t * 3 + p.el) * 0.8;
    var lean = Math.max(-0.18, Math.min(0.18, p.vx / 1400));
    ctx.save(); ctx.globalAlpha = fade;
    ctx.translate(cx, by); ctx.rotate(lean); ctx.scale(sx, sy);
    // feet
    var fc = p.el ? '#1f5fd0' : '#c0391b';
    var f1 = run ? Math.sin(p.anim) * 4 : 0;
    ctx.fillStyle = fc;
    ctx.beginPath(); ctx.ellipse(-5 + f1, -2.5, 4.2, 2.6, 0, 0, 7); ctx.ellipse(5 - f1, -2.5, 4.2, 2.6, 0, 0, 7); ctx.fill();
    ctx.translate(0, -bob);
    if (p.el === 0) drawEmber(p, t); else drawRipple(p, t);
    ctx.restore();
    // particles trail
    if (Math.random() < (p.el === 0 ? 0.5 : 0.18)) {
      if (p.el === 0) puff(cx + (Math.random() - 0.5) * 10, p.y + 2, 1, { col: Math.random() < 0.5 ? '#ffd23f' : '#ff7a2f', a: -Math.PI / 2, spread: 0.9, sp: 70, life: 0.55, size: 1.8, g: -60, add: true });
      else if (speed > 40 || !p.ground) puff(cx - p.face * 6, p.y + p.h * 0.6, 1, { col: 'rgba(150,220,255,.85)', a: Math.PI / 2, spread: 1, sp: 30, life: 0.5, size: 1.8, g: 500 });
    }
  }
  function eyes(p, t, y, col) {
    var lx = p.face * 2.2 + Math.max(-1.5, Math.min(1.5, p.vx / 150));
    var blink = ((t + p.el * 1.7) % 3.6) < 0.12 ? 0.15 : 1;
    var ly = p.vy < -200 ? -1.5 : (p.vy > 200 ? 1.2 : 0);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(-4 + lx * 0.6, y, 3.1, 4 * blink, 0, 0, 7); ctx.ellipse(4 + lx * 0.6, y, 3.1, 4 * blink, 0, 0, 7); ctx.fill();
    if (blink > 0.5) {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(-4 + lx, y + ly, 1.8, 0, 7); ctx.arc(4 + lx, y + ly, 1.8, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-3.4 + lx, y + ly - 0.8, 0.6, 0, 7); ctx.arc(4.6 + lx, y + ly - 0.8, 0.6, 0, 7); ctx.fill();
    }
  }
  function drawEmber(p, t) {
    // flame crown
    var fl = function (dx, h, w, ph, col) {
      var s = Math.sin(t * 13 + ph) * 2.2, s2 = Math.sin(t * 9 + ph * 2) * 1.5;
      ctx.fillStyle = col; ctx.beginPath();
      ctx.moveTo(dx - w, -16); ctx.quadraticCurveTo(dx - w * 0.6 + s2, -16 - h * 0.6, dx + s - p.vx / 60, -16 - h);
      ctx.quadraticCurveTo(dx + w * 0.7 + s2, -16 - h * 0.5, dx + w, -16); ctx.closePath(); ctx.fill();
    };
    fl(-6, 12 + Math.sin(t * 7) * 2, 5, 0, '#ff5a1f'); fl(6, 13 + Math.sin(t * 8 + 1) * 2, 5, 2, '#ff5a1f'); fl(0, 20 + Math.sin(t * 6 + 2) * 3, 7, 4, '#ff7a2f');
    fl(0, 12 + Math.sin(t * 10) * 2, 4, 5, '#ffd23f');
    // body
    var g = ctx.createRadialGradient(-3, -14, 2, 0, -11, 15);
    g.addColorStop(0, '#fff6c2'); g.addColorStop(0.45, '#ffb340'); g.addColorStop(1, '#e2421a');
    ctx.fillStyle = g; ctx.beginPath();
    ctx.moveTo(-11, -4); ctx.quadraticCurveTo(-13, -20, 0, -23); ctx.quadraticCurveTo(13, -20, 11, -4); ctx.quadraticCurveTo(0, 1, -11, -4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(-5, -17, 3, 2, -0.5, 0, 7); ctx.fill();
    eyes(p, t, -12, '#3a1206');
    // cheeks
    ctx.fillStyle = 'rgba(255,80,40,.5)'; ctx.beginPath(); ctx.arc(-8, -8, 1.8, 0, 7); ctx.arc(8, -8, 1.8, 0, 7); ctx.fill();
  }
  function drawRipple(p, t) {
    // wave curl on top
    var w1 = Math.sin(t * 5) * 1.5;
    ctx.fillStyle = '#7fd6ff'; ctx.beginPath();
    ctx.moveTo(-10, -18); ctx.quadraticCurveTo(-8, -30 + w1, 3, -31 + w1); ctx.quadraticCurveTo(12, -31, 10, -24);
    ctx.quadraticCurveTo(8, -20, 4, -23); ctx.quadraticCurveTo(7, -27, 2, -26); ctx.quadraticCurveTo(-4, -24, -2, -18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d8f6ff'; ctx.beginPath(); ctx.arc(-3, -27 + w1 * 0.5, 1.8, 0, 7); ctx.fill();
    // body
    var g = ctx.createRadialGradient(-4, -15, 2, 0, -11, 15);
    g.addColorStop(0, '#e8fbff'); g.addColorStop(0.45, '#56c4ff'); g.addColorStop(1, '#1d5fd8');
    ctx.fillStyle = g; ctx.beginPath();
    var wob = Math.sin(t * 6) * 0.8;
    ctx.moveTo(-11, -4); ctx.quadraticCurveTo(-13 - wob, -19, -2, -23); ctx.quadraticCurveTo(12 + wob, -21, 11, -4); ctx.quadraticCurveTo(0, 1, -11, -4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.ellipse(-5, -17, 3, 2, -0.5, 0, 7); ctx.fill();
    eyes(p, t, -12, '#0b2350');
    ctx.fillStyle = 'rgba(160,230,255,.6)'; ctx.beginPath(); ctx.arc(-8, -8, 1.8, 0, 7); ctx.arc(8, -8, 1.8, 0, 7); ctx.fill();
  }

  /* ---------------- main loop ---------------- */
  var STEP = 1 / 120;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; time += dt;
    if (!world) return;
    var w = world;
    if (mode === 'play' || mode === 'menu' || mode === 'levels' || mode === 'won') {
      if (mode !== 'won' || !w.won) {
        acc += dt; var n = 0;
        while (acc >= STEP && n < 10) {
          var inp = (mode === 'menu' || mode === 'levels' || DEMO) ? demoInputs(w, demoT) : inputs();
          C.step(w, inp, STEP); demoT += STEP; acc -= STEP; n++;
        }
        if (n >= 10) acc = 0;
      }
      handleEvents(w);
      updParts(dt);
      if (mode === 'play') {
        updHud();
        if (w.dead) {
          deadT += dt;
          if (deadT > 1.25) { show('toast', false); startLevel(levelIdx, true); return; }
        }
        if (w.winT > 0 || w.won) winT += dt;
        if (w.won && !winShown && winT > 0.9) onWin();
      }
      if (mode === 'won') winT += dt;
      if (DEMO && mode === 'play' && w.players[1].x > 26 * T) { startLevel(0, true); return; }
      var tg = camTarget(w), k = Math.min(1, dt * 3.2);
      cam.x += (tg.x - cam.x) * k; cam.y += (tg.y - cam.y) * k; cam.z += (tg.z - cam.z) * Math.min(1, dt * 1.8);
    } else if (mode === 'paused') {
      last = now;
    }
    render(w, time);
  }

  if (params.get('debug') === '1') window.__er = { get world() { return world; }, win: function () { if (world) { world.won = true; } } };
  BN.onPause(function (p) { if (p && mode === 'play') pause(true); });
  BN.onMute(function () { applyVolumes(); });

  BN.ready(function () {
    var s = BN.load(SAVE_KEY, null);
    if (s && typeof s === 'object') { save.done = s.done || {}; save.music = s.music !== false; save.sfx = s.sfx !== false; save.seenHelp = !!s.seenHelp; }
    setToggle('music', save.music); setToggle('sfx', save.sfx);
    var lv = parseInt(params.get('lvl'), 10);
    if (DEMO) { startLevel(0); }
    else if (lv >= 1 && lv <= LEVELS.length) { save.seenHelp = true; startLevel(lv - 1); }
    else showMenu();
    BN.loaded();
    last = performance.now();
    requestAnimationFrame(frame);
  });
})();
