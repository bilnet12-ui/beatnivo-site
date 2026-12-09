/* Outpost Command — Beatnivo original, MIT licensed */
(function () {
  'use strict';
  var W = 960, H = 540, SECTORS = 12;
  var st = BN.stage(document.getElementById('c'), W, H);
  var ctx = st.ctx;
  var COL = ['#9aa3b8', '#FFCA42', '#FF795F', '#2459F5'];
  var DARK = ['#5d6478', '#b8861a', '#b4442f', '#163a9e'];
  var NAMES = ['Neutral', 'You', 'Red', 'Blue'];
  var TYPES = {
    camp: { r: 21, rate: 1, cap: 40, def: 1 },
    workshop: { r: 23, rate: 2, cap: 50, def: 1 },
    fort: { r: 27, rate: 1.1, cap: 80, def: 1.5 },
    hq: { r: 30, rate: 1.7, cap: 90, def: 1.25 }
  };
  var nodes, squads, sel = [], state = 'menu', sector = 1, unlocked = 1, aiT = [0, 0, 0, 0], drag = null, mouse = { x: 0, y: 0 }, time = 0, demo = false, ratio = 0.5, bg = null, fx = [];

  function rng(seed) { var s = seed % 2147483647; if (s <= 0) s += 2147483646; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }
  function hash(x, y, s) { var h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  function vnoise(x, y, s) { var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  function fbm(x, y, s) { return vnoise(x, y, s) * 0.55 + vnoise(x * 2.1, y * 2.1, s + 1) * 0.28 + vnoise(x * 4.3, y * 4.3, s + 2) * 0.17; }

  /* ---------- map ---------- */
  function build(n) {
    var r = rng(n * 104729 + 7), count = Math.min(18, 10 + Math.floor(n / 2)), ais = n < 4 ? 1 : 2;
    nodes = []; squads = []; sel = []; fx = [];
    var tries = 0;
    while (nodes.length < count && tries++ < 4000) {
      var roll = r(), type = roll < 0.18 ? 'fort' : roll < 0.38 ? 'workshop' : 'camp', T = TYPES[type];
      var x = 60 + r() * (W - 120), y = 78 + r() * (H - 150);
      if (nodes.some(function (o) { return Math.hypot(o.x - x, o.y - y) < o.r + T.r + 40; })) continue;
      nodes.push({ x: x, y: y, type: type, r: T.r, rate: T.rate, cap: T.cap, def: T.def, owner: 0, n: Math.floor(4 + r() * (type === 'fort' ? 22 : 13)), acc: 0, pulse: 0 });
    }
    function nearestTo(px, py) { var b = null, bd = 1e9; nodes.forEach(function (o) { var d = Math.hypot(o.x - px, o.y - py); if (o.owner === 0 && d < bd) { bd = d; b = o; } }); return b; }
    function hq(o, owner, troops) { var T = TYPES.hq; o.type = 'hq'; o.owner = owner; o.n = troops; o.r = T.r; o.cap = T.cap; o.rate = T.rate; o.def = T.def; }
    hq(nearestTo(0, H), 1, 20);
    hq(nearestTo(W, 0), 2, 18 + n);
    if (ais > 1) hq(nearestTo(W, H), 3, 16 + n);
    time = 0;
    bg = paintMap(n);
  }

  function paintMap(n) {
    var S = 2, c = document.createElement('canvas'); c.width = W * S; c.height = H * S;
    var g = c.getContext('2d'), seed = n * 13 + 1;
    var tex = document.createElement('canvas'); tex.width = W / 2; tex.height = H / 2;
    var tg = tex.getContext('2d'), img = tg.createImageData(tex.width, tex.height), d = img.data;
    for (var y = 0; y < tex.height; y++) for (var x = 0; x < tex.width; x++) {
      var e = fbm(x / 70, y / 70, seed), m = fbm(x / 40 + 30, y / 40, seed + 9), i = (y * tex.width + x) * 4;
      var R = 86 + e * 50, G = 130 + e * 40, B = 62 + e * 20;
      if (m > 0.6) { var k = Math.min(1, (m - 0.6) * 5); R -= 40 * k; G -= 30 * k; B -= 18 * k; }
      if (e < 0.33) { var k2 = Math.min(1, (0.33 - e) * 6); R += (196 - R) * k2 * 0.7; G += (176 - G) * k2 * 0.7; B += (120 - B) * k2 * 0.7; }
      var j = (hash(x, y, 3) - 0.5) * 8;
      d[i] = R + j; d[i + 1] = G + j; d[i + 2] = B + j; d[i + 3] = 255;
    }
    tg.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true; g.drawImage(tex, 0, 0, W * S, H * S); g.scale(S, S);
    var r = rng(n * 7919 + 3);
    function clear(px, py, pad) { return nodes.every(function (o) { return Math.hypot(o.x - px, o.y - py) > o.r + pad; }); }
    // crop fields
    for (var f = 0; f < 7; f++) {
      var fx0 = 40 + r() * (W - 140), fy0 = 50 + r() * (H - 130), fw = 50 + r() * 70, fh = 34 + r() * 40;
      if (!clear(fx0 + fw / 2, fy0 + fh / 2, Math.max(fw, fh) * 0.7 + 10)) continue;
      g.save(); g.translate(fx0 + fw / 2, fy0 + fh / 2); g.rotate((r() - 0.5) * 0.5);
      g.fillStyle = ['#b5a75a', '#8fae4a', '#c9a35c'][f % 3]; g.globalAlpha = 0.55; g.fillRect(-fw / 2, -fh / 2, fw, fh);
      g.globalAlpha = 0.25; g.strokeStyle = '#4a3f22'; g.lineWidth = 1; for (var l = -fh / 2 + 4; l < fh / 2; l += 5) { g.beginPath(); g.moveTo(-fw / 2, l); g.lineTo(fw / 2, l); g.stroke(); }
      g.restore(); g.globalAlpha = 1;
    }
    // roads between neighbours
    var edges = [];
    nodes.forEach(function (a, ia) {
      var near = nodes.map(function (b, ib) { return { ib: ib, d: Math.hypot(a.x - b.x, a.y - b.y) }; }).filter(function (o) { return o.ib !== ia; }).sort(function (p, q) { return p.d - q.d; }).slice(0, 2);
      near.forEach(function (o) { var k = Math.min(ia, o.ib) + '-' + Math.max(ia, o.ib); if (edges.indexOf(k) < 0) edges.push(k); });
    });
    g.lineCap = 'round';
    [['rgba(90,70,40,.45)', 9], ['rgba(196,170,120,.75)', 6]].forEach(function (pass) {
      g.strokeStyle = pass[0]; g.lineWidth = pass[1];
      edges.forEach(function (k) { var p = k.split('-'), a = nodes[+p[0]], b = nodes[+p[1]], mx = (a.x + b.x) / 2 + (hash(+p[0], +p[1], 5) - 0.5) * 40, my = (a.y + b.y) / 2 + (hash(+p[1], +p[0], 5) - 0.5) * 40; g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(mx, my, b.x, b.y); g.stroke(); });
    });
    // forests
    for (var t = 0; t < 26; t++) {
      var cx = r() * W, cy = r() * H, cnt = 4 + Math.floor(r() * 10);
      for (var k3 = 0; k3 < cnt; k3++) {
        var tx = cx + (r() - 0.5) * 70, ty = cy + (r() - 0.5) * 50, tr = 5 + r() * 5;
        if (!clear(tx, ty, tr + 16)) continue;
        g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.arc(tx + 3, ty + 4, tr, 0, 7); g.fill();
        g.fillStyle = ['#2f5a2c', '#3b6b31', '#275026'][k3 % 3]; g.beginPath(); g.arc(tx, ty, tr, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(tx - tr * 0.3, ty - tr * 0.3, tr * 0.45, 0, 7); g.fill();
      }
    }
    // rocks
    for (var q = 0; q < 24; q++) { var rx = r() * W, ry = r() * H; if (!clear(rx, ry, 14)) continue; g.fillStyle = '#8b8e86'; g.beginPath(); g.ellipse(rx, ry, 3 + r() * 4, 2 + r() * 3, r() * 3, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(rx - 1, ry - 1.5, 2, 1); }
    // vignette
    var vg = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.65); vg.addColorStop(0, 'rgba(16,29,61,0)'); vg.addColorStop(1, 'rgba(16,29,61,.45)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    return c;
  }

  /* ---------- rules ---------- */
  function send(from, to, part) {
    if (from === to || from.n < 2) return;
    var k = Math.floor(from.n * (part || ratio)); k = Math.min(k, Math.floor(from.n) - 1); if (k < 1) return;
    from.n -= k;
    var a = Math.atan2(to.y - from.y, to.x - from.x);
    squads.push({ x: from.x + Math.cos(a) * from.r, y: from.y + Math.sin(a) * from.r, to: to, n: k, owner: from.owner, a: a, step: 0 });
    if (from.owner === 1) BN.audio.tone(520, 0.06, 'triangle', 0.18);
  }

  function arrive(s) {
    var t = s.to; t.pulse = 0.4;
    if (t.owner === s.owner) { t.n += s.n; return; }
    var eff = t.n * t.def;
    if (s.n > eff) {
      var prev = t.owner; t.n = Math.max(1, Math.floor(s.n - eff)); t.owner = s.owner; t.acc = 0;
      fx.push({ x: t.x, y: t.y, r: t.r, life: 0.6, c: COL[s.owner] });
      if (s.owner === 1) BN.audio.tone(660, 0.15, 'triangle', 0.25, 990); else if (prev === 1) BN.audio.tone(180, 0.2, 'sawtooth', 0.15);
      sel = sel.filter(function (x) { return x !== t; });
    } else { t.n = Math.max(0, (eff - s.n) / t.def); if (t.owner === 1 || s.owner === 1) BN.audio.tone(240, 0.05, 'square', 0.08); }
  }

  function incoming(t, owner, enemy) { return squads.reduce(function (a, s) { return a + (s.to === t && (enemy ? s.owner !== owner : s.owner === owner) ? s.n : 0); }, 0); }

  function ai(owner, dt) {
    aiT[owner] -= dt; if (aiT[owner] > 0) return;
    var smart = demo ? 0.7 : Math.min(1, 0.3 + sector * 0.06);
    aiT[owner] = Math.max(0.8, 2.5 - sector * 0.13) * (0.8 + Math.random() * 0.4);
    var mine = nodes.filter(function (o) { return o.owner === owner; }); if (!mine.length) return;
    // 1. defend bases that are about to fall
    if (Math.random() < smart + 0.2) {
      for (var i = 0; i < mine.length; i++) {
        var m = mine[i], threat = incoming(m, owner, true), help = incoming(m, owner, false);
        if (threat > (m.n + help) * m.def * 0.9) {
          var need = threat / m.def - m.n - help + 3;
          var helper = mine.filter(function (o) { return o !== m && o.n * 0.6 > need; }).sort(function (a, b) { return Math.hypot(a.x - m.x, a.y - m.y) - Math.hypot(b.x - m.x, b.y - m.y); })[0];
          if (helper) { send(helper, m, Math.min(0.9, (need + 1) / helper.n)); return; }
        }
      }
    }
    // 2. attack: best target for one base, or two bases together
    var best = null, bs = -1e9;
    nodes.forEach(function (t) {
      if (t.owner === owner) return;
      var srcs = mine.filter(function (o) { return o.n >= 8; }).sort(function (a, b) { return Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y); }).slice(0, 2);
      if (!srcs.length) return;
      var d = Math.hypot(t.x - srcs[0].x, t.y - srcs[0].y), travel = d / 62;
      var need = (t.n + (t.owner ? t.rate * travel : 0)) * t.def + 3 - incoming(t, owner, false) + (t.owner ? incoming(t, t.owner, false) * t.def : 0);
      var avail1 = srcs[0].n * 0.75, avail2 = avail1 + (srcs[1] ? srcs[1].n * 0.6 : 0);
      var value = t.rate * 14 + (t.type === 'workshop' ? 10 : t.type === 'fort' ? 6 : t.type === 'hq' ? 12 : 0);
      var score = value - d / 9 - need * (0.35 + smart * 0.4) + (t.owner === 1 ? 10 * smart : 0) + (t.owner === 0 ? 5 : 0);
      if (avail1 > need) { if (score > bs) { bs = score; best = { t: t, s: [srcs[0]], need: need }; } }
      else if (smart > 0.5 && avail2 > need && score - 6 > bs) { bs = score - 6; best = { t: t, s: srcs, need: need }; }
    });
    if (best) {
      if (best.s.length === 1) send(best.s[0], best.t, Math.min(0.85, Math.max(0.35, (best.need + 2) / best.s[0].n)));
      else { send(best.s[0], best.t, 0.75); send(best.s[1], best.t, 0.6); }
      return;
    }
    // 3. nothing to attack: move troops from safe bases to the front
    if (smart > 0.45 && mine.length > 1) {
      var rich = mine.reduce(function (a, b) { return b.n > a.n ? b : a; });
      if (rich.n > rich.cap * 0.8) {
        var front = mine.filter(function (o) { return o !== rich; }).sort(function (a, b) { return enemyDist(a, owner) - enemyDist(b, owner); })[0];
        if (front) send(rich, front, 0.5);
      }
    }
  }
  function enemyDist(o, owner) { var bd = 1e9; nodes.forEach(function (t) { if (t.owner && t.owner !== owner) bd = Math.min(bd, Math.hypot(t.x - o.x, t.y - o.y)); }); return bd; }

  function update(dt) {
    time += dt;
    nodes.forEach(function (o) { o.pulse = Math.max(0, o.pulse - dt); if (!o.owner) return; o.acc += o.rate * dt; if (o.acc >= 1) { o.acc -= 1; if (o.n < o.cap) o.n = Math.floor(o.n) + 1; } });
    squads.forEach(function (s) {
      var dx = s.to.x - s.x, dy = s.to.y - s.y, d = Math.hypot(dx, dy), sp = 62 * dt;
      s.step += dt; s.a = Math.atan2(dy, dx);
      if (d <= s.to.r + sp) { s.done = true; arrive(s); } else { s.x += dx / d * sp; s.y += dy / d * sp; }
    });
    // squads that meet in the field fight it out
    for (var i = 0; i < squads.length; i++) for (var j = i + 1; j < squads.length; j++) {
      var a = squads[i], b = squads[j];
      if (a.done || b.done || a.owner === b.owner) continue;
      if (Math.abs(a.x - b.x) < 12 && Math.abs(a.y - b.y) < 12) {
        var m = Math.min(a.n, b.n); a.n -= m; b.n -= m;
        if (a.n <= 0) a.done = true; if (b.n <= 0) b.done = true;
        fx.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r: 6, life: 0.4, c: '#ffffff' });
        BN.audio.noise(0.08, 0.15);
      }
    }
    squads = squads.filter(function (s) { return !s.done; });
    for (var o = 2; o <= 3; o++) ai(o, dt);
    if (demo) ai(1, dt);
    fx = fx.filter(function (f) { f.life -= dt; return f.life > 0; });
    var alive = [0, 0, 0, 0]; nodes.forEach(function (n) { alive[n.owner]++; }); squads.forEach(function (s) { alive[s.owner]++; });
    if (!alive[1]) end(false); else if (!alive[2] && !alive[3]) end(true);
  }

  function fmt(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function end(win) {
    if (demo) { build(1 + Math.floor(Math.random() * 6)); return; }
    state = 'done'; BN.gameplayStop(); document.getElementById('ratio').hidden = true;
    var bestT = BN.load('time' + sector, 0);
    if (win) {
      BN.audio.tone(523, 0.3, 'triangle', 0.3, 1046);
      if (sector >= unlocked) unlocked = Math.min(SECTORS, sector + 1);
      BN.save('progress', { unlocked: unlocked });
      if (!bestT || time < bestT) BN.save('time' + sector, Math.round(time));
      BN.score(sector === SECTORS ? SECTORS : unlocked - 1, 'Sectors cleared', true);
    }
    document.getElementById('dt').textContent = win ? (sector === SECTORS ? 'Every sector is yours' : 'Sector ' + sector + ' is yours') : 'Sector ' + sector + ' fell';
    document.getElementById('ds').textContent = win ? fmt(time) : '';
    document.getElementById('dp').textContent = win ? (bestT && time >= bestT ? 'Your record here is ' + fmt(bestT) + '.' : (bestT ? 'New record for this sector.' : 'Can you do it faster?')) : 'Your last base has fallen. Grab the nearby workshops early, they pay for themselves fast.';
    var nb = document.getElementById('next'); nb.hidden = !win || sector >= SECTORS;
    document.getElementById('done').hidden = false; BN.focus((nb.hidden ? document.getElementById('retry') : nb));
  }

  function nodeAt(x, y) { var best = null, bd = 1e9; nodes.forEach(function (o) { var d = Math.hypot(o.x - x, o.y - y); if (d < o.r + 14 && d < bd) { bd = d; best = o; } }); return best; }

  /* ---------- drawing ---------- */
  function drawBase(o) {
    var c = COL[o.owner], dk = DARK[o.owner], r = o.r;
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.arc(o.x + 3, o.y + 5, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#c9b48a'; ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(120,96,60,.35)'; ctx.beginPath(); ctx.arc(o.x, o.y, r * 0.65, 0, 7); ctx.fill();
    // palisade or stone wall
    ctx.strokeStyle = o.type === 'fort' || o.type === 'hq' ? '#6f7180' : '#6b4f2e'; ctx.lineWidth = o.type === 'fort' ? 5 : 3.5;
    ctx.beginPath(); ctx.arc(o.x, o.y, r - 2, 0, 7); ctx.stroke();
    ctx.strokeStyle = dk; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x, o.y, r + 1, 0, 7); ctx.stroke();
    ctx.save(); ctx.translate(o.x, o.y - 3); ctx.scale(1.25, 1.25);
    if (o.type === 'camp') {
      tent(-7, -2, c, dk); tent(6, -5, c, dk);
    } else if (o.type === 'workshop') {
      ctx.fillStyle = '#8a7356'; ctx.fillRect(-11, -10, 22, 13);
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(-13, -10); ctx.lineTo(0, -17); ctx.lineTo(13, -10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#4b4b55'; ctx.fillRect(6, -20, 4, 9);
      ctx.fillStyle = 'rgba(220,220,230,.5)'; ctx.beginPath(); ctx.arc(9 + Math.sin(time * 2) * 1.5, -24 - (time * 6 % 6), 2.5, 0, 7); ctx.fill();
    } else {
      var tw = o.type === 'hq' ? 9 : 8;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) { ctx.fillStyle = '#7d8090'; ctx.fillRect(p[0] * tw - 3.5, p[1] * tw - 3.5 - 4, 7, 7); ctx.fillStyle = c; ctx.fillRect(p[0] * tw - 3.5, p[1] * tw - 3.5 - 4, 7, 2.5); });
      ctx.fillStyle = '#9a9cab'; ctx.fillRect(-tw + 1, -tw - 3, tw * 2 - 2, tw * 2 - 2);
      ctx.fillStyle = dk; ctx.fillRect(-4, -8, 8, 8);
      if (o.type === 'hq') { ctx.fillStyle = '#3b3b45'; ctx.fillRect(-1, -24, 2, 16); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(1, -24); ctx.lineTo(12 + Math.sin(time * 4) * 1.5, -21); ctx.lineTo(1, -17); ctx.fill(); }
    }
    ctx.restore();
    // troop badge
    var txt = String(Math.floor(o.n)), bw = Math.max(26, txt.length * 9 + 12), by = o.y + r * 0.62;
    ctx.fillStyle = o.owner ? c : '#e6e9f0'; ctx.beginPath(); ctx.roundRect(o.x - bw / 2, by - 9, bw, 18, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(16,29,61,.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = o.owner === 3 ? '#fff' : '#101D3D'; ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, o.x, by + 0.5);
    if (o.owner) { ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(o.x, o.y, r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, o.n / o.cap)); ctx.stroke(); }
    if (o.pulse > 0) { ctx.strokeStyle = 'rgba(255,255,255,' + o.pulse * 2 + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x, o.y, r + 10 - o.pulse * 10, 0, 7); ctx.stroke(); }
  }
  function tent(x, y, c, dk) { ctx.fillStyle = dk; ctx.beginPath(); ctx.moveTo(x - 7, y + 6); ctx.lineTo(x, y - 6); ctx.lineTo(x + 7, y + 6); ctx.closePath(); ctx.fill(); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - 7, y + 6); ctx.lineTo(x, y - 6); ctx.lineTo(x + 1, y + 6); ctx.closePath(); ctx.fill(); }

  function drawSquad(s) {
    var dots = Math.min(12, Math.ceil(s.n / 4)), ca = Math.cos(s.a), sa = Math.sin(s.a);
    for (var i = 0; i < dots; i++) {
      var row = Math.floor(i / 3), col = i % 3 - 1, bob = Math.sin(s.step * 12 + i) * 0.8;
      var px = s.x - ca * row * 6 - sa * col * 5, py = s.y - sa * row * 6 + ca * col * 5 + bob;
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.arc(px + 1.5, py + 2, 2.6, 0, 7); ctx.fill();
      ctx.fillStyle = COL[s.owner]; ctx.beginPath(); ctx.arc(px, py, 2.8, 0, 7); ctx.fill();
      ctx.strokeStyle = DARK[s.owner]; ctx.lineWidth = 1; ctx.stroke();
    }
    ctx.fillStyle = 'rgba(16,29,61,.8)'; ctx.beginPath(); ctx.roundRect(s.x - 12, s.y - 20, 24, 13, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '700 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.n, s.x, s.y - 13);
  }

  function draw() {
    ctx.drawImage(bg, 0, 0, W, H);
    nodes.forEach(function (o) {
      if (!o.owner) return;
      var g = ctx.createRadialGradient(o.x, o.y, o.r, o.x, o.y, o.r + 60);
      g.addColorStop(0, COL[o.owner] + '55'); g.addColorStop(1, COL[o.owner] + '00');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(o.x, o.y, o.r + 60, 0, 7); ctx.fill();
    });
    var srcs = drag ? [drag] : sel;
    if (srcs.length && state === 'play') {
      var hov = nodeAt(mouse.x, mouse.y);
      ctx.setLineDash([7, 6]); ctx.lineDashOffset = -time * 30; ctx.strokeStyle = 'rgba(255,202,66,.85)'; ctx.lineWidth = 2.5;
      srcs.forEach(function (s) { ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(hov ? hov.x : mouse.x, hov ? hov.y : mouse.y); ctx.stroke(); });
      ctx.setLineDash([]);
      if (hov && srcs.indexOf(hov) < 0) {
        var sending = srcs.reduce(function (a, s) { return a + Math.min(Math.floor(s.n * ratio), Math.floor(s.n) - 1); }, 0), wins = hov.owner === 1 || sending > hov.n * hov.def;
        ctx.strokeStyle = wins ? '#38D9C5' : '#FF795F'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(hov.x, hov.y, hov.r + 9, 0, 7); ctx.stroke();
        ctx.fillStyle = 'rgba(16,29,61,.88)'; ctx.beginPath(); ctx.roundRect(hov.x - 30, hov.y - hov.r - 30, 60, 18, 9); ctx.fill();
        ctx.fillStyle = wins ? '#38D9C5' : '#FF795F'; ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText((hov.owner === 1 ? '+' : '') + Math.max(0, sending) + (hov.owner === 1 ? '' : ' vs ' + Math.ceil(hov.n * hov.def)), hov.x, hov.y - hov.r - 21);
      }
    }
    nodes.forEach(drawBase);
    nodes.forEach(function (o) { if (sel.indexOf(o) >= 0 || drag === o) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(o.x, o.y, o.r + 9 + Math.sin(time * 6) * 1.5, 0, 7); ctx.stroke(); } });
    squads.forEach(drawSquad);
    fx.forEach(function (f) { ctx.strokeStyle = f.c; ctx.globalAlpha = Math.min(1, f.life * 2); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(f.x, f.y, f.r + (0.6 - f.life) * 50, 0, 7); ctx.stroke(); }); ctx.globalAlpha = 1;
  }

  function hud() {
    var cnt = [0, 0, 0, 0], troops = [0, 0, 0, 0];
    nodes.forEach(function (n) { cnt[n.owner]++; troops[n.owner] += n.n; }); squads.forEach(function (s) { troops[s.owner] += s.n; });
    var hl = document.getElementById('hl'), hr = document.getElementById('hr');
    hl.textContent = state === 'play' ? 'Sector ' + sector + ' of ' + SECTORS + '  ·  ' + fmt(time) : '';
    hr.textContent = state === 'play' ? 'You: ' + cnt[1] + (cnt[1] === 1 ? ' base, ' : ' bases, ') + Math.floor(troops[1]) + ' troops  ·  Rivals ' + (cnt[2] + cnt[3]) : '';
    hl.style.display = hr.style.display = state === 'play' ? '' : 'none';
  }

  var cv = document.getElementById('c');
  cv.addEventListener('pointerdown', function (e) {
    if (state !== 'play') return;
    var p = st.toLocal(e.clientX, e.clientY); mouse = p;
    var o = nodeAt(p.x, p.y);
    if (!o) { sel = []; return; }
    if (sel.length && sel.indexOf(o) < 0 && !(e.shiftKey && o.owner === 1)) { sel.forEach(function (s) { if (s.owner === 1) send(s, o); }); sel = []; return; }
    if (o.owner === 1) { if (e.shiftKey) { if (sel.indexOf(o) < 0) sel.push(o); } else { sel = [o]; drag = o; } }
  });
  window.addEventListener('pointermove', function (e) { mouse = st.toLocal(e.clientX, e.clientY); });
  window.addEventListener('pointerup', function (e) {
    if (!drag) return; var p = st.toLocal(e.clientX, e.clientY), o = nodeAt(p.x, p.y);
    if (o && o !== drag && drag.owner === 1) { send(drag, o); sel = []; }
    drag = null;
  });
  function setRatio(v) { ratio = v; Array.prototype.forEach.call(document.querySelectorAll('#ratio button'), function (b) { b.classList.toggle('on', +b.getAttribute('data-r') === v); }); }
  Array.prototype.forEach.call(document.querySelectorAll('#ratio button'), function (b) { b.addEventListener('pointerdown', function (e) { e.stopPropagation(); setRatio(+b.getAttribute('data-r')); }); });

  var last = 0;
  function frame(t) {
    var dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    if (BN.paused) dt = 0;
    if (BN.hit('Digit1')) setRatio(0.25); if (BN.hit('Digit2')) setRatio(0.5); if (BN.hit('Digit3')) setRatio(1);
    if ((state === 'play' || state === 'demo') && dt) update(dt);
    if (nodes) draw();
    hud();
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  function play(n) { sector = n; demo = false; build(n); state = 'play'; aiT = [0, 0, 3, 4]; document.getElementById('menu').hidden = true; document.getElementById('done').hidden = true; document.getElementById('ratio').hidden = false; BN.gameplayStart(); }
  document.getElementById('go').onclick = function () { play(unlocked); };
  document.getElementById('next').onclick = function () { play(sector + 1); };
  document.getElementById('retry').onclick = function () { play(sector); };
  if (BN.touch) document.getElementById('help').textContent = 'Tap one of your yellow bases, then tap a target. The buttons in the corner set how many troops go out.';

  BN.ready(function () {
    var p = BN.load('progress', null); if (p && p.unlocked) unlocked = p.unlocked;
    if (unlocked > 1) { document.getElementById('go').textContent = 'Continue: sector ' + unlocked; document.getElementById('prog').textContent = (unlocked - 1) + ' of ' + SECTORS + ' sectors cleared'; }
    build(3); state = 'demo'; demo = true;
    if (BN.params.get('autoplay')) document.getElementById('menu').hidden = true; else BN.focus(document.getElementById('go'));
    BN.loaded();
    requestAnimationFrame(frame);
  });
})();
