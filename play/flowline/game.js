/* Flowline — Beatnivo original, MIT licensed */
(function () {
  'use strict';
  var W = 640, H = 760, LEVELS = 40;
  var st = BN.stage(document.getElementById('c'), W, H);
  var ctx = st.ctx;
  // directions: 0=up 1=right 2=down 3=left (bit masks 1,2,4,8)
  var DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  var level = 1, unlocked = 1, n, grid, src, moves, cur = { x: 0, y: 0 }, filled, solved = false, solveT = 0, state = 'menu', bestMoves = {};
  var BOARD = 560, OX = 40, OY = 150;

  function rng(seed) { var s = seed % 2147483647; if (s <= 0) s += 2147483646; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  function rot(m, k) { k = ((k % 4) + 4) % 4; for (var i = 0; i < k; i++) m = ((m << 1) | (m >> 3)) & 15; return m; }

  function gen(lv) {
    n = Math.min(9, 4 + Math.floor((lv - 1) / 6));
    var r = rng(lv * 7919 + 13);
    grid = []; for (var y = 0; y < n; y++) { grid.push([]); for (var x = 0; x < n; x++) grid[y].push({ m: 0, sol: 0 }); }
    src = { x: Math.floor(r() * n), y: Math.floor(r() * n) };
    var seen = {}, stack = [[src.x, src.y]]; seen[src.x + ',' + src.y] = 1;
    while (stack.length) {
      // pick from the end mostly (long corridors) and sometimes random (branches)
      var idx = r() < 0.75 ? stack.length - 1 : Math.floor(r() * stack.length);
      var c = stack[idx], opts = [];
      for (var d = 0; d < 4; d++) {
        var nx = c[0] + DX[d], ny = c[1] + DY[d];
        if (nx < 0 || ny < 0 || nx >= n || ny >= n || seen[nx + ',' + ny]) continue;
        if (grid[c[1]][c[0]].m && countBits(grid[c[1]][c[0]].m) >= 3) continue;
        opts.push(d);
      }
      if (!opts.length) { stack.splice(idx, 1); continue; }
      var dd = opts[Math.floor(r() * opts.length)], tx = c[0] + DX[dd], ty = c[1] + DY[dd];
      grid[c[1]][c[0]].m |= 1 << dd; grid[ty][tx].m |= 1 << ((dd + 2) % 4);
      seen[tx + ',' + ty] = 1; stack.push([tx, ty]);
    }
    // any cell left unvisited because of the branch limit: attach it to a neighbour
    for (var y2 = 0; y2 < n; y2++) for (var x2 = 0; x2 < n; x2++) if (!seen[x2 + ',' + y2]) {
      for (var d2 = 0; d2 < 4; d2++) { var ax = x2 + DX[d2], ay = y2 + DY[d2]; if (ax >= 0 && ay >= 0 && ax < n && ay < n && seen[ax + ',' + ay]) { grid[y2][x2].m |= 1 << d2; grid[ay][ax].m |= 1 << ((d2 + 2) % 4); seen[x2 + ',' + y2] = 1; break; } }
    }
    for (var y3 = 0; y3 < n; y3++) for (var x3 = 0; x3 < n; x3++) { var g = grid[y3][x3]; g.sol = g.m; g.m = rot(g.m, Math.floor(r() * 4)); g.a = 0; }
    moves = 0; solved = false; cur = { x: src.x, y: src.y };
    flow();
    if (solved) { grid[0][0].m = rot(grid[0][0].m, 1); flow(); }
  }
  function countBits(m) { var c = 0; while (m) { c += m & 1; m >>= 1; } return c; }

  function flow() {
    filled = {}; var q = [[src.x, src.y]]; filled[src.x + ',' + src.y] = 1; var cnt = 1;
    while (q.length) {
      var c = q.shift(), m = grid[c[1]][c[0]].m;
      for (var d = 0; d < 4; d++) {
        if (!(m & (1 << d))) continue;
        var nx = c[0] + DX[d], ny = c[1] + DY[d];
        if (nx < 0 || ny < 0 || nx >= n || ny >= n || filled[nx + ',' + ny]) continue;
        if (!(grid[ny][nx].m & (1 << ((d + 2) % 4)))) continue;
        filled[nx + ',' + ny] = 1; cnt++; q.push([nx, ny]);
      }
    }
    if (cnt === n * n && !solved) win();
  }

  function win() {
    solved = true; solveT = 0;
    [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { BN.audio.tone(f, 0.18, 'triangle', 0.3); }, i * 90); });
    if (!bestMoves[level] || moves < bestMoves[level]) bestMoves[level] = moves;
    if (level >= unlocked && level < LEVELS) unlocked = level + 1;
    BN.save('progress', { unlocked: unlocked, best: bestMoves, level: Math.min(LEVELS, level + 1) });
    var solvedCount = Object.keys(bestMoves).length;
    BN.score(solvedCount, 'Levels solved', true);
  }

  function turn(x, y, dir) {
    if (solved || state !== 'play') return;
    var g = grid[y][x]; g.m = rot(g.m, dir); g.a = -dir * Math.PI / 2; moves++;
    BN.audio.tone(dir > 0 ? 330 : 294, 0.05, 'square', 0.12);
    flow();
  }

  function next() { if (level < LEVELS) { level++; gen(level); } }

  function tileXY(px, py) { var s = BOARD / n, x = Math.floor((px - OX) / s), y = Math.floor((py - OY) / s); return x >= 0 && y >= 0 && x < n && y < n ? { x: x, y: y } : null; }

  function drawPipe(cx, cy, s, m, wet) {
    var w = Math.max(8, s * 0.26);
    ctx.lineCap = 'butt';
    for (var pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? (wet ? '#4ab0e8' : '#59606b') : (wet ? '#1f5f86' : '#353a42');
      ctx.lineWidth = pass ? w - 6 : w;
      for (var d = 0; d < 4; d++) if (m & (1 << d)) { ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + DX[d] * s / 2, cy + DY[d] * s / 2); ctx.stroke(); }
      ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(cx, cy, (pass ? w - 6 : w) / 2, 0, 7); ctx.fill();
    }
    if (countBits(m) === 1) { ctx.fillStyle = wet ? '#4ab0e8' : '#59606b'; ctx.beginPath(); ctx.arc(cx, cy, w * 0.75, 0, 7); ctx.fill(); ctx.fillStyle = '#14171b'; ctx.beginPath(); ctx.arc(cx, cy, w * 0.35, 0, 7); ctx.fill(); }
  }

  function draw(dt) {
    ctx.fillStyle = '#14171b'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#e8eaed'; ctx.font = '700 30px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('Level ' + level, OX, 70);
    ctx.font = '500 16px system-ui, sans-serif'; ctx.fillStyle = '#9aa1ab';
    ctx.fillText(n + '×' + n + ' · ' + moves + ' moves' + (bestMoves[level] ? ' · best ' + bestMoves[level] : ''), OX, 100);
    var total = n * n, have = Object.keys(filled).length;
    ctx.textAlign = 'right'; ctx.fillText(have + ' / ' + total + ' tiles flowing', W - OX, 100);
    ctx.fillStyle = '#262b31'; ctx.fillRect(OX, 118, BOARD, 6); ctx.fillStyle = '#4ab0e8'; ctx.fillRect(OX, 118, BOARD * have / total, 6);
    var s = BOARD / n;
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) {
      var g = grid[y][x], px = OX + x * s, py = OY + y * s, wet = filled[x + ',' + y];
      ctx.fillStyle = (x + y) % 2 ? '#1c2025' : '#1f2329'; ctx.fillRect(px, py, s, s);
      if (g.a) { g.a *= Math.pow(0.0001, dt); if (Math.abs(g.a) < 0.01) g.a = 0; }
      ctx.save(); ctx.translate(px + s / 2, py + s / 2); ctx.rotate(g.a); drawPipe(0, 0, s, g.m, wet); ctx.restore();
      if (x === src.x && y === src.y) { ctx.fillStyle = '#f2b33d'; ctx.beginPath(); ctx.roundRect(px + s * 0.3, py + s * 0.3, s * 0.4, s * 0.4, 4); ctx.fill(); }
    }
    if (state === 'play' && !BN.touch) { ctx.strokeStyle = '#f2b33d'; ctx.lineWidth = 3; ctx.strokeRect(OX + cur.x * s + 2, OY + cur.y * s + 2, s - 4, s - 4); }
    ctx.strokeStyle = '#2b3037'; ctx.lineWidth = 2; ctx.strokeRect(OX - 1, OY - 1, BOARD + 2, BOARD + 2);
    if (solved) {
      solveT += dt;
      ctx.fillStyle = 'rgba(20,23,27,' + Math.min(0.8, solveT * 2) + ')'; ctx.fillRect(OX, OY + BOARD / 2 - 60, BOARD, 120);
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '700 28px system-ui, sans-serif';
      ctx.fillText(level < LEVELS ? 'Level complete' : 'All 40 levels complete', W / 2, OY + BOARD / 2 - 8);
      ctx.font = '500 16px system-ui, sans-serif'; ctx.fillStyle = '#c3c8cf';
      ctx.fillText(level < LEVELS ? 'Tap or press Space for the next level' : 'Thanks for playing', W / 2, OY + BOARD / 2 + 26);
    }
    // footer buttons
    btns.forEach(function (b) { ctx.fillStyle = b.dis && b.dis() ? '#1c2025' : '#262b31'; ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 7); ctx.fill(); ctx.fillStyle = b.dis && b.dis() ? '#4a5059' : '#e8eaed'; ctx.font = '600 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.t, b.x + b.w / 2, b.y + b.h / 2 + 1); ctx.textBaseline = 'alphabetic'; });
  }

  var btns = [
    { t: '‹ Prev', x: OX, y: 726, w: 120, h: 26, act: function () { if (level > 1) { level--; gen(level); } }, dis: function () { return level <= 1; } },
    { t: 'Restart', x: W / 2 - 60, y: 726, w: 120, h: 26, act: function () { gen(level); } },
    { t: 'Next ›', x: W - OX - 120, y: 726, w: 120, h: 26, act: next, dis: function () { return level >= unlocked || level >= LEVELS; } }
  ];

  var cv = document.getElementById('c');
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  cv.addEventListener('pointerdown', function (e) {
    if (state !== 'play') return;
    var p = st.toLocal(e.clientX, e.clientY);
    for (var i = 0; i < btns.length; i++) { var b = btns[i]; if (p.x > b.x && p.x < b.x + b.w && p.y > b.y - 8 && p.y < b.y + b.h + 8) { if (!(b.dis && b.dis())) b.act(); return; } }
    if (solved) { next(); return; }
    var t = tileXY(p.x, p.y); if (!t) return;
    cur = t; turn(t.x, t.y, e.button === 2 ? -1 : 1);
  });

  var last = 0;
  function frame(t) {
    var dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    if (state === 'play') {
      if (BN.hit('ArrowLeft')) cur.x = Math.max(0, cur.x - 1);
      if (BN.hit('ArrowRight')) cur.x = Math.min(n - 1, cur.x + 1);
      if (BN.hit('ArrowUp')) cur.y = Math.max(0, cur.y - 1);
      if (BN.hit('ArrowDown')) cur.y = Math.min(n - 1, cur.y + 1);
      if (BN.hit('Space') || BN.hit('Enter')) { if (solved) next(); else turn(cur.x, cur.y, 1); }
      if (BN.hit('KeyR')) gen(level);
    }
    if (grid) draw(dt);
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  document.getElementById('go').onclick = function () { document.getElementById('menu').hidden = true; state = 'play'; BN.gameplayStart();  };
  if (BN.touch) document.getElementById('help').textContent = 'Tap a tile to rotate it.';

  BN.ready(function () {
    var p = BN.load('progress', null);
    if (p) { unlocked = p.unlocked || 1; bestMoves = p.best || {}; level = Math.min(p.level || 1, unlocked); }
    document.getElementById('prog').textContent = p ? 'Continue from level ' + level + ' · ' + Object.keys(bestMoves).length + ' of ' + LEVELS + ' solved' : '';
    if (p) document.getElementById('go').textContent = 'Continue';
    gen(level);
    if (BN.params.get('autoplay')) { document.getElementById('menu').hidden = true; state = 'play'; }
    else BN.focus(document.getElementById('go'));
    BN.loaded();
    requestAnimationFrame(frame);
  });
  window.__pipeSolve = function () { for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) grid[y][x].m = grid[y][x].sol; flow(); };
})();
