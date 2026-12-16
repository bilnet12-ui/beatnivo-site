/* Bolt Bunker – a two-player base defence game for Beatnivo (original code and art, MIT).
   1. Setup  2. Data  3. State  4. Input  5. Flow field  6. Simulation  7. Rendering  8. UI / loop */
'use strict';

/* ===================== 1. SETUP ===================== */
const $ = id => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
const QS = new URLSearchParams(location.search);
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
const T = 40;                         // tile size in world units
let DPR = 1, CW = 0, CH = 0;          // canvas size in device pixels
let VS = 1, VX = 0, VY = 0;           // world -> screen: sx = VX + x*VS
let GW = 28, GH = 16;                 // grid size
let touchMode = false;
let muted = false, paused = false;
const HUD_H = 58;

/* ===================== 2. DATA ===================== */
const COLORS = ['#4fe3ff', '#ff9d3f'];
const BUILD = {
  wall:   {name: 'Wall',        emo: '🧱', cost: 10,  hp: 140, block: true,  unlock: 1},
  turret: {name: 'Turret',      emo: '🔫', cost: 45,  hp: 90,  block: true,  unlock: 1},
  spikes: {name: 'Spike trap',  emo: '📌', cost: 25,  hp: 0,   block: false, unlock: 1},
  bomb:   {name: 'Boom barrel', emo: '🛢️', cost: 20,  hp: 0,   block: false, unlock: 2},
  medic:  {name: 'Medic post',  emo: '➕', cost: 70,  hp: 80,  block: true,  unlock: 3},
  tesla:  {name: 'Tesla coil',  emo: '⚡', cost: 110, hp: 110, block: true,  unlock: 5},
  mortar: {name: 'Mortar',      emo: '💣', cost: 160, hp: 120, block: true,  unlock: 8}
};
const BUILD_ORDER = ['wall', 'turret', 'spikes', 'bomb', 'medic', 'tesla', 'mortar'];
const upCost = (type, lvl) => Math.round(BUILD[type].cost * (lvl + 1) * 0.9);

const WEAPONS = {
  pea:     {name: 'Pea Blaster', emo: '🔵', cost: 0,   dmg: 10, rate: .26, spd: 560, n: 1, spread: .06, range: 300, pierce: 0, splash: 0, col: '#bff6ff'},
  scatter: {name: 'Scatter Gun', emo: '🌟', cost: 160, dmg: 8,  rate: .55, spd: 520, n: 6, spread: .55, range: 220, pierce: 0, splash: 0, col: '#fff0a0'},
  buzz:    {name: 'Buzz SMG',    emo: '🐝', cost: 280, dmg: 7,  rate: .085,spd: 620, n: 1, spread: .16, range: 280, pierce: 0, splash: 0, col: '#ffe14f'},
  rail:    {name: 'Rail Lance',  emo: '⚡', cost: 450, dmg: 46, rate: .75, spd: 1200,n: 1, spread: 0,   range: 460, pierce: 6, splash: 0, col: '#d58cff'},
  rocket:  {name: 'Pop Rocket',  emo: '🚀', cost: 700, dmg: 34, rate: .8,  spd: 380, n: 1, spread: .04, range: 380, pierce: 0, splash: 80, col: '#ff7a4f'}
};
const WEAPON_ORDER = ['pea', 'scatter', 'buzz', 'rail', 'rocket'];

const ENEMY = {
  gloop:  {hp: 26,  spd: 52,  dmg: 8,  coin: 3,  r: 13, col: '#8fc46a', shirt: ['#5a6fa8', '#a8584e', '#6a8c4a', '#8a6aa8'], xp: 2},
  zip:    {hp: 12,  spd: 112, dmg: 5,  coin: 2,  r: 10, col: '#c3d98a', shirt: ['#d94f8a', '#e0e0e0'], xp: 2},
  brute:  {hp: 150, spd: 34,  dmg: 26, coin: 12, r: 20, col: '#7aa860', shirt: ['#5b3f8f'], xp: 8},
  spitter:{hp: 38,  spd: 44,  dmg: 9,  coin: 6,  r: 13, col: '#b5d84a', shirt: ['#c9a43a'], xp: 4},
  gold:   {hp: 70,  spd: 82,  dmg: 4,  coin: 45, r: 12, col: '#ffd84f', shirt: ['#b8860b'], xp: 15},
  boss:   {hp: 1300,spd: 28,  dmg: 50, coin: 160,r: 38, col: '#6f9a55', shirt: ['#8f2335'], xp: 80}
};

const PERKS = [
  {id: 'dmg',    emo: '💥', name: 'Heavy Bolts',   txt: v => '+' + v + '% damage',            v: [20, 35]},
  {id: 'rate',   emo: '⏩', name: 'Quick Trigger', txt: v => '+' + v + '% fire rate',         v: [15, 28]},
  {id: 'multi',  emo: '🔱', name: 'Double Tap',    txt: () => '+1 extra bullet',              v: [1, 1], max: 3},
  {id: 'crit',   emo: '🎯', name: 'Lucky Shots',   txt: v => '+' + v + '% critical hits',     v: [12, 22]},
  {id: 'pierce', emo: '🗡️', name: 'Drill Tips',    txt: () => 'Bullets go through +1',        v: [1, 1], max: 4},
  {id: 'boom',   emo: '🎆', name: 'Firecracker',   txt: () => 'Bullets explode a little',     v: [1, 1], max: 1},
  {id: 'vamp',   emo: '🩸', name: 'Leech',         txt: v => 'Heal ' + v + ' per kill',       v: [1, 2]},
  {id: 'speed',  emo: '👟', name: 'Zoomies',       txt: v => '+' + v + '% move speed',        v: [12, 20]},
  {id: 'hp',     emo: '❤️', name: 'Thick Plating', txt: v => '+' + v + ' max health',         v: [30, 50]},
  {id: 'magnet', emo: '🧲', name: 'Bolt Magnet',   txt: v => '+' + v + '% pickup range',      v: [50, 90]},
  {id: 'greed',  emo: '🤑', name: 'Greedy Team',   txt: v => '+' + v + '% bolts for both',    v: [15, 25]},
  {id: 'turret', emo: '🔧', name: 'Overclock',     txt: v => 'Turrets fire ' + v + '% faster',v: [20, 35]},
  {id: 'walls',  emo: '🏰', name: 'Reinforce',     txt: v => 'Buildings +' + v + '% health',  v: [40, 70]}
];

/* ===================== AUDIO (synthesized) ===================== */
const AU = {ctx: null, out: null, last: {}};
function audioInit(){
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
  try {
    AU.ctx = new (window.AudioContext || window.webkitAudioContext)();
    AU.out = AU.ctx.createGain(); AU.out.gain.value = muted ? 0 : .45; AU.out.connect(AU.ctx.destination);
    const len = AU.ctx.sampleRate * .5, b = AU.ctx.createBuffer(1, len, AU.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    AU.noise = b;
  } catch (e) { AU.ctx = null; }
}
function tone(f, dur, type, vol, f2, delay){
  if (!AU.ctx || muted) return;
  const t = AU.ctx.currentTime + (delay || 0), o = AU.ctx.createOscillator(), g = AU.ctx.createGain();
  o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
  g.gain.setValueAtTime(vol || .2, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g); g.connect(AU.out); o.start(t); o.stop(t + dur + .02);
}
function noise(dur, vol, freq){
  if (!AU.ctx || muted || !AU.noise) return;
  const t = AU.ctx.currentTime, s = AU.ctx.createBufferSource(), g = AU.ctx.createGain(), f = AU.ctx.createBiquadFilter();
  s.buffer = AU.noise; f.type = 'lowpass'; f.frequency.value = freq || 1200;
  g.gain.setValueAtTime(vol || .3, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f); f.connect(g); g.connect(AU.out); s.start(t); s.stop(t + dur);
}
function sfx(k, p){
  if (!AU.ctx || muted) return;
  const now = performance.now(), gap = {shoot: 45, hit: 35, coin: 30, zap: 60}[k] || 0;
  if (gap && now - (AU.last[k] || 0) < gap) return;
  AU.last[k] = now;
  switch (k){
    case 'shoot': tone(rnd(700, 820), .05, 'square', .04, 300); break;
    case 'hit': tone(rnd(180, 230), .05, 'triangle', .07, 90); break;
    case 'kill': tone(rnd(300, 360), .09, 'square', .07, 80); noise(.08, .08, 2000); break;
    case 'coin': tone(880 * Math.pow(2, Math.min(p || 0, 24) / 24), .07, 'triangle', .09); break;
    case 'place': tone(160, .1, 'square', .15, 90); noise(.06, .12, 600); break;
    case 'upgrade': [523, 659, 784, 1046].forEach((f, i) => tone(f, .12, 'triangle', .14, 0, i * .05)); break;
    case 'buy': [660, 880, 1320].forEach((f, i) => tone(f, .1, 'square', .1, 0, i * .06)); break;
    case 'no': tone(140, .14, 'sawtooth', .12, 100); break;
    case 'boom': noise(.45, .4, 700); tone(90, .35, 'sine', .3, 30); break;
    case 'zap': tone(rnd(1200, 1800), .08, 'sawtooth', .06, 300); break;
    case 'hurt': tone(220, .16, 'sawtooth', .14, 110); break;
    case 'core': tone(110, .2, 'sawtooth', .16, 60); break;
    case 'level': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, .16, 'triangle', .16, 0, i * .07)); break;
    case 'wave': tone(220, .5, 'sawtooth', .12, 330); tone(110, .6, 'square', .08, 165, .05); break;
    case 'clear': [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, .2, 'triangle', .16, 0, i * .09)); break;
    case 'chest': [784, 988, 1175, 1568].forEach((f, i) => tone(f, .14, 'square', .1, 0, i * .05)); noise(.2, .1, 4000); break;
    case 'jackpot': for (let i = 0; i < 8; i++) tone(880 + i * 110, .1, 'square', .08, 0, i * .04); break;
    case 'card': tone(600, .06, 'triangle', .1, 900); break;
    case 'revive': [440, 660, 880].forEach((f, i) => tone(f, .12, 'sine', .18, 0, i * .06)); break;
    case 'down': tone(400, .5, 'sawtooth', .14, 80); break;
  }
}

/* ===================== 3. STATE ===================== */
let G = null;          // whole game state
let SAVE = {best: 0};
function loadSave(){
  try { const d = window.BN ? BN.load('save', null) : JSON.parse(localStorage.getItem('bolt-bunker') || 'null'); if (d && typeof d === 'object') SAVE = Object.assign(SAVE, d); } catch (e) {}
}
function writeSave(){ try { if (window.BN) BN.save('save', SAVE); else localStorage.setItem('bolt-bunker', JSON.stringify(SAVE)); } catch (e) {} }

function chooseGrid(){
  const w = innerWidth, h = innerHeight;
  if (w >= h){ GW = 22; GH = 13; } else { GW = 13; GH = 21; }
}
function newPlayer(i, x, y){
  return {i, x, y, fx: 0, fy: -1, ax: 0, ay: -1, hp: 100, max: 100, down: false, downT: 0, reviveP: 0,
    weapon: 'pea', owned: {pea: true}, fireT: 0, sel: 0, hurtT: 0, flash: 0, bob: 0,
    pw: {dmg: 0, rate: 0, hp: 0},        // shop levels
    pk: {dmg: 0, rate: 0, multi: 0, crit: 0, pierce: 0, boom: 0, vamp: 0, speed: 0, magnet: 0},
    perkQ: 0, pickIdx: 1, cards: null, shopIdx: 0, onShop: false, place: false, cycle: false, recoil: 0,
    kills: 0, built: 0};
}
function newGame(players){
  chooseGrid();
  const cx = Math.floor(GW / 2) - 1, cy = Math.floor(GH / 2) - 1;
  G = {mode: 'build', players: [], np: players, wave: 0, phaseT: 0, gates: [], coins: 120, coinBump: 0, xp: 0, lvl: 1, xpNeed: 24,
    core: {tx: cx, ty: cy, x: (cx + 1) * T, y: (cy + 1) * T, hp: 600, max: 600, hit: 0, r: 34},
    shop: {tx: cx - 3, ty: cy + 1, x: (cx - 2.5) * T + T / 2, y: (cy + 1.5) * T},
    bAt: new Array(GW * GH).fill(null), buildings: [], enemies: [], bullets: [], ebullets: [], drops: [], parts: [], texts: [],
    flow: new Float32Array(GW * GH), flowDirty: true, spawnQ: [], spawnT: 0, combo: 0, comboT: 0, bestCombo: 0,
    shake: 0, banner: null, bannerQ: [], chest: null, t: 0, slow: 1, overT: 0,
    team: {greed: 0, turret: 0, walls: 0, coreLvl: 0},
    stats: {kills: 0, coins: 0, built: 0, upgrades: 0}, startBest: SAVE.best || 0, unlocked: new Set(['wall', 'turret', 'spikes']), zaps: []};
  if (GH > GW){ G.shop = {tx: cx, ty: cy + 3, x: cx * T + T, y: (cy + 3.5) * T}; }
  for (let i = 0; i < players; i++){
    const off = players === 1 ? 0 : (i === 0 ? -1 : 1);
    G.players.push(newPlayer(i, G.core.x + off * 70, G.core.y - 70));
  }
  rebuildFlow(); planGates();
  banner('PROTECT THE REACTOR!', 'Build, then start wave 1 when you are ready', '#ffd23f', 3);
}

