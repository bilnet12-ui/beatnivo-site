/* Flopkick, a Beatnivo Original. One-button physics football for two players. */
(() => {
'use strict';
const W = 1280, H = 720, GROUND = 640, STEP = 1 / 180, KICK = 0.3;
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

const canvas = $('stage');
const stage = BN.stage(canvas, W, H);
const g = stage.ctx;
const params = BN.params;
const CLEAN = !!params.get('clean'), AUTOPLAY = !!params.get('autoplay');

/* ---------------- content ---------------- */
const ARENAS = [
  { id: 'stadium', name: 'Grand Stadium', g: 1500, L: 0, R: W, ceil: 0, gFric: 0.95, gRest: 1, wallRest: 0.65, goalH: 210, depth: 92, post: '#ffffff' },
  { id: 'ice', name: 'Frosty Rink', g: 1500, L: 0, R: W, ceil: 0, gFric: 0.035, gRest: 1, wallRest: 0.75, goalH: 210, depth: 92, post: '#ff4f6d' },
  { id: 'beach', name: 'Sunny Beach', g: 1350, L: 0, R: W, ceil: 0, gFric: 1.2, gRest: 0.55, wallRest: 0.5, goalH: 215, depth: 92, post: '#ffffff', beachBall: true },
  { id: 'indoor', name: 'Box Arena', g: 1500, L: 110, R: W - 110, ceil: 165, gFric: 0.8, gRest: 1.05, wallRest: 0.95, goalH: 175, depth: 82, post: '#ffd23f' },
  { id: 'moon', name: 'Moon Base', g: 430, L: 0, R: W, ceil: 0, gFric: 0.7, gRest: 1.1, wallRest: 0.7, goalH: 210, depth: 92, post: '#d8e1f0' }
];
const MODS = [
  { id: 'none', name: 'Classic chaos', sub: 'No tricks. Just flopping.', w: 2 },
  { id: 'mega', name: 'Mega ball', sub: 'The ball ate too much.', w: 1 },
  { id: 'tiny', name: 'Tiny ball', sub: 'Good luck finding it.', w: 1 },
  { id: 'bouncy', name: 'Super bouncy ball', sub: 'Boing. Boing. Boing.', w: 1 },
  { id: 'wind', name: 'Crazy wind', sub: 'Hold on to your heads.', w: 1 },
  { id: 'jump', name: 'Moon boots', sub: 'Every jump is a big jump.', w: 1 },
  { id: 'heads', name: 'Big heads', sub: 'Great for headers. Bad for balance.', w: 1 },
  { id: 'two', name: 'Two balls', sub: 'Double the chaos.', w: 1 },
  { id: 'slow', name: 'Slow motion', sub: 'Every flop in glorious detail.', w: 1 }
];
const ROSTER = [
  { name: 'Big Bert', style: 'bald', skin: '#f2c49b' },
  { name: 'Disco Dee', style: 'afro', skin: '#8d5a3b' },
  { name: 'Viking Vik', style: 'viking', skin: '#f5cfa8' },
  { name: 'Granny Gus', style: 'granny', skin: '#f7d6bd' },
  { name: 'Robo Rusty', style: 'robot', skin: '#b9c4d2' },
  { name: 'Zorp', style: 'alien', skin: '#8be06b' },
  { name: 'Chef Pierre', style: 'chef', skin: '#e9b48a' },
  { name: 'Punky Pam', style: 'punk', skin: '#ffd9c2' }
];
const COLORS = [
  { c: '#ff4f6d', d: '#b8243f', n: 'Red' }, { c: '#3f8cff', d: '#1f4fb0', n: 'Blue' }, { c: '#ffd23f', d: '#c49a10', n: 'Yellow' },
  { c: '#2fcf6f', d: '#178a43', n: 'Green' }, { c: '#a86bff', d: '#6b38c2', n: 'Purple' }, { c: '#ff9a3c', d: '#c2620f', n: 'Orange' },
  { c: '#38e0d8', d: '#149a93', n: 'Cyan' }, { c: '#ff6fd0', d: '#c23794', n: 'Pink' }
];
const KICK_WORDS = ['WHAM!', 'BOOF!', 'THWACK!', 'POW!', 'BONK!'];
const OOF_WORDS = ['OOF!', 'OUCH!', 'BONK!', 'WHOOPS!', 'SPLAT!'];
const GOAL_LINES = ['WHAT A FLOP!', 'UNBELIEVABLE!', 'PURE CHAOS!', 'NOBODY PLANNED THAT!', 'TEXTBOOK! (NOT REALLY)', 'GLORIOUS!', 'SCIENCE CANNOT EXPLAIN IT!'];

/* ---------------- save ---------------- */
let save = { mode: 'pvp', goals: 5, mute: false, played: 0, cpuWins: 0, warmed: false };
let forceWarm = false;
function loadSave() {
  const d = BN.load('flopkick', null);
  if (d && typeof d === 'object') save = Object.assign(save, d);
  if (!['pvp', 'cpu'].includes(save.mode)) save.mode = 'pvp';
  if (![3, 5, 7].includes(+save.goals)) save.goals = 5;
  save.goals = +save.goals;
}
function persist() { BN.save('flopkick', save); }

/* ---------------- sound ---------------- */
const sfx = {
  out: null, last: {},
  ctx() {
    if (save.mute || BN.muted || BN.paused || state.mode === 'demo') return null;
    const c = BN.audio.ctx(); if (!c) return null;
    if (!this.out) { this.out = c.createGain(); this.out.gain.value = 0.32; this.out.connect(c.destination); }
    return c;
  },
  gate(k, ms) { const n = performance.now(); if (this.last[k] && n - this.last[k] < ms) return false; this.last[k] = n; return true; },
  tone(f, d, type, v, slide, delay) {
    const c = this.ctx(); if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const o = c.createOscillator(), gn = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + d);
    gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(v, t0 + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(gn); gn.connect(this.out); o.start(t0); o.stop(t0 + d + 0.03);
  },
  noise(d, v, freq, delay, swell) {
    const c = this.ctx(); if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const len = Math.floor(c.sampleRate * d), buf = c.createBuffer(1, len, c.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 3000;
    const gn = c.createGain();
    gn.gain.setValueAtTime(0.0001, t0);
    gn.gain.exponentialRampToValueAtTime(v, t0 + (swell || 0.005));
    gn.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    s.connect(f); f.connect(gn); gn.connect(this.out); s.start(t0); s.stop(t0 + d + 0.02);
  },
  kick(power) { if (!this.gate('kick', 40)) return; this.tone(150, 0.14, 'sine', 0.9, 40); this.noise(0.06, 0.5 * power, 2500); if (power > 1.3) this.tone(900, 0.25, 'square', 0.12, 1800, 0.02); },
  jump() { if (!this.gate('jump', 60)) return; this.tone(rand(240, 320), 0.12, 'sine', 0.22, rand(520, 700)); },
  boing(v) { if (!this.gate('boing', 70)) return; this.tone(rand(160, 230), 0.22, 'triangle', Math.min(0.45, 0.1 + v), rand(380, 560)); },
  bonk() { if (!this.gate('bonk', 90)) return; this.tone(rand(420, 560), 0.09, 'square', 0.16, 120); this.noise(0.08, 0.3, 1200); },
  thud() { if (!this.gate('thud', 50)) return; this.tone(90, 0.1, 'sine', 0.35, 50); },
  whistle() { this.tone(2350, 0.18, 'sine', 0.22, 2250); this.tone(2350, 0.42, 'sine', 0.22, 2300, 0.22); this.tone(2410, 0.42, 'sine', 0.1, 2380, 0.22); },
  goal() {
    this.noise(2.4, 0.55, 1400, 0, 0.25);
    [392, 494, 587, 784, 988].forEach((f, i) => this.tone(f, 0.3, 'square', 0.13, null, 0.05 + i * 0.09));
    this.tone(196, 1.0, 'sawtooth', 0.12, 200, 0.5);
  },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'square', 0.14, null, i * 0.14)); this.noise(2.8, 0.5, 1600, 0, 0.3); },
  pop() { this.tone(300, 0.15, 'sine', 0.3, 900); }
};

/* ---------------- physics ---------------- */
function makeBody(parts, mass) {
  let tw = 0, cx = 0, cy = 0;
  for (const p of parts) { p.m = p.wt * p.r * p.r; tw += p.m; }
  for (const p of parts) { p.m = p.m / tw * mass; cx += p.m * p.ox; cy += p.m * p.oy; }
  cx /= mass; cy /= mass;
  let I = 0;
  for (const p of parts) { p.ox -= cx; p.oy -= cy; I += p.m * (p.ox * p.ox + p.oy * p.oy + 0.5 * p.r * p.r); p.wx = 0; p.wy = 0; }
  return { x: 0, y: 0, vx: 0, vy: 0, a: 0, w: 0, m: mass, im: 1 / mass, I, iI: 1 / I, parts, com: [cx, cy], gT: 0 };
}
function placeParts(b) {
  const cs = Math.cos(b.a), sn = Math.sin(b.a);
  for (const p of b.parts) { p.wx = b.x + p.ox * cs - p.oy * sn; p.wy = b.y + p.ox * sn + p.oy * cs; }
}
function applyImp(b, ix, iy, rx, ry) { b.vx += ix * b.im; b.vy += iy * b.im; b.w += (rx * iy - ry * ix) * b.iI; }
/* resolves one contact; n points from B (or a static) towards A. Returns the closing speed. */
function solve(A, B, px, py, nx, ny, depth, e, mu) {
  const imA = A.im, imB = B ? B.im : 0, tot = imA + imB;
  const corr = Math.max(depth - 0.4, 0) * 0.85 / tot;
  A.x += nx * corr * imA; A.y += ny * corr * imA;
  if (B) { B.x -= nx * corr * imB; B.y -= ny * corr * imB; }
  const rax = px - A.x, ray = py - A.y;
  let rvx = A.vx - A.w * ray, rvy = A.vy + A.w * rax, rbx = 0, rby = 0;
  if (B) { rbx = px - B.x; rby = py - B.y; rvx -= B.vx - B.w * rby; rvy -= B.vy + B.w * rbx; }
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0;
  const ran = rax * ny - ray * nx, rbn = rbx * ny - rby * nx;
  const k = tot + ran * ran * A.iI + (B ? rbn * rbn * B.iI : 0);
  const ee = vn > -70 ? 0 : e;
  const j = -(1 + ee) * vn / k;
  applyImp(A, nx * j, ny * j, rax, ray);
  if (B) applyImp(B, -nx * j, -ny * j, rbx, rby);
  const tx = -ny, ty = nx, vt = rvx * tx + rvy * ty;
  const rat = rax * ty - ray * tx, rbt = rbx * ty - rby * tx;
  const kt = tot + rat * rat * A.iI + (B ? rbt * rbt * B.iI : 0);
  const jt = clamp(-vt / kt, -mu * j, mu * j);
  applyImp(A, tx * jt, ty * jt, rax, ray);
  if (B) applyImp(B, -tx * jt, -ty * jt, rbx, rby);
  return -vn;
}

