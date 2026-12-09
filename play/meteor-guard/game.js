/* Meteor Guard — Beatnivo original, MIT licensed */
(function () {
  'use strict';
  var W = 960, H = 540, CX = W / 2, CY = H / 2 + 20, PR = 46;
  var st = BN.stage(document.getElementById('c'), W, H);
  var ctx = st.ctx;
  var state = 'menu', aim = -Math.PI / 2, shots, rocks, bits, score, wave, hp, cd, waveLeft, spawnT, best = 0, mouse = null, firing = false, flash = 0, waveBanner = 0;
  var stars = []; for (var i = 0; i < 140; i++) stars.push([Math.random() * W, Math.random() * H, Math.random() * 1.6 + 0.3, Math.random()]);

  function reset() { shots = []; rocks = []; bits = []; score = 0; wave = 0; hp = 3; cd = 0; nextWave(); }
  function nextWave() { wave++; waveLeft = 4 + wave * 2; spawnT = 1.2; waveBanner = 1.6; }

  function spawn() {
    var a = Math.random() * Math.PI * 2, d = 620;
    var x = CX + Math.cos(a) * d, y = CY + Math.sin(a) * d * 0.7;
    var tx = CX + (Math.random() - 0.5) * 120, ty = CY + (Math.random() - 0.5) * 120;
    var sp = 38 + wave * 6 + Math.random() * 20, dd = Math.hypot(tx - x, ty - y);
    var size = Math.random() < Math.min(0.6, 0.25 + wave * 0.05) ? 3 : 2;
    rocks.push(rock(x, y, (tx - x) / dd * sp, (ty - y) / dd * sp, size));
  }
  function rock(x, y, vx, vy, size) {
    var pts = [], k = 9; for (var i = 0; i < k; i++) pts.push(0.75 + Math.random() * 0.35);
    return { x: x, y: y, vx: vx, vy: vy, size: size, r: [0, 11, 19, 30][size], pts: pts, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 1.5, hp: size };
  }

  function fire() {
    if (cd > 0) return; cd = 0.16;
    shots.push({ x: CX + Math.cos(aim) * 30, y: CY + Math.sin(aim) * 30, vx: Math.cos(aim) * 640, vy: Math.sin(aim) * 640, life: 1.2 });
    BN.audio.tone(760, 0.06, 'square', 0.12, 380);
  }

  function burst(x, y, n, col) { for (var i = 0; i < n; i++) bits.push({ x: x, y: y, vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260, life: 0.5 + Math.random() * 0.5, c: col }); }

  function update(dt) {
    cd -= dt; if (waveBanner > 0) waveBanner -= dt;
    if (state === 'demo') {
      var tgt = null, bd = 1e9; rocks.forEach(function (r) { var d = Math.hypot(r.x - CX, r.y - CY); if (d < bd && d < 440) { bd = d; tgt = r; } });
      if (tgt) { var want = Math.atan2(tgt.y - CY, tgt.x - CX), df = Math.atan2(Math.sin(want - aim), Math.cos(want - aim)); aim += Math.max(-4 * dt, Math.min(4 * dt, df)); if (Math.abs(df) < 0.1) fire(); }
    } else {
      if (mouse) aim = Math.atan2(mouse.y - CY, mouse.x - CX);
      if (BN.anyKey(['ArrowLeft', 'KeyA'])) { aim -= 3.2 * dt; mouse = null; }
      if (BN.anyKey(['ArrowRight', 'KeyD'])) { aim += 3.2 * dt; mouse = null; }
      if (BN.anyKey(['Space', 'ArrowUp', 'KeyW']) || firing) fire();
    }
    if (waveLeft > 0) { spawnT -= dt; if (spawnT <= 0) { spawn(); waveLeft--; spawnT = Math.max(0.45, 1.8 - wave * 0.12) * (0.6 + Math.random() * 0.8); } }
    else if (!rocks.length) { nextWave(); if (state === 'play') BN.audio.tone(600, 0.25, 'triangle', 0.25, 900); }
    shots.forEach(function (s) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; });
    rocks.forEach(function (r) { r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.vr * dt; });
    shots.forEach(function (s) {
      rocks.forEach(function (r) {
        if (s.life <= 0 || r.dead) return;
        if (Math.hypot(s.x - r.x, s.y - r.y) < r.r + 3) {
          s.life = 0; r.hp--;
          burst(s.x, s.y, 4, '#c9b79c');
          if (r.hp <= 0) {
            r.dead = true; score += [0, 30, 20, 10][r.size] * wave;
            burst(r.x, r.y, 10 + r.size * 4, '#a28d70');
            BN.audio.noise(0.12 + r.size * 0.05, 0.35);
            if (r.size > 1) for (var k = 0; k < 2; k++) { var a = Math.atan2(r.vy, r.vx) + (k ? 0.6 : -0.6), sp = Math.hypot(r.vx, r.vy) * 1.25; rocks.push(rock(r.x, r.y, Math.cos(a) * sp, Math.sin(a) * sp, r.size - 1)); }
          } else BN.audio.tone(200, 0.04, 'square', 0.1);
        }
      });
    });
    rocks.forEach(function (r) {
      if (!r.dead && Math.hypot(r.x - CX, r.y - CY) < PR + r.r * 0.7) {
        r.dead = true; burst(r.x, r.y, 18, '#e0734a'); flash = 0.3;
        if (state === 'play') { hp--; BN.audio.noise(0.4, 0.7); if (hp <= 0) gameOver(); }
      }
    });
    rocks = rocks.filter(function (r) { return !r.dead && Math.abs(r.x - CX) < 800 && Math.abs(r.y - CY) < 700; });
    shots = shots.filter(function (s) { return s.life > 0; });
  }

  function gameOver() {
    state = 'over'; BN.gameplayStop();
    var isBest = score > best; if (isBest) { best = score; BN.save('best', best); }
    BN.score(score, 'High score', true);
    burst(CX, CY, 60, '#f2b33d');
    setTimeout(function () {
      document.getElementById('dt').textContent = isBest ? 'New high score' : 'Outpost lost';
      document.getElementById('ds').textContent = score.toLocaleString('en-US');
      document.getElementById('dp').textContent = 'You reached wave ' + wave + '. Best: ' + best.toLocaleString('en-US');
      document.getElementById('done').hidden = false; BN.focus(document.getElementById('again'));
    }, 900);
  }

  function draw(dt) {
    ctx.fillStyle = '#0b0d14'; ctx.fillRect(0, 0, W, H);
    stars.forEach(function (s) { ctx.fillStyle = 'rgba(220,228,255,' + (0.25 + s[3] * 0.5) + ')'; ctx.fillRect(s[0], s[1], s[2], s[2]); });
    // planet
    ctx.fillStyle = '#2d3a4f'; ctx.beginPath(); ctx.arc(CX, CY, PR, 0, 7); ctx.fill();
    ctx.fillStyle = '#34445c'; ctx.beginPath(); ctx.arc(CX - 10, CY - 12, PR * 0.7, 0, 7); ctx.fill();
    ctx.fillStyle = '#25303f'; ctx.beginPath(); ctx.arc(CX + 18, CY + 14, 9, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(CX - 20, CY + 20, 6, 0, 7); ctx.fill();
    if (state !== 'over') {
      for (var i = 0; i < 3; i++) { ctx.strokeStyle = i < hp ? 'rgba(120,190,255,' + (0.18 + i * 0.08) + ')' : 'rgba(120,190,255,.04)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(CX, CY, PR + 8 + i * 6, 0, 7); ctx.stroke(); }
      ctx.save(); ctx.translate(CX, CY); ctx.rotate(aim);
      ctx.fillStyle = '#c5ccd6'; ctx.fillRect(8, -5, 28, 10); ctx.fillStyle = '#f2b33d'; ctx.fillRect(30, -5, 6, 10);
      ctx.fillStyle = '#8b94a1'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.fill();
      ctx.restore();
    }
    shots.forEach(function (s) { ctx.strokeStyle = '#ffd27a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.02, s.y - s.vy * 0.02); ctx.stroke(); });
    rocks.forEach(function (r) {
      ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.rot);
      ctx.fillStyle = r.hp < r.size ? '#7d6a55' : '#6e604f'; ctx.beginPath();
      r.pts.forEach(function (p, i) { var a = i / r.pts.length * Math.PI * 2; i ? ctx.lineTo(Math.cos(a) * r.r * p, Math.sin(a) * r.r * p) : ctx.moveTo(Math.cos(a) * r.r * p, Math.sin(a) * r.r * p); });
      ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#8f7e68'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#5a4e40'; ctx.beginPath(); ctx.arc(r.r * 0.25, -r.r * 0.2, r.r * 0.22, 0, 7); ctx.fill();
      ctx.restore();
    });
    bits.forEach(function (b) { ctx.globalAlpha = Math.max(0, b.life); ctx.fillStyle = b.c; ctx.fillRect(b.x - 1.5, b.y - 1.5, 3, 3); }); ctx.globalAlpha = 1;
    if (flash > 0) { ctx.fillStyle = 'rgba(224,115,74,' + flash + ')'; ctx.fillRect(0, 0, W, H); flash -= dt; }
    if (waveBanner > 0 && state !== 'menu') { ctx.globalAlpha = Math.min(1, waveBanner); ctx.fillStyle = '#e8eaed'; ctx.font = '700 30px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Wave ' + wave, CX, 90); ctx.globalAlpha = 1; }
  }

  var last = 0;
  function frame(t) {
    var dt = Math.min(0.033, (t - last) / 1000 || 0); last = t;
    if (BN.paused) dt = 0;
    if ((state === 'play' || state === 'demo' || state === 'over') && dt) { if (state !== 'over') update(dt); }
    bits = (bits || []).filter(function (b) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; return b.life > 0; });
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
  if (BN.touch) document.getElementById('help').textContent = 'Touch and hold where you want to shoot.';

  BN.ready(function () {
    best = BN.load('best', 0);
    document.getElementById('best').textContent = best ? 'High score: ' + best.toLocaleString('en-US') : '';
    reset(); state = 'demo'; hp = 99;
    if (BN.params.get('autoplay')) document.getElementById('menu').hidden = true; else BN.focus(document.getElementById('go'));
    BN.loaded();
    requestAnimationFrame(frame);
  });
})();
