/* Rooftop Run — Beatnivo original, MIT licensed */
(function () {
  'use strict';
  var W = 960, H = 540;
  var st = BN.stage(document.getElementById('c'), W, H);
  var ctx = st.ctx;
  var G = 2300, JUMP = 760;
  var state = 'menu', speed, dist, roofs, obstacles, pl, camX, t0, particles, auto = false, best = 0;
  var skyline = [[], []];

  (function makeSkyline() {
    var seed = 3; function r() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var layer = 0; layer < 2; layer++) {
      var x = 0;
      while (x < 2400) { var w = 40 + r() * 90; skyline[layer].push({ x: x, w: w, h: (layer ? 120 : 200) + r() * (layer ? 120 : 140), lit: r() }); x += w + r() * 10; }
    }
  })();

  function reset() {
    speed = 330; dist = 0; camX = 0; particles = [];
    roofs = [{ x: -200, w: 1300, y: 380 }];
    obstacles = [];
    pl = { x: 160, y: 380, vy: 0, onGround: true, jumps: 0, slide: 0, alive: true, anim: 0 };
    while (roofs[roofs.length - 1].x < 3000) addRoof();
  }

  function addRoof() {
    var lastR = roofs[roofs.length - 1];
    var diff = Math.min(1, dist / 6000);
    var gap = 90 + Math.random() * (80 + diff * 110) * (speed / 330);
    var y = Math.max(260, Math.min(440, lastR.y + (Math.random() * 140 - 70)));
    if (y < lastR.y - 90) y = lastR.y - 90;
    var w = 380 + Math.random() * 520;
    var r = { x: lastR.x + lastR.w + gap, w: w, y: y };
    roofs.push(r);
    // obstacles on this roof
    var ox = r.x + 160;
    while (ox < r.x + r.w - 120) {
      if (Math.random() < 0.45 + diff * 0.25) {
        var kind = Math.random() < 0.6 ? 'crate' : 'pipe';
        obstacles.push(kind === 'crate' ? { x: ox, y: r.y - 38, w: 40, h: 38, kind: kind } : { x: ox, y: r.y - 112, w: 70, h: 70, kind: kind });
      }
      ox += 240 + Math.random() * 260;
    }
  }

  function roofAt(x) { for (var i = 0; i < roofs.length; i++) { var r = roofs[i]; if (x >= r.x && x <= r.x + r.w) return r; } return null; }

  function start() {
    reset(); state = 'play'; t0 = performance.now(); auto = false;
    document.getElementById('menu').hidden = true; document.getElementById('done').hidden = true;
    BN.gameplayStart();
  }

  function die() {
    if (!pl.alive) return;
    pl.alive = false; state = 'dead';
    BN.audio.tone(300, 0.5, 'sawtooth', 0.25, 60);
    if (auto) { setTimeout(function () { reset(); state = 'demo'; }, 900); return; }
    var m = Math.floor(dist / 10);
    var isBest = m > best; if (isBest) { best = m; BN.save('best', m); }
    BN.score(m, 'Best distance (m)', true);
    BN.gameplayStop();
    setTimeout(function () {
      document.getElementById('dt').textContent = isBest ? 'New best run' : 'You fell';
      document.getElementById('ds').textContent = m + ' m';
      document.getElementById('dp').textContent = 'Best: ' + best + ' m';
      document.getElementById('done').hidden = false; BN.focus(document.getElementById('again'));
    }, 700);
  }

  function update(dt) {
    var jumpHit = BN.hit('Space') || BN.hit('ArrowUp') || BN.hit('KeyW') || BN.hit('Tap');
    var slideKey = BN.anyKey(['ArrowDown', 'KeyS', 'Slide']);
    if (auto) { // simple demo AI
      jumpHit = false; slideKey = false;
      var ahead = roofAt(pl.x + 60);
      if (pl.onGround && !ahead) jumpHit = true;
      obstacles.forEach(function (o) {
        var d = o.x - pl.x;
        if (o.kind === 'crate' && d > 30 && d < 75 && pl.onGround) jumpHit = true;
        if (o.kind === 'pipe' && d > -60 && d < 110) slideKey = true;
      });
      if (!pl.onGround && pl.vy > 0 && !roofAt(pl.x + 40) && pl.jumps < 2 && pl.y > (roofs[1] ? 300 : 0)) jumpHit = pl.jumps === 1 && Math.random() < 0.08;
    }
    speed = Math.min(720, 330 + dist / 25);
    var dx = speed * dt; dist += dx / 1; pl.x += dx; camX = pl.x - 160;
    pl.anim += dt * speed / 40;
    if (jumpHit && pl.jumps < 2) {
      pl.vy = -JUMP * (pl.jumps ? 0.85 : 1); pl.jumps++; pl.onGround = false; pl.slide = 0;
      BN.audio.tone(pl.jumps === 1 ? 420 : 560, 0.12, 'square', 0.2, pl.jumps === 1 ? 700 : 900);
    }
    pl.slide = slideKey && pl.onGround ? 1 : 0;
    if (slideKey && !pl.onGround) pl.vy += G * dt; // fast fall
    var prevY = pl.y;
    pl.vy += G * dt; pl.y += pl.vy * dt;
    var r = roofAt(pl.x + 8) || roofAt(pl.x - 8);
    if (r && pl.vy >= 0 && prevY <= r.y + 2 && pl.y >= r.y) {
      if (!pl.onGround && pl.vy > 600) for (var i = 0; i < 6; i++) particles.push({ x: pl.x, y: r.y, vx: (Math.random() - 0.5) * 200, vy: -Math.random() * 150, life: 0.4 });
      pl.y = r.y; pl.vy = 0; pl.onGround = true; pl.jumps = 0;
    } else if (!r || pl.y < r.y - 1) pl.onGround = false;
    // ran into a wall face (roof higher than feet)
    var front = roofAt(pl.x + 14);
    if (front && pl.y > front.y + 10) die();
    if (pl.y > H + 60) die();
    var ph = pl.slide ? 26 : 56;
    obstacles.forEach(function (o) {
      if (pl.x + 12 > o.x && pl.x - 12 < o.x + o.w && pl.y > o.y && pl.y - ph < o.y + o.h) die();
    });
    while (roofs[roofs.length - 1].x < camX + 2200) addRoof();
    while (roofs.length && roofs[0].x + roofs[0].w < camX - 300) roofs.shift();
    obstacles = obstacles.filter(function (o) { return o.x + o.w > camX - 200; });
  }

  function drawSky() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2b2f4a'); g.addColorStop(0.55, '#7a4f63'); g.addColorStop(1, '#d9825b');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,214,160,.85)'; ctx.beginPath(); ctx.arc(760, 330, 56, 0, 7); ctx.fill();
    var cols = ['#4b3b55', '#352c45'];
    for (var l = 0; l < 2; l++) {
      var par = l ? 0.35 : 0.15, off = (camX * par) % 2400;
      ctx.fillStyle = cols[l];
      for (var rep = 0; rep < 2; rep++) skyline[l].forEach(function (b) {
        var x = b.x - off + rep * 2400; if (x > W || x + b.w < 0) return;
        ctx.fillRect(x, H - b.h, b.w, b.h);
        if (l === 1 && b.lit > 0.4) { ctx.fillStyle = 'rgba(255,205,120,.35)'; for (var wy = H - b.h + 14; wy < H - 10; wy += 22) for (var wx = x + 8; wx < x + b.w - 10; wx += 16) if (((wx * 7 + wy * 3) | 0) % 5 < 2) ctx.fillRect(wx, wy, 6, 9); ctx.fillStyle = cols[l]; }
      });
    }
  }

  function drawWorld() {
    ctx.save(); ctx.translate(-camX, 0);
    roofs.forEach(function (r) {
      ctx.fillStyle = '#1e1b26'; ctx.fillRect(r.x, r.y, r.w, H - r.y + 10);
      ctx.fillStyle = '#2c2836'; ctx.fillRect(r.x, r.y, r.w, 10);
      ctx.fillStyle = '#3a3546'; ctx.fillRect(r.x, r.y, r.w, 3);
      ctx.fillStyle = 'rgba(255,196,110,.18)';
      for (var wy = r.y + 30; wy < H; wy += 40) for (var wx = r.x + 20; wx < r.x + r.w - 30; wx += 46) if (((wx + wy) | 0) % 3 === 0) ctx.fillRect(wx, wy, 18, 22);
    });
    obstacles.forEach(function (o) {
      if (o.kind === 'crate') {
        ctx.fillStyle = '#8a5a32'; ctx.fillRect(o.x, o.y, o.w, o.h);
        ctx.strokeStyle = '#5e3b1f'; ctx.lineWidth = 3; ctx.strokeRect(o.x + 2, o.y + 2, o.w - 4, o.h - 4);
        ctx.beginPath(); ctx.moveTo(o.x + 3, o.y + 3); ctx.lineTo(o.x + o.w - 3, o.y + o.h - 3); ctx.stroke();
      } else {
        ctx.fillStyle = '#5d6470'; ctx.fillRect(o.x + 6, o.y - 300, 8, 300); ctx.fillRect(o.x + o.w - 14, o.y - 300, 8, 300);
        ctx.fillStyle = '#7e8794'; ctx.fillRect(o.x, o.y + o.h - 26, o.w, 26);
        ctx.fillStyle = '#c8b04a'; for (var i = 0; i < o.w; i += 20) ctx.fillRect(o.x + i, o.y + o.h - 26, 10, 26);
      }
    });
    // runner
    var x = pl.x, y = pl.y;
    ctx.fillStyle = '#111';
    if (pl.slide) {
      ctx.fillStyle = '#f2b33d'; ctx.fillRect(x - 18, y - 22, 30, 14);
      ctx.fillStyle = '#efd1b1'; ctx.beginPath(); ctx.arc(x + 16, y - 20, 8, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2a2f3a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x - 16, y - 10); ctx.lineTo(x - 34, y - 4); ctx.stroke();
    } else {
      var s = Math.sin(pl.anim), air = !pl.onGround;
      ctx.strokeStyle = '#2a2f3a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y - 24); ctx.lineTo(x + (air ? 10 : s * 12), y - (air ? 8 : 2)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y - 24); ctx.lineTo(x - (air ? 12 : s * 12), y - (air ? 12 : 2)); ctx.stroke();
      ctx.fillStyle = '#f2b33d'; ctx.beginPath(); ctx.roundRect(x - 9, y - 50, 18, 28, 4); ctx.fill();
      ctx.strokeStyle = '#d99a26'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(x, y - 44); ctx.lineTo(x + (air ? 14 : -s * 12), y - (air ? 54 : 30)); ctx.stroke();
      ctx.fillStyle = '#efd1b1'; ctx.beginPath(); ctx.arc(x + 2, y - 60, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#2a2f3a'; ctx.fillRect(x - 7, y - 70, 18, 6);
    }
    particles.forEach(function (p) { ctx.fillStyle = 'rgba(220,200,180,' + p.life * 2 + ')'; ctx.fillRect(p.x, p.y, 4, 4); });
    ctx.restore();
  }

  var last = 0;
  function frame(t) {
    var dt = Math.min(0.033, (t - last) / 1000 || 0); last = t;
    if (BN.paused) dt = 0;
    if ((state === 'play' || state === 'demo') && dt > 0) {
      var steps = 2; for (var i = 0; i < steps && pl.alive; i++) update(dt / steps);
    }
    particles = (particles || []).filter(function (p) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt; p.life -= dt; return p.life > 0; });
    if (pl) { drawSky(); drawWorld(); }
    document.getElementById('hl').textContent = state === 'play' || state === 'dead' ? Math.floor(dist / 10) + ' m' : '';
    document.getElementById('hr').textContent = state === 'play' && best ? 'Best ' + best + ' m' : '';
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  window.addEventListener('pointerdown', function (e) {
    if (state !== 'play' || e.target.tagName === 'BUTTON') return;
    var p = st.toLocal(e.clientX, e.clientY);
    if (e.pointerType !== 'mouse' && p.y > H * 0.6 && p.x < W / 2) { BN.setKey('Slide', true); return; }
    BN.setKey('Tap', true); setTimeout(function () { BN.setKey('Tap', false); }, 30);
  });
  window.addEventListener('pointerup', function () { BN.setKey('Slide', false); });

  document.getElementById('go').onclick = start;
  document.getElementById('again').onclick = start;
  if (BN.touch) document.getElementById('help').textContent = 'Tap to jump, tap again in the air for a second jump. Hold the lower-left corner to slide.';

  BN.ready(function () {
    best = BN.load('best', 0);
    document.getElementById('best').textContent = best ? 'Best run: ' + best + ' m' : '';
    reset(); state = 'demo'; auto = true;
    if (!BN.params.get('autoplay')) BN.focus(document.getElementById('go')); else document.getElementById('menu').hidden = true;
    BN.loaded();
    requestAnimationFrame(frame);
  });
})();