/* ---------------- state ---------------- */
const state = {
  mode: 'demo', phase: 'intro', phaseT: 0, t: 0, paused: false, target: 5,
  score: [0, 0], round: 0, arena: ARENAS[0], mod: MODS[0], teams: [], chars: [], balls: [], bodies: [],
  planes: [], bars: [], timescale: 1, wind: 0, jumpMul: 1, lastTouch: null, stall: 0,
  particles: [], pops: [], shake: 0, frames: [], replayI: 0, banner: null, excite: 0, flash: 0, scorer: -1, goalSide: 0
};

function newMatch(mode) {
  state.mode = mode;
  state.score = [0, 0]; state.round = 0; state.paused = false;
  state.target = mode === 'demo' ? 3 : save.goals;
  const PAIRS = [[0, 1], [0, 3], [0, 6], [1, 2], [1, 5], [2, 4], [3, 7], [4, 3], [5, 6], [7, 6], [2, 7], [4, 5]];
  const pr = pick(PAIRS), sw = Math.random() < 0.5;
  const cols = [COLORS[pr[sw ? 1 : 0]], COLORS[pr[sw ? 0 : 1]]];
  const ros = ROSTER.slice().sort(() => Math.random() - 0.5);
  state.teams = [0, 1].map((i) => ({
    i, dir: i === 0 ? 1 : -1, col: cols[i], types: [ros[i * 2], ros[i * 2 + 1]],
    cpu: mode === 'demo' || (mode === 'cpu' && i === 1),
    label: mode === 'cpu' ? (i === 0 ? 'YOU' : 'CPU') : mode === 'demo' ? (i === 0 ? 'CPU' : 'CPU') : 'P' + (i + 1),
    aiT: 0.5, stats: { kicks: 0, faceplants: 0, hardest: 0, goals: 0 }
  }));
  state.lastArena = null;
  newRound();
  if (mode !== 'demo' && !CLEAN && (forceWarm || !save.warmed)) startWarm();
  forceWarm = false;
}

function chooseRound() {
  let arena;
  do arena = pick(ARENAS); while (state.lastArena && arena === state.lastArena && Math.random() < 0.9);
  state.lastArena = arena;
  let mod = MODS[0];
  if (state.round > 1 || state.mode === 'demo') {
    const total = MODS.reduce((s, m) => s + m.w, 0);
    let r = Math.random() * total;
    for (const m of MODS) { r -= m.w; if (r <= 0) { mod = m; break; } }
    if (mod.id === 'jump' && arena.id === 'moon') mod = MODS[1];
  }
  return { arena, mod };
}

function newRound() {
  state.round++;
  const { arena, mod } = chooseRound();
  state.arena = arena; state.mod = mod;
  state.wind = mod.id === 'wind' ? pick([-1, 1]) * rand(300, 420) : 0;
  state.jumpMul = (mod.id === 'jump' ? 1.42 : 1) * (arena.id === 'moon' ? 0.58 : 1);
  state.timescale = mod.id === 'slow' ? 0.55 : 1;
  buildStatics();
  state.chars = []; state.balls = [];
  for (const T of state.teams) {
    T.chars = [];
    T.types.forEach((ty, k) => {
      const fw = arena.R - arena.L;
      const fx = T.dir === 1 ? arena.L + fw * (k === 0 ? 0.2 : 0.37) : arena.R - fw * (k === 0 ? 0.2 : 0.37);
      const c = makeChar(T, ty, fx, k);
      T.chars.push(c); state.chars.push(c);
    });
  }
  state.bodies = state.chars.slice();
  state.particles.length = 0; state.pops.length = 0; state.frames.length = 0;
  state.phase = 'intro'; state.phaseT = state.mode === 'demo' ? 1.2 : 2.3; state.stall = 0; state.lastTouch = null;
  state.banner = { t: 0 };
  if (state.mode !== 'demo') BN.levelStart(state.round);
}

function makeChar(T, type, x, k) {
  const big = state.mod.id === 'heads' ? 1.5 : 1;
  const hr = 25 * big;
  const parts = [
    { ox: 0, oy: 44, r: 12, k: 'foot', wt: 3.2 },
    { ox: 0, oy: 6, r: 19, k: 'torso', wt: 1.3 },
    { ox: 0, oy: -27 - (hr - 25) * 0.9, r: hr, k: 'head', wt: 0.75 }
  ];
  const b = makeBody(parts, 3);
  const [cx, cy] = b.com;
  Object.assign(b, {
    char: true, team: T, type, dir: T.dir, k, x, y: GROUND - 56 - (44 - cy) + 44, a: 0,
    hip: { x: -cx, y: 22 - cy }, foot: parts[0], head: parts[2], torso: parts[1],
    rest: 0.3, fric: 0.9, kickT: 0, kickHit: false, jumpCD: 0, airCD: 0, dizzy: 0,
    ph: rand(0, 6.28), ph2: rand(0, 6.28), sp: rand(2.1, 2.9), blink: rand(1, 4), arm: rand(0, 6), hr
  });
  b.y = GROUND - parts[0].oy - parts[0].r - 1;
  b.footRest = { x: parts[0].ox, y: parts[0].oy };
  b.leg = { x: parts[0].ox - b.hip.x, y: parts[0].oy - b.hip.y };
  return b;
}

function makeBall(x, y) {
  const m = state.mod.id, beach = state.arena.beachBall;
  let r = beach ? 30 : 22, mass = beach ? 0.3 : 0.6, rest = beach ? 0.68 : 0.74;
  if (m === 'mega') { r *= 1.75; mass *= 1.6; }
  if (m === 'tiny') { r *= 0.62; mass *= 0.6; }
  if (m === 'bouncy') rest = 0.97;
  const b = makeBody([{ ox: 0, oy: 0, r, k: 'ball', wt: 1 }], mass);
  b.I = 0.66 * mass * r * r; b.iI = 1 / b.I;
  Object.assign(b, { ball: true, r, x, y, rest, fric: 0.6, drag: beach ? 0.55 : 0.05, gMul: beach ? 0.62 : 1, trail: [], fire: 0, beach });
  return b;
}

function buildStatics() {
  const A = state.arena;
  state.planes = [
    { nx: 0, ny: -1, d: -GROUND, rest: A.gRest, fric: A.gFric, ground: true },
    { nx: 1, ny: 0, d: A.L, rest: A.wallRest, fric: 0.3 },
    { nx: -1, ny: 0, d: -A.R, rest: A.wallRest, fric: 0.3 },
    { nx: 0, ny: 1, d: A.ceil, rest: A.wallRest, fric: 0.3 }
  ];
  const cb = GROUND - A.goalH;
  state.cb = cb;
  state.bars = [
    { ax: A.L, ay: cb - 16, bx: A.L + A.depth + 6, by: cb, r: 6 },
    { ax: A.R, ay: cb - 16, bx: A.R - A.depth - 6, by: cb, r: 6 }
  ];
}

/* ---------------- actions ---------------- */
function teamPress(T) {
  if (state.phase !== 'play' && state.phase !== 'goal' && state.phase !== 'over' && state.phase !== 'warm') return;
  for (const c of T.chars) charAct(c);
  if (state.phase === 'warm') {
    const W2 = state.warm;
    for (const c of T.chars) { if (c.jumpCD === 0.2) W2.jump[T.i] = true; else if (c.airCD === 0.42 && W2.jump[T.i]) W2.flip[T.i] = true; }
  }
  if (state.mode !== 'demo' && state.phase === 'play') T.stats.kicks++;
}
function charAct(c) {
  const d = c.dir;
  if (c.kickT <= 0) { c.kickT = KICK; c.kickHit = false; }
  if (c.gT > 0 && c.jumpCD <= 0) {
    const ra = wrapA(c.a);
    const J = 760 * state.jumpMul * rand(0.82, 1.22);
    if (Math.abs(ra) > 1.25) {
      c.vy = -J * rand(0.6, 0.85); c.vx += d * rand(40, 160);
      c.w = -Math.sign(ra) * rand(7, 11);
    } else {
      const ux = Math.sin(c.a), uy = -Math.cos(c.a);
      c.vx = c.vx * 0.35 + ux * J + d * rand(50, 200);
      c.vy = Math.min(c.vy, 0) + uy * J;
      c.w += d * rand(1.5, 5) * (Math.random() < 0.18 ? -1.7 : 1);
    }
    c.jumpCD = 0.2; c.gT = 0;
    sfx.jump();
    dust(c.foot.wx, c.foot.wy + 10, 6);
  } else if (c.airCD <= 0 && c.gT <= 0) {
    c.w += d * rand(5, 9.5);
    c.vy -= rand(40, 120);
    c.airCD = 0.42;
  }
}

function kickBall(c, b) {
  const d = c.dir;
  let nx = b.x - c.foot.wx, ny = b.y - c.foot.wy;
  const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
  let kx = nx * 0.55 + d * 0.62, ky = ny * 0.5 - 0.55;
  let pow = rand(620, 1020), txt = null, col = '#fff';
  const roll = Math.random();
  if (roll < 0.13) { pow *= 1.75; txt = pick(['ROCKET!', 'KABOOM!', 'YEET!', 'SUPER KICK!']); b.fire = 1.3; col = '#ffd23f'; }
  else if (roll < 0.21) { kx = -kx * 0.8; ky -= 0.35; txt = pick(['WRONG WAY!', 'BACKHEEL?!', 'WHOOPS!']); col = '#ff6fd0'; }
  else if (roll < 0.31) { kx *= 0.35; ky -= 0.95; txt = pick(['SKY HIGH!', 'MOON SHOT!', 'UP UP UP!']); col = '#4cc3ff'; }
  else if (roll < 0.36) { pow *= 0.35; txt = pick(['WHIFF...', 'TOE POKE', 'TINY TAP']); col = '#cfd8ee'; }
  else if (Math.random() < 0.35) txt = pick(KICK_WORDS);
  const kl = Math.hypot(kx, ky) || 1; kx /= kl; ky /= kl;
  pow *= b.beach ? 0.85 : 1;
  if (state.mod.id === 'mega') pow *= 0.8;
  b.vx = kx * pow + c.vx * 0.25; b.vy = ky * pow + Math.min(0, c.vy) * 0.2;
  b.w += d * rand(12, 34) * (Math.random() < 0.3 ? -1 : 1);
  c.vx -= kx * pow * 0.07; c.w -= d * rand(1, 3);
  c.kickHit = true;
  state.lastTouch = c;
  const power = pow / 900;
  sfx.kick(power);
  state.shake = Math.max(state.shake, 3 + power * 5);
  spark(b.x - nx * b.r, b.y - ny * b.r, power > 1.4 ? 16 : 8, power > 1.4 ? '#ffd23f' : '#ffffff');
  if (txt) pop(txt, b.x, b.y - b.r - 20, col, power > 1.4 ? 46 : 34);
  if (state.mode !== 'demo' && state.phase === 'play') c.team.stats.hardest = Math.max(c.team.stats.hardest, Math.round(Math.hypot(b.vx, b.vy) * 0.12));
}

