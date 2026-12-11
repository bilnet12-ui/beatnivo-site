/* Ember & Ripple: learn by playing.
   Keycaps float above each hero until they have moved and jumped, and small signs in the chamber
   point at each new thing (lava, plates, levers, vents...) the first time it shows up.
   A sign goes away as soon as the players have used it, so nobody has to read a manual. */
(function (root) {
  'use strict';
  var C = root.ERCore, T = C.T, LEVELS = C.LEVELS;
  var EMBER = '#ff8a3d', RIPPLE = '#56b8ff', BRASS = '#ffcf5a';

  // the first chamber in which each mechanic appears
  function has(L, ch) { return L.map.some(function (r) { return r.indexOf(ch) >= 0; }); }
  function hasObj(L, t) { return L.obj.some(function (o) { return o.t === t && !o.stub; }); }
  var TESTS = {
    lava: function (L) { return has(L, 'L'); }, water: function (L) { return has(L, 'W'); },
    plate: function (L) { return hasObj(L, 'plate'); }, lever: function (L) { return hasObj(L, 'lever'); },
    lift: function (L) { return hasObj(L, 'lift'); }, plat: function (L) { return hasObj(L, 'plat'); },
    box: function (L) { return has(L, 'B'); }, ledge: function (L) { return has(L, '='); },
    frost: function (L) { return has(L, 'I'); }, cinder: function (L) { return has(L, 'K'); },
    fan: function (L) { return hasObj(L, 'fan'); }, crumble: function (L) { return has(L, 'C'); },
    saw: function (L) { return hasObj(L, 'saw'); }, spike: function (L) { return has(L, '^'); }
  };
  var FIRST = {};
  Object.keys(TESTS).forEach(function (k) { for (var i = 0; i < LEVELS.length; i++) if (TESTS[k](LEVELS[i])) { FIRST[k] = i; break; } });

  var store = null, tips = [], forced = false, hero = [];

  function tilesOf(w, ch) {
    var out = [];
    w.L.map.forEach(function (r, y) { for (var x = 0; x < r.length; x++) if (r[x] === ch) out.push({ x: x, y: y }); });
    return out;
  }
  // first run of a tile type nearest the heroes' start, as a pixel point above its middle
  function poolNear(w, ch) {
    var ts = tilesOf(w, ch); if (!ts.length) return null;
    var a = w.players[0], b = w.players[1], sx = (a.x + b.x) / 2, sy = (a.y + b.y) / 2, best = null, bd = 1e9;
    ts.forEach(function (t) { var d = Math.hypot(t.x * T - sx, t.y * T - sy); if (d < bd) { bd = d; best = t; } });
    var x0 = best.x, x1 = best.x;
    while (w.L.map[best.y][x0 - 1] === ch) x0--;
    while (w.L.map[best.y][x1 + 1] === ch) x1++;
    return { x: (x0 + x1 + 1) / 2 * T, y: best.y * T, x0: x0 * T, x1: (x1 + 1) * T };
  }
  function near(w, x, y, r) { return w.players.some(function (p) { return Math.hypot(p.x + p.w / 2 - x, p.y + p.h / 2 - y) < r; }); }

  function tip(o) { o.a = 0; o.seen = 0; o.done = false; tips.push(o); }

  function start(w, idx, opts) {
    store = opts.store; forced = !!opts.forced; tips = [];
    store.move = store.move || [false, false]; store.jump = store.jump || [false, false];
    if (forced) { store.move = [false, false]; store.jump = [false, false]; }
    hero = w.players.map(function (p) { return { x0: p.x, y0: p.y, a: 0 }; });
    var first = function (k) { return FIRST[k] === idx && (forced || !(store.tips || {})[k]); };
    var p;
    if (first('lava') && (p = poolNear(w, 'L'))) tip({ k: 'lava', x: p.x, y: p.y - 8, col: EMBER, text: 'Only Ember', icon: 'fire',
      test: function (w) { var e = w.players[0]; return e.x > p.x1; }, seenMax: 9 });
    if (first('water') && (p = poolNear(w, 'W'))) tip({ k: 'water', x: p.x, y: p.y - 8, col: RIPPLE, text: 'Only Ripple', icon: 'drop',
      test: function (w) { var r = w.players[1]; return r.x > p.x1; }, seenMax: 9 });
    if (first('plate')) { var pl = w.plates[0]; tip({ k: 'plate', x: pl.x + pl.w / 2, y: pl.y - 10, col: BRASS, text: 'Stand here', icon: 'down',
      test: function (w) { return w.plates.some(function (q) { return q.on; }); } }); }
    if (first('lever')) { var lv = w.levers[0], on0 = lv.on; tip({ k: 'lever', x: lv.x + T / 2, y: lv.y - 6, col: BRASS, text: 'Walk into it', icon: 'down',
      test: function () { return lv.on !== on0; } }); }
    if (first('lift')) { var lf = w.movers.filter(function (m) { return m.kind === 'lift'; })[0];
      if (lf) tip({ k: 'lift', x: lf.x + lf.w / 2, y: lf.y - 8, col: BRASS, text: 'Rides while its plate is held', icon: 'up',
        test: function () { return lf.p > 0.3; } }); }
    if (first('plat')) { var pt = w.movers.filter(function (m) { return m.kind === 'plat'; })[0];
      if (pt) tip({ k: 'plat', follow: pt, col: BRASS, text: 'Hop on', icon: 'down', seenMax: 5 }); }
    if (first('box')) { var bx = w.boxes[0], bx0 = bx.x; tip({ k: 'box', follow: bx, col: BRASS, text: 'Push', icon: 'side',
      test: function () { return Math.abs(bx.x - bx0) > 20; } }); }
    if (first('ledge') && (p = poolNear(w, '='))) tip({ k: 'ledge', x: p.x, y: p.y - 6, col: BRASS, text: 'Jump up through', icon: 'up', seenMax: 5 });
    if (first('frost') && (p = poolNear(w, 'I'))) tip({ k: 'frost', x: p.x, y: p.y - 8, col: EMBER, text: 'Ember melts frost', icon: 'fire', seenMax: 6 });
    if (first('cinder') && (p = poolNear(w, 'K'))) tip({ k: 'cinder', x: p.x, y: p.y - 8, col: RIPPLE, text: 'Ripple douses cinder', icon: 'drop', seenMax: 6 });
    if (first('fan')) { var fn = w.fans[0]; tip({ k: 'fan', x: fn.x + fn.w / 2, y: fn.base - T * 1.2, col: BRASS, text: 'Step in', icon: 'up',
      test: function (w) { return w.players.some(function (q) { return q.x + q.w > fn.x && q.x < fn.x + fn.w && q.y < fn.base - T * 2.5; }); } }); }
    if (first('crumble') && (p = poolNear(w, 'C'))) tip({ k: 'crumble', x: p.x, y: p.y - 8, col: BRASS, text: 'Crumbles, keep moving', icon: 'down', seenMax: 5 });
    if (first('saw')) { var sw = w.saws[0]; tip({ k: 'saw', follow: sw, dy: -sw.r - 10, col: '#ff6f8a', text: 'Hurts you both', icon: 'warn', seenMax: 5 }); }
    if (first('spike') && (p = poolNear(w, '^'))) tip({ k: 'spike', x: p.x, y: p.y - 4, col: '#ff6f8a', text: 'Jump over', icon: 'warn', seenMax: 5 });
    // doors: in the very first chamber, or when the tutorial is replayed
    if (idx === 0 && (forced || !store.won)) w.doors.forEach(function (d) {
      tip({ k: 'door' + d.el, x: d.x + d.w / 2, y: d.y - 8, col: d.el ? RIPPLE : EMBER, text: d.el ? 'Ripple’s door' : 'Ember’s door', icon: 'down',
        test: function (w) { return w.players[d.el].inDoor; }, keep: true });
    });
  }

  function update(w, dt, inp) {
    if (!store) return;
    // learn the keys by using them
    w.players.forEach(function (p, i) {
      var h = hero[i]; if (!h) return;
      if (!store.move[i] && Math.abs(p.x - h.x0) > T * 2.5) store.move[i] = true;
      if (!store.jump[i] && store.move[i] && p.y < h.y0 - T * 1.2) store.jump[i] = true;
      if (!store.move[i] && inp && inp[i] && inp[i].j && p.y < h.y0 - T) store.jump[i] = true;
      var want = !(store.move[i] && store.jump[i]) && !w.dead ? 1 : 0;
      h.a += (want - h.a) * Math.min(1, dt * 6);
    });
    tips.forEach(function (t) {
      if (!t.done) {
        var tx = t.follow ? t.follow.x + (t.follow.w || 0) / 2 : t.x, ty = t.follow ? t.follow.y : t.y;
        if (near(w, tx, ty, T * 7)) t.seen += dt;
        if ((t.test && t.test(w)) || (t.seenMax && t.seen > t.seenMax)) {
          if (!t.keep) { t.done = true; store.tips = store.tips || {}; store.tips[t.k] = true; }
          else t.held = true;
        } else t.held = false;
      }
      var want = t.done || t.held ? 0 : 1;
      t.a += (want - t.a) * Math.min(1, dt * 5);
    });
  }

  /* ---------------- drawing (world space) ---------------- */
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function key(ctx, x, y, label, col, press) {
    var w = Math.max(22, ctx.measureText(label).width + 12), h = 22, dy = press ? 2 : 0;
    ctx.fillStyle = 'rgba(0,0,0,.45)'; rr(ctx, x, y + 3, w, h, 5); ctx.fill();
    ctx.fillStyle = '#f3efe6'; rr(ctx, x, y + dy, w, h, 5); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 2; rr(ctx, x, y + dy, w, h, 5); ctx.stroke();
    ctx.fillStyle = '#191521'; ctx.fillText(label, x + w / 2, y + dy + h / 2 + 1);
    return w;
  }
  function keysRow(ctx, cx, y, labels, col, t) {
    ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var widths = labels.map(function (l) { return Math.max(22, ctx.measureText(l).width + 12); });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + (labels.length - 1) * 4, x = cx - total / 2;
    labels.forEach(function (l, i) { key(ctx, x, y, l, col, Math.sin(t * 5 + i * 1.7) > 0.6); x += widths[i] + 4; });
  }
  function icon(ctx, kind, x, y, col) {
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    if (kind === 'fire') { ctx.moveTo(x, y - 6); ctx.quadraticCurveTo(x + 6, y, x + 3, y + 5); ctx.quadraticCurveTo(x, y + 7, x - 3, y + 5); ctx.quadraticCurveTo(x - 6, y, x, y - 6); ctx.fill(); }
    else if (kind === 'drop') { ctx.moveTo(x, y - 6); ctx.quadraticCurveTo(x + 6, y + 2, x, y + 6); ctx.quadraticCurveTo(x - 6, y + 2, x, y - 6); ctx.fill(); }
    else if (kind === 'warn') { ctx.moveTo(x, y - 6); ctx.lineTo(x + 6, y + 5); ctx.lineTo(x - 6, y + 5); ctx.closePath(); ctx.stroke(); }
    else if (kind === 'up') { ctx.moveTo(x - 5, y + 2); ctx.lineTo(x, y - 4); ctx.lineTo(x + 5, y + 2); ctx.stroke(); }
    else if (kind === 'side') { ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y); ctx.moveTo(x + 2, y - 4); ctx.lineTo(x + 6, y); ctx.lineTo(x + 2, y + 4); ctx.stroke(); }
    else { ctx.moveTo(x - 5, y - 2); ctx.lineTo(x, y + 4); ctx.lineTo(x + 5, y - 2); ctx.stroke(); }
  }
  function sign(ctx, x, y, text, col, ic, a, t) {
    ctx.save(); ctx.globalAlpha = a;
    ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    var bob = Math.sin(t * 3) * 3, tw = ctx.measureText(text).width, w = tw + 40, h = 28, bx = x - w / 2, by = y - h - 12 + bob;
    ctx.fillStyle = 'rgba(14,11,24,.88)'; rr(ctx, bx, by, w, h, 8); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 1.5; rr(ctx, bx, by, w, h, 8); ctx.stroke();
    // pointer
    ctx.fillStyle = 'rgba(14,11,24,.88)'; ctx.beginPath(); ctx.moveTo(x - 6, by + h); ctx.lineTo(x, by + h + 7); ctx.lineTo(x + 6, by + h); ctx.fill();
    ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(x - 6, by + h); ctx.lineTo(x, by + h + 7); ctx.lineTo(x + 6, by + h); ctx.stroke();
    icon(ctx, ic, bx + 15, by + h / 2, col);
    ctx.fillStyle = '#f3efe6'; ctx.fillText(text, bx + 28, by + h / 2 + 1);
    ctx.restore();
  }

  function draw(ctx, w, t) {
    if (!store) return;
    tips.forEach(function (tp) {
      if (tp.a < 0.02) return;
      var x = tp.follow ? tp.follow.x + (tp.follow.w || 0) / 2 : tp.x, y = tp.follow ? tp.follow.y + (tp.dy || -6) : tp.y;
      sign(ctx, x, y, tp.text, tp.col, tp.icon, tp.a, t);
    });
    w.players.forEach(function (p, i) {
      var h = hero[i]; if (!h || h.a < 0.02 || (w.dead && w.dead.who === p.el)) return;
      var cx = p.x + p.w / 2, y = p.y - 44 + Math.sin(t * 3 + i) * 2, col = i ? RIPPLE : EMBER;
      ctx.save(); ctx.globalAlpha = h.a;
      var labels = !store.move[i] ? (i ? ['←', '→'] : ['A', 'D']) : (i ? ['↑'] : ['W']);
      keysRow(ctx, cx, y, labels, col, t);
      ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#f3efe6';
      ctx.fillText(!store.move[i] ? 'move' : 'jump', cx, y - 10);
      ctx.restore();
    });
  }

  root.ERCoach = { start: start, update: update, draw: draw, FIRST: FIRST };
})(typeof window !== 'undefined' ? window : globalThis);