/* ===================== 4. INPUT ===================== */
const KEYS = new Set();
const KEYMAP = [
  {up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], cycle: ['KeyQ'], place: ['KeyE', 'KeyF', 'Space_p1']},
  {up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], cycle: ['ShiftRight', 'KeyK', 'NumpadDecimal', 'Period'], place: ['Enter', 'NumpadEnter', 'KeyL', 'Numpad0', 'Slash']}
];
function keyHeld(list){ return list.some(k => KEYS.has(k)); }
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'Slash', 'Period'].includes(e.code)) e.preventDefault();
  if (e.repeat){ return; }
  KEYS.add(e.code);
  audioInit();
  if (!G || G.mode === 'over') return;
  if (e.code === 'Escape' || e.code === 'KeyP'){ togglePause(); return; }
  if (paused) return;
  const solo = G.np === 1;
  for (const p of G.players){
    const m = KEYMAP[p.i];
    const isCycle = m.cycle.includes(e.code) || (solo && KEYMAP[1].cycle.includes(e.code));
    const isPlace = m.place.includes(e.code) || (solo && KEYMAP[1].place.includes(e.code));
    const isL = m.left.includes(e.code) || (solo && KEYMAP[1].left.includes(e.code));
    const isR = m.right.includes(e.code) || (solo && KEYMAP[1].right.includes(e.code));
    if (G.mode === 'perk' && p.cards){
      if (isL) { p.pickIdx = (p.pickIdx + 2) % 3; sfx('card'); }
      if (isR) { p.pickIdx = (p.pickIdx + 1) % 3; sfx('card'); }
      if (isPlace) choosePerk(p, p.pickIdx);
      continue;
    }
    if (isCycle) p.cycle = true;
    if (isPlace) p.place = true;
  }
  if (e.code === 'Space' && G.mode === 'build') startWave();
});
addEventListener('keyup', e => KEYS.delete(e.code));
addEventListener('blur', () => { KEYS.clear(); if (G && G.mode !== 'over' && !paused) togglePause(); });

/* Touch: each player owns half the screen. A drag is a floating joystick; two buttons per player. */
const TOUCH = {sticks: [null, null], btns: []};
function playerRegion(i){
  const n = G ? G.np : 1;
  if (n === 1) return {x: 0, y: 0, w: CW, h: CH};
  if (CW >= CH) return i === 0 ? {x: 0, y: 0, w: CW / 2, h: CH} : {x: CW / 2, y: 0, w: CW / 2, h: CH};
  return i === 0 ? {x: 0, y: CH / 2, w: CW, h: CH / 2} : {x: 0, y: 0, w: CW, h: CH / 2};
}
function layoutButtons(){
  TOUCH.btns = [];
  if (!G || !touchMode) return;
  const s = Math.min(CW, CH) * .11 + 18 * DPR, gap = s * .25;
  for (const p of G.players){
    const r = playerRegion(p.i);
    let bx, by;
    const right = G.np === 1 || (CW >= CH ? p.i === 0 : p.i === 0);
    // P1: buttons bottom-right of its region. P2: bottom-left (landscape) or top-left (portrait).
    if (G.np === 2 && CW < CH && p.i === 1){ bx = r.x + gap + s / 2; by = r.y + HUD_H * DPR + gap + s * 1.6; }
    else if (G.np === 2 && CW >= CH && p.i === 1){ bx = r.x + gap + s / 2; by = r.y + r.h - gap - s / 2; }
    else { bx = r.x + r.w - gap - s / 2; by = r.y + r.h - gap - s / 2; }
    const dir = (G.np === 2 && p.i === 1) ? 1 : -1;
    const vdir = (G.np === 2 && CW < CH && p.i === 1) ? 1 : -1;
    TOUCH.btns.push({p: p.i, k: 'place', x: bx, y: by, r: s / 2});
    TOUCH.btns.push({p: p.i, k: 'cycle', x: bx + dir * (s * 1.05 + gap) * (right ? 1 : 1), y: by + vdir * s * .35, r: s * .38});
  }
  TOUCH.start = {x: CW / 2, y: HUD_H * DPR + 34 * DPR, w: 190 * DPR, h: 44 * DPR};
  TOUCH.pause = {x: CW - 30 * DPR, y: HUD_H * DPR + 26 * DPR, r: 20 * DPR};
}
function touchPos(t){ const r = cv.getBoundingClientRect(); return {x: (t.clientX - r.left) * DPR, y: (t.clientY - r.top) * DPR}; }
function regionOf(x, y){
  if (!G) return 0;
  for (let i = 0; i < G.np; i++){ const r = playerRegion(i); if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return i; }
  return 0;
}
cv.addEventListener('touchstart', e => {
  e.preventDefault(); audioInit();
  if (!touchMode){ touchMode = true; document.body.classList.add('touch'); layoutButtons(); }
  if (!G || paused) return;
  for (const t of e.changedTouches){
    const q = touchPos(t);
    if (G.mode === 'perk'){ tapCards(q.x, q.y); continue; }
    if (TOUCH.pause && dist2(q.x, q.y, TOUCH.pause.x, TOUCH.pause.y) < (TOUCH.pause.r * 1.6) ** 2){ togglePause(); continue; }
    if (G.mode === 'build' && TOUCH.start && Math.abs(q.x - TOUCH.start.x) < TOUCH.start.w / 2 && Math.abs(q.y - TOUCH.start.y) < TOUCH.start.h / 2){ startWave(); continue; }
    let hit = false;
    for (const b of TOUCH.btns){
      if (dist2(q.x, q.y, b.x, b.y) < (b.r * 1.25) ** 2){ hit = true; const p = G.players[b.p]; if (p){ p[b.k] = true; b.on = .15; } break; }
    }
    if (hit) continue;
    const i = regionOf(q.x, q.y);
    if (!TOUCH.sticks[i]) TOUCH.sticks[i] = {id: t.identifier, ox: q.x, oy: q.y, x: q.x, y: q.y};
  }
}, {passive: false});
cv.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches){ for (const s of TOUCH.sticks) if (s && s.id === t.identifier){ const q = touchPos(t); s.x = q.x; s.y = q.y; } }
}, {passive: false});
function endTouch(e){
  for (const t of e.changedTouches) for (let i = 0; i < 2; i++) if (TOUCH.sticks[i] && TOUCH.sticks[i].id === t.identifier) TOUCH.sticks[i] = null;
}
cv.addEventListener('touchend', endTouch); cv.addEventListener('touchcancel', endTouch);
cv.addEventListener('mousedown', e => {
  audioInit();
  if (G && G.mode === 'perk'){ const r = cv.getBoundingClientRect(); tapCards((e.clientX - r.left) * DPR, (e.clientY - r.top) * DPR); }
});

function readMove(p){
  let x = 0, y = 0;
  const m = KEYMAP[p.i], solo = G.np === 1;
  const h = list => keyHeld(list);
  if (h(m.left) || (solo && h(KEYMAP[1].left))) x -= 1;
  if (h(m.right) || (solo && h(KEYMAP[1].right))) x += 1;
  if (h(m.up) || (solo && h(KEYMAP[1].up))) y -= 1;
  if (h(m.down) || (solo && h(KEYMAP[1].down))) y += 1;
  const s = TOUCH.sticks[p.i];
  if (s){
    const dx = s.x - s.ox, dy = s.y - s.oy, d = Math.hypot(dx, dy), R = 50 * DPR;
    if (d > 6 * DPR){ const k = Math.min(1, d / R); x = dx / d * k; y = dy / d * k; }
    if (d > R){ s.ox = s.x - dx / d * R; s.oy = s.y - dy / d * R; }
  }
  const l = Math.hypot(x, y); if (l > 1){ x /= l; y /= l; }
  return {x, y};
}