/* ---------------- AI ---------------- */
function aiThink(T, dt) {
  T.aiT -= dt;
  if (T.aiT > 0) return;
  T.aiT = rand(0.05, 0.11);
  let want = false;
  for (const c of T.chars) {
    const ra = wrapA(c.a);
    if (c.gT > 0 && Math.abs(ra) > 1.3 && Math.random() < 0.5) want = true;
    for (const b of state.balls) {
      const dx = b.x - c.x, dy = b.y - c.y, ahead = dx * T.dir;
      const lean = Math.sin(c.a) * T.dir;
      if (Math.abs(dx) < 200 && dy > -280 && ahead > -50 && lean > -0.12 && c.gT > 0) want = true;
      if (c.gT <= 0 && Math.abs(dx) < 90 && Math.abs(dy) < 90 && Math.random() < 0.4) want = true;
    }
  }
  if (!want && Math.random() < 0.025) want = true;
  if (want && Math.random() < 0.8) { teamPress(T); T.aiT = rand(0.3, 0.65); }
}

/* ---------------- warm-up: learn the one button by using it ---------------- */
function humans() { return state.teams.filter((T) => !T.cpu); }
function startWarm() {
  state.phase = 'warm'; state.phaseT = 0; state.banner = null;
  state.warm = { t: 0, jump: [false, false], flip: [false, false], ball: false, done: 0 };
}
function warmStep(T) { const w = state.warm; return !w.jump[T.i] ? 0 : !w.flip[T.i] ? 1 : w.done ? 3 : 2; }
function updateWarm(dt) {
  const w = state.warm; w.t += dt;
  const hs = humans();
  if (!w.ball && hs.every((T) => w.jump[T.i] && w.flip[T.i])) {
    w.ball = true;
    const b = makeBall((state.arena.L + state.arena.R) / 2, Math.max(state.arena.ceil + 80, 170));
    b.vx = rand(-40, 40); state.balls.push(b); state.bodies.push(b); sfx.whistle();
  }
  if (w.ball && !w.done) {
    const slow = state.balls.every((b) => Math.hypot(b.vx, b.vy) < 35);
    state.stall = slow ? state.stall + dt : 0;
    if (state.stall > 3) { state.stall = 0; for (const b of state.balls) { b.vy = -rand(650, 850); b.vx = rand(-200, 200); } sfx.pop(); }
  }
  if (w.done) { w.done += dt; if (w.done > 1.8) endWarm(); }
  else if (w.t > 75) endWarm();
}
function warmGoal(teamIdx, ball, side) {
  const w = state.warm; if (w.done) return;
  w.done = 0.001; w.scorer = teamIdx;
  const T = state.teams[teamIdx];
  confetti(side < 0 ? state.arena.L + 60 : state.arena.R - 60, ball.y, 70, [T.col.c, '#ffffff', '#ffd23f']);
  sfx.goal();
  state.balls.length = 0; state.bodies = state.chars.slice();
}
function endWarm() {
  save.warmed = true; persist();
  state.score = [0, 0]; state.round = 0; state.warm = null;
  newRound();
}
function keycap(x, y, label, col, down) {
  g.font = '800 24px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.max(48, g.measureText(label).width + 26), h = 46, dy = down ? 4 : 0;
  g.fillStyle = '#0f1a33'; rr(0, g, x - w / 2, y - h / 2 + 5, w, h, 10); g.fill();
  g.fillStyle = '#fff'; rr(0, g, x - w / 2, y - h / 2 + dy, w, h, 10); g.fill();
  g.lineWidth = 3; g.strokeStyle = col; rr(0, g, x - w / 2, y - h / 2 + dy, w, h, 10); g.stroke();
  g.fillStyle = '#0f1a33'; g.fillText(label, x, y + dy + 1);
}
function arrowTo(x, y, dir, col, t) {
  const o = Math.sin(t * 6) * 8 * dir;
  g.save(); g.translate(x + o, y); g.scale(dir, 1);
  g.fillStyle = col; g.strokeStyle = '#0f1a33'; g.lineWidth = 5; g.lineJoin = 'round';
  g.beginPath(); g.moveTo(-34, -10); g.lineTo(6, -10); g.lineTo(6, -24); g.lineTo(36, 0); g.lineTo(6, 24); g.lineTo(6, 10); g.lineTo(-34, 10); g.closePath(); g.stroke(); g.fill();
  g.restore();
}
function drawWarm() {
  const w = state.warm, t = state.t;
  g.fillStyle = '#0f1a33cc'; rr(0, g, W / 2 - 110, 16, 220, 40, 12); g.fill();
  g.font = '800 18px system-ui,sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('Warm-up', W / 2, 36);
  g.font = '700 13px system-ui,sans-serif'; g.fillStyle = '#cfd8ee';
  g.fillText(BN.touch ? '' : 'Enter skips', W / 2, 72);
  for (const T of humans()) {
    const st = warmStep(T), cs = T.chars;
    const cx = (cs[0].x + cs[1].x) / 2, top = Math.min(cs[0].y, cs[1].y) - 150;
    const key = state.mode === 'cpu' ? 'W' : (T.i === 0 ? 'W' : '\u2191');
    const lbl = BN.touch ? 'Tap' : key;
    if (st === 0) { keycap(cx, top, lbl, T.col.c, Math.sin(t * 5) > 0.4); outlined('jump', cx, top + 44, 22, '#fff'); }
    else if (st === 1) {
      const air = cs.some((c) => c.gT <= 0);
      keycap(cx - 30, top, lbl, T.col.c, false); keycap(cx + 30, top, lbl, T.col.c, air && Math.sin(t * 10) > 0);
      outlined(air ? 'now, in the air' : 'twice: flip kick', cx, top + 44, 22, air ? '#ffd23f' : '#fff');
    } else if (st === 2) {
      const dir = T.dir, gx = dir > 0 ? state.arena.R - 150 : state.arena.L + 150;
      arrowTo(gx, GROUND - 260, dir, T.col.c, t);
      outlined('score', gx, GROUND - 310, 26, '#fff');
    }
  }
  if (w.done) {
    const k = Math.min(1, w.done * 4);
    g.save(); g.translate(W / 2, 260); g.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
    outlined('READY', 0, 0, 96, '#ffd23f'); g.restore();
  }
}

/* ---------------- particles & text ---------------- */
function dust(x, y, n) {
  const A = state.arena.id;
  const col = A === 'beach' ? '#f0d08a' : A === 'ice' ? '#e6f7ff' : A === 'moon' ? '#c7ccd6' : A === 'indoor' ? '#e7b27a' : '#8fdc6a';
  for (let i = 0; i < n; i++) state.particles.push({ x: x + rand(-10, 10), y, vx: rand(-120, 120), vy: rand(-200, -40), life: rand(0.3, 0.6), max: 0.6, size: rand(3, 7), color: col, g: 600, kind: 'dot' });
}
function spark(x, y, n, col) {
  for (let i = 0; i < n; i++) { const a = rand(0, 6.28), s = rand(150, 500); state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.2, 0.45), max: 0.45, size: rand(2, 5), color: col, g: 200, kind: 'dot' }); }
}
function confetti(x, y, n, cols) {
  for (let i = 0; i < n; i++) state.particles.push({ x: x + rand(-30, 30), y: y + rand(-20, 20), vx: rand(-420, 420), vy: rand(-900, -250), life: rand(1.6, 3), max: 3, size: rand(5, 10), color: pick(cols), g: 700, kind: 'conf', r: rand(0, 6), vr: rand(-12, 12) });
}
function pop(text, x, y, color, size) {
  if (state.mode === 'demo' && Math.random() < 0.5) return;
  state.pops.push({ text, x: clamp(x, 120, W - 120), y: clamp(y, 110, H - 80), color: color || '#fff', size: size || 32, t: 0, rot: rand(-0.25, 0.25) });
  if (state.pops.length > 6) state.pops.shift();
}

/* ---------------- simulation ---------------- */
function step(dt) {
  const A = state.arena;
  for (const b of state.bodies) {
    b.vy += A.g * (b.gMul || 1) * dt;
    if (state.wind) b.vx += state.wind * dt * (b.ball ? (b.beach ? 1.4 : 1) : 0.25);
    if (b.ball) {
      const dr = 1 - b.drag * dt; b.vx *= dr; b.vy *= dr; b.w *= 1 - 0.25 * dt;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 1750) { b.vx *= 1750 / sp; b.vy *= 1750 / sp; }
    } else {
      const c = b;
      c.gT -= dt; c.jumpCD -= dt; c.airCD -= dt; c.dizzy -= dt;
      if (c.kickT > 0) c.kickT -= dt;
      const p = c.kickT > 0 ? 1 - c.kickT / KICK : 0;
      const ang = -c.dir * Math.sin(p * Math.PI) * 2.05;
      const cs = Math.cos(ang), sn = Math.sin(ang);
      c.foot.ox = c.hip.x + c.leg.x * cs - c.leg.y * sn;
      c.foot.oy = c.hip.y + c.leg.x * sn + c.leg.y * cs;
      if (c.gT > 0) {
        const tgt = 0.52 * Math.sin(state.t * c.sp + c.ph) + 0.16 * Math.sin(state.t * 5.1 + c.ph2);
        const diff = wrapA(tgt - c.a);
        const kS = c.dizzy > 0 ? 12 : 40;
        c.w += (diff * kS - c.w * 7) * dt;
      } else c.w *= 1 - 0.25 * dt;
      c.w = clamp(c.w, -20, 20);
      c.vx *= 1 - 0.15 * dt;
    }
    placeParts(b);
  }
  // statics
  for (const b of state.bodies) {
    for (const p of b.parts) {
      for (const pl of state.planes) {
        const dist = p.wx * pl.nx + p.wy * pl.ny - pl.d;
        if (dist < p.r) {
          const px = p.wx - pl.nx * p.r, py = p.wy - pl.ny * p.r;
          const e = b.rest * pl.rest, mu = Math.sqrt(b.fric * pl.fric);
          const vn = solve(b, null, px, py, pl.nx, pl.ny, p.r - dist, e, mu);
          placeParts(b);
          if (pl.ny < -0.5 && b.char) b.gT = 0.12;
          onImpact(b, p, null, vn, pl);
        }
      }
      for (const s of state.bars) {
        const ex = s.bx - s.ax, ey = s.by - s.ay;
        const t = clamp(((p.wx - s.ax) * ex + (p.wy - s.ay) * ey) / (ex * ex + ey * ey), 0, 1);
        const qx = s.ax + ex * t, qy = s.ay + ey * t;
        let nx = p.wx - qx, ny = p.wy - qy; const dd = Math.hypot(nx, ny);
        if (dd < p.r + s.r && dd > 0.001) {
          nx /= dd; ny /= dd;
          const vn = solve(b, null, qx + nx * s.r, qy + ny * s.r, nx, ny, p.r + s.r - dd, b.ball ? 0.8 : 0.3, 0.3);
          placeParts(b);
          if (ny < -0.5 && b.char) b.gT = 0.12;
          if (b.ball && vn > 250 && sfx.gate('bar', 150)) { sfx.tone(1200, 0.35, 'triangle', 0.25, 1150); pop('CLANG!', b.x, b.y - 40, '#ffd23f', 34); }
        }
      }
    }
  }
  // body vs body
  const bs = state.bodies;
  for (let i = 0; i < bs.length; i++) {
    for (let j = i + 1; j < bs.length; j++) {
      const A1 = bs[i], B1 = bs[j];
      const dxb = A1.x - B1.x, dyb = A1.y - B1.y;
      if (dxb * dxb + dyb * dyb > 200 * 200) continue;
      for (const p of A1.parts) for (const q of B1.parts) {
        let nx = p.wx - q.wx, ny = p.wy - q.wy; const dd = Math.hypot(nx, ny);
        if (dd < p.r + q.r && dd > 0.001) {
          nx /= dd; ny /= dd;
          const ball = A1.ball || B1.ball;
          const vn = solve(A1, B1, q.wx + nx * q.r, q.wy + ny * q.r, nx, ny, p.r + q.r - dd, ball ? 0.55 : 0.45, ball ? 0.35 : 0.4);
          placeParts(A1); placeParts(B1);
          if (A1.char && ny < -0.5) A1.gT = Math.max(A1.gT, 0.08);
          if (B1.char && ny > 0.5) B1.gT = Math.max(B1.gT, 0.08);
          onImpact(A1, p, B1, vn, null);
          if (ball) touchBall(A1.ball ? B1 : A1, A1.ball ? A1 : B1, A1.ball ? q : p, vn);
        }
      }
    }
  }
  // kicks with near misses count too
  for (const c of state.chars) {
    if (c.kickT <= 0 || c.kickHit || c.kickT < KICK * 0.25) continue;
    for (const b of state.balls) {
      const dd = Math.hypot(b.x - c.foot.wx, b.y - c.foot.wy);
      if (dd < c.foot.r + b.r + 9) { kickBall(c, b); break; }
    }
  }
  for (const b of bs) { b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; }
}

