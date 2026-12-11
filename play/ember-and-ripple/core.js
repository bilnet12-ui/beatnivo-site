/* Ember & Ripple, a Beatnivo Original.
   Core rules: levels, physics and puzzle logic. No DOM, so the level checker can run it in Node. */
(function (root) {
  'use strict';
  var T = 32;
  var P = {
    g: 2200, jump: 735, run: 235, accG: 2800, accA: 2000, fric: 3400, maxFall: 950,
    coyote: 0.1, buffer: 0.13, cutG: 1.9, pw: 22, ph: 30, fan: 3900, fanMax: 470,
    melt: 0.15, crumble: 0.45, crumbleBack: 3.5
  };

  /* ---------------- level building helpers ---------------- */
  function grid(w, h) {
    var rows = [];
    for (var y = 0; y < h; y++) {
      var r = [];
      for (var x = 0; x < w; x++) r.push(x === 0 || y === 0 || x === w - 1 || y === h - 1 ? '#' : '.');
      rows.push(r);
    }
    return {
      w: w, h: h, rows: rows,
      f: function (x0, y0, x1, y1, c) { for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) rows[y][x] = c || '#'; return this; },
      p: function (x, y, c) { rows[y][x] = c; return this; }
    };
  }
  var LEVELS = [];
  function def(meta, build) {
    var g = grid(meta.w || 40, meta.h || 23);
    var obj = build(g) || [];
    LEVELS.push({ name: meta.name, hint: meta.hint, par: meta.par, wing: meta.wing, map: g.rows.map(function (r) { return r.join(''); }), obj: obj });
  }
  // object shorthands (tile units)
  function plate(x, y, ch) { return { t: 'plate', x: x, y: y, ch: ch }; }
  function lever(x, y, ch, on) { return { t: 'lever', x: x, y: y, ch: ch, on: !!on }; }
  function gate(x, y, w, h, dx, dy, ch, o) { return Object.assign({ t: 'gate', x: x, y: y, w: w, h: h, dx: dx, dy: dy, ch: ch, speed: 5 }, o || {}); }
  function lift(x, y, w, dx, dy, ch, o) { return Object.assign({ t: 'lift', x: x, y: y, w: w, h: 1, dx: dx, dy: dy, ch: ch, speed: 3.2 }, o || {}); }
  function plat(x, y, w, dx, dy, speed, o) { return Object.assign({ t: 'plat', x: x, y: y, w: w, h: 0.5, dx: dx, dy: dy, ch: null, speed: speed || 2.5 }, o || {}); }
  function fan(x, y, w, h, ch, o) { return Object.assign({ t: 'fan', x: x, y: y, w: w, h: h, ch: ch || null }, o || {}); }
  function saw(x, y, dx, dy, speed, o) { return Object.assign({ t: 'saw', x: x, y: y, dx: dx, dy: dy, speed: speed || 2.5, r: 0.62 }, o || {}); }

  /* Legend: # stone, L lava, W water, = one-way ledge, ^ spikes, C crumbling stone,
     I frost (Ember melts it), K cinder (Ripple douses it), B crate,
     E/R spawn of Ember/Ripple, e/r gems, D/F doors of Ember/Ripple (bottom tile). */

  // ---------------- Wing 1: Brass Halls ----------------
  def({ name: 'First Light', wing: 0, par: 35, hint: 'Ember wades through lava, Ripple through water. Bring both of you to your doors.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(9, 21, 11, 21, 'L'); g.f(15, 21, 17, 21, 'W');
    g.p(2, 20, 'E'); g.p(4, 20, 'R'); g.p(10, 18, 'e'); g.p(16, 18, 'r');
    g.f(22, 19, 25, 20); g.f(28, 17, 38, 20); g.f(33, 14, 38, 16);
    g.f(4, 13, 29, 13); g.f(12, 13, 14, 13, 'L'); g.f(19, 13, 21, 13, 'W'); g.p(13, 10, 'e'); g.p(20, 10, 'r');
    g.f(4, 10, 7, 12);
    g.f(9, 7, 38, 7); g.f(14, 7, 15, 7, 'W'); g.f(19, 7, 20, 7, 'L'); g.p(19, 4, 'e'); g.p(14, 4, 'r');
    g.p(32, 6, 'D'); g.p(35, 6, 'F');
  });

  def({ name: 'Separate Ways', wing: 0, par: 40, hint: 'The fire path and the water path split here. Meet again at the top.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(4, 21, 15, 21, 'L'); g.f(24, 21, 35, 21, 'W');
    g.f(19, 9, 20, 20);
    g.p(17, 20, 'E'); g.p(22, 20, 'R');
    g.f(1, 18, 3, 20); g.f(5, 15, 10, 15); g.f(12, 12, 17, 12); g.f(13, 12, 16, 12, 'L'); g.f(5, 9, 10, 9); g.f(6, 9, 9, 9, 'L');
    g.f(36, 18, 38, 20); g.f(29, 15, 34, 15); g.f(22, 12, 27, 12); g.f(23, 12, 26, 12, 'W'); g.f(29, 9, 34, 9); g.f(30, 9, 33, 9, 'W');
    g.f(12, 6, 27, 6);
    g.p(9, 18, 'e'); g.p(14, 9, 'e'); g.p(7, 6, 'e');
    g.p(30, 18, 'r'); g.p(25, 9, 'r'); g.p(32, 6, 'r');
    g.p(15, 5, 'D'); g.p(24, 5, 'F');
  });

  def({ name: 'Pressure Plates', wing: 0, par: 55, hint: 'Stand on a plate to hold its gate open. Take turns to get both of you through.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(1, 14, 33, 17); g.f(34, 14, 35, 14);
    g.p(2, 20, 'E'); g.p(4, 20, 'R');
    g.f(36, 18, 38, 20); g.f(37, 15, 38, 17);
    g.f(5, 8, 38, 8); g.f(17, 9, 30, 10); g.f(13, 14, 15, 14, 'L');
    g.f(1, 11, 3, 13);
    g.p(9, 18, 'r'); g.p(27, 18, 'e'); g.p(14, 11, 'e'); g.p(31, 12, 'r');
    g.p(20, 7, 'e'); g.p(24, 7, 'r');
    g.p(34, 7, 'D'); g.p(37, 7, 'F');
    return [plate(13, 20, 'a'), plate(21, 20, 'a'), gate(17, 18, 1, 3, 0, -3, 'a'),
      plate(26, 13, 'b'), plate(10, 13, 'b'), gate(22, 11, 1, 3, 0, -3, 'b')];
  });

  def({ name: 'Lever Works', wing: 0, par: 60, hint: 'Walk into a lever to flip it. Levers stay where you leave them.' }, function (g) {
    g.f(1, 21, 29, 21); g.f(33, 21, 38, 21); g.f(16, 21, 19, 21, 'L'); g.f(22, 21, 25, 21, 'W');
    g.p(5, 20, 'E'); g.p(7, 20, 'R');
    g.f(1, 18, 3, 20); g.f(5, 15, 7, 15); g.f(1, 12, 3, 12); g.f(5, 9, 9, 9);
    g.f(10, 8, 29, 8); g.f(10, 1, 10, 4); g.f(33, 8, 38, 8);
    g.f(19, 8, 21, 8, 'W');
    g.p(17, 18, 'e'); g.p(23, 18, 'r'); g.p(7, 7, 'e'); g.p(36, 6, 'r'); g.p(26, 6, 'e'); g.p(20, 5, 'r');
    g.p(13, 7, 'D'); g.p(16, 7, 'F');
    return [lever(12, 20, 'a'), lift(30, 21, 3, 0, -13, 'a'), lever(25, 7, 'b'), gate(10, 5, 1, 3, 0, -3, 'b')];
  });

  def({ name: 'Going Up', wing: 0, par: 70, hint: 'Lifts ride while someone holds their plate. Pass the favour back and forth.' }, function (g) {
    g.f(1, 21, 17, 21); g.f(21, 21, 38, 21); g.f(12, 21, 14, 21, '.');
    g.f(21, 13, 34, 13); g.f(38, 13, 38, 13);
    g.f(1, 6, 11, 6); g.f(15, 6, 34, 6); g.f(38, 6, 38, 6);
    g.f(5, 21, 7, 21, 'L'); g.f(26, 21, 29, 21, 'W'); g.f(25, 13, 27, 13, 'W'); g.f(28, 6, 30, 6, 'L');
    g.p(2, 20, 'E'); g.p(4, 20, 'R');
    g.p(6, 18, 'e'); g.p(27, 18, 'r'); g.p(26, 10, 'r'); g.p(29, 3, 'e'); g.p(4, 4, 'e'); g.p(37, 10, 'r');
    g.p(20, 5, 'D'); g.p(23, 5, 'F');
    return [plate(9, 20, 'a'), lift(18, 21, 3, 0, -8, 'a'),
      plate(31, 12, 'b'), lift(12, 21, 3, 0, -15, 'b', { speed: 4 }),
      plate(7, 5, 'c'), lift(35, 13, 3, 0, -7, 'c')];
  });

  // ---------------- Wing 2: Steam Works ----------------
  def({ name: 'Cog Bridges', wing: 1, par: 55, hint: 'Ride the moving platforms over the spikes. Timing beats speed.' }, function (g) {
    g.f(1, 17, 8, 21); g.f(30, 17, 38, 21); g.f(9, 21, 29, 21); g.f(9, 20, 29, 20, '^');
    g.f(36, 14, 38, 16);
    g.f(1, 6, 32, 6); g.f(9, 6, 12, 6, '.'); g.f(15, 6, 17, 6, 'W'); g.f(21, 6, 23, 6, 'L');
    g.p(2, 16, 'E'); g.p(4, 16, 'R');
    g.p(15, 16, 'e'); g.p(22, 16, 'r'); g.p(16, 3, 'r'); g.p(22, 3, 'e'); g.p(37, 12, 'e'); g.p(10, 3, 'r');
    g.p(3, 5, 'D'); g.p(6, 5, 'F');
    return [plat(9, 17, 3, 18, 0, 2.6), plat(33, 14, 3, 0, -8, 2.2), plat(9, 6, 2, 2, 0, 1.4)];
  });

  def({ name: 'Crate Works', wing: 1, par: 75, hint: 'Push crates onto plates to keep gates open, or climb them to reach high ledges.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(20, 9, 20, 17); g.f(1, 8, 27, 8);
    g.f(27, 17, 38, 20);
    g.f(35, 14, 38, 16); g.f(30, 11, 33, 11);
    g.f(10, 1, 10, 4);
    g.f(13, 21, 15, 21, 'W'); g.f(32, 17, 33, 17, 'L');
    g.p(2, 20, 'E'); g.p(4, 20, 'R'); g.p(7, 20, 'B'); g.p(23, 20, 'B'); g.p(22, 7, 'B');
    g.p(14, 18, 'r'); g.p(32, 14, 'e'); g.p(36, 12, 'r'); g.p(24, 18, 'e'); g.p(14, 6, 'e'); g.p(31, 8, 'r');
    g.p(4, 7, 'D'); g.p(7, 7, 'F');
    return [plate(17, 20, 'a'), gate(20, 18, 1, 3, 0, -3, 'a'), plate(16, 7, 'b'), gate(10, 5, 1, 3, 0, -3, 'b')];
  });

  def({ name: 'Catwalks', wing: 1, par: 70, hint: 'Thin catwalks can be jumped through from below. Each of you holds the other\'s lift lever.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(19, 5, 20, 20);
    g.f(3, 21, 6, 21, 'L'); g.f(12, 21, 15, 21, 'L'); g.f(33, 21, 36, 21, 'W'); g.f(24, 21, 27, 21, 'W');
    g.p(9, 20, '^'); g.p(10, 20, '^'); g.p(29, 20, '^'); g.p(30, 20, '^');
    g.f(2, 18, 8, 18, '='); g.f(10, 15, 16, 15, '='); g.f(2, 12, 8, 12, '='); g.f(3, 7, 9, 7, '=');
    g.f(31, 18, 37, 18, '='); g.f(23, 15, 29, 15, '='); g.f(31, 12, 37, 12, '='); g.f(30, 7, 36, 7, '=');
    g.f(13, 4, 26, 4);
    g.p(2, 20, 'E'); g.p(37, 20, 'R');
    g.p(13, 13, 'e'); g.p(5, 19, 'e'); g.p(6, 5, 'e'); g.p(26, 13, 'r'); g.p(34, 19, 'r'); g.p(33, 5, 'r');
    g.p(16, 3, 'D'); g.p(23, 3, 'F');
    return [lever(5, 11, 'a'), lift(27, 12, 3, 0, -5, 'a'), lever(34, 11, 'b'), lift(10, 12, 3, 0, -5, 'b')];
  });

  def({ name: 'Frost and Cinder', wing: 1, par: 70, hint: 'Ember melts frost. Ripple puts out cinders. Careful: you can also melt the bridge your friend needs.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(1, 14, 26, 15); g.f(27, 14, 34, 14);
    g.f(12, 16, 12, 20, 'I');
    g.f(16, 21, 23, 21, 'W'); g.f(15, 18, 24, 18, 'K');
    g.f(35, 18, 38, 20); g.f(37, 15, 38, 17);
    g.f(18, 14, 23, 14, 'L'); g.f(17, 11, 24, 11, 'I');
    g.f(8, 11, 8, 13, 'K'); g.f(8, 9, 8, 10);
    g.f(1, 11, 3, 13); g.f(5, 8, 30, 8);
    g.p(2, 20, 'E'); g.p(4, 20, 'R');
    g.p(20, 20, 'r'); g.p(20, 16, 'e'); g.p(20, 13, 'e'); g.p(20, 9, 'r'); g.p(14, 6, 'e'); g.p(10, 6, 'r');
    g.p(25, 7, 'D'); g.p(28, 7, 'F');
  });

  def({ name: 'Steam Vents', wing: 1, par: 75, hint: 'Vents blow you upwards. Some only run while a plate or lever powers them.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(11, 21, 13, 21, 'W'); g.f(17, 21, 19, 21, 'L');
    g.f(8, 11, 14, 11); g.f(26, 9, 36, 9); g.f(18, 5, 33, 5); g.f(29, 9, 29, 9, 'L');
    g.p(2, 20, 'E'); g.p(4, 20, 'R');
    g.p(12, 18, 'r'); g.p(18, 18, 'e'); g.p(6, 13, 'e'); g.p(24, 12, 'r'); g.p(34, 5, 'r'); g.p(29, 7, 'e');
    g.p(21, 4, 'D'); g.p(24, 4, 'F');
    return [fan(6, 20, 2, 12), plate(12, 10, 'b'), fan(24, 20, 2, 14, 'b'), lever(32, 8, 'b'), fan(34, 8, 2, 6)];
  });

  // ---------------- Wing 3: Frost Vaults ----------------
  def({ name: 'Crumbling Halls', wing: 2, par: 70, hint: 'Cracked stone gives way under your feet, then slowly comes back.' }, function (g) {
    g.f(1, 15, 6, 21); g.f(7, 21, 30, 21); g.f(7, 20, 16, 20, '^'); g.f(20, 20, 30, 20, '^');
    g.f(7, 15, 16, 15, 'C'); g.f(17, 15, 19, 21); g.f(20, 15, 30, 15, 'C'); g.f(31, 15, 38, 21);
    g.f(35, 12, 38, 12); g.f(12, 9, 32, 9); g.f(26, 9, 30, 9, 'C'); g.f(14, 9, 19, 9, 'C');
    g.f(1, 9, 11, 9); g.f(11, 1, 11, 5);
    g.p(2, 14, 'E'); g.p(4, 14, 'R');
    g.p(11, 13, 'e'); g.p(25, 13, 'r'); g.p(28, 7, 'e'); g.p(16, 7, 'r'); g.p(36, 10, 'e'); g.p(22, 7, 'r');
    g.p(4, 8, 'D'); g.p(7, 8, 'F');
    return [plate(18, 14, 'a'), plate(9, 8, 'a'), gate(11, 6, 1, 3, 0, -3, 'a')];
  });

  def({ name: 'Sawmill', wing: 2, par: 75, hint: 'Saw blades hurt you both. Watch their rhythm before you run.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(34, 21, 36, 21, '.'); g.f(1, 9, 31, 9); g.f(20, 21, 22, 21, 'L'); g.f(26, 21, 28, 21, 'W');
    g.f(5, 9, 7, 9, 'W'); g.f(14, 9, 16, 9, 'L');
    g.p(2, 20, 'E'); g.p(4, 20, 'R');
    g.p(11, 18, 'e'); g.p(16, 18, 'r'); g.p(21, 18, 'e'); g.p(27, 18, 'r'); g.p(15, 6, 'e'); g.p(6, 6, 'r');
    g.p(2, 8, 'D'); g.p(4, 8, 'F');
    return [saw(11, 14, 0, 5, 2.6), saw(16, 19, 0, -5, 2.6), saw(24, 13, 0, 6, 3.2),
      plate(30, 20, 'a'), lift(34, 21, 3, 0, -12, 'a'), plate(28, 8, 'a'),
      saw(10, 8, 12, 0, 2.2)];
  });

  def({ name: 'Twin Locks', wing: 2, par: 80, hint: 'This gate needs both plates pressed at once. Crates make patient helpers.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(16, 15, 23, 16); g.f(16, 15, 16, 17); g.f(23, 15, 23, 17);
    g.f(8, 21, 12, 21, 'L'); g.f(27, 21, 31, 21, 'W');
    g.f(1, 17, 3, 20); g.f(36, 17, 38, 20);
    g.f(5, 14, 12, 14); g.f(27, 14, 34, 14);
    g.p(2, 16, 'E'); g.p(37, 16, 'R'); g.p(6, 20, 'B'); g.p(33, 20, 'B');
    g.p(10, 18, 'e'); g.p(29, 18, 'r'); g.p(8, 12, 'e'); g.p(31, 12, 'r'); g.p(21, 12, 'e'); g.p(18, 12, 'r');
    g.p(18, 20, 'D'); g.p(21, 20, 'F');
    return [plate(14, 20, 'c'), plate(25, 20, 'c'), gate(16, 18, 1, 3, 0, -3, 'c', { need: 'all' }), gate(23, 18, 1, 3, 0, -3, 'c', { need: 'all' })];
  });

  def({ name: 'Counterweight', wing: 2, par: 80, hint: 'When one lift goes up, the other comes down. Work out who rides first.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(8, 21, 10, 21, '.'); g.f(29, 21, 31, 21, '.');
    g.f(13, 21, 17, 21, 'L'); g.f(22, 21, 26, 21, 'W');
    g.f(1, 12, 7, 12); g.f(11, 12, 28, 12); g.f(32, 12, 38, 12);
    g.f(3, 12, 5, 12, 'L'); g.f(34, 12, 36, 12, 'W');
    g.f(12, 5, 17, 5); g.f(22, 5, 27, 5);
    g.p(19, 20, 'E'); g.p(20, 20, 'R');
    g.p(15, 18, 'e'); g.p(24, 18, 'r'); g.p(4, 9, 'e'); g.p(35, 9, 'r'); g.p(14, 2, 'e'); g.p(25, 2, 'r');
    g.p(14, 4, 'D'); g.p(25, 4, 'F');
    return [plate(4, 20, 'a'), lift(8, 21, 3, 0, -9, 'a'), lift(29, 12, 3, 0, 9, 'a'), plate(15, 11, 'a'),
      lever(24, 11, 'b'), fan(19, 11, 2, 9, 'b')];
  });

  def({ name: 'Vent Relay', wing: 2, par: 85, hint: 'Each lever powers your partner\'s vent. Ride the other vent to clear the way.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(4, 21, 7, 21, 'L'); g.f(32, 21, 35, 21, 'W');
    g.f(8, 18, 10, 20); g.f(29, 18, 31, 20);
    g.f(1, 15, 7, 15); g.f(32, 15, 38, 15);
    g.f(14, 10, 15, 10, 'K'); g.f(24, 10, 25, 10, 'I');
    g.f(16, 5, 23, 5);
    g.p(2, 20, 'E'); g.p(37, 20, 'R');
    g.p(5, 18, 'e'); g.p(34, 18, 'r'); g.p(5, 12, 'e'); g.p(34, 12, 'r'); g.p(24, 7, 'e'); g.p(15, 7, 'r');
    g.p(18, 4, 'D'); g.p(21, 4, 'F');
    return [lever(3, 14, 'a'), lever(36, 14, 'b'), fan(14, 20, 2, 18, 'a'), fan(24, 20, 2, 18, 'b')];
  });

  // ---------------- Wing 4: Spire Heart ----------------
  def({ name: 'Gauntlet', wing: 3, par: 85, hint: 'Platforms, saws and crumbling stone. Keep moving and watch each other.' }, function (g) {
    g.f(1, 17, 6, 21); g.f(7, 21, 38, 21); g.f(7, 20, 33, 20, '^');
    g.f(15, 17, 17, 17, 'C'); g.f(24, 17, 26, 17, 'C'); g.f(34, 17, 38, 20);
    g.f(36, 14, 38, 16);
    g.f(1, 10, 33, 10); g.f(26, 10, 28, 10, 'C'); g.f(18, 10, 20, 10, 'L'); g.f(12, 10, 14, 10, 'W');
    g.p(2, 16, 'E'); g.p(4, 16, 'R');
    g.p(16, 15, 'e'); g.p(25, 15, 'r'); g.p(19, 6, 'e'); g.p(13, 6, 'r'); g.p(37, 12, 'e'); g.p(31, 8, 'r');
    g.p(4, 9, 'D'); g.p(7, 9, 'F');
    return [plat(7, 17, 3, 5, 0, 2), plat(18, 17, 3, 3, 0, 2.2), plat(27, 17, 3, 4, 0, 2.4),
      saw(16, 13, 0, 2, 1.6), saw(25, 14, 0, -2, 1.6),
      plat(34, 14, 2, 0, -4, 1.8), saw(16, 9, 6, 0, 2.2)];
  });

  def({ name: 'Crate Lift', wing: 3, par: 90, hint: 'Some crates must travel. Bring one up the lift to hold the last gate.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(23, 21, 25, 21, '.');
    g.f(9, 21, 12, 21, 'W'); g.f(15, 21, 17, 21, 'L');
    g.f(1, 12, 22, 12); g.f(26, 12, 38, 12); g.f(33, 1, 33, 8);
    g.f(6, 12, 8, 12, 'L'); g.f(14, 12, 16, 12, 'W');
    g.p(2, 20, 'E'); g.p(4, 20, 'R'); g.p(20, 20, 'B');
    g.p(10, 18, 'r'); g.p(16, 18, 'e'); g.p(7, 9, 'e'); g.p(15, 9, 'r'); g.p(29, 9, 'e'); g.p(31, 9, 'r');
    g.p(35, 11, 'D'); g.p(37, 11, 'F');
    return [plate(6, 20, 'a'), lift(23, 21, 3, 0, -9, 'a'), plate(3, 11, 'a'),
      plate(30, 11, 'b'), gate(33, 9, 1, 3, 0, -3, 'b')];
  });

  def({ name: 'Fire and Ice Vault', wing: 3, par: 95, hint: 'Two fragile bridges and one vent. Cross in the right order and lift each other up.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(7, 21, 14, 21, 'W'); g.f(25, 21, 32, 21, 'L');
    g.f(6, 18, 15, 18, 'K'); g.f(24, 18, 33, 18, 'I');
    g.f(29, 12, 36, 12); g.f(27, 10, 28, 11); g.f(4, 8, 25, 8);
    g.f(9, 8, 11, 8, 'L'); g.f(18, 8, 20, 8, 'W');
    g.p(2, 20, 'E'); g.p(4, 20, 'R');
    g.p(10, 16, 'e'); g.p(29, 16, 'r'); g.p(20, 18, 'r'); g.p(37, 14, 'e'); g.p(10, 5, 'e'); g.p(19, 5, 'r');
    g.p(6, 7, 'D'); g.p(14, 7, 'F');
    return [plate(20, 20, 'a'), fan(37, 20, 2, 11, 'a'), plate(31, 11, 'a')];
  });

  def({ name: 'Clockwork Core', wing: 3, par: 110, hint: 'Lifts, frost, cinder and saws. Every trick you have learned, all in one room.' }, function (g) {
    g.f(1, 21, 38, 21); g.f(3, 21, 5, 21, '.'); g.f(33, 21, 35, 21, '.');
    g.f(8, 21, 13, 21, 'L'); g.f(26, 21, 31, 21, 'W');
    g.f(1, 10, 2, 10); g.f(6, 10, 10, 10); g.f(29, 10, 32, 10); g.f(36, 10, 38, 10);
    g.f(10, 7, 10, 9, 'I'); g.f(10, 1, 10, 6); g.f(29, 7, 29, 9, 'K'); g.f(29, 1, 29, 6);
    g.f(11, 8, 28, 8); g.f(15, 8, 16, 8, 'C'); g.f(23, 8, 24, 8, 'C'); g.f(18, 8, 18, 8, 'W'); g.f(21, 8, 21, 8, 'L');
    g.p(18, 20, 'E'); g.p(21, 20, 'R');
    g.p(10, 18, 'e'); g.p(29, 18, 'r'); g.p(4, 14, 'e'); g.p(34, 14, 'r'); g.p(21, 5, 'e'); g.p(18, 5, 'r');
    g.p(26, 7, 'D'); g.p(13, 7, 'F');
    return [plate(37, 20, 'a'), lift(3, 21, 3, 0, -11, 'a'), plate(8, 9, 'b'), lift(33, 21, 3, 0, -11, 'b'),
      saw(19.5, 4, 0, 2, 1.5)];
  });

  def({ name: 'Spire Heart', wing: 3, par: 150, w: 48, h: 27, hint: 'The top of the spire. Swap sides, lend each other the lifts and climb together.' }, function (g) {
    g.f(1, 25, 46, 25);
    g.f(9, 25, 11, 25, 'L'); g.f(36, 25, 38, 25, 'W');
    g.f(13, 23, 14, 24); g.f(15, 22, 19, 24); g.f(28, 22, 32, 24); g.f(33, 23, 34, 24); g.f(20, 24, 27, 24, '^');
    g.f(4, 18, 10, 18); g.f(7, 18, 9, 18, '.'); g.f(37, 18, 43, 18); g.f(38, 18, 40, 18, '.');
    g.f(11, 12, 11, 15); g.f(11, 16, 11, 17, 'K'); g.f(11, 18, 11, 18); g.f(12, 18, 18, 18, 'C');
    g.f(36, 12, 36, 15); g.f(36, 16, 36, 17, 'I'); g.f(36, 18, 36, 18); g.f(29, 18, 35, 18, 'C');
    g.f(19, 18, 28, 18);
    g.f(10, 11, 37, 11); g.f(16, 11, 18, 11, 'W'); g.f(29, 11, 31, 11, 'L');
    g.f(15, 6, 22, 6); g.f(25, 6, 32, 6);
    g.p(5, 24, 'E'); g.p(42, 24, 'R');
    g.p(10, 22, 'e'); g.p(37, 22, 'r'); g.p(22, 15, 'e'); g.p(25, 15, 'r');
    g.p(17, 8, 'e'); g.p(30, 8, 'r'); g.p(20, 3, 'r'); g.p(27, 3, 'e');
    g.p(17, 5, 'D'); g.p(30, 5, 'F');
    return [plat(20, 22, 3, 5, 0, 2),
      fan(2, 24, 2, 9), fan(44, 24, 2, 9),
      plate(21, 17, 'a'), lift(7, 18, 3, 0, -7, 'a'),
      plate(26, 17, 'b'), plate(13, 10, 'b'), lift(38, 18, 3, 0, -7, 'b'),
      saw(21, 10, 6, 0, 2), lever(12, 10, 'c'), lever(35, 10, 'c'), fan(23, 10, 2, 8, 'c')];
  });

  /* ---------------- world ---------------- */
  var SOLID = { '#': 1, L: 1, W: 1, C: 1, I: 1, K: 1 };
  function ov(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
  function approach(v, t, d) { return v < t ? Math.min(t, v + d) : Math.max(t, v - d); }

  function createWorld(idx, opts) {
    opts = opts || {};
    var L = LEVELS[idx];
    var w = {
      idx: idx, L: L, W: L.map[0].length, H: L.map.length, tiles: L.map.map(function (r) { return r.split(''); }),
      time: 0, gems: [], doors: [], plates: [], levers: [], movers: [], fans: [], saws: [], boxes: [], players: [],
      ev: [], ch: {}, chAll: {}, ts: {}, dead: null, won: false, winT: 0, got: [0, 0], total: [0, 0], god: !!opts.god, frozen: !!opts.frozen
    };
    var spawns = {};
    for (var y = 0; y < w.H; y++) for (var x = 0; x < w.W; x++) {
      var c = w.tiles[y][x];
      if (c === 'E' || c === 'R') { spawns[c] = { x: x, y: y }; w.tiles[y][x] = '.'; }
      else if (c === 'e' || c === 'r') { w.gems.push({ x: x * T + T / 2, y: y * T + T / 2, el: c === 'e' ? 0 : 1, got: false, t: Math.random() * 6 }); w.total[c === 'e' ? 0 : 1]++; w.tiles[y][x] = '.'; }
      else if (c === 'D' || c === 'F') { w.doors.push({ el: c === 'D' ? 0 : 1, x: x * T - 6, y: (y - 1) * T, w: T + 12, h: 2 * T, open: 0, inside: false }); w.tiles[y][x] = '.'; }
      else if (c === 'B') { w.boxes.push(mkEnt('box', x * T + 1, y * T + 2, 30, 30)); w.tiles[y][x] = '.'; }
    }
    w.doors.sort(function (a, b) { return a.el - b.el; });
    w.players.push(mkPlayer(0, spawns.E), mkPlayer(1, spawns.R));
    L.obj.forEach(function (o) {
      if (o.stub) return;
      if (o.t === 'plate') w.plates.push({ x: o.x * T + 3, y: (o.y + 1) * T - 7, w: T - 6, h: 7, ch: o.ch, on: false, d: 0 });
      else if (o.t === 'lever') w.levers.push({ x: o.x * T, y: o.y * T, w: T, h: T, ch: o.ch, on: !!o.on, cd: 0, a: o.on ? 1 : -1 });
      else if (o.t === 'gate' || o.t === 'lift' || o.t === 'plat') {
        var m = { kind: o.t, x: o.x * T, y: o.y * T, w: o.w * T, h: o.h * T, ax: o.x * T, ay: o.y * T, bx: (o.x + o.dx) * T, by: (o.y + o.dy) * T,
          p: o.start || 0, dir: 1, wait: 0, speed: o.speed * T, ch: o.ch, inv: !!o.inv, need: o.need || 'any', moving: false };
        m.len = Math.hypot(m.bx - m.ax, m.by - m.ay) || 1;
        m.x = m.ax + (m.bx - m.ax) * m.p; m.y = m.ay + (m.by - m.ay) * m.p;
        if (o.w > 0) w.movers.push(m);
      } else if (o.t === 'fan') { if (!o.off && o.h > 0) w.fans.push({ x: o.x * T, w: o.w * T, base: (o.y + 1) * T, top: (o.y + 1 - o.h) * T, ch: o.ch, inv: !!o.inv, on: true, spin: 0 }); }
      else if (o.t === 'saw') {
        var s = { ax: (o.x + 0.5) * T, ay: (o.y + 0.5) * T, bx: (o.x + o.dx + 0.5) * T, by: (o.y + o.dy + 0.5) * T, r: o.r * T, speed: o.speed * T, p: 0, dir: 1, rot: 0 };
        s.len = Math.hypot(s.bx - s.ax, s.by - s.ay) || 1; s.x = s.ax; s.y = s.ay; w.saws.push(s);
      }
    });
    w.ents = w.players.concat(w.boxes);
    computeChannels(w);
    return w;
  }
  function mkEnt(kind, x, y, ww, hh) { return { kind: kind, x: x, y: y, w: ww, h: hh, vx: 0, vy: 0, ground: false, isP: kind === 'p' }; }
  function mkPlayer(el, s) {
    var p = mkEnt('p', s.x * T + (T - P.pw) / 2, (s.y + 1) * T - P.ph, P.pw, P.ph);
    p.el = el; p.face = el ? -1 : 1; p.buf = 0; p.coy = 0; p.jHeld = false; p.pushing = false; p.inDoor = false;
    p.sx = p.x; p.sy = p.y; p.anim = 0; p.land = 0; p.airT = 0; p.gTiles = [];
    return p;
  }

  function tileAt(w, tx, ty) { if (tx < 0 || ty < 0 || tx >= w.W || ty >= w.H) return '#'; return w.tiles[ty][tx]; }

  function gather(w, e, x0, y0, x1, y1, excl) {
    var out = [];
    var tx0 = Math.floor(x0 / T) - 1, tx1 = Math.floor(x1 / T) + 1, ty0 = Math.floor(y0 / T) - 1, ty1 = Math.floor(y1 / T) + 1;
    for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) {
      var c = tileAt(w, tx, ty);
      if (SOLID[c]) out.push({ x: tx * T, y: ty * T, w: T, h: T, c: c, tx: tx, ty: ty });
      else if (c === '=') out.push({ x: tx * T, y: ty * T, w: T, h: 10, c: c, one: true, tx: tx, ty: ty });
    }
    for (var i = 0; i < w.movers.length; i++) { var m = w.movers[i]; if (m !== excl) out.push({ x: m.x, y: m.y, w: m.w, h: m.h, m: m }); }
    for (var j = 0; j < w.boxes.length; j++) { var b = w.boxes[j]; if (b !== e && b !== excl) out.push({ x: b.x, y: b.y, w: b.w, h: b.h, box: b }); }
    return out;
  }

  function moveX(w, e, dx, excl) {
    if (!dx) return 0;
    var nx = e.x + dx;
    var s = gather(w, e, Math.min(e.x, nx), e.y, Math.max(e.x, nx) + e.w, e.y + e.h, excl);
    e.x = nx; var hit = 0;
    for (var i = 0; i < s.length; i++) {
      var r = s[i]; if (r.one || !ov(e, r)) continue;
      if (r.box && e.isP) {
        var want = dx > 0 ? (e.x + e.w) - r.x : -((r.x + r.w) - e.x);
        if (r.box.ground || Math.abs(e.y + e.h - (r.y + r.h)) < 12) { moveX(w, r.box, want, e); r.x = r.box.x; e.pushing = true; }
        if (!ov(e, r)) continue;
      }
      if (dx > 0) e.x = r.x - e.w; else e.x = r.x + r.w;
      hit = dx > 0 ? 1 : -1;
    }
    return hit;
  }
  function moveY(w, e, dy, excl) {
    if (!dy) return 0;
    var ny = e.y + dy, prevB = e.y + e.h;
    var s = gather(w, e, e.x, Math.min(e.y, ny), e.x + e.w, Math.max(e.y, ny) + e.h, excl);
    e.y = ny; var hit = 0;
    for (var i = 0; i < s.length; i++) {
      var r = s[i]; if (!ov(e, r)) continue;
      if (r.one && (dy <= 0 || prevB > r.y + 0.5)) continue;
      if (dy > 0) { e.y = r.y - e.h; hit = 1; } else { e.y = r.y + r.h; hit = -1; }
    }
    return hit;
  }
  function probe(w, e) {
    var r = { x: e.x + 2, y: e.y + e.h, w: e.w - 4, h: 2 };
    var s = gather(w, e, r.x, r.y, r.x + r.w, r.y + r.h, null), out = [];
    for (var i = 0; i < s.length; i++) {
      var q = s[i]; if (!ov(r, q)) continue;
      if (q.one && Math.abs(e.y + e.h - q.y) > 1.5) continue;
      out.push(q);
    }
    return out;
  }

  function computeChannels(w) {
    var any = {}, all = {};
    function src(ch, on) { if (!ch) return; if (!(ch in any)) { any[ch] = false; all[ch] = true; } if (on) any[ch] = true; else all[ch] = false; }
    w.plates.forEach(function (p) { src(p.ch, p.on); });
    w.levers.forEach(function (l) { src(l.ch, l.on); });
    if (w.force) { for (var k in w.force) { any[k] = w.force[k]; all[k] = w.force[k]; } }
    w.ch = any; w.chAll = all;
  }
  function chOn(w, ch, need) { if (!ch) return true; return !!(need === 'all' ? w.chAll[ch] : w.ch[ch]); }

  function emit(w, t, x, y, extra) { var e = { t: t, x: x, y: y }; if (extra) for (var k in extra) e[k] = extra[k]; w.ev.push(e); }

  function updMovers(w, dt) {
    for (var i = 0; i < w.movers.length; i++) {
      var m = w.movers[i], np;
      if (w.frozen) continue;
      if (m.ch) {
        var a = chOn(w, m.ch, m.need); if (m.inv) a = !a;
        var target = a ? 1 : 0;
        np = approach(m.p, target, m.speed * dt / m.len);
        var mv = np !== m.p;
        if (mv && !m.moving) emit(w, m.kind === 'gate' ? 'gate' : 'lift', m.x + m.w / 2, m.y + m.h / 2);
        m.moving = mv;
      } else {
        if (m.wait > 0) { m.wait -= dt; continue; }
        np = m.p + m.dir * m.speed * dt / m.len;
        if (np >= 1) { np = 1; m.dir = -1; m.wait = 0.55; } else if (np <= 0) { np = 0; m.dir = 1; m.wait = 0.55; }
      }
      if (np === m.p) continue;
      var nx = m.ax + (m.bx - m.ax) * np, ny = m.ay + (m.by - m.ay) * np;
      var dx = nx - m.x, dy = ny - m.y, ox = m.x, oy = m.y;
      var riders = [];
      for (var j = 0; j < w.ents.length; j++) {
        var e = w.ents[j];
        if (Math.abs(e.y + e.h - m.y) < 1.5 && e.x + e.w > m.x + 1 && e.x < m.x + m.w - 1 && e.vy >= -1) riders.push(e);
      }
      m.x = nx; m.y = ny;
      var blocked = false;
      for (var k = 0; k < w.ents.length; k++) {
        var en = w.ents[k]; if (!ov(en, m)) continue;
        if (en.y + en.h <= oy + 2) moveY(w, en, m.y - (en.y + en.h), m);
        else if (en.y >= oy + m.h - 2) moveY(w, en, m.y + m.h - en.y, m);
        else if (en.x + en.w <= ox + 2) moveX(w, en, m.x - (en.x + en.w), m);
        else if (en.x >= ox + m.w - 2) moveX(w, en, m.x + m.w - en.x, m);
        else moveY(w, en, m.y - (en.y + en.h), m);
        if (ov(en, m)) blocked = true;
      }
      if (blocked) { m.x = ox; m.y = oy; if (!m.ch) { m.dir = -m.dir; } continue; }
      m.p = np;
      for (var r = 0; r < riders.length; r++) { if (dx) moveX(w, riders[r], dx, m); if (dy > 0) moveY(w, riders[r], dy, m); }
    }
  }

  function updEnt(w, e, inp, dt) {
    var dir = 0;
    if (e.isP) {
      if (inp) dir = (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
      var J = !!(inp && inp.j);
      if (J && !e.jHeld) e.buf = P.buffer;
      e.jHeld = J; e.buf -= dt;
      e.coy = e.ground ? P.coyote : e.coy - dt;
      var max = e.pushing ? 150 : P.run;
      var acc = dir ? (e.ground ? P.accG : P.accA) : (e.ground ? P.fric : P.accA * 0.45);
      if (dir && Math.sign(e.vx) === -dir) acc *= 1.6;
      e.vx = approach(e.vx, dir * max, acc * dt);
      if (dir) e.face = dir;
      if (e.buf > 0 && e.coy > 0) { e.vy = -P.jump; e.buf = 0; e.coy = 0; e.ground = false; emit(w, 'jump', e.x + e.w / 2, e.y + e.h, { el: e.el }); }
      var g = P.g; if (e.vy < 0 && !J && !e.inFan) g *= P.cutG;
      e.vy = Math.min(P.maxFall, e.vy + g * dt);
    } else {
      e.vx = approach(e.vx, 0, 2000 * dt);
      e.vy = Math.min(P.maxFall, e.vy + P.g * dt);
    }
    // vents
    e.inFan = false;
    if (e.isP) for (var f = 0; f < w.fans.length; f++) {
      var fn = w.fans[f]; if (!fn.on) continue;
      if (e.x + e.w > fn.x + 2 && e.x < fn.x + fn.w - 2 && e.y + e.h > fn.top && e.y < fn.base) {
        var st = Math.max(0, Math.min(1, (e.y + e.h - fn.top) / 40));
        e.vy = Math.max(-P.fanMax, e.vy - P.fan * st * dt) * (1 - 2.5 * dt); e.inFan = true;
      }
    }
    e.pushing = false;
    var hx = moveX(w, e, e.vx * dt, null);
    if (hx && !e.pushing) e.vx = 0;
    var wasG = e.ground, vyB = e.vy;
    var hy = moveY(w, e, e.vy * dt, null);
    if (hy < 0 && e.vy < 0) e.vy = 0;
    var gt = (e.vy >= 0) ? probe(w, e) : [];
    e.ground = hy > 0 || gt.length > 0;
    if (e.ground && e.vy > 0) e.vy = 0;
    e.gTiles = gt;
    if (e.isP) {
      if (e.ground && !wasG && vyB > 380) { e.land = 1; emit(w, 'land', e.x + e.w / 2, e.y + e.h, { el: e.el, v: vyB }); }
      e.airT = e.ground ? 0 : e.airT + dt;
    }
  }

  function kill(w, p, why) {
    if (w.dead || w.won) return;
    if (w.god) return;
    w.dead = { who: p.el, why: why, t: 0, x: p.x + p.w / 2, y: p.y + p.h / 2 };
    emit(w, 'die', p.x + p.w / 2, p.y + p.h / 2, { el: p.el, why: why });
  }

  function step(w, inputs, dt) {
    if (w.won) return;
    if (w.dead) { w.dead.t += dt; return; }
    w.time += dt;
    computeChannels(w);
    // fans state
    for (var fi = 0; fi < w.fans.length; fi++) { var fn = w.fans[fi]; var on = chOn(w, fn.ch, 'any'); if (fn.inv) on = !on; fn.on = on; }
    updMovers(w, dt);
    for (var i = 0; i < w.players.length; i++) updEnt(w, w.players[i], inputs[i], dt);
    for (var b = 0; b < w.boxes.length; b++) updEnt(w, w.boxes[b], null, dt);
    // saws
    for (var s = 0; s < w.saws.length; s++) {
      var sw = w.saws[s];
      if (!w.frozen && sw.len > 1) { sw.p += sw.dir * sw.speed * dt / sw.len; if (sw.p >= 1) { sw.p = 1; sw.dir = -1; } else if (sw.p <= 0) { sw.p = 0; sw.dir = 1; } }
      sw.x = sw.ax + (sw.bx - sw.ax) * sw.p; sw.y = sw.ay + (sw.by - sw.ay) * sw.p; sw.rot += dt * 9;
    }
    // plates
    for (var pi = 0; pi < w.plates.length; pi++) {
      var pl = w.plates[pi], was = pl.on; pl.on = false;
      for (var e = 0; e < w.ents.length; e++) {
        var en = w.ents[e];
        if (en.ground && Math.abs(en.y + en.h - (pl.y + pl.h)) < 4 && en.x + en.w > pl.x + 3 && en.x < pl.x + pl.w - 3) pl.on = true;
      }
      if (pl.on !== was) emit(w, pl.on ? 'plateOn' : 'plateOff', pl.x + pl.w / 2, pl.y);
    }
    // levers, frost, cinder, crumble, hazards, gems, doors
    for (var li = 0; li < w.levers.length; li++) { var lv = w.levers[li]; lv.cd -= dt; lv.a = approach(lv.a, lv.on ? 1 : -1, dt * 8); }
    for (var k = 0; k < w.players.length; k++) {
      var p = w.players[k];
      for (var l2 = 0; l2 < w.levers.length; l2++) {
        var lv2 = w.levers[l2];
        if (lv2.cd <= 0 && ov(p, { x: lv2.x + 6, y: lv2.y + 8, w: lv2.w - 12, h: lv2.h - 8 })) {
          if (p.vx > 40 && !lv2.on) { lv2.on = true; lv2.cd = 0.3; emit(w, 'lever', lv2.x + 16, lv2.y + 16); }
          else if (p.vx < -40 && lv2.on) { lv2.on = false; lv2.cd = 0.3; emit(w, 'lever', lv2.x + 16, lv2.y + 16); }
        }
      }
      // touching special tiles
      var tx0 = Math.floor((p.x - 3) / T), tx1 = Math.floor((p.x + p.w + 3) / T), ty0 = Math.floor((p.y - 3) / T), ty1 = Math.floor((p.y + p.h + 3) / T);
      for (var ty = ty0; ty <= ty1; ty++) for (var tx = tx0; tx <= tx1; tx++) {
        var c = tileAt(w, tx, ty);
        var tr = { x: tx * T, y: ty * T, w: T, h: T };
        if ((c === 'I' && p.el === 0) || (c === 'K' && p.el === 1)) {
          if (ov({ x: p.x - 3, y: p.y - 3, w: p.w + 6, h: p.h + 6 }, tr)) {
            var key = tx + ',' + ty, st = w.ts[key] || (w.ts[key] = { m: 0 });
            st.m += dt;
            if (st.m >= P.melt) { w.tiles[ty][tx] = '.'; emit(w, c === 'I' ? 'melt' : 'douse', tx * T + 16, ty * T + 16); }
          }
        } else if (c === '^') {
          if (ov(p, { x: tx * T + 4, y: ty * T + T - 11, w: T - 8, h: 11 })) kill(w, p, 'spikes');
        }
      }
      // liquids under feet
      for (var gi = 0; gi < p.gTiles.length; gi++) {
        var gtile = p.gTiles[gi];
        if (gtile.c === 'L' && p.el === 1) { var ok = p.x + p.w - 5 > gtile.x && p.x + 5 < gtile.x + T; if (ok) kill(w, p, 'lava'); }
        if (gtile.c === 'W' && p.el === 0) { var ok2 = p.x + p.w - 5 > gtile.x && p.x + 5 < gtile.x + T; if (ok2) kill(w, p, 'water'); }
      }
      for (var si = 0; si < w.saws.length; si++) {
        var sv = w.saws[si];
        var cx = Math.max(p.x + 2, Math.min(sv.x, p.x + p.w - 2)), cy = Math.max(p.y + 2, Math.min(sv.y, p.y + p.h - 2));
        if (Math.hypot(cx - sv.x, cy - sv.y) < sv.r - 4) kill(w, p, 'saw');
      }
      if (p.y > w.H * T + 40) kill(w, p, 'fall');
      for (var gm = 0; gm < w.gems.length; gm++) {
        var gem = w.gems[gm];
        if (!gem.got && gem.el === p.el && Math.abs(p.x + p.w / 2 - gem.x) < 19 && Math.abs(p.y + p.h / 2 - gem.y) < 23) { gem.got = true; w.got[p.el]++; emit(w, 'gem', gem.x, gem.y, { el: p.el }); }
      }
      var d = w.doors[p.el], cxp = p.x + p.w / 2;
      p.inDoor = !!d && p.ground && cxp > d.x + 8 && cxp < d.x + d.w - 8 && Math.abs(p.y + p.h - (d.y + d.h)) < 6;
    }
    // crumbling stone (any entity standing on it)
    for (var ei = 0; ei < w.ents.length; ei++) {
      var ent = w.ents[ei];
      for (var q = 0; q < ent.gTiles.length; q++) {
        var gq = ent.gTiles[q];
        if (gq.c === 'C') { var kk = gq.tx + ',' + gq.ty, cs = w.ts[kk] || (w.ts[kk] = { m: 0 }); if (!cs.c) { cs.c = 0.0001; emit(w, 'crack', gq.x + 16, gq.y); } }
      }
    }
    for (var key2 in w.ts) {
      var cst = w.ts[key2]; if (!cst.c) continue;
      var parts = key2.split(','), ctx = +parts[0], cty = +parts[1];
      if (cst.c > 0) {
        cst.c += dt;
        if (cst.c >= P.crumble && w.tiles[cty][ctx] === 'C') { w.tiles[cty][ctx] = 'c'; cst.back = P.crumbleBack; emit(w, 'crumble', ctx * T + 16, cty * T + 16); }
        if (w.tiles[cty][ctx] === 'c') {
          cst.back -= dt;
          if (cst.back <= 0) {
            var tr2 = { x: ctx * T, y: cty * T, w: T, h: T }, busy = false;
            for (var z = 0; z < w.ents.length; z++) if (ov(w.ents[z], tr2)) busy = true;
            if (!busy) { w.tiles[cty][ctx] = 'C'; cst.c = 0; emit(w, 'restore', ctx * T + 16, cty * T + 16); }
          }
        }
      }
    }
    for (var dd = 0; dd < w.doors.length; dd++) {
      var door = w.doors[dd], pl2 = w.players[door.el];
      var near = Math.abs(pl2.x + pl2.w / 2 - (door.x + door.w / 2)) < 40 && Math.abs(pl2.y + pl2.h - (door.y + door.h)) < 40;
      door.open = approach(door.open, near ? 1 : 0, dt * 3);
      if (pl2.inDoor && !door.inside) emit(w, 'door', door.x + door.w / 2, door.y + door.h / 2, { el: door.el });
      door.inside = pl2.inDoor;
    }
    if (w.players[0].inDoor && w.players[1].inDoor) { w.winT += dt; if (w.winT > 0.45) { w.won = true; emit(w, 'win', 0, 0); } }
    else w.winT = 0;
  }

  root.ERCore = { T: T, P: P, LEVELS: LEVELS, createWorld: createWorld, step: step, tileAt: tileAt, computeChannels: computeChannels, ov: ov };
})(typeof window !== 'undefined' ? window : globalThis);
