/* Tank Duel — Beatnivo original, MIT licensed */
(function () {
  'use strict';
  var W = 960, H = 540, WIN = 5, B = 18;
  var st = BN.stage(document.getElementById('c'), W, H);
  var ctx = st.ctx;
  var YEL = '#FFCA42', YEL_D = '#b8861a', BLU = '#38D9C5', BLU_D = '#1d8f82';

  /* ---------- tiny value noise for ground textures ---------- */
  function hash(x, y, s) {
    var h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function vnoise(x, y, s) {
    var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  function fbm(x, y, s) { return vnoise(x, y, s) * 0.55 + vnoise(x * 2.1, y * 2.1, s + 1) * 0.28 + vnoise(x * 4.3, y * 4.3, s + 2) * 0.17; }
  function hexRgb(h) { var n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rnd(seed) { var s = seed % 2147483647; if (s <= 0) s += 2147483646; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }

  /* ---------- arenas ---------- */
  var ARENAS = [
    { name: 'Dust Bowl', theme: 'desert', walls: [[300, 120, 30, 140], [630, 280, 30, 140], [450, 246, 60, 48], [150, 372, 140, 28], [670, 140, 140, 28]] },
    { name: 'Pine Ridge', theme: 'forest', walls: [[240, B, 28, 176], [692, H - B - 176, 28, 176], [400, 156, 160, 28], [400, 356, 160, 28], [120, 300, 84, 28], [756, 212, 84, 28]] },
    { name: 'Harbour Yard', theme: 'docks', walls: [[200, 190, 40, 160], [720, 190, 40, 160], [380, 78, 200, 40], [380, 422, 200, 40], [460, 246, 40, 48]] },
    { name: 'Frozen Lake', theme: 'snow', walls: [[170, 110, 56, 56], [734, 374, 56, 56], [452, B, 56, 120], [452, H - B - 120, 56, 120], [300, 300, 30, 120], [630, 120, 30, 120]] }
  ];
  var THEMES = {
    desert: { g1: '#b98a50', g2: '#e0bd7d', wallTop: '#cfa56c', wallSide: '#8f6538', line: 'rgba(120,80,40,.35)' },
    forest: { g1: '#36592f', g2: '#628d42', wallTop: '#8a8c80', wallSide: '#55574e', line: 'rgba(30,32,26,.35)' },
    docks: { g1: '#4d5462', g2: '#6f7787', wallTop: '#8a909c', wallSide: '#565c68', line: 'rgba(0,0,0,.25)' },
    snow: { g1: '#c9d8e8', g2: '#f4f8fc', wallTop: '#a9d3f0', wallSide: '#6f9fc4', line: 'rgba(80,120,160,.3)' }
  };
  var CONTAINER = ['#2459F5', '#FF795F', '#38D9C5', '#FFCA42', '#2459F5'];
  var bgCache = {};

  function makeBg(ai) {
    if (bgCache[ai]) return bgCache[ai];
    var A = ARENAS[ai], T = THEMES[A.theme], S = 2;
    var c = document.createElement('canvas'); c.width = W * S; c.height = H * S;
    var g = c.getContext('2d');
    // ground texture, computed at 1x and scaled up
    var tex = document.createElement('canvas'); tex.width = W / 2; tex.height = H / 2;
    var tg = tex.getContext('2d'), img = tg.createImageData(tex.width, tex.height), d = img.data;
    var c1 = hexRgb(T.g1), c2 = hexRgb(T.g2), seed = ai * 7 + 3;
    for (var y = 0; y < tex.height; y++) for (var x = 0; x < tex.width; x++) {
      var n = fbm(x / 38, y / 38, seed), col;
      if (A.theme === 'desert') { n = n * 0.7 + 0.3 * (0.5 + 0.5 * Math.sin(y * 0.22 + x * 0.05 + n * 9)); col = mix(c1, c2, n); }
      else if (A.theme === 'forest') { col = mix(c1, c2, n); if (n > 0.66) col = mix(col, [120, 92, 60], Math.min(1, (n - 0.66) * 6)); }
      else if (A.theme === 'docks') { col = mix(c1, c2, n * 0.6 + hash(x, y, 9) * 0.4); if (fbm(x / 22, y / 22, seed + 5) > 0.79) col = mix(col, [30, 32, 38], 0.35); }
      else { col = mix(c1, c2, n); if (n < 0.34) col = mix(col, [168, 204, 232], Math.min(0.7, (0.34 - n) * 4)); }
      var j = (hash(x, y, 4) - 0.5) * 10, i = (y * tex.width + x) * 4;
      d[i] = col[0] + j; d[i + 1] = col[1] + j; d[i + 2] = col[2] + j; d[i + 3] = 255;
    }
    tg.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true; g.drawImage(tex, 0, 0, W * S, H * S);
    g.scale(S, S);
    var r = rnd(ai * 131 + 17);
    // theme decoration
    if (A.theme === 'docks') {
      g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1;
      for (var x2 = 0; x2 < W; x2 += 96) { g.beginPath(); g.moveTo(x2, 0); g.lineTo(x2, H); g.stroke(); }
      for (var y2 = 0; y2 < H; y2 += 96) { g.beginPath(); g.moveTo(0, y2); g.lineTo(W, y2); g.stroke(); }
      g.fillStyle = 'rgba(255,202,66,.75)';
      for (var k = 40; k < W - 40; k += 44) { g.fillRect(k, H / 2 - 2, 24, 4); }
      g.save(); g.strokeStyle = 'rgba(255,202,66,.55)'; g.lineWidth = 3; g.strokeRect(46, H / 2 - 60, 70, 120); g.strokeRect(W - 116, H / 2 - 60, 70, 120); g.restore();
    }
    for (var q = 0; q < 70; q++) {
      var dx = 30 + r() * (W - 60), dy = 30 + r() * (H - 60);
      if (A.theme === 'forest') {
        if (q % 3 === 0) { g.fillStyle = 'rgba(30,60,25,.5)'; blob(g, dx, dy, 5 + r() * 6, r); }
        else { var fl = ['#FFCA42', '#ffffff', '#FF795F'][q % 3 === 1 ? 0 : (r() < 0.5 ? 1 : 2)]; g.fillStyle = fl; g.beginPath(); g.arc(dx, dy, 1.6, 0, 7); g.fill(); }
      } else if (A.theme === 'desert') {
        if (q % 4 === 0) { g.fillStyle = 'rgba(90,64,38,.55)'; blob(g, dx, dy, 3 + r() * 5, r); g.fillStyle = 'rgba(255,240,210,.35)'; g.beginPath(); g.arc(dx - 1, dy - 1, 1.5, 0, 7); g.fill(); }
        else { g.fillStyle = 'rgba(110,80,40,.25)'; g.fillRect(dx, dy, 2, 2); }
      } else if (A.theme === 'snow') {
        if (q % 5 === 0) { g.strokeStyle = 'rgba(120,160,200,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(dx, dy); g.lineTo(dx + 20 * (r() - 0.5), dy + 20 * (r() - 0.5)); g.lineTo(dx + 26 * (r() - 0.5), dy + 26 * (r() - 0.5)); g.stroke(); }
        else { g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(dx, dy, 1.5, 1.5); }
      } else {
        if (q % 6 === 0) { g.fillStyle = 'rgba(15,18,24,.35)'; blob(g, dx, dy, 6 + r() * 10, r); }
      }
    }
    // walls: border then blocks
    var walls = allWalls(ai);
    walls.forEach(function (w, i) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(w[0] + 6, w[1] + 9, w[2], w[3]); });
    walls.forEach(function (w, i) { drawWall(g, w, A.theme, T, i, i < 4); });
    bgCache[ai] = c;
    return c;
  }
  function blob(g, x, y, rad, r) { g.beginPath(); for (var i = 0; i < 9; i++) { var a = i / 9 * Math.PI * 2, rr = rad * (0.7 + r() * 0.5); i ? g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); }

  function drawWall(g, w, theme, T, idx, border) {
    var x = w[0], y = w[1], ww = w[2], hh = w[3], side = 7;
    if (theme === 'docks' && !border) {
      var col = CONTAINER[idx % CONTAINER.length];
      g.fillStyle = shade(col, -0.45); g.fillRect(x, y + hh - side, ww, side);
      g.fillStyle = col; g.fillRect(x, y - side, ww, hh);
      g.strokeStyle = shade(col, -0.25); g.lineWidth = 1.5;
      var horiz = ww > hh;
      for (var k = 6; k < (horiz ? ww : hh) - 4; k += 7) { g.beginPath(); if (horiz) { g.moveTo(x + k, y - side + 3); g.lineTo(x + k, y + hh - side - 3); } else { g.moveTo(x + 3, y - side + k); g.lineTo(x + ww - 3, y - side + k); } g.stroke(); }
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x, y - side, ww, 2);
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.strokeRect(x + .5, y - side + .5, ww - 1, hh - 1);
      return;
    }
    g.fillStyle = T.wallSide; g.fillRect(x, y + hh - side, ww, side);
    g.fillStyle = T.wallTop; g.fillRect(x, y - (border ? 0 : side), ww, hh - (border ? side : 0));
    var top = y - (border ? 0 : side), th = hh - (border ? side : 0);
    g.save(); g.beginPath(); g.rect(x, top, ww, th); g.clip();
    g.strokeStyle = T.line; g.lineWidth = 1;
    if (theme === 'desert') {
      for (var yy = top; yy < top + th; yy += 9) { g.beginPath(); g.moveTo(x, yy); g.lineTo(x + ww, yy); g.stroke(); var off = ((yy - top) / 9 % 2) * 9; for (var xx = x + off; xx < x + ww; xx += 18) { g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx, yy + 9); g.stroke(); } }
    } else if (theme === 'forest') {
      var rr = rnd(idx * 97 + 5);
      for (var yy2 = top; yy2 < top + th; yy2 += 10) for (var xx2 = x - rr() * 10; xx2 < x + ww; xx2 += 12 + rr() * 6) { g.fillStyle = 'rgba(255,255,255,' + (rr() * 0.12) + ')'; g.fillRect(xx2 + 1, yy2 + 1, 10, 8); g.strokeRect(xx2 + .5, yy2 + .5, 11, 9); }
      g.fillStyle = 'rgba(80,130,60,.45)'; for (var m = 0; m < (ww + th) / 10; m++) { g.beginPath(); g.arc(x + rr() * ww, top + rr() * 5, 2 + rr() * 3, 0, 7); g.fill(); }
    } else if (theme === 'snow') {
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x, top, ww, 4);
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(x + ww * 0.2, top + th * 0.3); g.lineTo(x + ww * 0.5, top + th * 0.55); g.lineTo(x + ww * 0.8, top + th * 0.4); g.stroke();
    } else {
      for (var yy3 = top; yy3 < top + th; yy3 += 12) { g.beginPath(); g.moveTo(x, yy3); g.lineTo(x + ww, yy3); g.stroke(); }
      if (border) { g.fillStyle = 'rgba(255,202,66,.8)'; for (var s = (ww > hh ? x : top); s < (ww > hh ? x + ww : top + th); s += 30) { if (ww > hh) g.fillRect(s, top + 3, 14, 4); else g.fillRect(x + 3, s, 4, 14); } }
    }
    g.restore();
    g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x, top, ww, 2);
  }
  function shade(hex, f) { var c = hexRgb(hex); return 'rgb(' + c.map(function (v) { return Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f); }).join(',') + ')'; }
  function allWalls(ai) { return [[0, 0, W, B], [0, H - B, W, B], [0, 0, B, H], [W - B, 0, B, H]].concat(ARENAS[ai].walls); }

  /* ---------- state ---------- */
  var arena = 0, walls, tanks, shells, parts, pickups, decal, dctx, shake = 0;
  var mode = 'cpu', state = 'menu', wins = [0, 0], roundPause = 0, banner = '', sub = '', pickT = 0, roundOver = 0, roundNo = 0, diff = 1;
  var DIFF = [
    { react: 0.45, aimTol: 0.16, bank: 0, dodge: 0.15, speed: 0.8, scan: 0 },
    { react: 0.22, aimTol: 0.09, bank: 1, dodge: 0.55, speed: 0.95, scan: 6 },
    { react: 0.08, aimTol: 0.05, bank: 2, dodge: 0.9, speed: 1, scan: 12 }
  ];

  function newRound() {
    arena = roundNo === 0 ? Math.floor(Math.random() * ARENAS.length) : (arena + 1 + Math.floor(Math.random() * (ARENAS.length - 1))) % ARENAS.length;
    roundNo++;
    walls = allWalls(arena); makeBg(arena);
    if (!decal) { decal = document.createElement('canvas'); decal.width = W; decal.height = H; dctx = decal.getContext('2d'); }
    dctx.clearRect(0, 0, W, H);
    tanks = [
      { x: 64, y: H / 2, a: 0, col: YEL, dark: YEL_D, cd: 0, alive: true, tread: 0, recoil: 0, shield: 0, buff: null, buffT: 0, ai: aiState() },
      { x: W - 64, y: H / 2, a: Math.PI, col: BLU, dark: BLU_D, cd: 0, alive: true, tread: 0, recoil: 0, shield: 0, buff: null, buffT: 0, ai: aiState() }
    ];
    shells = []; parts = []; pickups = []; pickT = 4 + Math.random() * 3; roundOver = 0;
    roundPause = 1.3; banner = 'Round ' + (wins[0] + wins[1] + 1); sub = ARENAS[arena].name;
  }
  function aiState() { return { t: 0, flowT: 0, flow: null, think: 0, plan: null, wiggle: 0 }; }

  function start(m) {
    mode = m; wins = [0, 0]; roundNo = 0; newRound(); state = 'play';
    document.getElementById('menu').hidden = true; document.getElementById('done').hidden = true;
    setupTouch(); BN.gameplayStart();
  }

  function hitWall(x, y, r) {
    for (var i = 0; i < walls.length; i++) { var w = walls[i]; if (x + r > w[0] && x - r < w[0] + w[2] && y + r > w[1] && y - r < w[1] + w[3]) return w; }
    return null;
  }

  /* simulate a shell from (x,y) at angle a; returns 'foe', 'self' or null */
  function traceShot(x, y, a, me, foe, maxB) {
    var vx = Math.cos(a) * 6, vy = Math.sin(a) * 6, b = 0;
    for (var i = 0; i < 330; i++) {
      var nx = x + vx, ny = y + vy;
      if (hitWall(nx, y, 3)) { vx = -vx; b++; nx = x; }
      if (hitWall(x, ny, 3)) { vy = -vy; b++; ny = y; }
      if (b > maxB) return null;
      x = nx; y = ny;
      if ((x - foe.x) * (x - foe.x) + (y - foe.y) * (y - foe.y) < 196) return 'foe';
      if (i > 8 && (x - me.x) * (x - me.x) + (y - me.y) * (y - me.y) < 324) return 'self';
    }
    return null;
  }

  /* breadth-first flow field towards a point, on a 20px grid */
  var GS = 20, GW = W / GS, GH = Math.ceil(H / GS);
  function flowTo(tx, ty) {
    var dist = new Int16Array(GW * GH).fill(-1), q = [], s = Math.floor(ty / GS) * GW + Math.floor(tx / GS);
    dist[s] = 0; q.push(s);
    for (var h = 0; h < q.length; h++) {
      var c = q[h], cx = c % GW, cy = (c / GW) | 0;
      for (var k = 0; k < 4; k++) {
        var nx = cx + [1, -1, 0, 0][k], ny = cy + [0, 0, 1, -1][k];
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        var n = ny * GW + nx; if (dist[n] >= 0) continue;
        if (hitWall(nx * GS + GS / 2, ny * GS + GS / 2, 16)) { dist[n] = 9999; continue; }
        dist[n] = dist[c] + 1; q.push(n);
      }
    }
    return dist;
  }

  function cpu(me, foe, dt) {
    var D = DIFF[state === 'demo' ? 1 : diff], ai = me.ai, out = { f: 0, r: 0, fire: false };
    if (!foe.alive) return out;
    ai.think -= dt; ai.flowT -= dt;
    var want, adiff;
    // 1. can we hit right now along the barrel?
    var shot = traceShot(me.x + Math.cos(me.a) * 24, me.y + Math.sin(me.a) * 24, me.a, me, foe, D.bank);
    if (shot === 'foe') { ai.t += dt; if (ai.t > D.react) { out.fire = true; ai.t = 0; } } else ai.t = 0;
    // 2. pick an aim: straight line if visible, otherwise look for a bank shot
    var direct = Math.atan2(foe.y - me.y, foe.x - me.x);
    if (ai.think <= 0) {
      ai.think = 0.25; ai.plan = null;
      if (traceShot(me.x, me.y, direct, me, foe, 0) === 'foe') ai.plan = direct;
      else if (D.scan) {
        for (var k = 1; k <= D.scan && ai.plan == null; k++) for (var sg = -1; sg <= 1; sg += 2) {
          var aa = me.a + sg * k * 0.13; if (traceShot(me.x, me.y, aa, me, foe, D.bank) === 'foe') { ai.plan = aa; break; }
        }
      }
    }
    if (ai.plan != null) {
      want = ai.plan + (Math.random() - 0.5) * D.aimTol;
      adiff = Math.atan2(Math.sin(want - me.a), Math.cos(want - me.a));
      out.r = adiff > 0.04 ? 1 : adiff < -0.04 ? -1 : 0;
      var dd = Math.hypot(foe.x - me.x, foe.y - me.y);
      out.f = Math.abs(adiff) < 0.3 ? (dd > 320 ? 0.5 : dd < 160 ? -0.4 : 0) : 0;
    } else {
      // 3. hunt along the flow field
      if (ai.flowT <= 0 || !ai.flow) { ai.flow = flowTo(foe.x, foe.y); ai.flowT = 0.5; }
      var cx = Math.floor(me.x / GS), cy = Math.floor(me.y / GS), best = null, bv = 1e9;
      for (var oy = -1; oy <= 1; oy++) for (var ox = -1; ox <= 1; ox++) {
        var nx = cx + ox, ny = cy + oy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        var v = ai.flow[ny * GW + nx]; if (v >= 0 && v < bv) { bv = v; best = [nx * GS + GS / 2, ny * GS + GS / 2]; }
      }
      want = best ? Math.atan2(best[1] - me.y, best[0] - me.x) : direct;
      adiff = Math.atan2(Math.sin(want - me.a), Math.cos(want - me.a));
      out.r = adiff > 0.08 ? 1 : adiff < -0.08 ? -1 : 0;
      out.f = Math.abs(adiff) < 0.9 ? D.speed : 0.15;
      if (hitWall(me.x + Math.cos(me.a) * 26, me.y + Math.sin(me.a) * 26, 10)) { out.f = -0.5; ai.wiggle = 0.3; }
      if (ai.wiggle > 0) { ai.wiggle -= dt; out.f = -0.5; }
    }
    // 4. dodge shells that are about to hit us
    for (var i = 0; i < shells.length; i++) {
      var s = shells[i], rx = me.x - s.x, ry = me.y - s.y, sp = Math.hypot(s.vx, s.vy), tt = (rx * s.vx + ry * s.vy) / (sp * sp);
      if (tt < 0 || tt > 0.55) continue;
      var px = s.x + s.vx * tt - me.x, py = s.y + s.vy * tt - me.y;
      if (px * px + py * py < 900 && hash(i, Math.floor(s.life * 3), 77) < D.dodge) {
        var side = -(px * Math.cos(me.a) + py * Math.sin(me.a));
        out.f = side >= 0 ? 1 : -1; break;
      }
    }
    return out;
  }

  /* ---------- input ---------- */
  var sticks = [null, null], fireTouch = [false, false];
  function controls(i, dt) {
    var t = tanks[i], foe = tanks[1 - i];
    if (state === 'demo' || (i === 1 && mode === 'cpu')) return cpu(t, foe, dt);
    var c;
    if (i === 0) c = { f: (BN.key('KeyW') ? 1 : 0) - (BN.key('KeyS') ? 1 : 0), r: (BN.key('KeyD') ? 1 : 0) - (BN.key('KeyA') ? 1 : 0), fire: BN.hit('Space') };
    else c = { f: (BN.key('ArrowUp') ? 1 : 0) - (BN.key('ArrowDown') ? 1 : 0), r: (BN.key('ArrowRight') ? 1 : 0) - (BN.key('ArrowLeft') ? 1 : 0), fire: BN.hit('Enter') || BN.hit('NumpadEnter') };
    if (i === 0 && mode === 'cpu') {
      c.f += (BN.key('ArrowUp') ? 1 : 0) - (BN.key('ArrowDown') ? 1 : 0);
      c.r += (BN.key('ArrowRight') ? 1 : 0) - (BN.key('ArrowLeft') ? 1 : 0);
      c.fire = c.fire || BN.hit('Enter');
      c.f = Math.max(-1, Math.min(1, c.f)); c.r = Math.max(-1, Math.min(1, c.r));
    }
    var sk = sticks[i];
    if (sk && sk.m > 0.2) {
      var want = Math.atan2(sk.dy, sk.dx), ad = Math.atan2(Math.sin(want - t.a), Math.cos(want - t.a));
      c.r = ad > 0.07 ? 1 : ad < -0.07 ? -1 : 0;
      c.f = Math.abs(ad) < 1.1 ? sk.m : 0.15;
    }
    if (fireTouch[i]) { c.fire = true; fireTouch[i] = false; }
    return c;
  }

  function setupTouch() {
    var tp = document.getElementById('tp');
    tp.innerHTML = '';
    if (!BN.touch) return;
    tp.hidden = false;
    var humans = mode === 'cpu' ? [0] : [0, 1];
    humans.forEach(function (p) {
      var b = document.createElement('button');
      b.className = 'fire ' + (p === 0 ? 'y' : 'bl'); b.textContent = 'FIRE'; b.setAttribute('aria-label', 'Fire');
      if (mode === 'cpu') { b.style.left = 'auto'; b.style.right = '18px'; }
      else if (p === 0) { b.style.bottom = 'auto'; b.style.top = '64px'; }
      var down = function (e) { e.preventDefault(); e.stopPropagation(); fireTouch[p] = true; b.classList.add('on'); };
      var up = function (e) { e.preventDefault(); b.classList.remove('on'); };
      b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
      tp.appendChild(b);
    });
  }
  var touchIds = {};
  window.addEventListener('pointerdown', function (e) {
    if (state !== 'play' || e.pointerType === 'mouse' || (e.target.classList && e.target.classList.contains('fire'))) return;
    var p = mode === 'cpu' ? 0 : (e.clientX < window.innerWidth / 2 ? 0 : 1);
    if (mode === 'cpu' && e.clientX > window.innerWidth * 0.62) return;
    var o = st.toLocal(e.clientX, e.clientY);
    touchIds[e.pointerId] = p; sticks[p] = { ox: o.x, oy: o.y, dx: 0, dy: 0, m: 0 };
  });
  window.addEventListener('pointermove', function (e) {
    var p = touchIds[e.pointerId]; if (p == null || !sticks[p]) return;
    var o = st.toLocal(e.clientX, e.clientY), sk = sticks[p], dx = o.x - sk.ox, dy = o.y - sk.oy, l = Math.hypot(dx, dy);
    sk.dx = dx; sk.dy = dy; sk.m = Math.min(1, l / 55);
  });
  function endTouch(e) { var p = touchIds[e.pointerId]; if (p == null) return; delete touchIds[e.pointerId]; sticks[p] = null; }
  window.addEventListener('pointerup', endTouch); window.addEventListener('pointercancel', endTouch);

  /* ---------- simulation ---------- */
  function drive(t, c, dt) {
    if (!t.alive) return;
    var fast = t.buff === 'speed' ? 1.4 : 1;
    t.a += c.r * 2.7 * dt;
    var sp = c.f * (c.f > 0 ? 150 : 100) * fast;
    var nx = t.x + Math.cos(t.a) * sp * dt, ny = t.y + Math.sin(t.a) * sp * dt, moved = 0;
    if (!hitWall(nx, t.y, 15)) { moved += Math.abs(nx - t.x); t.x = nx; }
    if (!hitWall(t.x, ny, 15)) { moved += Math.abs(ny - t.y); t.y = ny; }
    if (Math.abs(c.r) > 0 && !moved) moved = 1.2;
    t.tread += moved * (c.f < 0 ? -1 : 1);
    if (moved > 0.4) {
      t.markD = (t.markD || 0) + moved;
      if (t.markD > 5) { t.markD = 0; treadMark(t); }
      if (Math.random() < 0.12) parts.push({ x: t.x - Math.cos(t.a) * 16, y: t.y - Math.sin(t.a) * 16, vx: (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 20, life: 0.7, max: 0.7, r: 4, kind: 'dust' });
    }
    t.cd -= dt; t.recoil = Math.max(0, t.recoil - dt * 40);
    if (t.buff) { t.buffT -= dt; if (t.buffT <= 0) t.buff = null; }
    var mine = shells.filter(function (s) { return s.owner === t; }).length;
    if (c.fire && t.cd <= 0 && mine < (t.buff === 'triple' ? 6 : 3)) {
      t.cd = 0.38; t.recoil = 6;
      var angs = t.buff === 'triple' ? [-0.2, 0, 0.2] : [0];
      angs.forEach(function (o) {
        var a = t.a + o, bx = t.x + Math.cos(a) * 24, by = t.y + Math.sin(a) * 24;
        if (hitWall(bx, by, 3)) { bx = t.x; by = t.y; }
        shells.push({ x: bx, y: by, vx: Math.cos(a) * 400, vy: Math.sin(a) * 400, life: 3.2, age: 0, owner: t, b: 0, trail: [] });
      });
      for (var k = 0; k < 6; k++) parts.push({ x: t.x + Math.cos(t.a) * 28, y: t.y + Math.sin(t.a) * 28, vx: Math.cos(t.a + (Math.random() - 0.5)) * 80, vy: Math.sin(t.a + (Math.random() - 0.5)) * 80, life: 0.5, max: 0.5, r: 5, kind: 'smoke' });
      parts.push({ x: t.x + Math.cos(t.a) * 28, y: t.y + Math.sin(t.a) * 28, vx: 0, vy: 0, life: 0.08, max: 0.08, r: 11, kind: 'flash' });
      BN.audio.tone(170, 0.12, 'sawtooth', 0.2, 70); BN.audio.noise(0.08, 0.25);
    }
  }
  function treadMark(t) {
    var col = ARENAS[arena].theme === 'snow' ? 'rgba(110,140,170,.22)' : 'rgba(30,20,10,.14)';
    dctx.save(); dctx.translate(t.x, t.y); dctx.rotate(t.a); dctx.fillStyle = col;
    dctx.fillRect(-3, -15, 5, 5); dctx.fillRect(-3, 10, 5, 5); dctx.restore();
  }

  function stepShells(dt) {
    shells.forEach(function (s) {
      s.age += dt;
      s.trail.push(s.x, s.y); if (s.trail.length > 16) s.trail.splice(0, 2);
      var nx = s.x + s.vx * dt, ny = s.y + s.vy * dt, bounced = false;
      if (hitWall(nx, s.y, 3)) { s.vx = -s.vx; s.b++; nx = s.x; bounced = true; }
      if (hitWall(s.x, ny, 3)) { s.vy = -s.vy; s.b++; ny = s.y; bounced = true; }
      if (bounced) { BN.audio.tone(900, 0.03, 'square', 0.06); for (var k = 0; k < 4; k++) parts.push({ x: s.x, y: s.y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, life: 0.25, max: 0.25, r: 2, kind: 'spark' }); }
      s.x = nx; s.y = ny; s.life -= dt;
      if (s.b > 3) s.life = 0;
      shells.forEach(function (o) { if (o !== s && o.life > 0 && s.life > 0 && Math.abs(o.x - s.x) < 6 && Math.abs(o.y - s.y) < 6) { o.life = 0; s.life = 0; puff(s.x, s.y, 8); } });
      tanks.forEach(function (t, i) {
        if (!t.alive || s.life <= 0) return;
        if (s.owner === t && s.b === 0 && s.age < 0.3) return;
        if (Math.hypot(s.x - t.x, s.y - t.y) < 17) {
          s.life = 0;
          if (t.shield > 0) { t.shield = 0; puff(s.x, s.y, 14, '#38D9C5'); BN.audio.tone(1200, 0.2, 'triangle', 0.2, 400); }
          else kill(i);
        }
      });
    });
    shells = shells.filter(function (s) { return s.life > 0; });
  }
  function puff(x, y, n, col) { for (var k = 0; k < n; k++) parts.push({ x: x, y: y, vx: (Math.random() - 0.5) * 220, vy: (Math.random() - 0.5) * 220, life: 0.4, max: 0.4, r: 2, kind: 'spark', c: col }); }

  var PICK = { shield: { c: '#38D9C5', l: 'S' }, triple: { c: '#FF795F', l: '3' }, speed: { c: '#2459F5', l: '»' } };
  function stepPickups(dt) {
    pickT -= dt;
    if (pickT <= 0 && pickups.length < 2) {
      pickT = 7 + Math.random() * 5;
      for (var tries = 0; tries < 40; tries++) {
        var x = 60 + Math.random() * (W - 120), y = 50 + Math.random() * (H - 100);
        if (hitWall(x, y, 22) || tanks.some(function (t) { return Math.hypot(t.x - x, t.y - y) < 120; })) continue;
        var types = Object.keys(PICK); pickups.push({ x: x, y: y, type: types[Math.floor(Math.random() * types.length)], t: 0 }); break;
      }
    }
    pickups.forEach(function (p) {
      p.t += dt;
      tanks.forEach(function (t) {
        if (!t.alive || p.got || Math.hypot(t.x - p.x, t.y - p.y) > 24) return;
        p.got = true;
        if (p.type === 'shield') t.shield = 1; else { t.buff = p.type; t.buffT = 8; }
        BN.audio.tone(660, 0.12, 'triangle', 0.25, 1320);
        puff(p.x, p.y, 12, PICK[p.type].c);
      });
    });
    pickups = pickups.filter(function (p) { return !p.got && p.t < 14; });
  }

  function kill(i) {
    var t = tanks[i]; t.alive = false; shake = 10;
    for (var k = 0; k < 30; k++) parts.push({ x: t.x, y: t.y, vx: (Math.random() - 0.5) * 380, vy: (Math.random() - 0.5) * 380, life: 0.6 + Math.random() * 0.4, max: 1, r: 3, kind: 'spark', c: k % 2 ? t.col : '#ffb45a' });
    for (var j = 0; j < 14; j++) parts.push({ x: t.x + (Math.random() - 0.5) * 20, y: t.y + (Math.random() - 0.5) * 20, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60 - 20, life: 1.2 + Math.random(), max: 2.2, r: 8 + Math.random() * 8, kind: 'smoke' });
    parts.push({ x: t.x, y: t.y, vx: 0, vy: 0, life: 0.18, max: 0.18, r: 44, kind: 'flash' });
    dctx.fillStyle = 'rgba(20,14,10,.45)'; dctx.beginPath(); dctx.arc(t.x, t.y, 24, 0, 7); dctx.fill();
    dctx.fillStyle = 'rgba(20,14,10,.25)'; dctx.beginPath(); dctx.arc(t.x, t.y, 36, 0, 7); dctx.fill();
    BN.audio.noise(0.5, 0.7); BN.audio.tone(90, 0.4, 'sawtooth', 0.3, 40);
    roundOver = 1.6;
  }
  function resolveRound() {
    var a0 = tanks[0].alive, a1 = tanks[1].alive;
    if (a0 && !a1) wins[0]++; else if (a1 && !a0) wins[1]++;
    if (state === 'demo') { if (wins[0] + wins[1] > 6) wins = [0, 0]; newRound(); return; }
    var w = wins[0] >= WIN ? 0 : wins[1] >= WIN ? 1 : -1;
    if (w >= 0) finish(w); else newRound();
  }

  function finish(w) {
    state = 'done'; BN.gameplayStop();
    var cpuWin = mode === 'cpu' && w === 1;
    document.getElementById('dt').textContent = mode === 'cpu' ? (cpuWin ? 'The CPU takes this one' : 'You win the duel') : (w === 0 ? 'Yellow wins' : 'Blue wins');
    document.getElementById('ds').textContent = wins[0] + ' – ' + wins[1];
    var p = '';
    if (mode === 'cpu' && w === 0) {
      var n = BN.load('cpuWins', 0) + 1; BN.save('cpuWins', n); BN.score(n, 'Duels won vs CPU', true);
      p = n === 1 ? 'Your first win against the CPU.' : 'That makes ' + n + ' wins against the CPU.';
      if (diff < 2) p += ' Try ' + ['Normal', 'Hard'][diff] + ' next.';
    } else if (cpuWin) p = 'Tip: shells that bounce once count. Use the walls.';
    document.getElementById('dp').textContent = p;
    document.getElementById('done').hidden = false; document.getElementById('tp').hidden = true; BN.focus(document.getElementById('again'));
  }

  /* ---------- drawing ---------- */
  function drawTank(t) {
    if (!t.alive) return;
    ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.a);
    ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); ctx.roundRect(-14, -13, 34, 32, 5); ctx.fill();
    // treads
    ctx.fillStyle = '#1b1f2a'; ctx.beginPath(); ctx.roundRect(-18, -17, 36, 9, 3); ctx.roundRect(-18, 8, 36, 9, 3); ctx.fill();
    ctx.strokeStyle = '#3a4152'; ctx.lineWidth = 1.5;
    var ph = ((t.tread % 5) + 5) % 5;
    for (var x = -17 + ph; x < 17; x += 5) { ctx.beginPath(); ctx.moveTo(x, -16); ctx.lineTo(x, -9); ctx.moveTo(x, 9); ctx.lineTo(x, 16); ctx.stroke(); }
    // hull
    var gr = ctx.createLinearGradient(0, -12, 0, 12); gr.addColorStop(0, shade(t.col, 0.25)); gr.addColorStop(1, t.dark);
    ctx.fillStyle = gr; ctx.beginPath(); ctx.roundRect(-15, -11, 30, 22, 4); ctx.fill();
    ctx.strokeStyle = 'rgba(16,29,61,.5)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(16,29,61,.35)'; ctx.fillRect(-13, -3, 4, 6);
    // barrel(s)
    var rc = t.recoil, bars = t.buff === 'triple' ? [-0.2, 0, 0.2] : [0];
    bars.forEach(function (o) { ctx.save(); ctx.rotate(o); ctx.fillStyle = '#101D3D'; ctx.fillRect(4 - rc, -3, 24, 6); ctx.fillStyle = '#2a3a66'; ctx.fillRect(4 - rc, -3, 24, 2); ctx.fillStyle = '#101D3D'; ctx.fillRect(24 - rc, -4, 5, 8); ctx.restore(); });
    // turret
    ctx.fillStyle = t.dark; ctx.beginPath(); ctx.arc(-1, 0, 9.5, 0, 7); ctx.fill();
    ctx.fillStyle = shade(t.col, 0.15); ctx.beginPath(); ctx.arc(-2, -1, 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.arc(-4, -3, 2.5, 0, 7); ctx.fill();
    ctx.restore();
    if (t.shield) { ctx.strokeStyle = 'rgba(56,217,197,' + (0.55 + Math.sin(performance.now() / 120) * 0.25) + ')'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(t.x, t.y, 25, 0, 7); ctx.stroke(); }
    if (t.buff) { var frac = Math.max(0, t.buffT / 8); ctx.strokeStyle = PICK[t.buff].c; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(t.x, t.y, 29, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2); ctx.stroke(); }
  }
  function drawPickup(p) {
    var bob = Math.sin(p.t * 4) * 2, fade = p.t > 12 ? (Math.sin(p.t * 20) > 0 ? 1 : 0.3) : 1, info = PICK[p.type];
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + 12, 13, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = info.c; ctx.beginPath(); ctx.arc(p.x, p.y + bob, 16 + Math.sin(p.t * 6) * 2, 0, 7); ctx.globalAlpha = fade * 0.25; ctx.fill(); ctx.globalAlpha = fade;
    ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.roundRect(p.x - 11, p.y - 11 + bob, 22, 22, 4); ctx.fill();
    ctx.fillStyle = '#b07a3e'; ctx.fillRect(p.x - 9, p.y - 9 + bob, 18, 18);
    ctx.fillStyle = info.c; ctx.beginPath(); ctx.arc(p.x, p.y + bob, 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#101D3D'; ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(info.l, p.x, p.y + bob + 0.5);
    ctx.globalAlpha = 1;
  }
  function drawParts() {
    parts.forEach(function (p) {
      var k = Math.max(0, p.life / p.max);
      if (p.kind === 'smoke') { ctx.fillStyle = 'rgba(60,62,70,' + (k * 0.45) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.8 - k), 0, 7); ctx.fill(); }
      else if (p.kind === 'dust') { ctx.fillStyle = ARENAS[arena].theme === 'snow' ? 'rgba(255,255,255,' + k * 0.5 + ')' : 'rgba(150,120,80,' + (k * 0.3) + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.6 - k), 0, 7); ctx.fill(); }
      else if (p.kind === 'flash') { ctx.fillStyle = 'rgba(255,230,160,' + k + ')'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
      else { ctx.globalAlpha = k; ctx.fillStyle = p.c || '#ffd27a'; ctx.fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r); ctx.globalAlpha = 1; }
    });
  }
  function pill(x, y, w, h, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill(); }
  function drawHud() {
    var cx = W / 2, y = 30;
    pill(cx - 150, y - 16, 300, 32, 'rgba(16,29,61,.82)');
    ctx.font = '800 13px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    var n1 = mode === 'cpu' && state !== 'demo' ? 'YOU' : 'YELLOW', n2 = mode === 'cpu' && state !== 'demo' ? 'CPU' : 'BLUE';
    ctx.textAlign = 'left'; ctx.fillStyle = YEL; ctx.fillText(n1, cx - 136, y + 1);
    ctx.textAlign = 'right'; ctx.fillStyle = BLU; ctx.fillText(n2, cx + 136, y + 1);
    for (var i = 0; i < WIN; i++) {
      ctx.fillStyle = i < wins[0] ? YEL : 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(cx - 70 + i * 13, y, 4.5, 0, 7); ctx.fill();
      ctx.fillStyle = i < wins[1] ? BLU : 'rgba(255,255,255,.18)'; ctx.beginPath(); ctx.arc(cx + 70 - i * 13, y, 4.5, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(cx - 1, y - 8, 2, 16);
    if (roundPause > 0 && banner) {
      var a = Math.min(1, roundPause * 2);
      ctx.globalAlpha = a; pill(cx - 140, H / 2 - 44, 280, 88, 'rgba(16,29,61,.85)');
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '800 34px system-ui, sans-serif'; ctx.fillText(banner, cx, H / 2 - 10);
      ctx.fillStyle = '#38D9C5'; ctx.font = '700 15px system-ui, sans-serif'; ctx.fillText(sub, cx, H / 2 + 22); ctx.globalAlpha = 1;
    }
    sticks.forEach(function (sk, i) {
      if (!sk) return;
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sk.ox, sk.oy, 55, 0, 7); ctx.stroke();
      var l = Math.hypot(sk.dx, sk.dy), k = l > 55 ? 55 / l : 1;
      ctx.fillStyle = i ? 'rgba(56,217,197,.6)' : 'rgba(255,202,66,.6)'; ctx.beginPath(); ctx.arc(sk.ox + sk.dx * k, sk.oy + sk.dy * k, 20, 0, 7); ctx.fill();
    });
  }

  function draw() {
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    ctx.drawImage(bgCache[arena], 0, 0, W, H);
    ctx.drawImage(decal, 0, 0);
    pickups.forEach(drawPickup);
    shells.forEach(function (s) {
      var tr = s.trail; ctx.strokeStyle = s.owner.col; ctx.lineWidth = 2; ctx.globalAlpha = 0.45; ctx.beginPath();
      for (var i = 0; i < tr.length; i += 2) i ? ctx.lineTo(tr[i], tr[i + 1]) : ctx.moveTo(tr[i], tr[i + 1]);
      ctx.lineTo(s.x, s.y); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.arc(s.x + 3, s.y + 4, 3.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff8e6'; ctx.beginPath(); ctx.arc(s.x, s.y, 4, 0, 7); ctx.fill();
      ctx.fillStyle = s.owner.col; ctx.beginPath(); ctx.arc(s.x, s.y, 2.2, 0, 7); ctx.fill();
    });
    tanks.forEach(drawTank);
    drawParts();
    ctx.restore();
    drawHud();
  }

  var last = 0;
  function frame(t) {
    var dt = Math.min(0.033, (t - last) / 1000 || 0); last = t;
    if (BN.paused) dt = 0;
    if ((state === 'play' || state === 'demo') && walls && dt) {
      if (roundPause > 0) roundPause -= dt;
      else {
        var c0 = controls(0, dt), c1 = controls(1, dt);
        drive(tanks[0], c0, dt); drive(tanks[1], c1, dt);
        stepShells(dt); stepPickups(dt);
        if (roundOver > 0) { roundOver -= dt; if (roundOver <= 0) resolveRound(); }
      }
    }
    shake = Math.max(0, shake - dt * 30);
    parts = (parts || []).filter(function (p) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.93; p.vy *= 0.93; p.life -= dt; return p.life > 0; });
    if (walls) draw();
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  function showMenu() { state = 'demo'; wins = [0, 0]; roundNo = 0; newRound(); banner = ''; document.getElementById('tp').hidden = true; document.getElementById('done').hidden = true; document.getElementById('menu').hidden = false; BN.focus(document.getElementById('m1')); }
  document.getElementById('m1').onclick = function () { start('cpu'); };
  document.getElementById('m2').onclick = function () { start('2p'); };
  document.getElementById('again').onclick = function () { start(mode); };
  document.getElementById('tomenu').onclick = showMenu;
  Array.prototype.forEach.call(document.querySelectorAll('#diff button'), function (b) {
    b.onclick = function () { diff = +b.getAttribute('data-d'); BN.save('diff', diff); Array.prototype.forEach.call(document.querySelectorAll('#diff button'), function (o) { o.classList.toggle('on', o === b); }); };
  });
  if (BN.touch) document.getElementById('help').innerHTML = 'Drag on the left side to steer, tap FIRE to shoot. For two players on one tablet, each of you takes one half of the screen.';

  BN.ready(function () {
    diff = BN.load('diff', 1);
    Array.prototype.forEach.call(document.querySelectorAll('#diff button'), function (o) { o.classList.toggle('on', +o.getAttribute('data-d') === diff); });
    showMenu();
    if (BN.params.get('autoplay')) document.getElementById('menu').hidden = true;
    BN.loaded();
    requestAnimationFrame(frame);
  });
})();