function touchBall(c, b, part, vn) {
  if (!c.char) { if (vn > 200) sfx.thud(); return; }
  state.lastTouch = c;
  if (part.k === 'head' && vn > 120) {
    if (Math.random() < 0.5) { b.vy -= rand(80, 260); b.vx += c.dir * rand(40, 220); }
    if (vn > 520) { c.dizzy = 1.4; pop(pick(OOF_WORDS), c.x, c.y - 90, '#fff', 30); sfx.bonk(); }
    else sfx.boing(vn / 1500);
  } else if (vn > 220) sfx.thud();
}

function onImpact(b, p, other, vn, plane) {
  if (vn < 280) return;
  if (b.ball) { if (plane && vn > 350) sfx.thud(); return; }
  if (other && other.char) {
    if (vn > 420) { sfx.boing(vn / 1500); state.shake = Math.max(state.shake, 3); if (Math.random() < 0.3) pop(pick(OOF_WORDS), (b.x + other.x) / 2, Math.min(b.y, other.y) - 80, '#fff', 28); }
    return;
  }
  if (plane && plane.ground) {
    if (p.k === 'head' && vn > 380) {
      b.dizzy = 1.6; sfx.bonk(); dust(p.wx, GROUND, 10); state.shake = Math.max(state.shake, 5);
      if (state.mode !== 'demo' && state.phase === 'play') b.team.stats.faceplants++;
      if (Math.random() < 0.6) pop(pick(['FACEPLANT!', 'SPLAT!', 'OUCH!', 'BONK!']), p.wx, p.wy - 70, '#fff', 30);
    } else if (vn > 420) { dust(p.wx, GROUND, 5); sfx.thud(); }
  }
}

function checkGoals() {
  const A = state.arena;
  const fn = state.phase === 'warm' ? warmGoal : goal;
  for (const b of state.balls) {
    if (b.y < state.cb + 6) continue;
    if (b.x < A.L + A.depth - b.r * 0.4) return fn(1, b, -1);
    if (b.x > A.R - A.depth + b.r * 0.4) return fn(0, b, 1);
  }
}

function goal(teamIdx, ball, side) {
  const T = state.teams[teamIdx];
  state.score[teamIdx]++;
  state.scorer = teamIdx; state.goalSide = side;
  const own = state.lastTouch && state.lastTouch.team !== T;
  state.goalText = own ? 'OWN GOAL!' : 'GOOOAL!';
  state.goalSub = own ? `${state.lastTouch.type.name} scored for the other team!` : pick(GOAL_LINES);
  state.phase = 'goal'; state.phaseT = state.mode === 'demo' ? 2 : 2.6; state.goalSlow = 1.1;
  state.excite = 3.5; state.flash = 1; state.shake = 14;
  T.stats.goals++;
  confetti(side < 0 ? state.arena.L + 60 : state.arena.R - 60, ball.y, 90, [T.col.c, '#ffffff', '#ffd23f', T.col.d]);
  sfx.goal();
  if (state.mode !== 'demo') BN.happyTime();
}

function endGoalPhase() {
  const done = state.score[0] >= state.target || state.score[1] >= state.target;
  if (state.mode !== 'demo' && state.frames.length > 60) {
    state.phase = 'replay'; state.replayI = Math.max(0, state.frames.length - 170); state.replayEnd = state.frames.length - 1; state.replayDone = done;
    state.saved = state.bodies.map((b) => [b.x, b.y, b.a, b.kickT || 0, b.vx, b.vy, b.w]);
    return;
  }
  afterReplay(done);
}
function afterReplay(done) {
  if (state.saved) { state.bodies.forEach((b, i) => { [b.x, b.y, b.a, b.kickT, b.vx, b.vy, b.w] = state.saved[i]; if (!b.char) b.kickT = 0; }); state.saved = null; }
  if (done) {
    if (state.mode === 'demo') { newMatch('demo'); return; }
    state.phase = 'over'; state.phaseT = 0;
    const w = state.score[0] > state.score[1] ? 0 : 1;
    state.winner = w;
    sfx.win();
    BN.gameplayStop();
    save.played++;
    if (state.mode === 'cpu' && w === 0) { save.cpuWins++; BN.score(state.score[0] - state.score[1], 'Best win margin'); }
    persist();
    setTimeout(() => showResult(w), 1600);
    return;
  }
  newRound();
}

function recordFrame() {
  const arr = new Float32Array(state.bodies.length * 4);
  state.bodies.forEach((b, i) => { arr[i * 4] = b.x; arr[i * 4 + 1] = b.y; arr[i * 4 + 2] = b.a; arr[i * 4 + 3] = b.kickT || 0; });
  state.frames.push(arr);
  if (state.frames.length > 260) state.frames.shift();
}
function applyFrame(arr) {
  state.bodies.forEach((b, i) => {
    b.x = arr[i * 4]; b.y = arr[i * 4 + 1]; b.a = arr[i * 4 + 2];
    if (b.char) {
      b.kickT = arr[i * 4 + 3];
      const p = b.kickT > 0 ? 1 - b.kickT / KICK : 0, ang = -b.dir * Math.sin(p * Math.PI) * 2.05, cs = Math.cos(ang), sn = Math.sin(ang);
      b.foot.ox = b.hip.x + b.leg.x * cs - b.leg.y * sn; b.foot.oy = b.hip.y + b.leg.x * sn + b.leg.y * cs;
    }
    placeParts(b);
  });
}

let acc = 0;
function update(dt) {
  state.t += dt;
  state.shake *= Math.pow(0.02, dt);
  state.flash = Math.max(0, state.flash - dt * 2.5);
  state.excite = Math.max(0, state.excite - dt);
  if (state.banner) state.banner.t += dt;
  for (const p of state.pops) p.t += dt;
  state.pops = state.pops.filter((p) => p.t < 1.1);

  if (state.phase === 'replay') {
    state.replayI += dt * 60 * 0.5;
    if (state.replayI >= state.replayEnd) { state.phase = 'post'; afterReplay(state.replayDone); return; }
    applyFrame(state.frames[Math.floor(state.replayI)]);
    return;
  }

  if (state.phase === 'warm') { updateWarm(dt); if (state.phase === 'warm') checkGoals(); }
  state.phaseT -= dt;
  if (state.phase === 'intro' && state.phaseT <= 0) {
    state.phase = 'play';
    const two = state.mod.id === 'two';
    const cx = (state.arena.L + state.arena.R) / 2;
    const y0 = Math.max(state.arena.ceil + 80, 170);
    for (let i = 0; i < (two ? 2 : 1); i++) {
      const b = makeBall(cx + (two ? (i ? 140 : -140) : 0), y0);
      b.vx = rand(-90, 90); b.vy = rand(-50, 50); b.w = rand(-4, 4);
      state.balls.push(b); state.bodies.push(b);
    }
    sfx.whistle();
    if (state.mode !== 'demo' && state.round === 1) BN.gameplayStart();
  }
  if (state.phase === 'goal' && state.phaseT <= 0) { endGoalPhase(); return; }

  if (state.phase === 'play' || state.phase === 'intro' || state.phase === 'over') for (const T of state.teams) if (T.cpu && state.phase !== 'intro') aiThink(T, dt);
  if (state.phase === 'goal' || state.phase === 'over') {
    const T = state.teams[state.phase === 'over' ? state.winner : state.scorer];
    if (T) for (const c of T.chars) if (c.gT > 0 && Math.random() < dt * 3) charAct(c);
  }

  let ts = state.timescale;
  if (state.phase === 'goal') { state.goalSlow -= dt; ts *= state.goalSlow > 0 ? 0.3 : 1; }
  acc += dt * ts;
  let n = 0;
  while (acc >= STEP && n < 12) { step(STEP); acc -= STEP; n++; }
  if (n >= 12) acc = 0;

  for (const b of state.balls) {
    b.fire = Math.max(0, b.fire - dt);
    b.trail.push([b.x, b.y]); if (b.trail.length > 10) b.trail.shift();
  }
  if (state.phase === 'play') {
    checkGoals();
    const slow = state.balls.every((b) => Math.hypot(b.vx, b.vy) < 35);
    state.stall = slow ? state.stall + dt : 0;
    if (state.stall > 3.5) {
      state.stall = 0;
      for (const b of state.balls) { b.vy = -rand(650, 900); b.vx = rand(-250, 250); spark(b.x, b.y, 12, '#fff'); }
      pop(pick(['POP!', 'WAKE UP!', 'BOING!']), state.balls[0].x, state.balls[0].y - 50, '#ffd23f', 36);
      sfx.pop();
    }
    if (state.phase === 'play') recordFrame();
  }
  if (state.phase === 'goal' && state.goalSlow > 0.6) recordFrame();

  for (const p of state.particles) {
    p.life -= dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind === 'conf') { p.vx *= 1 - 1.5 * dt; p.r += p.vr * dt; if (p.vy > 160) p.vy = 160; }
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.particles.length > 500) state.particles.splice(0, state.particles.length - 500);
}

