/* Sideways Summit: arcade-sim car physics (pure maths, no rendering).
   Two-axle "bicycle" model with load transfer, a Pacejka-like lateral tyre
   curve, a friction circle on the driven rear axle, a handbrake that kills
   rear lateral grip, and a counter-steer assist that keeps long drifts
   controllable. Stepped at a fixed 60 Hz by the game loop.

   Frame: heading psi; forward f = (sin psi, cos psi), left l = (cos psi, -sin psi)
   in world (x, z). Positive yaw rate turns left. Positive steer = left. */
(function (G) {
  'use strict';
  var SS = G.SS = G.SS || {};

  var P = {
    mass: 1250, inertia: 1750, a: 1.18, b: 1.42, h: 0.48,
    wheelR: 0.32, halfW: 0.92, halfL: 2.15,
    muF: 1.12, muR: 1.02, B: 9.5, C: 1.35,
    steerMax: 0.62, steerRate: 4.2,
    idle: 950, redline: 7800, limiter: 7900,
    gears: [3.35, 2.25, 1.68, 1.32, 1.06, 0.86], reverse: 3.2, final: 4.0, eff: 0.86,
    brake: 11500, hbGrip: 0.42, drag: 0.42, roll: 9,
    upRpm: 7350, downRpm: 3700, shiftTime: 0.16
  };
  var L = P.a + P.b, g = 9.81;

  function torqueAt(rpm) {
    // smooth curve: builds from idle, peaks around 5600, tapers to redline
    var k = rpm < 5000 ? 0.58 + 0.42 * Math.sin((rpm - 900) / 4100 * Math.PI / 2) : rpm < 6600 ? 1 : 1 - (rpm - 6600) / 1200 * 0.16;
    var t = 440 * k;
    if (rpm > P.redline) t *= Math.max(0, 1 - (rpm - P.redline) / 400);
    return Math.max(80, t);
  }

  function tyre(alpha, mu, Fz) {
    return mu * Fz * Math.sin(P.C * Math.atan(P.B * alpha));
  }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Car() { this.reset(0, 0, 0); this.auto = true; }

  Car.prototype.reset = function (x, z, psi, speed) {
    this.x = x; this.z = z; this.y = 0; this.psi = psi;
    var s = speed || 0;
    this.vx = Math.sin(psi) * s; this.vz = Math.cos(psi) * s;
    this.w = 0;                 // yaw rate
    this.steer = 0;             // actual front wheel angle
    this.gear = 1;              // 1..6, -1 reverse
    this.rpm = P.idle;
    this.spin = 0;              // rear wheelspin 0..1
    this.shiftT = 0;
    this.ax = 0; this.ay = 0;   // body accelerations (for visuals / weight transfer)
    this.slipF = 0; this.slipR = 0;
    this.limiterHit = 0; this.backfire = 0; this.lift = 0; this.boost = 0; this.bov = 0;
    this.brakeHeat = 0; this.events = [];
    this.wheelRot = 0;
  };

  Car.prototype.fwd = function () { return [Math.sin(this.psi), Math.cos(this.psi)]; };
  Car.prototype.speed = function () { return Math.hypot(this.vx, this.vz); };
  Car.prototype.local = function () {
    var s = Math.sin(this.psi), c = Math.cos(this.psi);
    return { u: this.vx * s + this.vz * c, v: this.vx * c - this.vz * s };
  };
  // body slip angle: + when the car is travelling to its left (nose points right of travel)
  Car.prototype.beta = function () {
    var l = this.local();
    if (Math.abs(l.u) < 0.5 && Math.abs(l.v) < 0.5) return 0;
    return Math.atan2(l.v, l.u);
  };

  Car.prototype.shift = function (dir) {
    if (this.shiftT > 0) return;
    var ng = this.gear + dir;
    if (this.gear === -1 && dir > 0) ng = 1;
    if (ng < 1 || ng > P.gears.length) return;
    if (dir > 0) { this.backfire = 1; this.events.push('upshift'); }
    else this.events.push('downshift');
    this.gear = ng; this.shiftT = P.shiftTime;
  };

  /* input: { throttle 0..1, brake 0..1, steer -1..1 (+ = left), hand 0/1 }  grade: rise per metre along heading */
  Car.prototype.step = function (dt, inp, grade) {
    var s = Math.sin(this.psi), c = Math.cos(this.psi);
    var u = this.vx * s + this.vz * c;          // forward speed
    var v = this.vx * c - this.vz * s;          // leftward speed
    var spd = Math.hypot(u, v);
    var w = this.w;

    // ---- gearbox (automatic unless manual mode) / reverse
    if (this.shiftT > 0) this.shiftT -= dt;
    var wantReverse = inp.brake > 0.5 && inp.throttle < 0.1 && u < 0.6 && this.gear !== -1 && spd < 1.2;
    if (wantReverse) { this.reverseHold = (this.reverseHold || 0) + dt; if (this.reverseHold > 0.35) { this.gear = -1; } } else this.reverseHold = 0;
    var throttle = inp.throttle, brake = inp.brake;
    if (this.gear === -1) {
      if (inp.throttle > 0.1 && u > -0.5) this.gear = 1;
      else { throttle = inp.brake; brake = inp.throttle; }
    }
    var ratio = this.gear === -1 ? -P.reverse : P.gears[this.gear - 1];

    // ---- engine rpm from rear wheel speed (+ wheelspin flare)
    var wheelRpm = Math.abs(u) / P.wheelR * Math.abs(ratio) * P.final * 60 / (2 * Math.PI);
    var slipRpm = this.spin * (8 + 0.45 * Math.abs(u)) / P.wheelR * Math.abs(ratio) * P.final * 60 / (2 * Math.PI);
    var target = Math.max(P.idle, wheelRpm + slipRpm);
    if (this.shiftT > 0) target = Math.max(P.idle, wheelRpm);
    if (spd < 2 && this.gear === 1) target = Math.max(target, P.idle + throttle * 5200); // clutch slip at launch
    this.rpm += (target - this.rpm) * Math.min(1, dt * 14);

    var cut = 0;
    if (this.rpm >= P.limiter - 40) {
      this.limiterHit += dt;
      cut = 1;
      if (!this._lim) { this._lim = true; this.events.push('limiter'); this.backfire = Math.max(this.backfire, 0.7); }
      this.rpm = P.limiter - 220 * Math.random();
    } else { this._lim = false; this.limiterHit = 0; }

    if (this.auto && this.shiftT <= 0 && this.gear > 0) {
      var sliding = Math.abs(this.beta()) > 0.25;
      if (this.rpm > P.upRpm && this.gear < P.gears.length && (!sliding || this.rpm > P.redline - 100)) this.shift(1);
      else if (this.rpm < (sliding ? 4300 : P.downRpm) && this.gear > (sliding ? 2 : 1) && wheelRpm * P.gears[this.gear - 2] / P.gears[this.gear - 1] < P.upRpm - 600) this.shift(-1);
    }

    // turbo / blow-off
    var onBoost = throttle > 0.6 && this.rpm > 3200;
    this.boost += ((onBoost ? 1 : 0) - this.boost) * Math.min(1, dt * (onBoost ? 1.8 : 6));
    if (this._thr > 0.6 && throttle < 0.25 && this.boost > 0.45) { this.events.push('bov'); this.bov = 1; if (this.rpm > 4500) this.backfire = Math.max(this.backfire, 0.8); }
    this._thr = throttle;
    this.backfire = Math.max(0, this.backfire - dt * 4);
    this.bov = Math.max(0, this.bov - dt * 2);

    // ---- loads (static + longitudinal transfer, lagged)
    var Fzf = P.mass * g * P.b / L - P.mass * this.ax * P.h / L;
    var Fzr = P.mass * g * P.a / L + P.mass * this.ax * P.h / L;
    Fzf = Math.max(Fzf, 1500); Fzr = Math.max(Fzr, 1500);

    // ---- drive / brake forces on axles (car frame, forward +)
    var engineT = (this.shiftT > 0 || cut) ? 0 : torqueAt(this.rpm) * throttle * (1 + 0.25 * this.boost);
    var drive = engineT * ratio * P.final * P.eff / P.wheelR;
    var dirU = u >= 0 ? 1 : -1;
    var brakeF = brake * P.brake;
    var FxF = 0, FxR = drive;
    if (Math.abs(u) > 0.3) { FxF -= dirU * brakeF * 0.62; FxR -= dirU * brakeF * 0.38; }
    else if (brake > 0 && this.gear !== -1) { FxF = 0; FxR = Math.min(FxR, 0); this.vx *= 0.9; this.vz *= 0.9; }
    if (inp.hand && Math.abs(u) <= 0.5) { this.vx *= 0.92; this.vz *= 0.92; }

    // ---- steering: player input + counter-steer assist toward direction of travel
    var beta = (spd > 3) ? Math.atan2(v, u) : 0;
    var speedFactor = 1 / (1 + Math.max(0, spd - 8) / 26);
    var steerTarget = inp.steer * P.steerMax * speedFactor;
    var drifting = Math.abs(beta) > 0.14 && spd > 6 && Math.abs(beta) < 2.4;
    if (drifting) {
      // front wheels follow the slide; player input adds/removes angle on top
      var assist = clamp(beta, -0.8, 0.8);
      steerTarget = clamp(assist + inp.steer * P.steerMax * 0.55, -0.95, 0.95);
    }
    var rate = drifting ? P.steerRate * 2 : P.steerRate;
    this.steer += clamp(steerTarget - this.steer, -rate * dt, rate * dt);
    var d = this.steer;

    // ---- tyre slip angles and lateral forces
    var uu = Math.max(Math.abs(u), 1.2);
    var af = Math.atan2(v + w * P.a, uu) - d * (u >= -0.3 ? 1 : -1);
    var ar = Math.atan2(v - w * P.b, uu);
    var kin = clamp(1 - (spd - 1.5) / 3.5, 0, 1);
    var FyF = -tyre(af, P.muF, Fzf) * (1 - kin);

    // rear axle. Gripping: Pacejka from slip angle + friction circle.
    // Spinning or locked: force points against the tyre's slip velocity, so throttle
    // trades side grip for push (more throttle = more angle) and very big angles
    // naturally get side grip back instead of looping round.
    var capR = P.muR * Fzr;
    var spinDemand = Math.abs(FxR) / capR;
    var spinTarget = clamp((spinDemand - 0.88) * 2, 0, 1);
    if (drifting && throttle > 0.05) {
      var gearK = this.gear <= 3 ? 1 : this.gear === 4 ? 0.8 : 0.6;
      spinTarget = Math.max(spinTarget, clamp(throttle * 1.2 - 0.25, 0, 1) * gearK);
    }
    if (this.shiftT > 0 || cut) spinTarget *= 0.6;
    this.spin += (spinTarget - this.spin) * Math.min(1, dt * 6);
    var vr = v - w * P.b;
    var FyGrip = -tyre(ar, P.muR, Fzr);
    var FxGrip = clamp(FxR, -capR, capR) * Math.sqrt(Math.max(0, 1 - Math.pow(FyGrip / capR, 2)) * 0.8 + 0.2);
    var FyR = FyGrip, sx, sl, m;
    if (inp.hand && Math.abs(u) > 0.5) {
      // locked rear wheels: slide against the whole velocity of the axle
      sx = -u; m = Math.hypot(sx, vr) || 1; sl = Math.min(1, m / 1.5);
      FxR = P.muR * P.hbGrip * 1.6 * Fzr * sx / m * sl; FyR = -P.muR * P.hbGrip * 1.6 * Fzr * vr / m * sl;
    } else if (this.spin > 0.02) {
      var extra = this.spin * (8 + 0.45 * Math.abs(u));
      sx = extra; m = Math.hypot(sx, vr) || 1;
      var FxS = Math.min(Math.abs(FxR), capR * Math.max(0.55, 0.97 * sx / m)) * Math.sign(FxR || 1);
      var FyS = -capR * 0.97 * vr / m * Math.min(1, Math.abs(vr) / 1.2 + 0.2);
      var k = clamp(this.spin * 1.6, 0, 1);
      FxR = FxGrip + (FxS - FxGrip) * k; FyR = FyGrip + (FyS - FyGrip) * k;
    } else FxR = FxGrip;
    FyR *= (1 - kin);

    // stability: keep big angles holdable without instantly looping around
    var assistT = 0;
    if (drifting) {
      var over = Math.abs(beta) - 0.98;  // ~56 deg
      // the stop gets softer only while the player deliberately pulls the handbrake
      if (over > 0) assistT = -Math.sign(beta) * over * (inp.hand ? 6000 : 24000);
      // resist fast changes of the drift angle so it can be held and steered smoothly
      var dBeta = (beta - (this._beta == null ? beta : this._beta)) / dt;
      if (Math.abs(dBeta) < 20) assistT += clamp(dBeta * 2600, -9000, 9000);
      assistT += -w * 300;
    }

    this._beta = beta;
    var drag = P.drag * spd;
    var Fx = FxR + FxF * Math.cos(d) - FyF * Math.sin(d);
    var Fy = FyR + FyF * Math.cos(d) + FxF * Math.sin(d);
    // aero + rolling resistance against velocity
    var vxL = u, vyL = v;
    var dragX = -(drag * vxL) - (spd > 0.1 ? P.roll * vxL / spd * 10 : 0);
    var dragY = -(drag * vyL);
    Fx += dragX; Fy += dragY;
    // arcade: a sustained, throttled drift keeps its momentum along the direction of travel
    if (drifting && spd > 4) {
      var push = 2600 * throttle * Math.min(1, Math.abs(beta) / 0.5) * (this.shiftT > 0 || cut ? 0.5 : 1);
      Fx += push * u / spd; Fy += push * v / spd;
    }
    // slope
    Fx += -P.mass * g * (grade || 0);

    var torque = P.a * (FyF * Math.cos(d) + FxF * Math.sin(d)) - P.b * FyR + assistT;

    // low speed: blend to kinematic steering to avoid tyre singularities
    var axW = Fx / P.mass, ayW = Fy / P.mass;
    this.vx += (s * axW + c * ayW) * dt;
    this.vz += (c * axW - s * ayW) * dt;
    this.w += torque / P.inertia * dt;
    if (kin > 0) {
      var u2 = this.vx * s + this.vz * c, v2 = this.vx * c - this.vz * s;
      var wk = u2 * Math.tan(d) / L;
      this.w += (wk - this.w) * kin;
      v2 *= (1 - kin * 0.5);
      this.vx = s * u2 + c * v2; this.vz = c * u2 - s * v2;
    }
    this.psi += this.w * dt;

    this.x += this.vx * dt; this.z += this.vz * dt;

    // body accelerations (filtered) for load transfer and visuals
    this.ax += ((Fx / P.mass) - this.ax) * Math.min(1, dt * 6);
    this.ay += ((Fy / P.mass) - this.ay) * Math.min(1, dt * 6);
    this.slipF = Math.abs(af); this.slipR = Math.abs(ar);
    this.brakeHeat = clamp(this.brakeHeat + (brake * spd / 30 - 0.35) * dt, 0, 1);
    this.wheelRot += u / P.wheelR * dt * (1 + this.spin * 0.6);
    this.throttle = throttle; this.braking = brake; this.hand = !!inp.hand;
    this.u = u; this.v = v;
  };

  // world position of a body-space point (forward, left)
  Car.prototype.point = function (fw, lf) {
    var s = Math.sin(this.psi), c = Math.cos(this.psi);
    return [this.x + s * fw + c * lf, this.z + c * fw - s * lf];
  };

  /* Apply an impulse (world x,z) at a world point. */
  Car.prototype.impulse = function (jx, jz, px, pz) {
    this.vx += jx / P.mass; this.vz += jz / P.mass;
    var rx = px - this.x, rz = pz - this.z;
    // yaw: positive turns left. torque around +y with our left-handed (x,z) mapping:
    // left = (cos, -sin); a force along left applied ahead (r along f) turns left.
    var tq = rz * jx - rx * jz;
    this.w += tq / P.inertia;
  };

  SS.Car = Car; SS.carParams = P;
})(typeof window !== 'undefined' ? window : globalThis);
