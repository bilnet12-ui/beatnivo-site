'use strict';
/* =====================================================================
   BACK-ALLEY CLINIC – kaotiskt co-op-operationsspel (en fil, ingen build)
   1. Grund & geometri   2. Patientgenerator   3. Simulering (fysik, verktyg)
   4. Regler & betyg     5. Ljud (Web Audio)   6. Effekter
   7. Rendering          8. Input              9. Nätverk (BNNet)   10. UI
   ===================================================================== */

/* ===================== 1. GRUND & GEOMETRI ===================== */
const $ = id => document.getElementById(id);
const cv = $('cv'), g = cv.getContext('2d');
const W = 1280, H = 720;
let mode = 'menu';            // 'menu' | 'solo' | 'host' | 'client' | 'lobby'
let myRole = 'surgeon';       // 'surgeon' | 'specialist'
let view = 'split';
let localId = 1;
let S = null;                 // simuleringstillstånd (värd/solo) eller spegel (klient)
const QS = new URLSearchParams(location.search);

const SURF  = {x: 40, y: 96, w: 960, h: 612};
const TABLE = {x: 40, y: 96, w: 960, h: 480};
const TRAY  = {x: 40, y: 592, w: 960, h: 116};
const HEAD  = {x: 190, y: 330, r: 72};
const NOSE  = {x: 200, y: 330};
const TORSO = {x: 500, y: 330, rx: 245, ry: 145};
const CAV   = {x: 482, y: 330, rx: 155, ry: 95};
const LEGS  = [{x: 718, y: 262, w: 228, h: 56}, {x: 718, y: 342, w: 228, h: 56}];
const ARMS  = [{x: 300, y: 150, w: 350, h: 34}, {x: 300, y: 476, w: 350, h: 34}];
const PLUG  = {x: 50, y: 190};
const TAG   = {x: 978, y: 432};

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const wrapAng = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
const inEll = (x, y, e) => ((x - e.x) / e.rx) ** 2 + ((y - e.y) / e.ry) ** 2 <= 1;
const onSurf = (x, y) => inRect(x, y, SURF);
const inTorso = (x, y) => inEll(x, y, TORSO);
const inCavity = (x, y) => inEll(x, y, CAV);
const onPatient = (x, y) => inTorso(x, y) || dist(x, y, HEAD.x, HEAD.y) <= HEAD.r || LEGS.some(r => inRect(x, y, r)) || ARMS.some(r => inRect(x, y, r));
const onSkin = (x, y) => onPatient(x, y) && !inCavity(x, y);
const rnd = (a, b) => a + Math.random() * (b - a);
function mulberry(a){ return function(){ a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function segDist(px, py, ax, ay, bx, by){
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

const WCOL = {red: '#e3342f', blue: '#3a66ff', yellow: '#ffd83a', green: '#2fbf55', white: '#f4f4f4', purple: '#a64dff', black: '#222'};
const TOECOL = {red: '#e3342f', blue: '#3a66ff', yellow: '#ffd83a', green: '#2fbf55'};
const COLORS = ['#ffd23f', '#4fc3f7', '#ff7ab6', '#8bc34a', '#ff9f43', '#b39ddb'];

const TOOLDEF = {
  saw:     {L: 118, name: 'RUSTY BONESAW',   hint: 'Hold to rev it. Cut cables with the tip.'},
  tongs:   {L: 104, name: 'FLOPPY TONGS',    hint: 'Hold to grip, let go to drop.'},
  tape:    {L: 0,   name: 'DUCT TAPE',       hint: 'Click to slap a strip. Stops bleeding.'},
  defib:   {L: 62,  name: 'ZAP PADDLES',     hint: 'Hold to charge, let go on the chest.'},
  syringe: {L: 84,  name: 'MYSTERY SYRINGE', hint: 'Click on the patient = 1 dose.'}
};
const TOOL_ORDER = ['saw', 'tongs', 'tape', 'defib', 'syringe'];
const TOOL_SPAWN = {saw: [70, 652, 0], tongs: [250, 640, 0.05], tape: [450, 650, 0], defib: [560, 652, 0], syringe: [690, 648, -0.05]};

const FIRST = ['Gösta', 'Bert', 'Agneta', 'Ronny', 'Birgitta', 'Leif', 'Majken', 'Sture', 'Doris', 'Kjell', 'Gunnel', 'Lasse'];
const LAST = ['Kettlebottom', 'Sprocket', 'Flapjack', 'Wobbleton', 'Crumbsby', 'Noodleman', 'Pickering', 'Toastwell', 'Buttersnap', 'Grumblewick'];
const NOTES = ['"feels funny"', 'found in parking lot', 'insurance: no', 'paid in coupons', 'allergic to vibes', 'says hi', 'DO NOT LISTEN TO HIM', 'brought own snacks'];
const SKINS = ['#f2c09b', '#d99b6c', '#a8714a', '#f5d0b0', '#8a5a3b', '#cfe3a6'];

/* ===================== 2. PATIENTGENERATOR ===================== */
function mkBody(kind, name, label, x, y, r, m, extra){
  return Object.assign({kind, name, label, x, y, vx: 0, vy: 0, a: 0, va: 0, r, m, hx: x, hy: y, tx: x, ty: y, ta: 0,
    attached: kind === 'organ', tether: false, stuck: false, removed: false, floor: false, floorT: 0, heldBy: -1, angry: 0}, extra || {});
}
function rimPt(ang){ return {x: CAV.x + Math.cos(ang) * CAV.rx * 0.9, y: CAV.y + Math.sin(ang) * CAV.ry * 0.88}; }
function newSim(seed, num, force){
  const R = mulberry(seed);
  const pick = a => a[Math.floor(R() * a.length)];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--){ const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  let type = pick(['morning', 'diy', 'spaghetti']);
  if (QS.get('case') && ['morning', 'diy', 'spaghetti'].includes(QS.get('case')) && num === 1) type = QS.get('case');
  if (force && force.type) type = force.type;
  const cs = {seed, num, type, name: pick(FIRST) + ' ' + pick(LAST), note: pick(NOTES), skin: pick(SKINS),
    toe: pick(['red', 'blue', 'yellow', 'green']), teeth: 1 + Math.floor(R() * 8), blood: pick(['O', 'A', 'B', 'AB']),
    baseBpm: 76 + Math.floor(R() * 46)};
  if (force) for (const k of ['toe', 'teeth', 'blood', 'baseBpm']) if (k in force) cs[k] = force[k];
  cs.teethSlots = shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, cs.teeth).sort((a, b) => a - b);
  cs.reqDoses = Math.max(0, {O: 0, A: 1, B: 2, AB: 3}[cs.blood] - (cs.toe === 'green' ? 1 : 0));
  cs.reqStrips = Math.max(1, Math.floor(cs.teeth / 2)) + (cs.toe === 'yellow' ? 1 : 0);
  const st = {cs, t: 0, timeLeft: 180, phase: 'play', outcome: '', bodies: [], wires: [], tools: [], strips: [], wounds: [], hands: new Map(), evq: [], result: null, endT: 0,
    vit: {bpm: cs.baseBpm, blood: 100, stress: 0, flutter: false, flutterDone: false, flutterAt: 32 + R() * 38, doses: 0, invaded: false, awakeT: 0, bouncy: false},
    stats: {wrongCuts: 0, wrongOrder: 0, rips: 0, woke: 0, overdose: 0, organLoose: 0, floorDrops: 0, booms: 0, zaps: 0, spleen: 0, strips: 0, stripWrong: false},
    deco: []};
  const B = st.bodies;
  const addB = b => { b.idx = B.length; B.push(b); return b; };
  // organ
  addB(mkBody('organ', 'lungL', 'left lung', 378, 286, 28, 1));
  addB(mkBody('organ', 'lungR', 'right lung', 378, 374, 28, 1));
  addB(mkBody('organ', 'heart', 'heart', 446, 330, 24, 1));
  addB(mkBody('organ', 'liver', 'liver', 566, 280, 27, 1.2));
  addB(mkBody('organ', 'stomach', 'stomach', 566, 382, 27, 1));
  addB(mkBody('organ', 'spleen', 'spleen', 618, 330, 15, 0.7));
  const wire = (color, role, obj, ang, bx, by) => {
    const b = B[obj];
    const w = {color, role, obj, ox: Math.cos(ang) * b.r * 0.75, oy: Math.sin(ang) * b.r * 0.75, bx, by, cut: false, sag: (R() - .5) * 40};
    w.idx = st.wires.length; st.wires.push(w); return w;
  };
  const pool = ['red', 'blue', 'yellow', 'green', 'white', 'purple'];
  if (type === 'morning'){
    cs.ringing = force && 'ringing' in force ? force.ringing : R() < 0.5;
    cs.serial = 'KLK-' + (1000 + Math.floor(R() * 9000));
    cs.toasterOn = force && 'toasterOn' in force ? force.toasterOn : R() < 0.5;
    const odd = (+cs.serial.slice(-1)) % 2 === 1;
    let cols;
    if (cs.ringing) cols = ['blue', 'red', pick(['yellow', 'green', 'white', 'purple'])];
    else { const tg = odd ? 'yellow' : 'green'; cols = [tg, ...shuffle(pool.filter(c => c !== tg)).slice(0, 2)]; }
    shuffle(cols);
    const clock = addB(mkBody('obj', 'clock', 'alarm clock', 505, 330, 25, 1.2, {tether: true, ringing: cs.ringing, serial: cs.serial}));
    const angs = [-2.3, -0.5, 1.6];
    cols.forEach((c, i) => { const p = rimPt(angs[i] + (R() - .5) * .4); wire(c, 'clock', clock.idx, angs[i], p.x, p.y); });
    const toaster = addB(mkBody('obj', 'toaster', 'toaster', 114, 330, 40, 2, {stuck: true, tether: cs.toasterOn, on: cs.toasterOn}));
    wire('black', 'cord', toaster.idx, Math.PI * 1.25, PLUG.x, PLUG.y);
    cs.order = cs.ringing ? ['clock', 'toaster'] : (cs.teeth > 5 ? ['toaster', 'clock'] : ['clock', 'toaster']);
  } else if (type === 'diy'){
    cs.hat = R() < 0.5 ? 'red' : 'blue';
    cs.serial = 'BAT-' + (100 + Math.floor(R() * 900));
    const bat = addB(mkBody('obj', 'battery', 'car battery', 498, 300, 27, 2.5, {tether: true, serial: cs.serial, cutN: 0,
      batOrder: cs.blood === 'AB' ? ['red', 'black'] : ['black', 'red']}));
    const cols = shuffle(['red', 'black', 'white']);
    const angs = [-2.5, -1.0, 0.4];
    cols.forEach((c, i) => { const p = rimPt(angs[i] + (R() - .5) * .3 - 0.2); wire(c, 'battery', bat.idx, angs[i], p.x, p.y); });
    addB(mkBody('obj', 'gnome', 'garden gnome', 512, 376, 26, 3, {stuck: true, hat: cs.hat}));
    cs.order = cs.hat === 'red' ? ['gnome', 'battery'] : ['battery', 'gnome'];
  } else {
    const n = R() < 0.5 ? 4 : 5;
    const hasRed = R() < 0.5;
    let need = [];
    if (n >= 5 && !hasRed) need = ['white'];
    else { if (hasRed) need.push('red'); if (cs.toe === 'blue') need.push('green'); else need.push('yellow', 'purple'); }
    const rest = shuffle(pool.filter(c => !need.includes(c) && (hasRed || c !== 'red')));
    const cols = shuffle(need.concat(rest).slice(0, n));
    const cube = addB(mkBody('obj', 'cube', 'puzzle cube', 505, 332, 22, 1, {tether: true}));
    cols.forEach((c, i) => { const ang = -Math.PI + (i + .5) * (2 * Math.PI / n) + (R() - .5) * .3; const p = rimPt(ang); wire(c, 'spag', cube.idx, ang, p.x, p.y); });
    cs.nSpag = n; cs.order = ['cube'];
    for (let i = 0; i < 6; i++){ // dekorativ glödande spagetti runt organen
      const pts = []; let x = CAV.x + (R() - .5) * 240, y = CAV.y + (R() - .5) * 140;
      for (let k = 0; k < 7; k++){ pts.push([x, y]); x = clamp(x + (R() - .5) * 90, CAV.x - 140, CAV.x + 140); y = clamp(y + (R() - .5) * 70, CAV.y - 80, CAV.y + 80); }
      st.deco.push({c: pick(['#ff5fd2', '#5ff2ff', '#b6ff5f', '#ffb35f']), pts});
    }
  }
  // verktyg
  st.tools = TOOL_ORDER.map((type, i) => { const s = TOOL_SPAWN[type];
    return {i, type, x: s[0], y: s[1], a: s[2], vx: 0, vy: 0, va: 0, tx: s[0], ty: s[1], ta: s[2], holder: -1, charge: 0, using: false, prevUsing: false, taped: false, cd: 0, grip: -1, closeT: 0, floor: false, floorT: 0, sparkT: 0}; });
  // en startblödning på huden
  const wp = pick([[300, 252], [690, 250], [680, 412], [318, 408], [820, 292]]);
  st.wounds.push({x: wp[0], y: wp[1], rate: 0.7, taped: false});
  return st;
}
function makeHand(pid, name, color){
  return {pid, name, color, x: 640, y: 500, down: false, press: false, dropReq: false, ignoreUse: false, tool: -1, ang: -2.3, lastPc: 0, lastDr: 0, tx: 640, ty: 500};
}

/* ===================== 3. SIMULERING ===================== */
function tipOf(tl){ const L = TOOLDEF[tl.type].L; return {x: tl.x + Math.cos(tl.a) * L, y: tl.y + Math.sin(tl.a) * L}; }
function toolDist(tl, x, y){ const t = tipOf(tl); return tl.type === 'tape' ? Math.max(0, dist(x, y, tl.x, tl.y) - 10) : segDist(x, y, tl.x - Math.cos(tl.a) * 10, tl.y - Math.sin(tl.a) * 10, t.x, t.y); }
function wirePts(w){
  const b = S.bodies[w.obj];
  const ax = b.x + w.ox, ay = b.y + w.oy, bx = w.bx, by = w.by;
  const mx = (ax + bx) / 2, my = (ay + by) / 2, l = Math.hypot(bx - ax, by - ay) || 1;
  const nx = -(by - ay) / l, ny = (bx - ax) / l;
  const cx = mx + nx * w.sag, cy = my + ny * w.sag;
  const pts = [];
  for (let i = 0; i <= 10; i++){ const t = i / 10, u = 1 - t; pts.push([u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by]); }
  return pts;
}
function wireHit(w, x, y, tol){
  const p = wirePts(w);
  for (let i = 0; i < p.length - 1; i++) if (segDist(x, y, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]) < tol) return true;
  return false;
}
const bodyByName = n => S.bodies.find(b => b.name === n);
const batteryInside = () => { const b = bodyByName('battery'); return !!(b && !b.removed); };

function simStep(dt){
  if (S.phase === 'over') return;
  S.t += dt;
  if (S.phase === 'play'){ S.timeLeft -= dt; if (S.timeLeft <= 0){ S.timeLeft = 0; endCase('timeout'); } }
  else if (S.phase === 'ending'){
    S.endT -= dt;
    if (S.endT <= 0){ S.phase = 'over'; S.result = computeResult(); showScore(S.result); if (mode === 'host') broadcast({t: 'res', r: S.result, n: S.cs.num}); }
  }
  for (const h of S.hands.values()) handStep(h, dt);
  for (const tl of S.tools) toolStep(tl, dt);
  bodiesStep(dt);
  if (S.phase === 'play') vitalsStep(dt);
}

function handStep(h, dt){
  if (h.dropReq){ h.dropReq = false; if (h.tool >= 0) dropTool(h); }
  if (h.press){ h.press = false; onPress(h); }
  if (!h.down) h.ignoreUse = false;
  const tl = h.tool >= 0 ? S.tools[h.tool] : null;
  if (tl) tl.using = h.down && !h.ignoreUse && S.phase === 'play';
}
function onPress(h){
  if (S.phase !== 'play') return;
  if (h.tool < 0){
    if (dist(h.x, h.y, NOSE.x, NOSE.y) < 24){ boop(h); return; }
    let best = -1, bd = 26;
    for (const tl of S.tools){ if (tl.holder >= 0 || tl.floor) continue; const d = toolDist(tl, h.x, h.y); if (d < bd){ bd = d; best = tl.i; } }
    if (best >= 0){
      const tl = S.tools[best];
      if (tl.taped){ tl.taped = false; emit({k: 's', n: 'rip'}); emit({k: 't', x: tl.x, y: tl.y - 24, s: 'UN-TAPED', c: '#ddd'}); }
      tl.holder = h.pid; h.tool = best; h.ignoreUse = true; tl.charge = 0;
      emit({k: 's', n: 'pick'});
      return;
    }
    // peta på saker med handen
    for (const b of S.bodies){
      if (b.floor || dist(h.x, h.y, b.x, b.y) > b.r + 4) continue;
      b.vx += rnd(-120, 120); b.vy += rnd(-120, 120);
      if (b.name === 'spleen'){ angerSpleen(b); } else emit({k: 's', n: 'squish'});
      emit({k: 't', x: b.x, y: b.y - b.r - 8, s: 'poke', c: '#fff'});
      return;
    }
    return;
  }
  const tl = S.tools[h.tool];
  if (tl.type === 'tape') tapeSlap(tl);
  else if (tl.type === 'syringe') inject(tl);
}
function dropTool(h){
  const tl = S.tools[h.tool];
  h.tool = -1; tl.holder = -1; tl.using = false;
  if (tl.grip >= 0) releaseGrip(tl);
  if (tl.type === 'defib' && tl.charge > 0.4) discharge(tl, {x: tl.x, y: tl.y}, true);
  tl.charge = 0;
  emit({k: 's', n: 'clank'}); emit({k: 'sh', a: 4});
}
function releaseGrip(tl, slip){
  const b = S.bodies[tl.grip]; tl.grip = -1;
  if (!b) return;
  b.heldBy = -1;
  if (slip){ b.vx = tl.vx * 0.9 + rnd(-80, 80); b.vy = tl.vy * 0.9 + rnd(-80, 80); emit({k: 't', x: b.x, y: b.y - 30, s: 'WHOOPS!', c: '#ffd23f'}); emit({k: 's', n: 'squish'}); }
}

function toolStep(tl, dt){
  tl.cd = Math.max(0, tl.cd - dt);
  if (tl.floor){
    tl.floorT -= dt;
    if (tl.floorT <= 0){ const s = TOOL_SPAWN[tl.type]; Object.assign(tl, {x: s[0], y: s[1], a: s[2], vx: 0, vy: 0, va: 0, floor: false, taped: false});
      emit({k: 't', x: s[0] + 40, y: s[1] - 30, s: 'janitor returned the ' + TOOLDEF[tl.type].name.toLowerCase(), c: '#cfe'}); }
    return;
  }
  let h = tl.holder >= 0 ? S.hands.get(tl.holder) : null;
  if (tl.holder >= 0 && !h){ tl.holder = -1; tl.using = false; if (tl.grip >= 0) releaseGrip(tl); }
  if (h){
    const heavy = tl.grip >= 0 ? S.bodies[tl.grip].m : 0;
    const k = 150 / (1 + heavy * 0.25), c = 15;
    let ax = k * (h.x - tl.x) - c * tl.vx, ay = k * (h.y - tl.y) - c * tl.vy;
    if (tl.type === 'saw' && tl.using){ ax += rnd(-1, 1) * 7000; ay += rnd(-1, 1) * 7000; }
    tl.vx += ax * dt; tl.vy += ay * dt;
    const da = wrapAng(h.ang - tl.a);
    const torque = (ax * Math.sin(tl.a) - ay * Math.cos(tl.a)) * 0.01;
    tl.va += (55 * da - 7 * tl.va + torque) * dt;
    if (tl.type === 'saw' && tl.using) tl.va += rnd(-1, 1) * 90 * dt;
  } else if (tl.taped){ tl.vx = tl.vy = tl.va = 0; }
  else { const f = Math.exp(-7 * dt); tl.vx *= f; tl.vy *= f; tl.va *= f; }
  tl.x += tl.vx * dt; tl.y += tl.vy * dt; tl.a = wrapAng(tl.a + tl.va * dt);
  if (!h && !onSurf(tl.x, tl.y)){ tl.floor = true; tl.floorT = 1.6; if (tl.grip >= 0) releaseGrip(tl); emit({k: 's', n: 'clank'}); emit({k: 't', x: clamp(tl.x, 60, 980), y: clamp(tl.y, 110, 690), s: 'CLANG! on the floor', c: '#fff'}); return; }

  const tp = tipOf(tl);
  // spetsen knuffar organ/saker (utom tången som greppar och tejpen)
  if (h && tl.type !== 'tape' && tl.grip < 0){
    for (const b of S.bodies){
      if (b.floor || b.heldBy >= 0) continue;
      const d = dist(tp.x, tp.y, b.x, b.y), m = b.r + 6;
      if (d < m && d > 0.01){ const nx = (b.x - tp.x) / d, ny = (b.y - tp.y) / d; b.vx += nx * (m - d) * 25 / b.m; b.vy += ny * (m - d) * 25 / b.m; }
    }
  }
  const using = tl.using;
  if (tl.type === 'saw' && using) sawUse(tl, tp, dt);
  if (tl.type === 'tongs'){
    if (using){
      tl.closeT += dt;
      if (tl.grip < 0 && tl.closeT < 0.25){
        let best = null, bd = 1e9;
        for (const b of S.bodies){ if (b.floor || b.heldBy >= 0) continue; const d = dist(tp.x, tp.y, b.x, b.y); if (d < b.r + 10 && d < bd){ bd = d; best = b; } }
        if (best){ tl.grip = best.idx; best.heldBy = tl.i; emit({k: 's', n: 'grab'}); if (best.name === 'spleen') angerSpleen(best); if (best.kind === 'organ' && !S.vit.invaded) invade(); }
      }
      if (tl.grip >= 0){
        const b = S.bodies[tl.grip], sp = Math.hypot(tl.vx, tl.vy);
        let p = b.kind === 'organ' ? 0.3 : (b.name === 'gnome' ? 0.14 : 0.06);
        p *= (1 + sp / 450) * (S.vit.bouncy && b.kind === 'organ' ? 2.5 : 1);
        if (Math.random() < p * dt) releaseGrip(tl, true);
      }
    } else { tl.closeT = 0; if (tl.grip >= 0) releaseGrip(tl); }
  }
  if (tl.type === 'defib'){
    if (using){ tl.charge = Math.min(1, tl.charge + dt / 1.3); }
    else if (tl.prevUsing){ if (tl.charge > 0.2) discharge(tl, tp, false); tl.charge = 0; }
  }
  tl.prevUsing = using;
}

function sawUse(tl, tp, dt){
  for (const w of S.wires) if (!w.cut && wireHit(w, tp.x, tp.y, 9)) cutWire(w, tp);
  tl.sparkT -= dt;
  if (tl.cd > 0) return;
  for (const b of S.bodies){
    if (b.floor || dist(tp.x, tp.y, b.x, b.y) > b.r + 4) continue;
    const d = dist(tp.x, tp.y, b.x, b.y) || 1, nx = (tl.x - b.x) / d, ny = (tl.y - b.y) / d;
    tl.vx += nx * 380 + rnd(-150, 150); tl.vy += ny * 380 + rnd(-150, 150); tl.va += rnd(-8, 8);
    b.vx -= nx * 120 / b.m; b.vy -= ny * 120 / b.m;
    tl.cd = 0.3;
    if (b.kind === 'organ'){
      invade(); S.vit.stress += 7;
      if (b.name === 'spleen') angerSpleen(b);
      else emit({k: 't', x: b.x, y: b.y - 30, s: b.name === 'heart' ? 'DO NOT SAW THE HEART!' : 'OUCH! (' + b.label + ')', c: '#ff8a8a'});
      emit({k: 'p', x: tp.x, y: tp.y, n: 8, ty: 'blob'}); emit({k: 's', n: 'squish'}); emit({k: 'sh', a: 5});
    } else {
      emit({k: 'p', x: tp.x, y: tp.y, n: 16, ty: 'spark'}); emit({k: 's', n: 'clank'}); emit({k: 'sh', a: 7});
    }
    return;
  }
  if (onSkin(tp.x, tp.y)){
    invade(); addWound(tp.x, tp.y); S.vit.stress += 4;
    tl.vx += rnd(-420, 420); tl.vy += rnd(-420, 420); tl.cd = 0.45;
    emit({k: 'p', x: tp.x, y: tp.y, n: 10, ty: 'blob'}); emit({k: 's', n: 'squish'}); emit({k: 'sh', a: 6});
    emit({k: 't', x: tp.x, y: tp.y - 20, s: 'NOT THERE!', c: '#ff8a8a'});
  } else if (!onPatient(tp.x, tp.y) && onSurf(tp.x, tp.y) && tl.sparkT <= 0){
    tl.sparkT = 0.12; emit({k: 'p', x: tp.x, y: tp.y, n: 6, ty: 'spark'}); emit({k: 'sh', a: 2});
    tl.vx += rnd(-120, 120); tl.vy += rnd(-120, 120);
  }
}
function addWound(x, y){
  const near = S.wounds.find(w => !w.taped && dist(w.x, w.y, x, y) < 22);
  if (near){ near.rate = Math.min(3, near.rate + 0.3); return; }
  if (S.wounds.length < 14) S.wounds.push({x, y, rate: 0.8, taped: false});
}
function angerSpleen(b){
  if (b.angry > 0.5) return;
  b.angry = 3; S.stats.spleen++; S.vit.stress += 12;
  emit({k: 'big', s: 'YOU ANGERED THE SPLEEN', c: '#c58bff'}); emit({k: 's', n: 'wrong'});
}
function tapeSlap(tl){
  if (tl.cd > 0) return; tl.cd = 0.3;
  const x = tl.x, y = tl.y;
  const strip = {x, y, a: rnd(-1.2, 1.2), w: 0};
  for (const w of S.wounds) if (!w.taped && dist(w.x, w.y, x, y) < 26){ w.taped = true; strip.w = 1; strip.x = w.x; strip.y = w.y; }
  for (const o of S.tools){
    if (o === tl || o.holder >= 0 || o.floor || o.taped) continue;
    if (onPatient(o.x, o.y) && toolDist(o, x, y) < 22){ o.taped = true; emit({k: 'big', s: 'YOU TAPED THE ' + TOOLDEF[o.type].name + ' TO THE PATIENT', c: '#ddd'}); }
  }
  S.strips.push(strip); if (S.strips.length > 70) S.strips.shift();
  emit({k: 's', n: 'rip'}); emit({k: 'sh', a: 2});
  if (strip.w) emit({k: 't', x, y: y - 26, s: 'BLEEDING STOPPED', c: '#9f9'});
  else if (inCavity(x, y)) emit({k: 't', x, y: y - 26, s: 'strip in the hatch', c: '#ddd'});
}
function inject(tl){
  if (tl.cd > 0) return; tl.cd = 0.5;
  const tp = tipOf(tl), v = S.vit;
  if (!onPatient(tp.x, tp.y)){ emit({k: 'p', x: tp.x, y: tp.y, n: 8, ty: 'green'}); emit({k: 's', n: 'squirt'}); emit({k: 't', x: tp.x, y: tp.y - 20, s: 'missed the patient', c: '#9f9'}); return; }
  v.doses++;
  emit({k: 'p', x: tp.x, y: tp.y, n: 14, ty: 'green'}); emit({k: 's', n: 'inject'});
  emit({k: 't', x: tp.x, y: tp.y - 24, s: '+1 DOSE (' + v.doses + ')', c: '#7dff7d', z: 22});
  if (!v.invaded) v.stress -= 4; else v.stress = Math.max(-40, v.stress - 15);
  if (v.flutter && batteryInside()){ v.flutter = false; v.flutterDone = true; emit({k: 'big', s: 'HEART CALMED DOWN!', c: '#7dff7d'}); emit({k: 's', n: 'good'}); }
  if (!v.bouncy && v.doses > S.cs.reqDoses + 2) goBouncy();
}
function goBouncy(){
  const v = S.vit; if (v.bouncy) return;
  v.bouncy = true; S.stats.overdose++; v.stress -= 10;
  emit({k: 'big', s: 'OVERDOSE! ORGANS GO BOING', c: '#7dff7d'}); emit({k: 's', n: 'boing'});
}
function invade(){
  const v = S.vit; if (v.invaded) return;
  v.invaded = true;
  const r = S.cs.reqDoses;
  if (v.doses < r){ S.stats.woke++; v.awakeT = 4.5; v.stress += 22; emit({k: 'big', s: 'THE PATIENT WOKE UP!', c: '#ff6b6b'}); emit({k: 's', n: 'scream'}); emit({k: 'sh', a: 12}); }
  else if (v.doses > r) goBouncy();
  else emit({k: 't', x: HEAD.x + 40, y: HEAD.y - 90, s: 'sleeping like a baby', c: '#cfe'});
}
function discharge(tl, p, dropped){
  const v = S.vit;
  emit({k: 's', n: 'zap'}); emit({k: 'sh', a: dropped ? 20 : 14}); emit({k: 'p', x: p.x, y: p.y, n: 30, ty: 'spark'});
  for (const b of S.bodies){
    if (b.floor) continue;
    const d = dist(p.x, p.y, b.x, b.y) || 1;
    if (!dropped && d > 170) continue;
    const f = dropped ? rnd(250, 520) : 600 * (1 - d / 170);
    b.vx += (b.x - p.x) / d * f + rnd(-60, 60); b.vy += (b.y - p.y) / d * f + rnd(-60, 60);
  }
  for (const o of S.tools){ if (o !== tl && o.holder < 0 && !o.taped && !o.floor && (dropped || dist(p.x, p.y, o.x, o.y) < 170)){ o.vx += rnd(-300, 300); o.vy += rnd(-300, 300); o.va += rnd(-10, 10); } }
  if (dropped){ S.stats.zaps++; v.stress += 20; emit({k: 'big', s: 'DROPPED CHARGED PADDLES! EVERYONE GOT ZAPPED', c: '#ffe14d'}); return; }
  if (inTorso(p.x, p.y)){
    invade();
    if (batteryInside()){
      S.stats.booms++; v.stress += 45;
      const bt = bodyByName('battery');
      emit({k: 'big', s: 'BATTERY KABOOM!', c: '#ff8a3d'}); emit({k: 's', n: 'boom'}); emit({k: 'sh', a: 30});
      emit({k: 'p', x: bt.x, y: bt.y, n: 30, ty: 'smoke'}); emit({k: 'p', x: bt.x, y: bt.y, n: 30, ty: 'spark'});
    } else if (v.flutter && tl.charge >= 0.7){
      v.flutter = false; v.flutterDone = true; v.stress -= 20;
      emit({k: 'big', s: 'HEART FIXED!', c: '#7dff7d'}); emit({k: 's', n: 'good'});
    } else if (v.flutter){
      v.stress += 4; emit({k: 't', x: p.x, y: p.y - 30, s: 'TOO WEAK! charge longer', c: '#ffe14d'});
    } else {
      S.stats.zaps++; v.stress += 18; emit({k: 'big', s: 'UNNECESSARY ZAP!', c: '#ffe14d'});
    }
  }
}
function clockTarget(){ const v = S.vit, cs = S.cs; const odd = (+cs.serial.slice(-1)) % 2 === 1;
  if (cs.ringing && Math.round(v.bpm) > 110) return 'blue'; if (cs.ringing) return 'red'; return odd ? 'yellow' : 'green'; }
function spagTarget(){ const cs = S.cs, cols = S.wires.filter(w => w.role === 'spag').map(w => w.color);
  if (cols.length >= 5 && !cols.includes('red')) return 'white'; if (cs.toe === 'blue') return 'green'; if (Math.round(S.vit.bpm) > 110) return 'yellow'; return 'purple'; }
function cutWire(w, tp){
  const b = S.bodies[w.obj];
  const uncut = S.wires.filter(x => x.obj === w.obj && !x.cut);
  w.cut = true;
  emit({k: 's', n: 'snip'}); emit({k: 'p', x: tp.x, y: tp.y, n: 10, ty: 'spark'});
  if (!b.tether){ if (w.role === 'cord') emit({k: 't', x: tp.x, y: tp.y - 20, s: 'snip', c: '#fff'}); return; }
  invade();
  let target;
  if (w.role === 'clock') target = clockTarget();
  else if (w.role === 'spag') target = spagTarget();
  else if (w.role === 'battery') target = b.batOrder[b.cutN];
  else target = 'black';
  const avail = uncut.some(x => x.color === target);
  const ok = w.color === target || (!avail && w.color !== 'white');
  if (!ok){ wrongCut(b, tp); return; }
  if (w.role === 'battery'){
    b.cutN++;
    emit({k: 't', x: tp.x, y: tp.y - 26, s: 'SNIP! ' + b.cutN + '/2', c: '#9f9', z: 22}); emit({k: 's', n: 'good'});
    const redCut = S.wires.some(x => x.obj === b.idx && x.color === 'red' && x.cut), blackCut = S.wires.some(x => x.obj === b.idx && x.color === 'black' && x.cut);
    if (b.cutN >= 2 || (redCut && blackCut)) freeObj(b);
  } else freeObj(b);
}
function wrongCut(b, tp){
  S.stats.wrongCuts++; S.vit.stress += 22;
  b.vx += rnd(-300, 300); b.vy += rnd(-300, 300);
  emit({k: 'big', s: 'WRONG CABLE! ZÄPP!', c: '#ff6b6b'}); emit({k: 's', n: 'zap'}); emit({k: 'sh', a: 14}); emit({k: 'p', x: tp.x, y: tp.y, n: 24, ty: 'spark'});
}
function freeObj(b){
  b.tether = false;
  for (const w of S.wires) if (w.obj === b.idx && !w.cut && w.role !== 'cord') w.cut = true;
  emit({k: 'big', s: (b.label + ' is free! pull it out').toUpperCase(), c: '#7dff7d'}); emit({k: 's', n: 'good'});
}
function rip(b){
  b.tether = false; S.stats.rips++; S.vit.stress += 35; invade();
  for (const w of S.wires) if (w.obj === b.idx) w.cut = true;
  emit({k: 'big', s: 'RIPPED IT OUT! ZÄPP!', c: '#ff6b6b'}); emit({k: 's', n: 'zap'}); emit({k: 'sh', a: 16}); emit({k: 'p', x: b.x, y: b.y, n: 26, ty: 'spark'});
}
function outOfPatient(b){
  if (b.name === 'toaster') return dist(b.x, b.y, HEAD.x, HEAD.y) > HEAD.r + 40 && !inTorso(b.x, b.y);
  return !onPatient(b.x, b.y);
}
function removeObj(b){
  const exp = S.cs.order.find(n => !bodyByName(n).removed);
  b.removed = true; invade();
  if (b.name !== exp){ S.stats.wrongOrder++; S.vit.stress += 20; emit({k: 'big', s: 'WRONG ORDER!', c: '#ff6b6b'}); emit({k: 's', n: 'wrong'}); emit({k: 'sh', a: 8}); }
  else { emit({k: 't', x: b.x, y: b.y - 36, s: '✓ ' + b.label + ' removed', c: '#7dff7d', z: 22}); emit({k: 's', n: 'good'}); }
  if (S.bodies.every(o => o.kind !== 'obj' || o.removed)) emit({k: 'big', s: 'ALL FOREIGN STUFF IS OUT!', c: '#7dff7d'});
}
function fallFloor(b){
  if (b.heldBy >= 0){ const tl = S.tools[b.heldBy]; if (tl) tl.grip = -1; b.heldBy = -1; }
  b.floor = true; b.floorT = 1.6; b.vx = b.vy = 0;
  b.x = clamp(b.x, 8, 1272); b.y = clamp(b.y, 8, 712);
  emit({k: 'sh', a: 6});
  if (b.kind === 'organ'){
    if (S.phase === 'play'){ S.stats.floorDrops++; emit({k: 'big', s: 'SPLAT! ' + b.label.toUpperCase() + ' ON THE FLOOR', c: '#ff9db0'}); }
    b.attached = false; emit({k: 's', n: 'squish'});
  } else {
    emit({k: 's', n: 'clank'});
    if (!b.removed && S.phase === 'play'){ if (b.tether) rip(b); removeObj(b); }
  }
}
function bodiesStep(dt){
  const v = S.vit, B = S.bodies;
  for (const b of B){
    if (b.floor){
      if (b.kind === 'organ'){ b.floorT -= dt; if (b.floorT <= 0 && S.phase !== 'over'){ b.floor = false; b.x = 830 + Math.random() * 130; b.y = 630 + Math.random() * 50; b.vx = b.vy = 0;
        emit({k: 't', x: b.x, y: b.y - 30, s: 'janitor found the ' + b.label, c: '#cfe'}); } }
      continue;
    }
    let ax = 0, ay = 0;
    if (b.heldBy >= 0){ const tl = S.tools[b.heldBy], tp = tipOf(tl); const k = 240 / b.m, c = 16; ax += k * (tp.x - b.x) - c * b.vx; ay += k * (tp.y - b.y) - c * b.vy; }
    else if (b.kind === 'organ' && b.attached){
      const k = v.bouncy ? 20 : 55; ax += k * (b.hx - b.x); ay += k * (b.hy - b.y);
      if (v.bouncy && Math.random() < dt * 0.9){ b.vx += rnd(-260, 260); b.vy += rnd(-260, 260); }
    } else if (b.kind === 'obj' && !b.removed){
      const dx = b.hx - b.x, dy = b.hy - b.y, d = Math.hypot(dx, dy) || 1;
      if (b.tether){ if (d > 16){ ax += 70 * dx * (1 - 16 / d); ay += 70 * dy * (1 - 16 / d); } }
      else if (b.stuck){ ax += 45 * dx; ay += 45 * dy; if (d > 46){ b.stuck = false; emit({k: 't', x: b.x, y: b.y - 34, s: 'POP!', c: '#fff'}); emit({k: 's', n: 'pop'}); } }
    }
    if (v.awakeT > 0 && Math.random() < dt * 4){ b.vx += rnd(-240, 240); b.vy += rnd(-240, 240); }
    if (b.ringing && !b.removed && S.phase === 'play'){ b.vx += rnd(-60, 60); b.vy += rnd(-60, 60); }
    b.vx += ax * dt; b.vy += ay * dt;
    const fr = Math.exp(-(b.heldBy >= 0 ? 1.5 : (v.bouncy && b.kind === 'organ' ? 1.2 : 4.5)) * dt);
    b.vx *= fr; b.vy *= fr; b.va *= Math.exp(-3 * dt);
    if (b.heldBy >= 0) b.va += (S.tools[b.heldBy].va * 0.5 - b.va) * dt * 4;
    if (b.angry > 0) b.angry -= dt;
  }
  for (let i = 0; i < B.length; i++){
    const a = B[i]; if (a.floor) continue;
    for (let j = i + 1; j < B.length; j++){
      const b = B[j]; if (b.floor) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, m = a.r + b.r;
      if (d >= m) continue;
      const ov = m - d, nx = dx / d, ny = dy / d, k = 900 * (v.bouncy ? 1.6 : 1) * dt * ov;
      a.vx -= nx * k / a.m; a.vy -= ny * k / a.m; b.vx += nx * k / b.m; b.vy += ny * k / b.m;
    }
  }
  for (const b of B){
    if (b.floor) continue;
    b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
    if (!onSurf(b.x, b.y)){ fallFloor(b); continue; }
    const dh = dist(b.x, b.y, b.hx, b.hy);
    if (b.kind === 'organ'){
      if (b.attached && b.heldBy >= 0 && dh > 85){ b.attached = false; if (S.phase === 'play'){ S.stats.organLoose++; v.stress += 10; invade(); emit({k: 'big', s: b.label.toUpperCase() + ' CAME LOOSE!', c: '#ff9db0'}); emit({k: 's', n: 'squish'}); } }
      else if (!b.attached && b.heldBy < 0 && dh < 40 && S.phase === 'play'){ b.attached = true; emit({k: 't', x: b.x, y: b.y - 30, s: 'SCHLOOP! back in place', c: '#7dff7d'}); emit({k: 's', n: 'squish'}); }
    } else if (!b.removed && S.phase === 'play'){
      if (b.tether && b.heldBy >= 0 && dh > (b.name === 'toaster' ? 70 : 115)) rip(b);
      if (!b.tether && b.heldBy < 0 && outOfPatient(b)) removeObj(b);
      if (b.name === 'toaster' && !b.tether){ const cw = S.wires.find(w => w.role === 'cord'); if (cw && !cw.cut && dist(b.x, b.y, PLUG.x, PLUG.y) > 240){ cw.cut = true; emit({k: 't', x: PLUG.x + 30, y: PLUG.y, s: 'plug popped out', c: '#fff'}); emit({k: 's', n: 'pop'}); } }
    }
  }
}
function vitalsStep(dt){
  const v = S.vit;
  if (!v.flutter && !v.flutterDone && S.t >= v.flutterAt){ v.flutter = true; emit({k: 'big', s: 'HEART IS WOBBLING! (FIBRILL!!)', c: '#ff6b6b'}); emit({k: 's', n: 'alarm'}); }
  const dec = (v.stress > 40 ? 5 : 3) * dt;
  if (Math.abs(v.stress) <= dec) v.stress = 0; else v.stress -= Math.sign(v.stress) * dec;
  if (v.flutter) v.stress += 4.2 * dt;
  if (v.awakeT > 0) v.awakeT -= dt;
  let bleed = 0; for (const w of S.wounds) if (!w.taped) bleed += w.rate;
  v.blood = Math.max(0, v.blood - bleed * dt);
  const target = S.cs.baseBpm + v.stress + (100 - v.blood) * 1.3 + (v.flutter ? Math.sin(S.t * 9) * 8 : 0);
  v.bpm += (target - v.bpm) * Math.min(1, dt * 1.5);
  if (v.bpm >= 230 || v.blood <= 0) endCase('flatline');
}
function boop(h){
  emit({k: 's', n: 'honk'}); emit({k: 't', x: NOSE.x, y: NOSE.y - 40, s: 'BOOP', c: '#fff', z: 26});
  const left = S.bodies.filter(b => b.kind === 'obj' && !b.removed);
  if (left.length){ emit({k: 'big', s: '"Doc... there is still a ' + left[0].label + ' in me"', c: '#fff'}); return; }
  const n = S.strips.filter(s => !s.w && inCavity(s.x, s.y)).length;
  S.stats.strips = n; S.stats.stripWrong = n !== S.cs.reqStrips;
  endCase('cured');
}
function endCase(outcome){
  if (S.phase !== 'play') return;
  S.phase = 'ending'; S.outcome = outcome; S.endT = outcome === 'flatline' ? 2.8 : 1.6;
  for (const h of S.hands.values()) if (h.tool >= 0){ const tl = S.tools[h.tool]; tl.using = false; tl.charge = 0; }
  if (outcome === 'flatline'){
    emit({k: 'big', s: 'FLATLINE!', c: '#ff6b6b'}); emit({k: 's', n: 'flat'}); emit({k: 'sh', a: 26});
    emit({k: 'p', x: TORSO.x, y: TORSO.y, n: 90, ty: 'confetti'}); emit({k: 'p', x: TORSO.x, y: TORSO.y, n: 16, ty: 'rubber'});
    for (const b of S.bodies){ if (b.heldBy >= 0){ S.tools[b.heldBy].grip = -1; b.heldBy = -1; } if (b.kind === 'organ') b.attached = false; b.tether = false; b.stuck = false; b.vx = rnd(-900, 900); b.vy = rnd(-900, 900); }
    S.vit.bouncy = true; S.vit.flutter = false;
  } else if (outcome === 'cured'){
    emit({k: 'big', s: 'PATIENT DISCHARGED!', c: '#7dff7d'}); emit({k: 's', n: 'fanfare'}); emit({k: 'p', x: HEAD.x + 60, y: HEAD.y, n: 60, ty: 'confetti'});
  } else {
    emit({k: 'big', s: 'SHIFT OVER!', c: '#ffe14d'}); emit({k: 's', n: 'alarm'});
  }
}

/* ===================== 4. BETYG ===================== */
const GRADES = [[105, 'S+', 'Certified Miracle Worker'], [95, 'S', 'Suspiciously Competent'], [85, 'A', 'Back-Alley Legend'], [72, 'B', 'Mostly Licensed'],
  [60, 'C', 'Adequate With A Saw'], [45, 'D', 'Please Stop Practicing'], [25, 'F', 'Insurance Nightmare'], [-1e9, 'F-', 'Wanted for Malpractice']];
function computeResult(){
  const st = S.stats, v = S.vit, cs = S.cs;
  let s = 100; const lines = [];
  const add = (label, n, per) => { if (n > 0){ s -= n * per; lines.push([label + (n > 1 ? ' ×' + n : ''), -n * per]); } };
  add('Wrong cable cut', st.wrongCuts, 12); add('Took things out in wrong order', st.wrongOrder, 10); add('Ripped something out', st.rips, 14);
  add('Patient woke up', st.woke, 10); add('Overdose (rubber organs)', st.overdose, 8); add('Organ came loose', st.organLoose, 6);
  add('Organ dropped on floor', st.floorDrops, 6); add('Battery explosion', st.booms, 18); add('Pointless zaps', st.zaps, 6); add('Angered the spleen', st.spleen, 3);
  const bl = Math.round(100 - v.blood);
  const blp = Math.round(bl * 0.3); if (blp > 0){ const p = blp; s -= p; lines.push(['Blood lost ' + bl + '%', -p]); }
  if (S.outcome === 'cured'){
    if (st.stripWrong){ s -= 10; lines.push(['Tape in hatch: ' + st.strips + ' (manual said ' + cs.reqStrips + ')', -10]); }
    else lines.push(['Perfect hatch seal (' + st.strips + ' strips)', 0]);
    const tb = Math.round(S.timeLeft / 180 * 15); s += tb; lines.push(['Time bonus', tb]);
  }
  s = Math.round(s);
  let gr = GRADES.find(gg => s >= gg[0]);
  if (S.outcome !== 'cured') gr = GRADES[GRADES.length - 1];
  const out = {cured: 'Patient walked out. Mostly in one piece.', flatline: 'Patient left in a cloud of confetti.', timeout: 'Shift ended. Patient is still on the table.'}[S.outcome];
  lines.push(['SCORE', Math.max(0, s)]);
  return {grade: gr[1], title: gr[2], score: Math.max(0, s), lines, outcome: S.outcome, out, name: cs.name, num: cs.num};
}

/* ===================== 5. LJUD (Web Audio, allt syntetiserat) ===================== */
const AU = {ctx: null, master: null, noise: null, sawG: null, sawO: null, whG: null, whO: null};
function audioInit(){
  if (AU.ctx){ if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
  const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
  const c = AU.ctx = new C();
  AU.master = c.createGain(); AU.master.gain.value = 0.55; AU.master.connect(c.destination);
  const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  AU.noise = buf;
  // motorsåg: sågtand + brus, styrs med gain
  AU.sawG = c.createGain(); AU.sawG.gain.value = 0; AU.sawG.connect(AU.master);
  AU.sawO = c.createOscillator(); AU.sawO.type = 'sawtooth'; AU.sawO.frequency.value = 90;
  const sf = c.createBiquadFilter(); sf.type = 'lowpass'; sf.frequency.value = 1400;
  AU.sawO.connect(sf); sf.connect(AU.sawG); AU.sawO.start();
  const ns = c.createBufferSource(); ns.buffer = buf; ns.loop = true; const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2500; const ng = c.createGain(); ng.gain.value = 0.35;
  ns.connect(nf); nf.connect(ng); ng.connect(AU.sawG); ns.start();
  // defibrillator-pip
  AU.whG = c.createGain(); AU.whG.gain.value = 0; AU.whG.connect(AU.master);
  AU.whO = c.createOscillator(); AU.whO.type = 'sine'; AU.whO.frequency.value = 600; AU.whO.connect(AU.whG); AU.whO.start();
}
function tone(f, dur, type, vol, f2, delay){
  if (!AU.ctx) return; const c = AU.ctx, t = c.currentTime + (delay || 0);
  const o = c.createOscillator(), gg = c.createGain(); o.type = type || 'sine';
  o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
  gg.gain.setValueAtTime(vol || 0.2, t); gg.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(gg); gg.connect(AU.master); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, vol, ft, f0, f1, q, delay){
  if (!AU.ctx) return; const c = AU.ctx, t = c.currentTime + (delay || 0);
  const s = c.createBufferSource(); s.buffer = AU.noise; const f = c.createBiquadFilter(); f.type = ft || 'lowpass'; f.Q.value = q || 1;
  f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const gg = c.createGain(); gg.gain.setValueAtTime(vol, t); gg.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f); f.connect(gg); gg.connect(AU.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
const SFX = {
  beep(){ tone(1040, 0.09, 'sine', 0.1); },
  squish(){ noise(0.22, 0.35, 'lowpass', 900, 160, 4); tone(220, 0.18, 'sine', 0.15, 70); },
  rip(){ noise(0.3, 0.3, 'bandpass', 700, 4200, 2); noise(0.12, 0.2, 'highpass', 3000, 0, 1, 0.18); },
  zap(){ noise(0.45, 0.5, 'highpass', 2500, 400, 1); tone(70, 0.4, 'square', 0.18, 35); tone(1800, 0.2, 'sawtooth', 0.06, 300); },
  clank(){ tone(330, 0.35, 'triangle', 0.2, 260); tone(910, 0.22, 'square', 0.04, 880); noise(0.08, 0.25, 'highpass', 2000); },
  boom(){ noise(1.0, 0.8, 'lowpass', 1200, 60, 1); tone(60, 0.9, 'sine', 0.5, 25); },
  pop(){ tone(500, 0.08, 'sine', 0.2, 1200); },
  honk(){ tone(440, 0.16, 'square', 0.12, 330); tone(445, 0.16, 'sawtooth', 0.06, 335); },
  snip(){ noise(0.05, 0.3, 'highpass', 4000); tone(2600, 0.05, 'square', 0.05); },
  wrong(){ tone(220, 0.35, 'sawtooth', 0.13, 110); },
  good(){ tone(660, 0.1, 'sine', 0.15); tone(990, 0.16, 'sine', 0.15, 0, 0.09); },
  alarm(){ for (let i = 0; i < 3; i++) tone(1400, 0.09, 'square', 0.07, 0, i * 0.14); },
  tick(){ tone(1800, 0.06, 'square', 0.06); },
  ring(){ for (let i = 0; i < 8; i++) tone(i % 2 ? 2300 : 2700, 0.05, 'square', 0.035, 0, i * 0.06); },
  flat(){ tone(1040, 2.4, 'sine', 0.13); },
  inject(){ tone(800, 0.18, 'sine', 0.12, 1500); noise(0.1, 0.1, 'highpass', 5000); },
  squirt(){ noise(0.15, 0.15, 'bandpass', 1500, 600, 3); },
  pick(){ tone(300, 0.05, 'triangle', 0.1, 420); },
  grab(){ noise(0.12, 0.25, 'lowpass', 700, 200, 6); },
  boing(){ tone(180, 0.5, 'sine', 0.25, 600); tone(240, 0.4, 'triangle', 0.1, 900, 0.1); },
  scream(){ tone(500, 0.6, 'sawtooth', 0.1, 900); tone(520, 0.6, 'square', 0.05, 950); },
  fanfare(){ [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, 'square', 0.07, 0, i * 0.12)); },
};
let ringT = 0, tickT = 0;
function audioTick(dt){
  if (!AU.ctx || !S) return;
  const t = AU.ctx.currentTime;
  const sawOn = S.tools.some(tl => tl.type === 'saw' && tl.using);
  AU.sawG.gain.setTargetAtTime(sawOn ? 0.13 : 0, t, 0.03);
  AU.sawO.frequency.setTargetAtTime(sawOn ? 80 + Math.random() * 40 : 60, t, 0.02);
  const df = S.tools.find(tl => tl.type === 'defib');
  const ch = df && df.using ? df.charge : 0;
  AU.whG.gain.setTargetAtTime(ch > 0 ? 0.045 : 0, t, 0.03);
  AU.whO.frequency.setTargetAtTime(500 + ch * 2600, t, 0.03);
  if (S.phase === 'play'){
    const ck = bodyByName('clock');
    if (ck && ck.ringing && !ck.removed){ ringT -= dt; if (ringT <= 0){ ringT = 1.7; SFX.ring(); } }
    if (S.timeLeft < 20){ tickT -= dt; if (tickT <= 0){ tickT = S.timeLeft < 8 ? 0.5 : 1; SFX.tick(); } }
  }
}

/* ===================== 6. EFFEKTER ===================== */
const FX = []; const toasts = []; let shake = 0;
function fx(e){
  if (e.k === 't') FX.push({ty: 'txt', x: e.x, y: e.y, vx: 0, vy: -38, life: 1.4, max: 1.4, s: e.s, c: e.c || '#fff', z: e.z || 18});
  else if (e.k === 'p') burst(e.x, e.y, e.n || 10, e.ty || 'spark');
  else if (e.k === 's'){ if (SFX[e.n]) SFX[e.n](); }
  else if (e.k === 'sh') shake = Math.max(shake, e.a);
  else if (e.k === 'big'){ toasts.push({s: e.s, c: e.c || '#ffe14d', life: 2.1}); if (toasts.length > 3) toasts.shift(); }
}
function emit(e){ fx(e); if (mode === 'host' && S) S.evq.push(e); }
const ORGCOL = ['#e98aa0', '#d6334a', '#8e2f3a', '#f0a0a8', '#8a4a9a'];
const CONF = ['#ff5f7e', '#ffd23f', '#4fc3f7', '#8bc34a', '#b39ddb', '#ff9f43'];
function burst(x, y, n, ty){
  for (let i = 0; i < n; i++){
    const a = Math.random() * Math.PI * 2, sp = ty === 'confetti' ? rnd(150, 650) : ty === 'rubber' ? rnd(250, 700) : ty === 'smoke' ? rnd(20, 90) : rnd(60, 380);
    const p = {ty, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(0.4, 0.9), a: Math.random() * 6, va: rnd(-12, 12), s: rnd(3, 6)};
    if (ty === 'confetti'){ p.life = rnd(1.4, 2.4); p.c = CONF[i % CONF.length]; }
    if (ty === 'rubber'){ p.life = rnd(1.5, 2.5); p.c = ORGCOL[i % ORGCOL.length]; p.s = rnd(12, 22); }
    if (ty === 'blob'){ p.c = Math.random() < .5 ? '#e8364d' : '#ff5c74'; p.s = rnd(3, 7); }
    if (ty === 'green'){ p.c = '#7dff7d'; p.s = rnd(2, 5); }
    if (ty === 'smoke'){ p.life = rnd(0.8, 1.6); p.s = rnd(10, 22); }
    p.max = p.life; FX.push(p);
  }
  if (FX.length > 600) FX.splice(0, FX.length - 600);
}
function updateFx(dt){
  for (let i = FX.length - 1; i >= 0; i--){
    const p = FX[i]; p.life -= dt; if (p.life <= 0){ FX.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    const dr = p.ty === 'txt' ? 0 : p.ty === 'confetti' ? 2.2 : 3.5;
    p.vx *= Math.exp(-dr * dt); p.vy *= Math.exp(-dr * dt);
    if (p.ty === 'confetti') p.vy += 60 * dt;
    if (p.a !== undefined) p.a += (p.va || 0) * dt;
  }
  for (let i = toasts.length - 1; i >= 0; i--){ toasts[i].life -= dt; if (toasts[i].life <= 0) toasts.splice(i, 1); }
  shake = Math.max(0, shake - dt * 40);
}

/* ===================== 7. RENDERING ===================== */
let BG = null, VIG = null, scaleF = 1;
let ecgBuf = new Array(200).fill(0), ecgPh = 0, ecgT = 0;
const eyeState = [{x: 0, y: 0, vx: 0, vy: 0}, {x: 0, y: 0, vx: 0, vy: 0}];
function rr(c, x, y, w, h, r){ c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function buildBg(){
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const R = mulberry(77);
  x.fillStyle = '#4d7f6c'; x.fillRect(0, 0, W, H);
  const T = 46;
  for (let i = 0; i <= W / T; i++) for (let j = 0; j <= H / T; j++){
    x.fillStyle = `hsl(${152 + R() * 6},${30 + R() * 10}%,${66 + R() * 7}%)`; x.fillRect(i * T + 2, j * T + 2, T - 4, T - 4);
    if (R() < 0.08){ x.strokeStyle = 'rgba(40,60,50,.4)'; x.lineWidth = 1; x.beginPath(); x.moveTo(i * T + R() * T, j * T); x.lineTo(i * T + R() * T, j * T + T); x.stroke(); }
  }
  for (let i = 0; i < 70; i++){ const gx = R() * W, gy = R() * H, r = 10 + R() * 70; const gr = x.createRadialGradient(gx, gy, 0, gx, gy, r);
    gr.addColorStop(0, `rgba(${90 + R() * 40},${70 + R() * 30},30,${0.12 + R() * .15})`); gr.addColorStop(1, 'rgba(90,70,30,0)'); x.fillStyle = gr; x.fillRect(gx - r, gy - r, r * 2, r * 2); }
  // golvbrunn
  x.fillStyle = '#3d4a45'; x.beginPath(); x.arc(1150, 650, 26, 0, 7); x.fill(); x.strokeStyle = '#222'; x.lineWidth = 3;
  for (let k = -2; k <= 2; k++){ x.beginPath(); x.moveTo(1130, 650 + k * 8); x.lineTo(1170, 650 + k * 8); x.stroke(); }
  // bord
  x.fillStyle = 'rgba(0,0,0,.35)'; rr(x, TABLE.x + 10, TABLE.y + 14, TABLE.w, TABLE.h + 128, 22); x.fill();
  let gr = x.createLinearGradient(0, TABLE.y, 0, TABLE.y + TABLE.h); gr.addColorStop(0, '#d5dbde'); gr.addColorStop(1, '#a3acb1');
  x.fillStyle = gr; rr(x, TABLE.x, TABLE.y, TABLE.w, TABLE.h, 20); x.fill(); x.strokeStyle = '#59646a'; x.lineWidth = 6; x.stroke();
  for (let i = 0; i < 40; i++){ x.strokeStyle = `rgba(255,255,255,${R() * .25})`; x.lineWidth = 1; x.beginPath(); const sx = TABLE.x + R() * TABLE.w, sy = TABLE.y + R() * TABLE.h; x.moveTo(sx, sy); x.lineTo(sx + R() * 60 - 30, sy + R() * 10 - 5); x.stroke(); }
  [[60, 116], [980, 116], [60, 556], [980, 556]].forEach(p => { x.fillStyle = '#7b858a'; x.beginPath(); x.arc(p[0], p[1], 6, 0, 7); x.fill(); x.fillStyle = '#eef'; x.beginPath(); x.arc(p[0] - 1.5, p[1] - 1.5, 2, 0, 7); x.fill(); });
  // lakan under patienten
  x.fillStyle = '#7fb3d5'; rr(x, 105, 140, 880, 390, 26); x.fill(); x.strokeStyle = '#5c8fb3'; x.lineWidth = 3; x.stroke();
  x.strokeStyle = 'rgba(40,80,120,.25)'; x.lineWidth = 2; for (let i = 0; i < 9; i++){ x.beginPath(); x.moveTo(130 + i * 95, 145); x.quadraticCurveTo(150 + i * 95, 330, 120 + i * 95, 525); x.stroke(); }
  // bricka
  gr = x.createLinearGradient(0, TRAY.y, 0, TRAY.y + TRAY.h); gr.addColorStop(0, '#8d979c'); gr.addColorStop(1, '#6f797e');
  x.fillStyle = gr; rr(x, TRAY.x, TRAY.y, TRAY.w, TRAY.h, 16); x.fill(); x.strokeStyle = '#454e52'; x.lineWidth = 5; x.stroke();
  x.fillStyle = 'rgba(0,0,0,.28)'; x.font = '900 12px "Arial Black",system-ui'; x.textAlign = 'center';
  [['SAW', 129], ['TONGS', 302], ['TAPE', 450], ['ZAP', 591], ['SYRINGE', 732]].forEach(([n, lx]) => x.fillText(n, lx, 698)); x.textAlign = 'left';
  // vägguttag för brödrosten
  x.fillStyle = '#efe9d8'; rr(x, PLUG.x - 22, PLUG.y - 16, 30, 32, 5); x.fill(); x.strokeStyle = '#555'; x.lineWidth = 2; x.stroke();
  x.fillStyle = '#333'; x.fillRect(PLUG.x - 15, PLUG.y - 8, 4, 8); x.fillRect(PLUG.x - 5, PLUG.y - 8, 4, 8);
  BG = c;
  const v = document.createElement('canvas'); v.width = W; v.height = H; const y = v.getContext('2d');
  gr = y.createRadialGradient(500, 320, 180, 560, 360, 820); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.6, 'rgba(10,20,15,.35)'); gr.addColorStop(1, 'rgba(5,10,8,.82)');
  y.fillStyle = gr; y.fillRect(0, 0, W, H);
  gr = y.createRadialGradient(500, 120, 10, 500, 260, 520); gr.addColorStop(0, 'rgba(255,255,235,.22)'); gr.addColorStop(1, 'rgba(255,255,235,0)');
  y.fillStyle = gr; y.fillRect(0, 0, W, H);
  VIG = v;
}
function fitCanvas(){
  const wrap = $('cvWrap'), r = wrap.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const s = Math.min(r.width / W, r.height / H), dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.style.width = Math.floor(W * s) + 'px'; cv.style.height = Math.floor(H * s) + 'px';
  const bw = Math.round(W * s * dpr); if (cv.width !== bw){ cv.width = bw; cv.height = Math.round(H * s * dpr); }
  scaleF = cv.width / W;
}

function drawPatient(t){
  const cs = S.cs, v = S.vit;
  const flail = v.awakeT > 0 ? 4 : 0;
  g.save(); if (flail) g.translate(rnd(-flail, flail), rnd(-flail, flail));
  g.lineWidth = 4; g.strokeStyle = '#5b3524';
  // ben + fötter
  for (const L of LEGS){ g.fillStyle = cs.skin; rr(g, L.x, L.y, L.w, L.h, 26); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(L.x + L.w + 6, L.y + L.h / 2, 18, 30, 0, 0, 7); g.fill(); g.stroke();
    for (let k = 0; k < 5; k++){ g.beginPath(); g.arc(L.x + L.w + 22, L.y + 8 + k * 10, 5, 0, 7); g.fill(); g.stroke(); } }
  // tåetikett
  const L2 = LEGS[1], fx0 = L2.x + L2.w + 20, fy0 = L2.y + L2.h - 6;
  g.strokeStyle = '#222'; g.lineWidth = 2; g.beginPath(); g.moveTo(fx0, fy0); g.quadraticCurveTo(fx0 + 4, fy0 + 20, TAG.x, TAG.y); g.stroke();
  g.save(); g.translate(TAG.x, TAG.y); g.rotate(0.25 + Math.sin(t * 1.3) * 0.05);
  g.fillStyle = TOECOL[cs.toe]; rr(g, -6, -6, 58, 36, 6); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(2, 11, 3.5, 0, 7); g.fill(); g.stroke();
  g.fillStyle = cs.toe === 'yellow' ? '#222' : '#fff'; g.font = '900 11px system-ui'; g.fillText('TOE', 14, 17); g.restore();
  g.strokeStyle = '#5b3524'; g.lineWidth = 4;
  // armar
  for (const A of ARMS){ g.fillStyle = cs.skin; rr(g, A.x, A.y, A.w, A.h, 17); g.fill(); g.stroke(); g.beginPath(); g.arc(A.x + A.w + 10, A.y + A.h / 2, 18, 0, 7); g.fill(); g.stroke(); }
  // hals + bål
  g.fillStyle = cs.skin; g.fillRect(240, 300, 40, 60);
  g.beginPath(); g.ellipse(TORSO.x, TORSO.y, TORSO.rx, TORSO.ry, 0, 0, 7); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(70,40,20,.5)'; g.lineWidth = 2;
  for (let i = 0; i < 10; i++){ const hx = 290 + (i * 37) % 60, hy = 240 + (i * 53) % 180; g.beginPath(); g.arc(hx, hy, 5, 0.2, 2); g.stroke(); }
  g.beginPath(); g.arc(690, 330, 6, 0, 7); g.stroke();
  // operationslucka
  const cg = g.createRadialGradient(CAV.x, CAV.y, 10, CAV.x, CAV.y, CAV.rx); cg.addColorStop(0, '#c44d64'); cg.addColorStop(1, '#6a1d33');
  g.fillStyle = cg; g.beginPath(); g.ellipse(CAV.x, CAV.y, CAV.rx, CAV.ry, 0, 0, 7); g.fill();
  g.strokeStyle = '#8a3a3a'; g.lineWidth = 7; g.stroke();
  g.strokeStyle = '#4a1020'; g.lineWidth = 2; g.stroke();
  [[0], [Math.PI / 2], [Math.PI], [-Math.PI / 2]].forEach(([a]) => { const x = CAV.x + Math.cos(a) * (CAV.rx + 6), y = CAV.y + Math.sin(a) * (CAV.ry + 6);
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#c9d0d4'; g.strokeStyle = '#444'; g.lineWidth = 2; rr(g, -6, -10, 22, 20, 4); g.fill(); g.stroke(); g.restore(); });
  // dekorativ spagetti
  for (const d of S.deco){ g.save(); g.shadowColor = d.c; g.shadowBlur = 12; g.strokeStyle = d.c; g.lineWidth = 3; g.beginPath(); g.moveTo(d.pts[0][0], d.pts[0][1]);
    for (let i = 1; i < d.pts.length - 1; i++){ const mx = (d.pts[i][0] + d.pts[i + 1][0]) / 2, my = (d.pts[i][1] + d.pts[i + 1][1]) / 2; g.quadraticCurveTo(d.pts[i][0], d.pts[i][1], mx, my); } g.stroke(); g.restore(); }
  g.restore();
}
function drawHead(t){
  const cs = S.cs, v = S.vit;
  const panicSrc = S.tools.find(tl => tl.type === 'saw' && tl.holder >= 0);
  let panic = 0;
  if (panicSrc){ const tp = tipOf(panicSrc); panic = clamp(1 - (Math.min(dist(tp.x, tp.y, HEAD.x, HEAD.y), dist(tp.x, tp.y, TORSO.x, TORSO.y) * 0.8) - 120) / 260, 0, 1); if (panicSrc.using) panic = Math.min(1, panic * 1.5); }
  if (v.awakeT > 0) panic = 1;
  const asleep = (v.invaded ? v.awakeT <= 0 : v.doses >= cs.reqDoses && cs.reqDoses > 0) && panic < 0.5 && S.phase === 'play';
  const flail = v.awakeT > 0 ? 5 : 0;
  // googly-ögon: fysik i världskoordinater, mål = närmaste hand
  let lx = 640, ly = 500, best = 1e9;
  for (const h of S.hands.values()){ const d = dist(h.x, h.y, HEAD.x, HEAD.y); if (d < best){ best = d; lx = h.x; ly = h.y; } }
  g.save(); g.translate(HEAD.x + rnd(-flail, flail), HEAD.y + rnd(-flail, flail));
  g.strokeStyle = '#5b3524'; g.lineWidth = 4; g.fillStyle = cs.skin;
  g.beginPath(); g.ellipse(4, -74, 16, 12, 0, 0, 7); g.fill(); g.stroke(); g.beginPath(); g.ellipse(4, 74, 16, 12, 0, 0, 7); g.fill(); g.stroke();
  g.beginPath(); g.arc(0, 0, HEAD.r, 0, 7); g.fill(); g.stroke();
  g.rotate(-Math.PI / 2);   // ansiktets "upp" pekar åt vänster (mot huvudänden)
  g.strokeStyle = '#3a2a1a'; g.lineWidth = 3;
  for (let i = -3; i <= 3; i++){ g.beginPath(); g.moveTo(i * 9, -64); g.quadraticCurveTo(i * 12, -84, i * 9 + 6, -78); g.stroke(); }
  const er = 15 * (1 + panic * 0.5);
  [-1, 1].forEach((sd, k) => {
    const ex = sd * 25, ey = -16;
    // ögonbryn
    g.lineWidth = 4; g.beginPath(); g.moveTo(ex - 13, ey - er - 6 - panic * 6 + (sd > 0 ? -panic * 4 : 0)); g.lineTo(ex + 13, ey - er - 6 - panic * 6 + (sd < 0 ? -panic * 4 : 0)); g.stroke();
    g.fillStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(ex, ey, er, 0, 7); g.fill(); g.stroke();
    // pupill (googly)
    const es = eyeState[k];
    const wx = HEAD.x + ey, wy = HEAD.y - ex;  // ögats världsposition
    const ang = Math.atan2(ly - wy, lx - wx), want = (er - 7) * (best < 2000 ? 0.85 : 0.2);
    const tx = Math.cos(ang) * want, ty = Math.sin(ang) * want;
    es.vx += ((tx - es.x) * 60 - es.vx * 5) / 60 + rnd(-1, 1) * panic * 0.8; es.vy += ((ty - es.y) * 60 - es.vy * 5) / 60 + rnd(-1, 1) * panic * 0.8;
    es.x += es.vx; es.y += es.vy; const m = Math.hypot(es.x, es.y); if (m > er - 6){ es.x *= (er - 6) / m; es.y *= (er - 6) / m; es.vx *= -0.5; es.vy *= -0.5; }
    // världsoffset -> lokalt (rotation +90°)
    const px = -es.y, py = es.x;
    g.fillStyle = '#111'; g.beginPath(); g.arc(ex + px, ey + py, 6.5 * (1 - panic * 0.25), 0, 7); g.fill();
    if (asleep){ g.fillStyle = cs.skin; g.beginPath(); g.arc(ex, ey, er + 1, Math.PI, 0); g.lineTo(ex + er + 1, ey + 2); g.lineTo(ex - er - 1, ey + 2); g.fill(); g.lineWidth = 3; g.beginPath(); g.moveTo(ex - er, ey + 2); g.lineTo(ex + er, ey + 2); g.stroke(); }
  });
  // näsa
  g.fillStyle = '#e8907a'; g.strokeStyle = '#5b3524'; g.lineWidth = 3; g.beginPath(); g.ellipse(0, 10, 12, 10, 0, 0, 7); g.fill(); g.stroke();
  // mun med tänder
  const mo = 14 + panic * 6;
  g.fillStyle = '#3a0e16'; g.beginPath(); g.ellipse(0, 40, 34, mo, 0, 0, 7); g.fill(); g.stroke();
  g.fillStyle = '#fff'; g.strokeStyle = '#333'; g.lineWidth = 1.5;
  for (const s of cs.teethSlots){ const x = -29 + s * 7.4; g.fillRect(x, 40 - mo + 1, 6.2, 12); g.strokeRect(x, 40 - mo + 1, 6.2, 12); }
  g.restore();
  if (asleep && S.phase === 'play'){ g.fillStyle = 'rgba(255,255,255,.8)'; g.font = '900 18px system-ui'; const z = (t * 0.7) % 1; g.globalAlpha = 1 - z; g.fillText('z', HEAD.x + 20 + z * 20, HEAD.y - 70 - z * 30); g.globalAlpha = 1; }
}
function drawOrgan(b, t){
  const v = S.vit;
  g.save(); g.translate(b.x, b.y);
  if (b.floor){ g.globalAlpha = 0.6; g.scale(0.8, 0.8); }
  g.strokeStyle = '#3d0d18'; g.lineWidth = 3;
  const n = b.name;
  if (n === 'heart'){
    const ph = (ecgPh % 1), pulse = ph < 0.15 ? 1 - ph / 0.15 : 0;
    const s = 1 + pulse * 0.16; g.scale(s, s); g.rotate(b.a * 0.3);
    g.fillStyle = '#d6334a'; g.beginPath(); g.moveTo(0, 20); g.bezierCurveTo(-30, 0, -24, -24, 0, -10); g.bezierCurveTo(24, -24, 30, 0, 0, 20); g.fill(); g.stroke();
  } else if (n === 'lungL' || n === 'lungR'){
    g.fillStyle = '#e98aa0'; g.beginPath(); g.ellipse(0, 0, 24, 30, n === 'lungL' ? -0.3 : 0.3, 0, 7); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(100,20,40,.4)'; g.beginPath(); g.moveTo(-10, -10); g.lineTo(6, 4); g.moveTo(-4, 8); g.lineTo(8, 16); g.stroke();
  } else if (n === 'liver'){
    g.fillStyle = '#8e2f3a'; g.beginPath(); g.moveTo(-28, -6); g.quadraticCurveTo(-10, -28, 26, -14); g.quadraticCurveTo(30, 12, 0, 20); g.quadraticCurveTo(-26, 18, -28, -6); g.fill(); g.stroke();
  } else if (n === 'stomach'){
    g.fillStyle = '#f0a0a8'; g.beginPath(); g.ellipse(0, 0, 28, 20, 0.5, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-14, -4); g.quadraticCurveTo(0, 6, 12, -4); g.stroke();
  } else if (n === 'spleen'){
    g.fillStyle = b.angry > 0 ? '#c0392b' : '#8a4a9a'; g.beginPath(); g.ellipse(0, 0, 13, 17, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-5, -3, 3, 0, 7); g.arc(5, -3, 3, 0, 7); g.fill();
    g.fillStyle = '#000'; g.beginPath(); g.arc(-5, -3, 1.5, 0, 7); g.arc(5, -3, 1.5, 0, 7); g.fill();
    g.lineWidth = 2; g.beginPath();
    if (b.angry > 0){ g.moveTo(-9, -10); g.lineTo(-2, -6); g.moveTo(9, -10); g.lineTo(2, -6); g.moveTo(-5, 8); g.quadraticCurveTo(0, 3, 5, 8); }
    else { g.moveTo(-4, 6); g.lineTo(4, 6); }
    g.stroke();
  }
  if (v.bouncy){ g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.ellipse(-6, -8, 6, 3, -0.5, 0, 7); g.fill(); }
  g.restore();
}
function drawObj(b, t){
  if (b.floor && !b.removed) return;
  g.save(); g.translate(b.x, b.y);
  if (b.floor){ g.globalAlpha = 0.65; g.scale(0.8, 0.8); }
  if (b.ringing && !b.removed) g.translate(rnd(-2, 2), rnd(-2, 2));
  g.rotate(b.a); g.strokeStyle = '#222'; g.lineWidth = 3;
  const n = b.name;
  if (n === 'clock'){
    g.fillStyle = '#e84a3a'; g.beginPath(); g.arc(-15, -20, 9, 0, 7); g.arc(15, -20, 9, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.arc(0, 0, 25, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 18, 0, 7); g.fill(); g.stroke();
    g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -12); g.moveTo(0, 0); g.lineTo(9, 3); g.stroke();
    if (b.ringing && !b.removed){ g.strokeStyle = '#ffe14d'; g.lineWidth = 3; for (const s of [-1, 1]){ g.beginPath(); g.arc(0, 0, 34 + (t * 30 % 8), s > 0 ? -0.6 : Math.PI - 0.6, s > 0 ? 0.6 : Math.PI + 0.6); g.stroke(); } }
    g.rotate(-b.a);
    g.fillStyle = '#fffbe6'; g.strokeStyle = '#222'; g.lineWidth = 2; rr(g, -34, 30, 68, 18, 3); g.fill(); g.stroke();
    g.fillStyle = '#111'; g.font = '800 11px ui-monospace,Menlo,monospace'; g.textAlign = 'center'; g.fillText('SN ' + b.serial, 0, 43); g.textAlign = 'left';
  } else if (n === 'toaster'){
    g.fillStyle = '#c8ccd0'; rr(g, -34, -42, 68, 84, 14); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.5)'; rr(g, -28, -36, 10, 70, 5); g.fill();
    for (const sx of [-10, 10]){
      g.fillStyle = b.on ? '#ff5a1f' : '#333'; if (b.on){ g.shadowColor = '#ff3b00'; g.shadowBlur = 18; }
      rr(g, sx - 5, -30, 10, 60, 4); g.fill(); g.shadowBlur = 0; g.stroke();
      g.fillStyle = '#c98a45'; rr(g, sx - 7, -36, 14, 12, 4); g.fill(); g.stroke();
    }
    g.fillStyle = '#333'; rr(g, 30, -6, 10, 12, 3); g.fill();
  } else if (n === 'battery'){
    g.fillStyle = '#222'; rr(g, -32, -22, 64, 44, 6); g.fill(); g.stroke();
    g.fillStyle = '#ffd23f'; g.fillRect(-32, -22, 64, 12); g.strokeRect(-32, -22, 64, 12);
    g.fillStyle = '#e3342f'; g.fillRect(14, -30, 10, 9); g.fillStyle = '#888'; g.fillRect(-24, -30, 10, 9);
    g.fillStyle = '#fff'; g.font = '900 13px system-ui'; g.textAlign = 'center'; g.fillText('12V', 0, 12); g.font = '700 8px system-ui'; g.fillText(b.serial, 0, -13); g.textAlign = 'left';
  } else if (n === 'gnome'){
    g.fillStyle = b.hat === 'red' ? '#d9342b' : '#2f62d9'; g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#f7f1e8'; g.beginPath(); g.moveTo(-14, 2); g.lineTo(14, 2); g.lineTo(0, 24); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#f3b5a0'; g.beginPath(); g.arc(0, -2, 7, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#2b7d3c'; g.beginPath(); g.arc(0, 0, 26, 0.5, 2.6); g.lineTo(0, 0); g.fill();
    g.fillStyle = b.hat === 'red' ? '#d9342b' : '#2f62d9'; g.beginPath(); g.moveTo(-18, -12); g.lineTo(18, -12); g.lineTo(4, -44); g.closePath(); g.fill(); g.stroke();
  } else if (n === 'cube'){
    g.fillStyle = '#111'; rr(g, -22, -22, 44, 44, 6); g.fill(); g.stroke();
    const C = ['#e3342f', '#3a66ff', '#ffd83a', '#2fbf55', '#fff', '#ff8a1f'];
    for (let i = 0; i < 9; i++){ g.fillStyle = C[(i * 7 + 3) % 6]; rr(g, -19 + (i % 3) * 13, -19 + Math.floor(i / 3) * 13, 11, 11, 2); g.fill(); }
  }
  g.restore();
}
function drawWires(t){
  for (const w of S.wires){
    const b = S.bodies[w.obj]; if (b.floor && w.cut) continue;
    const pts = wirePts(w), col = WCOL[w.color];
    const spag = w.role === 'spag';
    if (!w.cut){
      g.save(); if (spag){ g.shadowColor = col; g.shadowBlur = 14; }
      g.lineCap = 'round'; g.strokeStyle = '#111'; g.lineWidth = 8; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke();
      g.strokeStyle = col; g.lineWidth = 5; g.stroke(); g.restore();
    } else {
      // avklippta stumpar
      g.lineCap = 'round';
      for (const [a, c] of [[0, 2], [10, 8]]){
        const p0 = pts[a], p1 = pts[c];
        g.strokeStyle = '#111'; g.lineWidth = 8; g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1] + 6); g.stroke();
        g.strokeStyle = col; g.lineWidth = 5; g.stroke();
        g.fillStyle = '#d9822b'; g.beginPath(); g.arc(p1[0], p1[1] + 6, 3, 0, 7); g.fill();
      }
    }
    g.fillStyle = '#555'; g.beginPath(); g.arc(w.bx, w.by, 5, 0, 7); g.fill();
  }
}
function drawStrip(s){
  g.save(); g.translate(s.x, s.y); g.rotate(s.a);
  g.fillStyle = 'rgba(170,175,180,.93)'; g.beginPath(); g.moveTo(-24, -8);
  for (let i = 0; i < 5; i++) g.lineTo(-24 + i * 12 + 6, -8 + (i % 2 ? -1 : 1)); g.lineTo(24, -8);
  g.lineTo(26, -4); g.lineTo(23, 0); g.lineTo(26, 4); g.lineTo(24, 8); g.lineTo(-24, 8); g.lineTo(-22, 4); g.lineTo(-25, 0); g.lineTo(-22, -4); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(80,85,90,.7)'; g.lineWidth = 1.5; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.25)'; g.beginPath(); for (let i = -18; i < 20; i += 6){ g.moveTo(i, -7); g.lineTo(i + 3, 7); } g.stroke();
  g.restore();
}
function drawTool(tl, t){
  if (tl.floor) return;
  const held = tl.holder >= 0;
  g.save(); g.translate(tl.x + (held ? 8 : 3), tl.y + (held ? 12 : 4)); g.rotate(tl.a);
  g.globalAlpha = 0.3; g.fillStyle = '#000'; toolShape(tl, true, t); g.restore();
  g.save(); g.translate(tl.x, tl.y); g.rotate(tl.a);
  if (tl.type === 'saw' && tl.using) g.translate(rnd(-1.5, 1.5), rnd(-1.5, 1.5));
  toolShape(tl, false, t);
  if (tl.taped){ g.rotate(0.6); g.fillStyle = 'rgba(170,175,180,.95)'; g.fillRect(-6, -20, 22, 40); g.strokeStyle = '#666'; g.strokeRect(-6, -20, 22, 40); }
  g.restore();
}
function toolShape(tl, sh, t){
  const k = tl.type;
  g.lineJoin = 'round'; g.lineCap = 'round';
  const F = (c) => { if (!sh) g.fillStyle = c; };
  const St = (c, w) => { if (!sh){ g.strokeStyle = c; g.lineWidth = w; } };
  if (k === 'saw'){
    F('#7a4b28'); St('#2b1a0e', 3); rr(g, -14, -10, 46, 20, 7); g.fill(); if (!sh) g.stroke();
    F('#9aa0a4'); g.beginPath(); g.moveTo(30, -12); g.lineTo(118, -8); g.lineTo(118, 10); g.lineTo(30, 12); g.closePath(); g.fill(); if (!sh) g.stroke();
    if (!sh){ g.fillStyle = '#9aa0a4'; g.beginPath(); for (let x = 34; x < 118; x += 8){ g.moveTo(x, 10); g.lineTo(x + 4, 17); g.lineTo(x + 8, 10); } g.fill(); g.stroke();
      g.fillStyle = 'rgba(150,70,20,.55)'; [[50, -2, 7], [80, 3, 5], [100, -4, 6], [66, 6, 4]].forEach(p => { g.beginPath(); g.arc(p[0], p[1], p[2], 0, 7); g.fill(); });
      if (tl.using){ g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; for (let i = 0; i < 3; i++){ g.beginPath(); g.moveTo(40 + Math.random() * 70, -16); g.lineTo(44 + Math.random() * 70, -22); g.stroke(); } } }
  } else if (k === 'tongs'){
    const open = tl.using ? 3 : 13 + Math.sin(t * 9) * 2;
    St('#4b5358', 5);
    if (sh){ g.fillRect(0, -open - 3, 104, open * 2 + 6); return; }
    g.strokeStyle = '#4b5358'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(50, -open * 1.4, 104, -open); g.moveTo(0, 0); g.quadraticCurveTo(50, open * 1.4, 104, open); g.stroke();
    g.strokeStyle = '#c3cbd0'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#c3cbd0'; g.beginPath(); g.arc(104, -open, 4, 0, 7); g.arc(104, open, 4, 0, 7); g.fill();
    g.fillStyle = '#e66'; g.beginPath(); g.arc(0, 0, 7, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 2; g.stroke();
  } else if (k === 'tape'){
    F('#9ea4a8'); St('#3d4245', 3); g.beginPath(); g.arc(0, 0, 21, 0, 7); g.fill(); if (!sh) g.stroke();
    if (!sh){ g.fillStyle = '#c9a06b'; g.beginPath(); g.arc(0, 0, 10, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#3a2a1a'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill();
      g.fillStyle = '#9ea4a8'; g.beginPath(); g.moveTo(14, 15); g.lineTo(30, 22); g.lineTo(26, 30); g.lineTo(10, 19); g.fill(); }
  } else if (k === 'defib'){
    F('#222'); St('#000', 2); rr(g, -12, -9, 46, 18, 6); g.fill(); if (!sh) g.stroke();
    F('#e9e4d6'); rr(g, 32, -22, 34, 44, 8); g.fill(); if (!sh) g.stroke();
    if (!sh){ g.fillStyle = '#b8bec2'; rr(g, 58, -20, 8, 40, 3); g.fill();
      g.fillStyle = '#e3342f'; g.beginPath(); g.arc(14, 0, 4, 0, 7); g.fill();
      if (tl.charge > 0){ g.save(); g.shadowColor = '#ffe14d'; g.shadowBlur = 20 * tl.charge; g.fillStyle = `rgba(255,230,80,${0.3 + tl.charge * 0.6})`; rr(g, 56, -22, 12, 44, 4); g.fill(); g.restore();
        g.strokeStyle = '#ffe14d'; g.lineWidth = 2; for (let i = 0; i < Math.ceil(tl.charge * 4); i++){ g.beginPath(); let x = 66, y = rnd(-20, 20); g.moveTo(x, y); for (let s = 0; s < 3; s++){ x += rnd(5, 10); y += rnd(-8, 8); g.lineTo(x, y); } g.stroke(); }
        g.fillStyle = '#ffe14d'; g.fillRect(-10, 12, 44 * tl.charge, 5); } }
  } else if (k === 'syringe'){
    F('#ddd'); St('#333', 2); g.fillRect(-14, -9, 8, 18); if (!sh) g.strokeRect(-14, -9, 8, 18);
    g.fillRect(-6, -3, 14, 6);
    F('rgba(230,240,240,.7)'); rr(g, 8, -9, 56, 18, 4); g.fill(); if (!sh) g.stroke();
    if (!sh){ g.save(); g.shadowColor = '#5f5'; g.shadowBlur = 12; g.fillStyle = '#4dff6a'; rr(g, 12, -6, 48, 12, 3); g.fill(); g.restore();
      g.strokeStyle = '#333'; g.lineWidth = 1; for (let x = 18; x < 60; x += 8){ g.beginPath(); g.moveTo(x, -9); g.lineTo(x, -4); g.stroke(); } }
    St('#666', 2); g.beginPath(); g.moveTo(64, 0); g.lineTo(84, 0); g.stroke();
  }
}
function drawHand(h, me){
  let x = h.x, y = h.y;
  if (me && mode === 'client'){ x = LP.x; y = LP.y; }
  const tl = h.tool >= 0 ? S.tools[h.tool] : null;
  const gx = tl ? tl.x : x, gy = tl ? tl.y : y;
  if (tl){ g.strokeStyle = 'rgba(255,255,255,.35)'; g.setLineDash([4, 5]); g.lineWidth = 2; g.beginPath(); g.moveTo(gx, gy); g.lineTo(x, y); g.stroke(); g.setLineDash([]); }
  g.save(); g.translate(gx, gy);
  g.fillStyle = h.color; g.strokeStyle = '#1b1b1b'; g.lineWidth = 3;
  const press = h.down ? 0.85 : 1; g.scale(press, press);
  for (let i = 0; i < 4; i++){ g.beginPath(); g.ellipse(-12 + i * 8, -14, 4.5, 8, 0, 0, 7); g.fill(); g.stroke(); }
  g.beginPath(); g.ellipse(-16, 4, 5, 8, -0.8, 0, 7); g.fill(); g.stroke();
  g.beginPath(); g.ellipse(0, 0, 15, 13, 0, 0, 7); g.fill(); g.stroke();
  g.restore();
  if (me){ g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 1.5, 0, 7); g.fill(); }
  if (mode !== 'solo' && !me){ g.font = '800 12px system-ui'; g.fillStyle = h.color; g.textAlign = 'center'; g.fillText(h.name, gx, gy + 30); g.textAlign = 'left'; }
}
function ecgWave(p){
  if (p < 0.08) return 0.12 * Math.sin(p / 0.08 * Math.PI);
  if (p < 0.13) return 0;
  if (p < 0.145) return -0.18;
  if (p < 0.16) return (p - 0.145) / 0.015;
  if (p < 0.175) return 1 - (p - 0.16) / 0.015 * 1.35;
  if (p < 0.19) return -0.35 + (p - 0.175) / 0.015 * 0.35;
  if (p > 0.3 && p < 0.44) return 0.28 * Math.sin((p - 0.3) / 0.14 * Math.PI);
  return 0;
}
function ecgTick(dt){
  const v = S.vit;
  const dead = S.outcome === 'flatline' && S.phase !== 'play';
  const prev = Math.floor(ecgPh);
  if (!dead) ecgPh += dt * v.bpm / 60;
  if (Math.floor(ecgPh) !== prev && S.phase === 'play') SFX.beep();
  ecgT += dt * 110;
  while (ecgT >= 1){ ecgT -= 1;
    let y = dead ? 0 : v.flutter ? Math.sin(S.t * 31 + Math.random()) * 0.35 + Math.sin(S.t * 47) * 0.25 + rnd(-.1, .1) : ecgWave(ecgPh % 1);
    ecgBuf.push(y); if (ecgBuf.length > 200) ecgBuf.shift(); }
}
function drawMonitor(t){
  const v = S.vit, x0 = 1016, y0 = 12;
  g.fillStyle = 'rgba(0,0,0,.35)'; rr(g, x0 + 6, y0 + 8, 252, 214, 18); g.fill();
  g.fillStyle = '#cfc7b0'; rr(g, x0, y0, 252, 214, 18); g.fill(); g.strokeStyle = '#5c5444'; g.lineWidth = 4; g.stroke();
  g.fillStyle = '#04160c'; rr(g, x0 + 14, y0 + 14, 224, 148, 14); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 3; g.stroke();
  g.save(); rr(g, x0 + 14, y0 + 14, 224, 148, 14); g.clip();
  const col = v.flutter ? '#ff5a5a' : '#3dff84';
  g.shadowColor = col; g.shadowBlur = 8; g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath();
  for (let i = 0; i < ecgBuf.length; i++){ const x = x0 + 18 + i * 1.08, y = y0 + 104 - ecgBuf[i] * 46; i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  g.shadowBlur = 0;
  g.fillStyle = col; g.font = '900 34px ui-monospace,Menlo,Consolas,monospace'; g.textAlign = 'right';
  const dead = S.outcome === 'flatline' && S.phase !== 'play';
  g.fillText(dead ? '---' : Math.round(v.bpm), x0 + 230, y0 + 50); g.font = '800 11px ui-monospace,monospace'; g.fillText('BPM', x0 + 230, y0 + 63);
  g.textAlign = 'left'; g.font = '800 12px ui-monospace,monospace'; g.fillStyle = v.blood < 50 ? '#ff5a5a' : '#3dff84';
  g.fillText('BLOOD ' + Math.round(v.blood) + '%', x0 + 22, y0 + 34);
  if (v.flutter && Math.floor(t * 4) % 2 === 0){ g.fillStyle = '#ff5a5a'; g.font = '900 16px ui-monospace,monospace'; g.fillText('FIBRILL!!', x0 + 22, y0 + 54); }
  if (v.awakeT > 0){ g.fillStyle = '#ffe14d'; g.font = '900 14px ui-monospace,monospace'; g.fillText('PATIENT AWAKE', x0 + 22, y0 + 150); }
  g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = y0 + 14; y < y0 + 162; y += 3) g.fillRect(x0 + 14, y, 224, 1);
  g.restore();
  g.fillStyle = '#5c5444'; g.font = '900 11px "Arial Black",system-ui'; g.fillText('HJÄRTA-O-METER 3000', x0 + 16, y0 + 186);
  [x0 + 200, x0 + 226].forEach((kx, i) => { g.fillStyle = '#333'; g.beginPath(); g.arc(kx, y0 + 186, 9, 0, 7); g.fill(); g.strokeStyle = '#999'; g.lineWidth = 2; g.beginPath(); g.moveTo(kx, y0 + 186); g.lineTo(kx + Math.cos(t + i) * 7, y0 + 186 + Math.sin(t + i) * 7); g.stroke(); });
}
function drawChart(){
  const cs = S.cs, x0 = 1030, y0 = 240;
  g.save(); g.translate(x0, y0); g.rotate(0.02);
  g.fillStyle = 'rgba(0,0,0,.3)'; rr(g, 6, 8, 220, 214, 10); g.fill();
  g.fillStyle = '#9a6a3a'; rr(g, 0, 0, 220, 214, 10); g.fill(); g.strokeStyle = '#4a2f15'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#fbf8ee'; g.fillRect(12, 18, 196, 186);
  g.fillStyle = '#b8bec2'; rr(g, 70, -6, 80, 26, 6); g.fill(); g.strokeStyle = '#555'; g.stroke();
  g.fillStyle = '#222'; g.font = '700 11px system-ui'; g.fillText('PATIENT #' + cs.num, 22, 40);
  g.font = '700 16px "Comic Sans MS","Chalkboard SE",cursive'; g.fillText(cs.name, 22, 60);
  g.font = '700 11px system-ui'; g.fillText('BLOOD TYPE', 22, 86);
  g.strokeStyle = '#c8323f'; g.lineWidth = 3; g.beginPath(); g.arc(150, 96, 30, 0, 7); g.stroke();
  g.fillStyle = '#c8323f'; g.font = '900 30px "Arial Black",system-ui'; g.textAlign = 'center'; g.fillText(cs.blood, 150, 107); g.textAlign = 'left';
  g.fillStyle = '#222'; g.font = '700 11px system-ui'; g.fillText('NOTES', 22, 140);
  g.font = '700 13px "Comic Sans MS","Chalkboard SE",cursive'; g.fillText(cs.note, 22, 160);
  g.font = '700 10px system-ui'; g.fillStyle = '#777'; g.fillText('admitted 03:14 AM · cash only', 22, 190);
  g.restore();
}
function drawInfo(t){
  const x0 = 1020, y0 = 470;
  g.fillStyle = 'rgba(15,25,22,.82)'; rr(g, x0, y0, 248, 236, 14); g.fill(); g.strokeStyle = '#1b1b1b'; g.lineWidth = 3; g.stroke();
  const me = S.hands.get(localId);
  g.fillStyle = '#ffd23f'; g.font = '900 13px "Arial Black",system-ui'; g.fillText('IN YOUR HAND', x0 + 14, y0 + 24);
  g.fillStyle = '#fff'; g.font = '900 17px "Arial Black",system-ui';
  if (!me){ g.fillText('nothing (spectator)', x0 + 14, y0 + 48); }
  else if (me.tool >= 0){ const d = TOOLDEF[S.tools[me.tool].type]; g.fillText(d.name, x0 + 14, y0 + 48); g.font = '600 13px system-ui'; g.fillStyle = '#cfe'; wrapText(d.hint, x0 + 14, y0 + 68, 222, 16); }
  else { g.fillText('empty glove', x0 + 14, y0 + 48); g.font = '600 13px system-ui'; g.fillStyle = '#cfe'; wrapText('Click a tool on the tray to grab it.', x0 + 14, y0 + 68, 222, 16); }
  g.fillStyle = '#9bb'; g.font = '700 13px system-ui';
  g.fillText('Hold = use   ·   Right-click = drop', x0 + 14, y0 + 150); g.fillText('Wheel / Q / E = rotate', x0 + 14, y0 + 172);
  g.fillStyle = '#7dff7d'; g.font = '800 12px system-ui'; g.fillText('Doses given: ' + S.vit.doses, x0 + 14, y0 + 222);
}
function wrapText(s, x, y, w, lh){ const words = s.split(' '); let line = ''; for (const wd of words){ const tst = line ? line + ' ' + wd : wd; if (g.measureText(tst).width > w && line){ g.fillText(line, x, y); y += lh; line = wd; } else line = tst; } if (line) g.fillText(line, x, y); }
function trainHint(){
  if (!S || !S.training || S.phase !== 'play') return null;
  const h = S.hands.get(localId); if (!h) return null;
  const v = S.vit, cs = S.cs, held = h.tool >= 0 ? S.tools[h.tool].type : null;
  const need = (type, txt, x, y) => {
    if (held === type) return {txt, x, y};
    if (held) return {txt: 'Drop the ' + TOOLDEF[held].name.toLowerCase() + ' (right-click or Space)', x: S.tools[h.tool].x, y: S.tools[h.tool].y};
    const tl = S.tools.find(o => o.type === type); const tp = tipOf(tl);
    return {txt: 'Grab the ' + TOOLDEF[type].name.toLowerCase(), x: (tl.x + tp.x) / 2, y: (tl.y + tp.y) / 2};
  };
  if (!v.invaded && v.doses < cs.reqDoses) return need('syringe', 'Click on the belly to inject (' + (cs.reqDoses - v.doses) + ' left)', TORSO.x + 90, TORSO.y + 95);
  const w = S.wounds.find(o => !o.taped); if (w) return need('tape', 'Click on the bleeding cut', w.x, w.y);
  const nx = cs.order.map(bodyByName).find(b => !b.removed);
  if (nx && nx.tether){
    const tgt = nx.name === 'clock' ? clockTarget() : nx.name === 'cube' ? spagTarget() : nx.name === 'battery' ? nx.batOrder[nx.cutN] : 'black';
    const wr = S.wires.find(o => o.obj === nx.idx && !o.cut && o.color === tgt) || S.wires.find(o => o.obj === nx.idx && !o.cut);
    if (wr){ const p = wirePts(wr)[6]; return need('saw', 'Hold the mouse and touch the ' + wr.color.toUpperCase() + ' cable with the saw tip', p[0], p[1]); }
  }
  if (nx) return need('tongs', 'Hold on the ' + nx.label + ', drag it off the patient, let go', nx.x, nx.y);
  const strips = S.strips.filter(o => !o.w && inCavity(o.x, o.y)).length;
  if (strips < cs.reqStrips) return need('tape', 'Click inside the open belly (' + (cs.reqStrips - strips) + ' more)', CAV.x, CAV.y);
  if (held) return {txt: 'Drop the ' + TOOLDEF[held].name.toLowerCase() + ' (right-click or Space)', x: S.tools[h.tool].x, y: S.tools[h.tool].y};
  return {txt: 'Boop the nose with your empty hand', x: NOSE.x, y: NOSE.y};
}
function drawTraining(t){
  const hint = trainHint(); if (!hint) return;
  const by = Math.sin(t * 6) * 6;
  g.save();
  g.fillStyle = '#ffd23f'; g.strokeStyle = '#1b1b1b'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(hint.x, hint.y - 14 + by); g.lineTo(hint.x - 16, hint.y - 44 + by); g.lineTo(hint.x + 16, hint.y - 44 + by); g.closePath(); g.fill(); g.stroke();
  g.font = '900 18px "Arial Black",system-ui'; const w = g.measureText(hint.txt).width + 34;
  g.fillStyle = 'rgba(20,20,20,.88)'; rr(g, 500 - w / 2, 88, w, 40, 12); g.fill(); g.strokeStyle = '#ffd23f'; g.stroke();
  g.fillStyle = '#ffd23f'; g.textAlign = 'center'; g.fillText(hint.txt, 500, 115); g.textAlign = 'left';
  g.restore();
}
function drawHud(t){
  const tl = Math.ceil(S.timeLeft), m = Math.floor(tl / 60), s = tl % 60, low = S.timeLeft < 20 && S.phase === 'play';
  g.fillStyle = 'rgba(0,0,0,.35)'; rr(g, 404, 16, 200, 60, 14); g.fill();
  g.fillStyle = low && Math.floor(t * 2) % 2 ? '#c8323f' : '#1b1b1b'; rr(g, 400, 12, 200, 60, 14); g.fill(); g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.stroke();
  g.fillStyle = '#ffd23f'; g.font = '900 11px "Arial Black",system-ui'; g.textAlign = 'center'; g.fillText('SHIFT · PATIENT #' + S.cs.num, 500, 32);
  g.fillStyle = '#fff'; g.font = '900 28px ui-monospace,Menlo,Consolas,monospace'; g.fillText(m + ':' + String(s).padStart(2, '0'), 500, 62); g.textAlign = 'left';
  if (S.t < 9 && S.phase === 'play' && !S.training){ g.globalAlpha = Math.min(1, (9 - S.t) / 2); g.fillStyle = 'rgba(0,0,0,.7)'; rr(g, 270, 540, 460, 40, 12); g.fill(); g.fillStyle = '#fff'; g.font = '800 15px system-ui'; g.textAlign = 'center';
    g.fillText('Grab a tool from the tray. The Specialist has the manual!', 500, 566); g.textAlign = 'left'; g.globalAlpha = 1; }
  toasts.forEach((ts, i) => {
    const a = Math.min(1, ts.life * 2), sc = 1 + Math.max(0, ts.life - 1.8) * 1.5;
    g.save(); g.globalAlpha = a; g.translate(520, (S.training ? 170 : 130) + i * 46); g.scale(sc, sc);
    g.font = '900 ' + Math.min(28, Math.floor(1100 / ts.s.length)) + 'px "Arial Black",Impact,system-ui'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = '#111'; g.strokeText(ts.s, 0, 0); g.fillStyle = ts.c; g.fillText(ts.s, 0, 0); g.restore();
  });
}
function drawFx(){
  for (const p of FX){
    const a = clamp(p.life / p.max, 0, 1);
    if (p.ty === 'txt'){ g.globalAlpha = a; g.font = `900 ${p.z}px "Arial Black",system-ui`; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = '#111'; g.strokeText(p.s, p.x, p.y); g.fillStyle = p.c; g.fillText(p.s, p.x, p.y); g.textAlign = 'left'; }
    else if (p.ty === 'spark'){ g.globalAlpha = a; g.strokeStyle = Math.random() < .5 ? '#fff6a0' : '#ffb020'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); g.stroke(); }
    else if (p.ty === 'confetti'){ g.globalAlpha = Math.min(1, a * 2); g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-5, -3, 10, 6); g.restore(); }
    else if (p.ty === 'smoke'){ g.globalAlpha = a * 0.5; g.fillStyle = '#444'; g.beginPath(); g.arc(p.x, p.y, p.s * (2 - a), 0, 7); g.fill(); }
    else if (p.ty === 'rubber'){ g.globalAlpha = Math.min(1, a * 2); g.fillStyle = p.c; g.strokeStyle = '#3d0d18'; g.lineWidth = 2; g.beginPath(); g.ellipse(p.x, p.y, p.s, p.s * 0.75, p.a, 0, 7); g.fill(); g.stroke(); }
    else { g.globalAlpha = a; g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 7); g.fill(); }
  }
  g.globalAlpha = 1;
}
function render(dt, t){
  g.setTransform(scaleF, 0, 0, scaleF, 0, 0);
  if (!S){ g.fillStyle = '#0d1614'; g.fillRect(0, 0, W, H); return; }
  ecgTick(dt);
  const sh = shake;
  g.save(); if (sh > 0) g.translate(rnd(-sh, sh) * 0.6, rnd(-sh, sh) * 0.6);
  g.drawImage(BG, 0, 0, W, H);
  // saker på golvet
  for (const b of S.bodies) if (b.floor){ if (b.kind === 'organ') drawOrgan(b, t); else drawObj(b, t); }
  drawPatient(t);
  for (const w of S.wounds){
    g.fillStyle = '#c4162f'; g.beginPath(); g.ellipse(w.x, w.y, 11, 7, 0.4, 0, 7); g.fill(); g.strokeStyle = '#5b0a14'; g.lineWidth = 2; g.stroke();
    if (!w.taped){ const d = (t * 1.6 + w.x * 0.01) % 1; g.fillStyle = '#ff3b55'; g.beginPath(); g.arc(w.x + 6, w.y + 6 + d * 22, 4 * (1 - d * 0.5), 0, 7); g.fill();
      g.beginPath(); g.ellipse(w.x + 4, w.y + 30, 10 + w.rate * 3, 5, 0, 0, 7); g.globalAlpha = 0.6; g.fill(); g.globalAlpha = 1; }
  }
  for (const b of S.bodies) if (b.kind === 'organ' && !b.floor && b.heldBy < 0) drawOrgan(b, t);
  drawHead(t);
  for (const b of S.bodies) if (b.kind === 'obj' && !b.floor && b.heldBy < 0) drawObj(b, t);
  drawWires(t);
  for (const s of S.strips) drawStrip(s);
  for (const tl of S.tools) if (tl.holder < 0) drawTool(tl, t);
  for (const b of S.bodies) if (!b.floor && b.heldBy >= 0){ if (b.kind === 'organ') drawOrgan(b, t); else drawObj(b, t); }
  for (const tl of S.tools) if (tl.holder >= 0) drawTool(tl, t);
  for (const h of S.hands.values()) drawHand(h, h.pid === localId);
  drawFx();
  const fl = 0.92 + (Math.random() < 0.03 ? -0.25 : 0);
  g.globalAlpha = fl; g.drawImage(VIG, 0, 0, W, H); g.globalAlpha = 1;
  g.restore();
  drawMonitor(t); drawChart(); drawInfo(t); drawHud(t); drawTraining(t);
}