/* ---------------- rendering: backgrounds ---------------- */
const bgCache = {};
const crowd = [];
for (let i = 0; i < 170; i++) crowd.push({ x: rand(0, W), y: rand(380, 560), c: pick(['#ff4f6d', '#3f8cff', '#ffd23f', '#2fcf6f', '#ffffff', '#a86bff', '#ff9a3c']), s: pick(['#f2c49b', '#8d5a3b', '#f7d6bd', '#c98d63']), ph: rand(0, 6.28), f: rand(4, 8) });
crowd.sort((a, b) => a.y - b.y);
const stars = []; for (let i = 0; i < 160; i++) stars.push({ x: rand(0, W), y: rand(0, 520), s: rand(0.6, 2.2), ph: rand(0, 6.28) });
const snow = []; for (let i = 0; i < 90; i++) snow.push({ x: rand(0, W), y: rand(0, H), s: rand(1.5, 4), v: rand(30, 90), ph: rand(0, 6.28) });
const clouds = []; for (let i = 0; i < 6; i++) clouds.push({ x: rand(0, W), y: rand(40, 220), s: rand(0.6, 1.3), v: rand(8, 22) });

function mkCanvas() { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }
function rr(x, ctx, X, Y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(X, Y, w, h, r) : ctx.rect(X, Y, w, h); }
function grad(ctx, y0, y1, stops) { const gr = ctx.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => gr.addColorStop(i / (stops.length - 1), s)); return gr; }

function prerender(A) {
  if (bgCache[A.id]) return bgCache[A.id];
  const cv = mkCanvas(), c = cv.getContext('2d');
  if (A.id === 'stadium') {
    c.fillStyle = grad(c, 0, 420, ['#3aa6ff', '#9fdcff', '#d9f3ff']); c.fillRect(0, 0, W, H);
    // stands
    c.fillStyle = '#1e2a52'; c.beginPath(); c.moveTo(0, 350); c.lineTo(W, 350); c.lineTo(W, 580); c.lineTo(0, 580); c.fill();
    c.fillStyle = '#16204a'; c.fillRect(0, 330, W, 22);
    for (let y = 372; y < 570; y += 26) { c.fillStyle = '#26356a'; c.fillRect(0, y, W, 3); }
    // floodlights
    for (const x of [120, W - 120]) {
      c.fillStyle = '#3a4466'; c.fillRect(x - 5, 120, 10, 230);
      c.fillStyle = '#4a5580'; rr(0, c, x - 46, 90, 92, 40, 6); c.fill();
      c.fillStyle = '#fffbe0'; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { c.beginPath(); c.arc(x - 33 + i * 22, 101 + j * 18, 7, 0, 7); c.fill(); }
    }
    // ad boards
    const ads = [['BEATNIVO', '#ff5d8f'], ['FLOPKICK', '#ffd23f'], ['WOBBLE COLA', '#3f8cff'], ['BOING SPORTS', '#2fcf6f'], ['BEATNIVO', '#a86bff'], ['NO REFUNDS', '#ff9a3c']];
    for (let i = 0; i < 6; i++) {
      const x = i * (W / 6);
      c.fillStyle = ads[i][1]; c.fillRect(x, 578, W / 6, 34);
      c.fillStyle = '#ffffff'; c.font = '900 20px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ads[i][0], x + W / 12, 596);
    }
    c.fillStyle = '#2a9c45'; c.fillRect(0, 612, W, 28);
    for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#3dba56' : '#35ad4e'; c.fillRect(i * W / 16, GROUND, W / 16, H - GROUND); }
    c.fillStyle = '#ffffff'; c.fillRect(W / 2 - 2, GROUND, 4, H - GROUND); c.fillRect(0, GROUND, W, 3);
    c.strokeStyle = '#ffffffcc'; c.lineWidth = 3; c.beginPath(); c.ellipse(W / 2, GROUND + 40, 110, 26, 0, 0, 7); c.stroke();
  } else if (A.id === 'ice') {
    c.fillStyle = grad(c, 0, 560, ['#0b1a3a', '#1d3d6e', '#5aa7c9']); c.fillRect(0, 0, W, H);
    c.fillStyle = '#d6ecf7';
    [[0, 520, 180, 300, 360, 520], [260, 520, 470, 250, 700, 520], [600, 520, 850, 290, 1080, 520], [950, 520, 1150, 330, 1280, 520]].forEach((m) => { c.beginPath(); c.moveTo(m[0], m[1]); c.lineTo(m[2], m[3]); c.lineTo(m[4], m[5]); c.fill(); });
    c.fillStyle = '#ffffff';
    [[180, 300], [470, 250], [850, 290], [1150, 330]].forEach(([x, y]) => { c.beginPath(); c.moveTo(x, y); c.lineTo(x - 40, y + 50); c.lineTo(x - 10, y + 40); c.lineTo(x + 15, y + 55); c.lineTo(x + 42, y + 48); c.fill(); });
    for (let i = 0; i < 22; i++) { const x = i * 61 + 10, h = 60 + (i * 37) % 50; c.fillStyle = '#1f5a4c'; c.beginPath(); c.moveTo(x, 600 - h); c.lineTo(x - 18, 600); c.lineTo(x + 18, 600); c.fill(); }
    c.fillStyle = '#f2fbff'; c.fillRect(0, 590, W, 50);
    c.fillStyle = grad(c, GROUND, H, ['#bfe9fb', '#8fd2f0']); c.fillRect(0, GROUND, W, H - GROUND);
    c.strokeStyle = '#ffffffaa'; c.lineWidth = 2;
    for (let i = 0; i < 14; i++) { const x = rand(0, W); c.beginPath(); c.moveTo(x, GROUND + rand(10, 70)); c.lineTo(x + rand(40, 120), GROUND + rand(10, 70)); c.stroke(); }
    c.fillStyle = '#ff4f6d'; c.fillRect(W / 2 - 3, GROUND, 6, H - GROUND);
    c.strokeStyle = '#3f8cffaa'; c.lineWidth = 4; c.beginPath(); c.ellipse(W / 2, GROUND + 40, 110, 26, 0, 0, 7); c.stroke();
  } else if (A.id === 'beach') {
    c.fillStyle = grad(c, 0, 470, ['#2fb4ff', '#8fe0ff', '#fff2c4']); c.fillRect(0, 0, W, H);
    c.fillStyle = '#1aa3c8'; c.fillRect(0, 470, W, 110);
    c.fillStyle = grad(c, 560, H, ['#ffe3a1', '#f0c977']); c.fillRect(0, 560, W, H - 560);
    c.fillStyle = '#e2b866'; for (let i = 0; i < 260; i++) c.fillRect(rand(0, W), rand(570, H), 2, 2);
    // umbrella + towel
    c.fillStyle = '#ff5d8f'; c.fillRect(700, 600, 110, 22); c.fillStyle = '#fff'; for (let i = 0; i < 5; i++) c.fillRect(705 + i * 22, 600, 8, 22);
  } else if (A.id === 'indoor') {
    c.fillStyle = '#1b1533'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#2a2150'; c.fillRect(0, A.ceil, W, GROUND - A.ceil);
    for (let y = A.ceil + 10; y < GROUND; y += 40) for (let x = (y / 40 % 2) * 40; x < W; x += 80) { c.fillStyle = '#32285e'; c.fillRect(x, y, 76, 36); }
    // banners
    const bn = [['BEATNIVO', '#ff5d8f'], ['BOX ARENA', '#ffd23f'], ['FLOP HARDER', '#38e0d8']];
    bn.forEach(([t, col], i) => { const x = 250 + i * 300; c.fillStyle = col; c.fillRect(x, 250, 180, 50); c.fillStyle = '#1b1533'; c.font = '900 22px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x + 90, 276); });
    // ceiling
    c.fillStyle = '#3d3470'; c.fillRect(0, A.ceil - 26, W, 26);
    c.fillStyle = '#4b4188'; for (let x = 0; x < W; x += 64) c.fillRect(x, A.ceil - 26, 6, 26);
    // outside walls
    c.fillStyle = '#120e25'; c.fillRect(0, 0, A.L, H); c.fillRect(A.R, 0, W - A.R, H);
    c.fillStyle = '#ff5d8f'; c.fillRect(A.L - 6, A.ceil, 6, GROUND - A.ceil); c.fillRect(A.R, A.ceil, 6, GROUND - A.ceil);
    // floor
    c.fillStyle = '#d98d48'; c.fillRect(A.L, GROUND, A.R - A.L, H - GROUND);
    c.strokeStyle = '#b8732f'; c.lineWidth = 2; for (let y = GROUND + 14; y < H; y += 16) { c.beginPath(); c.moveTo(A.L, y); c.lineTo(A.R, y); c.stroke(); }
    c.fillStyle = '#fff'; c.fillRect(W / 2 - 2, GROUND, 4, H - GROUND); c.fillRect(A.L, GROUND, A.R - A.L, 3);
    c.fillStyle = '#120e25'; c.fillRect(0, GROUND, A.L, H); c.fillRect(A.R, GROUND, W - A.R, H);
  } else if (A.id === 'moon') {
    c.fillStyle = grad(c, 0, H, ['#02030a', '#0b1030', '#1a1f45']); c.fillRect(0, 0, W, H);
    // earth
    c.fillStyle = '#2f7de0'; c.beginPath(); c.arc(1010, 160, 62, 0, 7); c.fill();
    c.fillStyle = '#3fc66b'; c.beginPath(); c.ellipse(990, 140, 26, 18, 0.5, 0, 7); c.fill(); c.beginPath(); c.ellipse(1035, 185, 18, 12, -0.3, 0, 7); c.fill();
    c.fillStyle = '#ffffff88'; c.beginPath(); c.ellipse(1000, 120, 30, 6, 0.2, 0, 7); c.fill();
    c.fillStyle = '#00000055'; c.beginPath(); c.arc(1030, 170, 62, 0, 7); c.fill();
    // far hills
    c.fillStyle = '#6b7184'; c.beginPath(); c.moveTo(0, 590); for (let x = 0; x <= W; x += 40) c.lineTo(x, 560 + Math.sin(x * 0.012) * 22 + Math.sin(x * 0.031) * 10); c.lineTo(W, 640); c.lineTo(0, 640); c.fill();
    // lander
    c.fillStyle = '#d8d8d8'; c.fillRect(200, 520, 60, 40); c.fillStyle = '#e8b83a'; c.fillRect(196, 556, 68, 14);
    c.strokeStyle = '#bbb'; c.lineWidth = 4; c.beginPath(); c.moveTo(205, 568); c.lineTo(185, 600); c.moveTo(255, 568); c.lineTo(275, 600); c.stroke();
    c.fillStyle = '#9aa0b2'; c.fillRect(0, GROUND, W, H - GROUND);
    c.fillStyle = '#b4b9c8'; c.fillRect(0, GROUND, W, 4);
    for (let i = 0; i < 16; i++) { const x = rand(0, W), y = rand(GROUND + 12, H - 8), r = rand(8, 26); c.fillStyle = '#80869a'; c.beginPath(); c.ellipse(x, y, r, r * 0.35, 0, 0, 7); c.fill(); c.fillStyle = '#a8adbd'; c.beginPath(); c.ellipse(x, y - 2, r * 0.8, r * 0.22, 0, 0, 7); c.fill(); }
    c.fillStyle = '#fff'; c.fillRect(W / 2 - 2, GROUND, 4, H - GROUND);
  }
  // goal backs (net shadow)
  const cb = GROUND - A.goalH;
  c.fillStyle = '#00000030';
  c.fillRect(A.L, cb, A.depth, A.goalH); c.fillRect(A.R - A.depth, cb, A.depth, A.goalH);
  bgCache[A.id] = cv;
  return cv;
}

function drawAnimatedBg(A, t) {
  if (A.id === 'stadium' || A.id === 'beach') {
    for (const cl of clouds) {
      const x = ((cl.x + t * cl.v) % (W + 300)) - 150;
      g.fillStyle = '#ffffffd0';
      g.beginPath(); g.arc(x, cl.y, 30 * cl.s, 0, 7); g.arc(x + 32 * cl.s, cl.y - 12 * cl.s, 36 * cl.s, 0, 7); g.arc(x + 70 * cl.s, cl.y, 28 * cl.s, 0, 7); g.fill();
    }
  }
  if (A.id === 'stadium') {
    const ex = Math.min(1, state.excite);
    for (const p of crowd) {
      const amp = 3 + ex * 12;
      const y = p.y - Math.abs(Math.sin(t * p.f + p.ph)) * amp;
      g.fillStyle = p.c; g.fillRect(p.x - 6, y, 12, 14);
      g.fillStyle = p.s; g.beginPath(); g.arc(p.x, y - 5, 6, 0, 7); g.fill();
      if (ex > 0.2) { g.strokeStyle = p.s; g.lineWidth = 3; g.beginPath(); g.moveTo(p.x - 5, y + 2); g.lineTo(p.x - 10, y - 10 - ex * 3); g.moveTo(p.x + 5, y + 2); g.lineTo(p.x + 10, y - 10 - ex * 3); g.stroke(); }
    }
    // light glow
    for (const x of [120, W - 120]) { g.fillStyle = `rgba(255,250,210,${0.25 + 0.08 * Math.sin(t * 3 + x)})`; g.beginPath(); g.arc(x, 110, 60, 0, 7); g.fill(); }
  } else if (A.id === 'ice') {
    for (let i = 0; i < 3; i++) {
      g.fillStyle = ['rgba(80,255,180,0.13)', 'rgba(120,160,255,0.12)', 'rgba(200,120,255,0.1)'][i];
      g.beginPath(); g.moveTo(0, 120 + i * 40);
      for (let x = 0; x <= W; x += 40) g.lineTo(x, 120 + i * 40 + Math.sin(x * 0.006 + t * 0.6 + i) * 40);
      for (let x = W; x >= 0; x -= 40) g.lineTo(x, 190 + i * 40 + Math.sin(x * 0.007 + t * 0.5 + i * 2) * 40);
      g.fill();
    }
    g.fillStyle = '#ffffff';
    for (const s of snow) { const y = (s.y + t * s.v) % H, x = s.x + Math.sin(t + s.ph) * 20; g.globalAlpha = 0.8; g.beginPath(); g.arc(x, y, s.s, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  } else if (A.id === 'beach') {
    g.save(); g.translate(170, 110); g.rotate(t * 0.2);
    g.fillStyle = '#ffe36aaa'; for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.fillRect(52, -4, 34, 8); }
    g.restore();
    g.fillStyle = '#ffe14f'; g.beginPath(); g.arc(170, 110, 48, 0, 7); g.fill();
    for (let i = 0; i < 3; i++) {
      g.fillStyle = ['#38c3e6', '#5fd2ef', '#ffffffcc'][i];
      g.beginPath(); g.moveTo(0, 580);
      for (let x = 0; x <= W; x += 20) g.lineTo(x, 500 + i * 26 + Math.sin(x * 0.02 + t * (1.4 + i * 0.4) + i) * (6 - i));
      g.lineTo(W, 580); g.fill();
    }
    g.fillStyle = '#ffe3a1'; g.fillRect(0, 566, W, 14);
    // palm
    const sway = Math.sin(t * 1.3) * 0.08;
    g.save(); g.translate(1010, 640);
    g.strokeStyle = '#8b5a2b'; g.lineWidth = 16; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(-20, -110, 10, -230); g.stroke();
    g.translate(10, -230); g.rotate(sway);
    g.fillStyle = '#2f9e44';
    for (let i = 0; i < 6; i++) { g.save(); g.rotate(-2.6 + i * 0.95); g.beginPath(); g.ellipse(55, 0, 60, 14, 0.25, 0, 7); g.fill(); g.restore(); }
    g.fillStyle = '#6b3f1f'; g.beginPath(); g.arc(-6, 10, 9, 0, 7); g.arc(8, 12, 9, 0, 7); g.fill();
    g.restore();
  } else if (A.id === 'indoor') {
    for (let i = 0; i < 6; i++) {
      const x = A.L + 90 + i * ((A.R - A.L - 180) / 5);
      const fl = 0.16 + 0.05 * Math.sin(t * 9 + i * 2) + (Math.sin(t * 23 + i) > 0.97 ? -0.1 : 0) + Math.min(0.2, state.excite * 0.1);
      g.fillStyle = `rgba(255,240,190,${fl})`; g.beginPath(); g.moveTo(x - 14, A.ceil); g.lineTo(x + 14, A.ceil); g.lineTo(x + 110, GROUND); g.lineTo(x - 110, GROUND); g.fill();
      g.fillStyle = '#fff6d0'; g.fillRect(x - 18, A.ceil - 4, 36, 8);
    }
    if (state.excite > 0) { g.fillStyle = `hsla(${(t * 300) % 360},90%,60%,${Math.min(0.18, state.excite * 0.06)})`; g.fillRect(A.L, A.ceil, A.R - A.L, GROUND - A.ceil); }
  } else if (A.id === 'moon') {
    for (const s of stars) { g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + s.ph); g.fillStyle = '#fff'; g.fillRect(s.x, s.y, s.s, s.s); }
    g.globalAlpha = 1;
    const sx = ((t * 120) % (W + 600)) - 300;
    g.strokeStyle = '#ffffff99'; g.lineWidth = 2; g.beginPath(); g.moveTo(sx, 60 + sx * 0.08); g.lineTo(sx - 60, 60 + (sx - 60) * 0.08); g.stroke();
    // flag
    g.fillStyle = '#ccc'; g.fillRect(1100, 540, 4, 100);
    g.fillStyle = '#ff5d8f'; g.beginPath(); g.moveTo(1104, 542); for (let i = 0; i <= 10; i++) g.lineTo(1104 + i * 5, 542 + Math.sin(t * 2 + i * 0.6) * 3); g.lineTo(1154, 572); for (let i = 10; i >= 0; i--) g.lineTo(1104 + i * 5, 572 + Math.sin(t * 2 + i * 0.6) * 3); g.fill();
  }
  if (state.wind) {
    g.strokeStyle = '#ffffff55'; g.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const sp = Math.abs(state.wind) * 1.6, dir = Math.sign(state.wind);
      let x = ((i * 173 + t * sp) % (W + 200)) - 100; if (dir < 0) x = W - x;
      const y = 120 + (i * 97) % 480;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - dir * 60, y); g.stroke();
    }
  }
}

