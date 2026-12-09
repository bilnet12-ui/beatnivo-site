/* Apex Circuit — Beatnivo original, MIT licensed */
(function () {
  'use strict';
  var W = 960, H = 540;
  var st = BN.stage(document.getElementById('c'), W, H);
  var ctx = st.ctx;
  var TRACKS = [
    { name: 'Harbour Loop', w: 74, grass: '#3d6b35', grass2: '#447539',
      pts: [[150, 120], [480, 80], [800, 110], [880, 250], [780, 330], [600, 300], [460, 375], [600, 465], [390, 490], [170, 450], [90, 300]] },
    { name: 'Desert Switchback', w: 70, grass: '#b8935a', grass2: '#c29c62',
      pts: [[120, 90], [380, 70], [440, 200], [560, 90], [840, 90], [880, 250], [700, 270], [860, 420], [640, 470], [420, 330], [300, 470], [100, 440], [160, 280]] }
  ];
  var COLORS = ['#f2b33d', '#4aa3df', '#e05a4f', '#8fd06b'];
  var NAMES = ['You', 'Vega', 'Rossi', 'Kato'];
  var LAPS = 3;

  var track, path, bg, cars, state = 'menu', countdown = 0, raceT = 0, trackIdx = 0, finishOrder = [];

  function catmull(pts, seg) {
    var out = [];
    for (var i = 0; i < pts.length; i++) {
      var p0 = pts[(i - 1 + pts.length) % pts.length], p1 = pts[i], p2 = pts[(i + 1) % pts.length], p3 = pts[(i + 2) % pts.length];
      for (var t = 0; t < seg; t++) {
        var s = t / seg, s2 = s * s, s3 = s2 * s;
        out.push({
          x: 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * s + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * s2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * s3),
          y: 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * s + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * s2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * s3)
        });
      }
    }
    return out;
  }

  function buildTrack(i) {
    track = TRACKS[i];
    path = catmull(track.pts, 24);
    bg = document.createElement('canvas');
    bg.width = W * 2; bg.height = H * 2;
    var g = bg.getContext('2d');
    g.scale(2, 2);
    g.fillStyle = track.grass; g.fillRect(0, 0, W, H);
    g.fillStyle = track.grass2;
    for (var y = 0; y < H; y += 40) g.fillRect(0, y, W, 20);
    // scenery: trees or rocks deterministic
    var seed = 7 + i * 13;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    for (var k = 0; k < 70; k++) {
      var tx = rnd() * W, ty = rnd() * H;
      if (nearest(tx, ty).d < track.w) continue;
      if (i === 0) { g.fillStyle = '#2c5227'; g.beginPath(); g.arc(tx, ty, 9 + rnd() * 6, 0, 7); g.fill(); g.fillStyle = '#36622f'; g.beginPath(); g.arc(tx - 2, ty - 2, 6, 0, 7); g.fill(); }
      else { g.fillStyle = '#8d6f45'; g.beginPath(); g.ellipse(tx, ty, 8 + rnd() * 8, 5 + rnd() * 4, rnd() * 3, 0, 7); g.fill(); }
    }
    function stroke(w, col, dash) {
      g.beginPath(); path.forEach(function (p, j) { j ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); }); g.closePath();
      g.lineWidth = w; g.strokeStyle = col; g.lineJoin = 'round'; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]);
    }
    stroke(track.w + 12, '#d9d9d9', [14, 14]);
    g.lineDashOffset = 14; stroke(track.w + 12, '#c8392f', [14, 14]); g.lineDashOffset = 0;
    stroke(track.w, '#4a4d52');
    stroke(track.w - 6, '#55585e');
    stroke(2, 'rgba(255,255,255,.35)', [18, 22]);
    // start line
    var a = path[0], b = path[1], ang = Math.atan2(b.y - a.y, b.x - a.x);
    g.save(); g.translate(a.x, a.y); g.rotate(ang);
    for (var r = 0; r < 2; r++) for (var c = -track.w / 2; c < track.w / 2; c += 8) {
      g.fillStyle = ((c / 8 + r) & 1) ? '#fff' : '#111'; g.fillRect(-8 + r * 8 - 4, c, 8, 8);
    }
    g.restore();
  }

  function nearest(x, y) {
    var best = 1e9, bi = 0;
    for (var i = 0; i < path.length; i++) {
      var dx = path[i].x - x, dy = path[i].y - y, d = dx * dx + dy * dy;
      if (d < best) { best = d; bi = i; }
    }
    return { i: bi, d: Math.sqrt(best) };
  }

  function newRace() {
    buildTrack(trackIdx);
    var a = path[0], b = path[2], ang = Math.atan2(b.y - a.y, b.x - a.x);
    cars = [];
    for (var i = 0; i < 4; i++) {
      var back = 26 + Math.floor(i / 2) * 30, side = (i % 2 ? 1 : -1) * 16;
      var nx = -Math.sin(ang), ny = Math.cos(ang);
      cars.push({ x: a.x - Math.cos(ang) * back + nx * side, y: a.y - Math.sin(ang) * back + ny * side, a: ang, v: 0,
        color: COLORS[i], name: NAMES[i], ai: i > 0, skill: [1, 0.94, 0.97, 0.91][i], idx: 0, prog: -1, lap: 0, done: false, time: 0,
        lapStart: 0, bestLap: 0, look: 8 + i * 2 });
    }
    finishOrder = [];
    raceT = 0; countdown = 3.2; state = 'count';
    BN.gameplayStart();
  }

  function stepCar(c, dt) {
    var up, down, left, right;
    if (c.ai) {
      var tgt = path[(c.idx + c.look) % path.length];
      var want = Math.atan2(tgt.y - c.y, tgt.x - c.x);
      var diff = Math.atan2(Math.sin(want - c.a), Math.cos(want - c.a));
      left = diff < -0.05; right = diff > 0.05;
      var ahead = path[(c.idx + c.look + 10) % path.length];
      var turn = Math.abs(Math.atan2(Math.sin(Math.atan2(ahead.y - tgt.y, ahead.x - tgt.x) - want), Math.cos(Math.atan2(ahead.y - tgt.y, ahead.x - tgt.x) - want)));
      var target = 260 * c.skill * (1 - Math.min(turn, 1.2) * 0.38);
      up = c.v < target; down = c.v > target + 30;
    } else if (state === 'race' && !c.done) {
      up = BN.anyKey(['ArrowUp', 'KeyW']) || (BN.touch && !BN.key('KeyS'));
      down = BN.anyKey(['ArrowDown', 'KeyS']);
      left = BN.anyKey(['ArrowLeft', 'KeyA']);
      right = BN.anyKey(['ArrowRight', 'KeyD']);
    }
    if (c.done && !c.ai) { up = false; down = true; }
    var n = nearest(c.x, c.y);
    var off = n.d > track.w / 2 + 4;
    var maxV = off ? 110 : 280;
    if (up) c.v += 260 * dt; else if (down) c.v -= 420 * dt; else c.v -= 90 * dt;
    c.v = Math.max(-60, Math.min(maxV, c.v));
    if (off && c.v > maxV) c.v -= 500 * dt;
    var steer = (right ? 1 : 0) - (left ? 1 : 0);
    var grip = Math.min(1, Math.abs(c.v) / 70);
    c.a += steer * 2.7 * grip * dt * (c.v < 0 ? -1 : 1);
    c.x += Math.cos(c.a) * c.v * dt; c.y += Math.sin(c.a) * c.v * dt;
    c.x = Math.max(8, Math.min(W - 8, c.x)); c.y = Math.max(8, Math.min(H - 8, c.y));
    // progress: only advance through neighbouring indices to prevent shortcuts
    var di = (n.i - c.idx + path.length) % path.length;
    if (di > 0 && di < 30) {
      if (c.idx + di >= path.length) { // crossed start line
        if (c.prog >= 0) onLap(c);
        c.prog = 0;
      }
      c.idx = (c.idx + di) % path.length;
    }
    c.off = off;
  }

  function onLap(c) {
    var lt = raceT - c.lapStart; c.lapStart = raceT;
    if (c.lap > 0 && (!c.bestLap || lt < c.bestLap)) c.bestLap = lt;
    c.lap++;
    if (c.lap > LAPS && !c.done) {
      c.done = true; c.time = raceT; finishOrder.push(c);
      if (!c.ai) finishPlayer(c);
    } else if (!c.ai) BN.audio.tone(880, 0.12, 'square', 0.25);
  }

  function collide() {
    for (var i = 0; i < cars.length; i++) for (var j = i + 1; j < cars.length; j++) {
      var a = cars[i], b = cars[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d < 16 && d > 0) {
        var p = (16 - d) / 2, nx = dx / d, ny = dy / d;
        a.x -= nx * p; a.y -= ny * p; b.x += nx * p; b.y += ny * p;
        a.v *= 0.97; b.v *= 0.97;
      }
    }
  }

  function position(c) {
    var sorted = cars.slice().sort(function (a, b) {
      if (a.done && b.done) return a.time - b.time;
      if (a.done) return -1; if (b.done) return 1;
      return (b.lap * 10000 + b.idx) - (a.lap * 10000 + a.idx);
    });
    return sorted.indexOf(c) + 1;
  }

  function fmt(t) { var m = Math.floor(t / 60), s = (t % 60).toFixed(2); return m + ':' + (s < 10 ? '0' : '') + s; }

  function finishPlayer(c) {
    state = 'finish';
    var pos = finishOrder.indexOf(c) + 1;
    BN.audio.tone(pos === 1 ? 660 : 440, 0.4, 'triangle', 0.3, pos === 1 ? 1320 : 330);
    var key = 'best-' + trackIdx;
    var prev = BN.load(key, 0);
    var isBest = !prev || c.time < prev;
    if (isBest) BN.save(key, c.time);
    BN.score(Math.round(c.time * 100) / 100, 'Best time (' + track.name + ')', false);
    BN.gameplayStop();
    setTimeout(function () {
      document.getElementById('dt').textContent = ['1st place', '2nd place', '3rd place', '4th place'][pos - 1];
      document.getElementById('ds').textContent = fmt(c.time);
      document.getElementById('dp').textContent = (isBest ? 'New personal best on ' : 'Personal best on ') + track.name + ': ' + fmt(isBest ? c.time : prev) + (c.bestLap ? ' · Fastest lap ' + fmt(c.bestLap) : '');
      document.getElementById('done').hidden = false;
      BN.focus(document.getElementById('again'));
    }, 900);
  }

  function drawCar(c) {
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-10, -6, 22, 14);
    ctx.fillStyle = '#16181b'; ctx.fillRect(-9, -8, 6, 3); ctx.fillRect(-9, 5, 6, 3); ctx.fillRect(5, -8, 5, 3); ctx.fillRect(5, 5, 5, 3);
    ctx.fillStyle = c.color; ctx.beginPath(); ctx.roundRect(-11, -6, 22, 12, 3); ctx.fill();
    ctx.fillStyle = 'rgba(20,24,30,.85)'; ctx.fillRect(0, -4, 5, 8);
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(-9, -1, 8, 2);
    ctx.restore();
    if (!c.ai) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(c.x, c.y, 15, 0, 7); ctx.stroke(); }
  }

  function draw() {
    ctx.drawImage(bg, 0, 0, W, H);
    cars.forEach(drawCar);
    if (state === 'count') {
      var n = Math.ceil(countdown - 0.2);
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(W / 2 - 60, H / 2 - 50, 120, 100);
      ctx.fillStyle = n > 0 ? '#fff' : '#8fd06b'; ctx.font = '700 64px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(n > 0 ? n : 'GO', W / 2, H / 2 + 3);
    }
    var p = cars[0];
    document.getElementById('hud').style.visibility = state === 'menu' ? 'hidden' : 'visible';
    document.getElementById('hl').textContent = 'Lap ' + Math.min(Math.max(p.lap, 1), LAPS) + '/' + LAPS + '   ' + fmt(raceT);
    document.getElementById('hr').textContent = 'P' + position(p) + '/4';
  }

  var last = 0, lastBeep = 4;
  function frame(t) {
    var dt = Math.min(0.033, (t - last) / 1000 || 0); last = t;
    if (BN.paused) dt = 0;
    if (state === 'count') {
      countdown -= dt;
      var n = Math.ceil(countdown - 0.2);
      if (n !== lastBeep) { lastBeep = n; BN.audio.tone(n > 0 ? 440 : 880, 0.18, 'square', 0.25); }
      if (countdown <= 0.2) { state = 'race'; }
    } else if (state === 'race' || state === 'finish') {
      raceT += dt;
      for (var s = 0; s < 2; s++) { cars.forEach(function (c) { stepCar(c, dt / 2); }); collide(); }
    }
    if (cars) draw();
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  function showMenu() {
    state = 'menu';
    document.getElementById('done').hidden = true;
    var box = document.getElementById('tracks'); box.innerHTML = '';
    TRACKS.forEach(function (tr, i) {
      var b = document.createElement('button'); b.className = 'b' + (i ? ' alt' : ''); b.textContent = tr.name;
      b.onclick = function () { trackIdx = i; document.getElementById('menu').hidden = true; newRace(); };
      box.appendChild(b);
    });
    var lines = TRACKS.map(function (tr, i) { var v = BN.load('best-' + i, 0); return v ? tr.name + ': ' + fmt(v) : null; }).filter(Boolean);
    document.getElementById('best').textContent = lines.length ? 'Best times — ' + lines.join(' · ') : '';
    document.getElementById('menu').hidden = false;
    BN.focus(box.firstChild);
  }

  document.getElementById('again').onclick = function () { document.getElementById('done').hidden = true; newRace(); };
  document.getElementById('tomenu').onclick = showMenu;

  BN.touchPad([
    { label: '◀', code: 'ArrowLeft', aria: 'Steer left', cls: 'l1' },
    { label: '▶', code: 'ArrowRight', aria: 'Steer right', cls: 'l2' },
    { label: 'B', code: 'KeyS', aria: 'Brake', cls: 'r1' }
  ]);
  var style = document.createElement('style');
  style.textContent = '.l1{left:16px}.l2{left:92px}.r1{right:16px}';
  document.head.appendChild(style);

  BN.ready(function () {
    trackIdx = 0; buildTrack(0); newRace(); state = 'menu';
    // attract mode: let the AI drive behind the menu
    cars[0].ai = true;
    var autostart = BN.params.get('autoplay');
    if (autostart) { document.getElementById('menu').hidden = true; state = 'race'; cars[0].name = 'Demo'; }
    else showMenu();
    var origNew = newRace;
    newRace = function () { origNew(); cars[0].ai = false; };
    BN.loaded();
    requestAnimationFrame(frame);
  });
  // attract mode animation when in menu
  var origFrame = frame;
  frame = function (t) {
    if (state === 'menu' && cars) { var dt = Math.min(0.033, (t - last) / 1000 || 0); last = t; raceT += dt; cars.forEach(function (c) { if (c.ai) stepCar(c, dt); }); collide(); draw(); BN.endFrame(); requestAnimationFrame(frame); return; }
    origFrame(t);
  };
})();
