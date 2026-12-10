/* Pitch Clash — Beatnivo original, MIT licensed */
(function () {
  'use strict';
  var W = 960, H = 540;
  var st = BN.stage(document.getElementById('c'), W, H);
  var ctx = st.ctx;
  var L = 64, R = W - 64, T = 68, B = H - 64, GOAL = 140, MID = (T + B) / 2, NET = 30;
  var MATCH = 120;
  var KIT = [{ shirt: '#FFCA42', trim: '#101D3D', num: '#101D3D', keeper: '#38D9C5' }, { shirt: '#FF795F', trim: '#ffffff', num: '#ffffff', keeper: '#2459F5' }];
  var mode = 'cpu', state = 'menu', clock = MATCH, score = [0, 0], pause = 0, msg = '', sub = '', diff = 1, cheer = 0, confetti = [], shots = [0, 0];
  var ball, p1, p2, k1, k2;
  var joy = { active: false, id: null, sx: 0, sy: 0, dx: 0, dy: 0 };
  var DIFF = [
    { speed: 0.72, aim: 0.5, keeper: 150, react: 0.35, shoot: 0.04 },
    { speed: 0.88, aim: 0.25, keeper: 200, react: 0.2, shoot: 0.09 },
    { speed: 1.0, aim: 0.1, keeper: 250, react: 0.08, shoot: 0.16 }
  ];

  /* ---------- pre-rendered stadium ---------- */
  function hash(x, y, s) { var h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  var stadium = document.createElement('canvas'); stadium.width = W * 2; stadium.height = H * 2;
  var crowd = [];
  (function paint() {
    var g = stadium.getContext('2d'); g.scale(2, 2);
    // stands
    var sg = g.createLinearGradient(0, 0, 0, H); sg.addColorStop(0, '#0b1430'); sg.addColorStop(0.5, '#16244f'); sg.addColorStop(1, '#0b1430');
    g.fillStyle = sg; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 1;
    for (var y = 4; y < T - 20; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    for (var y2 = B + 22; y2 < H; y2 += 8) { g.beginPath(); g.moveTo(0, y2); g.lineTo(W, y2); g.stroke(); }
    // grass with mowing stripes and texture
    var gx = L - 40, gy = T - 16, gw = R - L + 80, gh = B - T + 32;
    for (var i = 0; i < 14; i++) { g.fillStyle = i % 2 ? '#2f8a3e' : '#37984a'; g.fillRect(gx + i * gw / 14, gy, gw / 14 + 1, gh); }
    for (var k = 0; k < 9000; k++) { var px = gx + hash(k, 1, 2) * gw, py = gy + hash(k, 2, 2) * gh; g.fillStyle = hash(k, 3, 2) > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.06)'; g.fillRect(px, py, 1.5, 1.5); }
    var vg = g.createRadialGradient(W / 2, MID, 120, W / 2, MID, W * 0.6); vg.addColorStop(0, 'rgba(255,255,255,.06)'); vg.addColorStop(1, 'rgba(0,0,0,.18)');
    g.fillStyle = vg; g.fillRect(gx, gy, gw, gh);
    // markings
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2.5;
    g.strokeRect(L, T, R - L, B - T);
    g.beginPath(); g.moveTo(W / 2, T); g.lineTo(W / 2, B); g.stroke();
    g.beginPath(); g.arc(W / 2, MID, 58, 0, 7); g.stroke();
    g.strokeRect(L, MID - 115, 105, 230); g.strokeRect(R - 105, MID - 115, 105, 230);
    g.strokeRect(L, MID - 55, 38, 110); g.strokeRect(R - 38, MID - 55, 38, 110);
    g.beginPath(); g.arc(L + 78, MID, 46, -0.92, 0.92); g.stroke();
    g.beginPath(); g.arc(R - 78, MID, 46, Math.PI - 0.92, Math.PI + 0.92); g.stroke();
    [[L, T, 0], [R, T, Math.PI / 2], [R, B, Math.PI], [L, B, -Math.PI / 2]].forEach(function (c) { g.beginPath(); g.arc(c[0], c[1], 10, c[2], c[2] + Math.PI / 2); g.stroke(); });
    g.fillStyle = '#fff'; [[W / 2, MID], [L + 78, MID], [R - 78, MID]].forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], 3, 0, 7); g.fill(); });
    // advertising boards
    var ads = [['BEATNIVO', '#2459F5', '#fff'], ['PLAY FREE', '#FFCA42', '#101D3D'], ['BEATNIVO GAMES', '#101D3D', '#38D9C5'], ['NO DOWNLOADS', '#FF795F', '#fff'], ['PITCH CLASH', '#38D9C5', '#101D3D']];
    function boardRow(y, h) { var x = 0, n = 0; while (x < W) { var a = ads[n % ads.length], w = 150; g.fillStyle = a[1]; g.fillRect(x, y, w - 2, h); g.fillStyle = a[2]; g.font = '800 ' + (h - 5) + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(a[0], x + w / 2, y + h / 2 + 1); x += w; n++; } g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y + h, W, 3); }
    boardRow(T - 34, 16); boardRow(B + 18, 16);
    // goals
    [-1, 1].forEach(function (side) {
      var gx0 = side < 0 ? L - NET : R, top = MID - GOAL / 2;
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(gx0 + 3, top + 4, NET, GOAL);
      g.fillStyle = 'rgba(230,236,255,.16)'; g.fillRect(gx0, top, NET, GOAL);
      g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1;
      for (var yy = top; yy <= top + GOAL; yy += 8) { g.beginPath(); g.moveTo(gx0, yy); g.lineTo(gx0 + NET, yy); g.stroke(); }
      for (var xx = gx0; xx <= gx0 + NET; xx += 7) { g.beginPath(); g.moveTo(xx, top); g.lineTo(xx, top + GOAL); g.stroke(); }
      g.strokeStyle = '#fff'; g.lineWidth = 4;
      g.beginPath(); var lx = side < 0 ? L : R, bx = side < 0 ? L - NET : R + NET; g.moveTo(lx, top); g.lineTo(bx, top); g.lineTo(bx, top + GOAL); g.lineTo(lx, top + GOAL); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(lx, top, 4, 0, 7); g.arc(lx, top + GOAL, 4, 0, 7); g.fill();
    });
    // floodlight glow in the corners
    [[0, 0], [W, 0], [0, H], [W, H]].forEach(function (c) { var fg = g.createRadialGradient(c[0], c[1], 0, c[0], c[1], 220); fg.addColorStop(0, 'rgba(255,240,200,.18)'); fg.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = fg; g.fillRect(c[0] - 220, c[1] - 220, 440, 440); });
  })();
  (function seatCrowd() {
    var cols = ['#FFCA42', '#FF795F', '#38D9C5', '#2459F5', '#e8ecf6', '#f2a36b', '#c4cde4'], n = 0;
    function row(y0, y1) { for (var y = y0; y < y1; y += 8) for (var x = 4 + (y % 16 ? 4 : 0); x < W; x += 8) { if (hash(x, y, 9) < 0.18) continue; var side = x < W / 2 ? 0 : 1; crowd.push({ x: x, y: y, c: hash(x, y, 4) < 0.55 ? KIT[side].shirt : cols[Math.floor(hash(x, y, 5) * cols.length)], s: 2.4 + hash(x, y, 6), ph: hash(x, y, 7) * 6, side: side }); n++; } }
    row(6, T - 40); row(B + 40, H - 2);
  })();

  /* ---------- match ---------- */
  function reset(kickTo) {
    ball = { x: W / 2, y: MID, vx: 0, vy: 0, r: 8, spin: 0, z: 0, vz: 0, trail: [] };
    p1 = { x: W / 2 - 110, y: MID, vx: 0, vy: 0, r: 15, team: 0, cd: 0, face: 0, run: 0, charge: 0, held: false };
    p2 = { x: W / 2 + 110, y: MID, vx: 0, vy: 0, r: 15, team: 1, cd: 0, face: Math.PI, run: 0, charge: 0, held: false };
    k1 = { x: L + 18, y: MID, r: 15, team: 0, vx: 0, vy: 0, face: 0, run: 0, keeper: true, dive: 0 };
    k2 = { x: R - 18, y: MID, r: 15, team: 1, vx: 0, vy: 0, face: Math.PI, run: 0, keeper: true, dive: 0 };
    if (kickTo === 0) p1.x = W / 2 - 34; else if (kickTo === 1) p2.x = W / 2 + 34;
    cpuMem.t = 0;
  }
  var cpuMem = { t: 0, ty: 0 };

  function start(m) {
    mode = m; score = [0, 0]; shots = [0, 0]; clock = MATCH; reset(); state = 'play'; pause = 1.4; msg = 'Kick-off'; sub = '';
    document.getElementById('menu').hidden = true; document.getElementById('done').hidden = true;
    BN.gameplayStart();
  }

  function keysFor(which) {
    if (which === 'p1') return { u: ['KeyW'], d: ['KeyS'], l: ['KeyA'], r: ['KeyD'], s: ['Space'] };
    return { u: ['ArrowUp'], d: ['ArrowDown'], l: ['ArrowLeft'], r: ['ArrowRight'], s: ['Enter', 'NumpadEnter'] };
  }
  function input(p, which, dt) {
    var x = 0, y = 0, kick = 0;
    if (which === 'cpu') return cpu(p, dt);
    var k = keysFor(which);
    if (which === 'p1' && mode === 'cpu') { k = { u: ['KeyW', 'ArrowUp'], d: ['KeyS', 'ArrowDown'], l: ['KeyA', 'ArrowLeft'], r: ['KeyD', 'ArrowRight'], s: ['Space', 'Enter', 'KeyK', 'Shoot'] }; }
    x = (BN.anyKey(k.r) ? 1 : 0) - (BN.anyKey(k.l) ? 1 : 0);
    y = (BN.anyKey(k.d) ? 1 : 0) - (BN.anyKey(k.u) ? 1 : 0);
    if (which === 'p1' && mode === 'cpu' && joy.active) { x = joy.dx; y = joy.dy; }
    var down = BN.anyKey(k.s);
    if (down) { p.charge = Math.min(1, p.charge + dt / 0.7); p.held = true; }
    else if (p.held) { kick = 0.35 + p.charge * 0.65; p.held = false; p.charge = 0; }
    // a held button next to the ball fires at full charge on its own
    if (down && p.charge >= 1 && near(p)) { kick = 1; p.charge = 0; p.held = false; }
    var l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x: x, y: y, kick: kick };
  }
  function near(p) { return Math.hypot(ball.x - p.x, ball.y - p.y) < p.r + ball.r + 12; }

  function cpu(p, dt) {
    var D = DIFF[state === 'demo' ? 1 : diff], attackX = p.team === 1 ? L : R, ownX = p.team === 1 ? R : L, dir = p.team === 1 ? -1 : 1;
    var keeper = p.team === 1 ? k1 : k2;
    // aim for the side of the goal the keeper is not covering
    cpuMem.t -= dt;
    if (cpuMem.t <= 0) { cpuMem.t = D.react + 0.3; cpuMem.ty = MID + (keeper.y > MID ? -1 : 1) * (GOAL / 2 - 16) + (Math.random() - 0.5) * GOAL * D.aim; }
    var gx = attackX, gy = cpuMem.ty;
    var ax = gx - ball.x, ay = gy - ball.y, ad = Math.hypot(ax, ay) || 1;
    var tx = ball.x - ax / ad * 22, ty = ball.y - ay / ad * 22, x = 0, y = 0, kick = 0;
    var behind = (ball.x - p.x) * dir > 6;
    if (!behind) {
      // go around the ball instead of pushing it back towards our own goal
      var side = p.y >= ball.y ? 1 : -1;
      if (ball.y + side * 46 > B - 10 || ball.y + side * 46 < T + 10) side = -side;
      if (Math.abs(p.y - ball.y) < 38) { tx = p.x - dir * 6; ty = ball.y + side * 48; }
      else { tx = ball.x - dir * 40; ty = ball.y + side * 44; }
    }
    var mx = tx - p.x, my = ty - p.y, md = Math.hypot(mx, my);
    if (md > 3) { x = mx / md; y = my / md; }
    if (near(p) && behind) {
      var aimA = Math.atan2(ay, ax), toBall = Math.atan2(ball.y - p.y, ball.x - p.x), off = Math.abs(Math.atan2(Math.sin(aimA - toBall), Math.cos(aimA - toBall)));
      var dist = Math.abs(ball.x - gx);
      p.face = aimA;
      if (off < 0.5 && (dist < 430 || Math.random() < D.shoot * 0.3) && Math.random() < D.shoot * 3) kick = dist < 220 ? 0.75 : 1;
      else if (off < 0.9) { x = Math.cos(aimA) * 0.9; y = Math.sin(aimA) * 0.9; }
    }
    return { x: x * D.speed, y: y * D.speed, kick: kick, cpu: true };
  }

  function movePlayer(p, inp, dt) {
    var acc = 1500, max = 230;
    p.vx += inp.x * acc * dt; p.vy += inp.y * acc * dt;
    p.vx *= Math.pow(0.0009, dt); p.vy *= Math.pow(0.0009, dt);
    var sp = Math.hypot(p.vx, p.vy); if (sp > max) { p.vx *= max / sp; p.vy *= max / sp; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.x = Math.max(L + p.r - 10, Math.min(R - p.r + 10, p.x)); p.y = Math.max(T + p.r - 10, Math.min(B - p.r + 10, p.y));
    if ((inp.x || inp.y) && !inp.cpu) p.face = Math.atan2(inp.y, inp.x);
    else if ((inp.x || inp.y) && inp.cpu && !near(p)) p.face = Math.atan2(inp.y, inp.x);
    p.run += sp * dt;
    p.cd -= dt;
    if (inp.kick && p.cd <= 0 && near(p)) {
      p.cd = 0.3;
      var dx = ball.x - p.x, dy = ball.y - p.y, ang = Math.atan2(dy, dx), aim = p.face == null ? ang : p.face;
      var diffA = Math.atan2(Math.sin(aim - ang), Math.cos(aim - ang));
      var a = Math.abs(diffA) > 1.3 ? ang : ang + diffA * 0.6;
      var power = 380 + inp.kick * 560;
      ball.vx = Math.cos(a) * power; ball.vy = Math.sin(a) * power;
      if (inp.kick > 0.8) { ball.vz = 120; }
      shots[p.team]++;
      BN.audio.noise(0.06 + inp.kick * 0.06, 0.4 + inp.kick * 0.3); BN.audio.tone(160, 0.08, 'sine', 0.5, 80);
    }
  }

  function moveKeeper(k, dt) {
    var D = DIFF[state === 'demo' ? 1 : (mode === 'cpu' && k.team === 1 ? diff : 1)];
    var line = k.team === 0 ? L : R, dir = k.team === 0 ? 1 : -1, ty;
    var coming = ball.vx * dir < -150;
    if (coming) { var t = (k.x - ball.x) / (ball.vx || 1); ty = t > 0 ? ball.y + ball.vy * t : ball.y; }
    else ty = MID + (ball.y - MID) * 0.65;
    ty = Math.max(MID - GOAL / 2 + 8, Math.min(MID + GOAL / 2 - 8, ty));
    var close = Math.abs(ball.x - line) < 170 && Math.abs(ball.y - MID) < 140;
    var tx = line + dir * (close ? 34 : 18);
    var sp = coming ? D.keeper * 1.4 : D.keeper;
    var dy = ty - k.y; k.vy = Math.max(-sp, Math.min(sp, dy * 8)); k.y += k.vy * dt;
    k.x += (tx - k.x) * Math.min(1, dt * 4);
    k.dive = coming && Math.abs(dy) > 20 ? Math.sign(dy) : 0;
    k.face = k.team === 0 ? 0 : Math.PI; k.run += Math.abs(k.vy) * dt;
  }

  function bump(p) {
    var dx = ball.x - p.x, dy = ball.y - p.y, d = Math.hypot(dx, dy), min = p.r + ball.r;
    if (d < min && d > 0) {
      var nx = dx / d, ny = dy / d;
      ball.x = p.x + nx * min; ball.y = p.y + ny * min;
      var rel = (ball.vx - (p.vx || 0)) * nx + (ball.vy - (p.vy || 0)) * ny;
      if (p.keeper) {
        var dir = p.team === 0 ? 1 : -1, sp = Math.max(260, Math.hypot(ball.vx, ball.vy) * 0.6);
        var a = Math.atan2(ny * 0.6 + (Math.random() - 0.5) * 0.8, dir);
        ball.vx = Math.cos(a) * sp; ball.vy = Math.sin(a) * sp;
        if (Math.abs(rel) > 250) { sub = 'Saved'; msgT = 0.9; BN.audio.tone(300, 0.08, 'square', 0.15); }
        return;
      }
      if (rel < 0) { ball.vx -= 1.35 * rel * nx; ball.vy -= 1.35 * rel * ny; }
      ball.vx += (p.vx || 0) * 0.3; ball.vy += (p.vy || 0) * 0.3;
    } else if (!p.keeper && d < min + 6 && Math.hypot(p.vx, p.vy) > 40) {
      // close control: the ball sticks to a running player's feet a little
      ball.vx += (p.vx * 1.05 - ball.vx) * 0.05; ball.vy += (p.vy * 1.05 - ball.vy) * 0.05;
    }
  }
  var msgT = 0;

  function stepBall(dt) {
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    ball.z += ball.vz * dt; ball.vz -= 600 * dt; if (ball.z < 0) { ball.z = 0; ball.vz = Math.abs(ball.vz) > 60 ? -ball.vz * 0.4 : 0; }
    var f = Math.pow(0.42, dt); ball.vx *= f; ball.vy *= f;
    ball.spin += Math.hypot(ball.vx, ball.vy) * dt / ball.r;
    var inMouth = ball.y > MID - GOAL / 2 && ball.y < MID + GOAL / 2;
    if (ball.x < L + ball.r && !inMouth) { ball.x = L + ball.r; ball.vx = Math.abs(ball.vx) * 0.75; wallSound(); }
    if (ball.x > R - ball.r && !inMouth) { ball.x = R - ball.r; ball.vx = -Math.abs(ball.vx) * 0.75; wallSound(); }
    if (ball.y < T + ball.r) { ball.y = T + ball.r; ball.vy = Math.abs(ball.vy) * 0.75; wallSound(); }
    if (ball.y > B - ball.r) { ball.y = B - ball.r; ball.vy = -Math.abs(ball.vy) * 0.75; wallSound(); }
    if (inMouth || ball.x < L || ball.x > R) {
      if (ball.y < MID - GOAL / 2 + ball.r) { ball.y = MID - GOAL / 2 + ball.r; ball.vy = Math.abs(ball.vy) * 0.5; }
      if (ball.y > MID + GOAL / 2 - ball.r) { ball.y = MID + GOAL / 2 - ball.r; ball.vy = -Math.abs(ball.vy) * 0.5; }
      if (ball.x < L - NET + ball.r) { ball.x = L - NET + ball.r; ball.vx *= -0.2; }
      if (ball.x > R + NET - ball.r) { ball.x = R + NET - ball.r; ball.vx *= -0.2; }
    }
    if (ball.x < L - ball.r) goal(1);
    else if (ball.x > R + ball.r) goal(0);
  }
  var lastWall = 0;
  function wallSound() { var now = performance.now(); if (now - lastWall > 90 && Math.hypot(ball.vx, ball.vy) > 120) { lastWall = now; BN.audio.tone(140, 0.05, 'square', 0.15); } }

  function goal(team) {
    if (pause > 0) return;
    score[team]++;
    msg = 'GOAL'; sub = state === 'demo' ? '' : (mode === 'cpu' ? (team === 0 ? 'You score' : 'CPU scores') : (team === 0 ? 'Yellow scores' : 'Coral scores'));
    pause = 1.8; cheer = 2.4; msgT = 1.8;
    for (var i = 0; i < 90; i++) confetti.push({ x: Math.random() * W, y: -10 - Math.random() * 60, vx: (Math.random() - 0.5) * 60, vy: 80 + Math.random() * 120, c: ['#FFCA42', '#FF795F', '#38D9C5', '#2459F5', '#fff'][i % 5], r: Math.random() * 6, life: 2.5 });
    BN.audio.noise(1.2, 0.25); BN.audio.tone(520, 0.5, 'triangle', 0.4, 1040);
    setTimeout(function () { if (state === 'play' || state === 'demo') { reset(team === 0 ? 1 : 0); msg = ''; } }, 1700);
  }

  function endMatch() {
    state = 'done'; BN.gameplayStop();
    var t = document.getElementById('dt'), p = document.getElementById('dp');
    document.getElementById('ds').textContent = score[0] + ' – ' + score[1];
    if (mode === 'cpu') {
      var rec = BN.load('record', { w: 0, d: 0, l: 0 });
      if (score[0] > score[1]) { rec.w++; t.textContent = 'You win'; } else if (score[0] < score[1]) { rec.l++; t.textContent = 'The CPU wins'; } else { rec.d++; t.textContent = 'All square'; }
      BN.save('record', rec);
      BN.score(rec.w, 'Wins vs CPU', true);
      p.textContent = 'Shots: you ' + shots[0] + ', CPU ' + shots[1] + '. Your record: ' + rec.w + ' won, ' + rec.d + ' drawn, ' + rec.l + ' lost.';
    } else {
      t.textContent = score[0] > score[1] ? 'Yellow wins' : score[0] < score[1] ? 'Coral wins' : 'All square';
      p.textContent = 'Shots: yellow ' + shots[0] + ', coral ' + shots[1] + '.';
    }
    cheer = 3; BN.audio.tone(392, 0.25, 'square', 0.25); setTimeout(function () { BN.audio.tone(330, 0.5, 'square', 0.25); }, 260);
    document.getElementById('done').hidden = false; BN.focus(document.getElementById('again'));
  }

  /* ---------- drawing ---------- */
  function drawCrowd(time) {
    for (var i = 0; i < crowd.length; i++) {
      var c = crowd[i], jump = cheer > 0 ? Math.abs(Math.sin(time * 10 + c.ph)) * 3 * Math.min(1, cheer) : Math.sin(time * 1.5 + c.ph) * 0.4;
      ctx.fillStyle = c.c; ctx.fillRect(c.x - c.s / 2, c.y - c.s / 2 - jump, c.s, c.s + 1);
      ctx.fillStyle = 'rgba(240,200,170,.85)'; ctx.fillRect(c.x - 1, c.y - c.s / 2 - jump - 2, 2, 2);
    }
  }

  function drawPlayer(p) {
    var kit = KIT[p.team], shirt = p.keeper ? kit.keeper : kit.shirt, a = p.face || 0;
    var sp = Math.hypot(p.vx || 0, p.vy || 0), stride = Math.sin(p.run * 0.12) * Math.min(1, sp / 80) * 6;
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(p.x + 4, p.y + 6, p.r * 1.05, p.r * 0.8, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(p.x, p.y); ctx.scale(1.15, 1.15); ctx.rotate(a);
    // legs and boots
    ctx.fillStyle = '#1b1f2a';
    ctx.beginPath(); ctx.ellipse(stride, -6, 5, 3.4, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-stride, 6, 5, 3.4, 0, 0, 7); ctx.fill();
    // arms
    ctx.fillStyle = shirt;
    ctx.beginPath(); ctx.ellipse(-stride * 0.6, -13, 4.5, 3.5, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(stride * 0.6, 13, 4.5, 3.5, 0, 0, 7); ctx.fill();
    // torso
    ctx.fillStyle = shirt; ctx.beginPath(); ctx.ellipse(0, 0, 9, 13, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = p.keeper ? '#101D3D' : kit.trim; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    // head
    ctx.fillStyle = '#f0c49a'; ctx.beginPath(); ctx.arc(p.x, p.y, 6.2, 0, 7); ctx.fill();
    ctx.fillStyle = ['#3b2414', '#141414'][p.team]; ctx.beginPath(); ctx.arc(p.x - Math.cos(a) * 1.8, p.y - Math.sin(a) * 1.8, 5.2, 0, 7); ctx.fill();
    if (p.keeper) return;
    // facing marker and charge meter
    ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * (p.r + 8), p.y + Math.sin(a) * (p.r + 8), 2.6, 0, 7); ctx.fill();
    if (p.charge > 0.05) { ctx.strokeStyle = p.charge >= 1 ? '#FF795F' : '#FFCA42'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 5, -Math.PI / 2, -Math.PI / 2 + p.charge * Math.PI * 2); ctx.stroke(); }
  }

  function drawBall() {
    var sp = Math.hypot(ball.vx, ball.vy);
    ball.trail.push(ball.x, ball.y - ball.z); if (ball.trail.length > 12) ball.trail.splice(0, 2);
    if (sp > 420) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); for (var i = 0; i < ball.trail.length; i += 2) i ? ctx.lineTo(ball.trail[i], ball.trail[i + 1]) : ctx.moveTo(ball.trail[i], ball.trail[i + 1]); ctx.stroke(); ctx.lineCap = 'butt'; }
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(ball.x + 3 + ball.z * 0.3, ball.y + 4 + ball.z * 0.4, ball.r, ball.r * 0.75, 0, 0, 7); ctx.fill();
    var bx = ball.x, by = ball.y - ball.z, r = ball.r * (1 + ball.z / 160);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.fill();
    ctx.save(); ctx.beginPath(); ctx.arc(bx, by, r, 0, 7); ctx.clip();
    ctx.fillStyle = '#101D3D';
    var mv = Math.atan2(ball.vy, ball.vx), off = (ball.spin % 2) * r * 1.6 - r * 1.6;
    for (var k = -1; k <= 1; k++) { var px = bx + Math.cos(mv) * (off + k * r * 1.6), py = by + Math.sin(mv) * (off + k * r * 1.6); ctx.beginPath(); ctx.arc(px, py, r * 0.38, 0, 7); ctx.fill(); }
    var sh = ctx.createRadialGradient(bx - r * 0.4, by - r * 0.4, 1, bx, by, r); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(16,29,61,.35)');
    ctx.fillStyle = sh; ctx.fillRect(bx - r, by - r, r * 2, r * 2);
    ctx.restore();
  }

  function drawBoard() {
    var cx = W / 2;
    ctx.fillStyle = 'rgba(16,29,61,.92)'; ctx.beginPath(); ctx.roundRect(cx - 120, 6, 240, 30, 15); ctx.fill();
    ctx.fillStyle = KIT[0].shirt; ctx.beginPath(); ctx.roundRect(cx - 112, 12, 46, 18, 9); ctx.fill();
    ctx.fillStyle = KIT[1].shirt; ctx.beginPath(); ctx.roundRect(cx + 66, 12, 46, 18, 9); ctx.fill();
    ctx.font = '800 14px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    ctx.fillStyle = '#101D3D'; ctx.fillText(score[0], cx - 89, 21.5);
    ctx.fillStyle = '#fff'; ctx.fillText(score[1], cx + 89, 21.5);
    var m = Math.floor(Math.max(0, clock) / 60), s = Math.floor(Math.max(0, clock) % 60);
    ctx.fillStyle = clock < 15 && state === 'play' ? '#FF795F' : '#fff'; ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText(m + ':' + (s < 10 ? '0' : '') + s, cx, 21.5);
  }

  function draw(time) {
    ctx.drawImage(stadium, 0, 0, W, H);
    drawCrowd(time);
    [k1, k2, p1, p2].slice().sort(function (a, b) { return a.y - b.y; }).forEach(drawPlayer);
    drawBall();
    confetti.forEach(function (c) { ctx.fillStyle = c.c; ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.r); ctx.fillRect(-3, -1.5, 6, 3); ctx.restore(); });
    drawBoard();
    if (msg && pause > 0) {
      var a = Math.min(1, pause * 2);
      ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 64px system-ui, sans-serif'; ctx.fillStyle = 'rgba(16,29,61,.6)'; ctx.fillText(msg, W / 2 + 3, MID + 3); ctx.fillStyle = msg === 'GOAL' ? '#FFCA42' : '#fff'; ctx.fillText(msg, W / 2, MID);
      if (sub) { ctx.font = '700 18px system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(sub, W / 2, MID + 44); }
      ctx.globalAlpha = 1;
    } else if (sub === 'Saved' && msgT > 0) {
      ctx.globalAlpha = Math.min(1, msgT * 2); ctx.font = '800 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#38D9C5'; ctx.fillText('Saved!', ball.x < W / 2 ? L + 90 : R - 90, T + 30); ctx.globalAlpha = 1;
    }
    if (joy.active) {
      ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(joy.sx, joy.sy, 46, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(255,202,66,.5)'; ctx.beginPath(); ctx.arc(joy.sx + joy.dx * 40, joy.sy + joy.dy * 40, 18, 0, 7); ctx.fill();
    }
  }

  var last = 0, clockT = 0;
  function frame(t) {
    var dt = Math.min(0.033, (t - last) / 1000 || 0); last = t;
    if (BN.paused) dt = 0;
    clockT += dt;
    if ((state === 'play' || state === 'demo') && dt) {
      if (pause > 0) pause -= dt;
      else {
        if (state === 'play') clock -= dt;
        var n = 3, h = dt / n;
        var i1 = state === 'demo' ? input(p1, 'cpu', dt) : input(p1, 'p1', dt);
        var i2 = mode === 'cpu' || state === 'demo' ? input(p2, 'cpu', dt) : input(p2, 'p2', dt);
        for (var s = 0; s < n; s++) {
          movePlayer(p1, i1, h); movePlayer(p2, i2, h); i1.kick = i2.kick = 0;
          moveKeeper(k1, h); moveKeeper(k2, h);
          [p1, p2, k1, k2].forEach(bump);
          var pd = Math.hypot(p1.x - p2.x, p1.y - p2.y);
          if (pd < 30 && pd > 0) { var nx = (p2.x - p1.x) / pd, ny = (p2.y - p1.y) / pd, o = (30 - pd) / 2; p1.x -= nx * o; p1.y -= ny * o; p2.x += nx * o; p2.y += ny * o; }
          stepBall(h);
        }
        if (clock <= 0 && state === 'play') endMatch();
      }
    }
    if (dt) {
      cheer = Math.max(0, cheer - dt); msgT = Math.max(0, msgT - dt);
      confetti = confetti.filter(function (c) { c.x += c.vx * dt; c.y += c.vy * dt; c.r += dt * 5; c.life -= dt; return c.life > 0 && c.y < H + 10; });
    }
    if (ball) draw(clockT);
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  // touch: drag on the left half to run, hold the right half to wind up a shot
  var cv = document.getElementById('c'), shootId = null;
  cv.addEventListener('touchstart', function (e) {
    e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var tch = e.changedTouches[i], p = st.toLocal(tch.clientX, tch.clientY);
      if (tch.clientX < window.innerWidth / 2 && !joy.active) { joy.active = true; joy.id = tch.identifier; joy.sx = p.x; joy.sy = p.y; joy.dx = joy.dy = 0; }
      else if (tch.clientX >= window.innerWidth / 2) { shootId = tch.identifier; BN.setKey('Shoot', true); }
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
      var id = e.changedTouches[i].identifier;
      if (id === joy.id) { joy.active = false; joy.id = null; }
      else if (id === shootId) { shootId = null; BN.setKey('Shoot', false); }
    }
  }
  cv.addEventListener('touchend', tend); cv.addEventListener('touchcancel', tend);

  function showMenu() {
    state = 'demo'; reset(); score = [0, 0]; clock = MATCH; msg = ''; sub = '';
    document.getElementById('done').hidden = true; document.getElementById('menu').hidden = false;
    var rec = BN.load('record', null);
    document.getElementById('rec').textContent = rec ? 'Your record against the CPU: ' + rec.w + ' won, ' + rec.d + ' drawn, ' + rec.l + ' lost' : '';
    BN.focus(document.getElementById('m1'));
  }
  document.getElementById('m1').onclick = function () { start('cpu'); };
  document.getElementById('m2').onclick = function () { start('2p'); };
  document.getElementById('again').onclick = function () { start(mode); };
  document.getElementById('tomenu').onclick = showMenu;
  Array.prototype.forEach.call(document.querySelectorAll('#diff button'), function (b) {
    b.onclick = function () { diff = +b.getAttribute('data-d'); BN.save('diff', diff); Array.prototype.forEach.call(document.querySelectorAll('#diff button'), function (o) { o.classList.toggle('on', o === b); }); };
  });
  if (BN.touch) document.getElementById('help').textContent = 'Drag on the left half of the screen to run. Hold the right half to wind up a shot and let go to strike. Two-player mode needs a keyboard.';

  BN.ready(function () {
    diff = BN.load('diff', 1);
    Array.prototype.forEach.call(document.querySelectorAll('#diff button'), function (o) { o.classList.toggle('on', +o.getAttribute('data-d') === diff); });
    showMenu();
    if (BN.params.get('autoplay')) document.getElementById('menu').hidden = true;
    BN.loaded();
    requestAnimationFrame(frame);
  });
})();