/* ---------------- rendering: goals, characters, ball ---------------- */
function drawGoal(A, side) {
  const cb = GROUND - A.goalH;
  const back = side < 0 ? A.L : A.R, front = side < 0 ? A.L + A.depth : A.R - A.depth;
  g.save();
  g.strokeStyle = '#ffffff66'; g.lineWidth = 1.5;
  const x0 = Math.min(back, front), x1 = Math.max(back, front);
  for (let x = x0; x <= x1; x += 13) { g.beginPath(); g.moveTo(x, cb); g.lineTo(x + (side < 0 ? -1 : 1) * 4, GROUND); g.stroke(); }
  for (let y = cb; y <= GROUND; y += 13) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); }
  g.lineCap = 'round';
  g.strokeStyle = '#00000044'; g.lineWidth = 12; g.beginPath(); g.moveTo(back, cb - 16 + 3); g.lineTo(front + (side < 0 ? 6 : -6), cb + 3); g.lineTo(front + (side < 0 ? 6 : -6), GROUND); g.stroke();
  g.strokeStyle = A.post; g.lineWidth = 11; g.beginPath(); g.moveTo(back, cb - 16); g.lineTo(front + (side < 0 ? 6 : -6), cb); g.lineTo(front + (side < 0 ? 6 : -6), GROUND); g.stroke();
  g.restore();
}

function drawBall(b) {
  if (b.fire > 0 || Math.hypot(b.vx, b.vy) > 900) {
    for (let i = 0; i < b.trail.length; i++) {
      const [x, y] = b.trail[i], k = i / b.trail.length;
      g.fillStyle = b.fire > 0 ? `rgba(255,${120 + k * 100 | 0},40,${k * 0.5})` : `rgba(255,255,255,${k * 0.25})`;
      g.beginPath(); g.arc(x, y, b.r * (0.4 + k * 0.6), 0, 7); g.fill();
    }
  }
  g.save(); g.translate(b.x, b.y);
  g.fillStyle = '#00000030'; g.beginPath(); g.ellipse(4, 5, b.r, b.r, 0, 0, 7); g.fill();
  g.rotate(b.a);
  if (b.beach) {
    const cols = ['#ff4f6d', '#ffffff', '#3f8cff', '#ffd23f', '#ffffff', '#2fcf6f'];
    for (let i = 0; i < 6; i++) { g.fillStyle = cols[i]; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, b.r, i * Math.PI / 3, (i + 1) * Math.PI / 3); g.fill(); }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, b.r * 0.22, 0, 7); g.fill();
  } else {
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, b.r, 0, 7); g.fill();
    g.fillStyle = '#1b1f2e';
    const pent = (x, y, r) => { g.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill(); };
    pent(0, 0, b.r * 0.34);
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 5 + Math.PI / 5; pent(Math.cos(a) * b.r * 0.86, Math.sin(a) * b.r * 0.86, b.r * 0.26); }
  }
  g.strokeStyle = '#1b1f2e'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, b.r, 0, 7); g.stroke();
  g.fillStyle = '#ffffff66'; g.beginPath(); g.arc(-b.r * 0.35, -b.r * 0.35, b.r * 0.25, 0, 7); g.fill();
  g.restore();
}

function line(x1, y1, x2, y2, w, col) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }

function drawChar(c, t) {
  const T = c.team, d = c.dir, col = T.col, ty = c.type;
  const ball = state.balls[0];
  const air = c.gT <= 0;
  // shadow
  g.fillStyle = '#00000028'; const sh = clamp(1 - (GROUND - c.y) / 500, 0.2, 1);
  g.beginPath(); g.ellipse(c.x, GROUND + 4, 34 * sh, 7 * sh, 0, 0, 7); g.fill();
  g.save(); g.translate(c.x, c.y); g.rotate(c.a);
  g.lineCap = 'round'; g.lineJoin = 'round';
  const hip = c.hip, f = c.foot, tor = c.torso, hd = c.head;
  // back leg (decorative)
  const bx = hip.x - d * 7, by = c.footRest.y;
  line(hip.x - d * 4, hip.y, bx, by - 4, 9, col.d);
  g.fillStyle = '#222'; g.beginPath(); g.ellipse(bx + d * 4, by + 4, 12, 7, 0, 0, 7); g.fill();
  // back arm
  const sw = Math.sin(t * 10 + c.arm) * 0.5 + c.w * 0.06;
  const shx = tor.ox, shy = tor.oy - 12;
  const arm = (ang, front) => {
    const ex = shx + Math.sin(ang) * 18, ey = shy + Math.cos(ang) * 18;
    const hx = ex + Math.sin(ang * 1.4 + 0.3) * 16, hy = ey + Math.cos(ang * 1.4 + 0.3) * 16;
    line(shx, shy, ex, ey, 8, front ? col.c : col.d); line(ex, ey, hx, hy, 7, ty.skin);
    g.fillStyle = ty.skin; g.beginPath(); g.arc(hx, hy, 5.5, 0, 7); g.fill();
  };
  arm(air ? Math.PI * 0.85 + sw : -d * 0.5 + sw, false);
  // torso
  g.fillStyle = col.c; rr(0, g, tor.ox - 19, tor.oy - 21, 38, 42, 13); g.fill();
  g.fillStyle = col.d; g.fillRect(tor.ox - 19, tor.oy + 10, 38, 9);
  g.fillStyle = '#ffffffdd'; g.font = '900 17px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(T.i * 2 + c.k + (T.i ? 8 : 7)), tor.ox, tor.oy - 3);
  // kicking leg
  line(hip.x, hip.y, f.ox, f.oy, 10, col.d);
  g.save(); g.translate(f.ox, f.oy); g.rotate(Math.atan2(f.oy - hip.y, f.ox - hip.x) - Math.PI / 2);
  g.fillStyle = '#1f1f2a'; g.beginPath(); g.ellipse(d * 5, 4, 14, 8, 0, 0, 7); g.fill();
  g.fillStyle = '#fff'; g.fillRect(-4, -4, 8, 3);
  g.restore();
  // head
  const R = c.hr, hx = hd.ox, hy = hd.oy;
  drawHead(c, ty, hx, hy, R, d, air, t);
  // front arm
  arm(air ? -Math.PI * 0.8 - sw : d * 0.6 - sw, true);
  g.restore();
  if (c.dizzy > 0) {
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + i * 2.1;
      const hxw = c.head.wx + Math.cos(a) * R * 0.9, hyw = c.head.wy - R * 0.9 + Math.sin(a) * R * 0.25;
      g.fillStyle = '#ffd23f'; star(hxw, hyw, 6);
    }
  }
}
function star(x, y, r) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr2 = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } g.fill(); }

function drawHead(c, ty, hx, hy, R, d, air, t) {
  const st = ty.style;
  // behind-head hair
  if (st === 'afro') { g.fillStyle = '#2b1a10'; for (let i = 0; i < 9; i++) { const a = -Math.PI + i * Math.PI / 8; g.beginPath(); g.arc(hx + Math.cos(a) * R * 0.95, hy - R * 0.15 + Math.sin(a) * R * 0.95, R * 0.5, 0, 7); g.fill(); } }
  if (st === 'granny') { g.fillStyle = '#d8d8e0'; g.beginPath(); g.arc(hx - d * R * 0.55, hy - R * 0.95, R * 0.42, 0, 7); g.fill(); g.beginPath(); g.arc(hx, hy - R * 0.2, R * 1.04, Math.PI, 0); g.fill(); }
  // face
  g.fillStyle = ty.skin;
  if (st === 'robot') { rr(0, g, hx - R, hy - R, R * 2, R * 2, R * 0.35); g.fill(); g.strokeStyle = '#7d8a9c'; g.lineWidth = 3; g.stroke(); }
  else { g.beginPath(); g.arc(hx, hy, R, 0, 7); g.fill(); g.strokeStyle = '#00000022'; g.lineWidth = 2; g.stroke(); }
  // eyes look at the ball (in local space)
  let lx = d, ly = 0;
  const ball = state.balls[0];
  if (ball) {
    const dx = ball.x - c.head.wx, dy = ball.y - c.head.wy, cs = Math.cos(-c.a), sn = Math.sin(-c.a);
    lx = dx * cs - dy * sn; ly = dx * sn + dy * cs; const l = Math.hypot(lx, ly) || 1; lx /= l; ly /= l;
  }
  const ex = hx + d * R * 0.3, ey = hy - R * 0.12, es = R * 0.2;
  const blink = Math.sin(t * 1.3 + c.blink * 3) > 0.985;
  const eyes = [[ex - d * R * 0.34, ey], [ex + d * R * 0.22, ey]];
  if (c.dizzy > 0) {
    g.strokeStyle = '#222'; g.lineWidth = 3;
    for (const [x, y] of eyes) { line(x - es * 0.8, y - es * 0.8, x + es * 0.8, y + es * 0.8, 3, '#222'); line(x + es * 0.8, y - es * 0.8, x - es * 0.8, y + es * 0.8, 3, '#222'); }
  } else if (st === 'robot') {
    g.fillStyle = '#1b1f2e'; rr(0, g, hx - R * 0.75, ey - es, R * 1.5, es * 2, es); g.fill();
    g.fillStyle = '#38e0d8'; g.beginPath(); g.arc(hx + lx * R * 0.45, ey + ly * es * 0.4, es * 0.75, 0, 7); g.fill();
  } else if (st === 'alien') {
    for (const [x, y] of eyes) { g.fillStyle = '#111'; g.beginPath(); g.ellipse(x, y, es * 1.25, es * 1.6, d * 0.4, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + lx * es * 0.5 - 2, y + ly * es * 0.5 - 3, es * 0.35, 0, 7); g.fill(); }
  } else {
    for (const [x, y] of eyes) {
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x, y, es * 1.05, blink ? 1.5 : es * 1.25, 0, 0, 7); g.fill();
      if (!blink) { g.fillStyle = '#1b1f2e'; g.beginPath(); g.arc(x + lx * es * 0.45, y + ly * es * 0.55, es * 0.55, 0, 7); g.fill(); }
    }
    if (st === 'granny') { g.strokeStyle = '#5a4630'; g.lineWidth = 2; for (const [x, y] of eyes) { g.beginPath(); g.arc(x, y, es * 1.45, 0, 7); g.stroke(); } }
    if (st === 'afro') { g.fillStyle = '#ff5d8fcc'; for (const [x, y] of eyes) { rr(0, g, x - es * 1.4, y - es * 0.9, es * 2.8, es * 1.8, 4); g.fill(); } line(eyes[0][0], ey, eyes[1][0], ey, 2, '#ff5d8f'); }
  }
  // mouth
  const mx = hx + d * R * 0.22, my = hy + R * 0.45;
  g.fillStyle = '#5a1f1f';
  if (air || c.dizzy > 0) { g.beginPath(); g.ellipse(mx, my, R * 0.16, R * 0.22 + Math.sin(t * 20) * 1.5, 0, 0, 7); g.fill(); }
  else { g.strokeStyle = '#5a1f1f'; g.lineWidth = 3; g.beginPath(); g.arc(mx, my - R * 0.12, R * 0.24, 0.3, Math.PI - 0.3); g.stroke(); }
  // accessories
  if (st === 'bald') {
    g.fillStyle = '#3b2414'; g.beginPath(); g.ellipse(mx - d * 2, my - R * 0.2, R * 0.42, R * 0.13, 0, 0, 7); g.fill();
    g.fillStyle = '#ffffff55'; g.beginPath(); g.ellipse(hx - d * R * 0.2, hy - R * 0.6, R * 0.3, R * 0.14, -0.3 * d, 0, 7); g.fill();
  } else if (st === 'viking') {
    g.fillStyle = '#9aa4b5'; g.beginPath(); g.arc(hx, hy - R * 0.15, R * 1.04, Math.PI, 0); g.fill(); g.fillRect(hx - R * 1.04, hy - R * 0.2, R * 2.08, R * 0.2);
    g.fillStyle = '#fff6dc';
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(hx + s * R * 0.8, hy - R * 0.55); g.quadraticCurveTo(hx + s * R * 1.6, hy - R * 0.8, hx + s * R * 1.35, hy - R * 1.6); g.quadraticCurveTo(hx + s * R * 1.2, hy - R, hx + s * R * 0.55, hy - R * 0.85); g.fill(); }
    g.fillStyle = '#d98d48'; g.beginPath(); g.ellipse(mx, my + R * 0.25, R * 0.55, R * 0.35, 0, 0, Math.PI); g.fill();
  } else if (st === 'robot') {
    line(hx, hy - R, hx, hy - R * 1.5, 3, '#7d8a9c');
    g.fillStyle = Math.sin(t * 6) > 0 ? '#ff4f6d' : '#5a1f1f'; g.beginPath(); g.arc(hx, hy - R * 1.55, 5, 0, 7); g.fill();
  } else if (st === 'alien') {
    for (const s of [-1, 1]) { const ax = hx + s * R * 0.45, ay = hy - R * 1.45 + Math.sin(t * 5 + s) * 3; line(hx + s * R * 0.3, hy - R * 0.85, ax, ay, 3, ty.skin); g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(ax, ay, 5, 0, 7); g.fill(); }
  } else if (st === 'chef') {
    g.fillStyle = '#ffffff'; g.fillRect(hx - R * 0.7, hy - R * 1.25, R * 1.4, R * 0.55);
    g.beginPath(); g.arc(hx - R * 0.45, hy - R * 1.35, R * 0.42, 0, 7); g.arc(hx + R * 0.45, hy - R * 1.35, R * 0.42, 0, 7); g.arc(hx, hy - R * 1.6, R * 0.5, 0, 7); g.fill();
    g.strokeStyle = '#3b2414'; g.lineWidth = 3; g.beginPath(); g.moveTo(mx - R * 0.4, my - R * 0.22); g.quadraticCurveTo(mx, my - R * 0.05, mx + R * 0.4, my - R * 0.22); g.stroke();
  } else if (st === 'punk') {
    g.fillStyle = '#ff2fa8';
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.32, bx2 = hx + Math.cos(a) * R * 0.9, by2 = hy + Math.sin(a) * R * 0.9; g.beginPath(); g.moveTo(bx2 - 6, by2 + 4); g.lineTo(hx + Math.cos(a) * R * 1.65, hy + Math.sin(a) * R * 1.65 + Math.sin(t * 8 + i) * 2); g.lineTo(bx2 + 6, by2 + 4); g.fill(); }
  }
}

