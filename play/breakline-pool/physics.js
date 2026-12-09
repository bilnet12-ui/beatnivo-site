/* All distances in metres; velocities in metres/second. */
const PoolPhysics = (() => {
 const R = .028575,
  // playing area between the cushion noses of the "traditional" table model (metres)
  L = 1.17,
  W = .56,
  FOOT = L / 2,
  HEAD = -L / 2,
  P = [
   [-L, -W],
   [0, -W],
   [L, -W],
   [-L, W],
   [0, W],
   [L, W]
  ],
  colors = ['#f5f2e5', '#e7ba26', '#2859b3', '#c63b30', '#7144a0', '#dd7628', '#26804b', '#803b29', '#17191a', '#e7ba26', '#2859b3', '#c63b30', '#7144a0', '#dd7628', '#26804b', '#803b29'];
 const group = n => n === 0 || n === 8 ? null : n < 8 ? 'solids' : 'stripes';

 function ball(n, x, z) {
  return {
   n,
   x,
   z,
   vx: 0,
   vz: 0,
   spin: 0,
   active: true,
   roll: 0,
   axisX: 0,
   axisZ: 1
  };
 }

 function rack() {
  let b = [ball(0, HEAD, 0)],
   nums = [1, 10, 3, 12, 8, 6, 9, 4, 14, 7, 5, 13, 2, 11, 15],
   i = 0;
  for (let row = 0; row < 5; row++)
   for (let j = 0; j <= row; j++) b.push(ball(nums[i++], FOOT + row * (2 * R + .0007) * Math.sqrt(3) / 2, (j - row / 2) * (2 * R + .0007)));
  return b;
 }

 function clearSpot(balls, x, z, ignore = 0) {
  return Math.abs(x) <= L - R && Math.abs(z) <= W - R && P.every(p => Math.hypot(x - p[0], z - p[1]) > .075) && balls.every(b => !b.active || b.n === ignore || Math.hypot(x - b.x, z - b.z) > 2 * R + .002);
 }

 function step(balls, dt, shot, emit = () => {}) {
  let active = balls.filter(b => b.active);
  for (let b of active) {
   let speed = Math.hypot(b.vx, b.vz);
   if (speed > .001) {
    b.axisX = b.vz / speed;
    b.axisZ = -b.vx / speed;
    b.roll += speed * dt / R;
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    let ns = Math.max(0, speed - .23 * dt);
    b.vx *= ns / speed;
    b.vz *= ns / speed;
    if (ns < .012) b.vx = b.vz = 0;
   } else b.vx = b.vz = 0;
   let pocket = P.findIndex(([x, z]) => Math.hypot(b.x - x, b.z - z) < (x === 0 ? .064 : .078));
   if (pocket >= 0) {
    b.active = false;
    b.vx = b.vz = 0;
    shot.pots.push({
     n: b.n,
     pocket
    });
    emit('pocket', .55, b, pocket);
    continue;
   }
   let rail = false;
   const gapZ = Math.abs(b.x) < .083 || Math.abs(b.x) > L - .085,
    gapX = Math.abs(b.z) > W - .085;
   if (Math.abs(b.x) > L - R && !gapX) {
    b.x = Math.sign(b.x) * (L - R);
    if (b.vx * b.x > 0) {
     b.vx *= -.79;
     b.vz *= .98;
     rail = true;
    }
   }
   if (Math.abs(b.z) > W - R && !gapZ) {
    b.z = Math.sign(b.z) * (W - R);
    if (b.vz * b.z > 0) {
     b.vz *= -.79;
     b.vx *= .98;
     rail = true;
    }
   }
   // Pocket jaws prevent escape from the playing surface.
   if (Math.abs(b.x) > L + .012 || Math.abs(b.z) > W + .012) {
    let k = P.reduce((best, p, i) => Math.hypot(b.x - p[0], b.z - p[1]) < Math.hypot(b.x - P[best][0], b.z - P[best][1]) ? i : best, 0);
    if (Math.hypot(b.x - P[k][0], b.z - P[k][1]) < .13) {
     b.active = false;
     b.vx = b.vz = 0;
     shot.pots.push({
      n: b.n,
      pocket: k
     });
     emit('pocket', .55, b, k);
     continue;
    }
    if (Math.abs(b.x) > L - R) {
     b.x = Math.sign(b.x) * (L - R);
     b.vx = -Math.sign(b.x) * Math.abs(b.vx) * .72;
     rail = true;
    }
    if (Math.abs(b.z) > W - R) {
     b.z = Math.sign(b.z) * (W - R);
     b.vz = -Math.sign(b.z) * Math.abs(b.vz) * .72;
     rail = true;
    }
   }
   if (rail) {
    if (b.n !== 0) shot.rails.add(b.n);
    if (shot.first !== null) shot.railAfter = true;
    emit('rail', Math.min(1, speed * .3));
   }
  }
  active = balls.filter(b => b.active);
  for (let i = 0; i < active.length; i++)
   for (let j = i + 1; j < active.length; j++) {
    let a = active[i],
     b = active[j],
     dx = b.x - a.x,
     dz = b.z - a.z,
     d = Math.hypot(dx, dz);
    if (d >= 2 * R) continue;
    let nx = d > 1e-8 ? dx / d : 1,
     nz = d > 1e-8 ? dz / d : 0,
     over = (2 * R - d) / 2 + .00001;
    a.x -= nx * over;
    a.z -= nz * over;
    b.x += nx * over;
    b.z += nz * over;
    let rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (rel <= 0) continue;
    let impulse = rel * .965;
    a.vx -= impulse * nx;
    a.vz -= impulse * nz;
    b.vx += impulse * nx;
    b.vz += impulse * nz;
    if (a.n === 0 || b.n === 0) {
     let c = a.n === 0 ? a : b,
      other = c === a ? b : a;
     if (shot.first === null) {
      shot.first = other.n;
      let sign = c === a ? 1 : -1;
      c.vx += nx * sign * c.spin * rel * .32;
      c.vz += nz * sign * c.spin * rel * .32;
      c.spin = 0;
     }
    }
    emit('click', Math.min(1, rel * .4), a, b);
   }
 }

 /* Shot power (5-100) to cue-ball speed in m/s. Gentle at the low end, strong enough to open the rack at the top. */
 function speedFor(power) {
  return .25 + Math.pow(Math.max(0, power) / 100, 1.3) * 6.1;
 }

 function cloneBalls(balls) {
  return balls.map(b => ({
   ...b
  }));
 }

 /* Play a shot on a copy of the table and return the copy and the shot record. */
 function simulate(balls, angle, power, spin = 0, maxT = 9) {
  let b = cloneBalls(balls),
   s = shotRecord(),
   c = b[0],
   v = speedFor(power);
  c.vx = Math.cos(angle) * v;
  c.vz = Math.sin(angle) * v;
  c.spin = spin;
  let dt = 1 / 240,
   n = Math.ceil(maxT / dt);
  for (let i = 0; i < n; i++) {
   step(b, dt, s);
   if (i > 2 && !moving(b)) break;
  }
  return {
   balls: b,
   shot: s
  };
 }

 function shotRecord() {
  return {
   first: null,
   rails: new Set(),
   railAfter: false,
   pots: []
  };
 }

 function moving(balls) {
  return balls.some(b => b.active && Math.hypot(b.vx, b.vz) > .011);
 }

 function trace(balls, angle) {
  let c = balls[0],
   dx = Math.cos(angle),
   dz = Math.sin(angle),
   t = Infinity,
   hit = null;
  for (let b of balls) {
   if (!b.active || b.n === 0) continue;
   let x = b.x - c.x,
    z = b.z - c.z,
    proj = x * dx + z * dz,
    disc = 4 * R * R - (x * x + z * z - proj * proj);
   if (proj > 0 && disc >= 0) {
    let s = proj - Math.sqrt(disc);
    if (s >= 0 && s < t) {
     t = s;
     hit = b;
    }
   }
  }
  for (let [pos, dir, lim] of [
    [c.x, dx, L - R],
    [c.z, dz, W - R]
   ]) {
   if (Math.abs(dir) > 1e-8) {
    let s = (Math.sign(dir) * lim - pos) / dir;
    if (s >= 0 && s < t) {
     t = s;
     hit = null;
    }
   }
  }
  return {
   x: c.x + dx * t,
   z: c.z + dz * t,
   hit
  };
 }

 function resolve({
  balls,
  shot,
  groups,
  turn,
  breaking,
  called,
  remainingBefore
 }) {
  let scratch = shot.pots.some(p => p.n === 0),
   eight = shot.pots.find(p => p.n === 8),
   objects = shot.pots.filter(p => p.n !== 0),
   g = groups[turn],
   firstLegal = shot.first !== null && (breaking || (!g ? shot.first !== 8 : remainingBefore === 0 ? shot.first === 8 : group(shot.first) === g));
  let foul = scratch ? 'Scratch' : !firstLegal ? 'Wrong first contact' : breaking ? (objects.length || shot.rails.size >= 4 ? '' : 'Illegal break') : !objects.length && !shot.railAfter ? 'No cushion after contact' : '';
  if (eight && !breaking) return {
   winner: !foul && g && remainingBefore === 0 && eight.pocket === called ? turn : 1 - turn,
   foul,
   groups,
   next: turn,
   spot8: false
  };
  let nextGroups = [...groups];
  if (!foul && !breaking && !g) {
   let pot = objects.find(p => group(p.n));
   if (pot) {
    nextGroups[turn] = group(pot.n);
    nextGroups[1 - turn] = group(pot.n) === 'solids' ? 'stripes' : 'solids';
   }
  }
  let keep = !foul && objects.some(p => breaking ? p.n !== 8 : !nextGroups[turn] || group(p.n) === nextGroups[turn]);
  return {
   winner: null,
   foul,
   groups: nextGroups,
   next: keep ? turn : 1 - turn,
   spot8: !!eight && breaking
  };
 }
 return {
  R,
  L,
  W,
  P,
  FOOT,
  HEAD,
  colors,
  group,
  ball,
  rack,
  clearSpot,
  step,
  shotRecord,
  moving,
  trace,
  resolve,
  speedFor,
  cloneBalls,
  simulate
 };
})();
if (typeof module !== 'undefined') module.exports = PoolPhysics;