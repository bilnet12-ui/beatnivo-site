/* Sideways Summit: game loop, input, camera, HUD, modes. Physics and scoring
   run at a locked 60 Hz; rendering interpolates between physics states. */
(function () {
  'use strict';
  var SS = window.SS, T = SS.track;
  var $ = function (id) { return document.getElementById(id); };
  var params = BN.params;
  var AUTOPLAY = params.get('autoplay') === '1';
  var CAPTURE = params.get('capture') === '1';   // media capture: frames advanced by script, not by the clock
  var TOUCH = !!BN.touch || matchMedia('(pointer:coarse)').matches;
  if (TOUCH) document.body.classList.add('touch');
  // full screen on a phone: the site draws under the notch and rounded corners, which the game box cannot see,
  // so keep controls away from the edges when the game fills the screen
  function edgeCheck() {
    var big = Math.max(screen.width, screen.height), small = Math.min(screen.width, screen.height);
    var full = TOUCH && (window.innerWidth >= big * 0.9 || window.innerHeight >= big * 0.75);
    document.body.classList.toggle('edge', full);
  }
  edgeCheck(); window.addEventListener('resize', edgeCheck);
  var DT = 1 / 60;
  var ATTACK_TIME = +(params.get('time') || 120);
  var MEDAL_SETS = {
    attack: [['bronze', 15000], ['silver', 35000], ['gold', 60000]],
    challenge: [['bronze', 12000], ['silver', 25000], ['gold', 40000]]
  };
  var MEDALS = MEDAL_SETS.attack;
  var CHAL_TIME = 60;
  var PAINTS = ['#ffb400', '#ff5a36', '#2ff3ff', '#f4f0ea', '#8a5bff', '#1d1d24'];
  var SAVE_KEY = 'ss1';

  var save = { best: { attack: 0, free: 0 }, medal: 0, medals: {}, paint: 0, manual: false, map: 'summit' };
  // best scores are kept per map; the first map keeps the old keys
  function bk(m) { return T.mapId === 'summit' ? m : T.mapId + '_' + m; }
  function best(m) { return save.best[bk(m)] || 0; }
  function medalOf(m) { return m === 'attack' && T.mapId === 'summit' ? Math.max(save.medal | 0, save.medals[bk(m)] | 0) : (save.medals[bk(m)] | 0); }
  function timed() { return gameMode === 'attack' || gameMode === 'challenge'; }

  /* ---------- renderer & world ---------- */
  var canvas = $('cv');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: !TOUCH, powerPreference: 'high-performance' });
  var maxDpr = Math.min(window.devicePixelRatio || 1, TOUCH ? 2 : 1.75), curDpr = maxDpr;
  renderer.setPixelRatio(curDpr);
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (window.SSshowError) SSshowError('graphics reset by the phone (WebGL context lost). Reloading...'); setTimeout(function () { location.reload(); }, 1500); });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  if (!TOUCH) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  var world = new SS.World(renderer, { mobile: TOUCH, paint: PAINTS[0] });
  var scene = world.scene, camera = world.camera;
  var fx = new SS.FX(scene, TOUCH);
  var audio = new SS.Audio();
  var sim = new SS.Sim();

  function resize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    fx.setScale(h * renderer.getPixelRatio());
  }
  window.addEventListener('resize', resize); resize();

  /* ---------- state ---------- */
  var mode = 'menu';         // menu | countdown | play | paused | results
  var gameMode = 'attack';   // attack | free
  var timeLeft = ATTACK_TIME, countT = 0, runTime = 0;
  var prev = { x: 0, z: 0, y: 0, psi: 0 };
  var shake = 0, camInit = false;
  var camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), camFov = 62, camDir = new THREE.Vector3(0, 0, 1);

  /* ---------- input ---------- */
  var keys = {};
  var touch = { gas: false, brake: false, hand: false, steer: 0 };
  var steerIn = 0, thrIn = 0, brkIn = 0;
  var pressedOnce = {};
  var GAME_KEYS = { ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, Space: 1, KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ShiftLeft: 1, ShiftRight: 1, ControlLeft: 1, ControlRight: 1, KeyQ: 1, KeyE: 1, KeyR: 1, KeyT: 1 };
  window.addEventListener('keydown', function (e) {
    if (GAME_KEYS[e.code] && mode !== 'menu') e.preventDefault();
    if (e.code === 'Space' && mode === 'menu' && document.activeElement && document.activeElement.tagName === 'BUTTON') return;
    if (!keys[e.code]) pressedOnce[e.code] = true;
    keys[e.code] = true;
    audio.init();
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (mode === 'play' || mode === 'countdown') pause(true); else if (mode === 'paused') pause(false);
      else if (!$('helpOv').hidden) showHelp(false);
    }
    if (e.code === 'KeyR' && (mode === 'play' || mode === 'countdown')) respawn();
    if (e.code === 'KeyR' && mode === 'results') startRun(gameMode);
    if (e.code === 'Enter' && mode === 'results') startRun(gameMode);
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  window.addEventListener('blur', function () { keys = {}; if (mode === 'play') pause(true); });

  // touch: analogue steering pad + pedal buttons
  var pad = $('pad'), knob = $('knob'), padId = null, padX0 = 0;
  function padMove(e) {
    var r = pad.getBoundingClientRect();
    var half = r.width / 2 - 20;
    var dx = Math.max(-half, Math.min(half, e.clientX - (r.left + r.width / 2)));
    touch.steer = -dx / half;   // + = left
    knob.style.transform = 'translateX(' + dx + 'px)';
  }
  pad.addEventListener('pointerdown', function (e) { try { e.preventDefault(); padId = e.pointerId; try { pad.setPointerCapture(e.pointerId); } catch (_) {} pad.classList.add('on'); padMove(e); audio.init(); } catch (er) { reportErr(er); } });
  pad.addEventListener('pointermove', function (e) { if (e.pointerId === padId) padMove(e); });
  function padEnd(e) { if (e.pointerId !== padId) return; padId = null; touch.steer = 0; knob.style.transform = ''; pad.classList.remove('on'); }
  pad.addEventListener('pointerup', padEnd); pad.addEventListener('pointercancel', padEnd); pad.addEventListener('lostpointercapture', padEnd);
  Array.prototype.forEach.call(document.querySelectorAll('.tc button[data-k]'), function (el) {
    var k = el.getAttribute('data-k');
    var on = function (e) { try { e.preventDefault(); touch[k] = true; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (_) {} audio.init(); } catch (er) { reportErr(er); } };
    var off = function () { touch[k] = false; el.classList.remove('on'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
  });

  // gamepad (standard mapping)
  var padPrev = {}, padOk = !!navigator.getGamepads;
  function readGamepad() {
    // Safari throws when a game inside an iframe asks for gamepads: then simply play without one
    var gps = [];
    if (padOk) { try { gps = navigator.getGamepads() || []; } catch (e) { padOk = false; gps = []; } }
    for (var i = 0; i < gps.length; i++) {
      var g = gps[i]; if (!g || g.mapping !== 'standard') continue;
      var b = function (n) { return g.buttons[n] ? g.buttons[n].value : 0; };
      var hit = function (n) { var v = b(n) > 0.5, was = padPrev[n]; padPrev[n] = v; return v && !was; };
      var sx = Math.abs(g.axes[0]) > 0.12 ? g.axes[0] : 0;
      if (hit(9)) { if (mode === 'play') pause(true); else if (mode === 'paused') pause(false); else if (mode === 'menu') startRun(gameMode); else if (mode === 'results') startRun(gameMode); }
      if (hit(3) && mode === 'play') respawn();
      if (hit(5)) shiftGear(1);
      if (hit(4)) shiftGear(-1);
      return { steer: -sx, throttle: Math.max(b(7), b(12)), brake: Math.max(b(6), b(13)), hand: b(0) > 0.5 || b(1) > 0.5 };
    }
    return null;
  }

  function shiftGear(dir) {
    if (mode !== 'play') return;
    if (sim.car.auto) { sim.car.auto = false; save.manual = true; $('manualTog').checked = true; persist(); banner('Manual gears. T switches back to auto.'); }
    sim.car.shift(dir);
  }

  function gatherInput(dt) {
    var gp = readGamepad();
    var kL = keys.KeyA || keys.ArrowLeft, kR = keys.KeyD || keys.ArrowRight;
    var target = (kL ? 1 : 0) - (kR ? 1 : 0);
    var analog = touch.steer || (gp ? gp.steer : 0);
    if (target !== 0) {
      // digital steering ramps in, faster when reversing direction, and returns quickly
      var rate = Math.sign(target) !== Math.sign(steerIn) ? 7 : 3.6;
      steerIn += Math.max(-rate * dt, Math.min(rate * dt, target - steerIn));
    } else if (analog) steerIn = analog;
    else steerIn += Math.max(-6 * dt, Math.min(6 * dt, -steerIn));
    var thr = (keys.KeyW || keys.ArrowUp || touch.gas) ? 1 : 0;
    var brk = (keys.KeyS || keys.ArrowDown || touch.brake) ? 1 : 0;
    if (gp) { thr = Math.max(thr, gp.throttle); brk = Math.max(brk, gp.brake); }
    thrIn += Math.max(-10 * dt, Math.min(12 * dt, thr - thrIn));
    brkIn += Math.max(-10 * dt, Math.min(12 * dt, brk - brkIn));
    var hand = !!(keys.Space || touch.hand || (gp && gp.hand));
    if (pressedOnce.ShiftLeft || pressedOnce.ShiftRight || pressedOnce.KeyE) shiftGear(1);
    if (pressedOnce.ControlLeft || pressedOnce.ControlRight || pressedOnce.KeyQ) shiftGear(-1);
    if (pressedOnce.KeyT && mode === 'play') { sim.car.auto = !sim.car.auto; save.manual = !sim.car.auto; $('manualTog').checked = save.manual; persist(); banner(sim.car.auto ? 'Automatic gears' : 'Manual gears'); }
    pressedOnce = {};
    return { throttle: thrIn, brake: brkIn, steer: steerIn, hand: hand ? 1 : 0 };
  }

  /* ---------- HUD ---------- */
  var hud = {
    total: $('hTotal'), time: $('hTime'), timeWrap: $('hTimeWrap'), medals: $('hMedals'), next: $('hNext'),
    drift: $('drift'), pts: $('dPts'), mult: $('dMult'), bar: $('dBar'), label: $('dLabel'), pops: $('pops'),
    tach: $('tach').getContext('2d'), angle: $('angleG').getContext('2d')
  };
  var lastMult = 1, shownTotal = 0;
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function fmtTime(t) { t = Math.max(0, t); var m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + (s < 10 ? '0' : '') + s; }

  function pop(text, cls) {
    var el = document.createElement('div'); el.className = 'pop ' + (cls || ''); el.textContent = text;
    hud.pops.appendChild(el);
    while (hud.pops.children.length > 4) hud.pops.removeChild(hud.pops.firstChild);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 1150);
  }
  var bannerT = 0;
  function banner(text) { var b = $('banner'); b.textContent = text; b.hidden = false; bannerT = 2.2; }

  function drawTach() {
    var g = hud.tach, W = 220, cx = 110, cy = 112, r = 92;
    var car = sim.car, P = SS.carParams;
    g.clearRect(0, 0, W, W);
    g.fillStyle = 'rgba(22,15,36,0.82)'; g.beginPath(); g.arc(cx, cy, r + 12, 0, Math.PI * 2); g.fill();
    var a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, maxR = 9000;
    var ang = function (rpm) { return a0 + (a1 - a0) * Math.min(1, rpm / maxR); };
    g.lineWidth = 10; g.lineCap = 'butt';
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke();
    g.strokeStyle = 'rgba(255,74,90,0.6)'; g.beginPath(); g.arc(cx, cy, r, ang(P.redline), a1); g.stroke();
    var rpm = car.rpm;
    var grad = rpm > P.redline - 300 ? '#ff4a5a' : rpm > 6200 ? '#ffb24a' : '#2ff3ff';
    g.strokeStyle = grad; g.beginPath(); g.arc(cx, cy, r, a0, ang(rpm)); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = '700 13px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (var k = 0; k <= 9; k++) { var a = ang(k * 1000); g.fillText(k, cx + Math.cos(a) * (r - 20), cy + Math.sin(a) * (r - 20)); }
    g.fillStyle = car.limiterHit > 0 ? '#ff4a5a' : '#fff'; g.font = '900 54px system-ui,sans-serif';
    g.fillText(car.gear === -1 ? 'R' : car.gear, cx, cy - 6);
    g.font = '800 18px system-ui,sans-serif'; g.fillStyle = '#f6f1fb';
    g.fillText(Math.round(car.speed() * 3.6) + ' km/h', cx, cy + 34);
    g.font = '800 11px system-ui,sans-serif'; g.fillStyle = car.auto ? 'rgba(255,255,255,0.5)' : '#ff3fd2';
    g.fillText(car.auto ? 'AUTO' : 'MANUAL', cx, cy + 56);
  }

  function drawAngle() {
    var g = hud.angle, W = 200, H = 110, cx = 100, cy = 100, r = 82;
    g.clearRect(0, 0, W, H);
    g.lineWidth = 12;
    g.strokeStyle = 'rgba(22,15,36,0.75)'; g.beginPath(); g.arc(cx, cy, r, Math.PI, Math.PI * 2); g.stroke();
    var S = SS.SCORE, d2r = Math.PI / 180;
    // sweet zones on both sides
    g.strokeStyle = 'rgba(47,243,255,0.55)';
    g.beginPath(); g.arc(cx, cy, r, Math.PI * 1.5 - S.sweetHi * d2r, Math.PI * 1.5 - S.sweetLo * d2r); g.stroke();
    g.beginPath(); g.arc(cx, cy, r, Math.PI * 1.5 + S.sweetLo * d2r, Math.PI * 1.5 + S.sweetHi * d2r); g.stroke();
    var beta = sim.car.beta() / d2r;
    var shown = Math.max(-90, Math.min(90, beta));
    var a = Math.PI * 1.5 - shown * d2r;
    var hot = Math.abs(beta) >= S.sweetLo && Math.abs(beta) <= S.sweetHi;
    g.strokeStyle = hot ? '#2ff3ff' : '#fff'; g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * (r + 4), cy + Math.sin(a) * (r + 4)); g.stroke();
    g.fillStyle = hot ? '#2ff3ff' : '#f6f1fb'; g.font = '900 22px system-ui,sans-serif'; g.textAlign = 'center';
    g.fillText(Math.round(Math.abs(beta)) + '°', cx, cy - 18);
  }

  function updateHud(dt) {
    var c = sim.chain;
    var live = c.on ? c.pts * c.mult : 0;
    hud.drift.classList.toggle('on', c.on && live >= 1);
    if (c.on) {
      hud.pts.textContent = fmt(live);
      hud.mult.textContent = 'x' + c.mult;
      hud.mult.classList.toggle('x5', c.mult >= 5);
      if (c.mult !== lastMult) { hud.mult.classList.remove('bump'); void hud.mult.offsetWidth; hud.mult.classList.add('bump'); }
      lastMult = c.mult;
      hud.bar.style.width = ((c.progress || 0) * 100).toFixed(1) + '%';
      var a = sim.angle, S = SS.SCORE;
      var sweet = a >= S.sweetLo && a <= S.sweetHi;
      var lbl = sim.prox > 0.05 ? 'PROXIMITY' : sweet ? 'PERFECT ANGLE' : a > S.sweetHi ? 'TOO WIDE' : sim.drifting ? 'DRIFT' : 'LINK IT';
      hud.label.textContent = lbl; hud.label.classList.toggle('sweet', sweet || sim.prox > 0.05);
    } else lastMult = 1;
    shownTotal += (sim.total - shownTotal) * Math.min(1, dt * 8);
    if (Math.abs(sim.total - shownTotal) < 1) shownTotal = sim.total;
    hud.total.textContent = fmt(shownTotal);
    if (timed()) {
      hud.time.textContent = fmtTime(Math.ceil(timeLeft));
      hud.timeWrap.classList.toggle('low', timeLeft < 15);
      var ms = hud.medals.querySelectorAll('.mdl'), next = null;
      for (var k = 0; k < 3; k++) { var got = sim.total >= MEDALS[k][1]; ms[k].classList.toggle('on', got); if (!got && !next) next = MEDALS[k]; }
      hud.next.textContent = next ? fmt(next[1]) : 'GOLD';
    }
    var gm = $('gMode'); if (gm._auto !== sim.car.auto) { gm._auto = sim.car.auto; gm.textContent = sim.car.auto ? 'AUTO' : 'MANUAL'; gm.classList.toggle('man', !sim.car.auto); }
    drawTach(); drawAngle(); drawMini();
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').hidden = true; }
  }

  /* ---------- events from the sim -> juice ---------- */
  function handleEvents() {
    var ev = sim.events;
    for (var k = 0; k < ev.length; k++) {
      var e = ev[k], live = mode === 'play';
      switch (e.t) {
        case 'wall':
          fx.sparksAt(e.x, e.y, e.z, e.nx, e.nz, e.impact, sim.car.vx, sim.car.vz);
          shake = Math.max(shake, Math.min(1, 0.12 + e.impact * 0.06));
          if (e.impact > 5) audio.thud(e.impact); audio.scrape(e.impact);
          if (live && e.impact > 6) addTime(-1);
          break;
        case 'crash': shake = 1; if (live) { pop('CRASHED', 'bad'); addTime(-5); } break;
        case 'spin': if (live) { pop('SPUN OUT', 'bad'); addTime(-3); } break;
        case 'lost': if (live) pop('-' + fmt(e.pts), 'bad'); break;
        case 'bank':
          if (live) {
            pop('+' + fmt(e.pts), 'bank');
            if (e.pts >= 2000) addTime(e.pts >= 8000 ? 4 : 2);
            if (e.pts >= 8000) audio.chime([659, 831, 988, 1319], 0.12);
            else if (e.pts >= 2000) audio.chime([659, 988, 1319], 0.1);
            else audio.chime([880, 1319], 0.07);
          }
          break;
        case 'zone': world.flashZone(e.id); if (live) { pop(e.kind + ' +' + fmt(e.pts), 'zone'); audio.chime([1175, 1568], 0.06); } break;
        case 'bonus': if (live) { pop(e.kind + ' +' + fmt(e.pts), 'bonus'); audio.chime([988], 0.05); } break;
        case 'mult': if (live) { pop('x' + e.mult + ' COMBO', 'mult'); audio.chime([523 * Math.pow(1.122, e.mult), 784 * Math.pow(1.122, e.mult)], 0.06); } break;
        case 'upshift': audio.pop(); break;
        case 'limiter': shake = Math.max(shake, 0.18); audio.pop(); break;
        case 'bov': audio.blowoff(); if (sim.car.rpm > 4500) audio.pop(); break;
      }
    }
    ev.length = 0;
  }

  // Challenge: big drifts add time, mistakes take it away
  function addTime(sec) {
    if (gameMode !== 'challenge' || mode !== 'play') return;
    timeLeft = Math.max(0, timeLeft + sec);
    pop((sec > 0 ? '+' : '') + sec + 's', sec > 0 ? 'zone' : 'bad');
  }

  /* ---------- minimap ---------- */
  var mini = { cv: $('minimap'), base: null };
  function buildMini() {
    var W = mini.cv.width, P = T.pts, minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    P.forEach(function (p) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); });
    var sc = (W - 28) / Math.max(maxX - minX, maxZ - minZ), ox = (W - (maxX - minX) * sc) / 2, oz = (W - (maxZ - minZ) * sc) / 2;
    mini.f = function (x, z) { return [ox + (x - minX) * sc, oz + (z - minZ) * sc]; };
    var b = document.createElement('canvas'); b.width = b.height = W; var g = b.getContext('2d');
    g.fillStyle = 'rgba(22,15,36,0.72)'; g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); g.fill();
    g.lineJoin = 'round'; g.lineCap = 'round';
    function path() { g.beginPath(); for (var i = 0; i <= P.length; i += 3) { var q = mini.f(P[i % P.length].x, P[i % P.length].z); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); } g.closePath(); }
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 12; path(); g.stroke();
    g.strokeStyle = 'rgba(240,230,251,0.85)'; g.lineWidth = 5; path(); g.stroke();
    var st = mini.f(P[T.start].x, P[T.start].z); g.fillStyle = '#ff3fd2'; g.fillRect(st[0] - 4, st[1] - 4, 8, 8);
    mini.base = b;
  }
  function drawMini() {
    if (mini.cv.hidden) return;
    if (!mini.base) buildMini();
    var g = mini.cv.getContext('2d'), W = mini.cv.width, c = sim.car, q = mini.f(c.x, c.z);
    g.clearRect(0, 0, W, W); g.drawImage(mini.base, 0, 0);
    g.save(); g.translate(q[0], q[1]); g.rotate(-c.psi + Math.PI);
    g.fillStyle = '#2ff3ff'; g.shadowColor = '#2ff3ff'; g.shadowBlur = 10;
    g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(-7, 8); g.closePath(); g.fill();
    g.restore();
  }

  /* ---------- camera ---------- */
  var tmpV = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function updateCamera(dt, rx, ry, rz, rpsi) {
    var car = sim.car, spd = car.speed();
    var fwdX = Math.sin(rpsi), fwdZ = Math.cos(rpsi);
    // chase the direction of travel more than the nose, so drifts show the car's side
    var dx = fwdX, dz = fwdZ;
    if (spd > 3) { var vx = car.vx / spd, vz = car.vz / spd, k = Math.min(1, (spd - 3) / 8) * 0.62; dx = fwdX * (1 - k) + vx * k; dz = fwdZ * (1 - k) + vz * k; }
    var l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    var follow = 1 - Math.exp(-dt * 4.2);
    camDir.x += (dx - camDir.x) * follow; camDir.z += (dz - camDir.z) * follow;
    var portrait = camera.aspect < 1;
    var dist = (portrait ? 8.6 : 6.4) + Math.min(2.2, spd * 0.045);
    var height = (portrait ? 3.4 : 2.45) + Math.min(0.8, spd * 0.012);
    var tx = rx - camDir.x * dist, tz = rz - camDir.z * dist;
    var ty = ry + height;
    if (!camInit) { camPos.set(tx, ty, tz); camInit = true; }
    var pk = 1 - Math.exp(-dt * 7.5);
    camPos.x += (tx - camPos.x) * pk; camPos.z += (tz - camPos.z) * pk; camPos.y += (ty - camPos.y) * (1 - Math.exp(-dt * 5));
    // keep the camera inside the barriers so it never ends up behind a tyre wall
    var cl = T.locate(camPos.x, camPos.z, sim.loc ? sim.loc.i : null), lim = T.WALL - 1.8;
    if (Math.abs(cl.lat) > lim) { var push = Math.abs(cl.lat) - lim, sg = cl.lat > 0 ? 1 : -1; camPos.x -= cl.p.nx * sg * push; camPos.z -= cl.p.nz * sg * push; }
    var ground = Math.max(sim.loc ? sim.loc.y : ry, cl.y);
    if (camPos.y < ground + 1.2) camPos.y = ground + 1.2;
    camLook.set(rx + camDir.x * 3.2, ry + 0.95, rz + camDir.z * 3.2);
    var fovT = (portrait ? 74 : 60) + Math.min(16, Math.max(0, spd - 10) * 0.32);
    camFov += (fovT - camFov) * (1 - Math.exp(-dt * 3));
    camera.fov = camFov; camera.updateProjectionMatrix();
    camera.position.copy(camPos);
    if (shake > 0.001) {
      var s = shake * shake * 0.32;
      camera.position.x += (Math.random() - 0.5) * s; camera.position.y += (Math.random() - 0.5) * s; camera.position.z += (Math.random() - 0.5) * s;
      shake = Math.max(0, shake - dt * 2.6);
    }
    camera.lookAt(camLook);
    if (SS.debug && SS.debug.coverCam) {
      var cc = SS.debug.coverCam, vs = car.speed() || 1, s2 = car.vx / vs, c2 = car.vz / vs;
      camera.position.set(rx + s2 * cc[0] + c2 * cc[1], ry + cc[2], rz + c2 * cc[0] - s2 * cc[1]);
      camera.fov = cc[3] || 50; camera.updateProjectionMatrix();
      camera.lookAt(rx + s2 * (cc[4] || 0), ry + 0.7, rz + c2 * (cc[4] || 0));
    }
  }

  /* ---------- car visuals ---------- */
  var bodyRoll = 0, bodyPitch = 0;
  function updateCarMesh(dt, rx, ry, rz, rpsi) {
    var car = sim.car, m = world.car;
    m.group.position.set(rx, ry, rz);
    m.group.rotation.set(0, rpsi, 0);
    // body roll from lateral load, squat/dive from longitudinal
    var rollT = Math.max(-0.07, Math.min(0.07, -car.ay * 0.009));
    var pitchT = Math.max(-0.05, Math.min(0.05, -car.ax * 0.006)) - (car.pitch || 0);
    bodyRoll += (rollT - bodyRoll) * Math.min(1, dt * 8);
    bodyPitch += (pitchT - bodyPitch) * Math.min(1, dt * 8);
    m.body.rotation.set(bodyPitch, 0, bodyRoll);
    m.group.rotation.x = 0;
    for (var k = 0; k < 4; k++) {
      var w = m.wheels[k];
      w.spin.rotation.x = car.wheelRot * (k < 2 ? 1 : 1);
      if (w.front) w.pivot.rotation.y = car.steer;
    }
    m.discMat.emissiveIntensity = Math.min(3, car.brakeHeat * 3 + (car.braking > 0.3 ? 0.6 : 0));
    m.tailMat.color.setRGB(car.braking > 0.2 || car.hand ? 1 : 0.75, car.braking > 0.2 ? 0.15 : 0.08, 0.12);
  }

  /* ---------- flow ---------- */
  function persist() { BN.save(SAVE_KEY, save); }

  function showHud(on) {
    $('hud').hidden = !on; $('gauges').hidden = !on;
    $('tc').hidden = !(on && TOUCH);
    $('hTimeWrap').hidden = !timed(); $('hMedals').hidden = !timed();
    $('minimap').hidden = !on;
  }

  function resetRun() {
    sim = new SS.Sim();
    sim.car.auto = !save.manual;
    fx.clear(); camInit = false; shake = 0; shownTotal = 0;
    timeLeft = gameMode === 'challenge' ? CHAL_TIME : ATTACK_TIME; runTime = 0;
    steerIn = thrIn = brkIn = 0;
    copyPrev();
  }

  function startRun(m) { adaptHold = 2;
    audio.init();
    gameMode = m || gameMode;
    MEDALS = MEDAL_SETS[gameMode] || MEDAL_SETS.attack;
    resetRun();
    $('menu').hidden = true; $('endOv').hidden = true; $('pauseOv').hidden = true; $('helpOv').hidden = true;
    showHud(true);
    hud.pops.innerHTML = '';
    mode = 'countdown'; countT = 3;
    BN.gameplayStart();
    showCount('3');
  }

  function showCount(t) { var c = $('count'); c.hidden = false; c.textContent = t; c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; }

  function respawn() { sim.respawn(); fx.skids.last = [null, null, null, null]; fx.trails.forEach(function (t) { t.clear(); }); copyPrev(); camInit = false; steerIn = thrIn = 0; }

  function pause(on) {
    if (on && (mode === 'play' || mode === 'countdown')) {
      pausedFrom = mode; mode = 'paused'; $('pauseOv').hidden = false; BN.gameplayStop(); audio.suspend(true); $('pResume').focus();
    } else if (!on && mode === 'paused') {
      mode = pausedFrom || 'play'; $('pauseOv').hidden = true; BN.gameplayStart(); audio.suspend(false); last = performance.now();
    }
  }
  var pausedFrom = 'play';

  function toMenu() {
    mode = 'menu';
    BN.gameplayStop(); audio.suspend(false);
    $('pauseOv').hidden = true; $('endOv').hidden = true; $('count').hidden = true;
    showHud(false);
    hud.drift.classList.remove('on'); hud.pops.innerHTML = '';
    resetRun();
    sim.car.auto = true;
    sim.resetCar(T.start + 260, 20);
    copyPrev();
    refreshMenu();
    $('menu').hidden = false;
  }

  function finishAttack() {
    if (sim.chain.on) sim.bank();
    handleEvents();
    mode = 'results';
    BN.gameplayStop();
    var total = sim.total, medal = 0;
    for (var k = 0; k < 3; k++) if (total >= MEDALS[k][1]) medal = k + 1;
    var isBest = total > best(gameMode);
    if (isBest) save.best[bk(gameMode)] = total;
    save.medals[bk(gameMode)] = Math.max(save.medals[bk(gameMode)] | 0, medal);
    persist();
    BN.score(total, 'Points', true);
    var md = $('eMedal');
    md.className = 'medal ' + (medal ? MEDALS[medal - 1][0] : 'none');
    md.textContent = medal ? MEDALS[medal - 1][0].toUpperCase() : 'NO MEDAL';
    $('eTitle').textContent = medal === 3 ? 'Gold run!' : 'Time!';
    $('eScore').textContent = fmt(total);
    var eb = $('eBest');
    var nextM = MEDALS[medal] ? MEDALS[medal] : null;
    eb.textContent = isBest && total > 0 ? 'New personal best' : 'Best ' + fmt(best(gameMode)) + (nextM ? ' · ' + nextM[0] + ' at ' + fmt(nextM[1]) : '');
    eb.classList.toggle('new', isBest && total > 0);
    $('eStats').innerHTML =
      '<li>Biggest drift<b>' + fmt(sim.stats.best) + '</b></li>' +
      '<li>Longest chain<b>' + sim.stats.longest.toFixed(1) + ' s</b></li>' +
      '<li>Clip zones<b>' + sim.stats.clips + '</b></li>' +
      '<li>Drifts banked<b>' + sim.stats.banks + '</b></li>';
    $('endOv').hidden = false;
    $('eRetry').focus();
  }

  function refreshMenu() {
    function lbl(m) { var b = best(m), md = medalOf(m), set = MEDAL_SETS[m]; return b ? fmt(b) + (md ? ' · ' + set[md - 1][0] : '') : (m === 'challenge' ? '1:00' : '2:00'); }
    $('bestAttack').textContent = lbl('attack');
    $('bestChal').textContent = lbl('challenge');
    $('bestFree').textContent = best('free') ? 'Best ' + fmt(best('free')) : 'No timer';
    Array.prototype.forEach.call($('maps').children, function (x) { x.setAttribute('aria-checked', x.getAttribute('data-map') === T.mapId ? 'true' : 'false'); });
  }

  function buildPaints() {
    var wrap = $('paints');
    PAINTS.forEach(function (c, i) {
      var b = document.createElement('button');
      b.className = 'paint'; b.style.background = c; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', 'Colour ' + (i + 1));
      b.setAttribute('aria-checked', i === save.paint ? 'true' : 'false');
      tap(b, function () {
        save.paint = i; persist(); world.setPaint(c);
        Array.prototype.forEach.call(wrap.children, function (x, j) { x.setAttribute('aria-checked', j === i ? 'true' : 'false'); });
      });
      wrap.appendChild(b);
    });
  }

  function showHelp(on) { $('helpOv').hidden = !on; if (on) $('helpClose').focus(); }

  // On a phone the game page shows the game in a small box: ask the site for full screen when a run starts.
  function wantBig() {
    if (!TOUCH || window.parent === window) return;
    var sw = Math.max(screen.width, screen.height), sh = Math.min(screen.width, screen.height);
    if (window.innerWidth * window.innerHeight < 0.6 * sw * sh) { try { window.parent.postMessage({ bn: 1, type: 'fullscreen', payload: null }, '*'); } catch (_) {} }
  }
  // buttons react on finger lift as well as click, because some phones drop the click inside the game frame
  function tap(el, fn) {
    var lastTouch = 0;
    function run(e) { try { fn(e); } catch (er) { reportErr(er); } }
    el.addEventListener('pointerup', function (e) { if (e.pointerType === 'mouse') return; lastTouch = Date.now(); run(e); });
    el.addEventListener('click', function (e) { if (Date.now() - lastTouch < 600) return; run(e); });
  }
  tap($('mAttack'), function () { wantBig(); startRun('attack'); });
  tap($('mFree'), function () { wantBig(); startRun('free'); });
  tap($('mChal'), function () { wantBig(); startRun('challenge'); });
  function goMap(id) {
    if (id === T.mapId || !T.maps[id]) return;
    save.map = id; persist();
    var q = location.search.replace(/[?&]map=[a-z]+/, '').replace(/^&/, '?');
    q += (q ? '&' : '?') + 'map=' + id;
    setTimeout(function () { location.replace(location.pathname + q); }, 120);
  }
  Object.keys(T.maps).forEach(function (id) {
    var b = document.createElement('button');
    b.className = 'mapb'; b.textContent = T.maps[id].name; b.setAttribute('role', 'radio'); b.setAttribute('data-map', id);
    tap(b, function () { goMap(id); });
    $('maps').appendChild(b);
  });
  tap($('helpBtn'), function () { showHelp(true); });
  tap($('helpClose'), function () { showHelp(false); });
  tap($('pauseBtn'), function () { audio.init(); pause(true); });
  tap($('resetBtn'), function () { if (mode === 'play' || mode === 'countdown') respawn(); });
  tap($('pResume'), function () { pause(false); });
  tap($('pRestart'), function () { $('pauseOv').hidden = true; startRun(gameMode); });
  tap($('pMenu'), function () { toMenu(); });
  tap($('eRetry'), function () { startRun(gameMode); });
  tap($('eMenu'), function () { toMenu(); });
  tap($('gUp'), function () { shiftGear(1); });
  tap($('gDn'), function () { shiftGear(-1); });
  tap($('gMode'), function () { if (mode !== 'play') return; sim.car.auto = !sim.car.auto; save.manual = !sim.car.auto; $('manualTog').checked = save.manual; persist(); banner(sim.car.auto ? 'Automatic gears' : 'Manual gears'); });
  $('manualTog').addEventListener('change', function (e) { save.manual = e.target.checked; persist(); });

  BN.onPause(function (p) { if (p && (mode === 'play' || mode === 'countdown')) pause(true); });
  BN.onMute(function (m) { audio.setMuted(m); });

  /* ---------- main loop ---------- */
  function copyPrev() { var c = sim.car; prev.x = c.x; prev.z = c.z; prev.y = c.y; prev.psi = c.psi; }
  function lerpAngle(a, b, t) { var d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; }

  var acc = 0, last = performance.now(), clock = 0, freeBestShown = 0;
  function physicsStep() {
    copyPrev();
    var inp;
    var demo = mode === 'menu' || AUTOPLAY;
    if (SS.debug && SS.debug.forceInput) inp = SS.debug.forceInput;
    else if (demo) inp = sim.ai(DT);
    else if (mode === 'play') inp = gatherInput(DT);
    else { inp = gatherInput(DT); inp.brake = 0; inp.hand = 1; }
    sim.step(DT, inp, mode === 'play' || AUTOPLAY);
    fx.step(DT, sim.car, sim);
    if (mode === 'play') {
      runTime += DT;
      if (timed()) { timeLeft -= DT; if (timeLeft <= 0) { timeLeft = 0; finishAttack(); } }
      else if (sim.stats.best > best('free')) { save.best[bk('free')] = sim.stats.best; if (sim.stats.best - freeBestShown > 0) { freeBestShown = sim.stats.best; persistSoon(); } }
    }
    // a stuck demo car (menu) gets put back on the road
    if (mode === 'menu' && sim.car.speed() < 1) { sim._stuck = (sim._stuck || 0) + DT; if (sim._stuck > 2.5) { sim._stuck = 0; sim.resetCar(sim.loc.i + 10, 15); copyPrev(); } } else sim._stuck = 0;
    handleEvents();
  }
  var persistT = 0;
  function persistSoon() { persistT = 1; }

  function frame(now) {
    if (!CAPTURE) requestAnimationFrame(frame);
    try { frameBody(now); } catch (e) { reportErr(e); }
  }
  var errSeen = {};
  function reportErr(e) {
    var msg = (e && e.message) || String(e), at = '';
    var st = e && e.stack ? String(e.stack).split('\n') : [];
    for (var i = 0; i < st.length; i++) { var m = /([\w.-]+\.js):(\d+)/.exec(st[i]); if (m) { at = ' @ ' + m[1] + ':' + m[2]; break; } }
    var key = msg + at; if (errSeen[key]) return; errSeen[key] = 1;
    if (window.SSshowError) SSshowError(msg + at);
  }
  function frameBody(now) {
    var rawDt = (now - last) / 1000;
    var dt = Math.min(0.1, rawDt); last = now;
    adapt(rawDt);
    if (mode === 'paused') { renderer.render(scene, camera); return; }
    clock += dt;
    if (mode === 'countdown') {
      var before = Math.ceil(countT);
      countT -= dt;
      var after = Math.ceil(countT);
      if (after !== before) { if (after > 0) { showCount(String(after)); audio.chime([440], 0.08); } else { mode = 'play'; showCount('GO'); setTimeout(function () { $('count').hidden = true; }, 700); audio.chime([880, 1320], 0.1); } }
    }
    acc += dt;
    var steps = 0;
    while (acc >= DT && steps < 6) { physicsStep(); acc -= DT; steps++; }
    if (steps === 6) acc = 0;
    if (persistT > 0) { persistT -= dt; if (persistT <= 0) persist(); }
    var a = acc / DT, c = sim.car;
    var rx = prev.x + (c.x - prev.x) * a, rz = prev.z + (c.z - prev.z) * a, ry = prev.y + (c.y - prev.y) * a, rpsi = lerpAngle(prev.psi, c.psi, a);
    fx.update(dt);
    world.update(dt, clock, c);
    updateCarMesh(dt, rx, ry, rz, rpsi);
    updateCamera(dt, rx, ry, rz, rpsi);
    audio.update(c, fx.slip || 0, mode === 'play' || mode === 'countdown');
    if (mode === 'play' || mode === 'countdown' || mode === 'results') updateHud(dt);
    if (!skipRender) renderer.render(scene, camera);
  }
  var skipRender = false;
  // drop the render resolution on slow phones so the game keeps moving
  var slowT = 0, fastT = 0, adaptHold = 4;
  function adapt(rawDt) {
    if (adaptHold > 0) { adaptHold -= Math.min(rawDt, 0.1); return; }
    if (CAPTURE || mode !== 'play' || !(rawDt > 0) || rawDt > 0.5 || document.hidden) return;
    if (rawDt > 1 / 40) { slowT += rawDt; fastT = 0; } else { fastT += rawDt; slowT = Math.max(0, slowT - rawDt * 0.5); }
    var next = curDpr;
    if (slowT > 2 && curDpr > 1) { next = Math.max(1, curDpr - 0.25); slowT = 0; }
    else if (fastT > 6 && curDpr < maxDpr) { next = Math.min(maxDpr, curDpr + 0.1); fastT = 0; }
    if (next !== curDpr) { curDpr = next; renderer.setPixelRatio(curDpr); resize(); }
  }

  SS.debug = { fx: fx, world: world, renderer: renderer, get sim() { return sim; } };

  BN.ready(function () {
    var s = BN.load(SAVE_KEY, null);
    if (s && typeof s === 'object') {
      save.best = Object.assign({ attack: 0, free: 0 }, s.best || {});
      save.medals = s.medals && typeof s.medals === 'object' ? s.medals : {};
      if (s.map && T.maps[s.map]) save.map = s.map;
      if (save.map !== T.mapId && !/[?&]map=/.test(location.search) && !AUTOPLAY && !CAPTURE) { goMap(save.map); return; }
      save.medal = s.medal | 0; save.paint = Math.min(PAINTS.length - 1, s.paint | 0); save.manual = !!s.manual;
    }
    world.setPaint(PAINTS[save.paint]);
    $('manualTog').checked = save.manual;
    buildPaints();
    toMenu();
    if (AUTOPLAY) { $('menu').hidden = true; mode = 'play'; gameMode = 'free'; showHud(!document.documentElement.classList.contains('clean')); sim.resetCar((T.start + 1400) % T.n, 18); copyPrev(); }
    if (CAPTURE) {
      var fake = 0; last = 0;
      SS.debug.tick = function (n, fps, quick) { for (var i = 0; i < (n || 1); i++) { fake += 1000 / (fps || 30); skipRender = !!quick && i < n - 1; frame(fake); } skipRender = false; };
    } else requestAnimationFrame(function (t) { last = t; frame(t); });
    BN.loaded();
  });
})();
