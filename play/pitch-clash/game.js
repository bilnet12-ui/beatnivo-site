/* Pitch Clash — Beatnivo original, MIT licensed */
(function () {
  'use strict';
  var W = 960, H = 540;
  var st = BN.stage(document.getElementById('c'), W, H);
  var ctx = st.ctx;
  var L = 40, R = W - 40, T = 40, B = H - 40, GOAL = 150, MID = H / 2;
  var MATCH = 120;
  var mode = 'cpu', state = 'menu', clock = MATCH, score = [0, 0], pause = 0, msg = '';
  var ball, p1, p2, k1, k2;
  var joy = { active: false, id: null, sx: 0, sy: 0, dx: 0, dy: 0 };

  function reset(kickTo) {
    ball = { x: W / 2, y: MID, vx: 0, vy: 0, r: 9 };
    p1 = { x: W / 2 - 120, y: MID, vx: 0, vy: 0, r: 16, team: 0, cd: 0 };
    p2 = { x: W / 2 + 120, y: MID, vx: 0, vy: 0, r: 16, team: 1, cd: 0 };
    k1 = { x: L + 22, y: MID, r: 15, team: 0, vx: 0, vy: 0 };
    k2 = { x: R - 22, y: MID, r: 15, team: 1, vx: 0, vy: 0 };
    if (kickTo === 0) p1.x = W / 2 - 40; else if (kickTo === 1) p2.x = W / 2 + 40;
  }

  function start(m) {
    mode = m; score = [0, 0]; clock = MATCH; reset(); state = 'play'; pause = 1.2; msg = 'Kick-off';
    document.getElementById('menu').hidden = true; document.getElementById('done').hidden = true;
    BN.gameplayStart();
  }

  function input(p, which) {
    var x = 0, y = 0, shoot = false;
    if (which === 'p1') {
      x = (BN.key('KeyD') ? 1 : 0) - (BN.key('KeyA') ? 1 : 0);
      y = (BN.key('KeyS') ? 1 : 0) - (BN.key('KeyW') ? 1 : 0);
      shoot = BN.hit('Space');
      if (mode === 'cpu') {
        x += (BN.key('ArrowRight') ? 1 : 0) - (BN.key('ArrowLeft') ? 1 : 0);
        y += (BN.key('ArrowDown') ? 1 : 0) - (BN.key('ArrowUp') ? 1 : 0);
        shoot = shoot || BN.hit('Enter') || BN.hit('KeyK');
        if (joy.active) { x = joy.dx; y = joy.dy; }
        shoot = shoot || BN.hit('Shoot');
      }
    } else if (which === 'p2') {
      x = (BN.key('ArrowRight') ? 1 : 0) - (BN.key('ArrowLeft') ? 1 : 0);
      y = (BN.key('ArrowDown') ? 1 : 0) - (BN.key('ArrowUp') ? 1 : 0);
      shoot = BN.hit('Enter') || BN.hit('NumpadEnter');
    } else { // cpu
      var goalX = p.team === 1 ? L : R;
      var dx = ball.x - goalX, dy = ball.y - MID, d = Math.hypot(dx, dy) || 1;
      var tx = ball.x + dx / d * 22, ty = ball.y + dy / d * 22;
      // defend if ball is behind us
      if ((p.team === 1 && ball.x > p.x + 10) || (p.team === 0 && ball.x < p.x - 10)) { tx = ball.x + (p.team === 1 ? 30 : -30); ty = ball.y + (ball.y > p.y ? -26 : 26); }
      var mx = tx - p.x, my = ty - p.y, md = Math.hypot(mx, my);
      if (md > 4) { x = mx / md; y = my / md; }
      var bd = Math.hypot(ball.x - p.x, ball.y - p.y);
      var aligned = (p.team === 1 ? ball.x < p.x : ball.x > p.x) && Math.abs(ball.y - MID) < 200;
      shoot = bd < p.r + ball.r + 8 && aligned && Math.abs(ball.x - goalX) < 420 && Math.random() < 0.08;
      x *= 0.86; y *= 0.86;
    }
    var l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x: x, y: y, shoot: shoot };
  }

  function movePlayer(p, inp, dt) {
    var acc = 1500, max = 230;
    p.vx += inp.x * acc * dt; p.vy += inp.y * acc * dt;
    p.vx *= Math.pow(0.0009, dt); p.vy *= Math.pow(0.0009, dt);
    var sp = Math.hypot(p.vx, p.vy); if (sp > max) { p.vx *= max / sp; p.vy *= max / sp; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.x = Math.max(L + p.r, Math.min(R - p.r, p.x)); p.y = Math.max(T + p.r, Math.min(B - p.r, p.y));
    if (inp.x || inp.y) p.face = Math.atan2(inp.y, inp.x);
    p.cd -= dt;
    if (inp.shoot && p.cd <= 0) {
      p.cd = 0.3;
      var dx = ball.x - p.x, dy = ball.y - p.y, d = Math.hypot(dx, dy);
      if (d < p.r + ball.r + 14) {
        var ang = Math.atan2(dy, dx);
        var aim = p.face == null ? ang : p.face;
        var a = ang * 0.45 + aim * 0.55;
        if (Math.abs(ang - aim) > Math.PI) a = ang;
        ball.vx = Math.cos(a) * 720; ball.vy = Math.sin(a) * 720;
        BN.audio.noise(0.08, 0.5); BN.audio.tone(180, 0.08, 'sine', 0.5, 90);
      }
    }
  }

  function moveKeeper(k, dt) {
    var ty = Math.max(MID - GOAL / 2 + 6, Math.min(MID + GOAL / 2 - 6, ball.y));
    var dy = ty - k.y; var sp = 170;
    k.vy = Math.max(-sp, Math.min(sp, dy * 6)); k.y += k.vy * dt;
  }

  function bump(p) {
    var dx = ball.x - p.x, dy = ball.y - p.y, d = Math.hypot(dx, dy), min = p.r + ball.r;
    if (d < min && d > 0) {
      var nx = dx / d, ny = dy / d;
      ball.x = p.x + nx * min; ball.y = p.y + ny * min;
      var rel = (ball.vx - (p.vx || 0)) * nx + (ball.vy - (p.vy || 0)) * ny;
      if (rel < 0) { ball.vx -= 1.6 * rel * nx; ball.vy -= 1.6 * rel * ny; }
      ball.vx += (p.vx || 0) * 0.25; ball.vy += (p.vy || 0) * 0.25;
    }
  }

  function players() { return [p1, p2]; }

  function stepBall(dt) {
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    var f = Math.pow(0.45, dt); ball.vx *= f; ball.vy *= f;
    var inMouth = ball.y > MID - GOAL / 2 && ball.y < MID + GOAL / 2;
    if (ball.x < L + ball.r && !inMouth) { ball.x = L + ball.r; ball.vx = Math.abs(ball.vx) * 0.8; wallSound(); }
    if (ball.x > R - ball.r && !inMouth) { ball.x = R - ball.r; ball.vx = -Math.abs(ball.vx) * 0.8; wallSound(); }
    if (ball.y < T + ball.r) { ball.y = T + ball.r; ball.vy = Math.abs(ball.vy) * 0.8; wallSound(); }
    if (ball.y > B - ball.r) { ball.y = B - ball.r; ball.vy = -Math.abs(ball.vy) * 0.8; wallSound(); }
    if (inMouth) { // posts
      if (ball.y < MID - GOAL / 2 + ball.r) ball.y = Math.max(ball.y, MID - GOAL / 2 + ball.r);
      if (ball.y > MID + GOAL / 2 - ball.r) ball.y = Math.min(ball.y, MID + GOAL / 2 - ball.r);
      if (ball.x < L - 30) ball.x = L - 30;
      if (ball.x > R + 30) ball.x = R + 30;
    }
    if (ball.x < L - 4) goal(1);
    else if (ball.x > R + 4) goal(0);
  }
  var lastWall = 0;
  function wallSound() { var now = performance.now(); if (now - lastWall > 90 && Math.hypot(ball.vx, ball.vy) > 120) { lastWall = now; BN.audio.tone(140, 0.05, 'square', 0.15); } }

  function goal(team) {
    if (pause > 0) return;
    score[team]++;
    msg = 'Goal!';
    pause = 1.6;
    BN.audio.tone(520, 0.5, 'triangle', 0.4, 1040);
    setTimeout(function () { if (state === 'play') { reset(team === 0 ? 1 : 0); msg = ''; } }, 1500);
  }

  function endMatch() {
    state = 'done'; BN.gameplayStop();
    var t = document.getElementById('dt'), p = document.getElementById('dp');
    document.getElementById('ds').textContent = score[0] + ' – ' + score[1];
    if (mode === 'cpu') {
      var rec = BN.load('record', { w: 0, d: 0, l: 0 });
      if (score[0] > score[1]) { rec.w++; t.textContent = 'You win'; } else if (score[0] < score[1]) { rec.l++; t.textContent = 'CPU wins'; } else { rec.d++; t.textContent = 'Draw'; }
      BN.save('record', rec);
      BN.score(rec.w, 'Wins vs CPU', true);
      p.textContent = 'Your record vs CPU: ' + rec.w + ' W · ' + rec.d + ' D · ' + rec.l + ' L';
    } else {
      t.textContent = score[0] > score[1] ? 'Player 1 wins' : score[0] < score[1] ? 'Player 2 wins' : 'Draw';
      p.textContent = 'Full time after ' + (MATCH / 60) + ' minutes.';
    }
    BN.audio.tone(392, 0.25, 'square', 0.25); setTimeout(function () { BN.audio.tone(330, 0.5, 'square', 0.25); }, 260);
    document.getElementById('done').hidden = false; BN.focus(document.getElementById('again'));
  }

  function drawPitch() {
    for (var i = 0; i < 12; i++) { ctx.fillStyle = i % 2 ? '#2f7d3b' : '#338641'; ctx.fillRect(i * W / 12, 0, W / 12 + 1, H); }
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 3;
    ctx.strokeRect(L, T, R - L, B - T);
    ctx.beginPath(); ctx.moveTo(W / 2, T); ctx.lineTo(W / 2, B); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, MID, 62, 0, 7); ctx.stroke();
    ctx.strokeRect(L, MID - 120, 110, 240); ctx.strokeRect(R - 110, MID - 120, 110, 240);
    ctx.beginPath(); ctx.arc(L + 110, MID, 40, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(R - 110, MID, 40, Math.PI / 2, Math.PI * 1.5); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(W / 2, MID, 4, 0, 7); ctx.fill();
    // goals
    [[L - 32, -1], [R, 1]].forEach(function (g) {
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(g[0], MID - GOAL / 2, 32, GOAL);
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
      for (var y = MID - GOAL / 2; y <= MID + GOAL / 2; y += 10) { ctx.beginPath(); ctx.moveTo(g[0], y); ctx.lineTo(g[0] + 32, y); ctx.stroke(); }
      for (var x = g[0]; x <= g[0] + 32; x += 8) { ctx.beginPath(); ctx.moveTo(x, MID - GOAL / 2); ctx.lineTo(x, MID + GOAL / 2); ctx.stroke(); }
      ctx.fillStyle = '#eee'; ctx.fillRect(g[1] < 0 ? L - 5 : R, MID - GOAL / 2 - 5, 5, 10); ctx.fillRect(g[1] < 0 ? L - 5 : R, MID + GOAL / 2 - 5, 5, 10);
    });
  }

  function drawPlayer(p, keeper) {
    var col = p.team === 0 ? '#f2b33d' : '#4aa3df';
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + 5, p.r, p.r * 0.8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = keeper ? (p.team === 0 ? '#b5862b' : '#2f78ad') : col;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.stroke();
    ctx.fillStyle = '#2a1d10'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.45, 0, 7); ctx.fill();
    if (!keeper && p.face != null) {
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath(); ctx.arc(p.x + Math.cos(p.face) * (p.r + 5), p.y + Math.sin(p.face) * (p.r + 5), 3, 0, 7); ctx.fill();
    }
  }

  function draw() {
    drawPitch();
    [k1, k2].forEach(function (k) { drawPlayer(k, true); });
    players().forEach(function (p) { drawPlayer(p, false); });
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.arc(ball.x + 3, ball.y + 4, ball.r, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, 7); ctx.fill();
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(ball.x - 2, ball.y - 2, 3, 0, 7); ctx.fill();
    // scoreboard
    ctx.fillStyle = 'rgba(12,14,17,.85)'; ctx.beginPath(); ctx.roundRect(W / 2 - 110, 6, 220, 28, 6); ctx.fill();
    ctx.font = '700 16px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    ctx.fillStyle = '#f2b33d'; ctx.fillRect(W / 2 - 100, 14, 10, 12); ctx.fillStyle = '#4aa3df'; ctx.fillRect(W / 2 + 90, 14, 10, 12);
    var m = Math.floor(Math.max(0, clock) / 60), s = Math.floor(Math.max(0, clock) % 60);
    ctx.fillStyle = '#fff'; ctx.fillText(score[0] + '  ' + m + ':' + (s < 10 ? '0' : '') + s + '  ' + score[1], W / 2, 21);
    if (msg && pause > 0) {
      ctx.font = '800 54px system-ui, sans-serif'; ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillText(msg, W / 2 + 3, MID + 3); ctx.fillStyle = '#fff'; ctx.fillText(msg, W / 2, MID);
    }
    if (joy.active) {
      ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(joy.sx, joy.sy, 46, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.arc(joy.sx + joy.dx * 40, joy.sy + joy.dy * 40, 18, 0, 7); ctx.fill();
    }
  }

  var last = 0;
  function frame(t) {
    var dt = Math.min(0.033, (t - last) / 1000 || 0); last = t;
    if (BN.paused) dt = 0;
    if (state === 'play' || state === 'demo') {
      if (pause > 0) pause -= dt;
      else {
        if (state === 'play') clock -= dt;
        var sub = 3, h = dt / sub;
        var i1 = state === 'demo' ? input(p1, 'cpu') : input(p1, 'p1');
        var i2 = mode === 'cpu' || state === 'demo' ? input(p2, 'cpu') : input(p2, 'p2');
        for (var s = 0; s < sub; s++) {
          movePlayer(p1, i1, h); movePlayer(p2, i2, h); i1.shoot = i2.shoot = false;
          moveKeeper(k1, h); moveKeeper(k2, h);
          [p1, p2, k1, k2].forEach(bump);
          var pd = Math.hypot(p1.x - p2.x, p1.y - p2.y);
          if (pd < 32 && pd > 0) { var nx = (p2.x - p1.x) / pd, ny = (p2.y - p1.y) / pd, o = (32 - pd) / 2; p1.x -= nx * o; p1.y -= ny * o; p2.x += nx * o; p2.y += ny * o; }
          stepBall(h);
        }
        if (clock <= 0 && state === 'play') endMatch();
      }
    }
    if (ball) draw();
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  // touch joystick (left half) + shoot (right half)
  var cv = document.getElementById('c');
  cv.addEventListener('touchstart', function (e) {
    e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var tch = e.changedTouches[i], p = st.toLocal(tch.clientX, tch.clientY);
      if (p.x < W / 2 && !joy.active) { joy.active = true; joy.id = tch.identifier; joy.sx = p.x; joy.sy = p.y; joy.dx = joy.dy = 0; }
      else if (p.x >= W / 2) BN.setKey('Shoot', true);
    }
  }, { passive: false });
  cv.addEventListener('touchmove', function (e) {
    e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var tch = e.changedTouches[i]; if (tch.identifier !== joy.id) continue;
      var p = st.toLocal(tch.clientX, tch.clientY), dx = p.x - joy.sx, dy = p.y - joy.sy, d = Math.hypot(dx, dy);
      var k = Math.min(1, d / 40); joy.dx = d ? dx / d * k : 0; joy.dy = d ? dy / d * k : 0;
    }
  }, { passive: false });
  function tend(e) {
    for (var i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joy.id) { joy.active = false; joy.id = null; }
      else BN.setKey('Shoot', false);
    }
  }
  cv.addEventListener('touchend', tend); cv.addEventListener('touchcancel', tend);

  function showMenu() {
    state = 'demo'; reset(); score = [0, 0]; clock = MATCH; msg = '';
    document.getElementById('done').hidden = true; document.getElementById('menu').hidden = false;
    var rec = BN.load('record', null);
    document.getElementById('rec').textContent = rec ? 'Your record vs CPU: ' + rec.w + ' W · ' + rec.d + ' D · ' + rec.l + ' L' : '';
    BN.focus(document.getElementById('m1'));
  }
  document.getElementById('m1').onclick = function () { start('cpu'); };
  document.getElementById('m2').onclick = function () { start('2p'); };
  document.getElementById('again').onclick = function () { start(mode); };
  document.getElementById('tomenu').onclick = showMenu;
  if (BN.touch) document.querySelector('.keys:last-child').textContent = 'Touch: drag on the left half to run, tap the right half to shoot.';

  BN.ready(function () {
    showMenu();
    if (BN.params.get('autoplay')) document.getElementById('menu').hidden = true;
    BN.loaded();
    requestAnimationFrame(frame);
  });
})();