/* ===================== 8. INPUT ===================== */
const LP = {x: 640, y: 500, down: false, pc: 0, dr: 0, ang: -2.3};
function toLogical(e){ const r = cv.getBoundingClientRect(); return {x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H}; }
cv.addEventListener('pointermove', e => { const p = toLogical(e); LP.x = p.x; LP.y = p.y; });
cv.addEventListener('pointerdown', e => {
  audioInit(); const p = toLogical(e); LP.x = p.x; LP.y = p.y;
  try { cv.setPointerCapture(e.pointerId); } catch (x) {}
  if (e.button === 2){ LP.dr++; return; }
  LP.down = true; LP.pc++; e.preventDefault();
});
window.addEventListener('pointerup', e => { if (e.button !== 2) LP.down = false; });
window.addEventListener('pointercancel', () => { LP.down = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { LP.ang += Math.sign(e.deltaY) * 0.3; e.preventDefault(); }, {passive: false});
window.addEventListener('keydown', e => {
  if (e.target && e.target.tagName === 'INPUT') return;
  if (e.code === 'Space'){ LP.dr++; e.preventDefault(); }
  if (e.code === 'KeyQ') LP.ang -= 0.35;
  if (e.code === 'KeyE') LP.ang += 0.35;
});
$('tRotL').onclick = () => LP.ang -= 0.4; $('tRotR').onclick = () => LP.ang += 0.4; $('tDrop').onclick = () => LP.dr++;
function syncLocalHand(){
  const h = S && S.hands.get(localId); if (!h) return;
  h.x = LP.x; h.y = LP.y; h.down = LP.down; h.ang = LP.ang;
  if (LP.pc !== h.lastPc){ h.lastPc = LP.pc; h.press = true; }
  if (LP.dr !== h.lastDr){ h.lastDr = LP.dr; h.dropReq = true; }
}
/* ===================== 9. NÄTVERK (Beatnivo Net – rum via broadcast) ===================== */
/* Värden kör simuleringen. Alla meddelanden går till alla i rummet; "to" adresserar en mottagare.
   Klienter lyssnar bara på värden (hostFrom). Värden lyssnar bara på klienter som sagt hello. */
const NET = {room: null, host: false, code: '', sendT: 0, inT: 0, lastIn: '', started: false, nextId: 2,
  peers: new Map(),   // värd: from -> {id, seen}
  hostFrom: '', hostSeen: 0, helloT: null, joinTO: null, pingT: 0};
const NAMES = new Map();   // id -> {name, role, color}
const GAME_KEY = 'back-alley-clinic';
function genCode(){ const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; let s = ''; for (let i = 0; i < 4; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }
const cleanText = (s, n) => String(s || '').replace(/[<>]/g, '').slice(0, n);
const netOk = () => !!(window.BNNet && BNNet.available);
function netCleanup(){
  if (NET.room){ try { NET.room.send('bye', {}); } catch (e) {} const r = NET.room; setTimeout(() => { try { r.leave(); } catch (e) {} }, 150); }
  clearInterval(NET.helloT); clearTimeout(NET.joinTO);
  NET.room = null; NET.host = false; NET.code = ''; NET.started = false; NET.peers = new Map(); NET.hostFrom = ''; NAMES.clear();
}
function nsend(ev, data){ if (NET.room) NET.room.send(ev, data); }
function broadcast(msg){ nsend(msg.t, msg); }
function broadcastRoster(){ broadcast({t: 'roster', pl: [...NAMES.entries()].map(([id, v]) => ({id, name: v.name, role: v.role, color: v.color}))}); }
function onStatus(s){
  if (s === 'offline' || s === 'error'){ if (mode === 'menu') setMsg('Could not reach the room server. Check your connection, or play on one screen.'); else fx({k: 'big', s: 'Connection lost… retrying', c: '#fff'}); }
}

function hostRoom(name){
  if (!netOk()){ setMsg('Online play is not available in this browser. Play on one screen instead.'); return; }
  NET.code = genCode(); NET.host = true; localId = 1; NET.nextId = 2;
  NAMES.clear(); NAMES.set(1, {name, role: 'surgeon', color: COLORS[0]});
  NET.room = BNNet.room(GAME_KEY, NET.code, {onMessage: onHostMsg, onStatus});
  mode = 'lobby'; showLobby(); setMsg('');
}
function hostPeer(from){ return NET.peers.get(from); }
function dropClient(from){
  const p = NET.peers.get(from); if (!p) return;
  NET.peers.delete(from);
  const id = p.id, nm = NAMES.get(id); NAMES.delete(id);
  if (S && S.hands.has(id)){ const h = S.hands.get(id); if (h.tool >= 0){ const tl = S.tools[h.tool]; tl.holder = -1; tl.using = false; if (tl.grip >= 0) releaseGrip(tl); } S.hands.delete(id); }
  if (nm) fx({k: 'big', s: nm.name + ' left', c: '#fff'});
  broadcastRoster(); refreshLobby();
}
function onHostMsg(ev, d, from){
  if (!d || typeof d !== 'object' || !from) return;
  let p = NET.peers.get(from);
  if (ev === 'hello'){
    if (p){ nsend('welcome', {to: from, id: p.id, code: NET.code}); return; }
    if (NAMES.size >= 6){ nsend('full', {to: from}); return; }
    const id = NET.nextId++;
    p = {id, seen: performance.now()}; NET.peers.set(from, p);
    const used = new Set([...NAMES.values()].map(v => v.color));
    const color = COLORS.find(x => !used.has(x)) || COLORS[id % COLORS.length];
    const name = cleanText(d.name, 12) || ('Player ' + id);
    const role = [...NAMES.values()].some(v => v.role === 'specialist') ? 'surgeon' : 'specialist';
    NAMES.set(id, {name, role, color});
    nsend('welcome', {to: from, id, code: NET.code});
    broadcastRoster();
    if (NET.started && S){ if (role === 'surgeon') S.hands.set(id, makeHand(id, name, color)); nsend('case', {to: from, seed: S.cs.seed, n: S.cs.num}); if (S.result) nsend('res', {to: from, r: S.result, n: S.cs.num}); }
    refreshLobby(); fx({k: 'big', s: name + ' joined', c: '#fff'});
    return;
  }
  if (!p) return;
  p.seen = performance.now();
  const id = p.id;
  if (ev === 'bye'){ dropClient(from); return; }
  if (ev === 'role' && !NET.started){ const n = NAMES.get(id); if (n && (d.r === 'surgeon' || d.r === 'specialist')){ n.role = d.r; broadcastRoster(); refreshLobby(); } }
  else if (ev === 'in' && S){
    const h = S.hands.get(id); if (!h) return;
    h.x = clamp(+d.x || 0, 0, W); h.y = clamp(+d.y || 0, 0, H); h.down = !!d.d; h.ang = +d.a || 0;
    if ((d.pc | 0) !== h.lastPc){ h.lastPc = d.pc | 0; h.press = true; }
    if ((d.dr | 0) !== h.lastDr){ h.lastDr = d.dr | 0; h.dropReq = true; }
  }
  else if (ev === 'next' && S && S.phase === 'over') nextPatient();
}
function snapshot(){
  const v = S.vit, r = Math.round;
  return {t: 's', n: S.cs.num, ph: S.phase, oc: S.outcome, tl: r(S.timeLeft * 10), tt: r(S.t * 10),
    v: [r(v.bpm), r(v.blood * 10), v.flutter ? 1 : 0, v.doses, v.invaded ? 1 : 0, v.awakeT > 0 ? 1 : 0, v.bouncy ? 1 : 0, v.flutterDone ? 1 : 0],
    b: S.bodies.map(b => [r(b.x), r(b.y), r(b.a * 100), (b.heldBy >= 0 ? 1 : 0) | (b.floor ? 2 : 0) | (b.removed ? 4 : 0) | (b.attached ? 8 : 0) | (b.tether ? 16 : 0) | (b.angry > 0 ? 32 : 0)]),
    w: S.wires.map(w => w.cut ? '1' : '0').join(''),
    tls: S.tools.map(t => [r(t.x), r(t.y), r(t.a * 100), t.holder, r(t.charge * 100), t.using ? 1 : 0, t.taped ? 1 : 0, t.floor ? 1 : 0, t.grip]),
    st: S.strips.flatMap(s => [r(s.x), r(s.y), r(s.a * 100), s.w]),
    wd: S.wounds.flatMap(w => [r(w.x), r(w.y), w.taped ? 1 : 0, r(w.rate * 10)]),
    h: [...S.hands.values()].map(h => [h.pid, r(h.x), r(h.y), h.tool, h.down ? 1 : 0]),
    ev: S.evq.splice(0).slice(-40)};
}
function hostNetTick(dt){
  const now = performance.now();
  for (const [from, p] of NET.peers) if (now - p.seen > 9000) dropClient(from);
  NET.sendT -= dt;
  if (NET.sendT <= 0 && NET.peers.size){ NET.sendT = 1 / 15; broadcast(snapshot()); }
  else if (!NET.peers.size) S.evq.length = 0;
  NET.pingT -= dt;
  if (NET.pingT <= 0 && !NET.started){ NET.pingT = 2; broadcastRoster(); }
}
function lobbyHostTick(dt){ if (NET.host && mode === 'lobby'){ const now = performance.now(); for (const [from, p] of NET.peers) if (now - p.seen > 9000) dropClient(from); } }

function joinRoom(code, name){
  code = code.toUpperCase().replace(/[^A-Z]/g, '');
  if (code.length !== 4){ setMsg('The room code has 4 letters.'); return; }
  if (!netOk()){ setMsg('Online play is not available in this browser.'); return; }
  setMsg('Connecting…');
  NET.host = false; NET.code = code; NET.hostFrom = '';
  NET.room = BNNet.room(GAME_KEY, code, {onMessage: onClientMsg, onStatus});
  const hello = () => nsend('hello', {name});
  hello(); NET.helloT = setInterval(hello, 1500);
  NET.joinTO = setTimeout(() => { if (!NET.hostFrom){ setMsg('No room found with code ' + code + '. Is the code right?'); netCleanup(); } }, 12000);
}
function onClientMsg(ev, d, from){
  if (!d || typeof d !== 'object') return;
  if (d.to && d.to !== BNNet.id) return;
  if (ev === 'welcome' && d.to === BNNet.id){
    if (NET.hostFrom && NET.hostFrom !== from) return;
    clearInterval(NET.helloT); clearTimeout(NET.joinTO);
    NET.hostFrom = from; NET.hostSeen = performance.now(); localId = d.id;
    if (mode === 'menu'){ mode = 'lobby'; showLobby(); setMsg(''); }
    return;
  }
  if (ev === 'full' && d.to === BNNet.id){ clearTimeout(NET.joinTO); setMsg('The room is full.'); netCleanup(); return; }
  if (!NET.hostFrom || from !== NET.hostFrom) return;
  NET.hostSeen = performance.now();
  if (ev === 'bye'){ netCleanup(); S = null; showMenu(); setMsg('The host left the room.'); return; }
  if (ev === 'roster'){
    NAMES.clear(); for (const p of d.pl || []) NAMES.set(p.id, {name: cleanText(p.name, 12), role: p.role === 'specialist' ? 'specialist' : 'surgeon', color: COLORS.includes(p.color) ? p.color : '#fff'});
    const me = NAMES.get(localId); if (me) myRole = me.role;
    refreshLobby(); return;
  }
  if (ev === 'case'){ startCaseClient(d.seed >>> 0, d.n | 0); return; }
  if (ev === 'res'){ if (S && d.n === S.cs.num){ S.result = d.r; S.phase = 'over'; showScore(d.r); } return; }
  if (ev === 's' && S) applySnap(d);
}
function startCaseClient(seed, n){
  S = newSim(seed, n); mode = 'client'; FX.length = 0; toasts.length = 0; ecgBuf.fill(0);
  const me = NAMES.get(localId); myRole = me ? me.role : 'surgeon';
  enterGame(); bnStart();
}
function applySnap(d){
  if (d.n !== S.cs.num) return;
  S.phase = d.ph === 'over' && !S.result ? 'ending' : d.ph; S.outcome = d.oc || ''; S.timeLeft = d.tl / 10; S.t = d.tt / 10;
  const v = S.vit, a = d.v;
  v.bpm = a[0]; v.blood = a[1] / 10; v.flutter = !!a[2]; v.doses = a[3]; v.invaded = !!a[4]; v.awakeT = a[5] ? 1 : 0; v.bouncy = !!a[6]; v.flutterDone = !!a[7];
  d.b.forEach((q, i) => { const b = S.bodies[i]; if (!b) return; b.tx = q[0]; b.ty = q[1]; b.ta = q[2] / 100; const f = q[3];
    b.heldBy = (f & 1) ? 0 : -1; b.floor = !!(f & 2); b.removed = !!(f & 4); b.attached = !!(f & 8); b.tether = !!(f & 16); b.angry = (f & 32) ? 1 : 0;
    if (Math.hypot(b.tx - b.x, b.ty - b.y) > 120){ b.x = b.tx; b.y = b.ty; } });
  for (let i = 0; i < S.wires.length; i++) S.wires[i].cut = d.w[i] === '1';
  d.tls.forEach((q, i) => { const t = S.tools[i]; if (!t) return; t.tx = q[0]; t.ty = q[1]; t.ta = q[2] / 100; t.holder = q[3]; t.charge = q[4] / 100; t.using = !!q[5]; t.taped = !!q[6]; t.floor = !!q[7]; t.grip = q[8];
    if (Math.hypot(t.tx - t.x, t.ty - t.y) > 150){ t.x = t.tx; t.y = t.ty; t.a = t.ta; } });
  S.strips = []; for (let i = 0; i < d.st.length; i += 4) S.strips.push({x: d.st[i], y: d.st[i + 1], a: d.st[i + 2] / 100, w: d.st[i + 3]});
  S.wounds = []; for (let i = 0; i < d.wd.length; i += 4) S.wounds.push({x: d.wd[i], y: d.wd[i + 1], taped: !!d.wd[i + 2], rate: d.wd[i + 3] / 10});
  const seen = new Set();
  for (const q of d.h){ seen.add(q[0]); let h = S.hands.get(q[0]); const nm = NAMES.get(q[0]) || {name: '?', color: '#fff'};
    if (!h){ h = makeHand(q[0], nm.name, nm.color); h.x = q[1]; h.y = q[2]; S.hands.set(q[0], h); }
    h.name = nm.name; h.color = nm.color; h.tx = q[1]; h.ty = q[2]; h.tool = q[3]; h.down = !!q[4]; }
  for (const id of [...S.hands.keys()]) if (!seen.has(id)) S.hands.delete(id);
  for (const e of d.ev) fx(e);
}
function clientTick(dt){
  const k = Math.min(1, dt * 12);
  for (const b of S.bodies){ b.x += (b.tx - b.x) * k; b.y += (b.ty - b.y) * k; b.a += wrapAng(b.ta - b.a) * k; }
  for (const t of S.tools){ t.x += (t.tx - t.x) * k; t.y += (t.ty - t.y) * k; t.a += wrapAng(t.ta - t.a) * k; }
  for (const h of S.hands.values()){ h.x += (h.tx - h.x) * k; h.y += (h.ty - h.y) * k; }
  if (S.phase === 'play') S.timeLeft = Math.max(0, S.timeLeft - dt);
  clientNetTick(dt);
}
function clientNetTick(dt){
  if (!NET.room || NET.host || !NET.hostFrom) return;
  if (performance.now() - NET.hostSeen > 10000){ netCleanup(); S = null; showMenu(); setMsg('Lost contact with the host.'); return; }
  NET.inT -= dt;
  if (myRole === 'surgeon' && mode === 'client'){
    const key = [Math.round(LP.x), Math.round(LP.y), LP.down ? 1 : 0, LP.pc, LP.dr, LP.ang.toFixed(2)].join(',');
    if (NET.inT <= 0 && (key !== NET.lastIn || NET.inT < -1)){ NET.inT = 1 / 15; NET.lastIn = key;
      nsend('in', {x: Math.round(LP.x), y: Math.round(LP.y), d: LP.down ? 1 : 0, pc: LP.pc, dr: LP.dr, a: +LP.ang.toFixed(2)}); }
  } else if (NET.inT <= -2){ NET.inT = 0; nsend('ping', {}); }
}
function bnStart(){ try { if (window.BN){ BN.levelStart(S.cs.num); BN.gameplayStart(); } } catch (e) {} }

/* ===================== 10. UI ===================== */
function setMsg(s){ $('msg').textContent = s || ''; }
function hideOverlays(){ ['menu', 'lobby', 'score'].forEach(id => $(id).classList.add('hidden')); }
function showMenu(){ mode = 'menu'; hideOverlays(); $('menu').classList.remove('hidden'); $('topbar').classList.add('hidden'); $('leftbar').classList.add('hidden'); }
function setView(v){
  view = v; document.body.className = 'v-' + v;
  document.querySelectorAll('#topbar button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  setTimeout(fitCanvas, 0);
}
function enterGame(){
  hideOverlays();
  $('leftbar').classList.remove('hidden');
  if (mode === 'solo'){ $('topbar').classList.remove('hidden'); $('roleTag').classList.add('hidden'); setView(QS.get('view') || view || 'split'); }
  else {
    $('topbar').classList.add('hidden'); $('roleTag').classList.remove('hidden');
    $('roleTag').textContent = myRole === 'specialist' ? '📖 SPECIALIST · room ' + NET.code : '🩺 SURGEON · room ' + NET.code;
    setView(myRole === 'specialist' ? 'manual' : 'surgeon');
  }
}
function newSeed(){ return (Math.random() * 4294967295) >>> 0; }
function startSolo(){
  audioInit();
  mode = 'solo'; localId = 1;
  const seed = QS.get('seed') ? (+QS.get('seed') >>> 0) : newSeed();
  S = newSim(seed, 1); S.hands.set(1, makeHand(1, myName(), COLORS[0]));
  FX.length = 0; toasts.length = 0; ecgBuf.fill(0);
  enterGame(); bnStart();
}
function startTraining(){
  audioInit();
  mode = 'solo'; localId = 1;
  S = newSim(4242, 1, {type: 'morning', ringing: false, toasterOn: false, blood: 'A', toe: 'red', teeth: 4, baseBpm: 88});
  S.training = true; S.timeLeft = 300; S.vit.flutterAt = 1e9;
  S.hands.set(1, makeHand(1, myName(), COLORS[0]));
  FX.length = 0; toasts.length = 0; ecgBuf.fill(0);
  enterGame(); setView('surgeon'); bnStart();
  fx({k: 'big', s: 'TRAINING: follow the yellow arrow', c: '#ffd23f'});
}
function hostStartShift(){
  audioInit();
  NET.started = true; mode = 'host'; myRole = NAMES.get(1).role;
  startCaseHost(newSeed(), 1);
}
function startCaseHost(seed, n){
  S = newSim(seed, n); FX.length = 0; toasts.length = 0; ecgBuf.fill(0);
  for (const [id, v] of NAMES) if (v.role === 'surgeon') S.hands.set(id, makeHand(id, v.name, v.color));
  broadcast({t: 'case', seed, n});
  enterGame(); bnStart();
}
function nextPatient(){
  audioInit();
  if (mode === 'solo'){ const num = S ? S.cs.num + 1 : 1; S = newSim(newSeed(), num); S.hands.set(1, makeHand(1, myName(), COLORS[0])); FX.length = 0; toasts.length = 0; enterGame(); bnStart(); return; }
  if (mode === 'host'){ startCaseHost(newSeed(), S.cs.num + 1); return; }
  if (mode === 'client' && NET.room){ nsend('next', {}); $('btnNext').disabled = true; $('btnNext').textContent = 'WAITING FOR HOST…'; }
}
function myName(){ return cleanText($('nameIn').value.trim(), 12) || 'Doc'; }
function showLobby(){
  hideOverlays(); $('lobby').classList.remove('hidden');
  $('lobCode').textContent = NET.code;
  refreshLobby();
}
function refreshLobby(){
  if ($('lobby').classList.contains('hidden')) return;
  const box = $('roster'); box.innerHTML = '';
  for (const [id, v] of NAMES){
    const row = document.createElement('div');
    const nm = document.createElement('span'); nm.textContent = (id === localId ? '★ ' : '') + v.name + (id === 1 ? ' (host)' : ''); nm.style.color = '#1b1b1b';
    const r = document.createElement('span'); r.className = 'r' + (v.role === 'specialist' ? ' spec' : ''); r.textContent = v.role === 'specialist' ? '📖 SPECIALIST' : '🩺 SURGEON';
    const dot = document.createElement('i'); dot.style.cssText = `display:inline-block;width:12px;height:12px;border-radius:50%;background:${v.color};border:2px solid #1b1b1b;margin-right:8px`;
    nm.prepend(dot); row.append(nm, r); box.append(row);
  }
  const me = NAMES.get(localId);
  document.querySelectorAll('.rolepick button').forEach(b => b.classList.toggle('on', me && b.dataset.r === me.role));
  const isHost = NET.host;
  $('btnStart').classList.toggle('hidden', !isHost);
  const specs = [...NAMES.values()].filter(v => v.role === 'specialist').length, surg = NAMES.size - specs;
  $('lobWait').textContent = isHost ? (NAMES.size < 2 ? 'Waiting for friends… (you can also start alone)' : surg === 0 ? 'Someone has to be a Surgeon!' : specs === 0 ? 'Tip: nobody reads the manual yet.' : 'Ready! ' + surg + ' surgeon(s), ' + specs + ' specialist(s).') : 'Waiting for the host to start the shift…';
  $('btnStart').disabled = isHost && surg === 0 && NAMES.size > 1;
}
function showScore(r){
  try { if (window.BN){ BN.gameplayStop(); BN.score(r.score, 'Score', true); if (r.outcome === 'cured') BN.levelComplete(r.num); if (/^S/.test(r.grade)) BN.happyTime(); } } catch (e) {}
  $('scOut').textContent = 'Patient #' + r.num + ' · ' + r.name + ' — ' + r.out;
  $('scGrade').textContent = r.grade; $('scGrade').className = 'grade' + (/^[SAB]/.test(r.grade) ? ' good' : '');
  $('scTitle').textContent = '"' + r.title + '"';
  $('scStamp').textContent = r.outcome === 'cured' ? 'DISCHARGED' : r.outcome === 'flatline' ? 'CONFETTI INCIDENT' : 'OUT OF TIME';
  const L = $('scLines'); L.innerHTML = '';
  for (const [label, val] of r.lines){
    const d = document.createElement('div'); const a = document.createElement('span'); a.textContent = label; const b = document.createElement('span');
    b.textContent = label === 'SCORE' ? val : (val > 0 ? '+' + val : val === 0 ? '✓' : val); b.className = label === 'SCORE' ? '' : val < 0 ? 'neg' : 'pos';
    d.append(a, b); L.append(d);
  }
  $('btnNext').disabled = false; $('btnNext').textContent = mode === 'client' ? 'NEXT PATIENT ▶ (ask host)' : 'NEXT PATIENT ▶';
  setTimeout(() => { if (S && S.phase === 'over') $('score').classList.remove('hidden'); }, 300);
}
function leaveGame(){ netCleanup(); S = null; showMenu(); }

$('btnSolo').onclick = () => startSolo();
$('btnTrain').onclick = () => startTraining();
$('btnHost').onclick = () => { audioInit(); hostRoom(myName()); };
$('btnJoin').onclick = () => { audioInit(); joinRoom($('joinCode').value, myName()); };
$('joinCode').addEventListener('keydown', e => { if (e.key === 'Enter') $('btnJoin').click(); });
$('btnStart').onclick = () => hostStartShift();
$('btnLeave').onclick = () => leaveGame();
$('btnMenu').onclick = () => leaveGame();
$('btnScMenu').onclick = () => leaveGame();
$('btnNext').onclick = () => nextPatient();
document.querySelectorAll('.rolepick button').forEach(b => b.onclick = () => {
  const r = b.dataset.r;
  if (NET.host){ const n = NAMES.get(1); if (n){ n.role = r; broadcastRoster(); refreshLobby(); } }
  else if (NET.room){ nsend('role', {r}); }
});
document.querySelectorAll('#topbar button').forEach(b => b.onclick = () => setView(b.dataset.v));
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('#tabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('on', p.dataset.page === b.dataset.p));
});
window.addEventListener('resize', fitCanvas);
function bnInit(){
  try { const nm = window.BN ? BN.load('name', '') : ''; if (nm && !$('nameIn').value) $('nameIn').value = nm; } catch (e) {}
  try { if (window.BN){ BN.onMute(m => { if (AU.master) AU.master.gain.value = m ? 0 : 0.55; }); BN.loaded(); } } catch (e) {}
}
if (window.BN) BN.ready(bnInit); else bnInit();
$('nameIn').addEventListener('change', () => { try { if (window.BN) BN.save('name', $('nameIn').value); } catch (e) {} });

function updateSpecBar(){
  if (!S) return;
  const tl = Math.ceil(S.timeLeft);
  $('specTime').textContent = Math.floor(tl / 60) + ':' + String(tl % 60).padStart(2, '0');
  $('specPat').textContent = 'Patient #' + S.cs.num;
  $('specState').textContent = S.phase === 'play' ? '♥ still alive' : S.outcome === 'cured' ? '✓ discharged' : S.outcome === 'flatline' ? '✖ flatline' : '⏱ time up';
}

/* ===================== HUVUDLOOP ===================== */
buildBg(); fitCanvas();
let last = performance.now(), acc = 0, T = 0;
function frame(now){
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now; T += dt;
  if (S && (mode === 'solo' || mode === 'host')){
    syncLocalHand();
    acc += dt; let n = 0;
    while (acc >= 1 / 120 && n < 8){ simStep(1 / 120); acc -= 1 / 120; n++; }
    if (n >= 8) acc = 0;
    if (mode === 'host') hostNetTick(dt);
  } else if (S && mode === 'client') clientTick(dt);
  else if (mode === 'lobby'){ if (NET.host){ lobbyHostTick(dt); NET.pingT -= dt; if (NET.pingT <= 0){ NET.pingT = 2; broadcastRoster(); } } else clientNetTick(dt); }
  updateFx(dt);
  audioTick(dt);
  if (view !== 'manual') render(dt, T); else if (S) ecgTick(dt);
  updateSpecBar();
}
requestAnimationFrame(frame);
if (QS.has('solo')) startSolo();
window.__bac = {get S(){ return S; }, LP, startSolo, setView};