/* ===================== 5. GRID AND FLOW FIELD ===================== */
const idx = (tx, ty) => ty * GW + tx;
const inGrid = (tx, ty) => tx >= 0 && ty >= 0 && tx < GW && ty < GH;
const tileOf = v => Math.floor(v / T);
function isCoreTile(tx, ty){ return tx >= G.core.tx && tx <= G.core.tx + 1 && ty >= G.core.ty && ty <= G.core.ty + 1; }
function isShopTile(tx, ty){ return tx >= G.shop.tx && tx <= G.shop.tx + 1 && ty === G.shop.ty; }
function buildable(tx, ty){ return tx >= 1 && ty >= 1 && tx < GW - 1 && ty < GH - 1 && !isCoreTile(tx, ty) && !isShopTile(tx, ty); }
function tileCost(i){
  const b = G.bAt[i];
  if (!b) return 1;
  if (!BUILD[b.type].block) return 1.6;
  return 2 + b.hp / 18;
}
function rebuildFlow(){
  const N = GW * GH, d = G.flow; d.fill(1e9);
  const heap = []; // simple binary heap of [dist, i]
  const push = (v, i) => { heap.push([v, i]); let c = heap.length - 1; while (c > 0){ const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length){ heap[0] = last; let c = 0; for (;;){ const l = c * 2 + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++){ const i = idx(G.core.tx + x, G.core.ty + y); d[i] = 0; push(0, i); }
  while (heap.length){
    const [v, i] = pop(); if (v > d[i]) continue;
    const tx = i % GW, ty = (i / GW) | 0;
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){
      const nx = tx + ox, ny = ty + oy; if (!inGrid(nx, ny)) continue;
      const j = idx(nx, ny), nv = v + tileCost(i === j ? j : j);
      if (nv < d[j]){ d[j] = nv; push(nv, j); }
    }
  }
  G.flowDirty = false;
  void N;
}

/* ===================== 6. SIMULATION ===================== */
function banner(t, s, c, dur){ G.bannerQ.push({t, s: s || '', c: c || '#fff', life: dur || 2.4, max: dur || 2.4}); }
function text(x, y, s, c, size, life){ if (G.texts.length > 90) G.texts.shift(); G.texts.push({x, y, s, c: c || '#fff', size: size || 16, life: life || .9, max: life || .9, vy: -46}); }
function burst(x, y, col, n, spd, size, life){
  for (let i = 0; i < n; i++){
    if (G.parts.length > 700) G.parts.shift();
    const a = Math.random() * TAU, v = rnd(.3, 1) * (spd || 160);
    G.parts.push({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(.4, 1) * (life || .6), max: life || .6, col, size: size || 3});
  }
}
function shake(a){ G.shake = Math.min(18, G.shake + a); }

function playerStats(p){
  const w = WEAPONS[p.weapon];
  return {
    dmg: w.dmg * (1 + .15 * p.pw.dmg + p.pk.dmg / 100),
    rate: w.rate / (1 + .12 * p.pw.rate + p.pk.rate / 100),
    n: w.n + p.pk.multi, spread: w.spread + (p.pk.multi ? .12 : 0), spd: w.spd, range: w.range,
    pierce: w.pierce + p.pk.pierce, splash: w.splash || (p.pk.boom ? 34 : 0), splashK: w.splash ? 1 : .45,
    crit: .05 + p.pk.crit / 100, speed: 175 * (1 + p.pk.speed / 100), magnet: 95 * (1 + p.pk.magnet / 100), col: w.col
  };
}
function addCoins(v, x, y){
  v = Math.max(1, Math.round(v));
  G.coins += v; G.stats.coins += v; G.coinBump = 1;
}
function addXp(v){
  G.xp += v;
  while (G.xp >= G.xpNeed){
    G.xp -= G.xpNeed; G.lvl++; G.xpNeed = Math.round(24 * Math.pow(1.32, G.lvl - 1));
    for (const p of G.players) p.perkQ++;
    sfx('level'); banner('LEVEL ' + G.lvl + '!', 'Pick a perk card', '#4fe3ff', 1.6);
    for (const p of G.players) burst(p.x, p.y, '#4fe3ff', 30, 220, 4, .9);
  }
}
function rollCards(){
  const pool = PERKS.slice(), out = [];
  while (out.length < 3 && pool.length){
    const k = Math.floor(Math.random() * pool.length), pk = pool.splice(k, 1)[0];
    const r = Math.random(), rar = r < .12 ? 2 : r < .4 ? 1 : 0;   // 0 common, 1 rare, 2 epic
    const v = pk.v[0] + (pk.v[1] - pk.v[0]) * rar / 2;
    out.push({pk, rar, v: Math.round(v)});
  }
  return out;
}
function openPerks(){
  const any = G.players.some(p => p.perkQ > 0);
  if (!any) return false;
  G.prevMode = G.mode === 'perk' ? G.prevMode : G.mode;
  G.mode = 'perk';
  for (const p of G.players){ if (p.perkQ > 0 && !p.cards){ p.cards = rollCards(); p.pickIdx = 1; p.cardT = 0; } }
  return true;
}
function choosePerk(p, k){
  if (!p.cards || p.cardT < .35) return;
  const c = p.cards[k]; if (!c) return;
  const id = c.pk.id, v = c.v;
  if (id === 'hp'){ p.max += v; p.hp = p.max; }
  else if (id === 'greed' || id === 'turret' || id === 'walls'){ G.team[id] += v; if (id === 'walls') for (const b of G.buildings) if (b.max){ b.max = buildingMax(b); b.hp = b.max; } }
  else if (id === 'multi' || id === 'pierce' || id === 'boom') p.pk[id] = Math.min(c.pk.max || 9, p.pk[id] + 1);
  else p.pk[id] += v;
  sfx('upgrade'); burst(p.x, p.y, ['#fff', '#4fe3ff', '#d58cff'][c.rar], 40, 260, 4, 1);
  text(p.x, p.y - 30, c.pk.emo + ' ' + c.pk.name, '#fff', 18, 1.4);
  p.perkQ--; p.cards = null;
  if (p.perkQ > 0){ p.cards = rollCards(); p.pickIdx = 1; p.cardT = 0; }
  if (G.players.every(q => !q.cards)) G.mode = G.prevMode || 'wave';
}

function buildingMax(b){ const base = BUILD[b.type].hp; return base ? Math.round(base * (1 + .8 * (b.lvl - 1)) * (1 + G.team.walls / 100)) : 0; }
function targetTile(p){
  let tx = tileOf(p.x + p.fx * T * .85), ty = tileOf(p.y + p.fy * T * .85);
  if (tx === tileOf(p.x) && ty === tileOf(p.y)){ tx = tileOf(p.x + p.fx * T * 1.2); ty = tileOf(p.y + p.fy * T * 1.2); }
  return {tx, ty};
}
function availableBuilds(){ return BUILD_ORDER.filter(k => G.unlocked.has(k)); }
function tryPlace(p){
  if (p.down) return;
  const {tx, ty} = targetTile(p);
  if (!inGrid(tx, ty) || !buildable(tx, ty)){ sfx('no'); text(p.x, p.y - 30, "Can't build there", '#ff8a8a', 13); return; }
  const i = idx(tx, ty), b = G.bAt[i];
  if (b){
    if (b.lvl >= 3){ sfx('no'); text(b.x, b.y - 20, 'MAX LEVEL', '#ffd23f', 14); return; }
    const c = upCost(b.type, b.lvl);
    if (G.coins < c){ sfx('no'); text(b.x, b.y - 20, 'Need ' + c + ' 🔩', '#ff8a8a', 14); return; }
    G.coins -= c; b.lvl++; b.max = buildingMax(b); b.hp = b.max; b.pop = 1; G.stats.upgrades++;
    sfx('upgrade'); burst(b.x, b.y, '#ffd23f', 26, 200, 3.5, .8); text(b.x, b.y - 24, '★'.repeat(b.lvl) + ' UPGRADED', '#ffd23f', 16, 1.2);
    G.flowDirty = true; return;
  }
  const type = availableBuilds()[p.sel % availableBuilds().length], def = BUILD[type];
  for (const e of G.enemies) if (tileOf(e.x) === tx && tileOf(e.y) === ty && def.block){ sfx('no'); return; }
  if (G.coins < def.cost){ sfx('no'); text(p.x, p.y - 30, 'Need ' + def.cost + ' 🔩', '#ff8a8a', 14); return; }
  G.coins -= def.cost;
  const nb = {type, tx, ty, x: tx * T + T / 2, y: ty * T + T / 2, lvl: 1, hp: 0, max: 0, cd: rnd(0, .4), ang: -Math.PI / 2, pop: 1, hit: 0, owner: p.i};
  nb.max = buildingMax(nb); nb.hp = nb.max;
  G.bAt[i] = nb; G.buildings.push(nb); G.flowDirty = true; G.stats.built++; p.built++;
  sfx('place'); burst(nb.x, nb.y, COLORS[p.i], 12, 120, 3, .5);
}
function removeBuilding(b){
  G.bAt[idx(b.tx, b.ty)] = null; const k = G.buildings.indexOf(b); if (k >= 0) G.buildings.splice(k, 1);
  G.flowDirty = true;
}
function damageBuilding(b, d){
  if (!b.max) return;
  b.hp -= d; b.hit = .15;
  if (b.hp <= 0){ removeBuilding(b); burst(b.x, b.y, '#9aa3b8', 22, 180, 4, .7); sfx('boom'); shake(4); text(b.x, b.y, 'DESTROYED', '#ff8a8a', 13); }
}

function tryShop(p){
  const items = shopItems(p), it = items[p.shopIdx % items.length];
  if (!it) return;
  if (it.state === 'equipped'){ sfx('no'); return; }
  if (it.state === 'owned'){ p.weapon = it.key; sfx('card'); text(p.x, p.y - 30, it.emo + ' equipped', '#fff', 14); return; }
  if (it.state === 'max' || it.state === 'full'){ sfx('no'); return; }
  if (G.coins < it.cost){ sfx('no'); text(p.x, p.y - 30, 'Need ' + it.cost + ' 🔩', '#ff8a8a', 14); return; }
  G.coins -= it.cost; it.buy();
  sfx('buy'); burst(p.x, p.y, '#ffd23f', 36, 240, 4, .9); shake(2);
  text(p.x, p.y - 36, it.emo + ' ' + it.name + '!', '#ffd23f', 18, 1.3);
}
function shopItems(p){
  const out = [];
  for (const k of WEAPON_ORDER){
    if (k === 'pea' && p.weapon === 'pea') continue;
    const w = WEAPONS[k];
    out.push({key: k, emo: w.emo, name: w.name, cost: w.cost, state: p.weapon === k ? 'equipped' : p.owned[k] ? 'owned' : 'buy', buy: () => { p.owned[k] = true; p.weapon = k; }, kind: 'gun'});
  }
  const lv = (n) => Math.round(n);
  out.push({emo: '💥', name: 'Power +15%', cost: lv(55 * Math.pow(1.55, p.pw.dmg)), state: p.pw.dmg >= 10 ? 'max' : 'buy', buy: () => p.pw.dmg++, lvl: p.pw.dmg});
  out.push({emo: '⏩', name: 'Fire rate +12%', cost: lv(60 * Math.pow(1.55, p.pw.rate)), state: p.pw.rate >= 10 ? 'max' : 'buy', buy: () => p.pw.rate++, lvl: p.pw.rate});
  out.push({emo: '❤️', name: 'Health +25', cost: lv(45 * Math.pow(1.5, p.pw.hp)), state: p.pw.hp >= 10 ? 'max' : 'buy', buy: () => { p.pw.hp++; p.max += 25; p.hp = p.max; }, lvl: p.pw.hp});
  out.push({emo: '🔋', name: 'Reactor +150 max', cost: lv(90 * Math.pow(1.6, G.team.coreLvl)), state: G.team.coreLvl >= 8 ? 'max' : 'buy', buy: () => { G.team.coreLvl++; G.core.max += 150; G.core.hp += 150; }, lvl: G.team.coreLvl});
  const miss = G.core.max - G.core.hp;
  out.push({emo: '🔧', name: 'Repair reactor', cost: Math.max(10, Math.round(miss * .25)), state: miss < 1 ? 'full' : 'buy', buy: () => { G.core.hp = G.core.max; }});
  return out;
}

/* ---- waves ---- */
function startWave(){
  if (G.mode !== 'build') return;
  G.wave++; G.mode = 'wave';
  const w = G.wave, mp = G.np === 2 ? 1.55 : 1;
  const q = [];
  const n = Math.round((7 + w * 3.2) * mp);
  for (let i = 0; i < n; i++){
    let t = 'gloop';
    const r = Math.random();
    if (w >= 2 && r < .22) t = 'zip';
    if (w >= 3 && r > .78) t = 'spitter';
    if (w >= 4 && r > .9) t = 'brute';
    if (w >= 7 && r > .84) t = 'brute';
    if (Math.random() < .035) t = 'gold';
    q.push(t);
  }
  if (w % 5 === 0){ q.splice(Math.floor(q.length / 2), 0, 'boss'); if (G.np === 2 && w >= 10) q.push('boss'); }
  G.spawnQ = q; G.spawnT = 1; G.waveTotal = q.length;
  G.spawnGap = clamp(1.25 - w * .045, .32, 1.25) / mp;
  sfx('wave'); banner('WAVE ' + w, w % 5 === 0 ? '⚠ BOSS INCOMING ⚠' : 'Zombies from ' + gateDir(), w % 5 === 0 ? '#ff4b6e' : '#ff9d3f');
  try { if (window.BN){ BN.levelStart(w); BN.gameplayStart(); } } catch (e) {}
}
const SIDE_NAME = ['NORTH', 'SOUTH', 'WEST', 'EAST'];
function planGates(){
  // pick the directions the next wave comes from, so the players can plan where to build
  const w = G.wave + 1;
  const n = w === 1 ? 1 : w <= 3 ? 2 : w <= 7 ? (Math.random() < .5 ? 2 : 3) : w <= 11 ? 3 : 4;
  const sides = [0, 1, 2, 3].sort(() => Math.random() - .5).slice(0, n);
  G.gates = sides.map(side => {
    const along = side < 2 ? GW : GH, c = 2 + Math.floor(Math.random() * (along - 6));
    return {side, a: c, b: c + 2};
  });
}
function gateTiles(g){
  const out = [];
  for (let k = g.a; k <= g.b; k++){
    if (g.side === 0) out.push([k, 0]); else if (g.side === 1) out.push([k, GH - 1]);
    else if (g.side === 2) out.push([0, k]); else out.push([GW - 1, k]);
  }
  return out;
}
function gateDir(){ return G.gates.map(g => SIDE_NAME[g.side]).join(' + '); }
function spawnEnemy(type){
  // random edge tile, far from the shop
  const g = G.gates.length ? pick(G.gates) : {side: 0, a: 2, b: 4};
  const [tx, ty] = pick(gateTiles(g));
  const d = ENEMY[type], hpScale = (1 + .2 * (G.wave - 1) + .012 * (G.wave - 1) * (G.wave - 1)) * (G.np === 2 ? 1.15 : 1);
  const e = {type, x: tx * T + T / 2 + rnd(-8, 8), y: ty * T + T / 2 + rnd(-8, 8), hp: d.hp * hpScale, max: d.hp * hpScale, r: d.r,
    ang: 0, shirt: pick(d.shirt), spd: d.spd * rnd(.9, 1.1) * (1 + Math.min(.35, G.wave * .012)), atkT: 0, hit: 0, wob: Math.random() * TAU, slow: 0, shootT: rnd(.5, 1.5), vx: 0, vy: 0};
  G.enemies.push(e);
  if (type === 'boss'){ shake(8); burst(e.x, e.y, '#ff4b6e', 40, 260, 5, 1); }
  return e;
}
function endWave(){
  G.mode = 'build'; G.phaseT = 0; planGates();
  const bonus = 20 + G.wave * 9;
  addCoins(bonus);
  for (const d of G.drops) d.fly = true;
  for (const b of G.buildings) if (b.max) b.hp = b.max;
  for (const p of G.players) if (p.down){ p.down = false; p.hp = p.max * .6; burst(p.x, p.y, '#7dff9b', 20, 180, 4, .8); }
  G.combo = 0;
  sfx('clear'); banner('WAVE ' + G.wave + ' CLEARED!', '+' + bonus + ' 🔩 bonus · buildings repaired', '#7dff9b', 2.8);
  banner('NEXT: ' + gateDir(), 'Build your defence there, then start the wave', '#ff6b6b', 2.6);
  // unlocks
  for (const k of BUILD_ORDER){ if (!G.unlocked.has(k) && BUILD[k].unlock <= G.wave + 1){ G.unlocked.add(k); banner('NEW: ' + BUILD[k].emo + ' ' + BUILD[k].name.toUpperCase(), 'Switch item to build it', '#d58cff', 2.6); } }
  G.chest = {x: G.core.x + rnd(-1, 1) * 30, y: G.core.y + (GH > GW ? -1 : 1) * 80, t: 0};
  if (G.wave > SAVE.best){ SAVE.best = G.wave; writeSave(); }
  try { if (window.BN){ BN.levelComplete(G.wave); BN.gameplayStop(); } } catch (e) {}
}
function openChest(p){
  const c = G.chest; G.chest = null;
  sfx('chest'); shake(5); burst(c.x, c.y, '#ffd23f', 50, 300, 4, 1.1);
  const r = Math.random();
  if (r < .12){
    const v = 120 + G.wave * 25; spawnCoins(c.x, c.y, v, 24); sfx('jackpot');
    banner('💰 JACKPOT! 💰', '+' + v + ' bolts rain down', '#ffd23f', 2.2);
  } else if (r < .45){
    for (const q of G.players) q.perkQ++;
    banner('🎁 BONUS PERK!', 'Everyone picks a card', '#d58cff', 1.8);
    setTimeout(() => { if (G && G.mode !== 'over') openPerks(); }, 500);
  } else if (r < .6){
    G.core.hp = G.core.max; banner('🔋 REACTOR RECHARGED', 'Full health', '#7dff9b', 1.8);
    spawnCoins(c.x, c.y, 20 + G.wave * 6, 10);
  } else {
    const v = 40 + G.wave * 14; spawnCoins(c.x, c.y, v, 16);
    text(c.x, c.y - 30, '+' + v + ' 🔩', '#ffd23f', 22, 1.4);
  }
  void p;
}
function spawnCoins(x, y, total, n){
  const per = total / n;
  for (let i = 0; i < n; i++){
    const a = Math.random() * TAU, v = rnd(60, 220);
    G.drops.push({x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, v: per, t: 0, fly: false, big: per >= 8});
  }
}
function killEnemy(e, p){
  const d = ENEMY[e.type];
  G.stats.kills++; if (p) p.kills++;
  G.combo++; G.comboT = 2.4; if (G.combo > G.bestCombo) G.bestCombo = G.combo;
  if ([10, 25, 50, 100, 200].includes(G.combo)){
    const words = {10: 'NICE!', 25: 'RAMPAGE!', 50: 'UNSTOPPABLE!', 100: 'GODLIKE!', 200: 'BOLT LEGEND!'};
    banner(G.combo + ' COMBO · ' + words[G.combo], '+' + G.combo + ' bonus bolts', '#ff4bd8', 1.6);
    spawnCoins(e.x, e.y, G.combo, Math.min(20, Math.ceil(G.combo / 4))); sfx('jackpot');
  }
  const mult = (1 + Math.min(G.combo, 60) * .02) * (1 + G.team.greed / 100);
  const val = d.coin * mult;
  const n = e.type === 'boss' ? 30 : e.type === 'gold' ? 18 : e.type === 'brute' ? 4 : val > 4 ? 2 : 1;
  spawnCoins(e.x, e.y, val, n);
  addXp(d.xp);
  burst(e.x, e.y, d.col, e.type === 'boss' ? 70 : 14, e.type === 'boss' ? 320 : 170, e.type === 'boss' ? 6 : 3.5, .6);
  sfx('kill');
  if (e.type === 'gold'){ banner('✨ GOLDEN ZOMBIE! ✨', 'Grab the bolts', '#ffcc33', 1.4); sfx('jackpot'); }
  if (e.type === 'boss'){
    shake(16); sfx('boom'); banner('BOSS DOWN!', 'Massive bolt drop', '#ff4b6e', 2);
    for (let i = 0; i < 6; i++){ const s = spawnEnemy('gloop'); s.x = e.x + rnd(-30, 30); s.y = e.y + rnd(-30, 30); }
  }
  if (p && p.pk.vamp && !p.down){ p.hp = Math.min(p.max, p.hp + p.pk.vamp); }
  const k = G.enemies.indexOf(e); if (k >= 0) G.enemies.splice(k, 1);
}
function hurtEnemy(e, dmg, crit, p, kx, ky){
  if (e.hp <= 0) return;
  e.hp -= dmg; e.hit = .1;
  if (kx !== undefined && e.type !== 'boss'){ e.vx += kx; e.vy += ky; }
  if (crit) text(e.x + rnd(-6, 6), e.y - e.r - 4, Math.round(dmg) + '!', '#ffe14f', 19, .8);
  else if (dmg >= 6) text(e.x + rnd(-8, 8), e.y - e.r - 2, Math.round(dmg), '#fff', 12, .55);
  sfx('hit');
  if (e.hp <= 0) killEnemy(e, p);
}
function explode(x, y, r, dmg, p, col){
  burst(x, y, col || '#ff9d3f', 26, r * 3.2, 4.5, .55); burst(x, y, '#fff3a0', 10, r * 2, 3, .3);
  G.parts.push({x, y, vx: 0, vy: 0, life: .25, max: .25, ring: r, col: col || '#ffb347'});
  shake(r > 60 ? 4 : 1.5); sfx('boom');
  for (const e of G.enemies.slice()){ if (dist2(x, y, e.x, e.y) < (r + e.r) ** 2) hurtEnemy(e, dmg, false, p); }
}

function fireAt(p, st, tx, ty){
  const a0 = Math.atan2(ty - p.y, tx - p.x);
  p.ax = Math.cos(a0); p.ay = Math.sin(a0); p.recoil = 1;
  for (let k = 0; k < st.n; k++){
    const a = a0 + (st.n > 1 ? (k / (st.n - 1) - .5) * st.spread : 0) + rnd(-1, 1) * st.spread * (st.n > 1 ? .15 : .5);
    const crit = Math.random() < st.crit;
    G.bullets.push({x: p.x + Math.cos(a) * 18, y: p.y + Math.sin(a) * 18, vx: Math.cos(a) * st.spd, vy: Math.sin(a) * st.spd,
      dmg: st.dmg * (crit ? 2.5 : 1), crit, life: st.range / st.spd * 1.25, pierce: st.pierce, splash: st.splash, splashK: st.splashK, p, col: crit ? '#ffe14f' : st.col, hitSet: null, rail: p.weapon === 'rail', rocket: p.weapon === 'rocket'});
  }
  sfx('shoot');
}
function nearestEnemy(x, y, range){
  let best = null, bd = range * range;
  for (const e of G.enemies){ const d = dist2(x, y, e.x, e.y); if (d < bd){ bd = d; best = e; } }
  return best;
}

function updatePlayers(dt){
  const ps = G.players;
  for (const p of ps){
    p.flash = Math.max(0, p.flash - dt); p.recoil = Math.max(0, p.recoil - dt * 8);
    if (p.down){
      p.downT -= dt;
      const mate = ps.find(q => q !== p && !q.down && dist2(q.x, q.y, p.x, p.y) < 48 * 48);
      if (mate){ p.reviveP += dt / 1.4; if (Math.random() < .3) burst(p.x, p.y, '#7dff9b', 1, 60, 3, .5); }
      else p.reviveP = Math.max(0, p.reviveP - dt);
      if (p.reviveP >= 1 || p.downT <= 0){
        p.down = false; p.hp = p.max * (p.reviveP >= 1 ? .5 : .35); p.reviveP = 0; p.hurtT = 1.5; sfx('revive');
        if (p.reviveP < 1 && !mate){ p.x = G.core.x; p.y = G.core.y + 46; }
        burst(p.x, p.y, '#7dff9b', 26, 200, 4, .8); text(p.x, p.y - 30, mate ? 'REVIVED!' : 'BACK!', '#7dff9b', 18, 1.2);
      }
      p.place = p.cycle = false;
      continue;
    }
    const st = playerStats(p), mv = readMove(p);
    p.x += mv.x * st.speed * dt; p.y += mv.y * st.speed * dt;
    if (Math.abs(mv.x) + Math.abs(mv.y) > .2){
      // facing snaps to 8 directions so building lines up with the grid
      const a = Math.round(Math.atan2(mv.y, mv.x) / (Math.PI / 4)) * (Math.PI / 4);
      p.fx = Math.round(Math.cos(a)); p.fy = Math.round(Math.sin(a));
      if (Math.abs(p.fx) && Math.abs(p.fy)){ p.fx = Math.abs(mv.x) > Math.abs(mv.y) ? Math.sign(mv.x) : 0; p.fy = p.fx ? 0 : Math.sign(mv.y); }
      p.bob += dt * 14;
    }
    p.x = clamp(p.x, 12, GW * T - 12); p.y = clamp(p.y, 12, GH * T - 12);
    // reactor is solid
    const dx = p.x - G.core.x, dy = p.y - G.core.y, dd = Math.hypot(dx, dy), minD = G.core.r + 12;
    if (dd < minD && dd > .01){ p.x = G.core.x + dx / dd * minD; p.y = G.core.y + dy / dd * minD; }
    // other player: soft push
    for (const q of ps) if (q !== p){ const ex = p.x - q.x, ey = p.y - q.y, ed = Math.hypot(ex, ey); if (ed < 26 && ed > .01){ const k = (26 - ed) / 2; p.x += ex / ed * k; p.y += ey / ed * k; } }
    p.onShop = isShopTile(tileOf(p.x), tileOf(p.y));
    if (p.cycle){ if (p.onShop){ p.shopIdx = (p.shopIdx + 1) % shopItems(p).length; } else { p.sel = (p.sel + 1) % availableBuilds().length; } sfx('card'); }
    if (p.place){ if (p.onShop) tryShop(p); else tryPlace(p); }
    p.cycle = p.place = false;
    // shooting
    p.fireT -= dt;
    const tgt = nearestEnemy(p.x, p.y, st.range);
    if (tgt){ if (p.fireT <= 0){ p.fireT = st.rate; fireAt(p, st, tgt.x, tgt.y); } }
    else if (Math.abs(mv.x) + Math.abs(mv.y) > .2){ p.ax += (mv.x - p.ax) * Math.min(1, dt * 10); p.ay += (mv.y - p.ay) * Math.min(1, dt * 10); }
    p.hurtT = Math.max(0, p.hurtT - dt);
    // pick up bolts
    for (let i = G.drops.length - 1; i >= 0; i--){
      const d = G.drops[i]; if (d.t < .25) continue;
      const dd2 = dist2(d.x, d.y, p.x, p.y);
      if (dd2 < st.magnet * st.magnet) d.target = p;
    }
    // chest
    if (G.chest && G.chest.t > .6 && dist2(G.chest.x, G.chest.y, p.x, p.y) < 30 * 30) openChest(p);
  }
}
function hurtPlayer(p, d){
  if (p.down || p.hurtT > 0) return;
  p.hp -= d; p.hurtT = .45; p.flash = .2; sfx('hurt'); shake(2.5);
  text(p.x, p.y - 26, '-' + Math.round(d), '#ff6b6b', 15, .7);
  if (p.hp <= 0){
    p.hp = 0; p.down = true; p.downT = G.np === 1 ? 5 : 14; p.reviveP = 0; sfx('down'); shake(6);
    burst(p.x, p.y, COLORS[p.i], 30, 220, 4, .8);
    banner(G.np === 1 ? 'YOU GOT KNOCKED OUT' : 'P' + (p.i + 1) + ' IS DOWN!', G.np === 1 ? 'Back in 5 seconds' : 'Stand next to them to revive', '#ff6b6b', 1.8);
  }
}
function hurtCore(d){
  G.core.hp -= d; G.core.hit = .15; sfx('core'); shake(1.5);
  if (G.core.hp <= 0 && G.mode !== 'over'){ G.core.hp = 0; gameOver(); }
}

function turnTo(e, a, dt){ e.ang += Math.atan2(Math.sin(a - e.ang), Math.cos(a - e.ang)) * Math.min(1, dt * 8); }
function updateEnemies(dt){
  if (G.flowDirty) rebuildFlow();
  const core = G.core;
  for (const e of G.enemies.slice()){
    if (e.hp <= 0) continue;
    const d = ENEMY[e.type];
    e.wob += dt * 6; e.hit = Math.max(0, e.hit - dt); e.atkT -= dt;
    let spd = e.spd;
    const tx = clamp(tileOf(e.x), 0, GW - 1), ty = clamp(tileOf(e.y), 0, GH - 1);
    const here = G.bAt[idx(tx, ty)];
    if (here && here.type === 'spikes'){ spd *= .55; hurtEnemy(e, (14 + 10 * here.lvl) * dt, false, null); if (e.hp <= 0) continue; if (Math.random() < .1) burst(e.x, e.y, '#ccc', 1, 50, 2, .3); }
    if (here && here.type === 'bomb'){ explode(here.x, here.y, 70 + here.lvl * 12, 60 + 55 * here.lvl + G.wave * 4, null, '#ff6a3d'); removeBuilding(here); if (e.hp <= 0) continue; }
    // knockback decay
    e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= Math.pow(.02, dt); e.vy *= Math.pow(.02, dt);
    // nearest player close by?
    let foe = null;
    for (const p of G.players){ if (!p.down && dist2(p.x, p.y, e.x, e.y) < (e.r + 16) ** 2) foe = p; }
    if (foe){ turnTo(e, Math.atan2(foe.y - e.y, foe.x - e.x), dt); if (e.atkT <= 0){ e.atkT = .8; hurtPlayer(foe, d.dmg); } continue; }
    // at the reactor
    if (dist2(e.x, e.y, core.x, core.y) < (core.r + e.r + 2) ** 2){ turnTo(e, Math.atan2(core.y - e.y, core.x - e.x), dt); if (e.atkT <= 0){ e.atkT = 1; hurtCore(d.dmg); e.vx -= (core.x - e.x) * .8; e.vy -= (core.y - e.y) * .8; } continue; }
    // spitters shoot from range
    if (e.type === 'spitter' || e.type === 'boss'){
      e.shootT -= dt;
      let tgt = null, bd = (e.type === 'boss' ? 260 : 200) ** 2;
      for (const p of G.players){ if (p.down) continue; const dd = dist2(p.x, p.y, e.x, e.y); if (dd < bd){ bd = dd; tgt = p; } }
      if (!tgt && dist2(core.x, core.y, e.x, e.y) < bd) tgt = core;
      if (tgt && e.shootT <= 0){
        e.shootT = e.type === 'boss' ? 1.1 : 1.8;
        const n = e.type === 'boss' ? 5 : 1, a0 = Math.atan2(tgt.y - e.y, tgt.x - e.x);
        for (let k = 0; k < n; k++){ const a = a0 + (n > 1 ? (k / (n - 1) - .5) * .7 : 0); G.ebullets.push({x: e.x, y: e.y, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, dmg: d.dmg, life: 2.2}); }
      }
      if (tgt && e.type === 'spitter'){ continue; }
    }
    // follow the flow field
    let best = -1, bv = G.flow[idx(tx, ty)];
    for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){
      const nx = tx + ox, ny = ty + oy; if (!inGrid(nx, ny)) continue;
      const j = idx(nx, ny); if (G.flow[j] < bv){ bv = G.flow[j]; best = j; }
    }
    let gx = core.x, gy = core.y;
    if (best >= 0){ gx = (best % GW) * T + T / 2; gy = ((best / GW) | 0) * T + T / 2; }
    const nb = best >= 0 ? G.bAt[best] : null;
    if (nb && BUILD[nb.type].block){
      // blocked by a building: chew through it
      const reach = T / 2 + e.r + 1;
      if (Math.abs(e.x - nb.x) < reach && Math.abs(e.y - nb.y) < reach){
        if (e.atkT <= 0){ e.atkT = .9; damageBuilding(nb, d.dmg * (e.type === 'brute' || e.type === 'boss' ? 2 : 1)); burst((e.x + nb.x) / 2, (e.y + nb.y) / 2, '#cdd3e0', 4, 90, 2.5, .3); }
        continue;
      }
    }
    // steer towards the next tile centre, but keep close to the line of the current tile
    let mx = gx - e.x, my = gy - e.y; const ml = Math.hypot(mx, my) || 1;
    turnTo(e, Math.atan2(my, mx), dt);
    e.x += mx / ml * spd * dt; e.y += my / ml * spd * dt;
  }
  // separation
  const es = G.enemies;
  for (let i = 0; i < es.length; i++){
    const a = es[i];
    for (let j = i + 1; j < es.length; j++){
      const b = es[j], dx = a.x - b.x, dy = a.y - b.y, m = a.r + b.r;
      if (Math.abs(dx) > m || Math.abs(dy) > m) continue;
      const dd = Math.hypot(dx, dy);
      if (dd < m && dd > .01){ const k = (m - dd) * .25 / dd; a.x += dx * k; a.y += dy * k; b.x -= dx * k; b.y -= dy * k; }
    }
  }
}

