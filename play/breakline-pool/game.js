(() => {
 'use strict';
 const P = PoolPhysics,
  $ = s => document.getElementById(s),
  c = $('game');
 let renderer;
 try {
  renderer = new PoolRenderer(c)
 } catch (e) {
  console.warn('WebGL renderer unavailable, using canvas fallback:', e && e.message);
  try {
   renderer = new PoolFallback(c)
  } catch (err) {
   $('overlay').querySelector('.menu-card').innerHTML = '<h1>Graphics unavailable</h1><p>Try another browser to play.</p>';
   console.error(err);
   return
  }
 }
 const store = {
  get(k, d) {
   try {
    let v = localStorage.getItem('breakline.' + k);
    return v === null ? d : JSON.parse(v)
   } catch {
    return d
   }
  },
  set(k, v) {
   try {
    localStorage.setItem('breakline.' + k, JSON.stringify(v))
   } catch {}
  }
 };
 const LEVELS = {
  easy: {
   cands: 4,
   powers: [50, 72],
   noise: .02,
   position: false,
   label: 'Easy'
  },
  normal: {
   cands: 7,
   powers: [40, 58, 78],
   noise: .008,
   position: true,
   label: 'Normal'
  },
  hard: {
   cands: 10,
   powers: [34, 48, 62, 80],
   noise: .0022,
   position: true,
   label: 'Hard'
  }
 };
 let balls = P.rack(),
  mode = 'ai',
  turn = 0,
  groups = [null, null],
  angle = 0,
  power = 55,
  spin = 0,
  called = -1,
  phase = 'menu',
  paused = false,
  breaking = true,
  placing = false,
  shot = P.shotRecord(),
  remainingBefore = 7,
  status = 'Aim at the rack to break.',
  winner = null,
  result = null,
  aiDelay = 0,
  aiJob = null,
  aiPlan = null,
  acc = 0,
  last = 0,
  noticeTimer = 0,
  sound = store.get('sound', true),
  assist = store.get('assist', true),
  level = LEVELS[store.get('level', 'normal')] ? store.get('level', 'normal') : 'normal',
  camMode = 'auto',
  audio = null,
  master = null,
  noiseBuf = null,
  lastSound = {},
  lockHint = null,
  strike = 0,
  sinking = [],
  hover = null,
  pull = null,
  stats = Object.assign({
   wins: 0,
   losses: 0,
   local: 0
  }, store.get('record', {}));
 const remaining = g => balls.filter(b => b.active && P.group(b.n) === g).length;
 const onEight = () => !!groups[turn] && remaining(groups[turn]) === 0 && !breaking;
 const computer = () => mode === 'ai' && (turn === 1 || window.__poolAuto === true);
 const ready = () => phase === 'ready' && !paused;
 const canAim = () => ready() && !computer() && !placing;
 const name = i => mode === 'practice' ? 'Practice' : mode === 'ai' ? (i === 0 ? 'You' : 'Computer') : `Player ${i+1}`;

 /* ---------- sound: small synthesized effects ---------- */
 function noise() {
  if (!noiseBuf) {
   noiseBuf = audio.createBuffer(1, Math.round(audio.sampleRate * .25), audio.sampleRate);
   let d = noiseBuf.getChannelData(0);
   for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return noiseBuf
 }

 function burst(freq, q, dur, vol, type = 'bandpass', delay = 0) {
  let t = audio.currentTime + delay,
   src = audio.createBufferSource(),
   f = audio.createBiquadFilter(),
   g = audio.createGain();
  src.buffer = noise();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.setValueAtTime(Math.max(.0009, vol), t);
  g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t, Math.random() * .15);
  src.stop(t + dur + .02)
 }

 function tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
  let t = audio.currentTime + delay,
   o = audio.createOscillator(),
   g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(Math.max(.0009, vol), t);
  g.gain.exponentialRampToValueAtTime(.0008, t + dur);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + dur + .02)
 }

 function soundEvent(type, amp = 1) {
  if (!sound || !audio || audio.state !== 'running') return;
  let now = audio.currentTime,
   gap = {
    click: .016,
    rail: .03,
    pocket: .05,
    cue: .05
   } [type] || .02;
  if (now - (lastSound[type] || 0) < gap) return;
  if (type === 'click' && amp < .025) return;
  lastSound[type] = now;
  amp = Math.min(1, amp);
  if (type === 'click') {
   tone(2300 + Math.random() * 500, 1700, .035, .11 * amp);
   burst(3400, 1.4, .03, .16 * amp)
  } else if (type === 'rail') {
   tone(150, 70, .1, .16 * amp);
   burst(500, .7, .07, .1 * amp, 'lowpass')
  } else if (type === 'pocket') {
   tone(120, 48, .2, .2);
   burst(1100, 1.2, .045, .1, 'bandpass', .025);
   burst(800, 1.2, .04, .07, 'bandpass', .085);
   burst(600, 1, .05, .05, 'bandpass', .14)
  } else if (type === 'cue') {
   burst(2000, 1.6, .04, .22 * amp);
   tone(820, 420, .05, .07 * amp, 'triangle')
  }
 }

 function physicsEvent(type, amp, b, pocket) {
  if (type === 'pocket' && b) sinking.push({
   n: b.n,
   x: b.x,
   z: b.z,
   px: P.P[pocket][0] * 1.02,
   pz: P.P[pocket][1] * 1.02,
   t: 0
  });
  soundEvent(type, amp)
 }

 function wake() {
  if (!audio) {
   try {
    audio = new(window.AudioContext || window.webkitAudioContext)();
    master = audio.createGain();
    master.gain.value = .9;
    master.connect(audio.destination)
   } catch {}
  }
  if (audio?.state === 'suspended') audio.resume().catch(() => {})
 }

 /* ---------- UI ---------- */
 function note(msg) {
  $('notice').textContent = msg;
  noticeTimer = 3
 }

 function setStatus(s) {
  status = s;
  ui()
 }

 function applyCam(aiming) {
  renderer.top = camMode === 'top' ? true : camMode === '3d' ? false : aiming
 }

 function turnText() {
  if (phase === 'over') return winner === 0 && mode === 'ai' ? 'You win' : `${name(winner)} wins`;
  if (phase === 'moving' || phase === 'striking') return 'Balls in motion';
  if (mode === 'practice') return placing ? 'Ball in hand' : 'Practice table';
  let who = mode === 'ai' ? (turn === 0 ? 'Your' : "Computer's") : `${name(turn)}'s`;
  return placing ? `${who} ball in hand` : `${who} turn`
 }

 function ui() {
  let playing = phase !== 'menu' && phase !== 'over';
  $('modeText').textContent = mode === 'practice' ? 'Practice · Free play' : mode === 'ai' ? `8-ball · Computer ${LEVELS[level].label.toLowerCase()}` : '8-ball · Club table';
  $('name0').textContent = name(0);
  $('name1').textContent = mode === 'practice' ? 'Free play' : name(1);
  $('turn').textContent = turnText();
  $('status').textContent = status;
  $('p0').classList.toggle('active', playing && turn === 0);
  $('p1').classList.toggle('active', playing && turn === 1 && mode !== 'practice');
  for (let i = 0; i < 2; i++) {
   let g = groups[i],
    r = $('rack' + i);
   r.innerHTML = '';
   let ns = g === 'stripes' ? [9, 10, 11, 12, 13, 14, 15] : g === 'solids' ? [1, 2, 3, 4, 5, 6, 7] : [];
   if (!ns.length) {
    r.textContent = mode === 'practice' ? '' : breaking ? 'Break' : 'Open table';
    r.style.fontSize = '11px';
    r.style.color = '#a9ada2'
   } else {
    r.style.fontSize = r.style.color = '';
    for (let n of [...ns, 8]) {
     let el = document.createElement('span');
     el.className = 'mini' + (n > 8 ? ' stripe' : '') + (n === 8 ? ' black' : '') + (!balls.find(b => b.n === n)?.active ? ' done' : '');
     el.style.setProperty('--c', P.colors[n]);
     el.textContent = n;
     r.append(el)
    }
   }
  }
  $('callBox').hidden = !(onEight() && mode !== 'practice' && !computer());
  $('call').value = called;
  $('call').disabled = !canAim();
  $('shoot').disabled = !canAim() || (onEight() && mode !== 'practice' && called < 0);
  $('power').disabled = !canAim();
  $('spin').disabled = !canAim();
  $('powerOut').textContent = power + '%';
  $('spinOut').textContent = spin === 0 ? 'Center' : `${Math.abs(spin)}% ${spin<0?'draw':'follow'}`;
  $('power').value = power;
  $('spin').value = spin;
  $('assist').textContent = assist ? 'Aim assist on' : 'Aim assist off';
  $('assist').setAttribute('aria-pressed', String(assist));
  $('sound').textContent = sound ? 'Sound on' : 'Sound off';
  $('sound').setAttribute('aria-pressed', String(sound));
  $('camera').textContent = 'Camera: ' + {
   auto: 'Auto',
   top: 'Overhead',
   '3d': '3D'
  } [camMode];
  document.querySelectorAll('[data-level]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.level === level)));
  $('record').textContent = stats.wins || stats.losses ? `Your record vs computer: ${stats.wins} won · ${stats.losses} lost` : '8-ball · 3D table · No account required';
 }

 /* ---------- match flow ---------- */
 function start(m) {
  wake();
  mode = m;
  balls = P.rack();
  turn = 0;
  groups = [null, null];
  phase = 'ready';
  paused = false;
  breaking = m !== 'practice';
  placing = false;
  angle = 0;
  power = breaking ? 90 : 60;
  spin = 0;
  called = -1;
  winner = null;
  result = null;
  lockHint = null;
  aiJob = aiPlan = null;
  sinking = [];
  strike = 0;
  pull = null;
  applyCam(true);
  status = m === 'practice' ? 'Experiment with aim, power and spin.' : 'Aim at the rack, then drag back from the cue ball to break.';
  $('overlay').hidden = true;
  $('resume').hidden = true;
  $('result').hidden = true;
  $('again').hidden = true;
  ui()
 }

 function menu() {
  paused = true;
  pull = null;
  $('overlay').hidden = false;
  $('resume').hidden = phase === 'menu' || phase === 'over';
  $('result').hidden = phase !== 'over' || !result;
  $('again').hidden = phase !== 'over';
  if (phase === 'over' && result) {
   $('resultTitle').textContent = result.title;
   $('resultText').textContent = result.text
  }
  ui()
 }

 function resume() {
  if (phase === 'menu' || phase === 'over') return;
  paused = false;
  $('overlay').hidden = true;
  ui()
 }

 function shoot(isAI = false) {
  if (!ready() || placing || computer() !== isAI || (onEight() && mode !== 'practice' && called < 0)) return false;
  wake();
  shot = P.shotRecord();
  remainingBefore = groups[turn] ? remaining(groups[turn]) : 7;
  pull = null;
  phase = 'striking';
  strike = 0;
  status = 'Shot in progress';
  ui();
  return true
 }

 function release() {
  let cue = balls[0],
   speed = P.speedFor(power);
  cue.vx = Math.cos(angle) * speed;
  cue.vz = Math.sin(angle) * speed;
  cue.spin = spin / 100;
  phase = 'moving';
  strike = 0;
  applyCam(false);
  lockHint = null;
  soundEvent('cue', .45 + power / 180);
  ui()
 }

 function spot(n) {
  let b = balls.find(b => b.n === n);
  for (let i = 0; i < 70; i++) {
   let x = P.FOOT + (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * .018;
   if (P.clearSpot(balls, x, 0, n)) {
    Object.assign(b, {
     x,
     z: 0,
     vx: 0,
     vz: 0,
     active: true
    });
    return true
   }
  }
  for (let x = -P.L; x < P.L; x += .07)
   for (let z = -.55; z < .6; z += .07)
    if (P.clearSpot(balls, x, z, n)) {
     Object.assign(b, {
      x,
      z,
      vx: 0,
      vz: 0,
      active: true
     });
     return true
    } return false
 }

 function ballInHand() {
  placing = true;
  balls[0].active = false;
  balls[0].vx = balls[0].vz = 0;
  status = computer() ? 'Computer has ball in hand.' : 'Tap a clear spot to place the cue ball.'
 }

 function place(x, z) {
  if (!placing || !P.clearSpot(balls, x, z)) return false;
  Object.assign(balls[0], {
   x,
   z,
   vx: 0,
   vz: 0,
   active: true,
   spin: 0
  });
  placing = false;
  hover = null;
  status = 'Cue ball placed. Aim your shot.';
  ui();
  return true
 }

 function endReason(r, shooter) {
  let who = name(shooter);
  if (r.winner === shooter) return `${who} sank the 8-ball in the called pocket.`;
  if (r.foul) return `${who} fouled while sinking the 8-ball (${r.foul.toLowerCase()}).`;
  if (remainingBefore > 0 || !groups[shooter]) return `${who} sank the 8-ball too early.`;
  return `${who} sank the 8-ball in the wrong pocket.`
 }

 function finish() {
  applyCam(true);
  let potted = shot.pots.filter(p => p.n !== 0).map(p => p.n);
  if (mode === 'practice') {
   if (!balls[0].active) ballInHand();
   if (!balls.slice(1).some(b => b.active)) {
    balls = P.rack();
    placing = false;
    note('Fresh rack')
   } else if (potted.length) note(`Potted ${potted.join(', ')}`);
   phase = 'ready';
   lockHint = null;
   status = placing ? 'Tap to place the cue ball.' : 'Ready for the next shot.';
   ui();
   return
  }
  let shooter = turn;
  let r = P.resolve({
   balls,
   shot,
   groups,
   turn,
   breaking,
   called,
   remainingBefore
  });
  if (r.spot8) spot(8);
  let hadGroups = !!groups[turn];
  groups = r.groups;
  if (r.winner !== null) {
   winner = r.winner;
   phase = 'over';
   status = r.foul || 'Rack complete';
   let title = mode === 'ai' ? (winner === 0 ? 'You win!' : 'Computer wins') : `${name(winner)} wins!`;
   result = {
    title,
    text: endReason(r, shooter)
   };
   note(title);
   if (mode === 'ai') {
    if (winner === 0) stats.wins++;
    else stats.losses++
   } else stats.local++;
   store.set('record', stats);
   ui();
   setTimeout(() => {
    if (phase === 'over') menu()
   }, 1400);
   return
  }
  turn = r.next;
  breaking = false;
  called = -1;
  phase = 'ready';
  lockHint = null;
  power = Math.min(power, 70);
  if (r.foul) {
   ballInHand();
   note(`${r.foul} · ${name(turn)}${mode==='ai'&&turn===0?' have':' has'} ball in hand`)
  } else {
   if (!hadGroups && groups[shooter]) note(`${name(shooter)}: ${groups[shooter]}`);
   else if (potted.length) note(`Potted ${potted.join(', ')}`);
   else if (r.next !== shooter) note(`No pot · ${turnText()}`);
   status = r.next === shooter && potted.length ? 'Good pot. Shoot again.' : 'Next shot.';
   if (!balls[0].active) ballInHand()
  }
  if (onEight() && !computer()) status = 'Call a pocket for the 8-ball.';
  if (computer()) status = 'Computer is thinking…';
  aiDelay = .8;
  ui()
 }

 /* ---------- shot geometry ---------- */
 function clearLine(bs, x, z, tx, tz, skip = []) {
  let dx = tx - x,
   dz = tz - z,
   d = dx * dx + dz * dz;
  return bs.every(b => {
   if (!b.active || skip.includes(b.n)) return true;
   let t = ((b.x - x) * dx + (b.z - z) * dz) / d;
   if (t <= 0 || t >= 1) return true;
   return Math.hypot(b.x - x - t * dx, b.z - z - t * dz) > P.R * 2 + .002
  })
 }

 function targetsFor(bs, grp, eight) {
  return bs.filter(b => b.active && b.n !== 0 && (eight ? b.n === 8 : !grp ? b.n !== 8 : P.group(b.n) === grp))
 }

 /* Direct pots from cue position (cx, cz): angle, geometry score, ball and pocket. */
 function candidates(bs, cx, cz, targets, minCut = .12) {
  let out = [];
  for (let b of targets)
   for (let [i, p] of P.P.entries()) {
    let dx = p[0] - b.x,
     dz = p[1] - b.z,
     d = Math.hypot(dx, dz);
    if (d < .001) continue;
    let gx = b.x - dx / d * 2 * P.R,
     gz = b.z - dz / d * 2 * P.R;
    if (Math.abs(gx) > P.L - P.R || Math.abs(gz) > P.W - P.R) continue;
    let len = Math.hypot(gx - cx, gz - cz);
    if (len < 1e-4) continue;
    let cut = ((gx - cx) * dx + (gz - cz) * dz) / (len * d);
    // middle pockets only accept balls coming in fairly straight
    if (p[0] === 0 && Math.abs(dz) / d < .45) continue;
    if (cut < minCut || !clearLine(bs, cx, cz, gx, gz, [0, b.n]) || !clearLine(bs, b.x, b.z, p[0], p[1], [0, b.n])) continue;
    out.push({
     angle: Math.atan2(gz - cz, gx - cx),
     geo: cut * 2 - len * .38 - d * .35,
     ball: b.n,
     pocket: i,
     len,
     d,
     cut
    })
   }
  return out.sort((a, b) => b.geo - a.geo)
 }

 function findLock(targetAngle) {
  if (!assist) return null;
  let cue = balls[0],
   best = null;
  for (let cnd of candidates(balls, cue.x, cue.z, targetsFor(balls, groups[turn], onEight()), .05)) {
   let diff = Math.abs(Math.atan2(Math.sin(cnd.angle - targetAngle), Math.cos(cnd.angle - targetAngle)));
   if (diff > .06) continue;
   let score = -diff * 30 + cnd.geo;
   if (!best || score > best.score) best = {
    ...cnd,
    score
   }
  }
  return best
 }

 /* ---------- computer player: tries real shots on a copy of the table ---------- */
 function evaluate(sim, plan) {
  let r = P.resolve({
   balls: sim.balls,
   shot: sim.shot,
   groups,
   turn,
   breaking,
   called: plan.pocket ?? -1,
   remainingBefore: groups[turn] ? remaining(groups[turn]) : 7
  });
  if (r.winner !== null) return r.winner === turn ? 1e4 : -1e4;
  if (r.foul) return -500 - sim.shot.pots.filter(p => p.n !== 0).length * 10;
  let cue = sim.balls[0],
   mine = r.groups[turn],
   left = sim.balls.filter(b => b.active && b.n !== 0 && P.group(b.n) === mine).length;
  if (r.next === turn) {
   let score = 400;
   if (LEVELS[level].position) {
    let next = candidates(sim.balls, cue.x, cue.z, targetsFor(sim.balls, mine, !!mine && left === 0));
    score += next.length ? 60 + Math.max(-1, next[0].geo) * 60 + Math.min(3, next.length) * 15 : -40
   }
   return score
  }
  // missed: prefer leaving the opponent without an easy pot
  let opp = r.groups[1 - turn],
   oppLeft = sim.balls.filter(b => b.active && b.n !== 0 && P.group(b.n) === opp).length,
   theirs = candidates(sim.balls, cue.x, cue.z, targetsFor(sim.balls, opp, !!opp && oppLeft === 0));
  return -60 - (theirs.length ? 40 + theirs[0].geo * 50 : 0)
 }

 function* planner() {
  let L = LEVELS[level];
  if (placing) {
   let best = null;
   for (let x = -P.L + .08; x <= P.L - .08; x += .1)
    for (let z = -P.W + .06; z <= P.W - .06; z += .1) {
     if (!P.clearSpot(balls, x, z)) continue;
     let cnd = candidates(balls, x, z, targetsFor(balls, groups[turn], onEight()))[0];
     let s = cnd ? cnd.geo - Math.abs(cnd.len - .35) * .4 : -9 - Math.hypot(x - P.HEAD, z) * .01;
     if (!best || s > best.s) best = {
      x,
      z,
      s
     }
    }
   yield;
   if (best) place(best.x, best.z);
   else place(P.HEAD, 0)
  }
  let cue = balls[0];
  if (breaking) {
   let apex = balls.find(b => b.n !== 0 && b.active && b.x < .45) || balls[1];
   return {
    angle: Math.atan2(apex.z - cue.z, apex.x - cue.x) + (Math.random() - .5) * .01,
    power: level === 'easy' ? 82 : 96,
    pocket: -1
   }
  }
  let tg = targetsFor(balls, groups[turn], onEight());
  let list = candidates(balls, cue.x, cue.z, tg).slice(0, L.cands);
  let tries = [];
  for (let cnd of list)
   for (let pw of L.powers) tries.push({
    angle: cnd.angle,
    power: pw,
    pocket: onEight() ? cnd.pocket : -1,
    ball: cnd.ball
   });
  if (!tries.length) {
   // no direct pot: look for a legal safety, aiming at each legal ball and around it
   let n = level === 'easy' ? 12 : 28;
   for (let b of (tg.length ? tg : balls.filter(b => b.active && b.n))) {
    let a0 = Math.atan2(b.z - cue.z, b.x - cue.x);
    for (let k of [0, -.035, .035]) tries.push({
     angle: a0 + k,
     power: 40,
     pocket: onEight() ? 0 : -1,
     ball: b.n
    })
   }
   for (let i = 0; i < n; i++) tries.push({
    angle: i / n * Math.PI * 2,
    power: 55,
    pocket: onEight() ? 0 : -1
   });
   tries = tries.slice(0, 40)
  }
  let best = null;
  for (let t of tries) {
   let sim = P.simulate(balls, t.angle, t.power, 0, 8),
    score = evaluate(sim, t) + Math.random() * 4;
   if (onEight() && t.pocket >= 0) {
    // the call must be right: check where the 8 actually went
    let e = sim.shot.pots.find(p => p.n === 8);
    if (e) t.pocket = e.pocket, score = evaluate(sim, t)
   }
   if (!best || score > best.score) best = {
    ...t,
    score
   };
   yield
  }
  return best
 }

 function aiStep(dt) {
  if (!aiJob && !aiPlan) {
   aiJob = planner();
   status = 'Computer is thinking…';
   ui()
  }
  if (aiJob) {
   let t0 = performance.now();
   while (aiJob && performance.now() - t0 < 10) {
    let r = aiJob.next();
    if (r.done) {
     aiJob = null;
     aiPlan = r.value || {
      angle: angle,
      power: 50,
      pocket: 0
     };
     let L = LEVELS[level];
     aiPlan.angle += (Math.random() - .5) * 2 * L.noise;
     aiPlan.power = Math.max(8, Math.min(100, Math.round(aiPlan.power + (Math.random() - .5) * L.noise * 300)));
     lockHint = aiPlan.ball ?? null;
     called = onEight() ? Math.max(0, aiPlan.pocket) : -1;
     aiDelay = Math.max(aiDelay, .6);
     ui()
    }
   }
   return
  }
  // ease the cue onto the chosen line so the shot is readable
  let diff = Math.atan2(Math.sin(aiPlan.angle - angle), Math.cos(aiPlan.angle - angle));
  angle += diff * Math.min(1, dt * 7);
  power += (aiPlan.power - power) * Math.min(1, dt * 7);
  aiDelay -= dt;
  if (aiDelay <= 0) {
   angle = aiPlan.angle;
   power = aiPlan.power;
   spin = 0;
   aiPlan = null;
   shoot(true)
  }
 }

 /* ---------- main loop ---------- */
 function frame(t) {
  let dt = Math.min(.05, (t - last) / 1000 || 0);
  last = t;
  if (!paused) {
   if (phase === 'striking') {
    strike += dt / .11;
    if (strike >= 1) release()
   } else if (phase === 'moving') {
    acc += dt;
    while (acc >= 1 / 240) {
     P.step(balls, 1 / 240, shot, physicsEvent);
     acc -= 1 / 240
    }
    if (!P.moving(balls)) {
     acc = 0;
     finish()
    }
   } else if (phase === 'ready' && computer()) aiStep(dt);
   for (let s of sinking) s.t += dt / .38;
   sinking = sinking.filter(s => s.t < 1);
   if (noticeTimer > 0 && (noticeTimer -= dt) <= 0) $('notice').textContent = ''
  }
  renderer.draw({
   balls,
   angle,
   power,
   ready: phase === 'ready' || phase === 'menu',
   guide: !(phase === 'ready' && computer() && !aiPlan),
   strike: phase === 'striking' ? Math.min(1, strike) : 0,
   placing,
   hover,
   lock: lockHint,
   sinking,
   called,
   onEight: onEight()
  });
  requestAnimationFrame(frame)
 }

 /* ---------- input ---------- */
 function aim(e) {
  if (!canAim()) return;
  let p = renderer.point(e.clientX, e.clientY);
  if (!p) return;
  let b = balls[0];
  if (Math.hypot(p.x - b.x, p.z - b.z) <= .02) return;
  let raw = Math.atan2(p.z - b.z, p.x - b.x);
  let lock = findLock(raw);
  if (lock) {
   angle = lock.angle;
   lockHint = lock.ball;
   if (onEight() && mode !== 'practice') {
    called = lock.pocket;
    status = `8-ball called: ${$('call').options[lock.pocket+1].textContent.toLowerCase()} pocket`;
   } else status = `Lined up on the ${lock.ball}. Drag back from the cue ball to shoot.`;
  } else {
   angle = raw;
   lockHint = null;
   status = onEight() && mode !== 'practice' ? 'Call a pocket for the 8-ball.' : 'Drag back from the cue ball to shoot, or press Shoot.';
  }
  ui()
 }

 function pullPower(e) {
  let p = renderer.point(e.clientX, e.clientY);
  if (!p) return power;
  let back = (pull.x - p.x) * Math.cos(angle) + (pull.z - p.z) * Math.sin(angle);
  return Math.max(0, Math.min(100, Math.round(back / .6 * 100)))
 }
 c.addEventListener('pointermove', e => {
  if (pull && e.pointerId === pull.id) {
   power = pullPower(e);
   $('powerOut').textContent = power + '%';
   $('power').value = power;
   return
  }
  if (placing && ready() && !computer()) {
   let p = renderer.point(e.clientX, e.clientY);
   hover = p ? {
    x: p.x,
    z: p.z,
    ok: P.clearSpot(balls, p.x, p.z)
   } : null;
   return
  }
  if (e.pointerType === 'mouse' || e.buttons) aim(e)
 });
 c.addEventListener('pointerdown', e => {
  wake();
  if (ready() && !computer() && placing) {
   let p = renderer.point(e.clientX, e.clientY);
   if (p && !place(p.x, p.z)) note('Choose a clear spot inside the cushions.');
   return
  }
  if (!canAim()) return;
  let p = renderer.point(e.clientX, e.clientY),
   cue = balls[0];
  if (p && Math.hypot(p.x - cue.x, p.z - cue.z) < .085 && !(onEight() && mode !== 'practice' && called < 0)) {
   pull = {
    x: p.x,
    z: p.z,
    id: e.pointerId,
    before: power
   };
   try {
    c.setPointerCapture(e.pointerId)
   } catch {}
   power = 0;
   setStatus('Pull back to set power, release to shoot.');
   return
  }
  aim(e)
 });

 function endPull(e, cancel) {
  if (!pull || e.pointerId !== pull.id) return;
  let before = pull.before;
  if (!cancel) power = pullPower(e);
  pull = null;
  if (!cancel && power >= 5) shoot();
  else {
   power = before;
   note('Shot cancelled');
   setStatus('Drag back from the cue ball to shoot, or press Shoot.')
  }
 }
 c.addEventListener('pointerup', e => endPull(e, false));
 c.addEventListener('pointercancel', e => endPull(e, true));
 c.addEventListener('pointerleave', () => {
  if (placing) hover = null
 });
 $('power').oninput = e => {
  power = +e.target.value;
  $('powerOut').textContent = power + '%'
 };
 $('spin').oninput = e => {
  spin = +e.target.value;
  $('spinOut').textContent = spin === 0 ? 'Center' : `${Math.abs(spin)}% ${spin<0?'draw':'follow'}`
 };
 $('call').onchange = e => {
  called = +e.target.value;
  ui()
 };
 $('shoot').onclick = () => shoot();
 $('camera').onclick = () => {
  camMode = {
   auto: 'top',
   top: '3d',
   '3d': 'auto'
  } [camMode];
  applyCam(phase !== 'moving' && phase !== 'striking');
  note({
   auto: 'Auto camera: overhead to aim, 3D to watch',
   top: 'Overhead camera',
   '3d': '3D camera'
  } [camMode]);
  ui()
 };
 $('assist').onclick = () => {
  assist = !assist;
  store.set('assist', assist);
  if (!assist) lockHint = null;
  note(assist ? 'Aim assist on: the cue snaps to clean pots' : 'Aim assist off: free aim');
  ui()
 };
 $('sound').onclick = () => {
  sound = !sound;
  store.set('sound', sound);
  if (sound) wake();
  ui()
 };
 $('fullscreen').onclick = async () => {
  try {
   if (document.fullscreenElement) await document.exitFullscreen();
   else await document.documentElement.requestFullscreen()
  } catch {
   note('Full screen unavailable')
  }
 };
 $('menu').onclick = menu;
 $('resume').onclick = resume;
 $('again').onclick = () => start(mode);
 document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => start(b.dataset.mode));
 document.querySelectorAll('[data-level]').forEach(b => b.onclick = () => {
  level = b.dataset.level;
  store.set('level', level);
  ui()
 });
 $('rules').onclick = () => {
  if (!$('help').open) {
   if (phase !== 'menu' && !paused) {
    paused = true;
    $('help').dataset.resume = 'yes'
   }
   $('help').showModal()
  }
 };
 $('help').addEventListener('close', () => {
  if ($('help').dataset.resume === 'yes') {
   paused = false;
   delete $('help').dataset.resume;
   ui()
  }
 });
 window.addEventListener('keydown', e => {
  if (['INPUT', 'SELECT'].includes(document.activeElement?.tagName) && !['Space', 'Escape'].includes(e.code) || $('help').open) return;
  if (e.code === 'Space' && document.activeElement?.tagName === 'BUTTON' && document.activeElement.id !== 'shoot') return;
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Escape'].includes(e.code)) e.preventDefault();
  if (e.code === 'Escape') {
   if (paused) resume();
   else menu()
  }
  if (e.code === 'Space' && !e.repeat) shoot();
  if (canAim()) {
   let fine = e.shiftKey ? .0015 : .006;
   if (e.code === 'ArrowLeft') angle -= fine, lockHint = null;
   if (e.code === 'ArrowRight') angle += fine, lockHint = null;
   if (e.code === 'ArrowUp') power = Math.min(100, power + 5), ui();
   if (e.code === 'ArrowDown') power = Math.max(5, power - 5), ui()
  }
 });
 document.addEventListener('visibilitychange', () => {
  if (document.hidden && phase !== 'menu' && phase !== 'over') menu()
 });
 // small hook for automated tests; not used by the game itself
 window.__pool = {
  get state() {
   return {
    phase,
    turn,
    groups,
    mode,
    level,
    placing,
    winner,
    breaking,
    balls,
    angle,
    power
   }
  },
  start,
  setLevel: l => level = l,
  screen(x, z) {
   let v = renderer.view,
    r = c.getBoundingClientRect(),
    d = [x - v.eye[0], P.R - v.eye[1], z - v.eye[2]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    w = dot(d, v.f);
   return [r.left + r.width * (.5 + .5 * v.fx * dot(d, v.right) / w), r.top + r.height * (.5 - .5 * v.fy * dot(d, v.up) / w)]
  }
 };
 ui();
 requestAnimationFrame(frame)
})();
