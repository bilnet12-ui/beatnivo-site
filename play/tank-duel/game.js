/* Tank Duel — Beatnivo original, MIT licensed */
(function () {
  'use strict';
  var W = 960, H = 540, WIN = 5;
  var st = BN.stage(document.getElementById('c'), W, H);
  var ctx = st.ctx;
  var LAYOUTS = [
    [[300, 120, 30, 140], [630, 280, 30, 140], [450, 250, 60, 40], [150, 360, 140, 26], [670, 150, 140, 26]],
    [[240, 0, 26, 190], [694, 350, 26, 190], [400, 160, 160, 26], [400, 354, 160, 26], [120, 300, 80, 26], [760, 214, 80, 26]],
    [[200, 200, 26, 140], [734, 200, 26, 140], [380, 90, 200, 26], [380, 424, 200, 26], [467, 230, 26, 80]]
  ];
  var walls, tanks, shells, sparks, mode = '2p', state = 'menu', wins = [0, 0], roundPause = 0, banner = '', ai = { t: 0, turn: 0 };

  function newRound() {
    var L = LAYOUTS[Math.floor(Math.random() * LAYOUTS.length)];
    walls = [[0, 0, W, 16], [0, H - 16, W, 16], [0, 0, 16, H], [W - 16, 0, 16, H]].concat(L);
    tanks = [
      { x: 70, y: H / 2, a: 0, col: '#f2b33d', dark: '#a87618', cd: 0, alive: true },
      { x: W - 70, y: H / 2, a: Math.PI, col: '#4aa3df', dark: '#24658f', cd: 0, alive: true }
    ];
    shells = []; sparks = []; roundPause = 1; banner = 'Round ' + (wins[0] + wins[1] + 1);
  }

  function start(m) {
    mode = m; wins = [0, 0]; newRound(); state = 'play';
    document.getElementById('menu').hidden = true; document.getElementById('done').hidden = true;
    BN.gameplayStart();
  }

  function hitWall(x, y, r) {
    for (var i = 0; i < walls.length; i++) { var w = walls[i]; if (x + r > w[0] && x - r < w[0] + w[2] && y + r > w[1] && y - r < w[1] + w[3]) return w; }
    return null;
  }

  function los(a, b) {
    var steps = Math.hypot(b.x - a.x, b.y - a.y) / 8;
    for (var i = 1; i < steps; i++) { var t = i / steps; if (hitWall(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, 3)) return false; }
    return true;
  }

  function controls(i) {
    if (i === 0 && state === 'demo') return cpu(tanks[0], tanks[1]);
    if (i === 1 && (mode === 'cpu' || state === 'demo')) return cpu(tanks[1], tanks[0]);
    if (i === 0) return { f: (BN.key('KeyW') ? 1 : 0) - (BN.key('KeyS') ? 1 : 0), r: (BN.key('KeyD') ? 1 : 0) - (BN.key('KeyA') ? 1 : 0), fire: BN.hit('Space') };
    return { f: (BN.key('ArrowUp') ? 1 : 0) - (BN.key('ArrowDown') ? 1 : 0), r: (BN.key('ArrowRight') ? 1 : 0) - (BN.key('ArrowLeft') ? 1 : 0), fire: BN.hit('Enter') || BN.hit('NumpadEnter') };
  }

  function cpu(me, foe) {
    var want = Math.atan2(foe.y - me.y, foe.x - me.x);
    var diff = Math.atan2(Math.sin(want - me.a), Math.cos(want - me.a));
    var see = los(me, foe);
    var out = { f: 0, r: 0, fire: false };
    if (see) {
      out.r = diff > 0.06 ? 1 : diff < -0.06 ? -1 : 0;
      out.fire = Math.abs(diff) < 0.12 && Math.random() < 0.05;
      out.f = Math.hypot(foe.x - me.x, foe.y - me.y) > 300 ? 0.6 : -0.3;
    } else {
      ai.t -= 1 / 60;
      if (ai.t <= 0) { ai.t = 0.6 + Math.random(); ai.turn = Math.random() < 0.5 ? -1 : 1; }
      out.f = 1;
      out.r = Math.abs(diff) > 0.5 ? (diff > 0 ? 1 : -1) : 0;
      if (hitWall(me.x + Math.cos(me.a) * 30, me.y + Math.sin(me.a) * 30, 12)) { out.r = ai.turn; out.f = -0.4; }
    }
    // dodge incoming shells
    shells.forEach(function (s) { if (s.owner !== me && Math.hypot(s.x - me.x, s.y - me.y) < 90) out.f = -1; });
    return out;
  }

  function drive(t, c, dt) {
    if (!t.alive) return;
    t.a += c.r * 2.6 * dt;
    var sp = c.f * (c.f > 0 ? 150 : 100);
    var nx = t.x + Math.cos(t.a) * sp * dt, ny = t.y + Math.sin(t.a) * sp * dt;
    if (!hitWall(nx, t.y, 15)) t.x = nx;
    if (!hitWall(t.x, ny, 15)) t.y = ny;
    t.cd -= dt;
    var mine = shells.filter(function (s) { return s.owner === t; }).length;
    if (c.fire && t.cd <= 0 && mine < 3) {
      t.cd = 0.35;
      shells.push({ x: t.x + Math.cos(t.a) * 24, y: t.y + Math.sin(t.a) * 24, vx: Math.cos(t.a) * 400, vy: Math.sin(t.a) * 400, life: 3.2, owner: t, b: 0 });
      BN.audio.tone(220, 0.09, 'square', 0.2, 110);
    }
  }

  function stepShells(dt) {
    shells.forEach(function (s) {
      var nx = s.x + s.vx * dt, ny = s.y + s.vy * dt;
      if (hitWall(nx, s.y, 3)) { s.vx = -s.vx; s.b++; nx = s.x; BN.audio.tone(900, 0.03, 'square', 0.08); }
      if (hitWall(s.x, ny, 3)) { s.vy = -s.vy; s.b++; ny = s.y; BN.audio.tone(900, 0.03, 'square', 0.08); }
      s.x = nx; s.y = ny; s.life -= dt;
      if (s.b > 3) s.life = 0;
      tanks.forEach(function (t, i) {
        if (!t.alive || s.life <= 0) return;
        if (s.owner === t && s.life > 3.05) return;
        if (Math.hypot(s.x - t.x, s.y - t.y) < 16) { s.life = 0; kill(i); }
      });
    });
    shells = shells.filter(function (s) { return s.life > 0; });
  }

  function kill(i) {
    var t = tanks[i]; t.alive = false;
    for (var k = 0; k < 26; k++) sparks.push({ x: t.x, y: t.y, vx: (Math.random() - 0.5) * 340, vy: (Math.random() - 0.5) * 340, life: 0.6 + Math.random() * 0.4, c: k % 2 ? t.col : '#ffb45a' });
    BN.audio.noise(0.4, 0.6);
    var other = 1 - i;
    if (tanks[other].alive) {
      wins[other]++;
      if (state === 'demo') { setTimeout(newRound, 1400); return; }
      if (wins[other] >= WIN) { setTimeout(function () { finish(other); }, 1100); }
      else setTimeout(function () { if (state === 'play') newRound(); }, 1400);
    } else {
      banner = 'Draw'; roundPause = 1.4;
      setTimeout(function () { if (state === 'play' || state === 'demo') newRound(); }, 1400);
    }
  }

  function finish(w) {
    state = 'done'; BN.gameplayStop();
    var name = w === 0 ? 'Yellow' : (mode === 'cpu' ? 'CPU' : 'Blue');
    document.getElementById('dt').textContent = name + ' wins the duel';
    document.getElementById('ds').textContent = wins[0] + ' – ' + wins[1];
    if (mode === 'cpu' && w === 0) { var n = BN.load('cpuWins', 0) + 1; BN.save('cpuWins', n); BN.score(n, 'Duels won vs CPU', true); }
    document.getElementById('done').hidden = false; BN.focus(document.getElementById('again'));
  }

  function drawTank(t) {
    if (!t.alive) return;
    ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.a);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-15, -12, 32, 28);
    ctx.fillStyle = '#26292e'; ctx.fillRect(-16, -16, 32, 7); ctx.fillRect(-16, 9, 32, 7);
    ctx.fillStyle = t.col; ctx.beginPath(); ctx.roundRect(-14, -11, 28, 22, 3); ctx.fill();
    ctx.fillStyle = t.dark; ctx.fillRect(4, -3, 22, 6);
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fill();
    ctx.restore();
  }

  function draw() {
    ctx.fillStyle = '#3b3f36'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#3e4239'; for (var x = 0; x < W; x += 48) for (var y = (x / 48 % 2) * 24; y < H; y += 48) ctx.fillRect(x, y, 24, 24);
    walls.forEach(function (w) { ctx.fillStyle = '#6c6a60'; ctx.fillRect(w[0], w[1], w[2], w[3]); ctx.fillStyle = '#7e7c71'; ctx.fillRect(w[0], w[1], w[2], 4); });
    tanks.forEach(drawTank);
    shells.forEach(function (s) { ctx.fillStyle = '#f5f0e0'; ctx.beginPath(); ctx.arc(s.x, s.y, 3.5, 0, 7); ctx.fill(); });
    sparks.forEach(function (p) { ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.c; ctx.fillRect(p.x - 2, p.y - 2, 4, 4); });
    ctx.globalAlpha = 1;
    ctx.font = '700 18px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    ctx.textAlign = 'left'; ctx.fillStyle = '#f2b33d'; ctx.fillText('Yellow ' + wins[0], 26, 32);
    ctx.textAlign = 'right'; ctx.fillStyle = '#4aa3df'; ctx.fillText(wins[1] + (mode === 'cpu' && state !== 'demo' ? ' CPU' : ' Blue'), W - 26, 32);
    if (roundPause > 0 && banner) { ctx.textAlign = 'center'; ctx.font = '800 40px system-ui, sans-serif'; ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillText(banner, W / 2 + 2, H / 2 + 2); ctx.fillStyle = '#fff'; ctx.fillText(banner, W / 2, H / 2); }
  }

  var last = 0;
  function frame(t) {
    var dt = Math.min(0.033, (t - last) / 1000 || 0); last = t;
    if (BN.paused) dt = 0;
    if ((state === 'play' || state === 'demo') && walls) {
      if (roundPause > 0) roundPause -= dt;
      else {
        var c0 = controls(0), c1 = controls(1);
        drive(tanks[0], c0, dt); drive(tanks[1], c1, dt);
        stepShells(dt);
      }
    }
    sparks = (sparks || []).filter(function (p) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; p.life -= dt; return p.life > 0; });
    if (walls) draw();
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  function showMenu() { state = 'demo'; wins = [0, 0]; newRound(); banner = ''; document.getElementById('done').hidden = true; document.getElementById('menu').hidden = false; BN.focus(document.getElementById('m2')); }
  document.getElementById('m1').onclick = function () { start('cpu'); };
  document.getElementById('m2').onclick = function () { start('2p'); };
  document.getElementById('again').onclick = function () { start(mode); };
  document.getElementById('tomenu').onclick = showMenu;

  BN.ready(function () {
    showMenu();
    if (BN.params.get('autoplay')) document.getElementById('menu').hidden = true;
    BN.loaded();
    requestAnimationFrame(frame);
  });
})();