function updateBuildings(dt){
  const rateK = 1 + G.team.turret / 100;
  for (const b of G.buildings.slice()){
    b.pop = Math.max(0, b.pop - dt * 3); b.hit = Math.max(0, b.hit - dt);
    if (G.mode !== 'wave' && b.type !== 'medic') continue;
    b.cd -= dt;
    if (b.type === 'turret'){
      const e = nearestEnemy(b.x, b.y, 170 + b.lvl * 25);
      if (e){
        const a = Math.atan2(e.y - b.y, e.x - b.x); b.ang += Math.atan2(Math.sin(a - b.ang), Math.cos(a - b.ang)) * Math.min(1, dt * 14);
        if (b.cd <= 0){
          b.cd = (.5 - b.lvl * .06) / rateK;
          const dmg = 7 * (1 + .7 * (b.lvl - 1)) * (1 + G.wave * .04);
          for (let k = 0; k < (b.lvl >= 3 ? 2 : 1); k++){
            const aa = b.ang + (k ? .08 : 0) - (b.lvl >= 3 ? .04 : 0);
            G.bullets.push({x: b.x + Math.cos(aa) * 16, y: b.y + Math.sin(aa) * 16, vx: Math.cos(aa) * 520, vy: Math.sin(aa) * 520, dmg, life: .6, pierce: 0, splash: 0, p: null, col: '#9dffb0', crit: false});
          }
          sfx('shoot');
        }
      }
    } else if (b.type === 'tesla'){
      if (b.cd <= 0){
        const first = nearestEnemy(b.x, b.y, 150 + b.lvl * 20);
        if (first){
          b.cd = 1.15 / rateK;
          let cur = first, from = {x: b.x, y: b.y - 14}; const hit = new Set();
          for (let k = 0; k < 3 + b.lvl * 2 && cur; k++){
            hit.add(cur); G.zaps.push({x1: from.x, y1: from.y, x2: cur.x, y2: cur.y, life: .16});
            const dmg = (16 + 12 * b.lvl) * (1 + G.wave * .05);
            from = {x: cur.x, y: cur.y}; const prev = cur; hurtEnemy(prev, dmg, false, null);
            let nx = null, nd = 110 * 110;
            for (const e of G.enemies) if (!hit.has(e)){ const dd = dist2(e.x, e.y, from.x, from.y); if (dd < nd){ nd = dd; nx = e; } }
            cur = nx;
          }
          sfx('zap');
        }
      }
    } else if (b.type === 'mortar'){
      if (b.cd <= 0){
        let tgt = null, bd = 0;
        for (const e of G.enemies){ const dd = dist2(e.x, e.y, b.x, b.y); if (dd < 340 * 340 && dd > 60 * 60 && e.max > bd){ bd = e.max; tgt = e; } }
        if (tgt){ b.cd = 2.4 / rateK; G.shells = G.shells || []; G.shells.push({x0: b.x, y0: b.y, x1: tgt.x, y1: tgt.y, t: 0, dur: .9, dmg: (45 + 35 * b.lvl) * (1 + G.wave * .05), r: 60 + b.lvl * 10}); sfx('place'); }
      }
    } else if (b.type === 'medic'){
      for (const p of G.players) if (!p.down && dist2(p.x, p.y, b.x, b.y) < 95 * 95 && p.hp < p.max){ p.hp = Math.min(p.max, p.hp + (5 + 4 * b.lvl) * dt); if (Math.random() < .08) burst(p.x, p.y, '#7dff9b', 1, 40, 3, .5); }
      if (G.core.hp < G.core.max && dist2(G.core.x, G.core.y, b.x, b.y) < 130 * 130 && G.mode === 'wave') G.core.hp = Math.min(G.core.max, G.core.hp + 1.2 * b.lvl * dt);
    }
  }
  if (G.shells) for (let i = G.shells.length - 1; i >= 0; i--){ const s = G.shells[i]; s.t += dt; if (s.t >= s.dur){ explode(s.x1, s.y1, s.r, s.dmg, null, '#ffcf5a'); G.shells.splice(i, 1); } }
}

