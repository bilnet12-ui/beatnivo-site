/* Lantern Hop — Beatnivo original, MIT licensed */
(function () {
  'use strict';
  var W = 960, H = 540, T = 30, ROWS = 18;
  var st = BN.stage(document.getElementById('c'), W, H);
  var ctx = st.ctx;
  var LV = window.LH_LEVELS;
  var map, coins, enemies, pl, goal, cam = 0, li = 0, state = 'menu', got = 0, timer = 0, deaths = 0, prog = { unlocked: 1, best: {} }, fx = [], demo = false;

  function build(i) {
    var L = LV[i]; li = i; map = []; coins = []; enemies = []; fx = [];
    for (var r = 0; r < ROWS; r++) { map.push([]); for (var c = 0; c < L.w; c++) map[r].push(0); }
    L.parts.forEach(function (p) {
      var k = p[0];
      if (k === 'g') for (var x = p[1]; x <= p[2]; x++) for (var y = p[3]; y < ROWS; y++) setT(x, y, y === p[3] ? 2 : 1);
      if (k === 'p') for (var x2 = p[1]; x2 <= p[2]; x2++) setT(x2, p[3], 3);
      if (k === 's') for (var x3 = p[1]; x3 <= p[2]; x3++) setT(x3, p[3], 4);
      if (k === 'c') for (var x4 = p[1]; x4 <= p[2]; x4 += (p[4] || 1)) coins.push({ x: x4 * T + T / 2, y: p[3] * T + T / 2, got: false });
      if (k === 'e') enemies.push({ x: p[1] * T + 3, y: p[2] * T + 8, w: 24, h: 22, vx: -45, dead: 0 });
      if (k === 'P') pl = { x: p[1] * T + 6, y: p[2] * T + 2, w: 18, h: 28, vx: 0, vy: 0, ground: false, coyote: 0, buf: 0, face: 1, dead: 0, win: 0 };
      if (k === 'L') goal = { x: p[1] * T, y: p[2] * T - 30 };
    });
    got = 0; timer = 0; cam = 0;
  }
  function setT(x, y, v) { if (y >= 0 && y < ROWS && x >= 0 && x < map[0].length) map[y][x] = v; }
  function tile(x, y) { if (x < 0 || x >= map[0].length) return 1; if (y < 0) return 0; if (y >= ROWS) return 0; return map[y][x]; }
  function solid(v) { return v === 1 || v === 2 || v === 3; }
  function hitsSolid(x, y, w, h) {
    for (var ty = Math.floor(y / T); ty <= Math.floor((y + h - 1) / T); ty++)
      for (var tx = Math.floor(x / T); tx <= Math.floor((x + w - 1) / T); tx++) if (solid(tile(tx, ty))) return { tx: tx, ty: ty };
    return null;
  }

  function startLevel(i) {
    build(i); state = 'play'; demo = false; deaths = 0;
    document.getElementById('menu').hidden = true; document.getElementById('done').hidden = true;
    BN.gameplayStart();
  }

  function die() {
    if (pl.dead) return; pl.dead = 0.8; deaths++;
    BN.audio.tone(330, 0.35, 'sawtooth', 0.2, 80);
  }

  function update(dt) {
    timer += dt;
    if (pl.dead) { pl.dead -= dt; if (pl.dead <= 0) { var d = deaths, t = timer; build(li); deaths = d; timer = t; } return; }
    if (pl.win) { pl.win -= dt; if (pl.win <= 0) levelDone(); return; }
    var left = BN.anyKey(['ArrowLeft', 'KeyA']), right = BN.anyKey(['ArrowRight', 'KeyD']);
    var jumpHit = BN.hit('Space') || BN.hit('ArrowUp') || BN.hit('KeyW');
    var jumpHeld = BN.anyKey(['Space', 'ArrowUp', 'KeyW']);
    if (demo) { right = true; left = false; var ahead = Math.floor((pl.x + pl.w + 20) / T); var row = Math.floor((pl.y + pl.h + 4) / T); jumpHit = pl.ground && (!solid(tile(ahead, row)) || solid(tile(ahead, row - 1)) || tile(ahead, row - 1) === 4 || enemies.some(function (e) { return !e.dead && e.x - pl.x < 70 && e.x - pl.x > 0 && Math.abs(e.y - pl.y) < 30; })); jumpHeld = true; }
    if (BN.hit('KeyR') && !demo) { die(); return; }
    var acc = pl.ground ? 2600 : 1600, max = 250;
    if (left && !right) { pl.vx -= acc * dt; pl.face = -1; } else if (right && !left) { pl.vx += acc * dt; pl.face = 1; }
    else { var f = (pl.ground ? 2400 : 600) * dt; pl.vx = Math.abs(pl.vx) < f ? 0 : pl.vx - Math.sign(pl.vx) * f; }
    pl.vx = Math.max(-max, Math.min(max, pl.vx));
    pl.coyote -= dt; pl.buf -= dt;
    if (jumpHit) pl.buf = 0.12;
    if (pl.buf > 0 && (pl.ground || pl.coyote > 0)) { pl.vy = -700; pl.ground = false; pl.coyote = 0; pl.buf = 0; BN.audio.tone(400, 0.1, 'square', 0.15, 640); }
    pl.vy += (pl.vy < 0 && !jumpHeld ? 4200 : 2000) * dt;
    pl.vy = Math.min(pl.vy, 900);
    // move x
    pl.x += pl.vx * dt;
    var h = hitsSolid(pl.x, pl.y, pl.w, pl.h);
    if (h) { if (pl.vx > 0) pl.x = h.tx * T - pl.w; else if (pl.vx < 0) pl.x = (h.tx + 1) * T; pl.vx = 0; }
    // move y
    pl.y += pl.vy * dt;
    var wasGround = pl.ground; pl.ground = false;
    h = hitsSolid(pl.x, pl.y, pl.w, pl.h);
    if (h) { if (pl.vy > 0) { pl.y = h.ty * T - pl.h; pl.ground = true; } else pl.y = (h.ty + 1) * T; pl.vy = 0; }
    if (wasGround && !pl.ground && pl.vy >= 0) pl.coyote = 0.09;
    if (pl.y > H + 40) die();
    // thorns
    for (var ty = Math.floor(pl.y / T); ty <= Math.floor((pl.y + pl.h - 1) / T); ty++)
      for (var tx = Math.floor(pl.x / T); tx <= Math.floor((pl.x + pl.w - 1) / T); tx++)
        if (tile(tx, ty) === 4 && pl.y + pl.h > ty * T + 12) die();
    coins.forEach(function (c) { if (!c.got && Math.abs(pl.x + pl.w / 2 - c.x) < 18 && Math.abs(pl.y + pl.h / 2 - c.y) < 22) { c.got = true; got++; BN.audio.tone(988, 0.08, 'square', 0.12, 1318); fx.push({ x: c.x, y: c.y, t: 0 }); } });
    enemies.forEach(function (e) {
      if (e.dead) { e.dead += dt; return; }
      e.x += e.vx * dt;
      var front = e.vx > 0 ? e.x + e.w : e.x, below = Math.floor((e.y + e.h + 2) / T);
      if (solid(tile(Math.floor(front / T), Math.floor((e.y + 4) / T))) || !solid(tile(Math.floor(front / T), below)) || tile(Math.floor(front / T), Math.floor((e.y + 4) / T)) === 4) e.vx = -e.vx;
      if (pl.x < e.x + e.w && pl.x + pl.w > e.x && pl.y < e.y + e.h && pl.y + pl.h > e.y) {
        if (pl.vy > 50 && pl.y + pl.h - e.y < 16) { e.dead = 0.01; pl.vy = -460; BN.audio.tone(200, 0.12, 'square', 0.2, 90); }
        else die();
      }
    });
    if (Math.abs(pl.x + pl.w / 2 - (goal.x + T / 2)) < 20 && Math.abs(pl.y - goal.y) < 50) { pl.win = 0.9; [523, 659, 784].forEach(function (f, i) { setTimeout(function () { BN.audio.tone(f, 0.2, 'triangle', 0.3); }, i * 110); }); }
    cam += ((pl.x - W * 0.4) - cam) * Math.min(1, dt * 8);
    cam = Math.max(0, Math.min(map[0].length * T - W, cam));
  }

  function levelDone() {
    if (demo) { build((li + 1) % LV.length); return; }
    state = 'done'; BN.gameplayStop();
    var total = coins.length, key = String(li), b = prog.best[key];
    var better = !b || got > b.e || (got === b.e && timer < b.t);
    if (better) prog.best[key] = { e: got, t: Math.round(timer * 10) / 10 };
    if (li + 2 > prog.unlocked) prog.unlocked = Math.min(LV.length, li + 2);
    BN.save('progress', prog);
    var all = 0; Object.keys(prog.best).forEach(function (k) { all += prog.best[k].e; });
    BN.score(all, 'Embers collected', true);
    document.getElementById('dt').textContent = li === LV.length - 1 ? 'You reached the peak' : LV[li].name + ' complete';
    document.getElementById('ds').textContent = got + ' / ' + total + ' embers';
    document.getElementById('dp').textContent = 'Time ' + timer.toFixed(1) + ' s · ' + (deaths ? deaths + (deaths === 1 ? ' retry' : ' retries') : 'no retries');
    var nb = document.getElementById('next'); nb.hidden = li >= LV.length - 1; document.getElementById('done').hidden = false;
    BN.focus((nb.hidden ? document.getElementById('tomenu') : nb));
  }

  var hills = []; for (var i = 0; i < 40; i++) hills.push({ x: i * 120 + Math.random() * 60, r: 90 + Math.random() * 90 });
  function draw() {
    var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#121726'); g.addColorStop(1, '#2a2f4a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#e9e3c8'; ctx.beginPath(); ctx.arc(820 - cam * 0.03, 90, 30, 0, 7); ctx.fill();
    ctx.fillStyle = '#1e2438'; hills.forEach(function (h) { var x = h.x - cam * 0.3; if (x > -200 && x < W + 200) { ctx.beginPath(); ctx.arc(x, H - 60, h.r, Math.PI, 0); ctx.fill(); } });
    ctx.fillStyle = '#1a1f30'; hills.forEach(function (h, i) { var x = h.x * 1.3 - cam * 0.55 + 40; if (x > -200 && x < W + 200) { ctx.beginPath(); ctx.moveTo(x - 40, H); ctx.lineTo(x, H - 150 - (i % 3) * 30); ctx.lineTo(x + 40, H); ctx.fill(); } });
    ctx.save(); ctx.translate(-Math.round(cam), 0);
    var c0 = Math.floor(cam / T), c1 = c0 + Math.ceil(W / T) + 1;
    for (var y = 0; y < ROWS; y++) for (var x = c0; x <= c1; x++) {
      var v = tile(x, y); if (!v || x >= map[0].length) continue;
      var px = x * T, py = y * T;
      if (v === 1) { ctx.fillStyle = '#3b2f2a'; ctx.fillRect(px, py, T, T); ctx.fillStyle = '#433530'; if ((x + y) % 3 === 0) ctx.fillRect(px + 6, py + 8, 6, 4); }
      if (v === 2) { ctx.fillStyle = '#3b2f2a'; ctx.fillRect(px, py, T, T); ctx.fillStyle = '#4e8a4a'; ctx.fillRect(px, py, T, 8); ctx.fillStyle = '#5c9c56'; ctx.fillRect(px, py, T, 3); }
      if (v === 3) { ctx.fillStyle = '#7a5a3a'; ctx.fillRect(px, py, T, 12); ctx.fillStyle = '#8d6a45'; ctx.fillRect(px, py, T, 3); ctx.fillStyle = '#5e4429'; ctx.fillRect(px + 2, py + 12, 4, 6); ctx.fillRect(px + T - 6, py + 12, 4, 6); }
      if (v === 4) { ctx.fillStyle = '#9b4a5a'; for (var k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(px + k * 10, py + T); ctx.lineTo(px + k * 10 + 5, py + 12); ctx.lineTo(px + k * 10 + 10, py + T); ctx.fill(); } }
    }
    // lantern goal
    ctx.fillStyle = '#4a3b2a'; ctx.fillRect(goal.x + 13, goal.y, 4, 60);
    ctx.fillStyle = 'rgba(255,200,100,.18)'; ctx.beginPath(); ctx.arc(goal.x + 15, goal.y + 4, 30, 0, 7); ctx.fill();
    ctx.fillStyle = '#f2b33d'; ctx.fillRect(goal.x + 6, goal.y - 6, 18, 20); ctx.fillStyle = '#4a3b2a'; ctx.fillRect(goal.x + 4, goal.y - 9, 22, 4);
    var tt = performance.now() / 300;
    coins.forEach(function (c) { if (c.got) return; ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(c.x, c.y + Math.sin(tt + c.x) * 3, 6, 0, 7); ctx.fill(); ctx.fillStyle = '#ffe1a8'; ctx.beginPath(); ctx.arc(c.x - 1, c.y - 2 + Math.sin(tt + c.x) * 3, 2.5, 0, 7); ctx.fill(); });
    enemies.forEach(function (e) {
      if (e.dead > 0.4) return;
      ctx.save(); ctx.translate(e.x + e.w / 2, e.y + e.h); if (e.dead) ctx.scale(1, 0.4);
      ctx.fillStyle = '#5a6fa8'; ctx.beginPath(); ctx.ellipse(0, -10, 13, 11, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(-13, -10, 26, 8);
      ctx.fillStyle = '#2b3656'; ctx.fillRect(-1, -21, 2, 19);
      ctx.fillStyle = '#fff'; ctx.fillRect(e.vx > 0 ? 6 : -10, -12, 4, 4);
      ctx.restore();
    });
    fx = fx.filter(function (f) { f.t += 1 / 60; ctx.globalAlpha = 1 - f.t * 2; ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(f.x, f.y, 6 + f.t * 30, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; return f.t < 0.5; });
    // Wick
    if (!(pl.dead && Math.floor(pl.dead * 10) % 2)) {
      var x = pl.x, y = pl.y;
      ctx.fillStyle = '#d9a441'; ctx.beginPath(); ctx.roundRect(x, y + 6, pl.w, pl.h - 8, 5); ctx.fill();
      ctx.fillStyle = '#b5832b'; ctx.beginPath(); ctx.moveTo(x - 2, y + 12); ctx.lineTo(x + pl.w / 2, y - 4); ctx.lineTo(x + pl.w + 2, y + 12); ctx.fill();
      ctx.fillStyle = '#1a1d2b'; ctx.fillRect(x + (pl.face > 0 ? 10 : 3), y + 12, 3, 4);
      ctx.fillStyle = '#2b2f3a'; ctx.fillRect(x + 2, y + pl.h - 3, 6, 3); ctx.fillRect(x + pl.w - 8, y + pl.h - 3, 6, 3);
      var lx = x + (pl.face > 0 ? pl.w + 3 : -7);
      ctx.fillStyle = 'rgba(255,200,100,.16)'; ctx.beginPath(); ctx.arc(lx + 2, y + 18, 16, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffcf6b'; ctx.fillRect(lx, y + 14, 5, 7);
    }
    ctx.restore();
  }

  var last = 0;
  function frame(t) {
    var dt = Math.min(0.033, (t - last) / 1000 || 0); last = t;
    if (BN.paused) dt = 0;
    if ((state === 'play' || state === 'demo') && dt) { update(dt / 2); update(dt / 2); }
    if (map) draw();
    document.getElementById('hl').textContent = state === 'play' ? LV[li].name : '';
    document.getElementById('hr').textContent = state === 'play' ? got + ' / ' + coins.length + ' embers · ' + timer.toFixed(1) + ' s' : '';
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  function showMenu() {
    state = 'demo'; demo = true; build(0);
    document.getElementById('done').hidden = true; document.getElementById('menu').hidden = false;
    var box = document.getElementById('levels'); box.innerHTML = '';
    LV.forEach(function (L, i) {
      var b = document.createElement('button'); b.className = 'b lv' + (i === prog.unlocked - 1 ? '' : ' alt'); b.textContent = String(i + 1);
      var best = prog.best[String(i)];
      b.title = L.name + (best ? ' · ' + best.e + ' embers' : '');
      b.setAttribute('aria-label', 'Level ' + (i + 1) + ': ' + L.name + (i >= prog.unlocked ? ' (locked)' : ''));
      b.disabled = i >= prog.unlocked; if (b.disabled) b.style.opacity = 0.4;
      b.onclick = function () { startLevel(i); };
      box.appendChild(b);
    });
    BN.focus(box.children[prog.unlocked - 1]);
  }
  document.getElementById('next').onclick = function () { startLevel(Math.min(LV.length - 1, li + 1)); };
  document.getElementById('tomenu').onclick = showMenu;

  if (BN.touch) {
    BN.touchPad([{ label: '◀', code: 'ArrowLeft', cls: 'l1', aria: 'Left' }, { label: '▶', code: 'ArrowRight', cls: 'l2', aria: 'Right' }, { label: '▲', code: 'Space', cls: 'r1', aria: 'Jump' }]);
    var s2 = document.createElement('style'); s2.textContent = '.l1{left:16px}.l2{left:92px}.r1{right:16px}'; document.head.appendChild(s2);
    document.getElementById('help').textContent = 'Use the on-screen arrows to move and ▲ to jump.';
  }

  BN.ready(function () {
    var p = BN.load('progress', null); if (p && p.unlocked) prog = p;
    showMenu();
    if (BN.params.get('autoplay')) document.getElementById('menu').hidden = true;
    BN.loaded();
    requestAnimationFrame(frame);
  });
})();
