/* Liar's Ledge: rendering, input, menus and saves. Beatnivo Games, all rights reserved. */
(function () {
  'use strict';
  var E = window.LLEngine, LV = window.LLLevels.levels, T = E.T, W = E.W, H = E.H, N = LV.length;
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('cv'), st = BN.stage(cv, W, H), ctx = st.ctx;
  var autoplay = BN.params.get('autoplay') === '1';

  /* ---------- save data ---------- */
  var save = { unlocked: 1, best: {}, run: 0 };
  function loadSave() {
    var s = BN.load('ll', null);
    if (s && typeof s === 'object') {
      save.unlocked = Math.max(1, Math.min(N, s.unlocked | 0 || 1));
      save.best = s.best && typeof s.best === 'object' ? s.best : {};
      save.run = s.run | 0;
      save.cleared = s.cleared | 0;
    }
  }
  function writeSave() { BN.save('ll', save); }

  /* ---------- state ---------- */
  var mode = 'title', lvl = 0, S = null, deaths = 0, runDeaths = 0, fx = [], shake = 0, msg = null, intro = 0, winT = 0;
  var stars = [];
  for (var i = 0; i < 70; i++) stars.push({ x: Math.random() * W, y: Math.random() * H * 0.8, r: Math.random() * 1.6 + 0.3, p: Math.random() * 6 });

  function startLevel(n, keepDeaths) {
    lvl = n; S = E.create(LV[n]); fx = []; msg = null; winT = 0;
    if (!keepDeaths) { deaths = 0; intro = 110; }
    $('hLvl').textContent = (n + 1) + ' / ' + N;
    $('hName').textContent = LV[n].name;
    $('hDeaths').textContent = deaths;
    if (!keepDeaths) BN.levelStart(n + 1);
  }

  function play(n) {
    if (n === 0 && mode !== 'game') runDeaths = 0;
    hideOverlays(); mode = 'game'; $('hud').hidden = false; showPad(true);
    startLevel(n, false);
    BN.gameplayStart();
    BN.focus(cv);
  }

  function hideOverlays() { ['titleOv', 'levelsOv', 'endOv'].forEach(function (id) { $(id).hidden = true; }); }
  function openLevels() {
    mode = 'menu'; hideOverlays(); BN.gameplayStop(); showPad(false);
    var g = $('grid'); g.innerHTML = '';
    var cleared = 0;
    for (var n = 0; n < N; n++) {
      var b = document.createElement('button'); b.className = 'lv'; b.type = 'button';
      var best = save.best[n];
      if (best !== undefined) { b.classList.add('done'); cleared++; }
      b.innerHTML = '<b>' + (n + 1) + '</b><small>' + (best !== undefined ? best + ' ☠' : (n < save.unlocked ? 'new' : '')) + '</small>';
      b.setAttribute('aria-label', 'Level ' + (n + 1) + ': ' + LV[n].name + (best !== undefined ? ', best ' + best + ' deaths' : ''));
      b.title = LV[n].name;
      if (n >= save.unlocked) b.disabled = true;
      (function (k) { b.addEventListener('click', function () { play(k); }); })(n);
      g.appendChild(b);
    }
    $('sum').textContent = cleared + ' of ' + N + ' levels cleared' + (save.cleared ? ' · fewest deaths for the full run: ' + save.run : '');
    $('levelsOv').hidden = false;
    var first = g.querySelector('.lv:not(:disabled)'); if (first) BN.focus(first);
  }
  function openTitle() {
    mode = 'title'; hideOverlays(); $('titleOv').hidden = false; $('hud').hidden = true; showPad(false);
    $('playBtn').textContent = save.unlocked > 1 ? 'Continue' : 'Play';
    BN.focus($('playBtn'));
  }

  /* ---------- input ---------- */
  var touch = { l: false, r: false, j: false }, prevJ = false;
  function readInput() {
    var l = BN.anyKey(['ArrowLeft', 'KeyA']) || touch.l;
    var r = BN.anyKey(['ArrowRight', 'KeyD']) || touch.r;
    var j = BN.anyKey(['Space', 'ArrowUp', 'KeyW', 'KeyZ']) || touch.j;
    var inp = { l: l, r: r, j: j, jp: j && !prevJ };
    prevJ = j;
    return inp;
  }

  var isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  if (isTouch) document.documentElement.classList.add('touch');
  function showPad(on) { $('pad').hidden = !(on && isTouch); }
  window.addEventListener('touchstart', function () {
    if (!isTouch) { isTouch = true; document.documentElement.classList.add('touch'); if (mode === 'game') showPad(true); }
  }, { passive: true });

  (function setupPad() {
    var dpad = $('dpad'), jb = $('jumpBtn'), ptrs = {};
    var bl = dpad.querySelector('[data-d="l"]'), br = dpad.querySelector('[data-d="r"]');
    function update() {
      var l = false, r = false, rect = dpad.getBoundingClientRect(), mid = rect.left + rect.width / 2;
      Object.keys(ptrs).forEach(function (k) { if (ptrs[k] < mid) l = true; else r = true; });
      touch.l = l; touch.r = r; bl.classList.toggle('on', l); br.classList.toggle('on', r);
    }
    dpad.addEventListener('pointerdown', function (e) { e.preventDefault(); try { dpad.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } ptrs[e.pointerId] = e.clientX; update(); BN.audio.resume(); });
    dpad.addEventListener('pointermove', function (e) { if (ptrs[e.pointerId] !== undefined) { ptrs[e.pointerId] = e.clientX; update(); } });
    function upD(e) { delete ptrs[e.pointerId]; update(); }
    dpad.addEventListener('pointerup', upD); dpad.addEventListener('pointercancel', upD); dpad.addEventListener('lostpointercapture', upD);
    var jp = {};
    function jupd() { touch.j = Object.keys(jp).length > 0; jb.classList.toggle('on', touch.j); }
    jb.addEventListener('pointerdown', function (e) { e.preventDefault(); try { jb.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } jp[e.pointerId] = 1; jupd(); BN.audio.resume(); });
    function upJ(e) { delete jp[e.pointerId]; jupd(); }
    jb.addEventListener('pointerup', upJ); jb.addEventListener('pointercancel', upJ); jb.addEventListener('lostpointercapture', upJ);
  })();

  window.addEventListener('keydown', function (e) {
    if (mode === 'game') {
      if (e.code === 'KeyR') { restart(); }
      else if (e.code === 'Escape' || e.code === 'KeyP') { openLevels(); }
    } else if (mode === 'menu' && e.code === 'Escape') { openTitle(); }
    else if (mode === 'title' && (e.code === 'Space' || e.code === 'Enter') && document.activeElement === document.body) { e.preventDefault(); play(Math.min(save.unlocked, N) - 1); }
  });

  function restart() { if (mode !== 'game' || !S || S.won) return; if (!S.dead) { onDeath('restart'); } }

  $('playBtn').addEventListener('click', function () { play(Math.min(save.unlocked, N) - 1); });
  $('pickBtn').addEventListener('click', openLevels);
  $('backBtn').addEventListener('click', openTitle);
  $('levelsBtn').addEventListener('click', openLevels);
  $('restartBtn').addEventListener('click', function () { restart(); BN.focus(cv); });
  $('againBtn').addEventListener('click', function () { runDeaths = 0; mode = 'title'; play(0); });
  $('endLevelsBtn').addEventListener('click', openLevels);
  var sb = $('soundBtn');
  function syncSound() { sb.classList.toggle('off', !!BN.muted || localMute); }
  var localMute = false;
  sb.addEventListener('click', function () { localMute = !localMute; syncSound(); BN.focus(cv); });
  BN.onMute(syncSound);

  /* ---------- sound ---------- */
  function snd(kind, v) {
    if (localMute || autoplay) return;
    var A = BN.audio;
    if (kind === 'jump') A.tone(420, 0.09, 'square', 0.035, 720);
    else if (kind === 'land') A.noise(0.05, 0.03);
    else if (kind === 'die') { A.noise(0.28, 0.12); A.tone(260, 0.35, 'sawtooth', 0.05, 50); }
    else if (kind === 'trap') A.tone(150, 0.14, 'triangle', 0.08, 90);
    else if (kind === 'thud') A.noise(0.16, 0.14);
    else if (kind === 'win') { A.tone(660, 0.1, 'triangle', 0.07); setTimeout(function () { A.tone(880, 0.1, 'triangle', 0.07); }, 90); setTimeout(function () { A.tone(1320, 0.22, 'triangle', 0.06); }, 180); }
    else if (kind === 'msg') { A.tone(300, 0.08, 'square', 0.04); setTimeout(function () { A.tone(240, 0.12, 'square', 0.04); }, 80); }
  }

  /* ---------- deaths and wins ---------- */
  var TAUNTS = ['Classic.', 'It lied.', 'Again!', 'Ouch.', 'Trust no floor.', 'So close.', 'Nope.', 'Bold move.', 'Did not see that coming?', 'Rude.'];
  function onDeath(why) {
    if (why !== 'restart') {
      burst(S.p.x + S.p.w / 2, S.p.y + S.p.h / 2, '#fff4e0', 26); burst(S.p.x + S.p.w / 2, S.p.y + S.p.h / 2, '#ff6b6b', 14);
      shake = 10; snd('die');
      msg = { text: TAUNTS[(deaths * 7 + lvl * 3) % TAUNTS.length], t: 0, small: true };
    }
    if (why === 'restart') { startLevel(lvl, true); return; }
    deaths++; runDeaths++;
    $('hDeaths').textContent = deaths;
    var pill = document.querySelector('.dth'); pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump');
  }

  function onWin() {
    snd('win');
    var prev = save.best[lvl];
    save.best[lvl] = prev === undefined ? deaths : Math.min(prev, deaths);
    if (lvl + 2 > save.unlocked) save.unlocked = Math.min(N, lvl + 2);
    var cleared = Object.keys(save.best).length;
    BN.levelComplete(lvl + 1);
    BN.score(cleared, 'Levels cleared', true);
    writeSave();
  }

  function next() {
    if (lvl + 1 >= N) {
      mode = 'end'; BN.gameplayStop(); showPad(false);
      if (!save.cleared || runDeaths < save.run) { save.run = runDeaths; save.cleared = 1; writeSave(); }
      $('endDeaths').textContent = runDeaths;
      $('endOv').hidden = false; BN.focus($('againBtn'));
      BN.happyTime();
      return;
    }
    startLevel(lvl + 1, false);
  }

  /* ---------- effects ---------- */
  function burst(x, y, col, n) {
    for (var k = 0; k < n; k++) {
      var a = Math.random() * Math.PI * 2, v = Math.random() * 6 + 1.5;
      fx.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, life: 40 + Math.random() * 25, col: col, s: Math.random() * 4 + 2 });
    }
  }
  function dust(x, y, n) {
    for (var k = 0; k < n; k++) fx.push({ x: x + (Math.random() - 0.5) * 16, y: y, vx: (Math.random() - 0.5) * 2.4, vy: -Math.random() * 1.5, life: 18 + Math.random() * 10, col: 'rgba(214,204,255,.7)', s: Math.random() * 3 + 1.5 });
  }

  /* ---------- simulation tick ---------- */
  var demo = null, demoI = 0, demoN = 0;
  var demoLvl = Math.max(0, Math.min(N - 1, (parseInt(BN.params.get('level'), 10) || 3) - 1));
  function demoInput() {
    if (!demo) { demo = (window.LLDemos || {})[lvl] || [[600, '']]; demoI = 0; demoN = 0; }
    var seg = demo[demoI] || [60, ''];
    var k = seg[1];
    if (++demoN >= seg[0]) { demoI++; demoN = 0; }
    var j = k.indexOf('j') >= 0, o = { l: k.indexOf('l') >= 0, r: k.indexOf('r') >= 0, j: j, jp: j && !prevJ };
    prevJ = j; return o;
  }

  function tick() {
    if (mode !== 'game' || !S) return;
    if (intro > 0) intro--;
    var inp = autoplay ? demoInput() : readInput();
    var evs = E.step(S, inp);
    for (var k = 0; k < evs.length; k++) {
      var ev = evs[k];
      if (ev.t === 'jump') { snd('jump'); dust(S.p.x + 9, S.p.y + 24, 5); }
      else if (ev.t === 'land') { snd('land'); dust(S.p.x + 9, S.p.y + 24, 4); }
      else if (ev.t === 'trap') snd('trap');
      else if (ev.t === 'thud') { snd('thud'); shake = Math.max(shake, 7); dust(ev.e.x + ev.e.w / 2, ev.e.y + ev.e.h, 10); }
      else if (ev.t === 'msg') { snd('msg'); msg = { text: ev.text, t: 0 }; }
      else if (ev.t === 'die') onDeath(ev.why);
      else if (ev.t === 'win') onWin();
    }
    if (S.dead && S.deadT > 48) { if (autoplay) { demo = null; startLevel(lvl, false); } else startLevel(lvl, true); }
    if (S.won) { winT++; if (winT > 55) { if (autoplay) { demo = null; startLevel(lvl, false); } else next(); } }
    for (k = fx.length - 1; k >= 0; k--) { var f = fx[k]; f.x += f.vx; f.y += f.vy; f.vy += 0.25; f.vx *= 0.98; if (--f.life <= 0) fx.splice(k, 1); }
    if (shake > 0) shake *= 0.85; if (shake < 0.3) shake = 0;
    if (msg) { msg.t++; if (msg.t > 150) msg = null; }
  }

  /* ---------- drawing ---------- */
  var C = { bg0: '#1b1433', bg1: '#2e2153', body: '#3a2d6e', body2: '#33275f', lip: '#7cf5d0', lip2: '#4fc7a6', spike: '#ff5470', spike2: '#c22a4a', door: '#ffcc4d' };
  var frame = 0;

  function drawBg() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, C.bg0); g.addColorStop(1, C.bg1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    /* far hills */
    ctx.fillStyle = 'rgba(124,245,208,.05)';
    ctx.beginPath(); ctx.moveTo(0, 360);
    for (var x = 0; x <= W; x += 40) ctx.lineTo(x, 330 + Math.sin(x * 0.012) * 30 + Math.sin(x * 0.031) * 12);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
    for (var k = 0; k < stars.length; k++) {
      var s = stars[k], a = 0.35 + 0.35 * Math.sin(frame * 0.03 + s.p);
      ctx.fillStyle = 'rgba(244,239,255,' + a.toFixed(2) + ')';
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }
    /* moon */
    ctx.fillStyle = 'rgba(255,240,210,.85)'; ctx.beginPath(); ctx.arc(820, 92, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.bg0; ctx.beginPath(); ctx.arc(808, 84, 24, 0, Math.PI * 2); ctx.fill();
  }

  function tileBlock(x, y, w, h, topOpen, style) {
    if (style === 'crusher') {
      ctx.fillStyle = '#6f7598'; ctx.fillRect(x, y, w, h);
      ctx.save(); ctx.beginPath(); ctx.rect(x, y + h - 10, w, 10); ctx.clip();
      ctx.fillStyle = '#ffcc4d'; ctx.fillRect(x, y + h - 10, w, 10);
      ctx.fillStyle = '#2a2440';
      for (var sx = x - 10; sx < x + w; sx += 14) { ctx.beginPath(); ctx.moveTo(sx, y + h); ctx.lineTo(sx + 7, y + h - 10); ctx.lineTo(sx + 14, y + h - 10); ctx.lineTo(sx + 7, y + h); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(x, y, w, 4);
      ctx.fillStyle = '#3d4160'; ctx.fillRect(x + 8, y + 10, 5, 5); ctx.fillRect(x + w - 13, y + 10, 5, 5);
      return;
    }
    if (style === 'press') {
      ctx.fillStyle = '#4a3f6e'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = 'rgba(0,0,0,.18)';
      for (var px = x; px < x + w; px += 60) ctx.fillRect(px, y, 2, h);
      ctx.fillStyle = '#ffcc4d'; ctx.fillRect(x, y + h - 6, w, 6);
      return;
    }
    if (style === 'lift') {
      ctx.fillStyle = '#4b3c8c'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#ffcc4d'; ctx.fillRect(x, y, w, 5);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x + 6, y + 12, w - 12, 4);
      return;
    }
    ctx.fillStyle = C.body; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = C.body2;
    for (var by = y + 15; by < y + h; by += 30) for (var bx = x + ((by / 30 | 0) % 2 ? 0 : 15); bx < x + w; bx += 30) ctx.fillRect(bx, by, 2, 12);
    if (topOpen) {
      ctx.fillStyle = C.lip2; ctx.fillRect(x, y, w, 8);
      ctx.fillStyle = C.lip; ctx.fillRect(x, y, w, 5);
    }
  }

  function isSolid(r, c) { return r >= 0 && r < E.ROWS && c >= 0 && c < E.COLS && S.grid[r][c] === 1; }

  function drawTiles() {
    var g = S.grid;
    for (var r = 0; r < E.ROWS; r++) for (var c = 0; c < E.COLS; c++) {
      if (!g[r][c]) continue;
      var border = r === 0 || c === 0 || c === E.COLS - 1;
      if (border && !(r > 0 && !isSolid(r - 1, c) && r >= 1)) {
        ctx.fillStyle = '#140f26'; ctx.fillRect(c * T, r * T, T, T); continue;
      }
      tileBlock(c * T, r * T, T, T, !isSolid(r - 1, c), '');
      if (!isSolid(r, c - 1) && c > 0) { ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(c * T, r * T + 5, 3, T - 5); }
      if (!isSolid(r, c + 1) && c < E.COLS - 1) { ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(c * T + T - 3, r * T + 5, 3, T - 5); }
    }
  }

  function drawSpikes(e) {
    var n, k, x = e.x, y = e.y;
    ctx.fillStyle = C.spike;
    ctx.beginPath();
    if (e.dir === 'up' || e.dir === 'down') {
      n = Math.max(1, Math.round(e.w / 15));
      var sw = e.w / n;
      for (k = 0; k < n; k++) {
        if (e.dir === 'up') { ctx.moveTo(x + k * sw, y + e.h); ctx.lineTo(x + k * sw + sw / 2, y); ctx.lineTo(x + (k + 1) * sw, y + e.h); }
        else { ctx.moveTo(x + k * sw, y); ctx.lineTo(x + k * sw + sw / 2, y + e.h); ctx.lineTo(x + (k + 1) * sw, y); }
      }
    } else {
      n = Math.max(1, Math.round(e.h / 15));
      var shh = e.h / n;
      for (k = 0; k < n; k++) {
        if (e.dir === 'left') { ctx.moveTo(x + e.w, y + k * shh); ctx.lineTo(x, y + k * shh + shh / 2); ctx.lineTo(x + e.w, y + (k + 1) * shh); }
        else { ctx.moveTo(x, y + k * shh); ctx.lineTo(x + e.w, y + k * shh + shh / 2); ctx.lineTo(x, y + (k + 1) * shh); }
      }
    }
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    if (e.dir === 'up') for (k = 0; k < n; k++) ctx.fillRect(x + k * sw + sw / 2 - 1, y + 3, 2, 4);
  }

  function drawSaw(e) {
    ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(e.rot);
    var r = e.r, teeth = 12;
    ctx.fillStyle = '#c9cde3'; ctx.beginPath();
    for (var k = 0; k < teeth * 2; k++) { var a = k / (teeth * 2) * Math.PI * 2, rr = k % 2 ? r * 0.78 : r; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8c92b4'; ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = C.spike; ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawDoor(e) {
    var x = e.x, y = e.y, w = e.w, h = e.h;
    var glow = 0.5 + 0.25 * Math.sin(frame * 0.08);
    ctx.save();
    ctx.shadowColor = 'rgba(255,204,77,' + glow.toFixed(2) + ')'; ctx.shadowBlur = 18;
    ctx.fillStyle = C.door;
    ctx.beginPath(); ctx.moveTo(x - 3, y + h); ctx.lineTo(x - 3, y + 12); ctx.arc(x + w / 2, y + 12, w / 2 + 3, Math.PI, 0); ctx.lineTo(x + w + 3, y + h); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#1c1338';
    ctx.beginPath(); ctx.moveTo(x + 3, y + h); ctx.lineTo(x + 3, y + 13); ctx.arc(x + w / 2, y + 13, w / 2 - 3, Math.PI, 0); ctx.lineTo(x + w - 3, y + h); ctx.fill();
    ctx.fillStyle = 'rgba(255,204,77,.35)';
    for (var k = 0; k < 3; k++) { var yy = y + h - ((frame * 0.6 + k * 12) % 30) - 4; ctx.fillRect(x + 8 + k * 6, yy, 2, 2); }
    ctx.fillStyle = C.door; ctx.beginPath(); ctx.arc(x + w - 9, y + h / 2 + 6, 2.2, 0, Math.PI * 2); ctx.fill();
  }

  function drawPlayer() {
    var p = S.p;
    if (S.dead) return;
    var x = p.x + p.w / 2, y = p.y + p.h;
    var sq = 1, sx = 1;
    if (!p.ground) { sq = 1 + Math.min(0.18, Math.abs(p.vy) * 0.015); sx = 1 / sq; }
    var wobble = p.ground && Math.abs(p.vx) > 0.5 ? Math.sin(frame * 0.5) * 1.5 : 0;
    var scale = S.won ? Math.max(0, 1 - winT / 25) : 1;
    ctx.save(); ctx.translate(x, y); ctx.scale(sx * scale, sq * scale);
    /* legs */
    ctx.fillStyle = '#2a1f4d';
    var step = p.ground && Math.abs(p.vx) > 0.5 ? Math.sin(frame * 0.5) * 3 : 0;
    ctx.fillRect(-6 + step, -5, 4, 5); ctx.fillRect(2 - step, -5, 4, 5);
    /* body */
    ctx.fillStyle = '#fff4e0';
    roundRect(-10, -26 + wobble * 0.3, 20, 22, 7); ctx.fill();
    /* scarf */
    ctx.fillStyle = '#ff6b6b'; ctx.fillRect(-10, -12, 20, 4);
    var tail = Math.sin(frame * 0.25) * 2;
    ctx.beginPath(); ctx.moveTo(-p.face * 9, -12); ctx.lineTo(-p.face * (17 + Math.abs(p.vx)), -10 + tail); ctx.lineTo(-p.face * 9, -8); ctx.fill();
    /* eyes */
    ctx.fillStyle = '#1b1433';
    var ex = p.face * 3;
    var blink = (frame % 180) < 6 ? 1 : 5;
    ctx.fillRect(ex - 5, -21, 3, blink); ctx.fillRect(ex + 2, -21, 3, blink);
    ctx.restore();
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }

  function drawText(text, x, y, size, col, alpha) {
    ctx.save(); ctx.globalAlpha = alpha; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 ' + size + 'px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillText(text, x + 2, y + 3);
    ctx.fillStyle = col; ctx.fillText(text, x, y);
    ctx.restore();
  }

  function draw() {
    frame++;
    ctx.save();
    if (shake) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    drawBg();
    if (!S) { ctx.restore(); return; }
    var k, e;
    /* hazards sit behind the ground so popping spikes rise out of it */
    for (k = 0; k < S.ents.length; k++) { e = S.ents[k]; if (e.visible && e.kind === 'spike') drawSpikes(e); }
    drawTiles();
    for (k = 0; k < S.ents.length; k++) {
      e = S.ents[k];
      if (e.kind !== 'block' || !e.w) continue;
      var ox = e.shake ? (Math.random() - 0.5) * 3 : 0;
      if (e.ghost) {
        if (!e.active) continue;
        if (e.revealed) { ctx.globalAlpha = 0.55; tileBlock(e.x, e.y, e.w, e.h, true, ''); ctx.globalAlpha = 1; }
        else { ctx.fillStyle = 'rgba(124,245,208,' + (0.05 + 0.03 * Math.sin(frame * 0.05)).toFixed(3) + ')'; ctx.fillRect(e.x, e.y, e.w, 4); }
        continue;
      }
      if (!e.visible) continue;
      if (e.style === 'crusher') { ctx.fillStyle = '#5b5f80'; ctx.fillRect(e.x + e.w / 2 - 2, 30, 4, Math.max(0, e.y - 30)); }
      tileBlock(e.x + ox, e.y, e.w, e.h, true, e.style);
    }
    for (k = 0; k < S.ents.length; k++) { e = S.ents[k]; if (e.visible && e.kind === 'door') drawDoor(e); }
    if (coverFx) {
      ctx.strokeStyle = 'rgba(255,204,77,.7)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      [[0, 0], [10, 14], [-4, 28]].forEach(function (o) { ctx.beginPath(); ctx.moveTo(858 + o[0], 330 + o[1]); ctx.lineTo(832 + o[0], 330 + o[1]); ctx.stroke(); });
      ctx.fillStyle = '#ff5470'; ctx.font = '900 34px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', 571, 286);
    }
    for (k = 0; k < S.ents.length; k++) { e = S.ents[k]; if (e.visible && e.kind === 'saw') drawSaw(e); }
    drawPlayer();
    for (k = 0; k < fx.length; k++) { var f = fx[k]; ctx.globalAlpha = Math.min(1, f.life / 20); ctx.fillStyle = f.col; ctx.fillRect(f.x - f.s / 2, f.y - f.s / 2, f.s, f.s); }
    ctx.globalAlpha = 1;
    if (S.mods.reverse) {
      ctx.fillStyle = 'rgba(255,84,112,' + (0.05 + 0.03 * Math.sin(frame * 0.1)).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();

    if (!document.documentElement.classList.contains('clean')) {
      if (intro > 0) {
        var a = Math.min(1, intro / 25, (110 - intro) / 12 + 0.2);
        drawText('Level ' + (lvl + 1), W / 2, 150, 22, '#7cf5d0', a);
        drawText(LV[lvl].name, W / 2, 192, 44, '#f4efff', a);
        drawText(LV[lvl].hint, W / 2, 236, 18, '#cfc6ef', a);
      }
      if (msg) {
        var ma = Math.min(1, msg.t / 6, (150 - msg.t) / 20);
        drawText(msg.text, W / 2, msg.small ? 130 : 120, msg.small ? 30 : 38, msg.small ? '#ffb3c0' : '#ffcc4d', ma);
      }
      if (S.won) drawText('Escaped!', W / 2, 160, 46, '#7cf5d0', Math.min(1, winT / 8));
    }
  }

  /* ---------- store cover: a staged moment with every kind of lie at once ---------- */
  function coverScene() {
    hideOverlays(); mode = 'cover'; $('hud').hidden = true; $('coverTxt').hidden = false;
    var rows = [];
    for (var r = 0; r < E.ROWS; r++) {
      var row = '';
      for (var c = 0; c < E.COLS; c++) row += (r === 0 || c === 0 || c === E.COLS - 1 || (r >= 14 && !(c >= 15 && c <= 17))) ? '#' : '.';
      rows.push(row);
    }
    rows[13] = rows[13].substr(0, 29) + 'D' + rows[13].substr(30);
    S = E.create({ name: 'cover', map: rows, ents: [
      { x: 15, y: 16.3, w: 3, h: 4 },
      { kind: 'spike', dir: 'up', x: 20, y: 13, w: 2 },
      { x: 24, y: 9.2, w: 2, h: 2, style: 'crusher' },
      { kind: 'saw', x: 13.2, y: 6.3, r: 0.8 }
    ] });
    S.ents.forEach(function (e) { if (e.kind === 'door') { e.y -= 52; e.x += 6; } if (e.kind === 'saw') e.rot = 0.4; });
    S.p.x = 562; S.p.y = 300; S.p.vy = -6; S.p.ground = false; S.p.face = 1; S.p.vx = 4;
    coverFx = true;
    dust(15 * T + 45, 14 * T + 4, 18); fx.forEach(function (f) { f.life = 60; f.y -= Math.random() * 30; });
  }
  var coverFx = false;

  /* ---------- loop ---------- */
  var last = 0, acc = 0, STEP = 1000 / 60;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!last) last = ts;
    var dt = Math.min(100, ts - last); last = ts;
    if (BN.paused) return;
    acc += dt;
    var n = 0;
    while (acc >= STEP && n < 5) { tick(); acc -= STEP; n++; }
    if (n === 5) acc = 0;
    draw();
  }

  BN.ready(function () {
    loadSave();
    syncSound();
    if (BN.params.get('cover')) {
      coverScene();
    } else if (autoplay) {
      hideOverlays(); mode = 'game'; $('hud').hidden = !!BN.params.get('clean');
      startLevel(demoLvl, false); intro = 0;
    } else {
      openTitle();
      S = E.create(LV[0]);
    }
    requestAnimationFrame(loop);
    BN.loaded();
  });
})();