function updateBullets(dt){
  for (let i = G.bullets.length - 1; i >= 0; i--){
    const b = G.bullets[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let dead = b.life <= 0 || b.x < -20 || b.y < -20 || b.x > GW * T + 20 || b.y > GH * T + 20;
    if (!dead){
      for (const e of G.enemies){
        if (b.hitSet && b.hitSet.has(e)) continue;
        if (dist2(b.x, b.y, e.x, e.y) < (e.r + 4) ** 2){
          const sp = Math.hypot(b.vx, b.vy) || 1;
          if (b.splash) explode(b.x, b.y, b.splash, b.dmg * b.splashK, b.p, b.rocket ? '#ff7a4f' : '#ffb347');
          hurtEnemy(e, b.dmg, b.crit, b.p, b.vx / sp * 40, b.vy / sp * 40);
          burst(b.x, b.y, b.col, 3, 90, 2, .25);
          if (b.pierce > 0){ b.pierce--; (b.hitSet = b.hitSet || new Set()).add(e); }
          else { dead = true; }
          break;
        }
      }
    }
    if (dead){ if (b.rocket && b.life <= 0) explode(b.x, b.y, b.splash, b.dmg * b.splashK, b.p, '#ff7a4f'); G.bullets.splice(i, 1); }
  }
  for (let i = G.ebullets.length - 1; i >= 0; i--){
    const b = G.ebullets[i]; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let dead = b.life <= 0;
    for (const p of G.players) if (!dead && !p.down && dist2(b.x, b.y, p.x, p.y) < 16 * 16){ hurtPlayer(p, b.dmg); dead = true; }
    if (!dead && dist2(b.x, b.y, G.core.x, G.core.y) < G.core.r ** 2){ hurtCore(b.dmg); dead = true; }
    if (!dead){ const t = G.bAt[idx(clamp(tileOf(b.x), 0, GW - 1), clamp(tileOf(b.y), 0, GH - 1))]; if (t && BUILD[t.type].block){ damageBuilding(t, b.dmg); dead = true; } }
    if (dead){ burst(b.x, b.y, '#ffd23f', 5, 80, 2.5, .3); G.ebullets.splice(i, 1); }
  }
}

function updateDrops(dt){
  for (let i = G.drops.length - 1; i >= 0; i--){
    const d = G.drops[i]; d.t += dt;
    if (d.fly && !d.target){ let bp = null, bd = 1e12; for (const p of G.players){ const dd = dist2(p.x, p.y, d.x, d.y); if (dd < bd){ bd = dd; bp = p; } } d.target = bp; }
    if (d.target){
      const p = d.target, dx = p.x - d.x, dy = p.y - d.y, l = Math.hypot(dx, dy) || 1, sp = 260 + d.t * 300;
      d.vx += (dx / l * sp - d.vx) * Math.min(1, dt * 8); d.vy += (dy / l * sp - d.vy) * Math.min(1, dt * 8);
      if (l < 16){
        addCoins(d.v); G.drops.splice(i, 1); G.pickN = (G.pickN || 0) + 1; G.pickT = .5; sfx('coin', G.pickN);
        G.texts.length < 80 && Math.random() < .5 && text(p.x + rnd(-10, 10), p.y - 22, '+' + Math.round(d.v), '#ffd23f', 12, .5);
        continue;
      }
    } else { d.vx *= Math.pow(.03, dt); d.vy *= Math.pow(.03, dt); }
    d.x += d.vx * dt; d.y += d.vy * dt;
    d.x = clamp(d.x, 6, GW * T - 6); d.y = clamp(d.y, 6, GH * T - 6);
    if (d.t > 25 && !d.target) d.fly = true;
  }
  G.pickT = (G.pickT || 0) - dt; if (G.pickT <= 0) G.pickN = 0;
}

function step(dt){
  G.t += dt;
  for (const p of G.players) if (p.cards) p.cardT = (p.cardT || 0) + dt;
  G.coinBump = Math.max(0, G.coinBump - dt * 4);
  // banners (one at a time)
  if (G.mode !== 'perk' && !G.banner && G.bannerQ.length) G.banner = G.bannerQ.shift();
  if (G.banner && G.mode !== 'perk'){ G.banner.life -= dt; if (G.banner.life <= 0) G.banner = null; }
  for (let i = G.texts.length - 1; i >= 0; i--){ const t = G.texts[i]; t.life -= dt; t.y += t.vy * dt; t.vy *= Math.pow(.15, dt); if (t.life <= 0) G.texts.splice(i, 1); }
  for (let i = G.parts.length - 1; i >= 0; i--){ const q = G.parts[i]; q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= Math.pow(.05, dt); q.vy *= Math.pow(.05, dt); if (q.life <= 0) G.parts.splice(i, 1); }
  for (let i = G.zaps.length - 1; i >= 0; i--){ G.zaps[i].life -= dt; if (G.zaps[i].life <= 0) G.zaps.splice(i, 1); }
  G.shake = Math.max(0, G.shake - dt * 30);
  G.core.hit = Math.max(0, G.core.hit - dt);
  if (G.mode === 'over'){ G.overT += dt; return; }
  if (G.mode === 'perk') return;
  if (G.players.some(p => p.perkQ > 0) && G.mode !== 'over'){ if (openPerks()) return; }

  if (G.mode === 'build'){
    G.phaseT += dt;
  } else if (G.mode === 'wave'){
    G.spawnT -= dt;
    if (G.spawnQ.length && G.spawnT <= 0){
      const burstN = G.wave >= 6 && Math.random() < .3 ? 3 : 1;
      for (let k = 0; k < burstN && G.spawnQ.length; k++) spawnEnemy(G.spawnQ.shift());
      G.spawnT = G.spawnGap * rnd(.6, 1.4);
    }
    if (!G.spawnQ.length && !G.enemies.length) endWave();
  }
  G.comboT -= dt; if (G.comboT <= 0) G.combo = 0;
  if (G.chest) G.chest.t += dt;
  updatePlayers(dt); updateBuildings(dt); updateEnemies(dt); updateBullets(dt); updateDrops(dt);
}

function gameOver(){
  G.mode = 'over'; G.overT = 0;
  burst(G.core.x, G.core.y, '#4fe3ff', 120, 420, 6, 1.6); burst(G.core.x, G.core.y, '#ff4b6e', 80, 300, 5, 1.4); shake(18); sfx('boom');
  const cleared = Math.max(0, G.wave - 1);
  const newBest = cleared > G.startBest;
  if (cleared > SAVE.best) SAVE.best = cleared; writeSave();
  try { if (window.BN){ BN.gameplayStop(); BN.score(cleared, 'Waves', true); if (newBest) BN.happyTime(); } } catch (e) {}
  setTimeout(() => {
    if (!G || G.mode !== 'over') return;
    $('ovTitle').textContent = 'REACTOR DOWN!';
    $('ovSub').textContent = (newBest && cleared > 0 ? '🏆 New record! ' : '') + 'You survived ' + cleared + ' wave' + (cleared === 1 ? '' : 's') + (G.np === 2 ? ' together' : '');
    const st = [['Waves cleared', cleared], ['Zombies', G.stats.kills], ['Bolts earned', G.stats.coins], ['Best combo', G.bestCombo], ['Built', G.stats.built], ['Level', G.lvl]];
    if (G.np === 2) st.push(['P1 kills', G.players[0].kills], ['P2 kills', G.players[1].kills]);
    $('ovStats').innerHTML = st.map(s => '<div><b>' + s[1] + '</b>' + s[0] + '</div>').join('');
    $('over').classList.remove('hidden');
  }, 1600);
}

/* ===================== 7. RENDERING ===================== */
let ground = null;
function buildGround(){
  ground = document.createElement('canvas'); ground.width = GW * T; ground.height = GH * T;
  const g = ground.getContext('2d');
  g.fillStyle = '#26304a'; g.fillRect(0, 0, GW * T, GH * T);
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++){
    const edge = x === 0 || y === 0 || x === GW - 1 || y === GH - 1;
    g.fillStyle = edge ? '#1a1f30' : ((x + y) & 1 ? '#2b3652' : '#28324d');
    g.fillRect(x * T, y * T, T, T);
    if (!edge && r() < .12){ g.fillStyle = '#ffffff08'; g.beginPath(); g.arc(x * T + r() * T, y * T + r() * T, 3 + r() * 6, 0, TAU); g.fill(); }
    if (!edge && r() < .05){ g.strokeStyle = '#00000030'; g.lineWidth = 2; g.beginPath(); g.moveTo(x * T + r() * T, y * T + r() * T); g.lineTo(x * T + r() * T, y * T + r() * T); g.stroke(); }
  }
  // hazard border
  g.save(); g.beginPath(); g.rect(0, 0, GW * T, GH * T); g.rect(T, T, (GW - 2) * T, (GH - 2) * T); g.clip('evenodd');
  g.strokeStyle = '#ff4b6e22'; g.lineWidth = 10;
  for (let k = -GH * T; k < GW * T + GH * T; k += 28){ g.beginPath(); g.moveTo(k, 0); g.lineTo(k + GH * T, GH * T); g.stroke(); }
  g.restore();
  g.strokeStyle = '#ff4b6e55'; g.lineWidth = 2; g.strokeRect(T, T, (GW - 2) * T, (GH - 2) * T);
  // shop pad
  const s = G.shop;
  g.fillStyle = '#3a3214'; g.fillRect(s.tx * T + 2, s.ty * T + 2, T * 2 - 4, T - 4);
  g.strokeStyle = '#ffd23f'; g.lineWidth = 3; g.setLineDash([8, 5]); g.strokeRect(s.tx * T + 4, s.ty * T + 4, T * 2 - 8, T - 8); g.setLineDash([]);
  g.fillStyle = '#ffd23f'; g.font = '900 15px "Arial Black",system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('🛒 SHOP', s.tx * T + T, s.ty * T + T / 2 + 1);
}
function resize(){
  DPR = Math.min(2, window.devicePixelRatio || 1);
  CW = Math.round(innerWidth * DPR); CH = Math.round(innerHeight * DPR);
  cv.width = CW; cv.height = CH;
  fitView(); layoutButtons();
}
function fitView(){
  const top = HUD_H * DPR, pad = 6 * DPR;
  VS = Math.min((CW - pad * 2) / (GW * T), (CH - top - pad * 2) / (GH * T));
  VX = (CW - GW * T * VS) / 2; VY = top + (CH - top - GH * T * VS) / 2;
}
addEventListener('resize', resize);

