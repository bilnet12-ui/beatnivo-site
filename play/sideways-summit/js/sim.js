/* Sideways Summit: game simulation (no rendering): car on the track, barrier
   collisions, the drift scoring loop and a simple AI driver for demos.
   Runs at a fixed 60 Hz. Emits events the renderer/audio turn into juice. */
(function (G) {
  'use strict';
  var SS = G.SS = G.SS || {};
  var T = SS.track, CP = SS.carParams;
  var DEG = 180 / Math.PI;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  var SCORE = {
    base: 240,           // points per second at 100 km/h in the sweet angle zone
    minSpeed: 8,         // m/s (about 29 km/h)
    minAngle: 12, sweetLo: 30, sweetHi: 65, spinAngle: 110,
    linkGrace: 1.1,      // seconds a drift may pause and still continue the chain
    multStep: 2.6,       // seconds of drifting per multiplier step
    proxRange: 2.4,      // metres from the barrier that count as close
    crashImpact: 10.5    // m/s into a wall = heavy crash
  };

  function Sim() {
    this.car = new SS.Car();
    this.events = [];
    this.loc = null;
    this.resetCar(T.start);
    this.total = 0;
    this.resetScore();
    this.stats = { best: 0, longest: 0, clips: 0, banks: 0 };
  }

  Sim.prototype.resetScore = function () {
    this.chain = { on: false, pts: 0, combo: 0, mult: 1, idle: 0, side: 0, time: 0, angleSum: 0, sideTime: 0 };
    this.angle = 0; this.drifting = false; this.prox = 0; this.wallTapCd = 0;
    this.zoneArmed = T.zones.map(function () { return true; });
  };

  Sim.prototype.resetCar = function (i, speed) {
    var p = T.pts[((i % T.n) + T.n) % T.n];
    this.car.reset(p.x, p.z, Math.atan2(p.tx, p.tz), speed || 0);
    this.car.y = p.y;
    this.loc = T.locate(p.x, p.z, p.s);
    this.lastSafe = p.s;
    this.contact = 0;
  };

  // Reset onto the road where the car is now (R key).
  Sim.prototype.respawn = function () {
    if (this.chain.on && this.chain.pts > 0) this.fail('reset');
    this.resetCar(this.loc ? this.loc.i : T.start);
    this.events.push({ t: 'respawn' });
  };

  Sim.prototype.fail = function (why) {
    var c = this.chain;
    if (c.on && c.pts > 1) this.events.push({ t: 'lost', why: why, pts: Math.round(c.pts * c.mult) });
    this.chain = { on: false, pts: 0, combo: 0, mult: 1, idle: 0, side: 0, time: 0, angleSum: 0, sideTime: 0 };
  };

  Sim.prototype.bank = function () {
    var c = this.chain;
    var pts = Math.round(c.pts * c.mult);
    if (pts > 0) {
      this.total += pts;
      this.stats.banks++;
      this.stats.best = Math.max(this.stats.best, pts);
      this.stats.longest = Math.max(this.stats.longest, c.time);
      this.events.push({ t: 'bank', pts: pts, mult: c.mult, time: c.time });
    }
    this.chain = { on: false, pts: 0, combo: 0, mult: 1, idle: 0, side: 0, time: 0, angleSum: 0, sideTime: 0 };
  };

  Sim.prototype.step = function (dt, inp, scoring) {
    var car = this.car;
    var loc = this.loc;
    var grade = T.grade(loc.i) * (car.u >= 0 ? 1 : 1);
    // grade along heading (sign by heading vs track direction)
    var f = car.fwd();
    var dirDot = f[0] * loc.p.tx + f[1] * loc.p.tz;
    car.step(dt, inp, grade * dirDot);
    loc = this.loc = T.locate(car.x, car.z, loc.i);
    car.y = loc.y;
    car.pitch = Math.atan(T.grade(loc.i) * dirDot);

    this.collide(dt);
    if (scoring !== false) this.score(dt);
    // camera/fx helpers
    var ev = car.events; for (var k = 0; k < ev.length; k++) this.events.push({ t: ev[k] }); ev.length = 0;
  };

  Sim.prototype.corners = function () {
    var c = this.car, L = CP.halfL, W = CP.halfW;
    return [[L, W, 'fl'], [L, -W, 'fr'], [-L, W, 'rl'], [-L, -W, 'rr']].map(function (q) {
      var p = c.point(q[0], q[1]); return { x: p[0], z: p[1], k: q[2], rear: q[0] < 0 };
    });
  };

  Sim.prototype.collide = function (dt) {
    var car = this.car, p = this.loc.p, lim = T.WALL - 0.12;
    var cs = this.corners(), worst = null, wl = 0;
    var minGap = 99, gapRear = false;
    for (var k = 0; k < cs.length; k++) {
      var q = cs[k];
      var lat = (q.x - p.x) * p.nx + (q.z - p.z) * p.nz;
      var gap = lim - Math.abs(lat);
      if (gap < minGap) { minGap = gap; gapRear = q.rear; this.gapSide = lat > 0 ? 1 : -1; }
      if (gap < 0 && -gap > wl) { wl = -gap; worst = { q: q, side: lat > 0 ? 1 : -1 }; }
    }
    this.wallGap = minGap; this.wallGapRear = gapRear;
    this.contact = Math.max(0, this.contact - dt);
    if (!worst) return;
    var nx = -worst.side * p.nx, nz = -worst.side * p.nz; // inward normal
    car.x += nx * wl; car.z += nz * wl;
    var rx = worst.q.x - car.x, rz = worst.q.z - car.z;
    var vcx = car.vx + car.w * rz, vcz = car.vz - car.w * rx;
    var vn = vcx * nx + vcz * nz;
    if (vn >= 0) return;
    var rn = rz * nx - rx * nz;
    var e = 0.22;
    var J = -(1 + e) * vn / (1 / CP.mass + rn * rn / CP.inertia);
    // friction along the wall: scrape, not a dead stop (stronger the harder the hit)
    var tx = -nz, tz = nx, vt = vcx * tx + vcz * tz;
    var impact = -vn;
    var mu = 0.18 + Math.min(0.35, impact / 40);
    var Jt = -clamp(vt * CP.mass * 0.5, -mu * J, mu * J);
    car.impulse(nx * J + tx * Jt, nz * J + tz * Jt, worst.q.x, worst.q.z);
    var hard = impact > SCORE.crashImpact;
    if (impact > 1.2 || this.contact <= 0) {
      this.events.push({ t: 'wall', x: worst.q.x, z: worst.q.z, y: car.y, impact: impact, rear: worst.q.rear, hard: hard, nx: nx, nz: nz });
    }
    this.contact = 0.12;
    if (hard) { this.fail('crash'); this.events.push({ t: 'crash', impact: impact }); }
    else if (this.chain.on && this.drifting && worst.q.rear && impact < 5 && this.wallTapCd <= 0) {
      this.wallTapCd = 1.5;
      var bonus = Math.round(120 + car.speed() * 4);
      this.chain.pts += bonus; this.chain.combo += 0.6;
      this.events.push({ t: 'bonus', kind: 'WALL TAP', pts: bonus });
    }
  };

  Sim.prototype.score = function (dt) {
    var car = this.car, c = this.chain, S = SCORE;
    var spd = car.speed();
    var beta = car.beta() * DEG;
    var a = Math.abs(beta);
    this.angle = a;
    this.wallTapCd = Math.max(0, this.wallTapCd - dt);

    // spin out: travelling sideways/backwards
    if (spd > 4 && a > S.spinAngle) {
      if (c.on) { this.fail('spin'); this.events.push({ t: 'spin' }); }
      this.drifting = false;
      return;
    }

    var drift = spd > S.minSpeed && a >= S.minAngle;
    this.drifting = drift;
    this.prox = 0;
    if (drift) {
      var af = a < S.sweetLo ? 0.35 + 0.65 * (a - S.minAngle) / (S.sweetLo - S.minAngle)
        : a <= S.sweetHi ? 1 : Math.max(0.45, 1 - (a - S.sweetHi) / 50);
      var sf = spd * 3.6 / 100;
      var gap = this.wallGap;
      var prox = gap < S.proxRange ? 1 + (S.proxRange - Math.max(0, gap)) / S.proxRange : 1;
      this.prox = prox > 1 ? (prox - 1) : 0;
      if (!c.on) { c.on = true; c.pts = 0; c.combo = 0; c.mult = 1; c.time = 0; c.side = Math.sign(beta); c.sideTime = 0; this.events.push({ t: 'start' }); }
      c.idle = 0;
      c.time += dt;
      c.pts += S.base * af * sf * prox * dt;
      var sweet = a >= S.sweetLo && a <= S.sweetHi;
      c.combo += dt * (sweet ? 1.25 : 0.7) * (prox > 1 ? 1.3 : 1);
      // switchback / manji: drift flips to the other side
      var side = Math.sign(beta);
      if (side !== c.side) {
        if (c.sideTime > 0.45) {
          var sb = Math.round(150 + spd * 5);
          c.pts += sb; c.combo += 1.2;
          this.events.push({ t: 'bonus', kind: 'SWITCHBACK', pts: sb });
        }
        c.side = side; c.sideTime = 0;
      }
      c.sideTime += dt;
      this.checkZones(spd);
    } else if (c.on) {
      c.idle += dt;
      // pausing between linked corners keeps the chain alive for a moment
      if (c.idle > S.linkGrace || spd < 3) this.bank();
    }
    if (c.on) {
      var m = Math.min(5, 1 + Math.floor(c.combo / S.multStep));
      if (m > c.mult) this.events.push({ t: 'mult', mult: m });
      c.mult = m;
      c.progress = m >= 5 ? 1 : (c.combo / S.multStep) % 1;
    }
    // re-arm zones far behind the car
    for (var z = 0; z < T.zones.length; z++) {
      if (!this.zoneArmed[z]) {
        var d = Math.abs(this.loc.i - T.zones[z].s0); d = Math.min(d, T.n - d);
        if (d > 300) this.zoneArmed[z] = true;
      }
    }
  };

  Sim.prototype.checkZones = function (spd) {
    var i = this.loc.i, zs = T.zones, p = this.loc.p;
    for (var k = 0; k < zs.length; k++) {
      var z = zs[k];
      if (!this.zoneArmed[k] || i < z.s0 - 2 || i > z.s1 + 2) continue;
      var cs = this.corners(), hit = null;
      for (var j = 0; j < 4; j++) {
        var lat = ((cs[j].x - p.x) * p.nx + (cs[j].z - p.z) * p.nz) * z.side;
        if (lat > T.HALF - 1.9) { if (!hit || cs[j].rear) hit = cs[j]; }
      }
      if (hit) {
        this.zoneArmed[k] = false;
        var pts = Math.round((hit.rear ? 420 : 300) * (0.6 + spd * 3.6 / 250));
        this.chain.pts += pts; this.chain.combo += 1;
        this.stats.clips++;
        this.events.push({ t: 'zone', id: k, kind: hit.rear ? 'REAR CLIP' : 'CLIP', pts: pts });
      }
    }
  };

  /* AI driver: aims at a point ahead on the road, picks a speed for the
     upcoming curvature and throws the car sideways into real corners. */
  Sim.prototype.ai = function (dt) {
    var car = this.car, i = this.loc.i, spd = car.speed();
    var look = Math.round(7 + spd * 0.55);
    var curvAhead = 0, maxC = 0, dir = 0;
    for (var k = 6; k < 46; k += 2) { var cv = T.pts[(i + k) % T.n].curv; curvAhead += cv; if (Math.abs(cv) > Math.abs(maxC)) maxC = cv; }
    var q = T.pts[(i + look) % T.n];
    var off = -Math.sign(maxC) * Math.min(3.2, Math.abs(maxC) * 120); // swing wide on entry
    var tx = q.x + q.nx * off, tz = q.z + q.nz * off;
    var dx = tx - car.x, dz = tz - car.z;
    var f = car.fwd();
    var lx = Math.cos(car.psi), lz = -Math.sin(car.psi);
    var ang = Math.atan2(dx * lx + dz * lz, dx * f[0] + dz * f[1]); // + = target to the left
    // steer relative to velocity direction during a slide so the assist does the counter-steer
    var beta = car.beta();
    var steer = clamp((ang + beta * 0.35) * 2.2, -1, 1);
    var target = Math.sqrt(9.81 * 1.1 / Math.max(0.004, Math.abs(maxC))) * 0.95;
    target = Math.min(target, 34);
    var throttle = spd < target ? 1 : 0.35;
    var brake = spd > target + 3 ? 0.8 : 0;
    var hand = 0;
    this._aiHb = Math.max(0, (this._aiHb || 0) - dt);
    if (Math.abs(maxC) > 0.018 && Math.abs(beta) < 0.25 && spd > 12 && this._aiHb <= 0 && Math.sign(ang) === -Math.sign(maxC)) { this._aiHb = 1.6; this._aiHbOn = 0.28; }
    if (this._aiHbOn > 0) { this._aiHbOn -= dt; hand = 1; throttle = 0.4; }
    if (Math.abs(beta) > 0.2) throttle = Math.abs(beta) > 0.95 ? 0.35 : 0.8;
    return { throttle: throttle, brake: brake, steer: steer, hand: hand };
  };

  SS.Sim = Sim; SS.SCORE = SCORE;
})(typeof window !== 'undefined' ? window : globalThis);