/* ---------------- rendering: HUD & overlays ---------------- */
function outlined(text, x, y, size, fill, stroke, align) {
  g.font = `900 ${size}px system-ui,-apple-system,"Segoe UI",sans-serif`; g.textAlign = align || 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.strokeStyle = stroke || '#0f1a33'; g.lineWidth = Math.max(4, size * 0.16); g.strokeText(text, x, y);
  g.fillStyle = fill; g.fillText(text, x, y);
}
function drawHUD() {
  if (CLEAN && state.mode === 'demo') return;
  const [a, b] = state.teams;
  const cx = W / 2, y = 14;
  g.fillStyle = '#0f1a33dd'; rr(0, g, cx - 190, y, 380, 54, 14); g.fill();
  g.fillStyle = a.col.c; rr(0, g, cx - 184, y + 6, 70, 42, 10); g.fill();
  g.fillStyle = b.col.c; rr(0, g, cx + 114, y + 6, 70, 42, 10); g.fill();
  outlined(a.label, cx - 149, y + 27, 20, '#fff');
  outlined(b.label, cx + 149, y + 27, 20, '#fff');
  outlined(String(state.score[0]), cx - 60, y + 28, 38, '#fff');
  outlined(String(state.score[1]), cx + 60, y + 28, 38, '#fff');
  outlined('–', cx, y + 26, 26, '#8fa3d9');
  g.fillStyle = '#0f1a33bb'; rr(0, g, cx - 150, y + 58, 300, 24, 10); g.fill();
  g.font = '800 13px system-ui,sans-serif'; g.fillStyle = '#cfd8ee'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(`${state.arena.name.toUpperCase()}  ·  ${state.mod.name.toUpperCase()}  ·  FIRST TO ${state.target}`, cx, y + 70);
}
function drawBanner() {
  const t = state.banner ? state.banner.t : 9;
  if (state.phase === 'intro') {
    const k = Math.min(1, t * 4), s = 0.6 + 0.4 * (1 - Math.pow(1 - k, 3));
    g.save(); g.translate(W / 2, 260); g.scale(s, s); g.rotate(-0.03);
    outlined(state.round === 1 ? 'KICK OFF!' : `ROUND ${state.round}`, 0, 0, 76, '#ffd23f');
    outlined(state.arena.name, 0, 70, 38, '#fff');
    if (state.mod.id !== 'none' || state.round > 1) { outlined(state.mod.name, 0, 122, 30, '#ff6fd0'); outlined(state.mod.sub, 0, 158, 20, '#e8eeff'); }
    g.restore();
    if (state.round === 1 && state.mode !== 'demo') {
      const [a, b] = state.teams;
      outlined(`${a.types[0].name} & ${a.types[1].name}`, 60, GROUND - 190, 20, a.col.c, '#0f1a33', 'left');
      outlined(`${b.types[0].name} & ${b.types[1].name}`, W - 60, GROUND - 190, 20, b.col.c, '#0f1a33', 'right');
    }
  }
  if (state.phase === 'goal') {
    const k = 2.6 - state.phaseT, T = state.teams[state.scorer];
    const s = Math.min(1, k * 3) * (1 + Math.sin(k * 10) * 0.04);
    g.save(); g.translate(W / 2, 250); g.scale(s, s); g.rotate(Math.sin(k * 6) * 0.05);
    outlined(state.goalText, 0, 0, 112, T.col.c, '#fff');
    outlined(state.goalSub, 0, 86, 30, '#fff');
    g.restore();
  }
  if (state.phase === 'over') {
    const T = state.teams[state.winner];
    outlined(state.mode === 'cpu' ? (state.winner === 0 ? 'YOU WIN!' : 'CPU WINS!') : `${T.label} WINS!`, W / 2, 230, 96, T.col.c, '#fff');
  }
}
function drawReplayOverlay(t) {
  g.fillStyle = '#000000aa'; g.fillRect(0, 0, W, 56); g.fillRect(0, H - 56, W, 56);
  if (Math.sin(t * 6) > 0) { g.fillStyle = '#ff2f4f'; g.beginPath(); g.arc(46, 28, 10, 0, 7); g.fill(); }
  outlined('REPLAY', 66, 28, 28, '#fff', '#000', 'left');
  outlined(state.goalText, W - 30, 28, 28, state.teams[state.scorer].col.c, '#000', 'right');
  g.font = '700 15px system-ui,sans-serif'; g.fillStyle = '#cfd8ee'; g.textAlign = 'center';
  g.fillText(BN.touch ? 'Tap to skip' : 'Press W or ↑ to skip', W / 2, H - 28);
}

function render() {
  const t = state.t, A = state.arena;
  g.save();
  if (state.shake > 0.3) g.translate(rand(-state.shake, state.shake), rand(-state.shake, state.shake));
  g.drawImage(prerender(A), 0, 0, W, H);
  drawAnimatedBg(A, t);
  for (const c of state.chars) drawChar(c, t);
  for (const b of state.balls) drawBall(b);
  drawGoal(A, -1); drawGoal(A, 1);
  for (const p of state.particles) {
    g.globalAlpha = clamp(p.life / p.max * 1.5, 0, 1); g.fillStyle = p.color;
    if (p.kind === 'conf') { g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); g.restore(); }
    else { g.beginPath(); g.arc(p.x, p.y, p.size, 0, 7); g.fill(); }
  }
  g.globalAlpha = 1;
  for (const p of state.pops) {
    const k = p.t, s = k < 0.15 ? 0.5 + k / 0.15 * 0.7 : 1.2 - Math.min(0.2, (k - 0.15));
    g.save(); g.globalAlpha = clamp((1.1 - k) * 3, 0, 1); g.translate(p.x, p.y - k * 40); g.rotate(p.rot); g.scale(s, s);
    outlined(p.text, 0, 0, p.size, p.color); g.restore();
  }
  g.restore();
  if (state.flash > 0) { g.fillStyle = `rgba(255,255,255,${state.flash * 0.5})`; g.fillRect(0, 0, W, H); }
  if (state.phase === 'replay') drawReplayOverlay(t);
  else if (state.phase === 'warm') drawWarm();
  else { drawHUD(); drawBanner(); }
}

/* ---------------- input ---------------- */
function press(i, src) {
  sfx.ctx();
  if (state.paused || state.mode === 'demo') return;
  if (state.phase === 'replay') { state.replayI = state.replayEnd; return; }
  let T = state.teams[i];
  if (state.mode === 'cpu') T = state.teams[0];
  if (T.cpu) return;
  teamPress(T);
}
window.addEventListener('keydown', (e) => {
  const k = e.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  if (k === 'Escape' || k === 'KeyP') { togglePause(); return; }
  if (!$('menu').hidden || !$('result').hidden || !$('pause').hidden) return;
  if (k === 'Enter' && state.phase === 'warm') { endWarm(); return; }
  if (k === 'KeyW') press(0);
  else if (k === 'ArrowUp' || k === 'Numpad8') press(state.mode === 'cpu' ? 0 : 1);
  else if (k === 'Space' && state.mode === 'cpu') press(0);
});
function setupTouch() {
  [['t1', 0], ['t2', 1]].forEach(([id, i]) => {
    const b = $(id);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); press(i); });
    const up = () => b.classList.remove('on');
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}

/* ---------------- screens ---------------- */
function seg(id, key, conv) {
  const el = $(id);
  el.querySelectorAll('button').forEach((b) => {
    b.classList.toggle('on', String(save[key]) === b.dataset.v);
    b.onclick = () => { save[key] = conv ? conv(b.dataset.v) : b.dataset.v; persist(); refreshMenu(); };
  });
}
function refreshMenu() {
  seg('modeSeg', 'mode'); seg('goalSeg', 'goals', Number);
  $('p2Label').innerHTML = save.mode === 'cpu' ? 'CPU<small>plays the other team</small>' : 'Player 2<small>jump + kick</small>';
  $('p2Keys').querySelector('kbd').textContent = save.mode === 'cpu' ? '🤖' : '↑';
  $('record').textContent = save.played ? `Matches played: ${save.played}${save.cpuWins ? ` · Wins vs CPU: ${save.cpuWins}` : ''}` : '';
}
function showMenu() {
  state.paused = false;
  $('menu').hidden = false; $('pause').hidden = true; $('result').hidden = true; $('topbar').hidden = true; $('touch').hidden = true;
  refreshMenu();
  newMatch('demo');
  BN.focus($('playBtn'));
}
function play() {
  $('menu').hidden = true; $('result').hidden = true; $('pause').hidden = true;
  $('topbar').hidden = CLEAN;
  $('touch').hidden = !BN.touch || CLEAN;
  $('t2').style.visibility = save.mode === 'cpu' ? 'hidden' : '';
  newMatch(save.mode);
  sfx.ctx();
  canvas.focus();
}
function togglePause(force) {
  if (state.mode === 'demo' || state.phase === 'over' || !$('result').hidden) return;
  state.paused = force == null ? !state.paused : force;
  $('pause').hidden = !state.paused;
  if (state.paused) { BN.gameplayStop(); BN.focus($('resumeBtn')); } else { BN.gameplayStart(); canvas.focus(); }
}
function showResult(w) {
  if (state.mode === 'demo') return;
  const T = state.teams[w], L = state.teams[1 - w];
  $('resultTitle').textContent = state.mode === 'cpu' ? (w === 0 ? 'You win!' : 'The CPU wins') : `Player ${w + 1} wins!`;
  $('resultTitle').style.color = T.col.c;
  $('resultText').textContent = `${T.types[0].name} and ${T.types[1].name} take it ${state.score[w]}–${state.score[1 - w]}. ${pick(['Nobody knows how.', 'The fans are still confused.', 'Tactics: none. Result: glory.', 'A masterclass in flopping.'])}`;
  const s = (i) => state.teams[i].stats;
  $('resultStats').innerHTML = `<div>KICKS<strong>${s(0).kicks}–${s(1).kicks}</strong></div><div>FACEPLANTS<strong>${s(0).faceplants}–${s(1).faceplants}</strong></div><div>HARDEST SHOT<strong>${Math.max(s(0).hardest, s(1).hardest)} km/h</strong></div>`;
  $('result').hidden = false; $('touch').hidden = true;
  BN.focus($('againBtn'));
}
function updateMuteBtn() { $('muteBtn').textContent = save.mute ? '✕' : '♪'; $('muteBtn').setAttribute('aria-label', save.mute ? 'Sound off' : 'Sound on'); }

/* ---------------- loop ---------------- */
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  if (!state.paused && !BN.paused) update(dt);
  render();
}

BN.ready(() => {
  loadSave();
  setupTouch();
  updateMuteBtn();
  $('playBtn').onclick = play;
  $('warmBtn').onclick = () => { forceWarm = true; play(); };
  $('resumeBtn').onclick = () => togglePause(false);
  $('restartBtn').onclick = () => { $('pause').hidden = true; play(); };
  $('quitBtn').onclick = () => { BN.gameplayStop(); showMenu(); };
  $('againBtn').onclick = play;
  $('menuBtn').onclick = showMenu;
  $('pauseBtn').onclick = (e) => { e.currentTarget.blur(); togglePause(); };
  $('muteBtn').onclick = (e) => { e.currentTarget.blur(); save.mute = !save.mute; persist(); updateMuteBtn(); };
  BN.onPause((p) => { if (p && state.mode !== 'demo' && state.phase !== 'over' && !state.paused) togglePause(true); });
  if (AUTOPLAY) { $('menu').hidden = true; newMatch('demo'); }
  else showMenu();
  requestAnimationFrame(frame);
  BN.loaded();
});
})();
