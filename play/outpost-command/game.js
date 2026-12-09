/* Outpost Command — Beatnivo original, MIT licensed */
(function () {
  'use strict';
  var W = 960, H = 540, SECTORS = 12;
  var st = BN.stage(document.getElementById('c'), W, H);
  var ctx = st.ctx;
  var COL = ['#8a8f87', '#f2b33d', '#4aa3df', '#d9604f'];
  var DARK = ['#5d625b', '#a87618', '#24658f', '#963b2f'];
  var nodes, squads, sel = [], state = 'menu', sector = 1, unlocked = 1, aiT = [0, 0, 0, 0], drag = null, mouse = { x: 0, y: 0 }, time = 0, demo = false;

  function rng(seed) { var s = seed; return function () { s = s * 16807 % 2147483647; return (s - 1) / 2147483646; }; }

  function build(n) {
    var r = rng(n * 104729 + 7), count = Math.min(18, 10 + Math.floor(n / 2)), ais = n < 4 ? 1 : 2;
    nodes = []; squads = []; sel = [];
    var tries = 0;
    while (nodes.length < count && tries++ < 4000) {
      var big = r() < 0.3, rad = big ? 30 : 22, x = 60 + r() * (W - 120), y = 70 + r() * (H - 120);
      if (nodes.some(function (o) { return Math.hypot(o.x - x, o.y - y) < o.r + rad + 34; })) continue;
      nodes.push({ x: x, y: y, r: rad, owner: 0, n: Math.floor(5 + r() * (big ? 25 : 14)), cap: big ? 80 : 45, rate: big ? 1.6 : 1, acc: 0 });
    }
    // players in opposite corners
    function nearestTo(px, py) { var b = null, bd = 1e9; nodes.forEach(function (o) { var d = Math.hypot(o.x - px, o.y - py); if (o.owner === 0 && d < bd) { bd = d; b = o; } }); return b; }
    var p = nearestTo(0, H); p.owner = 1; p.n = 20; p.r = 30; p.cap = 80; p.rate = 1.6;
    var a = nearestTo(W, 0); a.owner = 2; a.n = 20 + n; a.r = 30; a.cap = 80; a.rate = 1.6;
    if (ais > 1) { var b = nearestTo(W, H); b.owner = 3; b.n = 18 + n; b.r = 30; b.cap = 80; b.rate = 1.6; }
    time = 0;
  }

  function send(from, to) {
    if (from === to || from.n < 2) return;
    var k = Math.floor(from.n / 2); from.n -= k;
    var a = Math.atan2(to.y - from.y, to.x - from.x);
    squads.push({ x: from.x + Math.cos(a) * from.r, y: from.y + Math.sin(a) * from.r, to: to, n: k, owner: from.owner });
    if (from.owner === 1) BN.audio.tone(520, 0.06, 'triangle', 0.18);
  }

  function arrive(s) {
    var t = s.to;
    if (t.owner === s.owner) t.n += s.n;
    else {
      t.n -= s.n;
      if (t.n < 0) { t.n = -t.n; var prev = t.owner; t.owner = s.owner; if (s.owner === 1) BN.audio.tone(660, 0.15, 'triangle', 0.25, 990); else if (prev === 1) BN.audio.tone(180, 0.2, 'sawtooth', 0.15); sel = sel.filter(function (x) { return x !== t; }); }
    }
  }

  function ai(owner, dt) {
    aiT[owner] -= dt; if (aiT[owner] > 0) return;
    var smart = Math.min(1, 0.25 + sector * 0.07);
    aiT[owner] = Math.max(0.7, 2.6 - sector * 0.15) * (0.7 + Math.random() * 0.6);
    var mine = nodes.filter(function (o) { return o.owner === owner; }); if (!mine.length) return;
    var src = mine.reduce(function (a, b) { return b.n > a.n ? b : a; });
    if (src.n < 10) return;
    var best = null, bs = -1e9;
    nodes.forEach(function (t) {
      if (t === src) return;
      var d = Math.hypot(t.x - src.x, t.y - src.y), incoming = squads.reduce(function (a, s) { return a + (s.to === t && s.owner === owner ? s.n : 0); }, 0);
      var need = t.owner === owner ? -999 : t.n + d / 60 * (t.owner ? t.rate : 0) - incoming;
      var score = (t.owner === owner ? -50 : 0) + (t.owner === 1 ? 10 * smart : 0) + t.rate * 15 - d / 12 - need * (0.5 + smart);
      if (src.n / 2 > need + 2 && score > bs) { bs = score; best = t; }
    });
    if (best) send(src, best);
  }

  function update(dt) {
    time += dt;
    nodes.forEach(function (o) { if (!o.owner) return; o.acc += o.rate * dt; if (o.acc >= 1) { o.acc -= 1; if (o.n < o.cap) o.n++; } });
    squads.forEach(function (s) {
      var dx = s.to.x - s.x, dy = s.to.y - s.y, d = Math.hypot(dx, dy), sp = 70 * dt;
      if (d <= s.to.r + sp) { s.done = true; arrive(s); } else { s.x += dx / d * sp; s.y += dy / d * sp; }
    });
    squads = squads.filter(function (s) { return !s.done; });
    for (var o = 2; o <= 3; o++) ai(o, dt);
    if (demo) ai(1, dt);
    var alive = [0, 0, 0, 0]; nodes.forEach(function (n) { alive[n.owner]++; }); squads.forEach(function (s) { alive[s.owner]++; });
    if (!alive[1]) end(false); else if (!alive[2] && !alive[3]) end(true);
  }

  function end(win) {
    if (demo) { build(1 + Math.floor(Math.random() * 6)); return; }
    state = 'done'; BN.gameplayStop();
    if (win) { BN.audio.tone(523, 0.3, 'triangle', 0.3, 1046); if (sector >= unlocked) unlocked = Math.min(SECTORS, sector + 1); BN.save('progress', { unlocked: unlocked }); BN.score(win && sector === SECTORS ? SECTORS : unlocked - 1, 'Sectors cleared', true); }
    document.getElementById('dt').textContent = win ? (sector === SECTORS ? 'All sectors secured' : 'Sector ' + sector + ' secured') : 'Sector ' + sector + ' lost';
    document.getElementById('dp').textContent = win ? 'Cleared in ' + Math.round(time) + ' seconds.' : 'Your last outpost has fallen. Try striking neutrals early to grow faster.';
    var nb = document.getElementById('next'); nb.hidden = !win || sector >= SECTORS;
    document.getElementById('done').hidden = false; BN.focus((nb.hidden ? document.getElementById('retry') : nb));
  }

  function nodeAt(x, y) { for (var i = 0; i < nodes.length; i++) { var o = nodes[i]; if (Math.hypot(o.x - x, o.y - y) < o.r + 10) return o; } return null; }

  function draw() {
    ctx.fillStyle = '#171a17'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#1f231f'; ctx.lineWidth = 1;
    for (var x = 0; x < W; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (var y = 0; y < H; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    var srcs = drag ? [drag] : sel;
    if (srcs.length && state === 'play') {
      var hov = nodeAt(mouse.x, mouse.y);
      ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(242,179,61,.6)'; ctx.lineWidth = 2;
      srcs.forEach(function (s) { ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(hov ? hov.x : mouse.x, hov ? hov.y : mouse.y); ctx.stroke(); });
      ctx.setLineDash([]);
    }
    nodes.forEach(function (o) {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(o.x + 2, o.y + 4, o.r, 0, 7); ctx.fill();
      ctx.fillStyle = DARK[o.owner]; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 7); ctx.fill();
      ctx.fillStyle = COL[o.owner]; ctx.beginPath(); ctx.arc(o.x, o.y, o.r - 4, 0, 7); ctx.fill();
      if (o.owner) { ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x, o.y, o.r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, o.n / o.cap)); ctx.stroke(); }
      if (sel.indexOf(o) >= 0 || drag === o) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(o.x, o.y, o.r + 5, 0, 7); ctx.stroke(); }
      ctx.fillStyle = o.owner === 1 ? '#1d1608' : '#fff'; ctx.font = '700 ' + (o.r > 25 ? 17 : 14) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(o.n, o.x, o.y + 1);
    });
    squads.forEach(function (s) {
      ctx.fillStyle = COL[s.owner]; ctx.beginPath(); ctx.arc(s.x, s.y, 5 + Math.min(6, s.n / 8), 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '600 10px system-ui, sans-serif'; ctx.fillText(s.n, s.x, s.y - 12);
    });
  }

  function hud() {
    var cnt = [0, 0, 0, 0]; nodes.forEach(function (n) { cnt[n.owner]++; });
    document.getElementById('hl').textContent = state === 'play' ? 'Sector ' + sector + ' / ' + SECTORS : '';
    document.getElementById('hr').textContent = state === 'play' ? 'You ' + cnt[1] + ' · Rivals ' + (cnt[2] + cnt[3]) + ' · Neutral ' + cnt[0] : '';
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

  var last = 0;
  function frame(t) {
    var dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    if (BN.paused) dt = 0;
    if ((state === 'play' || state === 'demo') && dt) update(dt);
    if (nodes) draw();
    hud();
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  function play(n) { sector = n; demo = false; build(n); state = 'play'; aiT = [0, 0, 3, 4]; document.getElementById('menu').hidden = true; document.getElementById('done').hidden = true; BN.gameplayStart(); }
  document.getElementById('go').onclick = function () { play(unlocked); };
  document.getElementById('next').onclick = function () { play(sector + 1); };
  document.getElementById('retry').onclick = function () { play(sector); };
  if (BN.touch) document.getElementById('help').textContent = 'Tap one of your yellow outposts, then tap a target to send half of its squad.';

  BN.ready(function () {
    var p = BN.load('progress', null); if (p && p.unlocked) unlocked = p.unlocked;
    if (unlocked > 1) { document.getElementById('go').textContent = 'Continue: sector ' + unlocked; document.getElementById('prog').textContent = (unlocked - 1) + ' of ' + SECTORS + ' sectors cleared'; }
    build(3); state = 'demo'; demo = true;
    if (BN.params.get('autoplay')) document.getElementById('menu').hidden = true; else BN.focus(document.getElementById('go'));
    BN.loaded();
    requestAnimationFrame(frame);
  });
})();
