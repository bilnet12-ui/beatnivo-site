/* Meteor Guard — Beatnivo original, MIT licensed */
(function () {
  'use strict';
  var W = 960, H = 540, CX = W / 2, CY = H / 2 + 30, PR = 48;
  var st = BN.stage(document.getElementById('c'), W, H);
  var ctx = st.ctx;
  var state = 'menu', aim = -Math.PI / 2, shots, rocks, bits, caps, rings, score, wave, hp, cd, waveLeft, spawnT, best = 0, mouse = null, firing = false;
  var titanT = 0, flash = 0, shake = 0, waveBanner = 0, bannerText = '', combo = 0, mult = 1, buff = null, buffT = 0, recoil = 0, time = 0, killed = 0, bestCombo = 0;

  /* ---------- noise + pre-rendered sky ---------- */
  function hash(x, y, s) { var h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  function vnoise(x, y, s) { var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  function fbm(x, y, s) { var t = 0, a = 0.5, f = 1; for (var i = 0; i < 5; i++) { t += vnoise(x * f, y * f, s + i) * a; a *= 0.5; f *= 2.03; } return t; }

  var sky = document.createElement('canvas'); sky.width = W; sky.height = H;
  (function paintSky() {
    var g = sky.getContext('2d'), SW = W / 2, SH = H / 2, tmp = document.createElement('canvas'); tmp.width = SW; tmp.height = SH;
    var tg = tmp.getContext('2d'), img = tg.createImageData(SW, SH), d = img.data;
    for (var yy = 0; yy < SH; yy++) for (var xx = 0; xx < SW; xx++) {
      var x = xx * 2, y = yy * 2, i = (yy * SW + xx) * 4, t = y / H;
      var r = 6 + 10 * t, gg = 11 + 18 * t, b = 29 + 32 * t;
      var n1 = fbm(x / 260, y / 260, 3), n2 = fbm(x / 180 + 9, y / 180, 11);
      var neb = Math.max(0, n1 - 0.42) * 2.6, neb2 = Math.max(0, n2 - 0.5) * 2.4;
      r += neb * 30 + neb2 * 120; gg += neb * 60 + neb2 * 50; b += neb * 170 + neb2 * 60;
      var dust = Math.max(0, fbm(x / 60, y / 60, 21) - 0.55) * 60 * (neb + neb2);
      d[i] = Math.min(255, r + dust); d[i + 1] = Math.min(255, gg + dust); d[i + 2] = Math.min(255, b + dust); d[i + 3] = 255;
    }
    tg.putImageData(img, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(tmp, 0, 0, W, H);
    // distant stars baked in
    for (var k = 0; k < 420; k++) { var sx = hash(k, 1, 5) * W, sy = hash(k, 2, 5) * H, sz = hash(k, 3, 5); g.fillStyle = 'rgba(230,236,255,' + (0.15 + sz * 0.55) + ')'; g.fillRect(sx, sy, sz > 0.92 ? 2 : 1, sz > 0.92 ? 2 : 1); }
    // ringed gas giant in the corner
    var px = 812, py = 92, pr = 70;
    g.save(); g.translate(px, py); g.rotate(-0.35);
    g.strokeStyle = 'rgba(255,202,66,.28)'; g.lineWidth = 10; g.beginPath(); g.ellipse(0, 0, pr * 1.75, pr * 0.42, 0, Math.PI, Math.PI * 2); g.stroke();
    g.restore();
    var pg = g.createRadialGradient(px - 25, py - 25, 8, px, py, pr);
    pg.addColorStop(0, '#ffb79a'); pg.addColorStop(0.55, '#FF795F'); pg.addColorStop(1, '#5a2034');
    g.fillStyle = pg; g.beginPath(); g.arc(px, py, pr, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(px, py, pr, 0, 7); g.clip();
    for (var bnd = 0; bnd < 7; bnd++) { g.fillStyle = 'rgba(' + (bnd % 2 ? '255,230,200,.14' : '90,30,50,.16') + ')'; g.fillRect(px - pr, py - pr + bnd * 21 + 6, pr * 2, 9); }
    var sh = g.createRadialGradient(px + 40, py + 40, 10, px + 20, py + 20, pr * 1.3); sh.addColorStop(0, 'rgba(6,11,29,.75)'); sh.addColorStop(1, 'rgba(6,11,29,0)');
    g.fillStyle = sh; g.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    g.restore();
    g.save(); g.translate(px, py); g.rotate(-0.35);
    g.strokeStyle = 'rgba(255,202,66,.42)'; g.lineWidth = 7; g.beginPath(); g.ellipse(0, 0, pr * 1.75, pr * 0.42, 0, 0, Math.PI); g.stroke();
    g.strokeStyle = 'rgba(255,240,200,.25)'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, 0, pr * 1.55, pr * 0.36, 0, 0, Math.PI); g.stroke();
    g.restore();
    // small blue moon
    var mg = g.createRadialGradient(120, 420, 2, 126, 426, 18); mg.addColorStop(0, '#9fb6ff'); mg.addColorStop(1, '#1c2f7a');
    g.fillStyle = mg; g.beginPath(); g.arc(126, 426, 16, 0, 7); g.fill();
  })();

  /* the home moon with its base, pre-rendered */
  var home = document.createElement('canvas'); home.width = home.height = 260;
  (function paintHome() {
    var g = home.getContext('2d'), c = 130, R = PR;
    var atm = g.createRadialGradient(c, c, R * 0.9, c, c, R * 1.8); atm.addColorStop(0, 'rgba(56,217,197,.25)'); atm.addColorStop(1, 'rgba(56,217,197,0)');
    g.fillStyle = atm; g.beginPath(); g.arc(c, c, R * 1.8, 0, 7); g.fill();
    var gr = g.createRadialGradient(c - 18, c - 20, 4, c, c, R); gr.addColorStop(0, '#9aa7c4'); gr.addColorStop(0.6, '#56618a'); gr.addColorStop(1, '#232b4d');
    g.fillStyle = gr; g.beginPath(); g.arc(c, c, R, 0, 7); g.fill();
    g.save(); g.beginPath(); g.arc(c, c, R, 0, 7); g.clip();
    [[18, 14, 9], [-22, 18, 7], [-8, -26, 6], [26, -12, 5], [4, 30, 4], [-30, -4, 4]].forEach(function (k) {
      g.fillStyle = 'rgba(20,26,50,.45)'; g.beginPath(); g.arc(c + k[0], c + k[1], k[2], 0, 7); g.fill();
      g.fillStyle = 'rgba(200,210,240,.18)'; g.beginPath(); g.arc(c + k[0] - 1, c + k[1] - 1, k[2] * 0.7, 0, 7); g.fill();
    });
    var sh = g.createRadialGradient(c + 30, c + 30, 5, c + 20, c + 20, R * 1.4); sh.addColorStop(0, 'rgba(6,11,29,.55)'); sh.addColorStop(1, 'rgba(6,11,29,0)');
    g.fillStyle = sh; g.fillRect(0, 0, 260, 260);
    g.restore();
    // domes and lights
    [[-30, -26, 9], [30, -24, 7], [-34, 22, 6], [32, 26, 8], [0, 38, 6]].forEach(function (k) {
      g.fillStyle = 'rgba(56,217,197,.55)'; g.beginPath(); g.arc(c + k[0], c + k[1], k[2], 0, 7); g.fill();
      g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(c + k[0] - k[2] * 0.3, c + k[1] - k[2] * 0.35, k[2] * 0.35, 0, 7); g.fill();
    });
    g.fillStyle = '#FFCA42'; [[-18, 4], [20, 6], [-4, -38], [8, 22]].forEach(function (k) { g.fillRect(c + k[0], c + k[1], 2, 2); });
  })();

  var stars = []; for (var i = 0; i < 90; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() * 0.7 });

  /* ---------- rocks ---------- */
  var KIND = {
    rock: { hp: [0, 1, 2, 4], r: [0, 11, 19, 30], pts: [0, 30, 20, 10], c1: '#a08566', c2: '#4b3a2c' },
    iron: { hp: [0, 3, 5, 8], r: [0, 12, 18, 26], pts: [0, 60, 50, 40], c1: '#9fb0c8', c2: '#2f3a52' },
    comet: { hp: [0, 1, 1, 1], r: [0, 9, 9, 9], pts: [0, 80, 80, 80], c1: '#e8fffb', c2: '#38D9C5' },
    titan: { hp: [0, 0, 0, 30], r: [0, 0, 0, 52], pts: [0, 0, 0, 500], c1: '#c46a4a', c2: '#3a1a18' }
  };
  function reset() { shots = []; rocks = []; bits = []; caps = []; rings = []; score = 0; wave = 0; hp = 3; cd = 0; combo = 0; mult = 1; buff = null; killed = 0; bestCombo = 0; time = 0; nextWave(); }
  function nextWave() {
    wave++; waveLeft = 4 + wave * 2; spawnT = 1.4; waveBanner = 2;
    bannerText = wave % 5 === 0 ? 'Wave ' + wave + ' · something big is coming' : 'Wave ' + wave;
    titanT = wave % 5 === 0 ? 2.5 : 0;
  }
  function spawn(force) {
    var a = Math.random() * Math.PI * 2, d = 640;
    var x = CX + Math.cos(a) * d, y = CY + Math.sin(a) * d * 0.72;
    var tx = CX + (Math.random() - 0.5) * 140, ty = CY + (Math.random() - 0.5) * 140;
    var roll = Math.random(), kind = force || (wave >= 3 && roll < 0.12 + wave * 0.01 ? 'comet' : wave >= 2 && roll > 0.82 - wave * 0.01 ? 'iron' : 'rock');
    var sp = (kind === 'comet' ? 150 + wave * 8 : kind === 'titan' ? 22 : 36 + wave * 5) + Math.random() * 18, dd = Math.hypot(tx - x, ty - y);
    var size = kind === 'titan' ? 3 : kind === 'comet' ? 1 : (Math.random() < Math.min(0.6, 0.25 + wave * 0.05) ? 3 : 2);
    rocks.push(rock(kind, x, y, (tx - x) / dd * sp, (ty - y) / dd * sp, size));
  }
  function rock(kind, x, y, vx, vy, size) {
    var K = KIND[kind], pts = [], n = kind === 'titan' ? 16 : 11; for (var i = 0; i < n; i++) pts.push(0.78 + Math.random() * 0.3);
    var craters = []; for (var c = 0; c < (size + 1); c++) craters.push([(Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9, 0.12 + Math.random() * 0.16]);
    return { kind: kind, x: x, y: y, vx: vx, vy: vy, size: size, r: K.r[size], pts: pts, craters: craters, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 1.4, hp: K.hp[size], max: K.hp[size], hitT: 0 };
  }

  /* ---------- player ---------- */
  function fire() {
    if (cd > 0) return;
    cd = buff === 'rapid' ? 0.065 : 0.16; recoil = 5;
    var spread = buff === 'spread' ? [-0.16, 0, 0.16] : [0];
    spread.forEach(function (o) { var a = aim + o; shots.push({ x: CX + Math.cos(a) * 36, y: CY + Math.sin(a) * 36, vx: Math.cos(a) * 700, vy: Math.sin(a) * 700, life: 1.1 }); });
    BN.audio.tone(buff === 'rapid' ? 980 : 760, 0.05, 'square', 0.09, 380);
  }
  function burst(x, y, n, col, sp) { sp = sp || 260; for (var i = 0; i < n; i++) { var a = Math.random() * 7, v = Math.random() * sp; bits.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + Math.random() * 0.6, c: col, s: 1.5 + Math.random() * 2.5 }); } }
  function ring(x, y, r, col) { rings.push({ x: x, y: y, r: 4, max: r, life: 0.5, c: col }); }

  var CAPS = { repair: '#38D9C5', rapid: '#FFCA42', spread: '#FF795F', nova: '#2459F5' };
  function dropCap(x, y) {
    var keys = Object.keys(CAPS), type = hp < 3 && Math.random() < 0.4 ? 'repair' : keys[Math.floor(Math.random() * keys.length)];
    if (type === 'repair' && hp >= 3) type = 'rapid';
    var a = Math.atan2(CY - y, CX - x);
    caps.push({ x: x, y: y, vx: Math.cos(a) * 28, vy: Math.sin(a) * 28, type: type, t: 0 });
  }
  function takeCap(c) {
    c.dead = true; ring(c.x, c.y, 50, CAPS[c.type]); BN.audio.tone(520, 0.18, 'triangle', 0.25, 1040);
    if (c.type === 'repair') { hp = Math.min(3, hp + 1); popup(c.x, c.y, 'Shield +1'); }
    else if (c.type === 'nova') {
      popup(c.x, c.y, 'Nova'); ring(CX, CY, 700, '#2459F5'); flash = 0.25;
      rocks.forEach(function (r) { if (r.kind !== 'titan') { r.hp = 0; destroy(r, true); } else { r.hp -= 8; r.hitT = 0.15; } });
      BN.audio.noise(0.6, 0.5);
    } else { buff = c.type; buffT = 8; popup(c.x, c.y, c.type === 'rapid' ? 'Rapid fire' : 'Spread shot'); }
  }
  var pops = [];
  function popup(x, y, t) { pops.push({ x: x, y: y, t: t, life: 1.1 }); }

  function destroy(r, quiet) {
    r.dead = true; killed++;
    var K = KIND[r.kind], pts = K.pts[r.size] * wave * mult;
    score += pts; if (!quiet) popup(r.x, r.y, '+' + pts);
    burst(r.x, r.y, 10 + r.size * 6, r.kind === 'comet' ? '#38D9C5' : r.kind === 'iron' ? '#c9d5e8' : '#c9a27a', 200 + r.size * 40);
    ring(r.x, r.y, r.r * 2.2, 'rgba(255,202,66,.8)');
    BN.audio.noise(0.1 + r.size * 0.06, 0.3);
    if (r.kind === 'rock' && r.size > 1) for (var k = 0; k < 2; k++) { var a = Math.atan2(r.vy, r.vx) + (k ? 0.6 : -0.6), sp = Math.hypot(r.vx, r.vy) * 1.25; rocks.push(rock('rock', r.x, r.y, Math.cos(a) * sp, Math.sin(a) * sp, r.size - 1)); }
    if (r.kind === 'titan') { shake = 14; for (var j = 0; j < 6; j++) { var b = j / 6 * Math.PI * 2; rocks.push(rock(j % 2 ? 'iron' : 'rock', r.x, r.y, Math.cos(b) * 60, Math.sin(b) * 60, 2)); } dropCap(r.x, r.y); }
    else if (Math.random() < (r.kind === 'iron' ? 0.35 : r.kind === 'comet' ? 0.25 : 0.06)) dropCap(r.x, r.y);
  }

  function update(dt) {
    time += dt; cd -= dt; recoil = Math.max(0, recoil - dt * 40);
    if (waveBanner > 0) waveBanner -= dt;
    if (buff) { buffT -= dt; if (buffT <= 0) buff = null; }
    if (state === 'demo') {
      var tgt = null, bd = 1e9; rocks.forEach(function (r) { var d = Math.hypot(r.x - CX, r.y - CY); if (d < bd && d < 460) { bd = d; tgt = r; } });
      if (tgt) { var want = Math.atan2(tgt.y - CY, tgt.x - CX), df = Math.atan2(Math.sin(want - aim), Math.cos(want - aim)); aim += Math.max(-4 * dt, Math.min(4 * dt, df)); if (Math.abs(df) < 0.1) fire(); }
    } else {
      if (mouse) aim = Math.atan2(mouse.y - CY, mouse.x - CX);
      if (BN.anyKey(['ArrowLeft', 'KeyA'])) { aim -= 3.4 * dt; mouse = null; }
      if (BN.anyKey(['ArrowRight', 'KeyD'])) { aim += 3.4 * dt; mouse = null; }
      if (BN.anyKey(['Space', 'ArrowUp', 'KeyW']) || firing) fire();
    }
    if (titanT > 0) { titanT -= dt; if (titanT <= 0) spawn('titan'); }
    if (waveLeft > 0) { spawnT -= dt; if (spawnT <= 0) { spawn(); waveLeft--; spawnT = Math.max(0.42, 1.8 - wave * 0.12) * (0.6 + Math.random() * 0.8); } }
    else if (!rocks.length && titanT <= 0) {
      if (state === 'play') { var bonus = 100 * wave; score += bonus; popup(CX, CY - 90, 'Wave cleared +' + bonus); BN.audio.tone(600, 0.25, 'triangle', 0.25, 900); }
      nextWave();
    }
    shots.forEach(function (s) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; if (s.life <= 0 && !s.hit && state === 'play') { combo = 0; mult = 1; } });
    rocks.forEach(function (r) {
      r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.vr * dt; r.hitT -= dt;
      if (r.kind === 'comet' && Math.random() < 0.7) bits.push({ x: r.x, y: r.y, vx: -r.vx * 0.1 + (Math.random() - 0.5) * 30, vy: -r.vy * 0.1 + (Math.random() - 0.5) * 30, life: 0.5, c: '#38D9C5', s: 2.5 });
    });
    caps.forEach(function (c) { c.t += dt; c.x += c.vx * dt; c.y += c.vy * dt; if (Math.hypot(c.x - CX, c.y - CY) < PR + 10 || c.t > 9) c.dead = true; });
    shots.forEach(function (s) {
      if (s.life <= 0) return;
      for (var ci = 0; ci < caps.length; ci++) { var c = caps[ci]; if (!c.dead && Math.hypot(s.x - c.x, s.y - c.y) < 16) { s.life = 0; s.hit = true; takeCap(c); return; } }
      for (var ri = 0; ri < rocks.length; ri++) {
        var r = rocks[ri];
        if (r.dead || Math.hypot(s.x - r.x, s.y - r.y) > r.r + 4) continue;
        s.life = 0; s.hit = true; r.hp--; r.hitT = 0.08;
        combo++; if (combo > bestCombo) bestCombo = combo; var nm = Math.min(5, 1 + Math.floor(combo / 8)); if (nm > mult && state === 'play') { mult = nm; popup(CX, CY - 70, 'x' + mult + ' multiplier'); } mult = nm;
        burst(s.x, s.y, 4, '#ffe2a0', 140);
        if (r.hp <= 0) destroy(r); else BN.audio.tone(r.kind === 'iron' ? 320 : 200, 0.04, 'square', 0.1);
        return;
      }
    });
    rocks.forEach(function (r) {
      if (!r.dead && Math.hypot(r.x - CX, r.y - CY) < PR + 12 + r.r * 0.7) {
        r.dead = true; burst(r.x, r.y, 24, '#FF795F', 300); ring(r.x, r.y, 70, '#FF795F'); flash = 0.3; shake = 10;
        if (state === 'play') { hp -= r.kind === 'titan' ? 3 : 1; combo = 0; mult = 1; BN.audio.noise(0.4, 0.7); if (hp <= 0) gameOver(); }
      }
    });
    rocks = rocks.filter(function (r) { return !r.dead && Math.abs(r.x - CX) < 820 && Math.abs(r.y - CY) < 720; });
    shots = shots.filter(function (s) { return s.life > 0; });
    caps = caps.filter(function (c) { return !c.dead; });
  }

  function gameOver() {
    state = 'over'; BN.gameplayStop();
    var isBest = score > best; if (isBest) { best = score; BN.save('best', best); }
    BN.score(score, 'High score', true);
    burst(CX, CY, 80, '#FFCA42', 360); ring(CX, CY, 260, '#FF795F'); shake = 18;
    setTimeout(function () {
      document.getElementById('dt').textContent = isBest && score > 0 ? 'New high score' : 'The moon took a beating';
      document.getElementById('ds').textContent = score.toLocaleString('en-US');
      document.getElementById('dp').textContent = 'Wave ' + wave + ', ' + killed + ' rocks broken, longest streak ' + bestCombo + ' hits. Best ever: ' + best.toLocaleString('en-US') + '.';
      document.getElementById('done').hidden = false; BN.focus(document.getElementById('again'));
    }, 1100);
  }

  /* ---------- drawing ---------- */
  function drawRock(r) {
    var K = KIND[r.kind];
    if (r.kind === 'comet') {
      var a = Math.atan2(r.vy, r.vx), tl = ctx.createLinearGradient(r.x, r.y, r.x - Math.cos(a) * 90, r.y - Math.sin(a) * 90);
      tl.addColorStop(0, 'rgba(56,217,197,.7)'); tl.addColorStop(1, 'rgba(56,217,197,0)');
      ctx.strokeStyle = tl; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - Math.cos(a) * 90, r.y - Math.sin(a) * 90); ctx.stroke(); ctx.lineCap = 'butt';
    }
    ctx.save(); ctx.translate(r.x, r.y);
    if (r.kind === 'titan') { var gl = ctx.createRadialGradient(0, 0, r.r * 0.8, 0, 0, r.r * 1.6); gl.addColorStop(0, 'rgba(255,121,95,.35)'); gl.addColorStop(1, 'rgba(255,121,95,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, 0, r.r * 1.6, 0, 7); ctx.fill(); }
    ctx.rotate(r.rot);
    var gr = ctx.createRadialGradient(-r.r * 0.35, -r.r * 0.35, r.r * 0.1, 0, 0, r.r * 1.1);
    gr.addColorStop(0, r.hitT > 0 ? '#ffffff' : K.c1); gr.addColorStop(1, K.c2);
    ctx.fillStyle = gr; ctx.beginPath();
    r.pts.forEach(function (p, i) { var a = i / r.pts.length * Math.PI * 2; i ? ctx.lineTo(Math.cos(a) * r.r * p, Math.sin(a) * r.r * p) : ctx.moveTo(Math.cos(a) * r.r * p, Math.sin(a) * r.r * p); });
    ctx.closePath(); ctx.fill();
    if (r.kind !== 'comet') {
      r.craters.forEach(function (c) { ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.arc(c[0] * r.r, c[1] * r.r, c[2] * r.r, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.beginPath(); ctx.arc(c[0] * r.r - 1, c[1] * r.r - 1, c[2] * r.r * 0.6, 0, 7); ctx.fill(); });
      if (r.kind === 'iron') { ctx.strokeStyle = 'rgba(220,235,255,.5)'; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
    ctx.restore();
    if (r.max > 2 && r.hp < r.max) { var w = r.r * 1.4; ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(r.x - w / 2, r.y - r.r - 10, w, 4); ctx.fillStyle = r.kind === 'titan' ? '#FF795F' : '#FFCA42'; ctx.fillRect(r.x - w / 2, r.y - r.r - 10, w * r.hp / r.max, 4); }
  }

  function draw(dt) {
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    ctx.drawImage(sky, -10, -10, W + 20, H + 20);
    stars.forEach(function (s) { s.x -= s.z * 6 * dt; if (s.x < 0) s.x += W; ctx.fillStyle = 'rgba(230,240,255,' + (0.35 + s.z * 0.5) + ')'; ctx.fillRect(s.x, s.y, s.z * 1.8, s.z * 1.8); });
    // home moon
    ctx.drawImage(home, CX - 130, CY - 130);
    if (state !== 'over') {
      for (var i = 0; i < 3; i++) {
        var on = i < hp, pulse = 0.5 + Math.sin(time * 3 + i) * 0.15;
        ctx.strokeStyle = on ? 'rgba(56,217,197,' + (0.25 + i * 0.12) * pulse * 1.6 + ')' : 'rgba(56,217,197,.05)';
        ctx.lineWidth = on ? 2.5 : 1; ctx.beginPath(); ctx.arc(CX, CY, PR + 10 + i * 7, 0, 7); ctx.stroke();
      }
      // turret
      ctx.save(); ctx.translate(CX, CY); ctx.rotate(aim);
      var bars = buff === 'spread' ? [-0.16, 0, 0.16] : [0];
      bars.forEach(function (o) { ctx.save(); ctx.rotate(o); ctx.fillStyle = '#d7deef'; ctx.fillRect(10 - recoil, -4.5, 28, 9); ctx.fillStyle = buff ? CAPS[buff] : '#FFCA42'; ctx.fillRect(34 - recoil, -5, 6, 10); ctx.restore(); });
      ctx.fillStyle = '#2459F5'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, 7); ctx.fill();
      ctx.fillStyle = '#101D3D'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#38D9C5'; ctx.beginPath(); ctx.arc(2, 0, 4, 0, 7); ctx.fill();
      ctx.restore();
    }
    caps.forEach(function (c) {
      var col = CAPS[c.type], p = 1 + Math.sin(c.t * 8) * 0.15;
      var gl = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, 22 * p); gl.addColorStop(0, col); gl.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gl; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(c.x, c.y, 22 * p, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.roundRect(c.x - 9, c.y - 6, 18, 12, 6); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(c.x - 9, c.y - 6, 9, 12, [6, 0, 0, 6]); ctx.fill();
    });
    ctx.globalCompositeOperation = 'lighter';
    shots.forEach(function (s) { ctx.strokeStyle = buff === 'rapid' ? 'rgba(255,202,66,.9)' : 'rgba(255,214,130,.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.025, s.y - s.vy * 0.025); ctx.stroke(); ctx.strokeStyle = 'rgba(255,160,60,.3)'; ctx.lineWidth = 8; ctx.stroke(); });
    ctx.globalCompositeOperation = 'source-over';
    rocks.forEach(drawRock);
    ctx.globalCompositeOperation = 'lighter';
    bits.forEach(function (b) { ctx.globalAlpha = Math.max(0, Math.min(1, b.life * 1.5)); ctx.fillStyle = b.c; ctx.beginPath(); ctx.arc(b.x, b.y, b.s, 0, 7); ctx.fill(); });
    rings.forEach(function (r) { ctx.globalAlpha = Math.max(0, r.life * 2); ctx.strokeStyle = r.c; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.stroke(); });
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.font = '800 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    pops.forEach(function (p) { ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = '#fff'; ctx.fillText(p.t, p.x, p.y - (1.1 - p.life) * 30); }); ctx.globalAlpha = 1;
    ctx.restore();
    if (flash > 0) { ctx.fillStyle = 'rgba(255,121,95,' + flash + ')'; ctx.fillRect(0, 0, W, H); flash -= dt; }
    if (waveBanner > 0 && state !== 'menu' && state !== 'over') {
      ctx.globalAlpha = Math.min(1, waveBanner); ctx.fillStyle = '#fff'; ctx.font = '800 30px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(bannerText, CX, 86);
      ctx.globalAlpha = 1;
    }
    if (state === 'play') {
      if (mult > 1) { ctx.fillStyle = '#FFCA42'; ctx.font = '800 22px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.fillText('x' + mult, W - 16, 56); }
      if (buff) { var bw = 120; ctx.fillStyle = 'rgba(16,29,61,.8)'; ctx.fillRect(CX - bw / 2, H - 26, bw, 8); ctx.fillStyle = CAPS[buff]; ctx.fillRect(CX - bw / 2, H - 26, bw * buffT / 8, 8); }
    }
  }

  var last = 0;
  function frame(t) {
    var dt = Math.min(0.033, (t - last) / 1000 || 0); last = t;
    if (BN.paused) dt = 0;
    if ((state === 'play' || state === 'demo') && dt) update(dt);
    if (dt) {
      bits = (bits || []).filter(function (b) { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.97; b.vy *= 0.97; b.life -= dt; return b.life > 0; });
      rings = (rings || []).filter(function (r) { r.r += (r.max - r.r) * Math.min(1, dt * 8); r.life -= dt; return r.life > 0; });
      pops = pops.filter(function (p) { p.life -= dt; return p.life > 0; });
      shake = Math.max(0, shake - dt * 30);
    }
    if (shots) draw(dt);
    document.getElementById('hl').textContent = state === 'play' ? 'Score ' + score.toLocaleString('en-US') : '';
    document.getElementById('hr').textContent = state === 'play' ? 'Wave ' + wave : '';
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  var cv = document.getElementById('c');
  window.addEventListener('pointermove', function (e) { if (state === 'play') mouse = st.toLocal(e.clientX, e.clientY); });
  cv.addEventListener('pointerdown', function (e) { if (state !== 'play') return; mouse = st.toLocal(e.clientX, e.clientY); firing = true; });
  window.addEventListener('pointerup', function () { firing = false; });
  window.addEventListener('pointercancel', function () { firing = false; });

  function start() { reset(); state = 'play'; document.getElementById('menu').hidden = true; document.getElementById('done').hidden = true; BN.gameplayStart(); }
  document.getElementById('go').onclick = start;
  document.getElementById('again').onclick = start;
  if (BN.touch) document.getElementById('help').textContent = 'Put your finger where you want to shoot and keep it there. Shoot the glowing capsules to pick them up.';

  BN.ready(function () {
    best = BN.load('best', 0);
    document.getElementById('best').textContent = best ? 'Your best: ' + best.toLocaleString('en-US') : '';
    reset(); state = 'demo'; hp = 99;
    if (BN.params.get('autoplay')) document.getElementById('menu').hidden = true; else BN.focus(document.getElementById('go'));
    BN.loaded();
    requestAnimationFrame(frame);
  });
})();
