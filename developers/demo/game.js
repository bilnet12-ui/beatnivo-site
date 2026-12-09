/*
 * Note Drop: the Beatnivo SDK demo game (MIT).
 * Catch the falling notes, dodge the coral ones. The main SDK v2 calls are used and numbered, so this file
 * doubles as a working example. Search for "BN." to see them.
 */
(function () {
  'use strict';
  var BN = window.BN;
  /* Only needed until SDK v2 is live on every page: makes v2 calls safe on a v1 SDK. */
  ['loadingProgress', 'levelStart', 'levelComplete', 'happyTime'].forEach(function (k) { if (!BN[k]) BN[k] = function () {}; });
  if (!BN.commercialBreak) BN.commercialBreak = function (done) { setTimeout(function () { done(false); }, 0); };

  var W = 960, H = 540;
  var canvas = document.getElementById('game');
  var stage = BN.stage(canvas, W, H);          /* fixed 960x540 world, letterboxed to any screen */
  var ctx = stage.ctx;

  var COLORS = { blue: '#2459F5', sun: '#FFCA42', mint: '#38D9C5', coral: '#FF795F', cloud: '#F5F7FF', night: '#101D3D' };
  var state = 'title';   /* title | play | over | break */
  var best = 0, score = 0, lives = 3, level = 1, caught = 0;
  var player = { x: W / 2, w: 120 };
  var notes = [], sparks = [], spawnIn = 0, t = 0, pointerX = null, newBest = false;

  /* 1. Loading: report progress while assets "load", then tell the platform the game is ready. */
  var steps = 0;
  var fakeLoad = setInterval(function () {
    steps++;
    BN.loadingProgress(steps / 5);
    if (steps >= 5) { clearInterval(fakeLoad); boot(); }
  }, 80);

  function boot() {
    /* 2. Saved data and the mute setting arrive before BN.ready fires. */
    BN.ready(function () {
      best = BN.load('best', 0);
      BN.loaded();
      requestAnimationFrame(frame);
    });
  }

  function startRound() {
    score = 0; lives = 3; level = 1; caught = 0; notes = []; sparks = []; spawnIn = 0; newBest = false;
    state = 'play';
    BN.gameplayStart();                         /* 3. A round starts */
    BN.levelStart(level);
  }

  function endRound() {
    state = 'over';
    BN.gameplayStop();                          /* 4. ...and ends */
    BN.score(score, 'Score', true);             /* the platform keeps the best run */
    if (score > best) {
      best = score; newBest = true;
      BN.save('best', best);                    /* 5. Saved progress */
      BN.happyTime();                           /* a highlight moment */
    }
    BN.audio.tone(220, 0.35, 'sawtooth', 0.3, 90);
  }

  function playAgain() {
    /* 6. Ad breaks only between rounds. The callback always runs, at once while ads are off. */
    state = 'break';
    BN.commercialBreak(function () { startRound(); });
  }

  /* ---------- input: keyboard, mouse and touch ---------- */
  function press() {
    BN.audio.ctx();                             /* audio may only start after a user gesture */
    if (state === 'title') startRound();
    else if (state === 'over') playAgain();
  }
  canvas.addEventListener('pointerdown', function (e) { pointerX = stage.toLocal(e.clientX, e.clientY).x; press(); });
  canvas.addEventListener('pointermove', function (e) { if (e.pointerType !== 'mouse' || e.buttons || state === 'play') pointerX = stage.toLocal(e.clientX, e.clientY).x; });
  window.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') pointerX = null; });

  /* 7. Platform pause (tab hidden, ad playing): stop the clock. */
  BN.onPause(function (p) { if (!p) last = performance.now(); });

  /* ---------- game loop ---------- */
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!BN.paused) update(dt);
    draw();
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  function update(dt) {
    t += dt;
    if ((BN.hit('Space') || BN.hit('Enter')) && state !== 'play') press();
    if (state !== 'play') { updateSparks(dt); return; }

    var speed = 620;
    if (BN.anyKey(['ArrowLeft', 'KeyA'])) { player.x -= speed * dt; pointerX = null; }
    if (BN.anyKey(['ArrowRight', 'KeyD'])) { player.x += speed * dt; pointerX = null; }
    if (pointerX != null) player.x += (pointerX - player.x) * Math.min(1, dt * 14);
    player.x = Math.max(player.w / 2, Math.min(W - player.w / 2, player.x));

    spawnIn -= dt;
    if (spawnIn <= 0) {
      var r = Math.random(), kind = r < 0.18 + level * 0.02 ? 'bad' : r < 0.32 ? 'gold' : 'note';
      notes.push({ x: 40 + Math.random() * (W - 80), y: -30, vy: 150 + level * 34 + Math.random() * 60, kind: kind, rot: Math.random() * 6 });
      spawnIn = Math.max(0.28, 0.9 - level * 0.07);
    }

    for (var i = notes.length - 1; i >= 0; i--) {
      var n = notes[i];
      n.y += n.vy * dt; n.rot += dt * 2;
      var hit = n.y > H - 70 && n.y < H - 30 && Math.abs(n.x - player.x) < player.w / 2 + 14;
      if (hit) {
        notes.splice(i, 1);
        if (n.kind === 'bad') { lives--; burst(n.x, n.y, COLORS.coral); BN.audio.noise(0.25, 0.35); if (lives <= 0) { endRound(); return; } }
        else {
          var pts = n.kind === 'gold' ? 3 : 1;
          score += pts; caught++;
          burst(n.x, n.y, n.kind === 'gold' ? COLORS.sun : COLORS.mint);
          BN.audio.tone(n.kind === 'gold' ? 880 : 660, 0.12, 'triangle', 0.35);
          if (caught % 12 === 0) {
            BN.levelComplete(level);           /* 8. Level events, for anonymous statistics */
            level++;
            BN.levelStart(level);
            BN.audio.tone(523, 0.3, 'square', 0.25, 1046);
          }
        }
      } else if (n.y > H + 30) {
        notes.splice(i, 1);
        if (n.kind !== 'bad') { lives--; BN.audio.tone(160, 0.2, 'square', 0.25); if (lives <= 0) { endRound(); return; } }
      }
    }
    updateSparks(dt);
  }

  function burst(x, y, c) { for (var i = 0; i < 12; i++) { var a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 180; sparks.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6, c: c }); } }
  function updateSparks(dt) { for (var i = sparks.length - 1; i >= 0; i--) { var p = sparks[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 400 * dt; p.life -= dt; if (p.life <= 0) sparks.splice(i, 1); } }

  /* ---------- drawing ---------- */
  function tri(x, y, s, rot, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(rot) * 0.35);
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-s * 0.7, -s); ctx.lineTo(s, 0); ctx.lineTo(-s * 0.7, s); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function text(str, x, y, size, color, weight) {
    ctx.fillStyle = color; ctx.font = (weight || 700) + ' ' + size + 'px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(str, x, y);
  }

  function draw() {
    ctx.fillStyle = COLORS.night; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (var gx = 0; gx < W; gx += 48) ctx.fillRect(gx, 0, 1, H);

    notes.forEach(function (n) { tri(n.x, n.y, n.kind === 'gold' ? 20 : 16, n.rot, n.kind === 'bad' ? COLORS.coral : n.kind === 'gold' ? COLORS.sun : COLORS.mint); });
    sparks.forEach(function (p) { ctx.globalAlpha = Math.max(0, p.life / 0.6); ctx.fillStyle = p.c; ctx.fillRect(p.x - 3, p.y - 3, 6, 6); });
    ctx.globalAlpha = 1;

    ctx.fillStyle = COLORS.blue; roundRect(player.x - player.w / 2, H - 48, player.w, 18, 9); ctx.fill();
    ctx.fillStyle = COLORS.cloud; roundRect(player.x - player.w / 2 + 10, H - 44, player.w - 20, 4, 2); ctx.fill();

    ctx.textAlign = 'left'; ctx.fillStyle = COLORS.cloud; ctx.font = '700 22px Inter, system-ui, sans-serif';
    ctx.fillText('Score ' + score, 24, 40);
    ctx.fillStyle = '#aab7da'; ctx.font = '600 16px Inter, system-ui, sans-serif';
    ctx.fillText('Level ' + level + '   Best ' + best, 24, 66);
    for (var l = 0; l < 3; l++) tri(W - 40 - l * 34, 34, 10, 0, l < lives ? COLORS.sun : 'rgba(255,255,255,0.15)');

    if (state === 'title') overlay('Note Drop', 'Catch mint and yellow notes. Dodge the coral ones.', 'Press Space or tap to play');
    else if (state === 'over') overlay(newBest ? 'New best: ' + score : 'Score: ' + score, 'Best ' + best, 'Press Space or tap to play again');
    if (BN.paused) overlay('Paused', '', '');
  }
  function overlay(title, sub, hint) {
    ctx.fillStyle = 'rgba(16,29,61,0.78)'; ctx.fillRect(0, 0, W, H);
    tri(W / 2, H / 2 - 120, 34, 0, COLORS.sun);
    text(title, W / 2, H / 2 - 30, 52, COLORS.cloud, 800);
    if (sub) text(sub, W / 2, H / 2 + 14, 20, '#aab7da', 500);
    if (hint) text(hint, W / 2, H / 2 + 74, 18, COLORS.sun, 700);
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
})();