function rr(x, y, w, h, r){ ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

function drawBuilding(b, ghost){
  const x = b.x, y = b.y, s = 1 + b.pop * .25, L = b.lvl;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (b.hit > 0) ctx.filter = 'brightness(2)';
  const lv = ['#8b93a8', '#5fb4ff', '#ffd23f'][L - 1] || '#8b93a8';
  switch (b.type){
    case 'wall':
      ctx.fillStyle = '#0006'; rr(-18, -14, 38, 36, 6); ctx.fill();
      ctx.fillStyle = ['#7b6a55', '#6f7f99', '#c9a440'][L - 1]; rr(-19, -19, 38, 36, 6); ctx.fill();
      ctx.strokeStyle = '#0009'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.strokeStyle = '#00000044'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-19, -1); ctx.lineTo(19, -1); ctx.moveTo(-4, -19); ctx.lineTo(-4, -1); ctx.moveTo(8, -1); ctx.lineTo(8, 17); ctx.stroke();
      ctx.fillStyle = '#ffffff55'; for (const [a, c] of [[-14, -14], [14, -14], [-14, 12], [14, 12]]){ ctx.beginPath(); ctx.arc(a, c, 2, 0, TAU); ctx.fill(); }
      break;
    case 'turret':
      ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.arc(2, 4, 17, 0, TAU); ctx.fill();
      ctx.fillStyle = '#3b4560'; ctx.beginPath(); ctx.arc(0, 0, 17, 0, TAU); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.save(); ctx.rotate(b.ang);
      ctx.fillStyle = '#20263a'; ctx.fillRect(4, -4 - (L >= 3 ? 3 : 0), 20, 8); if (L >= 3) ctx.fillRect(4, 1, 20, 6);
      ctx.fillStyle = lv; ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fill(); ctx.strokeStyle = '#000'; ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#9dffb0'; ctx.beginPath(); ctx.arc(0, 0, 3, 0, TAU); ctx.fill();
      break;
    case 'spikes':
      ctx.fillStyle = '#00000040'; rr(-18, -18, 36, 36, 4); ctx.fill();
      ctx.fillStyle = lv; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++){ const px = -12 + i * 12, py = -10 + j * 12; ctx.beginPath(); ctx.moveTo(px - 5, py + 5); ctx.lineTo(px, py - 6); ctx.lineTo(px + 5, py + 5); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      break;
    case 'bomb':
      ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.ellipse(2, 12, 14, 6, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#d8402f'; rr(-12, -15, 24, 28, 6); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(-12, -6, 24, 5); ctx.fillStyle = '#000'; ctx.font = '900 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 0, 6);
      if (Math.sin(G.t * 10) > 0){ ctx.fillStyle = '#ff4b4b'; ctx.beginPath(); ctx.arc(0, -17, 3, 0, TAU); ctx.fill(); }
      break;
    case 'medic':
      ctx.fillStyle = '#0006'; rr(-16, -12, 36, 32, 6); ctx.fill();
      ctx.fillStyle = '#eef3f8'; rr(-17, -17, 34, 32, 6); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#ff4b6e'; ctx.fillRect(-4, -12, 8, 22); ctx.fillRect(-11, -5, 22, 8);
      if (ghost || G.players.some(p => dist2(p.x, p.y, x, y) < 130 * 130)){ ctx.strokeStyle = '#7dff9b' + (ghost ? '' : '55'); ctx.lineWidth = 2; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.arc(0, 0, 95, G.t, G.t + TAU); ctx.stroke(); ctx.setLineDash([]); }
      break;
    case 'tesla':
      ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.arc(2, 6, 15, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2e3550'; rr(-12, -2, 24, 16, 4); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#c47b3a'; for (let i = 0; i < 4; i++) ctx.fillRect(-6, -4 - i * 5, 12, 3);
      ctx.fillStyle = lv === '#8b93a8' ? '#9fe8ff' : lv; ctx.beginPath(); ctx.arc(0, -24, 7, 0, TAU); ctx.fill(); ctx.stroke();
      if (Math.random() < .3){ ctx.strokeStyle = '#bff6ff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(rnd(-14, 14), rnd(-36, -14)); ctx.stroke(); }
      break;
    case 'mortar':
      ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.arc(2, 5, 18, 0, TAU); ctx.fill();
      ctx.fillStyle = '#4c5a3a'; ctx.beginPath(); ctx.arc(0, 0, 18, 0, TAU); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#20261a'; ctx.beginPath(); ctx.arc(0, -3, 10, 0, TAU); ctx.fill();
      ctx.fillStyle = lv; ctx.beginPath(); ctx.arc(0, -3, 5, 0, TAU); ctx.fill();
      break;
  }
  ctx.restore();
  if (!ghost){
    if (L > 1){ ctx.fillStyle = '#ffd23f'; ctx.font = '900 10px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('★'.repeat(L), x, y + 22); }
    if (b.max && b.hp < b.max){ ctx.fillStyle = '#000'; ctx.fillRect(x - 16, y - 26, 32, 5); ctx.fillStyle = b.hp / b.max > .4 ? '#7dff9b' : '#ff6b6b'; ctx.fillRect(x - 15, y - 25, 30 * b.hp / b.max, 3); }
  }
}
function drawEnemy(e){
  const d = ENEMY[e.type], s = e.r, walk = Math.sin(e.wob * 1.4);
  const flash = e.hit > 0;
  ctx.save(); ctx.translate(e.x, e.y);
  ctx.fillStyle = '#0005'; ctx.beginPath(); ctx.ellipse(2, s * .55, s * 1.05, s * .5, 0, 0, TAU); ctx.fill();
  if (e.type === 'gold'){ ctx.shadowColor = '#ffcc33'; ctx.shadowBlur = 18; }
  if (e.type === 'boss'){ ctx.shadowColor = '#ff4b6e'; ctx.shadowBlur = 26; }
  ctx.rotate(e.ang);
  const skin = flash ? '#fff' : d.col, shirt = flash ? '#fff' : e.shirt;
  ctx.strokeStyle = '#000'; ctx.lineWidth = 2.2;
  // arms reaching forward (zombie style), swinging while walking
  const armL = s * (e.type === 'zip' ? 1.1 : 1.3), aw = Math.max(4, s * .36);
  for (const side of [-1, 1]){
    const sw = walk * side * s * .18;
    ctx.fillStyle = shirt; rr(-s * .1, side * s * .62 - aw / 2, armL * .55 + sw, aw, aw / 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(armL * .55 + sw + aw * .3, side * s * .62, aw * .62, 0, TAU); ctx.fill(); ctx.stroke();
  }
  // shoulders / torso
  ctx.fillStyle = shirt; ctx.beginPath(); ctx.ellipse(-s * .15, 0, s * .62, s * .95, 0, 0, TAU); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
  if (e.type === 'brute' || e.type === 'boss'){ ctx.strokeStyle = '#0006'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-s * .5, -s * .5); ctx.lineTo(-s * .1, s * .3); ctx.stroke(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2.2; }
  // head
  const hr = s * (e.type === 'brute' || e.type === 'boss' ? .55 : .62);
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(s * .12, 0, hr, 0, TAU); ctx.fill(); ctx.stroke();
  if (e.type === 'spitter'){ ctx.fillStyle = flash ? '#fff' : '#d9f26a'; ctx.beginPath(); ctx.arc(s * .12 + hr * .6, 0, hr * .45, 0, TAU); ctx.fill(); ctx.stroke(); }
  if (e.type === 'boss'){ ctx.fillStyle = '#ffd23f'; for (let k = -1; k <= 1; k++){ ctx.beginPath(); ctx.moveTo(s * .12 - hr * .7, k * hr * .55 - hr * .2); ctx.lineTo(s * .12 - hr * 1.35, k * hr * .6); ctx.lineTo(s * .12 - hr * .7, k * hr * .55 + hr * .2); ctx.fill(); ctx.stroke(); } }
  // glowing eyes
  ctx.fillStyle = e.type === 'gold' ? '#fff' : e.type === 'boss' ? '#ff4b4b' : '#ffef5a';
  const er = Math.max(1.8, hr * .2);
  ctx.beginPath(); ctx.arc(s * .12 + hr * .45, -hr * .38, er, 0, TAU); ctx.arc(s * .12 + hr * .45, hr * .38, er, 0, TAU); ctx.fill();
  // messy hair / stitches
  ctx.strokeStyle = '#0007'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(s * .12 - hr * .6, -hr * .3); ctx.lineTo(s * .12 - hr * .2, -hr * .1); ctx.moveTo(s * .12 - hr * .55, hr * .2); ctx.lineTo(s * .12 - hr * .15, hr * .35); ctx.stroke();
  ctx.restore();
  if (e.hp < e.max){ const w2 = Math.max(20, s * 2); ctx.fillStyle = '#000'; ctx.fillRect(e.x - w2 / 2 - 1, e.y - s - 11, w2 + 2, 5); ctx.fillStyle = e.type === 'boss' ? '#ff4b6e' : '#ff8a8a'; ctx.fillRect(e.x - w2 / 2, e.y - s - 10, w2 * e.hp / e.max, 3); }
}
function drawGates(){
  if (!G.gates || G.mode === 'over') return;
  const pulse = Math.sin(G.t * 6) * .5 + .5, warn = G.mode !== 'wave' || G.spawnQ.length > 0;
  if (!warn) return;
  for (const g of G.gates){
    const tiles = gateTiles(g);
    ctx.fillStyle = 'rgba(255,60,80,' + (.25 + pulse * .3) + ')';
    for (const [tx, ty] of tiles) ctx.fillRect(tx * T, ty * T, T, T);
    const [mx, my] = tiles[1], cx = mx * T + T / 2, cy = my * T + T / 2;
    const ang = [Math.PI / 2, -Math.PI / 2, 0, Math.PI][g.side];
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
    for (let k = 0; k < 2; k++){
      const o = T * (.9 + k * .7) + pulse * 8;
      ctx.fillStyle = k ? '#ff4b6e88' : '#ff4b6e'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(o + 14, 0); ctx.lineTo(o - 4, -14); ctx.lineTo(o - 4, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    ctx.font = '900 13px "Arial Black",system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = '#ff8a9a';
    const lx = cx + Math.cos(ang) * T * 2.9, ly = cy + Math.sin(ang) * T * 2.9;
    ctx.strokeText('🧟 ZOMBIES', lx, ly); ctx.fillText('🧟 ZOMBIES', lx, ly);
  }
}
function drawPlayer(p){
  const col = COLORS[p.i], bob = Math.sin(p.bob) * 1.5;
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.fillStyle = '#0006'; ctx.beginPath(); ctx.ellipse(2, 13, 14, 6, 0, 0, TAU); ctx.fill();
  if (p.down){
    ctx.globalAlpha = .6; ctx.rotate(Math.PI / 2);
  }
  if (p.hurtT > 0 && Math.sin(G.t * 40) > 0 && !p.down) ctx.globalAlpha = .5;
  ctx.translate(0, bob);
  // gun
  const a = Math.atan2(p.ay, p.ax), rc = p.recoil * 4;
  ctx.save(); ctx.rotate(a);
  ctx.fillStyle = '#1b2033'; ctx.fillRect(6 - rc, -4, 18, 8); ctx.fillStyle = WEAPONS[p.weapon].col; ctx.fillRect(18 - rc, -3, 6, 6);
  if (p.weapon === 'scatter' || p.weapon === 'rocket'){ ctx.fillStyle = '#1b2033'; ctx.fillRect(6 - rc, -6, 14, 12); }
  ctx.restore();
  // body
  ctx.fillStyle = p.flash > 0 ? '#fff' : col; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
  rr(-13, -14, 26, 26, 9); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#10142a'; rr(-9, -9, 18, 10, 4); ctx.fill();
  const ex = p.ax * 2.5, ey = p.ay * 1.5;
  ctx.fillStyle = col; ctx.fillRect(-6 + ex, -6 + ey, 4, 4); ctx.fillRect(2 + ex, -6 + ey, 4, 4);
  ctx.fillStyle = '#000'; ctx.fillRect(-2, -19, 4, 6); ctx.fillStyle = p.i ? '#ff9d3f' : '#4fe3ff'; ctx.beginPath(); ctx.arc(0, -20, 3.5, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.restore();
  // label + health
  ctx.font = '900 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (G.np === 2){ ctx.fillStyle = '#000'; ctx.fillText('P' + (p.i + 1), p.x + 1, p.y - 30); ctx.fillStyle = col; ctx.fillText('P' + (p.i + 1), p.x, p.y - 31); }
  if (!p.down){
    ctx.fillStyle = '#000'; ctx.fillRect(p.x - 16, p.y + 19, 32, 5); ctx.fillStyle = p.hp / p.max > .35 ? '#7dff9b' : '#ff6b6b'; ctx.fillRect(p.x - 15, p.y + 20, 30 * p.hp / p.max, 3);
  } else {
    ctx.strokeStyle = '#000'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(p.x, p.y, 22, -Math.PI / 2, -Math.PI / 2 + TAU * p.reviveP); ctx.stroke();
    ctx.strokeStyle = '#7dff9b'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillText(Math.ceil(p.downT) + 's', p.x, p.y - 30);
  }
}
function drawCursor(p){
  if (p.down || G.mode === 'over' || p.onShop) return;
  const {tx, ty} = targetTile(p);
  if (!inGrid(tx, ty)) return;
  const ok = buildable(tx, ty), b = G.bAt[idx(tx, ty)];
  const x = tx * T, y = ty * T;
  const type = availableBuilds()[p.sel % availableBuilds().length];
  const cost = b ? (b.lvl >= 3 ? 0 : upCost(b.type, b.lvl)) : BUILD[type].cost;
  const afford = G.coins >= cost;
  ctx.save();
  ctx.globalAlpha = .9;
  ctx.strokeStyle = !ok ? '#ff4b6e' : afford ? COLORS[p.i] : '#ff9d9d'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]); ctx.lineDashOffset = -G.t * 20;
  ctx.strokeRect(x + 2, y + 2, T - 4, T - 4); ctx.setLineDash([]);
  if (ok && !b){ ctx.globalAlpha = .45; drawBuilding({type, x: x + T / 2, y: y + T / 2, lvl: 1, pop: 0, hit: 0, ang: -Math.PI / 2}, true); }
  ctx.globalAlpha = 1;
  if (ok){
    const label = b ? (b.lvl >= 3 ? 'MAX' : '⬆ ' + cost) : String(cost);
    ctx.font = '900 11px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(label).width + 10;
    ctx.fillStyle = '#000c'; rr(x + T / 2 - w / 2, y - 10, w, 14, 5); ctx.fill();
    ctx.fillStyle = afford ? '#ffd23f' : '#ff8a8a'; ctx.fillText(label, x + T / 2, y - 3);
  }
  ctx.restore();
}
function drawCore(){
  const c = G.core, pulse = Math.sin(G.t * 3) * .5 + .5, f = c.hp / c.max;
  ctx.save(); ctx.translate(c.x, c.y);
  const night = G.mode === 'wave';
  const gr = ctx.createRadialGradient(0, 0, 10, 0, 0, 120 + pulse * 20);
  gr.addColorStop(0, night ? '#4fe3ff55' : '#4fe3ff33'); gr.addColorStop(1, '#4fe3ff00');
  ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, 140, 0, TAU); ctx.fill();
  ctx.fillStyle = '#0007'; rr(-36, -30, 76, 72, 14); ctx.fill();
  ctx.fillStyle = c.hit > 0 ? '#ff6b6b' : '#39425e'; rr(-38, -38, 76, 76, 14); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#1d2236'; ctx.beginPath(); ctx.arc(0, 0, 27, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#000'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(0, 0, 31, 0, TAU); ctx.stroke();
  ctx.strokeStyle = f > .5 ? '#7dff9b' : f > .25 ? '#ffd23f' : '#ff4b6e'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(0, 0, 31, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
  ctx.shadowColor = '#4fe3ff'; ctx.shadowBlur = 20 + pulse * 15;
  ctx.fillStyle = '#4fe3ff'; ctx.beginPath(); ctx.arc(0, 0, 13 + pulse * 3, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-3, -4, 4, 0, TAU); ctx.fill();
  ctx.rotate(G.t * .8); ctx.strokeStyle = '#4fe3ff88'; ctx.lineWidth = 2;
  for (let k = 0; k < 3; k++){ ctx.rotate(TAU / 3); ctx.beginPath(); ctx.arc(0, 0, 20, 0, .8); ctx.stroke(); }
  ctx.restore();
}
function drawChest(){
  const c = G.chest; if (!c) return;
  const bounce = Math.abs(Math.sin(G.t * 4)) * 6, s = Math.min(1, c.t * 3);
  ctx.save(); ctx.translate(c.x, c.y - bounce); ctx.scale(s, s);
  ctx.fillStyle = '#ffd23f33'; ctx.beginPath(); ctx.arc(0, bounce, 34 + Math.sin(G.t * 6) * 4, 0, TAU); ctx.fill();
  ctx.rotate(Math.sin(G.t * 9) * .06);
  ctx.fillStyle = '#9b5a2a'; rr(-16, -10, 32, 22, 4); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.fillStyle = '#c2783a'; rr(-17, -18, 34, 11, 5); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffd23f'; ctx.fillRect(-3, -12, 6, 10); ctx.strokeRect(-3, -12, 6, 10);
  ctx.restore();
  ctx.font = '900 11px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd23f'; ctx.fillText('OPEN ME!', c.x, c.y - 34);
}

function drawWorld(){
  const sk = G.shake;
  ctx.save();
  ctx.translate(VX + rnd(-sk, sk) * DPR * .5, VY + rnd(-sk, sk) * DPR * .5); ctx.scale(VS, VS);
  ctx.drawImage(ground, 0, 0);
  // flow hint arrows during build: show where monsters come from (subtle)
  for (const b of G.buildings) if (b.type === 'spikes' || b.type === 'bomb') drawBuilding(b);
  // coins
  for (const d of G.drops){
    const s = d.big ? 7 : 5;
    ctx.fillStyle = '#000a'; ctx.beginPath(); ctx.arc(d.x + 1, d.y + 2, s, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(d.x, d.y, s, 0, TAU); ctx.fill();
    ctx.fillStyle = '#b8860b'; ctx.beginPath(); ctx.arc(d.x, d.y, s * .45, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff8'; ctx.fillRect(d.x - s * .55, d.y - s * .7, 2, 2);
  }
  drawGates();
  drawCore();
  drawChest();
  for (const b of G.buildings) if (b.type !== 'spikes' && b.type !== 'bomb') drawBuilding(b);
  for (const p of G.players) drawCursor(p);
  for (const e of G.enemies) drawEnemy(e);
  for (const p of G.players) drawPlayer(p);
  // bullets
  for (const b of G.bullets){
    ctx.strokeStyle = b.col; ctx.lineCap = 'round';
    if (b.rail){ ctx.lineWidth = 5; ctx.shadowColor = b.col; ctx.shadowBlur = 12; }
    else ctx.lineWidth = b.rocket ? 7 : b.crit ? 5 : 3.5;
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * (b.rail ? .03 : .018), b.y - b.vy * (b.rail ? .03 : .018)); ctx.stroke();
    ctx.shadowBlur = 0;
  }
  for (const b of G.ebullets){ ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.x, b.y, 5, 0, TAU); ctx.fill(); ctx.stroke(); }
  if (G.shells) for (const s of G.shells){
    const k = s.t / s.dur, x = s.x0 + (s.x1 - s.x0) * k, y = s.y0 + (s.y1 - s.y0) * k - Math.sin(k * Math.PI) * 90;
    ctx.strokeStyle = '#ff4b6e66'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x1, s.y1, s.r * (1 - k * .3), 0, TAU); ctx.stroke();
    ctx.fillStyle = '#20261a'; ctx.beginPath(); ctx.arc(x, y, 6, 0, TAU); ctx.fill();
  }
  // zaps
  for (const z of G.zaps){
    ctx.strokeStyle = '#bff6ff'; ctx.lineWidth = 3; ctx.shadowColor = '#4fe3ff'; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.moveTo(z.x1, z.y1);
    for (let k = 1; k < 5; k++){ const f = k / 5; ctx.lineTo(z.x1 + (z.x2 - z.x1) * f + rnd(-8, 8), z.y1 + (z.y2 - z.y1) * f + rnd(-8, 8)); }
    ctx.lineTo(z.x2, z.y2); ctx.stroke(); ctx.shadowBlur = 0;
  }
  // particles
  for (const q of G.parts){
    const a = clamp(q.life / q.max, 0, 1);
    if (q.ring){ ctx.strokeStyle = q.col; ctx.globalAlpha = a; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(q.x, q.y, q.ring * (1.2 - a * .6), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; continue; }
    ctx.globalAlpha = a; ctx.fillStyle = q.col; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
  }
  ctx.globalAlpha = 1;
  // night tint
  if (G.mode === 'wave' || (G.mode === 'perk' && G.prevMode === 'wave') || G.mode === 'over'){
    const vg = ctx.createRadialGradient(G.core.x, G.core.y, 60, G.core.x, G.core.y, Math.max(GW, GH) * T * .7);
    vg.addColorStop(0, '#05082030'); vg.addColorStop(1, '#050820b0');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, GW * T, GH * T);
  }
  // floating texts
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const t of G.texts){
    const a = clamp(t.life / t.max * 2, 0, 1), pop = 1 + Math.max(0, (t.life / t.max - .8)) * 2;
    ctx.globalAlpha = a; ctx.font = '900 ' + Math.round(t.size * pop) + 'px "Arial Black",system-ui';
    ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.strokeText(t.s, t.x, t.y); ctx.fillStyle = t.c; ctx.fillText(t.s, t.x, t.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawHUD(){
  const d = DPR, H = HUD_H * d;
  ctx.fillStyle = '#0b0e1cdd'; ctx.fillRect(0, 0, CW, H);
  ctx.fillStyle = '#000'; ctx.fillRect(0, H - 2 * d, CW, 2 * d);
  // XP bar along the bottom of the HUD
  ctx.fillStyle = '#1b2240'; ctx.fillRect(0, H - 7 * d, CW, 5 * d);
  ctx.fillStyle = '#4fe3ff'; ctx.fillRect(0, H - 7 * d, CW * G.xp / G.xpNeed, 5 * d);
  const narrow = CW / d < 520;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  // coins
  const bump = 1 + G.coinBump * .25;
  ctx.save(); ctx.translate(14 * d, H / 2 - 3 * d); ctx.scale(bump, bump);
  ctx.font = (24 * d) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; ctx.fillText('🔩', 0, 0);
  ctx.font = '900 ' + (24 * d) + 'px "Arial Black",system-ui'; ctx.fillStyle = '#ffd23f'; ctx.fillText(Math.floor(G.coins), 32 * d, 2 * d);
  ctx.restore();
  // wave + timer in the middle
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff'; ctx.font = '900 ' + (narrow ? 15 : 18) * d + 'px "Arial Black",system-ui';
  let mid = 'WAVE ' + Math.max(1, G.wave);
  if (G.mode === 'build' || (G.mode === 'perk' && G.prevMode === 'build')) mid = narrow ? 'BUILD · W' + (G.wave + 1) + ' next' : 'BUILD PHASE · WAVE ' + (G.wave + 1) + ' NEXT';
  else if (G.mode === 'wave' || G.mode === 'perk'){ const left = G.spawnQ.length + G.enemies.length; mid = 'WAVE ' + G.wave + (narrow ? ' · ' : ' · ') + left + ' left'; }
  ctx.fillText(mid, CW / 2, H / 2 - 9 * d);
  ctx.font = '800 ' + 11 * d + 'px system-ui'; ctx.fillStyle = '#4fe3ff'; ctx.fillText('LEVEL ' + G.lvl + (SAVE.best && !narrow ? '   ·   BEST ' + SAVE.best + ' WAVES' : ''), CW / 2, H / 2 + 10 * d);
  // reactor health
  const bw = (narrow ? 90 : 160) * d, bx = CW - bw - 14 * d - (touchMode ? 0 : 0), by = H / 2 - 9 * d;
  ctx.textAlign = 'right'; ctx.font = '800 ' + 10 * d + 'px system-ui'; ctx.fillStyle = '#9fb0d8'; ctx.fillText('REACTOR', bx + bw, by - 6 * d);
  ctx.fillStyle = '#000'; rr(bx - 2 * d, by + 2 * d, bw + 4 * d, 16 * d, 6 * d); ctx.fill();
  const f = G.core.hp / G.core.max;
  ctx.fillStyle = f > .5 ? '#7dff9b' : f > .25 ? '#ffd23f' : '#ff4b6e'; rr(bx, by + 4 * d, Math.max(4 * d, bw * f), 12 * d, 5 * d); ctx.fill();
  ctx.fillStyle = '#000'; ctx.font = '900 ' + 10 * d + 'px system-ui'; ctx.textAlign = 'center'; ctx.fillText(Math.ceil(G.core.hp) + ' / ' + G.core.max, bx + bw / 2, by + 10.5 * d);
  // combo
  if (G.combo >= 3){
    const s = 1 + Math.min(.6, G.combo / 80) + (G.comboT > 2.2 ? .2 : 0);
    ctx.save(); ctx.translate(CW / 2, H + 26 * d); ctx.scale(s, s);
    ctx.font = '900 ' + 20 * d + 'px "Arial Black",system-ui'; ctx.textAlign = 'center';
    ctx.lineWidth = 5 * d; ctx.strokeStyle = '#000'; const txt = G.combo + 'x COMBO';
    ctx.strokeText(txt, 0, 0); ctx.fillStyle = G.combo >= 50 ? '#ff4bd8' : G.combo >= 25 ? '#ff9d3f' : '#ffd23f'; ctx.fillText(txt, 0, 0);
    ctx.fillStyle = '#000a'; ctx.fillRect(-50 * d, 12 * d, 100 * d, 4 * d); ctx.fillStyle = '#fff'; ctx.fillRect(-50 * d, 12 * d, 100 * d * clamp(G.comboT / 2.4, 0, 1), 4 * d);
    ctx.restore();
  }
}
function drawPlayerPanels(){
  const d = DPR;
  for (const p of G.players){
    const r = playerRegion(p.i);
    if (p.onShop && !p.down){ drawShop(p, r); continue; }
    if (touchMode) continue;
    // small build hint near the bottom corner of the player's side
    const type = availableBuilds()[p.sel % availableBuilds().length], def = BUILD[type];
    const left = G.np === 1 || p.i === 0;
    const k = KEYMAP[p.i];
    const txt = def.emo + ' ' + def.name + '  ' + def.cost + '🔩';
    const hint = G.np === 1 ? '[Q] switch  [E] build' : p.i === 0 ? '[Q] switch  [E] build' : '[R-Shift] switch  [Enter] build';
    void k;
    ctx.font = '900 ' + 14 * d + 'px system-ui'; const w = Math.max(ctx.measureText(txt).width, ctx.measureText(hint).width * .8) + 24 * d;
    const x = left ? 10 * d : CW - w - 10 * d, y = CH - 52 * d;
    ctx.fillStyle = '#0b0e1cd0'; rr(x, y, w, 44 * d, 10 * d); ctx.fill(); ctx.strokeStyle = COLORS[p.i]; ctx.lineWidth = 2 * d; ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(txt, x + 12 * d, y + 15 * d);
    ctx.font = '700 ' + 11 * d + 'px system-ui'; ctx.fillStyle = '#9fb0d8'; ctx.fillText(hint, x + 12 * d, y + 32 * d);
  }
}
function drawShop(p, r){
  const d = DPR, items = shopItems(p), n = items.length;
  p.shopIdx = p.shopIdx % n;
  const rowH = Math.min(30 * d, (r.h - HUD_H * d - 70 * d) / (n + 1.6));
  const w = Math.min(300 * d, r.w - 20 * d), h = rowH * n + 46 * d;
  let x = r.x + (r.w - w) / 2, y = r.y + r.h - h - 10 * d;
  // put the list on the half of the player's area that the player is not standing in
  const topY = Math.max(r.y, HUD_H * d) + 8 * d, botY = r.y + r.h - h - 10 * d - (touchMode ? Math.min(CW, CH) * .11 + 30 * d : 0);
  const py = VY + p.y * VS;
  y = py > r.y + r.h / 2 ? topY : Math.max(topY, botY);
  if (py <= r.y + r.h / 2 && y < py + 30 * d) y = Math.max(y, Math.min(r.y + r.h - h - 4 * d, py + 40 * d));
  ctx.fillStyle = '#0b0e1cf0'; rr(x, y, w, h, 12 * d); ctx.fill(); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3 * d; ctx.stroke();
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.font = '900 ' + 14 * d + 'px "Arial Black",system-ui'; ctx.fillStyle = '#ffd23f';
  ctx.fillText((G.np === 2 ? 'P' + (p.i + 1) + ' ' : '') + '🛒 SHOP', x + 12 * d, y + 16 * d);
  ctx.font = '700 ' + 10 * d + 'px system-ui'; ctx.fillStyle = '#9fb0d8'; ctx.textAlign = 'right';
  ctx.fillText(touchMode ? '◀▶ switch · ● buy' : (p.i === 0 || G.np === 1 ? '[Q] next · [E] buy' : '[R-Shift] next · [Enter] buy'), x + w - 12 * d, y + 16 * d);
  for (let k = 0; k < n; k++){
    const it = items[k], ry = y + 32 * d + k * rowH, sel = k === p.shopIdx;
    if (sel){ ctx.fillStyle = '#ffd23f33'; rr(x + 6 * d, ry, w - 12 * d, rowH - 2 * d, 7 * d); ctx.fill(); ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2 * d; ctx.stroke(); }
    ctx.textAlign = 'left'; ctx.font = '800 ' + Math.min(13 * d, rowH * .45) + 'px system-ui'; ctx.fillStyle = '#fff';
    ctx.fillText(it.emo + '  ' + it.name + (it.lvl ? '  (' + it.lvl + ')' : ''), x + 14 * d, ry + rowH / 2);
    ctx.textAlign = 'right';
    let rt = it.state === 'equipped' ? 'IN HAND' : it.state === 'owned' ? 'EQUIP' : it.state === 'max' ? 'MAX' : it.state === 'full' ? 'FULL' : it.cost + ' 🔩';
    ctx.fillStyle = it.state === 'buy' ? (G.coins >= it.cost ? '#ffd23f' : '#ff8a8a') : '#7dff9b';
    ctx.fillText(rt, x + w - 14 * d, ry + rowH / 2);
  }
}
function drawBanner(){
  const b = G.banner; if (!b) return;
  const d = DPR, k = b.life / b.max, inT = Math.min(1, (1 - k) * b.max * 5), outT = Math.min(1, b.life * 4);
  const a = Math.min(inT, outT), s = .6 + .4 * inT + (1 - outT) * .1;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(CW / 2, CH * .36); ctx.scale(s, s);
  const big = Math.min(46 * d, CW / (b.t.length * .72 + 2));
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 ' + big + 'px "Arial Black",system-ui';
  ctx.lineWidth = 8 * d; ctx.strokeStyle = '#000'; ctx.strokeText(b.t, 0, 0); ctx.fillStyle = b.c; ctx.fillText(b.t, 0, 0);
  if (b.s){ ctx.font = '800 ' + Math.min(17 * d, CW / (b.s.length * .6 + 2)) + 'px system-ui'; ctx.lineWidth = 5 * d; ctx.strokeText(b.s, 0, big * .75); ctx.fillStyle = '#fff'; ctx.fillText(b.s, 0, big * .75); }
  ctx.restore();
}
function cardRects(p){
  const r = playerRegion(p.i), d = DPR;
  const top = r.y + (r.y === 0 ? HUD_H * d : 0) + 40 * d, h = r.h - (top - r.y) - 16 * d;
  const cw = Math.min(170 * d, (r.w - 40 * d) / 3), ch = Math.min(220 * d, h - 10 * d, cw * 1.45);
  const gx = r.x + (r.w - cw * 3 - 20 * d) / 2, gy = top + (h - ch) / 2;
  return [0, 1, 2].map(k => ({x: gx + k * (cw + 10 * d), y: gy, w: cw, h: ch}));
}
function tapCards(x, y){
  for (const p of G.players){
    if (!p.cards) continue;
    const rs = cardRects(p);
    for (let k = 0; k < 3; k++){ const c = rs[k]; if (x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h){ if (p.pickIdx === k || !touchMode) choosePerk(p, k); else { p.pickIdx = k; sfx('card'); } return; } }
  }
}
function drawPerks(){
  const d = DPR;
  ctx.fillStyle = '#05071299'; ctx.fillRect(0, HUD_H * d, CW, CH);
  for (const p of G.players){
    const r = playerRegion(p.i), rs = cardRects(p);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const ty = rs[0].y - 20 * d;
    if (!p.cards){ ctx.font = '900 ' + 18 * d + 'px "Arial Black",system-ui'; ctx.fillStyle = '#7dff9b'; ctx.fillText('✓ ' + (G.np === 2 ? 'P' + (p.i + 1) + ' ' : '') + 'ready – waiting…', r.x + r.w / 2, r.y + r.h / 2); continue; }
    ctx.font = '900 ' + 18 * d + 'px "Arial Black",system-ui'; ctx.lineWidth = 5 * d; ctx.strokeStyle = '#000';
    const head = (G.np === 2 ? 'P' + (p.i + 1) + ': ' : '') + 'PICK A PERK';
    ctx.strokeText(head, r.x + r.w / 2, ty); ctx.fillStyle = COLORS[p.i]; ctx.fillText(head, r.x + r.w / 2, ty);
    for (let k = 0; k < 3; k++){
      const c = p.cards[k], q = rs[k], sel = k === p.pickIdx;
      const appear = clamp((p.cardT - k * .08) * 5, 0, 1);
      if (appear <= 0) continue;
      ctx.save(); ctx.translate(q.x + q.w / 2, q.y + q.h / 2 - (sel ? 8 * d : 0)); ctx.scale(appear * (sel ? 1.06 : 1), appear * (sel ? 1.06 : 1));
      const rc = ['#c9d3e8', '#4fa8ff', '#d58cff'][c.rar];
      if (c.rar === 2){ ctx.shadowColor = '#d58cff'; ctx.shadowBlur = 25 * d; }
      ctx.fillStyle = '#151b2e'; rr(-q.w / 2, -q.h / 2, q.w, q.h, 14 * d); ctx.fill(); ctx.shadowBlur = 0;
      ctx.lineWidth = (sel ? 5 : 3) * d; ctx.strokeStyle = sel ? '#fff' : rc; ctx.stroke();
      ctx.fillStyle = rc; rr(-q.w / 2 + 5 * d, -q.h / 2 + 5 * d, q.w - 10 * d, 18 * d, 8 * d); ctx.fill();
      ctx.fillStyle = '#000'; ctx.font = '900 ' + 10 * d + 'px system-ui'; ctx.fillText(['COMMON', 'RARE', 'EPIC'][c.rar], 0, -q.h / 2 + 14 * d);
      ctx.font = Math.min(44 * d, q.w * .35) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; ctx.fillText(c.pk.emo, 0, -q.h * .12);
      ctx.fillStyle = '#fff'; ctx.font = '900 ' + Math.min(14 * d, q.w / 9) + 'px "Arial Black",system-ui'; ctx.fillText(c.pk.name, 0, q.h * .14);
      ctx.fillStyle = '#c9d3e8'; ctx.font = '700 ' + Math.min(12 * d, q.w / 11) + 'px system-ui';
      wrapText(c.pk.txt(c.v), 0, q.h * .27, q.w - 14 * d, 14 * d);
      ctx.restore();
    }
    const hint = touchMode ? 'Tap a card twice' : (G.np === 1 || p.i === 0 ? '[A] [D] choose · [E] take' : '[←] [→] choose · [Enter] take');
    ctx.font = '700 ' + 12 * d + 'px system-ui'; ctx.fillStyle = '#9fb0d8'; ctx.fillText(hint, r.x + r.w / 2, rs[0].y + rs[0].h + 16 * d);
  }
}
function wrapText(s, x, y, maxW, lh){
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words){ const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > maxW && line){ ctx.fillText(line, x, yy); line = w; yy += lh; } else line = t; }
  if (line) ctx.fillText(line, x, yy);
}
function drawTouch(){
  if (!touchMode) return;
  const d = DPR;
  for (let i = 0; i < G.np; i++){
    const s = TOUCH.sticks[i];
    if (s){ ctx.fillStyle = '#ffffff18'; ctx.beginPath(); ctx.arc(s.ox, s.oy, 50 * d, 0, TAU); ctx.fill(); ctx.strokeStyle = COLORS[i] + '88'; ctx.lineWidth = 2 * d; ctx.stroke(); ctx.fillStyle = COLORS[i] + 'aa'; ctx.beginPath(); ctx.arc(s.x, s.y, 22 * d, 0, TAU); ctx.fill(); }
  }
  for (const b of TOUCH.btns){
    const p = G.players[b.p]; if (!p) continue;
    b.on = Math.max(0, (b.on || 0) - 1 / 60);
    ctx.fillStyle = b.on > 0 ? '#ffffff55' : '#0b0e1c99'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = COLORS[b.p]; ctx.lineWidth = 3 * d; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (b.k === 'place'){
      let lab = 'BUILD', sub = '';
      if (p.onShop){ lab = 'BUY'; }
      else { const tp = availableBuilds()[p.sel % availableBuilds().length]; sub = BUILD[tp].emo; const t = targetTile(p); if (inGrid(t.tx, t.ty) && G.bAt[idx(t.tx, t.ty)]) lab = 'UPGRADE'; }
      ctx.font = Math.round(b.r * .55) + 'px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; if (sub) ctx.fillText(sub, b.x, b.y - b.r * .18);
      ctx.fillStyle = '#fff'; ctx.font = '900 ' + Math.round(b.r * (lab.length > 5 ? .24 : .3)) + 'px system-ui'; ctx.fillText(lab, b.x, b.y + (sub ? b.r * .42 : 0));
    } else {
      ctx.fillStyle = '#fff'; ctx.font = '900 ' + Math.round(b.r * .55) + 'px system-ui'; ctx.fillText('⟳', b.x, b.y + 1);
    }
  }
  if (G.mode === 'build' && TOUCH.start){
    const s = TOUCH.start; ctx.fillStyle = '#ff9d3f'; rr(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h, 12 * d); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 3 * d; ctx.stroke();
    ctx.fillStyle = '#1a1206'; ctx.font = '900 ' + 15 * d + 'px "Arial Black",system-ui'; ctx.textAlign = 'center'; ctx.fillText('▶ START WAVE', s.x, s.y + 1);
  }
  if (TOUCH.pause){ const p = TOUCH.pause; ctx.fillStyle = '#0b0e1caa'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(p.x - 6 * d, p.y - 7 * d, 4 * d, 14 * d); ctx.fillRect(p.x + 2 * d, p.y - 7 * d, 4 * d, 14 * d); }
}
function drawBuildHintKeys(){
  if (touchMode || G.mode !== 'build') return;
  const d = DPR;
  ctx.font = '800 ' + 12 * d + 'px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffffaa';
  const pulse = .7 + Math.sin(G.t * 5) * .3; ctx.globalAlpha = pulse; ctx.font = '900 ' + 15 * d + 'px "Arial Black",system-ui'; ctx.fillStyle = '#ff9d3f';
  ctx.fillText('Ready? Press SPACE to start wave ' + (G.wave + 1), CW / 2, HUD_H * d + 18 * d); ctx.globalAlpha = 1;
}
function render(){
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  ctx.fillStyle = '#0b0d16'; ctx.fillRect(0, 0, CW, CH);
  if (!G) return;
  drawWorld();
  drawHUD();
  drawBuildHintKeys();
  if (G.mode !== 'perk') drawPlayerPanels();
  drawTouch();
  if (G.mode === 'perk') drawPerks(); else drawBanner();
}

/* ===================== 8. UI AND LOOP ===================== */
function hideOv(){ for (const id of ['menu', 'help', 'pause', 'over']) $(id).classList.add('hidden'); }
function showMenu(){
  hideOv(); $('menu').classList.remove('hidden'); G = null; paused = false;
  $('best').textContent = SAVE.best ? '🏆 Best: ' + SAVE.best + ' wave' + (SAVE.best === 1 ? '' : 's') + ' survived' : '';
}
function start(np){
  audioInit(); hideOv(); paused = false;
  newGame(np); buildGround(); resize();
  cv.focus();
}
function togglePause(){
  if (!G || G.mode === 'over') return;
  paused = !paused;
  $('pause').classList.toggle('hidden', !paused);
  $('bMute').textContent = 'SOUND: ' + (muted ? 'OFF' : 'ON');
}
$('b2p').onclick = () => start(2);
$('b1p').onclick = () => start(1);
$('bHelp').onclick = () => { hideOv(); $('help').classList.remove('hidden'); };
$('bHelpOk').onclick = () => { if (G) { $('help').classList.add('hidden'); } else showMenu(); };
$('bResume').onclick = () => togglePause();
$('bQuit').onclick = () => { try { if (window.BN) BN.gameplayStop(); } catch (e) {} showMenu(); };
$('bMute').onclick = () => { muted = !muted; if (AU.out) AU.out.gain.value = muted ? 0 : .45; $('bMute').textContent = 'SOUND: ' + (muted ? 'OFF' : 'ON'); };
$('bAgain').onclick = () => start(G ? G.np : 2);
$('bMenu').onclick = () => showMenu();

let last = performance.now(), acc = 0, FREEZE = false;
function frame(now){
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  if (G && !paused && !FREEZE){
    acc += dt;
    let n = 0;
    while (acc >= 1 / 60 && n < 6){ step(1 / 60); acc -= 1 / 60; n++; }
    if (n >= 6) acc = 0;
  }
  render();
}
if (('ontouchstart' in window) && matchMedia('(pointer: coarse)').matches){ touchMode = true; document.body.classList.add('touch'); }
resize();
loadSave();
showMenu();
requestAnimationFrame(frame);
// test hook
window.__bb = {get G(){ return G; }, start, step, startWave, render, tryPlace, freeze(v){ FREEZE = !!v; }};

if (window.BN){
  BN.ready(() => { loadSave(); if (!G) showMenu(); try { BN.loaded(); } catch (e) {} });
  BN.onMute(m => { muted = !!m; if (AU.out) AU.out.gain.value = muted ? 0 : .45; });
  BN.onPause(p => { if (p && G && !paused && G.mode !== 'over') togglePause(); });
}
