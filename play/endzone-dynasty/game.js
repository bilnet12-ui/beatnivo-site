/* Endzone Dynasty: Beatnivo original, all rights reserved */
(function () {
  'use strict';
  var W = 960, H = 540, LW = 480, LH = 270;
  var st = BN.stage(document.getElementById('c'), W, H), ctx = st.ctx;
  var low = document.createElement('canvas'); low.width = LW; low.height = LH;
  var g = low.getContext('2d');
  var PX = 9, PY = 4.05, TOPY = 40, FW = 53.3, C = FW / 2;
  var QLEN = 360, AUTO = !!BN.params.get('autoplay');
  var $ = function (id) { return document.getElementById(id); };
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function ri(a, b) { return Math.floor(rnd(a, b + 1)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
  function show(id, on) { $(id).hidden = !on; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* ---------------- teams, players, career ---------------- */
  var TEAMS = [
    { name: 'Harbor Hammers', ab: 'HHM', c1: '#d8342c', c2: '#f4e3b5' },
    { name: 'Neon Owls', ab: 'NOW', c1: '#7b3fe4', c2: '#4ff0d0' },
    { name: 'Canyon Comets', ab: 'CCM', c1: '#e8862a', c2: '#2a2a3a' },
    { name: 'Frostbay Moose', ab: 'FBM', c1: '#3d8fe0', c2: '#ffffff' },
    { name: 'Ironwood Badgers', ab: 'IWB', c1: '#4a4f57', c2: '#ffd23f' },
    { name: 'Sunset Sharks', ab: 'SSH', c1: '#ff5d8f', c2: '#1d3557' },
    { name: 'Pinecrest Pilots', ab: 'PCP', c1: '#2f8a4c', c2: '#f4e3b5' },
    { name: 'Thunder Valley Rams', ab: 'TVR', c1: '#1d3a8a', c2: '#ffb703' }
  ];
  var FIRST = ['Marcus', 'Theo', 'Andre', 'Cole', 'Isaiah', 'Rafa', 'Dion', 'Kai', 'Mason', 'Eli', 'Tyrell', 'Jonah', 'Nico', 'Darius', 'Owen', 'Zeke', 'Luca', 'Ty', 'Malik', 'Reggie', 'Sam', 'Bo', 'Felix', 'Omar', 'Jace', 'Wes', 'Hugo', 'Trey'];
  var LAST = ['Brooks', 'Okafor', 'Lindqvist', 'Hayes', 'Moreno', 'Grant', 'Pike', 'Whitfield', 'Castillo', 'Nash', 'Abara', 'Holm', 'Reyes', 'Kowalski', 'Banks', 'Dunmore', 'Fisher', 'Achebe', 'Varga', 'Sloan', 'Mercer', 'Tate', 'Quinn', 'Ellison', 'Rook', 'Bellamy', 'Ward', 'Sato'];
  var POS = ['QB', 'RB', 'WR1', 'WR2', 'WR3', 'OL', 'DEF', 'K'];
  var POSNAME = { QB: 'Quarterback', RB: 'Running back', WR1: 'Wide receiver', WR2: 'Wide receiver', WR3: 'Slot receiver', OL: 'Offensive line', DEF: 'Defense', K: 'Kicker' };
  var POSHELP = { QB: 'arm strength and accuracy', RB: 'speed and broken tackles', WR1: 'speed and safe hands', WR2: 'speed and safe hands', WR3: 'speed and safe hands', OL: 'time to throw and run blocking', DEF: 'stops rival drives', K: 'field goal range and accuracy' };
  function pname() { return pick(FIRST) + ' ' + pick(LAST); }
  function player(pos, rat, age) { return { pos: pos, name: pos === 'OL' ? 'The Wall' : pos === 'DEF' ? 'Defense unit' : pname(), rat: rat, age: age || ri(22, 29) }; }
  function freshRoster() {
    var base = { QB: 5, RB: 5, WR1: 5, WR2: 4, WR3: 4, OL: 5, DEF: 5, K: 5 }, r = {};
    POS.forEach(function (p) { r[p] = player(p, base[p]); });
    r.OL.name = pick(['The Wall', 'Brick House', 'Iron Five', 'The Fortress']); r.DEF.name = pick(['Steel Curtain', 'Night Shift', 'Blitz Pack', 'Lockdown Crew']);
    return r;
  }
  var C_ = null; // career
  function newCareer(ti) {
    var teams = TEAMS.map(function (t, i) { return { name: t.name, ab: t.ab, c1: t.c1, c2: t.c2, off: i === ti ? 5 : ri(3, 7), def: i === ti ? 5 : ri(3, 7), w: 0, l: 0, t: 0, pf: 0, pa: 0 }; });
    C_ = { me: ti, teams: teams, roster: freshRoster(), cp: 6, season: 1, week: 0, sched: makeSchedule(ti), phase: 'reg', po: null, titles: 0, history: [], news: [] };
    saveCareer();
  }
  function makeSchedule() {
    var ids = [0, 1, 2, 3, 4, 5, 6, 7], weeks = [];
    for (var w = 0; w < 7; w++) {
      var games = [];
      for (var i = 0; i < 4; i++) games.push([ids[i], ids[7 - i]]);
      weeks.push(games);
      ids = [ids[0]].concat([ids[7]], ids.slice(1, 7));
    }
    return weeks;
  }
  function saveCareer() { if (C_) BN.save('career', C_); }
  function myTeam() { return C_ ? C_.teams[C_.me] : quickMe || TEAMS[0]; }
  function roster() { return C_ ? C_.roster : quickRoster || (quickRoster = freshRoster()); }
  function offRating(r) { return (r.QB.rat * 2 + r.RB.rat + r.WR1.rat + r.WR2.rat + r.WR3.rat + r.OL.rat * 1.5) / 7.5; }
  function stars(r) { var s = '', v = Math.round(r) / 2; for (var i = 1; i <= 5; i++) s += v >= i ? '★' : v >= i - 0.5 ? '½' : '<i>★</i>'; return '<span class="stars" aria-label="' + v + ' of 5 stars">' + s.replace(/½(<i>★<\/i>)/, '½') + '</span>'; }
  function trainCost(r) { return Math.ceil((r + 1) / 2) + 1; }

  /* drive simulation: off/def ratings 1-10, start = own yard line of the offense */
  function simDrive(off, def, start) {
    var d = (off - def) / 10, f = (start - 25) / 100, r = Math.random();
    var pTD = clamp(0.3 + d * 0.38 + f * 0.45, 0.05, 0.75), pFG = clamp(0.16 + d * 0.04 + f * 0.1, 0.05, 0.3), pTO = clamp(0.11 - d * 0.08, 0.03, 0.25);
    var plays = ri(4, 11), time = ri(90, 210), res;
    if (r < pTD) res = { kind: 'TD', pts: 7, yds: 100 - start, next: 25 };
    else if (r < pTD + pFG) res = { kind: 'FG', pts: 3, yds: clamp(ri(45, 80) - start, 5, 99 - start), next: 25 };
    else if (r < pTD + pFG + pTO) { var y = ri(0, 40); res = { kind: Math.random() < 0.6 ? 'INT' : 'FUM', pts: 0, yds: y, next: clamp(100 - (start + y), 5, 70) }; plays = ri(2, 6); time = ri(40, 120); }
    else if (r < pTD + pFG + pTO + 0.04) { var y2 = ri(10, 45); res = { kind: 'DOWNS', pts: 0, yds: y2, next: clamp(100 - (start + y2), 5, 70) }; }
    else { var y3 = ri(0, 30), land = start + y3 + ri(36, 48); res = { kind: 'PUNT', pts: 0, yds: y3, next: land >= 100 ? 20 : clamp(100 - land, 5, 40) }; plays = ri(3, 6); }
    res.plays = plays; res.time = time;
    return res;
  }
  function simGame(a, b) {
    var s = [0, 0], start = [25, 25], who = Math.random() < 0.5 ? 0 : 1;
    for (var n = 0; n < 10; n++) {
      var o = who ? b : a, dd = who ? a : b, r = simDrive(o.off, dd.def, start[who]);
      s[who] += r.pts; start[1 - who] = r.next; who = 1 - who;
    }
    while (s[0] === s[1]) s[Math.random() < (a.off + a.def) / (a.off + a.def + b.off + b.def) ? 0 : 1] += 3;
    return s;
  }
  function record(t, pf, pa) { t.pf += pf; t.pa += pa; if (pf > pa) t.w++; else if (pf < pa) t.l++; else t.t++; }
  function standings() {
    return C_.teams.map(function (t, i) { return { t: t, i: i }; }).sort(function (a, b) {
      var pa = a.t.w + a.t.t * 0.5, pb = b.t.w + b.t.t * 0.5;
      return pb - pa || (b.t.pf - b.t.pa) - (a.t.pf - a.t.pa) || b.t.pf - a.t.pf;
    });
  }

  /* ---------------- quick game defaults ---------------- */
  var quickMe = null, quickRoster = null;

  /* ---------------- match state ---------------- */
  var M = null; // the current match
  var FORCE = null;
  var phase = 'menu', camX = 20, camTX = 20, time = 0;
  var off = [], def = [], ball = null, carrier = null, qb = null, play = null, playT = 0, banner = null, aim = null, deadT = 0, oppCard = null, fg = null, fx = [];
  var crowd = [];
  for (var cx = 0; cx < LW; cx += 4) for (var cy = 2; cy < TOPY - 10; cy += 4) if (Math.random() < 0.85) crowd.push({ x: cx + (cy % 8 ? 2 : 0), y: cy, c: Math.random(), ph: Math.random() * 6 });

  var PLAYS = [
    { id: 'slant', name: 'Slants', note: 'quick, short', type: 'pass', r: { WR1: [[2, 0], [9, 7]], WR2: [[2, 0], [9, 7]], WR3: [[5, 0], [8, -7]], RB: [[0, -5], [4, -9]] } },
    { id: 'deep', name: 'Go deep', note: 'long bomb', type: 'pass', r: { WR1: [[45, 0]], WR2: [[45, 0]], WR3: [[9, 0], [30, 10]], RB: [[2, 4], [3, 4, 1]] } },
    { id: 'curl', name: 'Curl & flat', note: 'safe gains', type: 'pass', r: { WR1: [[11, 0], [9, 1, 1]], WR2: [[11, 0], [9, 1, 1]], WR3: [[1, 0], [4, -12]], RB: [[-1, 8], [6, 11]] } },
    { id: 'cross', name: 'Crossers', note: 'beat man cover', type: 'pass', r: { WR1: [[6, 0], [9, 44]], WR2: [[14, 0], [17, 44]], WR3: [[22, 0]], RB: [[3, -5], [4, -5, 1]] } },
    { id: 'dive', name: 'Dive', note: 'run inside', type: 'run', path: [[1.5, 0]] },
    { id: 'sweep', name: 'Sweep', note: 'run outside', type: 'run', path: [[-2, -9], [2, -15]] }
  ];

  FORCE = PLAYS.filter(function (p) { return p.id === BN.params.get('play'); })[0] || null;
  function hexRGB(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function close(a, b) { var x = hexRGB(a), y = hexRGB(b); return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]) < 200; }
  function oppKit() { var o = M.opp, m = myTeam(); if (!M.kit) M.kit = close(o.c1, m.c1) ? { c1: '#eeeeee', c2: o.c1, ab: o.ab } : o; return M.kit; }
  function ratOf(pos) { return roster()[pos].rat; }

  function startMatch(opp, kind) {
    M = { opp: opp, kind: kind, score: [0, 0], q: 1, clock: QLEN, spot: 25, down: 1, fd: 35, ot: 0, otDrives: 0, half2: false,
      st: { att: 0, comp: 0, pyd: 0, ryd: 0, td: 0, int: 0, sacks: 0, fg: 0 }, log: [], over: false, tips: 0 };
    hideAll(); phase = 'intro'; banner = { t: 'KICKOFF', s: myTeam().name + ' vs ' + opp.name, life: 1.6, max: 1.6 };
    BN.gameplayStart();
    M.next = function () { startDrive(AUTO ? 58 : 25); };
  }
  function startDrive(spot) {
    M.spot = clamp(spot, 1, 99); M.down = 1; M.fd = Math.min(M.spot + 10, 100);
    setupFormation(); phase = 'call'; showCall();
  }
  function fieldPos(x) { x = Math.round(x); return x === 50 ? 'midfield' : x < 50 ? 'own ' + x : 'rival ' + (100 - x); }
  function ordinal(n) { return ['1st', '2nd', '3rd', '4th'][n - 1]; }
  function ddText() { var togo = M.fd >= 100 ? 'Goal' : Math.max(1, Math.round(M.fd - M.spot)); return ordinal(M.down) + ' & ' + togo + ' · ' + fieldPos(M.spot); }

  /* ---------------- formation and play ---------------- */
  function mk(role, side, x, y) { return { role: role, side: side, x: x, y: y, vx: 0, vy: 0, ph: Math.random() * 6, stun: 0, route: null, ri: 0, stop: false }; }
  function setupFormation() {
    var L = M.spot; off = []; def = [];
    off.push(qb = mk('QB', 0, L - 4.5, C));
    off.push(mk('RB', 0, L - 6.5, C + 2.2));
    off.push(mk('WR1', 0, L - 0.6, 6));
    off.push(mk('WR2', 0, L - 0.6, FW - 6));
    off.push(mk('WR3', 0, L - 1.2, 16));
    for (var i = 0; i < 3; i++) off.push(mk('OL', 0, L - 0.9, C - 3 + i * 3));
    for (var j = 0; j < 3; j++) def.push(mk('DL', 1, L + 0.9, C - 3 + j * 3));
    def.push(mk('LB', 1, L + 5, C - 7)); def.push(mk('LB', 1, L + 5, C + 6));
    def.push(mk('CB', 1, L + 6, 6)); def.push(mk('CB', 1, L + 6, FW - 6));
    def.push(mk('S', 1, Math.min(L + 15, 107), C));
    def[3].man = off[4]; def[4].man = off[1]; def[5].man = off[2]; def[6].man = off[3];
    for (var k = 0; k < 3; k++) { off[5 + k].dl = def[k]; def[k].ol = off[5 + k]; }
    def.forEach(function (d) { d.x = Math.min(d.x, 109); });
    ball = { st: 'held', h: qb, x: qb.x, y: qb.y, z: 0 }; carrier = null; aim = null; play = null; playT = 0;
    camTX = L + 8;
  }
  function snap(p) {
    play = p; playT = 0; phase = 'live'; hideCall(); BN.audio.tone(220, 0.06, 'square', 0.15);
    var L = M.spot, r = roster(), od = M.opp.def;
    off.forEach(function (o) {
      var rat = o.role === 'QB' ? 4 : o.role === 'OL' ? r.OL.rat : r[o.role].rat;
      o.sp = o.role === 'QB' ? 5.6 + r.QB.rat * 0.08 : o.role === 'OL' ? 4 : 6.5 + rat * 0.24;
      o.rat = rat;
      if (p.type === 'pass' && p.r[o.role]) {
        var s = o.y < C ? 1 : -1, x = o.x, y = o.y;
        o.route = p.r[o.role].map(function (w) { x += w[0]; y += w[1] * s; return { x: Math.min(x, 109), y: clamp(y, 1, FW - 1), stop: !!w[2] }; });
      }
      if (p.type === 'run' && o.role === 'RB') {
        var bx = qb.x, by = qb.y; o.route = p.path.map(function (w) { bx += w[0]; by += w[1]; return { x: bx, y: by }; });
        o.route.unshift({ x: qb.x - 0.2, y: qb.y + 0.6 });
      }
      if (p.type === 'run' && /^WR/.test(o.role)) { o.route = [{ x: o.x + 6, y: o.y }]; o.block = true; }
    });
    def.forEach(function (d) {
      d.sp = d.role === 'DL' ? 4.6 + od * 0.16 : d.role === 'S' ? 7 + od * 0.2 : 6.75 + od * 0.22; d.react = 0.36 - od * 0.025;
      d.hist = []; d.read = rnd(0.5, 0.95);
    });
    M.protect = 2.3 + r.OL.rat * 0.22 - od * 0.1;
    M.qbDrop = { x: qb.x - 2, y: qb.y };
  }

  function steerTo(p, tx, ty, sp, dt, acc) {
    var dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy), k = Math.min(1, dt * (acc || 7));
    var vx = 0, vy = 0;
    if (d > 0.15) { var s = Math.min(sp, d * 6); vx = dx / d * s; vy = dy / d * s; }
    p.vx += (vx - p.vx) * k; p.vy += (vy - p.vy) * k;
  }
  function integrate(p, dt) { p.x += p.vx * dt; p.y += p.vy * dt; p.ph += Math.hypot(p.vx, p.vy) * dt * 1.6; }

  /* ---------------- input ---------------- */
  var ptr = null, steerY = null, slowTouch = false;
  function toWorld(px, py) { return { x: (px / 2 - LW * 0.36) / PX + camX, y: (py / 2 - TOPY) / PY }; }
  function toStage(x, y) { return { x: ((x - camX) * PX + LW * 0.36) * 2, y: (TOPY + y * PY) * 2 }; }
  var cv = $('c');
  function local(e) { return st.toLocal(e.clientX, e.clientY); }
  cv.addEventListener('pointerdown', function (e) {
    BN.audio.ctx && BN.audio.ctx();
    var p = local(e); ptr = { id: e.pointerId, x0: p.x, y0: p.y, x: p.x, y: p.y, t: performance.now() };
    try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ignore */ }
    if (phase === 'fg') { kickFG(); ptr = null; return; }
    if (phase === 'opp' || phase === 'intro' || phase === 'dead') { if (phase === 'opp' && oppCard && oppCard.t > 1.2) oppCard.t = oppCard.max; return; }
    if (phase === 'live' && carrier && carrier !== qb_hold()) { var w = toWorld(p.x, p.y); steerY = w.y; slowTouch = w.x < carrier.x - 2; }
  });
  cv.addEventListener('pointermove', function (e) {
    if (!ptr || ptr.id !== e.pointerId) return;
    var p = local(e); ptr.x = p.x; ptr.y = p.y;
    if (phase === 'live' && qb_hold() && !AUTO) {
      var dx = ptr.x0 - p.x, dy = ptr.y0 - p.y;
      if (Math.hypot(dx, dy) > 22) aim = aimTarget(dx, dy); else aim = null;
    }
    if (phase === 'live' && carrier && carrier !== qb_hold()) { var w = toWorld(p.x, p.y); steerY = w.y; slowTouch = w.x < carrier.x - 2; }
  });
  function endPtr(e) {
    if (!ptr || ptr.id !== e.pointerId) return;
    var p = local(e), dx = ptr.x0 - p.x, dy = ptr.y0 - p.y, quick = performance.now() - ptr.t < 260 && Math.hypot(dx, dy) < 18;
    if (phase === 'live' && qb_hold() && !AUTO) {
      if (Math.hypot(dx, dy) > 22) throwTo(aimTarget(dx, dy), null);
      else if (quick) { var w = toWorld(p.x, p.y), best = null, bd = 4; off.forEach(function (o) { if (o.route && o !== qb && !o.block) { var d = dist(o, w); if (d < bd) { bd = d; best = o; } } }); if (best) throwTo(null, best); }
    } else if (phase === 'live' && carrier && quick) juke();
    aim = null; ptr = null; steerY = null; slowTouch = false;
  }
  cv.addEventListener('pointerup', endPtr); cv.addEventListener('pointercancel', endPtr);
  function qb_hold() { return ball && ball.st === 'held' && ball.h === qb && !qb.scramble ? qb : null; }
  function aimTarget(dx, dy) {
    var s = toStage(qb.x, qb.y), w = toWorld(s.x + dx * 2.1, s.y + dy * 2.1);
    var range = 36 + ratOf('QB') * 2.6, vx = w.x - qb.x, vy = w.y - qb.y, d = Math.hypot(vx, vy);
    if (d > range) { w.x = qb.x + vx / d * range; w.y = qb.y + vy / d * range; }
    w.y = clamp(w.y, -1, FW + 1); w.x = Math.min(w.x, 110);
    return w;
  }

  /* ---------------- passing ---------------- */
  function leadTarget(o) {
    var sp = 19 + ratOf('QB') * 1.4, t = dist(qb, o) / sp;
    for (var i = 0; i < 3; i++) { var tx = o.x + o.vx * t, ty = o.y + o.vy * t; t = Math.hypot(tx - qb.x, ty - qb.y) / sp; }
    return { x: Math.min(o.x + o.vx * t, 109), y: clamp(o.y + o.vy * t, 0.5, FW - 0.5) };
  }
  function throwTo(t, rec) {
    if (!qb_hold()) return;
    if (rec) t = leadTarget(rec);
    var q = ratOf('QB'), sp = 19 + q * 1.4, d = Math.hypot(t.x - qb.x, t.y - qb.y);
    var err = d * (0.085 - q * 0.0065) * (Math.random() + Math.random() - 0.6);
    var ang = Math.random() * 6.283;
    t = { x: t.x + Math.cos(ang) * err, y: t.y + Math.sin(ang) * err * 0.7 };
    var T = Math.max(0.3, d / sp);
    ball = { st: 'air', x: qb.x, y: qb.y, z: 0, fx: qb.x, fy: qb.y, tx: t.x, ty: t.y, t: 0, T: T, peak: Math.min(14, 2 + d * 0.28) };
    var best = null, bd = 1e9; off.forEach(function (o) { if (o.route && !o.block && o !== qb) { var dd = dist(o, t); if (dd < bd) { bd = dd; best = o; } } });
    ball.target = bd < 9 ? best : null;
    M.st.att++; BN.audio.tone(520, 0.07, 'triangle', 0.18, 760);
  }
  function resolveCatch() {
    var land = { x: ball.tx, y: ball.ty }, rec = null, rd = 1e9, dfd = null, dd = 1e9;
    off.forEach(function (o) { if (o.role !== 'OL' && o !== qb) { var d = dist(o, land); if (d < rd) { rd = d; rec = o; } } });
    def.forEach(function (o) { if (o.stun <= 0) { var d = dist(o, land); if (d < dd) { dd = d; dfd = o; } } });
    var hands = rec ? rec.rat || 5 : 5, odf = M.opp.def;
    if (land.y < 0 || land.y > FW || land.x > 110) return incomplete('Out of bounds');
    if (rd > 1.7) {
      if (dd < 1.2 && Math.random() < 0.32 + odf * 0.02) return intercepted(dfd);
      return incomplete(dd < 1.6 ? 'Broken up' : 'Incomplete');
    }
    if (dd < 1.6 && dd < rd + 0.7) {
      var r = Math.random();
      if (r < 0.12 + odf * 0.012) return intercepted(dfd);
      if (r < 0.4 + hands * 0.045 - odf * 0.03) return caught(rec, true);
      return incomplete('Broken up');
    }
    if (Math.random() < 0.8 + hands * 0.035 - rd * 0.05) return caught(rec, false);
    incomplete('Dropped');
  }
  function caught(o, contested) {
    carrier = o; ball = { st: 'held', h: o, x: o.x, y: o.y, z: 0 }; M.st.comp++; o.beaten = []; o.caught = true;
    fxText(contested ? 'CONTESTED CATCH!' : 'CATCH', o.x, o.y, '#ffd23f'); BN.audio.tone(660, 0.08, 'square', 0.14);
    off.forEach(function (p) { if (p !== o && p.role !== 'OL') p.block = true; });
  }
  function incomplete(msg) { ball = { st: 'dead', x: ball.tx, y: ball.ty, z: 0 }; endPlay({ kind: 'inc', msg: msg.toUpperCase() }); }
  function intercepted(d) { ball = { st: 'held', h: d, x: d.x, y: d.y, z: 0 }; M.st.int++; endPlay({ kind: 'int', x: d.x }); }

  /* ---------------- running ---------------- */
  var jukeCD = 0;
  function juke() {
    if (!carrier || jukeCD > 0 || phase !== 'live') return;
    carrier.juke = 0.42; jukeCD = 1.3;
    var near = null, nd = 1e9; def.forEach(function (d) { var dd = dist(d, carrier); if (dd < nd) { nd = dd; near = d; } });
    var dir = near ? (near.y > carrier.y ? -1 : 1) : 1;
    carrier.vy = dir * 7.5; BN.audio.tone(300, 0.06, 'square', 0.12, 520);
    fxText('JUKE', carrier.x, carrier.y - 2, '#4ff0d0');
  }

  /* ---------------- live update ---------------- */
  function updateLive(dt) {
    playT += dt; jukeCD = Math.max(0, jukeCD - dt);
    var L = M.spot, r = roster(), hold = qb_hold();
    // offense
    off.forEach(function (o) {
      if (o === carrier) return;
      if (o === qb) {
        if (hold) {
          if (AUTO || !anyQBKey()) steerTo(o, playT < 0.9 ? M.qbDrop.x : o.x, M.qbDrop.y, 3.5, dt);
          else { var kx = (BN.key('ArrowRight') || BN.key('KeyD') ? 1 : 0) - (BN.key('ArrowLeft') || BN.key('KeyA') ? 1 : 0), ky = (BN.key('ArrowDown') || BN.key('KeyS') ? 1 : 0) - (BN.key('ArrowUp') || BN.key('KeyW') ? 1 : 0); steerTo(o, o.x + kx * 3, o.y + ky * 3, o.sp, dt, 10); }
          if (o.x > L + 0.4) { o.scramble = true; carrier = o; o.rat = 4; o.beaten = []; fxText('SCRAMBLE', o.x, o.y, '#4ff0d0'); }
        } else steerTo(o, o.x, o.y, 0, dt);
        return;
      }
      if (o.role === 'OL') {
        var dl = o.dl;
        if (play.type === 'run') { if (playT < 1.6 + r.OL.rat * 0.12) steerTo(o, dl.x - 0.7, dl.y, 3, dt); else steerTo(o, o.x, o.y, 0, dt); }
        else if (playT < M.protect && hold) steerTo(o, dl.x - 0.8 - Math.max(0, 1 - playT) * 0.4, dl.y + (qb.y - dl.y) * 0.25, 3.4, dt);
        else steerTo(o, o.x, o.y, 0, dt);
        return;
      }
      if (o.block && carrier) {
        var tgt = null, td = 7; def.forEach(function (d) { var dd = dist(d, o); if (d.x > carrier.x - 3 && dd < td) { td = dd; tgt = d; } });
        if (tgt) steerTo(o, tgt.x - 0.5, tgt.y, o.sp * 0.8, dt); else steerTo(o, carrier.x + 4, o.y, o.sp * 0.6, dt);
        return;
      }
      if (ball.st === 'air' && ball.target === o) { steerTo(o, ball.tx, ball.ty, o.sp * 1.05, dt, 9); return; }
      if (o.route && o.ri < o.route.length) {
        var w = o.route[o.ri];
        if (o.role === 'RB' && play.type === 'run' && o.ri === 1 && ball.h === qb) { ball.h = o; carrier = o; o.beaten = []; o.catchX = L; }
        steerTo(o, w.x, w.y, o.sp, dt, 8);
        if (Math.hypot(w.x - o.x, w.y - o.y) < 0.8) { if (w.stop) o.stop = true; o.ri++; }
      } else if (o.route && !o.stop) {
        var last = o.route[o.route.length - 1], prev = o.route.length > 1 ? o.route[o.route.length - 2] : { x: o.x - 1, y: o.y };
        var dx = last.x - prev.x, dy = last.y - prev.y, d = Math.hypot(dx, dy) || 1;
        steerTo(o, clamp(o.x + dx / d * 5, -9, 109), clamp(o.y + dy / d * 5, 1, FW - 1), o.sp, dt);
      } else steerTo(o, o.x, o.y, 0, dt);
    });
    // carrier
    if (carrier) {
      var c = carrier, sp = c === qb ? qb.sp : 6.3 + (c.rat || 5) * 0.24;
      if (c.stun > 0) sp *= 0.45;
      var fwd = 1, steer = 0;
      if (AUTO) { steer = play.type === 'run' && c.route && c.ri < c.route.length && c.x < L ? 0 : autoSteer(c); }
      else {
        if (BN.key('ArrowLeft') || BN.key('KeyA') || slowTouch) fwd = 0.35;
        steer = (BN.key('ArrowDown') || BN.key('KeyS') ? 1 : 0) - (BN.key('ArrowUp') || BN.key('KeyW') ? 1 : 0);
        if (steerY !== null) steer = clamp((steerY - c.y) / 2.5, -1, 1);
        if (BN.hit('Space')) juke();
      }
      if (c.juke > 0) { c.juke -= dt; c.vx += (sp * 1.1 - c.vx) * Math.min(1, dt * 6); }
      else { c.vx += (sp * fwd - c.vx) * Math.min(1, dt * 4); c.vy += (steer * sp * 0.85 - c.vy) * Math.min(1, dt * 8); }
      if (c.ri !== undefined && play.type === 'run' && c.route && c.ri < c.route.length && c.x < L) { var w2 = c.route[c.ri]; if (Math.abs(w2.y - c.y) > 1 && steer === 0) c.vy += ((w2.y - c.y) * 2 - c.vy) * Math.min(1, dt * 4); if (c.x > w2.x - 0.5) c.ri++; }
    }
    // defense
    var od = M.opp.def;
    def.forEach(function (d) {
      d.stun = Math.max(0, d.stun - dt);
      var sp = d.sp * (d.stun > 0 ? 0.25 : 1);
      // blocked?
      d.blocked = false;
      off.forEach(function (o) { if ((o.role === 'OL' || o.block) && o !== carrier && dist(o, d) < 1.25) { var held = o.role === 'OL' ? (play.type === 'run' ? playT < 1.6 + r.OL.rat * 0.12 : playT < M.protect) : true; if (held) { if (o.role === 'OL') { sp *= 0.12; d.blocked = true; } else sp *= 0.7; } } });
      if (d.blocked && play.type === 'run' && d.role === 'DL') { var lane = carrier ? carrier.y : C + (play.id === 'sweep' ? -12 : 1.5); d.vy += ((d.y >= lane ? 2.4 : -2.4) - d.vy) * Math.min(1, dt * 5); d.vx *= 0.9; return; }
      if (play.type === 'run' && d.role !== 'DL' && playT < d.read) { steerTo(d, d.x + 0.5, d.y, 1.5, dt); }
      else if (carrier) {
        if (play.type === 'run' && d.role !== 'DL' && playT < 1.6) sp *= 0.85;
        sp *= 1.06; var c = carrier, t = Math.min(1.4, dist(d, c) / (d.sp * 1.15));
        steerTo(d, c.x + c.vx * t, c.y + c.vy * t, sp, dt, 6);
      } else if (ball.st === 'air' && dist(d, { x: ball.tx, y: ball.ty }) < 7 + od * 0.3 && d.role !== 'DL') {
        steerTo(d, ball.tx, ball.ty, sp, dt, 7);
      } else if (d.role === 'DL') {
        steerTo(d, qb.x, qb.y, sp, dt, 5);
      } else if (d.man) {
        var m = d.man; d.hist.push({ x: m.x, y: m.y, vx: m.vx, vy: m.vy }); if (d.hist.length > 40) d.hist.shift();
        var lag = Math.min(d.hist.length - 1, Math.round(d.react * 60)), hm = d.hist[d.hist.length - 1 - lag];
        var depth = d.role === 'LB' ? 0.2 : 1.2;
        steerTo(d, hm.x + hm.vx * 0.3 + depth, hm.y + hm.vy * 0.3, sp, dt, 6);
      } else if (d.role === 'S') {
        var deep = null; off.forEach(function (o) { if (o.route && /WR/.test(o.role) && (!deep || o.x > deep.x)) deep = o; });
        var tx = Math.max(L + 11, deep ? deep.x + 4 : L + 12), ty = deep ? C + (deep.y - C) * 0.6 : C;
        steerTo(d, Math.min(tx, 108), ty, sp * 0.9, dt);
      }
    });
    off.forEach(function (o) { integrate(o, dt); o.y = clamp(o.y, -2, FW + 2); o.x = Math.min(o.x, 111); });
    def.forEach(function (d) { integrate(d, dt); d.x = Math.min(d.x, 111); });
    // ball
    if (ball.st === 'held') { ball.x = ball.h.x + 0.4; ball.y = ball.h.y; }
    else if (ball.st === 'air') {
      ball.t += dt; var k = Math.min(1, ball.t / ball.T);
      ball.x = ball.fx + (ball.tx - ball.fx) * k; ball.y = ball.fy + (ball.ty - ball.fy) * k; ball.z = Math.sin(k * Math.PI) * ball.peak;
      if (k >= 1) resolveCatch();
    }
    if (phase !== 'live') return;
    // auto QB
    if (AUTO && qb_hold() && playT > (play.type === 'pass' ? M.autoT : 99)) autoThrow();
    if (!AUTO && qb_hold()) for (var n = 1; n <= 4; n++) if (BN.hit('Digit' + n) || BN.hit('Numpad' + n)) { var ro = off.filter(function (o) { return o.role === ['WR1', 'WR2', 'WR3', 'RB'][n - 1]; })[0]; if (ro && ro.route && !ro.block) throwTo(null, ro); }
    // sack
    if (qb_hold()) {
      for (var i = 0; i < def.length; i++) if (def[i].stun <= 0 && dist(def[i], qb) < 0.95) { M.st.sacks++; endPlay({ kind: 'sack', x: qb.x }); return; }
    }
    // tackles, touchdown, sideline
    if (carrier) {
      var c2 = carrier;
      if (c2.x >= 100) { endPlay({ kind: 'td' }); return; }
      if (c2.y < 0 || c2.y > FW) { endPlay({ kind: 'oob', x: c2.x }); return; }
      for (var j = 0; j < def.length; j++) {
        var d2 = def[j];
        if (d2.stun > 0 || c2.beaten.indexOf(d2) >= 0 || dist(d2, c2) > 0.9 || d2.blocked) continue;
        if (c2.juke > 0) { d2.stun = 0.6; c2.beaten.push(d2); fxText('MISSED!', d2.x, d2.y, '#4ff0d0'); continue; }
        var brk = c2 === qb ? 0.06 : 0.07 + (c2.rat || 5) * 0.022;
        if (Math.random() < brk) { d2.stun = 0.8; c2.beaten.push(d2); c2.stun = 0.3; fxText('BROKEN TACKLE', c2.x, c2.y - 2, '#ffd23f'); BN.audio.noise(0.1, 0.2); continue; }
        endPlay({ kind: 'tackle', x: c2.x }); return;
      }
      c2.stun = Math.max(0, c2.stun - dt);
    }
    camTX = (carrier ? carrier.x : ball.st === 'air' ? ball.x : qb.x) + 6;
  }
  function anyQBKey() { return BN.anyKey(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD', 'KeyW', 'KeyS']); }

  /* autoplay helpers (trailer / screenshots) */
  function autoThrow() {
    var best = null, bs = -1e9;
    off.forEach(function (o) {
      if (!o.route || o.block || o === qb) return;
      var sep = 1e9; def.forEach(function (d) { sep = Math.min(sep, dist(d, o)); });
      var sc = sep * 2 + (o.x - M.spot) * 0.25; if (sc > bs) { bs = sc; best = o; }
    });
    if (best) throwTo(null, best);
  }
  function autoSteer(c) {
    var push = 0; def.forEach(function (d) { var dx = d.x - c.x, dy = d.y - c.y; if (dx > -1 && dx < 9 && Math.abs(dy) < 6) push -= Math.sign(dy || 1) * (9 - dx) / 9; });
    if (c.y < 4) push += 1; if (c.y > FW - 4) push -= 1;
    if (Math.abs(push) > 1.2 && jukeCD <= 0 && Math.random() < 0.02) juke();
    return clamp(push, -1, 1);
  }

  /* ---------------- end of play ---------------- */
  function endPlay(res) {
    phase = 'dead'; deadT = 1.5; carrier && (carrier.vx *= 0.3);
    var L = M.spot, used = 8, msg = '', sub = '', next = null, col = '#f4e3b5';
    if (res.kind === 'td') {
      var gain = 100 - L; M.score[0] += 6; M.st.td++;
      if (carrier.caught) M.st.pyd += gain; else M.st.ryd += gain;
      var pat = Math.random() < 0.88 + ratOf('K') * 0.012; if (pat) M.score[0] += 1;
      msg = 'TOUCHDOWN!'; sub = pat ? 'Extra point is good' : 'Extra point missed'; col = '#ffd23f'; used = 12 + playT * 3;
      confetti(); BN.audio.tone(392, 0.2, 'square', 0.25); setTimeout(function () { BN.audio.tone(523, 0.2, 'square', 0.25); }, 200); setTimeout(function () { BN.audio.tone(659, 0.4, 'square', 0.25); }, 400);
      next = function () { oppPossession(25); };
    } else if (res.kind === 'inc') {
      msg = res.msg; used = 6; next = function () { advanceDown(L); };
    } else if (res.kind === 'int') {
      msg = 'INTERCEPTED'; sub = 'Rival ball'; col = '#ff6b5e'; used = 10; BN.audio.tone(200, 0.4, 'sawtooth', 0.2, 90);
      var at = clamp(res.x, 1, 99); next = function () { oppPossession(clamp(100 - at, 5, 95)); };
    } else {
      var x = res.kind === 'sack' ? res.x : res.x, g2 = Math.round(x - L);
      if (res.kind === 'sack') { msg = 'SACKED'; sub = 'Loss of ' + Math.abs(g2); col = '#ff6b5e'; BN.audio.noise(0.25, 0.3); }
      else { msg = g2 > 0 ? 'Gain of ' + g2 : g2 < 0 ? 'Loss of ' + -g2 : 'No gain'; if (res.kind === 'oob') sub = 'Out of bounds'; }
      if (res.kind !== 'sack') { if (carrier && carrier.caught) M.st.pyd += g2; else M.st.ryd += g2; }
      used = res.kind === 'oob' ? 10 : 26 + playT * 2;
      if (x <= 0) { M.score[1] += 2; msg = 'SAFETY'; sub = 'Two points to the rivals'; col = '#ff6b5e'; next = function () { oppPossession(35); }; }
      else next = function () { advanceDown(clamp(x, 1, 99)); };
    }
    banner = { t: msg.toUpperCase(), s: sub, life: 1.5, max: 1.5, col: col };
    M.after = function () {
      var ev = useClock(used);
      if (ev === 'end') return endRegulation();
      if (ev === 'half') { banner = { t: 'HALFTIME', s: score(), life: 1.8, max: 1.8 }; return later(1.8, function () { oppPossession(25); }); }
      next();
    };
  }
  function advanceDown(x) {
    var L = M.spot; M.spot = x;
    if (x >= M.fd) { M.down = 1; M.fd = Math.min(x + 10, 100); if (x > L) banner = { t: 'FIRST DOWN', s: banner ? banner.t : '', life: 1, max: 1, col: '#4ff0d0' }; }
    else if (++M.down > 4) { banner = { t: 'TURNOVER ON DOWNS', s: '', life: 1.4, max: 1.4, col: '#ff6b5e' }; return later(1.3, function () { oppPossession(clamp(100 - x, 1, 99)); }); }
    setupFormation(); phase = 'call'; showCall();
  }
  function score() { return myTeam().ab + ' ' + M.score[0] + ' – ' + M.score[1] + ' ' + M.opp.ab; }
  var timers = [];
  function later(s, fn) { timers.push({ t: s, fn: fn }); phase = phase === 'live' ? 'dead' : phase; }
  function useClock(s) {
    if (M.ot) return null;
    M.clock -= s;
    if (M.clock > 0) return null;
    if (M.q === 2) { M.q = 3; M.clock = QLEN; M.half2 = true; return 'half'; }
    if (M.q === 4) { M.clock = 0; return 'end'; }
    M.q++; M.clock += QLEN; return null;
  }

  /* ---------------- rival possessions ---------------- */
  function oppPossession(start) {
    if (M.ot && M.otDrives >= 2) return otCheck();
    var me = roster(), r = simDrive(M.opp.off, me.DEF.rat, start);
    M.score[1] += r.pts;
    var text = { TD: 'TOUCHDOWN', FG: 'FIELD GOAL', PUNT: 'Your defense forces a punt', INT: 'INTERCEPTED by your defense!', FUM: 'FUMBLE! Your defense recovers', DOWNS: 'Stopped on 4th down!' }[r.kind];
    var good = r.pts === 0;
    phase = 'opp'; oppCard = { t: 0, max: 3.4, lines: [M.opp.name + ' have the ball at their ' + start, r.plays + ' plays, ' + Math.max(0, r.yds) + ' yards'], res: text, good: good, pts: r.pts };
    BN.audio.tone(good ? 520 : 180, 0.25, 'triangle', 0.18);
    var ev = useClock(r.time);
    oppCard.done = function () {
      if (M.ot) { M.otDrives++; return otCheck(); }
      if (ev === 'end') return endRegulation();
      if (ev === 'half') { banner = { t: 'HALFTIME', s: score(), life: 1.8, max: 1.8 }; return later(1.8, function () { oppPossession(25); }); }
      startDrive(r.next);
    };
  }
  function endRegulation() {
    if (M.score[0] !== M.score[1]) return finish();
    M.ot = 1; M.otDrives = 0;
    banner = { t: 'OVERTIME', s: 'One drive each from the rival 25', life: 2, max: 2, col: '#ffd23f' };
    later(2, function () { M.otDrives = 1; startDrive(75); });
  }
  function otCheck() {
    if (M.score[0] !== M.score[1] || M.ot >= 3) return finish();
    M.ot++; M.otDrives = 0; banner = { t: 'OVERTIME ' + M.ot, s: 'Still level', life: 1.8, max: 1.8 };
    later(1.8, function () { M.otDrives = 1; startDrive(75); });
  }
  // after my OT drive ends, oppPossession is called; mark that the rival's turn is the second drive
  var _opp = oppPossession; oppPossession = function (s) { if (M.ot) { if (M.otDrives >= 2) return otCheck(); return _opp(25); } return _opp(s); };

  /* ---------------- field goals and punts ---------------- */
  function fgDist() { return Math.round(100 - M.spot + 17); }
  function fgRange() { return 38 + ratOf('K') * 2.4; }
  function startFG() {
    hideCall(); phase = 'fg'; off = []; def = []; ball = null;
    var d = fgDist(), k = ratOf('K');
    fg = { d: d, t: 0, needle: 0, speed: 2.4 + d / 22, win: clamp((0.2 + k * 0.03) * (1.25 - d / 70), 0.07, 0.5), kicked: false };
    camTX = Math.min(M.spot + 14, 100);
  }
  function kickFG() {
    if (!fg || fg.kicked) return;
    fg.kicked = true; fg.good = Math.abs(fg.needle) < fg.win; fg.ft = 0; fg.fx = M.spot - 7; fg.miss = fg.good ? 0 : (fg.needle > 0 ? 1 : -1);
    if (AUTO) fg.good = true;
    BN.audio.noise(0.08, 0.3);
  }
  function updateFG(dt) {
    fg.t += dt;
    if (!fg.kicked) { fg.needle = Math.sin(fg.t * fg.speed) * (0.7 + 0.3 * Math.sin(fg.t * 1.3)); if (BN.hit('Space') || BN.hit('Enter') || (AUTO && fg.t > 1.2 && Math.abs(fg.needle) < 0.05)) kickFG(); return; }
    fg.ft += dt;
    if (fg.ft > 1.3 && !fg.done) {
      fg.done = true;
      if (fg.good) { M.score[0] += 3; M.st.fg++; banner = { t: 'IT\'S GOOD!', s: fg.d + ' yard field goal', life: 1.6, max: 1.6, col: '#ffd23f' }; BN.audio.tone(523, 0.3, 'square', 0.22); }
      else banner = { t: 'NO GOOD', s: fg.miss > 0 ? 'Wide right' : 'Wide left', life: 1.6, max: 1.6, col: '#ff6b5e' };
      var spot = M.spot, good = fg.good;
      phase = 'dead'; deadT = 99;
      M.after = null;
      later(1.6, function () {
        fg = null;
        var ev = useClock(6);
        if (ev === 'end') return endRegulation();
        if (ev === 'half') { banner = { t: 'HALFTIME', s: score(), life: 1.8, max: 1.8 }; return later(1.8, function () { oppPossession(25); }); }
        oppPossession(good ? 25 : clamp(100 - (spot - 7), 20, 80));
      });
    }
  }
  function punt() {
    hideCall(); off = []; def = []; ball = null; var net = ri(34, 46) + ratOf('K'), land = M.spot + net;
    var start = land >= 100 ? 20 : clamp(100 - land, 3, 60);
    banner = { t: 'PUNT', s: net + ' yards' + (land >= 100 ? ', touchback' : ''), life: 1.5, max: 1.5 };
    phase = 'dead'; deadT = 99; M.after = null; BN.audio.noise(0.08, 0.3);
    later(1.5, function () {
      var ev = useClock(10);
      if (ev === 'end') return endRegulation();
      if (ev === 'half') { banner = { t: 'HALFTIME', s: score(), life: 1.8, max: 1.8 }; return later(1.8, function () { oppPossession(25); }); }
      oppPossession(start);
    });
  }

  /* ---------------- end of match ---------------- */
  function finish() {
    phase = 'over'; BN.gameplayStop(); M.over = true;
    var s = M.score, win = s[0] > s[1], tie = s[0] === s[1];
    $('ft').textContent = win ? 'Victory!' : tie ? 'Tie game' : 'Defeat';
    $('fs').textContent = myTeam().ab + ' ' + s[0] + ' – ' + s[1] + ' ' + M.opp.ab;
    var t = M.st;
    $('fstats').innerHTML = 'Passing ' + t.comp + '/' + t.att + ', ' + Math.round(t.pyd) + ' yds<br>Rushing ' + Math.round(t.ryd) + ' yds · Touchdowns ' + t.td + (t.fg ? ' · Field goals ' + t.fg : '') + '<br>Interceptions ' + t.int + ' · Sacks taken ' + t.sacks;
    var p = '';
    if (M.kind === 'quick') { p = win ? 'Nice win. Start a career to build a dynasty.' : 'Try a career: train your players and come back stronger.'; }
    else {
      var cp = (win ? 5 : tie ? 3 : 2) + Math.min(3, t.td), playoff = M.kind !== 'reg';
      if (playoff && win) cp += 3;
      C_.cp += cp; p = '+' + cp + ' coach points. ';
      careerAfterGame(win, tie);
      p += C_.lastNote || '';
    }
    $('fp').textContent = p;
    if (AUTO) { setTimeout(function () { hideAll(); quickGame(); }, 2500); }
    show('final', true); setTimeout(function () { $('fnext').focus(); }, 50);
  }

  /* ---------------- career flow ---------------- */
  function careerAfterGame(win, tie) {
    var s = M.score, me = C_.teams[C_.me];
    C_.lastNote = '';
    if (C_.phase === 'reg') {
      var wk = C_.sched[C_.week];
      wk.forEach(function (gm) {
        var a = C_.teams[gm[0]], b = C_.teams[gm[1]];
        if (gm[0] === C_.me || gm[1] === C_.me) { var mine = gm[0] === C_.me; record(me, s[0], s[1]); record(mine ? b : a, s[1], s[0]); }
        else { var r = simGame(a, b); record(a, r[0], r[1]); record(b, r[1], r[0]); }
      });
      C_.week++;
      if (C_.week >= 7) {
        var stn = standings(), seed = stn.findIndex(function (x) { return x.i === C_.me; });
        if (seed < 4) { C_.phase = 'semi'; C_.po = { seeds: stn.slice(0, 4).map(function (x) { return x.i; }) }; C_.lastNote = 'You finished #' + (seed + 1) + ' and made the playoffs!'; }
        else { C_.phase = 'done'; C_.lastNote = 'You finished #' + (seed + 1) + '. Only the top 4 reach the playoffs.'; simPlayoffs(stn.slice(0, 4).map(function (x) { return x.i; })); }
      }
    } else if (C_.phase === 'semi') {
      var sd = C_.po.seeds, other = sd.indexOf(C_.me) === 0 || sd.indexOf(C_.me) === 3 ? [sd[1], sd[2]] : [sd[0], sd[3]];
      var r2 = simGame(C_.teams[other[0]], C_.teams[other[1]]), ow = r2[0] > r2[1] ? other[0] : other[1];
      if (win) { C_.phase = 'final'; C_.po.opp = ow; C_.lastNote = 'On to the Golden Helmet final vs ' + C_.teams[ow].name + '!'; }
      else { C_.phase = 'done'; var lw = oppIndex(); var rf = simGame(C_.teams[lw], C_.teams[ow]); C_.po.champ = rf[0] > rf[1] ? lw : ow; C_.lastNote = 'Knocked out in the semifinal.'; }
    } else if (C_.phase === 'final') {
      C_.phase = 'done'; if (win) { C_.titles++; C_.po.champ = C_.me; C_.lastNote = 'GOLDEN HELMET CHAMPIONS!'; BN.score(C_.titles, 'Titles', true); } else { C_.po.champ = oppIndex(); C_.lastNote = 'So close. Lost the final.'; }
    }
    saveCareer();
  }
  function oppIndex() { return C_.teams.indexOf(M.opp); }
  function simPlayoffs(sd) {
    var a = simGame(C_.teams[sd[0]], C_.teams[sd[3]]), b = simGame(C_.teams[sd[1]], C_.teams[sd[2]]);
    var f1 = a[0] > a[1] ? sd[0] : sd[3], f2 = b[0] > b[1] ? sd[1] : sd[2], f = simGame(C_.teams[f1], C_.teams[f2]);
    C_.po = { seeds: sd, champ: f[0] > f[1] ? f1 : f2 };
  }
  function nextOpp() {
    if (C_.phase === 'reg') { var gm = C_.sched[C_.week].filter(function (x) { return x[0] === C_.me || x[1] === C_.me; })[0]; return gm[0] === C_.me ? gm[1] : gm[0]; }
    if (C_.phase === 'semi') { var sd = C_.po.seeds, i = sd.indexOf(C_.me); return sd[3 - i]; }
    if (C_.phase === 'final') return C_.po.opp;
    return -1;
  }

  var hubTab = 'next';
  function openHub() {
    hideAll(); phase = 'hub'; show('hub', true);
    if (C_.phase === 'done') return openSeasonEnd();
    var me = C_.teams[C_.me];
    $('hubteam').textContent = me.name;
    $('hubseason').textContent = 'Season ' + C_.season + ' · ' + (C_.phase === 'reg' ? 'Week ' + (C_.week + 1) + ' of 7' : C_.phase === 'semi' ? 'Semifinal' : 'Golden Helmet final') + ' · ' + me.w + '-' + me.l + (me.t ? '-' + me.t : '') + (C_.titles ? ' · ' + C_.titles + ' title' + (C_.titles > 1 ? 's' : '') : '');
    $('hubcp').textContent = C_.cp;
    var oi = nextOpp(), o = C_.teams[oi], r = C_.roster;
    $('tab-next').innerHTML = '<div class="vs"><div class="side"><div class="nm">' + esc(me.name) + '</div><div>Offense ' + stars(offRating(r)) + '</div><div>Defense ' + stars(r.DEF.rat) + '</div></div><div class="big">VS</div>' +
      '<div class="side"><div class="nm">' + esc(o.name) + '</div><div>Offense ' + stars(o.off) + '</div><div>Defense ' + stars(o.def) + '</div><div class="note">' + o.w + '-' + o.l + (o.t ? '-' + o.t : '') + '</div></div></div>' +
      '<div class="note">You play every offensive snap. Your defense unit decides how well rivals drive. Train players on the Roster tab with coach points.' + (C_.phase !== 'reg' ? ' Playoff wins give +3 extra points.' : '') + '</div>';
    var rows = standings().map(function (x, n) { var t = x.t; return '<tr class="' + (x.i === C_.me ? 'me ' : '') + (n === 3 ? 'cut' : '') + '"><td>' + (n + 1) + '</td><td>' + esc(t.name) + '</td><td class="n">' + t.w + '</td><td class="n">' + t.l + '</td><td class="n">' + t.t + '</td><td class="n">' + (t.pf - t.pa > 0 ? '+' : '') + (t.pf - t.pa) + '</td></tr>'; }).join('');
    $('tab-table').innerHTML = '<table><tr><th>#</th><th>Team</th><th class="n">W</th><th class="n">L</th><th class="n">T</th><th class="n">+/-</th></tr>' + rows + '</table><div class="note">Top 4 after 7 weeks reach the playoffs. The winner of the final takes the Golden Helmet.</div>';
    renderRoster(); setTab(hubTab);
    $('hubplay').textContent = 'Play ' + (C_.phase === 'reg' ? 'week ' + (C_.week + 1) : C_.phase === 'semi' ? 'semifinal' : 'final');
    setTimeout(function () { $('hubplay').focus(); }, 30);
  }
  function renderRoster() {
    var r = C_.roster;
    $('tab-roster').innerHTML = '<table><tr><th>Pos</th><th>Player</th><th>Age</th><th>Rating</th><th></th></tr>' + POS.map(function (p) {
      var pl = r[p], cost = trainCost(pl.rat), can = pl.rat < 10 && C_.cp >= cost;
      return '<tr><td title="' + POSNAME[p] + '">' + p.replace(/\d/, '') + '</td><td>' + esc(pl.name) + '<div class="note tight">' + POSHELP[p] + '</div></td><td>' + pl.age + '</td><td>' + stars(pl.rat) + '</td><td class="n">' +
        (pl.rat >= 10 ? 'MAX' : '<button class="b sm" data-train="' + p + '"' + (can ? '' : ' disabled') + '>Train ' + cost + '</button>') + '</td></tr>';
    }).join('') + '</table><div class="note">Players over 30 can lose a step each season. Retirements happen at 34.</div>';
    Array.prototype.forEach.call(document.querySelectorAll('[data-train]'), function (b) {
      b.onclick = function () { var p = b.getAttribute('data-train'), pl = C_.roster[p], c = trainCost(pl.rat); if (C_.cp < c || pl.rat >= 10) return; C_.cp -= c; pl.rat++; saveCareer(); BN.audio.tone(660, 0.1, 'square', 0.15, 880); $('hubcp').textContent = C_.cp; renderRoster(); openHubKeep(); };
    });
  }
  function openHubKeep() { var t = hubTab; openHub(); setTab(t); }
  function setTab(t) {
    hubTab = t;
    Array.prototype.forEach.call(document.querySelectorAll('.tabs button'), function (b) { b.classList.toggle('on', b.getAttribute('data-t') === t); });
    ['next', 'table', 'roster'].forEach(function (k) { show('tab-' + k, k === t); });
  }
  Array.prototype.forEach.call(document.querySelectorAll('.tabs button'), function (b) { b.onclick = function () { setTab(b.getAttribute('data-t')); }; });
  $('hubplay').onclick = function () { var oi = nextOpp(); if (oi < 0) return openSeasonEnd(); startMatch(C_.teams[oi], C_.phase); };
  $('hubmenu').onclick = openMenu;

  var draftPick = -1, draftList = [];
  function openSeasonEnd() {
    hideAll(); phase = 'hub'; show('season', true);
    var me = C_.teams[C_.me], champ = C_.teams[C_.po.champ];
    $('sst').textContent = C_.po.champ === C_.me ? 'Champions!' : 'Season ' + C_.season + ' over';
    $('ssp').textContent = me.name + ' went ' + me.w + '-' + me.l + (me.t ? '-' + me.t : '') + '. Golden Helmet: ' + champ.name + '.';
    if (!C_.off) prepOffseason();
    $('ssnews').innerHTML = C_.off.news.map(esc).join('<br>') || 'No changes to your roster.';
    draftList = C_.off.draft; draftPick = -1;
    $('draft').innerHTML = draftList.map(function (d, i) { var cur = C_.roster[d.pos]; return '<button class="pick" data-d="' + i + '"><b>' + esc(d.name) + '</b>' + POSNAME[d.pos] + ', age ' + d.age + '<br>' + stars(d.rat) + '<br><small>replaces ' + esc(cur.name) + ' (' + (cur.rat / 2) + '★)</small></button>'; }).join('') +
      '';
    Array.prototype.forEach.call(document.querySelectorAll('.pick'), function (b) { b.onclick = function () { var i = +b.getAttribute('data-d'); draftPick = draftPick === i ? -1 : i; Array.prototype.forEach.call(document.querySelectorAll('.pick'), function (o) { o.classList.toggle('on', +o.getAttribute('data-d') === draftPick); }); }; });
    $('ssnext').textContent = 'Start season ' + (C_.season + 1);
    saveCareer();
  }
  function prepOffseason() {
    var news = [], r = C_.roster;
    POS.forEach(function (p) {
      var pl = r[p]; pl.age++;
      if (p === 'OL' || p === 'DEF') { if (Math.random() < 0.3 && pl.rat > 2) { pl.rat--; news.push(pl.name + ' lost a starter: ' + p + ' rating drops.'); } return; }
      if (pl.age >= 34) { var nr = player(p, ri(3, 5), ri(21, 23)); news.push(pl.name + ' (' + p + ') retires. Rookie ' + nr.name + ' steps in.'); r[p] = nr; return; }
      if (pl.age >= 31 && Math.random() < 0.5 && pl.rat > 1) { pl.rat--; news.push(pl.name + ' (' + p + ') is slowing down at ' + pl.age + '.'); }
      else if (pl.age <= 25 && Math.random() < 0.4 && pl.rat < 10) { pl.rat++; news.push(pl.name + ' (' + p + ') improved over the summer.'); }
    });
    var opts = ['QB', 'RB', 'WR1', 'WR2', 'WR3', 'K', 'OL', 'DEF'].sort(function () { return Math.random() - 0.5; }).slice(0, 3);
    var draft = opts.map(function (p) { var d = player(p, clamp(ri(4, 7) + (C_.po.champ === C_.me ? -1 : 0), 3, 8), ri(21, 23)); if (p === 'OL') d.name = pick(['Granite Five', 'The Bulldozers', 'Road Graders']); if (p === 'DEF') d.name = pick(['Rookie Blitzers', 'Young Guns D', 'Ballhawks']); return d; });
    C_.teams.forEach(function (t, i) { if (i === C_.me) return; t.off = clamp(t.off + ri(-1, 1), 2, 9); t.def = clamp(t.def + ri(-1, 1), 2, 9); });
    C_.off = { news: news, draft: draft };
  }
  $('ssnext').onclick = function () {
    if (draftPick >= 0) { var d = draftList[draftPick]; C_.roster[d.pos] = d; }
    C_.history.push({ s: C_.season, w: C_.teams[C_.me].w, l: C_.teams[C_.me].l, champ: C_.po.champ === C_.me });
    C_.season++; C_.week = 0; C_.phase = 'reg'; C_.po = null; C_.off = null; C_.cp += 2; C_.sched = makeSchedule();
    C_.teams.forEach(function (t) { t.w = t.l = t.t = t.pf = t.pa = 0; });
    saveCareer(); openHub();
  };

  /* ---------------- menus ---------------- */
  function hideAll() { ['menu', 'teams', 'hub', 'final', 'season', 'call'].forEach(function (i) { show(i, false); }); }
  function openMenu() {
    hideAll(); phase = 'menu'; M = null; show('menu', true);
    var c = BN.load('career', null); C_ = c && c.teams ? c : null;
    show('cont', !!C_);
    $('rec').textContent = C_ ? C_.teams[C_.me].name + ', season ' + C_.season + (C_.titles ? ' · ' + C_.titles + ' Golden Helmet' + (C_.titles > 1 ? 's' : '') : '') : '';
    setTimeout(function () { (C_ ? $('cont') : $('newc')).focus(); }, 30);
    setupDemo();
  }
  $('cont').onclick = function () { openHub(); };
  $('newc').onclick = function () {
    if (C_ && !confirmReplace()) return;
    hideAll(); show('teams', true);
    $('teamgrid').innerHTML = TEAMS.map(function (t, i) { return '<button class="team" data-i="' + i + '"><span class="hel" data-c1="' + t.c1 + '" data-c2="' + t.c2 + '"></span>' + esc(t.name) + '</button>'; }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('.hel'), function (h) { h.style.background = h.getAttribute('data-c1'); h.style.boxShadow = 'inset 0 -6px 0 ' + h.getAttribute('data-c2'); });
    Array.prototype.forEach.call(document.querySelectorAll('.team'), function (b) { b.onclick = function () { newCareer(+b.getAttribute('data-i')); hubTab = 'next'; openHub(); }; });
    setTimeout(function () { document.querySelector('.team').focus(); }, 30);
  };
  var replaceAsk = 0;
  function confirmReplace() {
    if (Date.now() - replaceAsk < 4000) return true;
    replaceAsk = Date.now(); $('rec').textContent = 'This replaces your current career. Press New career again to confirm.'; return false;
  }
  $('teamsback').onclick = openMenu;
  $('quick').onclick = quickGame;
  $('fnext').onclick = function () { hideAll(); if (M && M.kind === 'quick') openMenu(); else openHub(); };
  function quickGame() {
    var ti = ri(0, 7), oi = (ti + ri(1, 7)) % 8;
    quickMe = Object.assign({}, TEAMS[ti], { off: 5, def: 5 }); quickRoster = freshRoster();
    var o = Object.assign({}, TEAMS[oi], { off: 5, def: 5 });
    C_ = null; startMatch(o, 'quick');
  }

  /* ---------------- play calling bar ---------------- */
  function showCall() {
    if (AUTO) { M.autoT = rnd(1.1, 2); later(0.7, function () { if (M.down === 4 && M.spot > 60 && fgDist() <= fgRange()) startFG(); else snap(FORCE || (M.down >= 3 && Math.random() < 0.5 ? PLAYS[ri(0, 3)] : pick(PLAYS))); }); phase = 'call'; return; }
    $('dd').textContent = ddText();
    var html = PLAYS.map(function (p, i) { return '<button class="play" data-p="' + i + '"><canvas width="64" height="30" data-diag="' + i + '"></canvas>' + (i + 1) + ' ' + p.name + '<small>' + p.note + '</small></button>'; }).join('');
    if (M.down === 4) {
      var d = fgDist(), inRange = d <= fgRange();
      html += '<button class="play kick" data-k="punt">P Punt<small>give it away deep</small></button>';
      html += '<button class="play kick" data-k="fg"' + (inRange ? '' : ' disabled') + '>F Field goal<small>' + d + ' yds' + (inRange ? '' : ', out of range') + '</small></button>';
    }
    $('plays').innerHTML = html;
    Array.prototype.forEach.call(document.querySelectorAll('[data-diag]'), drawDiag);
    Array.prototype.forEach.call(document.querySelectorAll('.play'), function (b) {
      b.onclick = function () {
        if (phase !== 'call') return;
        var k = b.getAttribute('data-k');
        if (k === 'punt') return punt();
        if (k === 'fg') return startFG();
        snap(PLAYS[+b.getAttribute('data-p')]);
      };
    });
    show('call', true);
  }
  function hideCall() { show('call', false); }
  function drawDiag(cv2) {
    var p = PLAYS[+cv2.getAttribute('data-diag')], x = cv2.getContext('2d');
    x.fillStyle = '#2b5f3a'; x.fillRect(0, 0, 64, 30);
    x.fillStyle = '#f4e3b5'; x.fillRect(20, 0, 1, 30);
    var spots = { WR1: [19, 4], WR2: [19, 26], WR3: [18, 10], RB: [10, 17] };
    x.strokeStyle = '#ffd23f'; x.lineWidth = 1.5;
    if (p.type === 'pass') Object.keys(p.r).forEach(function (k) {
      var s = spots[k], sx = s[0], sy = s[1], side = sy < 15 ? 1 : -1;
      x.beginPath(); x.moveTo(sx, sy); p.r[k].forEach(function (w) { sx += w[0] * 0.9; sy += w[1] * 0.5 * side; x.lineTo(Math.min(sx, 62), clamp(sy, 1, 29)); }); x.stroke();
    });
    else { var bx = 10, by = 17; x.strokeStyle = '#ff6b5e'; x.beginPath(); x.moveTo(bx, by); p.path.forEach(function (w) { bx += w[0] * 2 + 4; by += w[1] * 0.6; x.lineTo(bx, by); }); x.lineTo(bx + 18, by); x.stroke(); }
    x.fillStyle = '#fff'; [[19, 4], [19, 26], [18, 10], [10, 17], [15, 15]].forEach(function (s) { x.fillRect(s[0] - 1, s[1] - 1, 3, 3); });
  }
  window.addEventListener('keydown', function (e) {
    if (phase === 'call' && !AUTO) {
      var n = parseInt(e.key, 10);
      if (n >= 1 && n <= PLAYS.length) { e.preventDefault(); snap(PLAYS[n - 1]); BN.endFrame(); }
      else if (M.down === 4 && (e.key === 'p' || e.key === 'P')) punt();
      else if (M.down === 4 && (e.key === 'f' || e.key === 'F') && fgDist() <= fgRange()) startFG();
    }
  });

  /* ---------------- effects ---------------- */
  function fxText(t, x, y, col) { fx.push({ k: 't', t: t, x: x, y: y, col: col, life: 1, max: 1 }); }
  function confetti() { for (var i = 0; i < 70; i++) fx.push({ k: 'c', x: rnd(0, LW), y: rnd(-60, 0), vx: rnd(-20, 20), vy: rnd(30, 90), col: pick(['#ffd23f', '#f4e3b5', myTeam().c1, myTeam().c2]), life: 2.4, max: 2.4 }); }

  /* ---------------- drawing ---------------- */
  function sx(x) { return Math.round((x - camX) * PX + LW * 0.36); }
  function sy(y) { return Math.round(TOPY + y * PY); }
  function drawField() {
    g.fillStyle = '#10301c'; g.fillRect(0, 0, LW, LH);
    // stands and crowd
    g.fillStyle = '#1b2430'; g.fillRect(0, 0, LW, TOPY - 6);
    var mt = myTeam(), ot = M ? M.opp : TEAMS[1];
    crowd.forEach(function (p) {
      var x = ((p.x - camX * 2.2) % LW + LW) % LW, jump = (phase === 'dead' && banner && /TOUCH|GOOD/.test(banner.t)) ? Math.abs(Math.sin(time * 9 + p.ph)) * 2 : Math.sin(time * 2 + p.ph) > 0.95 ? 1 : 0;
      g.fillStyle = p.c < 0.35 ? mt.c1 : p.c < 0.55 ? ot.c1 : p.c < 0.7 ? '#e0c8a0' : p.c < 0.85 ? '#8a6a50' : '#d0d6e0';
      g.fillRect(x, p.y - jump, 3, 3);
    });
    g.fillStyle = '#0b1610'; g.fillRect(0, TOPY - 7, LW, 4);
    // grass
    var x0 = Math.floor(camX - 30), x1 = Math.ceil(camX + 40);
    for (var yd = Math.floor(x0 / 5) * 5; yd < x1; yd += 5) {
      g.fillStyle = (Math.floor(yd / 5) & 1) ? '#2e7d3c' : '#348a43';
      g.fillRect(sx(yd), sy(-3), PX * 5 + 1, sy(FW + 3) - sy(-3));
    }
    // end zones
    [[-10, 0, mt], [100, 110, ot]].forEach(function (e) {
      var a = sx(e[0]), b = sx(e[1]);
      if (b < 0 || a > LW) return;
      g.fillStyle = e[2].c1; g.globalAlpha = 0.85; g.fillRect(a, sy(0), b - a, sy(FW) - sy(0)); g.globalAlpha = 1;
      g.save(); g.translate((a + b) / 2, (sy(0) + sy(FW)) / 2); g.rotate(e[0] < 0 ? -Math.PI / 2 : Math.PI / 2);
      g.fillStyle = e[2].c2; g.font = 'bold 22px ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e[2].ab, 0, 1); g.restore();
    });
    // lines
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.fillRect(0, sy(0) - 1, LW, 2); g.fillRect(0, sy(FW), LW, 2);
    for (var y2 = Math.floor(x0 / 5) * 5; y2 <= x1; y2 += 5) {
      if (y2 < -10 || y2 > 110) continue;
      var X = sx(y2);
      g.fillStyle = y2 === 0 || y2 === 100 ? '#fff' : 'rgba(255,255,255,.75)';
      if (y2 % 5 === 0 && y2 >= 0 && y2 <= 100) g.fillRect(X, sy(0), y2 % 10 === 0 || y2 === 0 || y2 === 100 ? 2 : 1, sy(FW) - sy(0));
      if (y2 === -10 || y2 === 110) g.fillRect(X, sy(0), 2, sy(FW) - sy(0));
      if (y2 > 0 && y2 < 100 && y2 % 10 === 0) {
        var n = y2 > 50 ? 100 - y2 : y2; g.fillStyle = 'rgba(255,255,255,.8)'; g.font = 'bold 10px ui-monospace, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(n), X + 1, sy(9)); g.fillText(String(n), X + 1, sy(FW - 9));
      }
    }
    g.fillStyle = 'rgba(255,255,255,.6)';
    for (var h = Math.max(0, x0); h < Math.min(100, x1); h++) { var hx = sx(h); g.fillRect(hx, sy(20), 1, 2); g.fillRect(hx, sy(FW - 20), 1, 2); g.fillRect(hx, sy(0.6), 1, 2); g.fillRect(hx, sy(FW - 0.6), 1, 2); }
    // goal posts
    [-10, 110].forEach(function (gx) { var X = sx(gx); if (X < -20 || X > LW + 20) return; g.fillStyle = '#ffd23f'; g.fillRect(X - 1, sy(C - 3), 3, sy(C + 3) - sy(C - 3)); g.fillRect(X - 1, sy(C) - 16, 2, 16); g.fillRect(X - 6, sy(C - 3) - 18, 2, 18); g.fillRect(X + 4, sy(C + 3) - 18, 2, 18); });
    // scrimmage and first down lines
    if (M && (phase === 'call' || phase === 'live' || phase === 'dead') && !M.over) {
      g.fillStyle = 'rgba(80,160,255,.9)'; g.fillRect(sx(M.spot), sy(0), 2, sy(FW) - sy(0));
      if (M.fd < 100) { g.fillStyle = 'rgba(255,210,63,.95)'; g.fillRect(sx(M.fd), sy(0), 2, sy(FW) - sy(0)); }
    }
    g.fillStyle = '#0b1610'; g.fillRect(0, sy(FW) + 8, LW, LH);
    g.fillStyle = '#1b2430'; g.fillRect(0, sy(FW) + 10, LW, LH);
  }
  function drawMan(p, tm, face) {
    var x = sx(p.x), y = sy(p.y);
    if (x < -10 || x > LW + 10) return;
    var run = Math.hypot(p.vx, p.vy) > 0.6, f = run ? Math.floor(p.ph) & 1 : 0;
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(x - 4, y, 8, 2);
    if (p.stun > 0 && p.side === 1) { g.globalAlpha = 0.6; }
    // legs
    g.fillStyle = tm.c2 === '#ffffff' ? '#d8d8d8' : tm.c2;
    g.fillRect(x - 2 + (f ? -1 : 0), y - 4, 2, 4); g.fillRect(x + 1 + (f ? 1 : 0), y - 4, 2, 4);
    // body
    g.fillStyle = tm.c1; g.fillRect(x - 3, y - 9, 7, 5);
    g.fillStyle = tm.c2; g.fillRect(x - 3, y - 8, 7, 1);
    // helmet
    g.fillStyle = tm.c1; g.fillRect(x - 2, y - 13, 5, 4);
    g.fillStyle = tm.c2; g.fillRect(x - 2, y - 13, 5, 1);
    g.fillStyle = '#ddd'; g.fillRect(face > 0 ? x + 2 : x - 3, y - 11, 2, 1);
    // arms
    g.fillStyle = '#c99a6b'; g.fillRect(x - 4, y - 8, 1, 3); g.fillRect(x + 4, y - 8, 1, 3);
    g.globalAlpha = 1;
  }
  function drawBall() {
    if (!ball || ball.st === 'held' && !ball.h) return;
    var x = sx(ball.x), y = sy(ball.y) - (ball.st === 'held' ? 7 : 6) - Math.round(ball.z * 2.2);
    if (ball.st === 'air') { g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(sx(ball.x) - 1, sy(ball.y), 3, 1); }
    g.fillStyle = '#7a3f1d'; g.fillRect(x - 2, y - 1, 4, 3); g.fillStyle = '#fff'; g.fillRect(x - 1, y, 2, 1);
  }
  function drawAim() {
    if (!aim || !qb_hold()) return;
    var ax = sx(qb.x), ay = sy(qb.y) - 8, bx = sx(aim.x), by = sy(aim.y), d = Math.hypot(aim.x - qb.x, aim.y - qb.y), pk = Math.min(14, 2 + d * 0.28) * 2.2;
    g.fillStyle = '#fff';
    for (var i = 1; i < 14; i++) { var k = i / 14, x = ax + (bx - ax) * k, y = ay + (by - ay) * k - Math.sin(k * Math.PI) * pk; if (i % 2) g.fillRect(Math.round(x), Math.round(y), 2, 2); }
    g.fillStyle = '#ffd23f'; g.fillRect(bx - 4, by, 9, 1); g.fillRect(bx, by - 4, 1, 9);
  }
  function drawFG() {
    if (!fg) return;
    var hx = fg.fx !== undefined ? fg.fx : M.spot - 7;
    if (fg.kicked) {
      var k = Math.min(1, fg.ft / 1.1), tx = 110, ty = C + fg.miss * 5 + (fg.good ? 0 : fg.miss * 2);
      var bx = hx + (tx - hx) * k, by = C + (ty - C) * k, z = Math.sin(k * Math.PI * 0.8) * 22 + k * 8;
      g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(sx(bx), sy(by), 3, 1);
      g.fillStyle = '#7a3f1d'; g.fillRect(sx(bx) - 1, sy(by) - 4 - z * 2, 4, 3);
      camTX = bx + 6;
    } else { g.fillStyle = '#7a3f1d'; g.fillRect(sx(hx) - 1, sy(C) - 4, 4, 3); }
  }
  function render() {
    camX += (camTX - camX) * 0.08;
    camX = clamp(camX, -10 + LW * 0.36 / PX - 2, 110 - LW * 0.64 / PX + 2);
    drawField();
    if (M && !M.over && (phase === 'call' || phase === 'live' || phase === 'dead')) {
      var all = off.map(function (o) { return [o, myTeam(), 1]; }).concat(def.map(function (d) { return [d, oppKit(), -1]; }));
      all.sort(function (a, b) { return a[0].y - b[0].y; }).forEach(function (a) { drawMan(a[0], a[1], a[2]); });
      if (ball && ball.st === 'held' && phase !== 'call' && carrier && ball.h === carrier) { var cxp = sx(carrier.x), cyp = sy(carrier.y); g.strokeStyle = '#ffd23f'; g.strokeRect(cxp - 5.5, cyp + 0.5, 11, 2); }
      drawBall(); drawAim();
      if (ball && ball.st === 'air') { g.fillStyle = 'rgba(255,210,63,.7)'; g.fillRect(sx(ball.tx) - 3, sy(ball.ty), 7, 1); }
    }
    if (phase === 'fg' || (fg && fg.kicked)) {
      // kicker and holder
      var hx = M.spot - 7; drawMan({ x: hx - 1.5, y: C, vx: 0, vy: 0, ph: 0 }, myTeam(), 1); drawMan({ x: hx + 0.6, y: C + 1, vx: 0, vy: 0, ph: 0 }, myTeam(), 1); drawFG();
    }
    // fx
    fx.forEach(function (f) { if (f.k === 'c') { g.fillStyle = f.col; g.fillRect(Math.round(f.x), Math.round(f.y), 2, 2); } });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(low, 0, 0, W, H);
    // text effects at full resolution
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    fx.forEach(function (f) { if (f.k === 't') { var p = toStage(f.x, f.y); ctx.globalAlpha = Math.min(1, f.life * 2); ctx.font = '900 16px ui-monospace, monospace'; ctx.fillStyle = '#000'; ctx.fillText(f.t, p.x + 2, p.y - 40 - (1 - f.life) * 30 + 2); ctx.fillStyle = f.col; ctx.fillText(f.t, p.x, p.y - 40 - (1 - f.life) * 30); ctx.globalAlpha = 1; } });
    if (M && !BN.params.get('clean')) hud();
    if (banner) {
      var a = Math.min(1, banner.life * 3, (banner.max - banner.life) * 6 + 0.3);
      ctx.globalAlpha = a; ctx.fillStyle = 'rgba(5,12,8,.75)'; ctx.fillRect(0, 200, W, banner.s ? 104 : 80);
      ctx.font = '900 46px ui-monospace, monospace'; ctx.fillStyle = '#000'; ctx.fillText(banner.t, W / 2 + 4, 242 + 4); ctx.fillStyle = banner.col || '#f4e3b5'; ctx.fillText(banner.t, W / 2, 242);
      if (banner.s) { ctx.font = '700 18px ui-monospace, monospace'; ctx.fillStyle = '#f4e3b5'; ctx.fillText(banner.s, W / 2, 284); }
      ctx.globalAlpha = 1;
    }
    if (phase === 'opp' && oppCard) drawOppCard();
    if (phase === 'fg' && fg && !fg.kicked) drawMeter();
    if (phase === 'live' && qb_hold() && playT < 2.5 && !AUTO && M.tips < 3) { ctx.font = '700 15px ui-monospace, monospace'; ctx.fillStyle = 'rgba(244,227,181,' + (0.9 - playT * 0.3) + ')'; ctx.fillText(BN.touch ? 'Drag back and let go to throw · tap a receiver for a quick pass' : 'Drag back with the mouse to throw · or press 1–4', W / 2, H - 30); }
  }
  function hud() {
    var mt = myTeam();
    ctx.fillStyle = 'rgba(5,12,8,.85)'; ctx.fillRect(10, 8, 360, 40);
    ctx.fillStyle = mt.c1; ctx.fillRect(10, 8, 8, 40); ctx.fillStyle = M.opp.c1; ctx.fillRect(362, 8, 8, 40);
    ctx.textAlign = 'left'; ctx.font = '900 20px ui-monospace, monospace'; ctx.fillStyle = '#f4e3b5';
    ctx.fillText(mt.ab + ' ' + M.score[0], 26, 29);
    ctx.textAlign = 'right'; ctx.fillText(M.score[1] + ' ' + M.opp.ab, 352, 29);
    ctx.textAlign = 'center'; ctx.font = '700 14px ui-monospace, monospace'; ctx.fillStyle = '#ffd23f';
    var cl = Math.max(0, Math.ceil(M.clock)), q = M.ot ? 'OT' : 'Q' + M.q;
    ctx.fillText(q + ' ' + Math.floor(cl / 60) + ':' + ('0' + cl % 60).slice(-2), 190, 29);
    if (phase === 'live' || phase === 'dead' || phase === 'fg') { ctx.textAlign = 'right'; ctx.font = '800 14px ui-monospace, monospace'; ctx.fillStyle = 'rgba(5,12,8,.85)'; var t = ddText(), w = ctx.measureText(t).width + 20; ctx.fillRect(W - 10 - w, 8, w, 30); ctx.fillStyle = '#f4e3b5'; ctx.fillText(t, W - 20, 24); }
  }
  function drawOppCard() {
    var c = oppCard, a = Math.min(1, c.t * 4);
    ctx.globalAlpha = a; ctx.fillStyle = 'rgba(5,12,8,.82)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#14211a'; ctx.fillRect(W / 2 - 260, 150, 520, 230); ctx.strokeStyle = '#f4e3b5'; ctx.lineWidth = 3; ctx.strokeRect(W / 2 - 260, 150, 520, 230);
    ctx.fillStyle = M.opp.c1; ctx.fillRect(W / 2 - 260, 150, 520, 8);
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffd23f'; ctx.font = '800 13px ui-monospace, monospace'; ctx.fillText('RIVAL DRIVE · YOUR DEFENSE ON THE FIELD', W / 2, 184);
    ctx.font = '700 17px ui-monospace, monospace'; ctx.fillStyle = '#dfe8da';
    c.lines.forEach(function (l, i) { if (c.t > 0.4 + i * 0.5) ctx.fillText(l, W / 2, 228 + i * 30); });
    if (c.t > 1.6) { ctx.font = '900 30px ui-monospace, monospace'; ctx.fillStyle = c.good ? '#4ff0d0' : '#ff6b5e'; ctx.fillText(c.res, W / 2, 314); ctx.font = '700 15px ui-monospace, monospace'; ctx.fillStyle = '#f4e3b5'; ctx.fillText(score(), W / 2, 350); ctx.font = '600 12px ui-monospace, monospace'; ctx.fillStyle = '#8fa58a'; ctx.fillText('tap to continue', W / 2, 372); }
    ctx.globalAlpha = 1;
  }
  function drawMeter() {
    var x = W / 2 - 200, y = H - 110, w = 400;
    ctx.fillStyle = 'rgba(5,12,8,.85)'; ctx.fillRect(x - 20, y - 50, w + 40, 110);
    ctx.textAlign = 'center'; ctx.font = '800 16px ui-monospace, monospace'; ctx.fillStyle = '#f4e3b5'; ctx.fillText(fg.d + ' yard field goal · tap or Space in the green', W / 2, y - 26);
    ctx.fillStyle = '#5a2020'; ctx.fillRect(x, y, w, 24);
    ctx.fillStyle = '#2f9a4c'; ctx.fillRect(x + w / 2 - fg.win * w / 2, y, fg.win * w, 24);
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(x + w / 2 + fg.needle * w / 2 - 3, y - 6, 6, 36);
  }

  /* ---------------- menu backdrop ---------------- */
  function setupDemo() { camTX = 50; }

  /* ---------------- main loop ---------------- */
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (BN.paused) dt = 0;
    time += dt;
    for (var i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { var fn = timers[i].fn; timers.splice(i, 1); fn(); } }
    if (banner) { banner.life -= dt; if (banner.life <= 0) banner = null; }
    fx.forEach(function (f) { f.life -= dt; if (f.k === 'c') { f.x += f.vx * dt; f.y += f.vy * dt; } }); fx = fx.filter(function (f) { return f.life > 0; });
    if (phase === 'intro' && !banner) { phase = 'x'; M.next(); }
    if (phase === 'live') updateLive(dt);
    else if (phase === 'dead') {
      off.concat(def).forEach(function (p) { p.vx *= 0.9; p.vy *= 0.9; integrate(p, dt); });
      if (ball && ball.st === 'held' && ball.h) { ball.x = ball.h.x + 0.4; ball.y = ball.h.y; }
      deadT -= dt; if (deadT <= 0 && M.after) { var f2 = M.after; M.after = null; f2(); }
    } else if (phase === 'opp' && oppCard) { oppCard.t += dt; if (oppCard.t >= oppCard.max || (oppCard.t > 1.2 && (BN.hit('Space') || BN.hit('Enter')))) { var d = oppCard.done; oppCard = null; d(); } }
    else if (phase === 'fg' || (fg && fg.kicked)) updateFG(dt);
    if (phase === 'menu' || phase === 'hub') camTX = 50 + Math.sin(time * 0.15) * 30;
    render();
    BN.endFrame();
    requestAnimationFrame(frame);
  }

  if (AUTO) window.__ed = function () { return M && { score: M.score, st: M.st, q: M.q, clock: M.clock, over: M.over }; };
  BN.ready(function () {
    if (AUTO) { hideAll(); quickGame(); }
    else openMenu();
    BN.loaded();
    requestAnimationFrame(frame);
  });
  // count throws for the tip line
  var _snap = snap; snap = function (p) { _snap(p); M.tips = (M.tips || 0) + (p.type === 'pass' ? 1 : 0); if (p.type === 'run') M.st.runs = (M.st.runs || 0) + 1; };
})();
