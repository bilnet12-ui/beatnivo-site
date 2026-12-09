/* Chalkline Clash, a Beatnivo Original. (c) Beatnivo Games. All rights reserved. */
(() => {
'use strict';
const $ = (id) => document.getElementById(id);
const W = 1280, H = 720, DT = 1 / 60, GRAV = 2300, TAU = Math.PI * 2;
const C = { blue: '#2459F5', mid: '#101D3D', sun: '#FFCA42', mint: '#38D9C5', coral: '#FF795F', ink: '#F4F6FB', deep: '#0A1330' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------------- content ---------------- */
const ROSTER = [
  { id: 'volt', name: 'Volt', color: C.blue, trim: '#A9C0FF', acc: 'band', speed: 1.12, power: 0.95, jump: 1, special: 'dash', sname: 'Volt Dash', desc: 'Fast mover. Special: lightning dash' },
  { id: 'sunny', name: 'Sunny', color: C.sun, trim: '#FFF1BF', acc: 'spikes', speed: 1, power: 1, jump: 1.1, special: 'rise', sname: 'Sun Rise', desc: 'High jumper. Special: rising uppercut' },
  { id: 'mint', name: 'Mint', color: C.mint, trim: '#C6FFF7', acc: 'cap', speed: 0.97, power: 1.04, jump: 0.98, special: 'wave', sname: 'Tide Wave', desc: 'Steady. Special: ground shockwave' },
  { id: 'coral', name: 'Coral', color: C.coral, trim: '#FFD5CC', acc: 'bun', speed: 1, power: 1.06, jump: 0.96, special: 'flare', sname: 'Flare', desc: 'Heavy hitter. Special: fireball' }
];
/* platform: [x1, x2, y, solid] (solid = ground you can not drop through) */
const ARENAS = [
  { id: 'rooftop', name: 'Rooftop', plats: [[190, 1090, 600, 1], [330, 560, 450], [720, 950, 450], [540, 740, 305]], spawn: [400, 880], walls: false },
  { id: 'bridges', name: 'Split Bridge', plats: [[110, 560, 595, 1], [720, 1170, 595, 1], [545, 735, 445], [170, 370, 410], [910, 1110, 410]], spawn: [330, 950], walls: false },
  { id: 'dojo', name: 'Dojo', plats: [[60, 1220, 625, 1], [250, 480, 460], [800, 1030, 460], [545, 735, 320]], spawn: [400, 880], walls: true }
];
const MOVES = {
  jab:   { s: 4, a: 3, r: 8, dmg: 5, kb: [170, -60], box: [14, -86, 46, 24], pose: 'jab', wind: 'pull', hs: 4, next: 'cross' },
  cross: { s: 5, a: 3, r: 10, dmg: 6, kb: [210, -80], box: [14, -86, 50, 24], pose: 'cross', wind: 'pull', hs: 4, next: 'hook' },
  hook:  { s: 7, a: 4, r: 16, dmg: 8, kb: [520, -280], box: [10, -94, 52, 32], pose: 'hook', wind: 'pullBig', hs: 7 },
  upper: { s: 6, a: 5, r: 16, dmg: 9, kb: [150, -780], box: [4, -134, 46, 64], pose: 'upper', wind: 'crouch', hs: 7 },
  kick:  { s: 9, a: 4, r: 16, dmg: 11, kb: [560, -240], box: [18, -66, 62, 30], pose: 'kick', wind: 'chamber', hs: 7 },
  airp:  { s: 4, a: 5, r: 9, dmg: 6, kb: [260, -160], box: [10, -92, 48, 32], pose: 'cross', wind: 'pull', hs: 4, air: true },
  dive:  { s: 5, a: 22, r: 10, dmg: 9, kb: [380, -220], box: [6, -46, 48, 44], pose: 'dive', wind: 'chamber', hs: 6, air: true },
  staff: { s: 6, a: 5, r: 12, dmg: 10, kb: [470, -230], box: [4, -116, 100, 76], pose: 'staff', wind: 'staffUp', hs: 7, wpn: 1 },
  sword: { s: 4, a: 4, r: 9, dmg: 12, kb: [430, -210], box: [4, -112, 88, 66], pose: 'staff', wind: 'staffUp', hs: 7, wpn: 1 },
  hammer: { s: 15, a: 5, r: 20, dmg: 19, kb: [780, -440], box: [-6, -140, 104, 142], pose: 'slam', wind: 'staffUp', hs: 12, wpn: 1 },
  toss:  { s: 6, a: 1, r: 12, dmg: 0, pose: 'cross', wind: 'pullBig', proj: 'weapon', wpn: 1 },
  beamS: { s: 18, a: 1, r: 18, dmg: 0, pose: 'shoot', wind: 'shoot', proj: 'weapon', wpn: 1 },
  shoot: { s: 5, a: 1, r: 12, dmg: 0, pose: 'shoot', wind: 'pull', proj: 'weapon', wpn: 1 },
  dash:  { s: 8, a: 14, r: 16, dmg: 16, kb: [660, -300], box: [-10, -104, 70, 84], pose: 'dashS', wind: 'crouch', hs: 9, sp: 1 },
  rise:  { s: 5, a: 16, r: 18, dmg: 17, kb: [220, -920], box: [-4, -144, 56, 116], pose: 'upper', wind: 'crouch', hs: 9, sp: 1 },
  wave:  { s: 12, a: 1, r: 20, dmg: 0, pose: 'slam', wind: 'staffUp', proj: 'wave', sp: 1 },
  flare: { s: 10, a: 1, r: 18, dmg: 0, pose: 'shoot', wind: 'pullBig', proj: 'flare', sp: 1 }
};
/* Weapons come from prize boxes. Tier: 0 common, 1 rare, 2 epic, 3 legendary. */
const WEAPONS = {
  staff:     { name: 'Staff', tier: 0, uses: 10, move: 'staff', reach: 105 },
  blaster:   { name: 'Blaster', tier: 0, uses: 7, move: 'shoot', proj: 'bolt', range: 700 },
  sword:     { name: 'Sword', tier: 1, uses: 9, move: 'sword', reach: 95 },
  boomerang: { name: 'Boomerang', tier: 1, uses: 5, move: 'toss', proj: 'boomer', range: 560 },
  hammer:    { name: 'Hammer', tier: 2, uses: 5, move: 'hammer', reach: 100 },
  bomb:      { name: 'Bombs', tier: 2, uses: 3, move: 'toss', proj: 'bomb', range: 460 },
  beam:      { name: 'Beam Cannon', tier: 3, uses: 2, move: 'beamS', proj: 'beam', range: 1200 }
};
const TIERS = [
  { name: 'COMMON', color: '#38D9C5', w: 44 },
  { name: 'RARE', color: '#5C86FF', w: 30 },
  { name: 'EPIC', color: '#FF795F', w: 19 },
  { name: 'LEGENDARY', color: '#FFCA42', w: 7 }
];
function rollWeapon() {
  let r = Math.random() * TIERS.reduce((a, t) => a + t.w, 0), tier = 0;
  for (let i = 0; i < TIERS.length; i++) { r -= TIERS[i].w; if (r <= 0) { tier = i; break; } }
  const list = Object.keys(WEAPONS).filter((k) => WEAPONS[k].tier === tier);
  return pick(list);
}
/* Poses: absolute segment angles, 0 = straight down, PI/2 = forward, PI = up. */
const P = {
  idle:    { lean: 0.12, aF1: 0.9, aF2: 2.6, aB1: 0.5, aB2: 2.3, lF1: 0.35, lF2: 0.05, lB1: -0.3, lB2: -0.05 },
  rise:    { lean: 0.05, aF1: 1.6, aF2: 2.3, aB1: -0.6, aB2: 0.2, lF1: 0.95, lF2: -0.1, lB1: -0.2, lB2: -0.9 },
  fall:    { lean: 0, aF1: 2.2, aF2: 2.6, aB1: -2.0, aB2: -2.4, lF1: 0.35, lF2: 0.1, lB1: -0.3, lB2: -0.45 },
  block:   { lean: -0.05, aF1: 1.25, aF2: 2.95, aB1: 1.0, aB2: 2.75, lF1: 0.65, lF2: -0.35, lB1: -0.5, lB2: -0.95 },
  pull:    { lean: 0.02, aF1: 0.2, aF2: 2.7, aB1: 0.4, aB2: 2.4, lF1: 0.45, lF2: 0.15, lB1: -0.4, lB2: -0.15 },
  pullBig: { lean: -0.12, aF1: -0.4, aF2: 1.6, aB1: 0.6, aB2: 2.5, lF1: 0.5, lF2: 0.2, lB1: -0.45, lB2: -0.25 },
  jab:     { lean: 0.22, aF1: 1.57, aF2: 1.57, aB1: 0.6, aB2: 2.4, lF1: 0.55, lF2: 0.3, lB1: -0.45, lB2: -0.2 },
  cross:   { lean: 0.32, aF1: 0.7, aF2: 2.4, aB1: 1.55, aB2: 1.57, lF1: 0.6, lF2: 0.3, lB1: -0.5, lB2: -0.25 },
  hook:    { lean: 0.38, aF1: 1.75, aF2: 1.45, aB1: 0.4, aB2: 2.2, lF1: 0.65, lF2: 0.35, lB1: -0.5, lB2: -0.3 },
  crouch:  { lean: 0.25, aF1: 0.5, aF2: 1.9, aB1: 0.3, aB2: 2.0, lF1: 0.9, lF2: -0.4, lB1: -0.4, lB2: -1.1 },
  upper:   { lean: -0.12, aF1: 2.75, aF2: 3.05, aB1: 0.3, aB2: 1.8, lF1: 0.4, lF2: 0.1, lB1: -0.35, lB2: -0.3 },
  chamber: { lean: -0.2, aF1: 0.8, aF2: 2.3, aB1: -0.6, aB2: -0.2, lF1: 1.45, lF2: 0.15, lB1: -0.1, lB2: 0 },
  kick:    { lean: -0.48, aF1: 0.7, aF2: 2.2, aB1: -0.9, aB2: -0.4, lF1: 1.65, lF2: 1.6, lB1: -0.15, lB2: 0 },
  dive:    { lean: -0.3, aF1: -1.1, aF2: -0.9, aB1: -1.6, aB2: -1.2, lF1: 0.8, lF2: 0.8, lB1: -0.2, lB2: -1.4 },
  staffUp: { lean: -0.2, aF1: 2.6, aF2: 2.9, aB1: 2.4, aB2: 2.8, lF1: 0.45, lF2: 0.15, lB1: -0.4, lB2: -0.15 },
  staff:   { lean: 0.35, aF1: 1.9, aF2: 1.6, aB1: 1.7, aB2: 1.5, lF1: 0.65, lF2: 0.35, lB1: -0.5, lB2: -0.3 },
  shoot:   { lean: 0.1, aF1: 1.57, aF2: 1.57, aB1: 1.35, aB2: 1.6, lF1: 0.5, lF2: 0.25, lB1: -0.45, lB2: -0.2 },
  dashS:   { lean: 0.75, aF1: 1.6, aF2: 1.6, aB1: -1.4, aB2: -1.4, lF1: 0.95, lF2: 0.5, lB1: -0.85, lB2: -0.55 },
  slam:    { lean: 0.65, aF1: 0.25, aF2: 0.2, aB1: 0.1, aB2: 0.1, lF1: 0.95, lF2: -0.1, lB1: -0.6, lB2: -1.25 },
  hurt:    { lean: -0.55, aF1: -0.6, aF2: -0.2, aB1: -1.0, aB2: -0.6, lF1: 0.4, lF2: 0.6, lB1: -0.1, lB2: 0.2 },
  win:     { lean: 0, aF1: 2.9, aF2: 3.1, aB1: 0.5, aB2: 2.3, lF1: 0.2, lF2: 0.05, lB1: -0.2, lB2: -0.05 }
};
const KEYS = ['lean', 'aF1', 'aF2', 'aB1', 'aB2', 'lF1', 'lF2', 'lB1', 'lB2'];
const L = { thigh: 26, shin: 26, up: 22, fore: 22, torso: 38, neck: 15, head: 13 };
const AI = { easy: { react: 0.34, agg: 0.4, block: 0.12, spec: 0.3 }, normal: { react: 0.2, agg: 0.62, block: 0.35, spec: 0.6 }, hard: { react: 0.09, agg: 0.85, block: 0.62, spec: 0.9 } };

/* ---------------- canvas ---------------- */
const canvas = $('stage');
const stage = BN.stage(canvas, W, H);
const g = stage.ctx;
const params = BN.params;
const ARM = (params.get('arm') || '').split(',').filter(Boolean);
const CLEAN = !!params.get('clean'), AUTOPLAY = !!params.get('autoplay'), COVER = !!params.get('cover');

/* ---------------- save data ---------------- */
let save = { prefs: { mode: 'pvp', diff: 'normal', p1: 0, p2: 3, arena: 0, rounds: 3, items: 'on', mute: false }, stats: { wins: 0, losses: 0, streak: 0, best: 0 } };
function loadSave() {
  const d = BN.load('chalkline', null);
  if (d && typeof d === 'object') {
    save.prefs = Object.assign(save.prefs, d.prefs || {});
    save.stats = Object.assign(save.stats, d.stats || {});
  }
  const p = save.prefs;
  if (!['cpu', 'pvp'].includes(p.mode)) p.mode = 'pvp';
  if (!['off', 'on', 'lots'].includes(p.items)) p.items = 'on';
  if (!AI[p.diff]) p.diff = 'normal';
  if (!ROSTER[p.p1]) p.p1 = 0; if (!ROSTER[p.p2]) p.p2 = 3;
  if (!ARENAS[p.arena]) p.arena = 0;
  if (![1, 3, 5].includes(+p.rounds)) p.rounds = 3;
}
function persist() { BN.save('chalkline', save); }

/* ---------------- sound ---------------- */
const sfx = {
  on() { return !save.prefs.mute && !BN.muted && !BN.paused; },
  tone(f, d, t, v, s) { if (this.on()) BN.audio.tone(f, d, t, v, s); },
  noise(d, v) { if (this.on()) BN.audio.noise(d, v); },
  hit(big) { this.noise(big ? 0.16 : 0.08, big ? 0.55 : 0.35); this.tone(big ? 110 : 170, big ? 0.18 : 0.1, 'square', 0.22, big ? 45 : 70); },
  block() { this.tone(720, 0.06, 'triangle', 0.25, 520); },
  whiff() { this.noise(0.05, 0.08); },
  jump() { this.tone(300, 0.09, 'sine', 0.2, 560); },
  land() { this.noise(0.04, 0.12); },
  special() { this.tone(220, 0.35, 'sawtooth', 0.22, 900); },
  ko() { this.tone(240, 0.7, 'sawtooth', 0.3, 40); this.noise(0.35, 0.5); },
  bell() { this.tone(880, 0.45, 'triangle', 0.3); setTimeout(() => this.tone(1320, 0.5, 'triangle', 0.22), 90); },
  pickup() { this.tone(520, 0.08, 'square', 0.18, 1040); },
  shot() { this.tone(980, 0.1, 'square', 0.15, 300); }
};

/* ---------------- input ---------------- */
const held = new Set(), tapped = new Set();
const GAME_CODES = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Slash', 'Comma', 'Period', 'Minus']);
window.addEventListener('keydown', (e) => {
  if (GAME_CODES.has(e.code) && state.phase !== 'menu') e.preventDefault();
  if (e.repeat) return;
  held.add(e.code); tapped.add(e.code);
  if ((e.code === 'Escape' || e.code === 'KeyP') && state.mode !== 'demo') togglePause();
});
window.addEventListener('keyup', (e) => held.delete(e.code));
window.addEventListener('blur', () => held.clear());
const MAP1 = { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], jump: ['KeyW', 'Space'], punch: ['KeyF'], kick: ['KeyG'], special: ['KeyH'] };
const MAP2 = { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], jump: ['ArrowUp'], punch: ['Comma', 'Numpad1', 'Numpad4'], kick: ['Period', 'Numpad2', 'Numpad5'], special: ['Slash', 'Minus', 'Numpad3', 'Numpad6'] };
const MAPSOLO = {};
for (const k of Object.keys(MAP1)) MAPSOLO[k] = MAP1[k].concat(MAP2[k]);
MAPSOLO.punch = MAPSOLO.punch.concat(['KeyJ']); MAPSOLO.kick = MAPSOLO.kick.concat(['KeyK']); MAPSOLO.special = MAPSOLO.special.concat(['KeyL']);
const touchHeld = {};
const BTN = ['left', 'right', 'down', 'jump', 'punch', 'kick', 'special'];
function padState(i) {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  const list = []; for (const p of pads) if (p && p.connected) list.push(p);
  const p = list[i]; if (!p) return null;
  const b = (n) => !!(p.buttons[n] && p.buttons[n].pressed);
  const ax = p.axes[0] || 0, ay = p.axes[1] || 0;
  return { left: ax < -0.4 || b(14), right: ax > 0.4 || b(15), down: ay > 0.6 || b(13) || b(6) || b(7), up: ay < -0.6 || b(12), jump: b(0) || b(12), punch: b(2), kick: b(3), special: b(1) || b(5) || b(4), start: b(9) };
}
let padPausePrev = false;
function readHuman(F, map, padIndex, useTouch) {
  const now = {};
  for (const k of BTN.concat(['up'])) now[k] = !!(map[k] && map[k].some((c) => held.has(c) || tapped.has(c)));
  const pad = padState(padIndex);
  if (pad) {
    for (const k of BTN.concat(['up'])) now[k] = now[k] || pad[k];
    if (pad.start && !padPausePrev) togglePause();
    padPausePrev = pad.start;
  }
  if (useTouch) for (const k of BTN) now[k] = now[k] || !!touchHeld[k];
  setInput(F, now);
}
function setInput(F, now) {
  const prev = F.prevIn || {};
  F.inp = {
    left: now.left, right: now.right, down: now.down, up: now.up,
    jumpP: now.jump && !prev.jump, punchP: now.punch && !prev.punch, kickP: now.kick && !prev.kick, specialP: now.special && !prev.special
  };
  F.prevIn = now;
}

/* ---------------- state ---------------- */
const state = { loose: [], reveals: [], phase: 'menu', mode: 'demo', diff: 'normal', arena: ARENAS[0], rounds: 3, items: true, round: 1, t: 0, timer: 60, fighters: [], projs: [], parts: [], texts: [], crates: [], crateT: 8, slow: 0, shake: 0, banner: null, paused: false, roundWinner: null, matchStats: null };
let bgCanvas = null, bgArena = null;

function makeFighter(idx, ri, x, f, ctrl) {
  return {
    idx, r: ROSTER[ri], x, y: 0, vx: 0, vy: 0, f, ground: null, hp: 100, shownHp: 100, meter: 0, guard: 100, state: 'idle', st: 0, move: null, moveId: '', hitDone: false,
    buffer: null, jumps: 0, inv: 0, hitstun: 0, hitstop: 0, ctrl, inp: {}, prevIn: {}, pose: Object.assign({}, P.idle), walkPh: 0, weapon: null, ammo: 0, dropT: 0,
    wins: 0, ko: false, gone: false, rag: null, combo: 0, comboT: 0, flash: 0, trail: [], ai: { t: 0, plan: {}, hold: 0 }, band: [], landT: 0
  };
}

function startMatch(mode) {
  const p = save.prefs;
  state.mode = mode;
  state.diff = p.diff;
  state.arena = ARENAS[p.arena];
  state.rounds = mode === 'demo' ? 99 : +p.rounds;
  state.items = mode === 'demo' ? 'on' : (p.items === 'off' ? false : p.items);
  let a = p.p1, b = p.p2;
  if (mode === 'demo') { a = Math.floor(Math.random() * 4); b = (a + 1 + Math.floor(Math.random() * 3)) % 4; state.arena = AUTOPLAY ? ARENAS[0] : pick(ARENAS); }
  const sp = state.arena.spawn;
  state.fighters = [
    makeFighter(0, a, sp[0], 1, mode === 'demo' ? 'cpu' : 'p1'),
    makeFighter(1, b, sp[1], -1, mode === 'pvp' ? 'p2' : 'cpu')
  ];
  state.matchStats = { hits: 0, maxCombo: 0, dealt: 0, start: performance.now() };
  state.round = 1;
  startRound();
  if (mode !== 'demo') BN.gameplayStart();
}
function startRound() {
  const sp = state.arena.spawn;
  state.fighters.forEach((F, i) => {
    Object.assign(F, { x: sp[i], y: groundY(sp[i]) , vx: 0, vy: 0, f: i ? -1 : 1, hp: 100, shownHp: 100, guard: 100, state: 'idle', st: 0, move: null, ko: false, gone: false, rag: null, inv: 0, hitstun: 0, hitstop: 0, weapon: null, ammo: 0, combo: 0, buffer: null, trail: [], jumps: 0 });
    F.ground = platAt(F.x, F.y + 1);
    F.pose = Object.assign({}, P.idle);
    F.band = [];
  });
  state.projs = []; state.crates = []; state.parts = []; state.texts = []; state.loose = []; state.reveals = [];
  state.crateT = state.items === 'lots' ? rnd(2.5, 4) : rnd(4, 6);
  state.timer = 60; state.slow = 0; state.t = 0;
  state.phase = 'intro';
  const final = state.fighters.every((F) => F.wins === need() - 1);
  state.banner = { text: final && state.rounds > 1 ? 'FINAL ROUND' : (state.rounds === 1 ? 'ONE ROUND' : 'ROUND ' + state.round), sub: '', t: 0, dur: 1.5 };
  sfx.bell();
}
function need() { return Math.ceil(state.rounds / 2); }
function groundY(x) { let best = null; for (const p of state.arena.plats) if (x >= p[0] && x <= p[1] && (best === null || p[2] > best)) best = p[2]; return best === null ? 600 : best; }
function platAt(x, y) { for (const p of state.arena.plats) if (x >= p[0] - 4 && x <= p[1] + 4 && Math.abs(p[2] - y) < 3) return p; return null; }
function platBelow(x, y) { let best = null; for (const p of state.arena.plats) if (x >= p[0] && x <= p[1] && p[2] >= y - 4 && (!best || p[2] < best[2])) best = p; return best; }

/* ---------------- fighter logic ---------------- */
function useWeapon(F) {
  const w = WEAPONS[F.weapon];
  startMove(F, w.move);
  F.wfire = F.weapon;
  F.ammo--;
  if (F.ammo <= 0) { F.lastWeapon = F.weapon; F.weapon = null; }
}
function startMove(F, id) {
  const m = MOVES[id];
  F.state = 'attack'; F.move = m; F.moveId = id; F.st = 0; F.hitDone = false; F.buffer = null; F.moveSerial = (F.moveSerial || 0) + 1;
  if (m.sp) { F.meter = 0; sfx.special(); state.texts.push({ text: F.r.sname.toUpperCase(), x: F.x, y: F.y - 150, t: 0, color: F.r.color }); }
  else if (!m.proj) sfx.whiff();
  if (id === 'rise') { F.vy = -260; F.ground = null; }
}
function update(F, O) {
  if (F.gone) return;
  if (F.ko) { stepRag(F); return; }
  if (F.hitstop > 0) { F.hitstop--; return; }
  const inp = F.inp, grounded = !!F.ground, r = F.r;
  F.st++; if (F.inv > 0) F.inv--; if (F.flash > 0) F.flash--; if (F.dropT > 0) F.dropT--;
  if (F.comboT > 0 && --F.comboT === 0) F.combo = 0;
  if (F.takenT > 0) F.takenT--;
  if (F.state !== 'block') F.guard = Math.min(100, F.guard + 0.25);
  F.meter = Math.min(100, F.meter + 0.02);
  const fight = state.phase === 'fight';

  if (F.state === 'hurt') {
    if (--F.hitstun <= 0) F.state = 'idle';
    if (grounded) F.vx *= 0.86;
  } else if (F.state === 'attack') {
    const m = F.move, act = F.st >= m.s && F.st < m.s + m.a;
    if (F.moveId === 'dash' && act) { F.vx = F.f * 980; F.vy = Math.min(F.vy, 0); spawnTrail(F); }
    else if (F.moveId === 'dash') F.vx *= 0.8;
    if (F.moveId === 'rise' && act && F.st < m.s + 8) { F.vy = -720 * r.jump; F.vx = F.f * 160; spawnTrail(F); }
    if (F.moveId === 'dive' && F.st >= m.s && F.st < m.s + m.a) { F.vx = F.f * 520; F.vy = 760; }
    if (['kick', 'hook', 'staff', 'sword', 'hammer'].includes(F.moveId)) if (F.st === m.s) F.vx += F.f * 120;
    if (F.moveId === 'hammer' && F.st === m.s) { state.shake = 9; dust(F.x + F.f * 60, F.y, 8); }
    if (m.proj && F.st === m.s) fire(F, m.proj);
    if (act && m.dmg) { tryHit(F, O, m); hitBoxes(F, m); }
    if ((F.moveId === 'jab' || F.moveId === 'cross') && inp.punchP && F.st > 2) F.buffer = m.next;
    if (grounded && !['dash', 'rise', 'dive'].includes(F.moveId)) F.vx *= 0.82;
    if (F.moveId === 'dive' && grounded && F.st < m.s + m.a) { F.st = m.s + m.a; F.vx *= 0.3; dust(F.x, F.y, 6); }
    if (F.st >= m.s + m.a + m.r) {
      F.state = 'idle'; F.move = null;
      if (F.buffer && F.hitDone && grounded) startMove(F, F.buffer);
    }
  } else if (F.state === 'block') {
    F.vx *= 0.8;
    if (!inp.down || !grounded || !fight) F.state = 'idle';
    else if (inp.punchP) startMove(F, 'upper');
  } else {
    /* idle / move / air */
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const spd = 330 * r.speed;
    if (grounded) {
      F.vx = lerp(F.vx, dir * spd, 0.3);
      if (Math.abs(O.x - F.x) > 4 && !O.gone) F.f = O.x > F.x ? 1 : -1;
    } else {
      F.vx = clamp(F.vx + dir * 1500 * DT, -spd * 1.05, spd * 1.05);
      if (dir) F.vx = lerp(F.vx, dir * spd, 0.04);
    }
    if (fight) {
      if (inp.jumpP) {
        if (grounded && inp.down && !F.ground[3]) { F.dropT = 14; F.ground = null; F.y += 3; F.vy = 80; }
        else if (grounded) { F.vy = -900 * r.jump; F.ground = null; F.jumps = 1; sfx.jump(); dust(F.x, F.y, 5); }
        else if (F.jumps < 2) { F.vy = -780 * r.jump; F.jumps = 2; sfx.jump(); ring(F.x, F.y - 10, F.r.color); }
      }
      if (F.ground && inp.down && !inp.jumpP && !inp.punchP && F.guard > 0) { F.state = 'block'; F.st = 0; }
      else if (inp.specialP && F.meter >= 100) startMove(F, r.special);
      else if (inp.punchP) {
        if (F.weapon) useWeapon(F);
        else if (!F.ground) startMove(F, 'airp');
        else startMove(F, inp.down ? 'upper' : 'jab');
      } else if (inp.kickP) startMove(F, F.ground ? 'kick' : 'dive');
    }
  }
  /* physics */
  if (!(F.moveId === 'dive' && F.state === 'attack' && F.st >= F.move.s && F.st < F.move.s + F.move.a)) F.vy += GRAV * DT;
  if (F.moveId === 'dash' && F.state === 'attack' && F.st < F.move.s + F.move.a) F.vy = Math.min(F.vy, 40);
  F.vy = Math.min(F.vy, 1400);
  const oy = F.y;
  F.x += F.vx * DT;
  F.y += F.vy * DT;
  if (F.ground) {
    if (F.x < F.ground[0] - 6 || F.x > F.ground[1] + 6) F.ground = null;
    else { F.y = F.ground[2]; F.vy = 0; }
  }
  if (!F.ground && F.vy >= 0) {
    for (const p of state.arena.plats) {
      if (F.dropT > 0 && !p[3]) continue;
      if (oy <= p[2] + 1 && F.y >= p[2] && F.x >= p[0] - 6 && F.x <= p[1] + 6) {
        F.y = p[2]; F.vy = 0; F.ground = p; F.jumps = 0;
        if (F.state === 'hurt' && F.hitstun > 6) F.hitstun = 6;
        if (oy < p[2] - 6) { dust(F.x, F.y, 4); sfx.land(); F.landT = 8; }
        break;
      }
    }
  }
  if (state.arena.walls) {
    if (F.x < 72) { F.x = 72; F.vx = Math.abs(F.vx) * 0.4; }
    if (F.x > W - 72) { F.x = W - 72; F.vx = -Math.abs(F.vx) * 0.4; }
  }
  if (F.landT > 0) F.landT--;
  if (F.y > H + 160 || F.x < -260 || F.x > W + 260) ringOut(F, O);
  animate(F);
}
function ringOut(F, O) {
  if (state.phase !== 'fight') { respawn(F); return; }
  F.hp -= 20; F.shownHp = Math.max(F.hp, 0);
  state.shake = 14; sfx.ko();
  for (let i = 0; i < 26; i++) state.parts.push({ x: clamp(F.x, 20, W - 20), y: H - 10, vx: rnd(-260, 260), vy: rnd(-900, -300), life: rnd(0.5, 1), max: 1, color: pick([F.r.color, C.ink, C.sun]), size: rnd(3, 6), type: 'spark' });
  state.texts.push({ text: 'RING OUT', x: clamp(F.x, 160, W - 160), y: H - 120, t: 0, color: C.coral });
  if (F.hp <= 0) { F.hp = 0; F.gone = true; F.ko = true; endRound(O); return; }
  respawn(F);
}
function respawn(F) {
  F.x = W / 2 + (F.idx ? 60 : -60); F.y = -40; F.vx = 0; F.vy = 0; F.ground = null; F.state = 'idle'; F.move = null; F.inv = 100; F.jumps = 1; F.weapon = null;
}
function tryHit(A, B, m) {
  if (A.hitDone || B.inv > 0 || B.ko || B.gone) return;
  const bx = A.f > 0 ? A.x + m.box[0] : A.x - m.box[0] - m.box[2];
  const by = A.y + m.box[1];
  const top = B.state === 'block' ? B.y - 96 : B.y - 116;
  if (bx < B.x + 20 && bx + m.box[2] > B.x - 20 && by < B.y && by + m.box[3] > top) {
    A.hitDone = true;
    applyHit(A, B, m.dmg * A.r.power, m.kb, m.hs, A.f, bx + (A.f > 0 ? m.box[2] - 8 : 8), by + m.box[3] / 2);
  }
}
function applyHit(A, B, dmg, kb, hs, dir, hx, hy) {
  const blocking = B.state === 'block' && B.f === -dir;
  if (blocking) {
    B.guard -= dmg * 3.2; dmg *= 0.12; B.vx = dir * 260; B.hp -= dmg; A.meter = Math.min(100, A.meter + 3); B.meter = Math.min(100, B.meter + 5);
    sfx.block(); sparks(hx, hy, C.mint, 8);
    A.hitstop = B.hitstop = 3;
    if (B.guard <= 0) { B.guard = 35; B.state = 'hurt'; B.hitstun = 48; B.move = null; state.texts.push({ text: 'GUARD BREAK', x: B.x, y: B.y - 150, t: 0, color: C.sun }); sfx.hit(true); }
    if (B.hp <= 0) { B.hp = 0; knockout(B, A, dir); }
    return;
  }
  B.hp -= dmg;
  const sc = 1 + (100 - Math.max(B.hp, 0)) / 210;
  B.vx = dir * kb[0] * sc; B.vy = kb[1] * sc;
  if (B.ground && B.vy < -150) B.ground = null; else if (B.ground) B.vy = 0;
  B.state = 'hurt'; B.hitstun = Math.round(10 + dmg * 1.5); B.move = null; B.buffer = null; B.flash = 6;
  B.taken = B.takenT > 0 ? (B.taken || 0) + 1 : 1; B.takenT = 75;
  if (B.taken >= 6 && B.hp > 0) { B.taken = 0; B.inv = B.hitstun + 36; state.texts.push({ text: 'BREAK FREE', x: B.x, y: B.y - 150, t: 0, color: C.mint, small: true }); }
  B.f = -dir;
  A.meter = Math.min(100, A.meter + dmg * 1.5); B.meter = Math.min(100, B.meter + dmg * 0.9);
  A.combo = A.comboT > 0 ? A.combo + 1 : 1; A.comboT = 70;
  if (A.combo >= 3) state.texts.push({ text: A.combo + ' HIT COMBO', x: A.x, y: A.y - 160, t: 0, color: A.r.color, small: true });
  if (A.ctrl === 'p1' && state.matchStats) { state.matchStats.hits++; state.matchStats.dealt += dmg; state.matchStats.maxCombo = Math.max(state.matchStats.maxCombo, A.combo); }
  const big = dmg >= 10;
  A.hitstop = B.hitstop = hs || 4;
  state.shake = Math.max(state.shake, big ? 10 : 4);
  sfx.hit(big); sparks(hx, hy, big ? C.sun : C.ink, big ? 16 : 9); if (big) ring(hx, hy, A.r.color);
  if (dmg >= 12 && B.weapon && B.hp > 0) { dropLoose(B.weapon, B.ammo, B.x, B.y - 80, dir); B.weapon = null; B.ammo = 0; state.texts.push({ text: 'DISARMED', x: B.x, y: B.y - 150, t: 0, color: C.coral, small: true }); }
  if (B.hp <= 0) { B.hp = 0; knockout(B, A, dir); }
}
function knockout(B, A, dir) {
  if (state.phase !== 'fight') return;
  B.ko = true;
  B.vx = dir * 700; B.vy = -620;
  makeRag(B);
  state.slow = 1.1; state.shake = 18; sfx.ko();
  endRound(A);
}
function endRound(winner) {
  state.phase = 'ko'; state.t = 0; state.roundWinner = winner;
  state.banner = { text: 'K.O.', sub: '', t: 0, dur: 2.2 };
}
function fire(F, type) {
  const hx = F.x + F.f * 46, hy = F.y - 84;
  if (type === 'weapon') type = WEAPONS[F.wfire] ? WEAPONS[F.wfire].proj : 'bolt';
  if (type === 'bolt') { state.projs.push({ type, x: hx, y: hy, vx: F.f * 950, vy: 0, owner: F, dmg: 7, kb: [260, -120], r: 7, life: 0.9 }); sfx.shot(); }
  else if (type === 'boomer') { state.projs.push({ type, x: hx, y: hy, vx: F.f * 820, vy: 0, f: F.f, owner: F, dmg: 9, kb: [380, -280], r: 14, life: 2.4, hits: [], back: false }); sfx.whiff(); }
  else if (type === 'bomb') { state.projs.push({ type, x: hx, y: hy - 10, vx: F.f * 520, vy: -560, owner: F, dmg: 16, kb: [600, -520], r: 11, life: 1.8 }); sfx.whiff(); }
  else if (type === 'beam') {
    state.projs.push({ type, x: hx, y: hy, x2: F.f > 0 ? W + 40 : -40, owner: F, life: 0.45, max: 0.45, hit: false, f: F.f });
    state.shake = 16; sfx.special(); sfx.noise(0.4, 0.5);
    F.vx -= F.f * 380;
  }
  else if (type === 'flare') { state.projs.push({ type, x: hx, y: hy + 4, vx: F.f * 640, vy: 0, owner: F, dmg: 15, kb: [520, -400], r: 17, life: 1.6 }); }
  else if (type === 'wave') { state.projs.push({ type, x: F.x + F.f * 30, y: F.y, vx: F.f * 600, vy: 0, owner: F, dmg: 14, kb: [280, -760], r: 26, life: 1.1, ground: F.ground }); state.shake = 8; dust(F.x + F.f * 30, F.y, 10); }
}
function explode(p) {
  p.life = 0; state.shake = Math.max(state.shake, 14); sfx.hit(true); sfx.noise(0.3, 0.6);
  for (let i = 0; i < 30; i++) { const a = rnd(0, TAU), s = rnd(150, 700); state.parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.2, 0.5), max: 0.5, color: pick([C.sun, C.coral, '#fff']), size: rnd(3, 6), type: 'line' }); }
  state.parts.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.35, max: 0.35, color: C.sun, size: 40, type: 'ring' });
  for (const F of state.fighters) {
    if (F.ko || F.gone || F.inv > 0) continue;
    const d = Math.hypot(F.x - p.x, F.y - 55 - p.y);
    if (d < 120) applyHit(p.owner, F, p.dmg * (1 - d / 240), p.kb, 8, F.x >= p.x ? 1 : -1, F.x, F.y - 60);
  }
  for (const c of state.crates) if (Math.hypot(c.x - p.x, c.y - 15 - p.y) < 120) hitCrate(c, p.owner, 2);
}
function updateProjs() {
  for (const p of state.projs) {
    p.life -= DT;
    if (p.type === 'beam') {
      if (!p.hit) {
        p.hit = true;
        for (const F of state.fighters) {
          if (F === p.owner || F.ko || F.gone || F.inv > 0) continue;
          const ahead = p.f > 0 ? F.x > p.x - 10 : F.x < p.x + 10;
          if (ahead && Math.abs(F.y - 60 - p.y) < 62) applyHit(p.owner, F, 22, [820, -320], 12, p.f, F.x, p.y);
        }
        for (const c of state.crates) if ((p.f > 0 ? c.x > p.x : c.x < p.x) && Math.abs(c.y - 15 - p.y) < 50) hitCrate(c, p.owner, 2);
      }
      continue;
    }
    if (p.type === 'boomer') {
      p.vx -= p.f * 1250 * DT;
      if (!p.back && Math.sign(p.vx) !== p.f) { p.back = true; p.hits = []; }
      if (p.back) { const o = p.owner; p.vy = clamp((o.y - 80 - p.y) * 4, -500, 500); if (Math.abs(o.x - p.x) < 30 && Math.abs(o.y - 80 - p.y) < 60) { p.life = 0; continue; } }
    }
    if (p.type === 'bomb') {
      p.vy += 1500 * DT;
      const oy = p.y;
      p.x += p.vx * DT; p.y += p.vy * DT;
      if (p.vy > 0) for (const pl of state.arena.plats) if (p.x >= pl[0] && p.x <= pl[1] && oy <= pl[2] && p.y >= pl[2]) { p.y = pl[2] - 2; explode(p); }
      if (p.life <= 0 && p.y < H) explode(p);
      if (Math.random() < 0.7) state.parts.push({ x: p.x, y: p.y - 12, vx: rnd(-30, 30), vy: rnd(-80, -20), life: 0.2, max: 0.2, color: C.sun, size: 3, type: 'dot' });
      for (const F of state.fighters) if (p.life > 0 && F !== p.owner && !F.ko && !F.gone && Math.abs(F.x - p.x) < 24 && p.y > F.y - 116 && p.y < F.y) explode(p);
      continue;
    }
    p.x += p.vx * DT; p.y += p.vy * DT;
    if (p.type === 'wave') {
      if (!p.ground || p.x < p.ground[0] || p.x > p.ground[1]) p.life = 0;
      if (Math.random() < 0.6) state.parts.push({ x: p.x, y: p.y, vx: rnd(-40, 40), vy: rnd(-300, -100), life: 0.4, max: 0.4, color: C.mint, size: rnd(3, 6), type: 'spark' });
    } else if (Math.random() < 0.5) state.parts.push({ x: p.x, y: p.y, vx: -p.vx * 0.1, vy: rnd(-30, 30), life: 0.25, max: 0.25, color: p.type === 'flare' ? C.coral : p.owner.r.color, size: p.type === 'flare' ? 7 : 3, type: 'dot' });
    for (const F of state.fighters) {
      if (F === p.owner || F.ko || F.gone || F.inv > 0 || p.life <= 0) continue;
      const top = p.type === 'wave' ? F.y - 50 : F.y - 116;
      if (Math.abs(F.x - p.x) < 20 + p.r && p.y > top - p.r && p.y < F.y + p.r + (p.type === 'wave' ? 2 : 0) && (p.type !== 'wave' || F.ground === p.ground)) {
        if (p.type === 'boomer') { if (p.hits.includes(F)) continue; p.hits.push(F); }
        applyHit(p.owner, F, p.dmg * p.owner.r.power, p.kb, 6, Math.sign(p.vx) || 1, p.x, p.type === 'wave' ? F.y - 30 : p.y);
        if (p.type !== 'boomer') p.life = 0;
      }
    }
  }
  for (let i = 0; i < state.projs.length; i++) for (let j = i + 1; j < state.projs.length; j++) {
    const a = state.projs[i], b = state.projs[j];
    if (a.owner !== b.owner && !['wave', 'beam', 'bomb'].includes(a.type) && !['wave', 'beam', 'bomb'].includes(b.type) && Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r) { a.life = b.life = 0; sparks((a.x + b.x) / 2, a.y, C.sun, 12); sfx.block(); }
  }
  for (const p of state.projs) if (p.life > 0 && p.type !== 'beam' && p.type !== 'wave') for (const c of state.crates) if (!c.open && c.landed && Math.abs(c.x - p.x) < 20 + p.r && Math.abs(c.y - 15 - p.y) < 22 + p.r) { hitCrate(c, p.owner, 1); if (p.type === 'bomb') explode(p); else if (p.type !== 'boomer') p.life = 0; }
  state.projs = state.projs.filter((p) => p.life > 0 && (p.type === 'beam' || (p.x > -60 && p.x < W + 60 && p.y < H + 80)));
}
/* ---------------- prize boxes ---------------- */
function updateCrates() {
  if (state.phase === 'fight' && state.items) {
    const lots = state.items === 'lots', max = lots ? 2 : 1;
    state.crateT -= DT;
    if (state.crateT <= 0 && state.crates.filter((c) => !c.open).length < max) {
      const pl = pick(state.arena.plats);
      state.crates.push({ x: rnd(pl[0] + 40, pl[1] - 40), y: -40, vy: 0, t: 0, landed: false, hp: 2, shake: 0, open: false });
      state.crateT = lots ? rnd(3.5, 5.5) : rnd(7, 10);
      sfx.tone(660, 0.12, 'triangle', 0.18, 990);
    }
  }
  for (const c of state.crates) {
    c.t += DT; if (c.shake > 0) c.shake -= DT;
    if (!c.landed) { const oy = c.y; c.vy = Math.min(c.vy + 900 * DT, 380); c.y += c.vy * DT; const p = platBelow(c.x, oy); if (p && c.y >= p[2]) { c.y = p[2]; c.landed = true; dust(c.x, c.y, 6); sfx.land(); } if (c.y > H + 50) c.t = 99; }
  }
  state.crates = state.crates.filter((c) => c.t < 18 && !c.done);
  /* reveal: the weapon spins above the open box, then flies to the fighter who opened it */
  for (const r of state.reveals) {
    r.t += DT;
    if (r.t > 0.9 && !r.given) {
      r.given = true;
      const F = r.F;
      if (F && !F.ko && !F.gone && state.phase === 'fight') giveWeapon(F, r.weapon, WEAPONS[r.weapon].uses);
      else dropLoose(r.weapon, WEAPONS[r.weapon].uses, r.x, r.y - 40, 0);
    }
  }
  state.reveals = state.reveals.filter((r) => r.t < 1.3);
  /* weapons lying on the ground: walk over them with empty hands */
  for (const l of state.loose) {
    l.t += DT;
    if (!l.landed) { const oy = l.y; l.vy += 1400 * DT; l.x += l.vx * DT; l.y += l.vy * DT; const p = platBelow(l.x, oy); if (p && l.y >= p[2] && l.vy > 0) { l.y = p[2]; l.landed = true; } if (l.y > H + 60) l.t = 99; }
    if (l.t < 0.4) continue;
    for (const F of state.fighters) if (!F.weapon && !F.ko && !F.gone && Math.abs(F.x - l.x) < 34 && F.y > l.y - 40 && F.y - 110 < l.y) { giveWeapon(F, l.weapon, l.ammo); l.t = 99; }
  }
  state.loose = state.loose.filter((l) => l.t < 10);
}
function giveWeapon(F, w, ammo) {
  F.weapon = w; F.ammo = ammo; sfx.pickup();
  state.texts.push({ text: WEAPONS[w].name.toUpperCase(), x: F.x, y: F.y - 150, t: 0, color: TIERS[WEAPONS[w].tier].color, small: true });
}
function dropLoose(w, ammo, x, y, dir) { state.loose.push({ weapon: w, ammo, x, y, vx: dir * 160, vy: -420, t: 0, landed: false }); }
function hitCrate(c, F, n) {
  if (c.open || !c.landed) return;
  c.hp -= n; c.shake = 0.25; sfx.block(); sparks(c.x, c.y - 16, C.sun, 6);
  if (c.hp <= 0) {
    c.open = true; c.done = true;
    const w = rollWeapon(), tier = TIERS[WEAPONS[w].tier];
    state.reveals.push({ x: c.x, y: c.y, t: 0, weapon: w, F, given: false });
    for (let i = 0; i < 22; i++) { const a = rnd(Math.PI, TAU), s = rnd(200, 560); state.parts.push({ x: c.x, y: c.y - 16, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.4, 0.8), max: 0.8, color: pick([tier.color, '#fff', C.sun]), size: rnd(3, 5), type: 'spark' }); }
    state.parts.push({ x: c.x, y: c.y - 16, vx: 0, vy: 0, life: 0.4, max: 0.4, color: tier.color, size: 20, type: 'ring' });
    state.texts.push({ text: tier.name, x: c.x, y: c.y - 120, t: 0, color: tier.color });
    sfx.tone(520, 0.1, 'square', 0.2, 780); setTimeout(() => sfx.tone(780 + WEAPONS[w].tier * 120, 0.25, 'triangle', 0.25, 1560), 120);
  }
}
/* melee attacks also break prize boxes */
function hitBoxes(F, m) {
  if (F.boxHit === F.st - 1 || F.boxHitMove === F.moveSerial) return;
  const bx = F.f > 0 ? F.x + m.box[0] : F.x - m.box[0] - m.box[2], by = F.y + m.box[1];
  for (const c of state.crates) {
    if (c.open || !c.landed) continue;
    if (bx < c.x + 20 && bx + m.box[2] > c.x - 20 && by < c.y && by + m.box[3] > c.y - 34) { hitCrate(c, F, m.dmg >= 10 ? 2 : 1); F.boxHitMove = F.moveSerial; break; }
  }
}

/* ---------------- animation ---------------- */
function targetPose(F) {
  if (F.ko) return P.hurt;
  if (state.phase === 'over' || (state.phase === 'ko' && state.roundWinner === F && state.t > 0.6)) return P.win;
  if (F.state === 'hurt') return P.hurt;
  if (F.state === 'block') return P.block;
  if (F.state === 'attack') { const m = F.move; return F.st < m.s ? P[m.wind || 'pull'] : P[m.pose]; }
  if (!F.ground) return F.vy < 0 ? P.rise : P.fall;
  return null;
}
function animate(F) {
  let t = targetPose(F);
  const p = F.pose;
  if (!t) {
    const sp = Math.abs(F.vx);
    if (sp > 40) {
      F.walkPh += sp * DT * 0.034;
      const s = Math.sin(F.walkPh), c = Math.cos(F.walkPh), mov = Math.sign(F.vx) * F.f;
      t = Object.assign({}, P.idle, {
        lean: 0.12 + 0.08 * mov,
        lF1: 0.05 + s * 0.6, lF2: 0.05 + s * 0.6 - 0.25 - 0.45 * Math.max(0, c),
        lB1: 0.05 - s * 0.6, lB2: 0.05 - s * 0.6 - 0.25 - 0.45 * Math.max(0, -c),
        aF1: 0.7 - s * 0.25, aB1: 0.4 + s * 0.25
      });
    } else {
      const b = Math.sin(state.t * 4 + F.idx) * 0.04;
      t = Object.assign({}, P.idle, { lF1: P.idle.lF1 + b, lB1: P.idle.lB1 - b, aF2: P.idle.aF2 + b * 2 });
      if (F.landT > 0) t = Object.assign({}, t, { lF1: 0.8, lF2: -0.5, lB1: -0.5, lB2: -1.1 });
    }
  }
  const k = F.state === 'attack' ? 0.6 : F.state === 'hurt' ? 0.4 : 0.25;
  for (const key of KEYS) p[key] = lerp(p[key], t[key], k);
}
function seg(x, y, ang, len, f) { return [x + Math.sin(ang) * len * f, y + Math.cos(ang) * len]; }
function joints(F) {
  const p = F.pose, f = F.f;
  const kF = seg(0, 0, p.lF1, L.thigh, 1), fF = seg(kF[0], kF[1], p.lF2, L.shin, 1);
  const kB = seg(0, 0, p.lB1, L.thigh, 1), fB = seg(kB[0], kB[1], p.lB2, L.shin, 1);
  const drop = F.ground ? Math.max(fF[1], fB[1]) : 50;
  const hx = F.x, hy = F.y - drop;
  const J = { hip: [hx, hy] };
  J.kF = [hx + kF[0] * f, hy + kF[1]]; J.fF = [hx + fF[0] * f, hy + fF[1]];
  J.kB = [hx + kB[0] * f, hy + kB[1]]; J.fB = [hx + fB[0] * f, hy + fB[1]];
  J.neck = [hx + Math.sin(p.lean) * L.torso * f, hy - Math.cos(p.lean) * L.torso];
  J.head = [J.neck[0] + Math.sin(p.lean * 1.2) * L.neck * f, J.neck[1] - Math.cos(p.lean * 1.2) * L.neck];
  const sh = [lerp(hy, J.neck[1], 0.86), 0]; const shx = lerp(hx, J.neck[0], 0.86);
  J.sh = [shx, sh[0]];
  J.eF = seg(shx, sh[0], p.aF1, L.up, f); J.hF = seg(J.eF[0], J.eF[1], p.aF2, L.fore, f);
  J.eB = seg(shx, sh[0], p.aB1, L.up, f); J.hB = seg(J.eB[0], J.eB[1], p.aB2, L.fore, f);
  return J;
}

/* ---------------- ragdoll ---------------- */
const RAG_LINKS = [['head', 'neck', L.neck], ['neck', 'hip', L.torso], ['neck', 'eF', L.up + 2], ['eF', 'hF', L.fore], ['neck', 'eB', L.up + 2], ['eB', 'hB', L.fore], ['hip', 'kF', L.thigh], ['kF', 'fF', L.shin], ['hip', 'kB', L.thigh], ['kB', 'fB', L.shin], ['head', 'hip', L.torso + L.neck - 2]];
function makeRag(F) {
  const J = joints(F), pts = {};
  const spin = rnd(-4, 4);
  for (const k of ['head', 'neck', 'hip', 'eF', 'hF', 'eB', 'hB', 'kF', 'fF', 'kB', 'fB']) {
    const [x, y] = J[k] || J.neck;
    const up = (F.y - y) / 100;
    const vx = (F.vx + spin * up * 60) * DT, vy = (F.vy - Math.abs(spin) * up * 20) * DT;
    pts[k] = { x, y, px: x - vx, py: y - vy };
  }
  F.rag = pts;
}
function stepRag(F) {
  const R = F.rag; if (!R) return;
  for (const k in R) {
    const p = R[k];
    const vx = (p.x - p.px) * 0.992, vy = (p.y - p.py) * 0.992;
    p.px = p.x; p.py = p.y; p.x += vx; p.y += vy + GRAV * DT * DT;
  }
  for (let it = 0; it < 5; it++) {
    for (const [a, b, len] of RAG_LINKS) {
      const A = R[a], B = R[b]; const dx = B.x - A.x, dy = B.y - A.y; const d = Math.hypot(dx, dy) || 1; const diff = (d - len) / d * 0.5;
      A.x += dx * diff; A.y += dy * diff; B.x -= dx * diff; B.y -= dy * diff;
    }
    for (const k in R) {
      const p = R[k];
      for (const pl of state.arena.plats) {
        if (p.x >= pl[0] && p.x <= pl[1] && p.y > pl[2] - 3 && p.py <= pl[2] + 2) { p.y = pl[2] - 3; p.px = p.x - (p.x - p.px) * 0.55; }
      }
      if (state.arena.walls) { if (p.x < 64) { p.x = 64; } if (p.x > W - 64) p.x = W - 64; }
    }
  }
  F.x = R.hip.x; F.y = R.hip.y;
}

/* ---------------- AI ---------------- */
function think(F, O) {
  const cfg = AI[state.mode === 'demo' ? 'normal' : state.diff];
  const A = F.ai; const now = {};
  const grounded = !!F.ground;
  A.t -= DT;
  if (state.phase !== 'fight' || F.ko) { setInput(F, now); return; }
  /* recovery comes first */
  const below = platBelow(F.x, F.y);
  if (!grounded && (!below || (state.arena.walls === false && F.y > 640))) {
    const pl = nearestPlat(F);
    const cx = (pl[0] + pl[1]) / 2; now[cx > F.x ? 'right' : 'left'] = true;
    if (F.vy > 80 && F.jumps < 2) now.jump = true;
    if (F.meter >= 100 && F.r.special === 'rise' && F.y > pl[2]) now.special = true;
    setInput(F, now); return;
  }
  if (A.t <= 0) {
    A.t = cfg.react * rnd(0.7, 1.3);
    const plan = {};
    let target = O;
    const crate = state.crates.find((c) => c.landed && !c.open) || state.loose.find((l) => l.landed);
    if (crate && !F.weapon && Math.abs(crate.x - F.x) + Math.abs(crate.y - F.y) < (Math.abs(O.x - F.x) + Math.abs(O.y - F.y)) * 1.3) target = crate;
    const dx = target.x - F.x, dy = target.y - F.y, adx = Math.abs(dx);
    const odx = O.x - F.x, ody = O.y - F.y, oadx = Math.abs(odx);
    const threat = (O.state === 'attack' && O.move && !O.move.proj && oadx < 140) || state.projs.some((p) => p.owner === O && Math.sign(p.vx) === Math.sign(F.x - p.x) && Math.abs(p.x - F.x) < 260 && Math.abs(p.y - (F.y - 60)) < 70);
    const W8 = F.weapon && WEAPONS[F.weapon], reach = W8 && W8.reach ? W8.reach : 68;
    if (target !== O && target.hp && Math.abs(dx) < 46 && Math.abs(dy) < 40) { plan.punch = 1; if (Math.sign(dx) !== F.f && Math.abs(dx) > 4) plan[dx > 0 ? 'right' : 'left'] = 1; }
    else
    if (O.ko || O.gone) { /* idle */ }
    else if (threat && grounded && Math.random() < cfg.block) {
      const proj = state.projs.some((p) => p.owner === O);
      if (proj && Math.random() < 0.5) plan.jump = 1; else { plan.down = 1; A.hold = 0.35; }
    } else if (W8 && W8.range && Math.abs(ody) < (F.weapon === 'bomb' ? 140 : 50) && oadx < W8.range && oadx > (F.weapon === 'bomb' ? 120 : 0) && Math.random() < cfg.agg) {
      plan.punch = 1; if (Math.sign(odx) !== F.f) plan[odx > 0 ? 'right' : 'left'] = 1;
    } else if (oadx < reach && Math.abs(ody) < 70 && target === O) {
      if (Math.random() < cfg.agg) {
        if (F.meter >= 100 && Math.random() < cfg.spec) plan.special = 1;
        else if (O.y < F.y - 40) { plan.down = 1; plan.punch = 1; }
        else { const r = Math.random(); if (!grounded) r < 0.6 ? plan.punch = 1 : plan.kick = 1; else if (r < 0.5) plan.punch = 1; else if (r < 0.8) plan.kick = 1; else { plan.down = 1; plan.punch = 1; } }
      } else if (Math.random() < 0.5) plan[odx > 0 ? 'left' : 'right'] = 1;
    } else if (F.meter >= 100 && (F.r.special === 'flare' || F.r.special === 'wave' || F.r.special === 'dash') && Math.abs(ody) < 30 && oadx < (F.r.special === 'dash' ? 320 : 640) && Math.random() < cfg.spec * 0.6) {
      plan.special = 1;
    } else {
      plan[dx > 0 ? 'right' : 'left'] = 1;
      if (dy < -70 && grounded && Math.random() < 0.85) plan.jump = 1;
      if (dy > 70 && grounded && !F.ground[3] && Math.random() < 0.7) { plan.down = 1; plan.jump = 1; }
      if (!grounded && F.y > target.y + 40 && F.vy > -100 && F.jumps < 2) plan.jump = 1;
      if (!grounded && Math.abs(dx) < 90 && O.y > F.y + 30 && Math.random() < cfg.agg * 0.6) plan.kick = 1;
    }
    /* edge care */
    if (grounded && F.ground) {
      const toEdge = plan.right ? F.ground[1] - F.x : plan.left ? F.x - F.ground[0] : 999;
      if (toEdge < 36 && !state.arena.walls) {
        const across = plan.right ? target.x > F.ground[1] : target.x < F.ground[0];
        const landing = platBelow(F.x + (plan.right ? 160 : -160), F.y - 120);
        if (across && landing) plan.jump = 1; else if (F.ground[3]) { plan.left = plan.right = 0; }
      }
    }
    A.plan = plan;
  }
  if (A.hold > 0) { A.hold -= DT; if (A.hold <= 0) A.plan.down = 0; }
  const pl = A.plan;
  now.left = !!pl.left; now.right = !!pl.right; now.down = !!pl.down;
  /* buttons are pressed once per plan */
  for (const k of ['jump', 'punch', 'kick', 'special']) { now[k] = !!pl[k] && !A['used' + k]; }
  setInput(F, now);
  for (const k of ['jump', 'punch', 'kick', 'special']) A['used' + k] = !!pl[k];
  if (A.t > 0 && A.t < DT * 1.5) for (const k of ['jump', 'punch', 'kick', 'special']) A['used' + k] = false;
}
function nearestPlat(F) {
  let best = state.arena.plats[0], bd = 1e9;
  for (const p of state.arena.plats) { const cx = clamp(F.x, p[0] + 20, p[1] - 20); const d = Math.abs(cx - F.x) + Math.max(0, F.y - p[2]) * 0.3; if (p[2] > F.y - 200 && d < bd) { bd = d; best = p; } }
  return best;
}

/* ---------------- effects ---------------- */
function sparks(x, y, color, n) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), s = rnd(200, 620); state.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.15, 0.35), max: 0.35, color, size: rnd(2, 4), type: 'line' }); } }
function dust(x, y, n) { for (let i = 0; i < n; i++) state.parts.push({ x: x + rnd(-14, 14), y: y - 2, vx: rnd(-120, 120), vy: rnd(-90, -20), life: rnd(0.25, 0.5), max: 0.5, color: '#8EA2D6', size: rnd(3, 7), type: 'dust' }); }
function ring(x, y, color) { state.parts.push({ x, y, vx: 0, vy: 0, life: 0.3, max: 0.3, color, size: 10, type: 'ring' }); }
function spawnTrail(F) { if (state.t % 2 < 1) state.parts.push({ x: F.x, y: F.y - 60, vx: 0, vy: 0, life: 0.22, max: 0.22, color: F.r.color, size: 30, type: 'ghost', f: F.f, pose: Object.assign({}, F.pose), F }); }
function updateParts(dt) {
  for (const p of state.parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.type === 'dust') { p.vx *= 0.92; p.vy *= 0.92; } else if (p.type === 'spark') p.vy += 1400 * dt; else if (p.type === 'line') { p.vx *= 0.88; p.vy *= 0.88; } }
  state.parts = state.parts.filter((p) => p.life > 0);
  for (const t of state.texts) t.t += dt;
  state.texts = state.texts.filter((t) => t.t < 1.1);
}

/* ---------------- main step ---------------- */
function step() {
  state.t += DT;
  const [A, B] = state.fighters;
  for (const F of state.fighters) {
    const O = F === A ? B : A;
    if (F.ctrl === 'cpu') think(F, O);
    else if (state.mode === 'pvp') readHuman(F, F.ctrl === 'p1' ? MAP1 : MAP2, F.ctrl === 'p1' ? 0 : 1, F.ctrl === 'p1');
    else readHuman(F, MAPSOLO, 0, true);
    if (state.phase !== 'fight') F.inp = {};
  }
  tapped.clear();
  update(A, B); update(B, A);
  /* keep the fighters from standing inside each other */
  if (!A.ko && !B.ko && !A.gone && !B.gone && Math.abs(A.x - B.x) < 30 && Math.abs(A.y - B.y) < 60) {
    const push = (30 - Math.abs(A.x - B.x)) / 2 * (A.x < B.x ? -1 : 1) || 1;
    A.x += push * 0.5; B.x -= push * 0.5;
  }
  if (ARM.length) state.fighters.forEach((F, i) => { if (!F.weapon && !F.ko && WEAPONS[ARM[i % ARM.length]]) { F.weapon = ARM[i % ARM.length]; F.ammo = 99; } });
  updateProjs(); updateCrates(); updateParts(DT);
  for (const F of state.fighters) {
    F.shownHp = lerp(F.shownHp, Math.max(F.hp, 0), 0.06);
    const J = F.rag ? { head: [F.rag.head.x, F.rag.head.y] } : joints(F);
    F.band.unshift([J.head[0], J.head[1]]); F.band.length = Math.min(F.band.length, 7);
  }
  if (state.shake > 0) state.shake *= 0.86;
  if (state.banner) state.banner.t += DT;
  if (state.phase === 'intro') {
    if (state.banner.t > state.banner.dur && !state.banner.fight) { state.banner = { text: 'FIGHT!', t: 0, dur: 0.7, fight: true }; state.phase = 'fight'; sfx.tone(440, 0.15, 'square', 0.2, 880); }
  } else if (state.phase === 'fight') {
    if (state.banner && state.banner.t > state.banner.dur) state.banner = null;
    state.timer -= DT;
    if (state.timer <= 0) {
      state.timer = 0;
      const w = A.hp === B.hp ? null : (A.hp > B.hp ? A : B);
      state.phase = 'ko'; state.t = 0; state.roundWinner = w;
      state.banner = { text: 'TIME', sub: w ? '' : 'Draw', t: 0, dur: 2 };
    }
  } else if (state.phase === 'ko') {
    if (state.t > 2.4) {
      const w = state.roundWinner;
      if (w) w.wins++;
      if (w && w.wins >= need()) finishMatch(w);
      else { state.round++; startRound(); }
    }
  }
}
function finishMatch(w) {
  state.phase = 'over'; state.banner = null; state.winner = w;
  if (state.mode === 'demo') { setTimeout(() => { if (state.mode === 'demo') startMatch('demo'); }, 1800); return; }
  BN.gameplayStop();
  const s = save.stats, p1won = w.ctrl === 'p1';
  if (state.mode === 'cpu') {
    if (p1won) { s.wins++; s.streak++; s.best = Math.max(s.best, s.streak); BN.score(s.streak, 'Win streak', true); }
    else { s.losses++; s.streak = 0; }
    persist();
  }
  setTimeout(() => showResult(w), 1400);
}

/* ---------------- drawing ---------------- */
function buildBackground(ar) {
  const sc = 2, c = document.createElement('canvas'); c.width = W * sc; c.height = H * sc;
  const b = c.getContext('2d'); b.scale(sc, sc);
  let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gr = b.createLinearGradient(0, 0, 0, H);
  if (ar.id === 'dojo') { gr.addColorStop(0, '#16285A'); gr.addColorStop(1, '#0B1536'); }
  else { gr.addColorStop(0, '#0B1536'); gr.addColorStop(0.65, '#101D3D'); gr.addColorStop(1, '#1A2F6B'); }
  b.fillStyle = gr; b.fillRect(0, 0, W, H);
  /* chalk dots grid */
  b.fillStyle = '#ffffff10';
  for (let x = 20; x < W; x += 40) for (let y = 20; y < H; y += 40) b.fillRect(x, y, 2, 2);
  if (ar.id !== 'dojo') {
    for (let i = 0; i < 70; i++) { b.fillStyle = R() < 0.2 ? '#FFCA4290' : '#ffffff55'; const s = R() * 2 + 0.6; b.fillRect(R() * W, R() * 380, s, s); }
    b.fillStyle = '#2459F522'; b.beginPath(); b.arc(1010, 150, 110, 0, TAU); b.fill();
    b.fillStyle = '#2459F540'; b.beginPath(); b.arc(1010, 150, 70, 0, TAU); b.fill();
  }
  if (ar.id === 'rooftop') {
    for (let layer = 0; layer < 2; layer++) {
      let x = -20;
      while (x < W) {
        const w = 60 + R() * 90, h = (layer ? 160 : 260) + R() * (layer ? 160 : 200);
        b.fillStyle = layer ? '#14275A' : '#0E1A3F'; b.fillRect(x, H - h, w, h);
        for (let wy = H - h + 16; wy < H - 20; wy += 22) for (let wx = x + 10; wx < x + w - 12; wx += 18) if (R() < (layer ? 0.18 : 0.12)) { b.fillStyle = R() < 0.7 ? '#FFCA4255' : '#38D9C544'; b.fillRect(wx, wy, 8, 10); }
        x += w + (layer ? 6 : 14);
      }
    }
  } else if (ar.id === 'bridges') {
    b.fillStyle = '#ffffff0d';
    for (let i = 0; i < 6; i++) { const cx = R() * W, cy = 120 + R() * 300, r = 40 + R() * 70; b.beginPath(); b.ellipse(cx, cy, r * 2.2, r * 0.5, 0, 0, TAU); b.fill(); }
    for (const [cx, cy, s] of [[180, 300, 1], [1100, 250, 0.8], [640, 200, 0.6]]) {
      b.fillStyle = '#14275A'; b.beginPath(); b.moveTo(cx - 90 * s, cy); b.lineTo(cx + 90 * s, cy); b.lineTo(cx + 20 * s, cy + 110 * s); b.lineTo(cx - 30 * s, cy + 80 * s); b.closePath(); b.fill();
      b.fillStyle = '#38D9C533'; b.fillRect(cx - 90 * s, cy - 4, 180 * s, 5);
    }
    b.fillStyle = '#0E1A3F'; b.beginPath(); b.moveTo(0, H); for (let x = 0; x <= W; x += 80) b.lineTo(x, H - 60 - R() * 60); b.lineTo(W, H); b.fill();
  } else {
    b.fillStyle = '#ffffff08'; for (let x = 0; x < W; x += 160) b.fillRect(x, 0, 6, H);
    b.strokeStyle = '#2459F555'; b.lineWidth = 3; for (let x = 80; x < W; x += 160) { b.strokeRect(x - 50, 90, 100, 160); b.beginPath(); b.moveTo(x, 90); b.lineTo(x, 250); b.moveTo(x - 50, 170); b.lineTo(x + 50, 170); b.stroke(); }
    b.fillStyle = '#FF795F'; b.fillRect(560, 40, 160, 6); b.fillStyle = '#FFCA42'; b.beginPath(); b.arc(640, 140, 34, 0, TAU); b.fill(); b.fillStyle = '#16285A'; b.beginPath(); b.arc(652, 132, 30, 0, TAU); b.fill();
    b.fillStyle = '#0B1536'; b.fillRect(0, 0, 60, H); b.fillRect(W - 60, 0, 60, H);
    b.fillStyle = '#2459F5'; b.fillRect(56, 0, 4, H); b.fillRect(W - 60, 0, 4, H);
  }
  /* platforms */
  for (const p of ar.plats) {
    const [x1, x2, y, solid] = p;
    if (solid) {
      const bottom = ar.id === 'dojo' ? H : y + 70;
      b.fillStyle = '#0B1536'; b.fillRect(x1, y, x2 - x1, bottom - y);
      b.fillStyle = '#16285A'; b.fillRect(x1, y, x2 - x1, 18);
      b.fillStyle = '#2459F5'; b.fillRect(x1, y, x2 - x1, 5);
      b.strokeStyle = '#ffffff12'; b.lineWidth = 2;
      for (let x = x1 + 40; x < x2; x += 60) { b.beginPath(); b.moveTo(x, y + 26); b.lineTo(x - 14, bottom - 8); b.stroke(); }
      if (ar.id !== 'dojo') { b.fillStyle = '#16285A'; b.beginPath(); b.moveTo(x1, y + 70); b.lineTo(x2, y + 70); b.lineTo(x2 - 60, y + 110); b.lineTo(x1 + 60, y + 110); b.fill(); }
    } else {
      b.fillStyle = '#00000040'; b.fillRect(x1 + 6, y + 8, x2 - x1, 12);
      b.fillStyle = '#2459F5'; roundRect(b, x1, y, x2 - x1, 14, 7); b.fill();
      b.fillStyle = '#7FA0FF'; b.fillRect(x1 + 8, y + 2, x2 - x1 - 16, 3);
      b.fillStyle = '#38D9C5'; b.fillRect(x1 + 8, y + 10, 10, 4); b.fillRect(x2 - 18, y + 10, 10, 4);
    }
  }
  return c;
}
function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

function drawStick(c, J, F, alpha) {
  const col = F.flash > 0 ? '#ffffff' : F.r.color;
  c.save(); c.globalAlpha = alpha == null ? 1 : alpha; c.lineCap = 'round'; c.lineJoin = 'round';
  const limbs = [['hip', 'kB', 'fB'], ['sh', 'eB', 'hB'], ['hip', 'neck'], ['hip', 'kF', 'fF'], ['sh', 'eF', 'hF']];
  const path = (arr) => { c.beginPath(); c.moveTo(J[arr[0]][0], J[arr[0]][1]); for (let i = 1; i < arr.length; i++) c.lineTo(J[arr[i]][0], J[arr[i]][1]); c.stroke(); };
  /* outline pass then color pass; back limbs darker */
  c.strokeStyle = F.r.trim; c.globalAlpha *= 0.22; c.lineWidth = 17; for (const l of limbs) path(l);
  c.globalAlpha = alpha == null ? 1 : alpha;
  c.strokeStyle = C.deep; c.lineWidth = 12; for (const l of limbs) path(l);
  limbs.forEach((l, i) => { c.strokeStyle = i < 2 ? shade(col, -0.22) : col; c.lineWidth = 8; path(l); });
  /* weapon */
  if (F.weapon && !F.ko) drawWeapon(c, J, F);
  /* head */
  const [hx, hy] = J.head, f = F.f;
  drawAccessory(c, F, hx, hy, 'back');
  c.fillStyle = F.r.trim; c.globalAlpha *= 0.22; c.beginPath(); c.arc(hx, hy, L.head + 7, 0, TAU); c.fill(); c.globalAlpha = alpha == null ? 1 : alpha;
  c.fillStyle = C.deep; c.beginPath(); c.arc(hx, hy, L.head + 3, 0, TAU); c.fill();
  c.fillStyle = col; c.beginPath(); c.arc(hx, hy, L.head, 0, TAU); c.fill();
  /* eye */
  if (!F.ko) { c.fillStyle = C.deep; c.fillRect(hx + f * 4 - 2, hy - 4, 4, 7); if (F.state === 'hurt') { c.strokeStyle = C.deep; c.lineWidth = 2; c.beginPath(); c.moveTo(hx + f * 2, hy - 5); c.lineTo(hx + f * 8, hy + 2); c.moveTo(hx + f * 8, hy - 5); c.lineTo(hx + f * 2, hy + 2); c.stroke(); } }
  else { c.strokeStyle = C.deep; c.lineWidth = 2; c.beginPath(); c.moveTo(hx - 5, hy - 4); c.lineTo(hx + 1, hy + 2); c.moveTo(hx + 1, hy - 4); c.lineTo(hx - 5, hy + 2); c.stroke(); }
  drawAccessory(c, F, hx, hy, 'front');
  c.restore();
}
function drawAccessory(c, F, hx, hy, layer) {
  const f = F.ko ? 1 : F.f, tr = F.r.trim, a = F.r.acc;
  if (a === 'band') {
    if (layer === 'back') {
      c.strokeStyle = tr; c.lineWidth = 4; c.beginPath(); c.moveTo(hx - f * 10, hy - 4);
      const tail = F.band; for (let i = 1; i < Math.min(tail.length, 6); i++) { const t = tail[i]; c.lineTo(t[0] - f * (10 + i * 5), t[1] - 4 + i * 2 + Math.sin(state.t * 14 + i) * 2); }
      if (tail.length < 3) { c.lineTo(hx - f * 26, hy + 2); }
      c.stroke();
    } else { c.fillStyle = tr; c.fillRect(hx - 13, hy - 7, 26, 5); }
  } else if (a === 'spikes' && layer === 'back') {
    c.fillStyle = C.deep; c.beginPath(); for (let i = -1; i <= 1; i++) { c.moveTo(hx + i * 9 - 7, hy - 8); c.lineTo(hx + i * 11 - f * 4, hy - 27 + Math.abs(i) * 5); c.lineTo(hx + i * 9 + 7, hy - 8); } c.fill();
    c.fillStyle = F.r.color; c.beginPath(); for (let i = -1; i <= 1; i++) { c.moveTo(hx + i * 9 - 5, hy - 8); c.lineTo(hx + i * 11 - f * 4, hy - 24 + Math.abs(i) * 5); c.lineTo(hx + i * 9 + 5, hy - 8); } c.fill();
  } else if (a === 'cap' && layer === 'front') {
    c.fillStyle = '#1C8F82'; c.beginPath(); c.arc(hx, hy - 2, L.head + 1, Math.PI, TAU); c.fill();
    c.fillRect(f > 0 ? hx : hx - 22, hy - 4, 22, 4);
    c.fillStyle = tr; c.fillRect(hx - 2, hy - 15, 4, 4);
  } else if (a === 'bun' && layer === 'back') {
    c.fillStyle = C.deep; c.beginPath(); c.arc(hx - f * 13, hy - 9, 9, 0, TAU); c.fill();
    c.fillStyle = shade(F.r.color, -0.15); c.beginPath(); c.arc(hx - f * 13, hy - 9, 7, 0, TAU); c.fill();
    c.strokeStyle = tr; c.lineWidth = 3; c.beginPath(); c.moveTo(hx - f * 18, hy - 7); c.quadraticCurveTo(hx - f * 26, hy + 4 + Math.sin(state.t * 8) * 3, hx - f * 22, hy + 14); c.stroke();
  }
}
function drawWeapon(c, J, F) {
  const [x, y] = J.hF;
  const ang = Math.atan2(J.hF[1] - J.eF[1], J.hF[0] - J.eF[0]);
  const gun = F.weapon === 'blaster' || F.weapon === 'beam';
  drawIcon(c, F.weapon, x, y, 1, gun ? (F.f > 0 ? 0 : Math.PI) : ang, F.f);
}
/* Weapon art. Drawn around the grip at (x, y), pointing along ang. */
function drawIcon(c, w, x, y, s, ang, f) {
  f = f || 1;
  c.save(); c.translate(x, y); c.rotate(ang || 0); c.scale(s, s); c.lineCap = 'round'; c.lineJoin = 'round';
  const line = (x1, y1, x2, y2, wd, col) => { c.strokeStyle = C.deep; c.lineWidth = wd + 4; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.strokeStyle = col; c.lineWidth = wd; c.stroke(); };
  if (w === 'staff') { line(-30, 0, 62, 0, 5, C.sun); c.fillStyle = C.coral; c.beginPath(); c.arc(62, 0, 5, 0, TAU); c.fill(); }
  else if (w === 'sword') { line(-8, 0, 6, 0, 5, '#8A6A3A'); line(0, -9, 0, 9, 4, C.sun); line(8, 0, 66, 0, 6, '#DDE6FF'); c.strokeStyle = '#ffffffaa'; c.lineWidth = 2; c.beginPath(); c.moveTo(12, -1); c.lineTo(60, -1); c.stroke(); }
  else if (w === 'hammer') { line(-14, 0, 52, 0, 5, '#B98A4E'); c.fillStyle = C.deep; roundRect(c, 44, -20, 30, 40, 6); c.fill(); c.fillStyle = C.coral; roundRect(c, 47, -17, 24, 34, 4); c.fill(); c.fillStyle = '#ffffff55'; c.fillRect(50, -14, 5, 28); }
  else if (w === 'boomerang') { c.strokeStyle = C.deep; c.lineWidth = 11; c.beginPath(); c.moveTo(-4, -18); c.lineTo(12, 0); c.lineTo(-4, 18); c.stroke(); c.strokeStyle = '#5C86FF'; c.lineWidth = 7; c.stroke(); c.strokeStyle = C.mint; c.lineWidth = 2; c.beginPath(); c.moveTo(-2, -15); c.lineTo(10, -2); c.stroke(); }
  else if (w === 'bomb') { c.fillStyle = C.deep; c.beginPath(); c.arc(8, 0, 13, 0, TAU); c.fill(); c.fillStyle = '#2B3B6E'; c.beginPath(); c.arc(8, 0, 10, 0, TAU); c.fill(); c.fillStyle = '#ffffff55'; c.beginPath(); c.arc(4, -4, 3, 0, TAU); c.fill(); c.strokeStyle = C.sun; c.lineWidth = 2; c.beginPath(); c.moveTo(14, -9); c.quadraticCurveTo(20, -18, 24, -14); c.stroke(); c.fillStyle = C.coral; c.beginPath(); c.arc(24, -14, 3 + Math.sin(state.t * 30), 0, TAU); c.fill(); }
  else if (w === 'blaster') { c.scale(1, f); c.fillStyle = C.deep; c.fillRect(-4, -9, 32, 14); c.fillRect(-2, 2, 9, 12); c.fillStyle = C.mint; c.fillRect(-2, -7, 28, 10); c.fillRect(0, 3, 5, 9); c.fillStyle = C.sun; c.fillRect(22, -5, 6, 6); }
  else if (w === 'beam') { c.scale(1, f); c.fillStyle = C.deep; roundRect(c, -16, -14, 58, 24, 7); c.fill(); c.fillRect(-4, 6, 10, 14); c.fillStyle = C.sun; roundRect(c, -13, -11, 52, 18, 5); c.fill(); c.fillStyle = C.coral; c.fillRect(30, -9, 9, 14); c.fillStyle = '#fff'; c.fillRect(-6, -8, 26, 3); c.fillStyle = C.sun; c.fillRect(-2, 8, 6, 10); }
  c.restore();
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, p = Math.abs(amt);
  r = Math.round((t - r) * p + r); gg = Math.round((t - gg) * p + gg); b = Math.round((t - b) * p + b);
  return '#' + ((1 << 24) + (r << 16) + (gg << 8) + b).toString(16).slice(1);
}
function ragJoints(F) { const R = F.rag, J = {}; for (const k in R) J[k] = [R[k].x, R[k].y]; J.sh = J.neck; return J; }

function drawFighter(F) {
  if (F.gone) return;
  const J = F.rag ? ragJoints(F) : joints(F);
  /* shadow */
  const gy = groundUnder(F.x, F.y);
  if (gy !== null && !F.rag) { const d = clamp((gy - F.y) / 300, 0, 1); g.fillStyle = `rgba(0,0,0,${0.35 * (1 - d)})`; g.beginPath(); g.ellipse(F.x, gy + 2, 26 * (1 - d * 0.5), 6, 0, 0, TAU); g.fill(); }
  const blink = F.inv > 0 && !F.ko && Math.floor(F.inv / 5) % 2 === 0;
  drawStick(g, J, F, blink ? 0.35 : 1);
  if (F.state === 'block' && !F.ko) { g.strokeStyle = C.mint; g.globalAlpha = 0.5 + 0.3 * Math.sin(state.t * 20); g.lineWidth = 3; g.beginPath(); g.arc(F.x + F.f * 8, F.y - 60, 52, -1.2, 1.2); if (F.f < 0) { g.beginPath(); g.arc(F.x - 8, F.y - 60, 52, Math.PI - 1.2, Math.PI + 1.2); } g.stroke(); g.globalAlpha = 1; }
  /* tag */
  if (!F.ko && !CLEAN && state.mode !== 'demo') {
    const label = F.ctrl === 'cpu' ? 'CPU' : F.ctrl === 'p1' ? 'P1' : 'P2';
    const ty = Math.max(22, J.head[1] - 34);
    g.fillStyle = F.r.color; g.font = '800 12px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(label, J.head[0], ty);
    g.beginPath(); g.moveTo(J.head[0] - 5, ty + 4); g.lineTo(J.head[0] + 5, ty + 4); g.lineTo(J.head[0], ty + 9); g.fill();
  }
  if (F.y < -10 && !F.ko) { g.fillStyle = F.r.color; g.beginPath(); g.moveTo(F.x, 8); g.lineTo(F.x - 10, 24); g.lineTo(F.x + 10, 24); g.fill(); }
}
function groundUnder(x, y) { const p = platBelow(x, y); return p ? p[2] : null; }
function drawGhost(p) {
  const F = p.F, save = F.pose, sx = F.x, sy = F.y;
  F.pose = p.pose; F.x = p.x; F.y = p.y + 60;
  const J = joints(F); F.pose = save; F.x = sx; F.y = sy;
  g.save(); g.globalAlpha = (p.life / p.max) * 0.45; g.strokeStyle = F.r.color; g.lineWidth = 8; g.lineCap = 'round';
  for (const l of [['hip', 'kF', 'fF'], ['hip', 'kB', 'fB'], ['hip', 'neck'], ['sh', 'eF', 'hF'], ['sh', 'eB', 'hB']]) { g.beginPath(); g.moveTo(...J[l[0]]); for (let i = 1; i < l.length; i++) g.lineTo(...J[l[i]]); g.stroke(); }
  g.fillStyle = F.r.color; g.beginPath(); g.arc(J.head[0], J.head[1], L.head, 0, TAU); g.fill(); g.restore();
}
function drawParts() {
  for (const p of state.parts) {
    const a = clamp(p.life / p.max, 0, 1);
    if (p.type === 'ghost') { drawGhost(p); continue; }
    g.globalAlpha = a;
    if (p.type === 'line') { g.strokeStyle = p.color; g.lineWidth = p.size; g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); g.stroke(); }
    else if (p.type === 'ring') { g.strokeStyle = p.color; g.lineWidth = 4 * a; g.beginPath(); g.arc(p.x, p.y, p.size + (1 - a) * 50, 0, TAU); g.stroke(); }
    else { g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, p.size * (p.type === 'dust' ? 2 - a : a + 0.3), 0, TAU); g.fill(); }
  }
  g.globalAlpha = 1;
}
function drawProjs() {
  for (const p of state.projs) {
    if (p.type === 'beam') {
      const a = clamp(p.life / p.max, 0, 1), x1 = p.x, x2 = p.x2, w = 46 * a + 6;
      g.save(); g.globalAlpha = 0.35 * a; g.fillStyle = C.sun; g.fillRect(Math.min(x1, x2), p.y - w, Math.abs(x2 - x1), w * 2);
      g.globalAlpha = a; g.fillStyle = C.sun; g.fillRect(Math.min(x1, x2), p.y - w * 0.45, Math.abs(x2 - x1), w * 0.9);
      g.fillStyle = '#fff'; g.fillRect(Math.min(x1, x2), p.y - w * 0.18, Math.abs(x2 - x1), w * 0.36); g.restore();
      continue;
    }
    if (p.type === 'boomer') { drawIcon(g, 'boomerang', p.x, p.y, 1, state.t * 22, 1); continue; }
    if (p.type === 'bomb') { drawIcon(g, 'bomb', p.x - 8, p.y, 1, state.t * 8, 1); continue; }
    if (p.type === 'bolt') { g.fillStyle = p.owner.r.color; g.fillRect(p.x - 14, p.y - 3, 28, 6); g.fillStyle = '#fff'; g.fillRect(p.x - 8, p.y - 1.5, 16, 3); }
    else if (p.type === 'flare') { const r = p.r + Math.sin(state.t * 30) * 2; g.fillStyle = '#FF795F55'; g.beginPath(); g.arc(p.x, p.y, r + 8, 0, TAU); g.fill(); g.fillStyle = C.coral; g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill(); g.fillStyle = C.sun; g.beginPath(); g.arc(p.x + Math.sign(p.vx) * 4, p.y, r * 0.5, 0, TAU); g.fill(); }
    else { g.fillStyle = '#38D9C5aa'; g.beginPath(); g.moveTo(p.x - 26, p.y); g.quadraticCurveTo(p.x, p.y - 70 - Math.sin(state.t * 30) * 8, p.x + 26, p.y); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(p.x - 16, p.y - 4); g.quadraticCurveTo(p.x, p.y - 48, p.x + 16, p.y - 4); g.stroke(); }
  }
}
function drawCrates() {
  for (const c of state.crates) {
    if (c.t > 15 && Math.floor(c.t * 8) % 2) continue;
    const sh = c.shake > 0 ? Math.sin(c.t * 90) * 4 : 0;
    const x = c.x + sh, y = c.y - 34 + (c.landed ? 0 : 0);
    if (!c.landed) { g.strokeStyle = '#ffffff66'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 18, y); g.lineTo(x, y - 36); g.lineTo(x + 18, y); g.stroke(); g.fillStyle = C.mint; g.beginPath(); g.arc(x, y - 42, 22, Math.PI, TAU); g.fill(); g.fillStyle = '#ffffff55'; g.fillRect(x - 2, y - 64, 4, 22); }
    else { g.fillStyle = `rgba(255,202,66,${0.18 + 0.1 * Math.sin(state.t * 5)})`; g.beginPath(); g.arc(x, y + 16, 34, 0, TAU); g.fill(); }
    g.fillStyle = C.deep; roundRect(g, x - 21, y - 3, 42, 38, 6); g.fill();
    g.fillStyle = C.blue; roundRect(g, x - 18, y, 36, 32, 5); g.fill();
    g.fillStyle = C.sun; g.fillRect(x - 4, y, 8, 32); g.fillRect(x - 18, y + 9, 36, 6);
    g.fillStyle = C.deep; roundRect(g, x - 9, y + 5, 18, 16, 4); g.fill();
    g.fillStyle = '#fff'; g.font = '900 14px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('?', x, y + 18);
    if (c.hp === 1) { g.strokeStyle = C.deep; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 14, y + 4); g.lineTo(x - 6, y + 14); g.lineTo(x - 12, y + 24); g.stroke(); }
  }
  for (const r of state.reveals) {
    const w = WEAPONS[r.weapon], tier = TIERS[w.tier];
    const k = clamp(r.t / 0.9, 0, 1);
    let x = r.x, y = r.y - 60 - Math.min(r.t, 0.35) * 120;
    if (r.t > 0.9 && r.F) { const q = clamp((r.t - 0.9) / 0.3, 0, 1); x = lerp(x, r.F.x, q); y = lerp(y, r.F.y - 80, q); }
    const show = r.t < 0.5 ? Object.keys(WEAPONS)[Math.floor(r.t * 18) % 7] : r.weapon;
    g.save(); g.globalAlpha = r.t > 1.1 ? clamp((1.3 - r.t) / 0.2, 0, 1) : 1;
    g.fillStyle = r.t < 0.5 ? '#ffffff22' : tier.color + '55'; g.beginPath(); g.arc(x, y, 34 + (r.t >= 0.5 ? 6 * Math.sin(state.t * 12) : 0), 0, TAU); g.fill();
    if (r.t >= 0.5) { g.strokeStyle = tier.color; g.lineWidth = 3; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + state.t * 2; g.beginPath(); g.moveTo(x + Math.cos(a) * 40, y + Math.sin(a) * 40); g.lineTo(x + Math.cos(a) * 54, y + Math.sin(a) * 54); g.stroke(); } }
    drawIcon(g, show, x - 18, y, 0.75, show === 'boomerang' || show === 'bomb' ? 0 : -0.5, 1);
    g.restore();
    void k;
  }
  for (const l of state.loose) {
    if (l.t > 8 && Math.floor(l.t * 8) % 2) continue;
    const bob = l.landed ? Math.sin(state.t * 5 + l.x) * 3 : 0;
    g.fillStyle = TIERS[WEAPONS[l.weapon].tier].color + '40'; g.beginPath(); g.ellipse(l.x, l.y - 4, 26, 7, 0, 0, TAU); g.fill();
    drawIcon(g, l.weapon, l.x - 18, l.y - 18 + bob, 0.7, l.landed ? -0.3 : l.t * 12, 1);
  }
}
function drawHud() {
  if (CLEAN) return;
  const [A, B] = state.fighters;
  bar(A, 40, false); bar(B, W - 40, true);
  /* timer */
  g.fillStyle = C.mid; g.strokeStyle = C.blue; g.lineWidth = 3; roundRect(g, W / 2 - 38, 14, 76, 52, 12); g.fill(); g.stroke();
  g.fillStyle = state.timer < 10 && state.phase === 'fight' ? C.coral : C.ink; g.font = '900 30px system-ui,sans-serif'; g.textAlign = 'center';
  g.fillText(state.mode === 'demo' && !AUTOPLAY ? '∞' : String(Math.ceil(state.timer)), W / 2, 51);
  /* banner */
  const bn = state.banner;
  if (bn) {
    const t = bn.t, a = t < 0.15 ? t / 0.15 : t > bn.dur - 0.25 ? Math.max(0, (bn.dur - t) / 0.25) : 1;
    const s = 1 + Math.max(0, 0.15 - t) * 3;
    g.save(); g.globalAlpha = a; g.translate(W / 2, H * 0.4); g.scale(s, s);
    g.font = '900 86px system-ui,sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round';
    g.lineWidth = 14; g.strokeStyle = C.mid; g.strokeText(bn.text, 0, 0);
    g.fillStyle = bn.fight ? C.sun : bn.text === 'K.O.' ? C.coral : C.ink; g.fillText(bn.text, 0, 0);
    if (bn.sub) { g.font = '800 26px system-ui,sans-serif'; g.lineWidth = 8; g.strokeText(bn.sub, 0, 46); g.fillStyle = C.ink; g.fillText(bn.sub, 0, 46); }
    g.restore();
  }
  if (state.phase === 'over' && state.winner) {
    const w = state.winner;
    g.save(); g.font = '900 64px system-ui,sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = C.mid;
    const txt = w.r.name.toUpperCase() + ' WINS'; g.strokeText(txt, W / 2, H * 0.38); g.fillStyle = w.r.color; g.fillText(txt, W / 2, H * 0.38); g.restore();
  }
  /* floating texts */
  for (const t of state.texts) {
    g.save(); g.globalAlpha = clamp(1.1 - t.t, 0, 1); g.font = `900 ${t.small ? 18 : 26}px system-ui,sans-serif`; g.textAlign = 'center'; g.lineJoin = 'round';
    const x = clamp(t.x, 120, W - 120), y = clamp(t.y - t.t * 40, 90, H - 40);
    g.lineWidth = 6; g.strokeStyle = C.mid; g.strokeText(t.text, x, y); g.fillStyle = t.color; g.fillText(t.text, x, y); g.restore();
  }
}
function bar(F, x, right) {
  const w = 460, y = 22, d = right ? -1 : 1, x0 = right ? x - w : x;
  g.textAlign = right ? 'right' : 'left';
  g.fillStyle = C.mid; roundRect(g, x0 - 4, y - 4, w + 8, 30, 9); g.fill();
  g.fillStyle = '#ffffff22'; roundRect(g, x0, y, w, 22, 6); g.fill();
  const sw = w * clamp(F.shownHp / 100, 0, 1), hw = w * clamp(F.hp / 100, 0, 1);
  g.fillStyle = C.coral; g.fillRect(right ? x - sw : x0, y, sw, 22);
  g.fillStyle = F.hp < 30 ? C.coral : F.r.color === C.coral ? C.sun : F.r.color; g.fillRect(right ? x - hw : x0, y, hw, 22);
  g.fillStyle = '#ffffff40'; g.fillRect(right ? x - hw : x0, y + 2, hw, 5);
  /* name and wins */
  g.font = '900 17px system-ui,sans-serif'; g.fillStyle = C.ink;
  const tag = F.ctrl === 'cpu' ? (state.mode === 'demo' ? '' : ' · CPU') : F.ctrl === 'p1' ? ' · P1' : ' · P2';
  g.fillText(F.r.name.toUpperCase() + tag, x, y + 48);
  for (let i = 0; i < need() && state.rounds < 99; i++) { g.fillStyle = i < F.wins ? C.sun : '#ffffff30'; g.beginPath(); g.arc(x + d * (w - 10 - i * 22), y + 42, 7, 0, TAU); g.fill(); }
  /* special meter and guard */
  const mw = 220, my = y + 58, mx = right ? x - mw : x;
  g.fillStyle = '#ffffff1c'; roundRect(g, mx, my, mw, 10, 5); g.fill();
  const full = F.meter >= 100;
  g.fillStyle = full ? (Math.floor(state.t * 8) % 2 ? C.sun : '#fff') : C.sun; const mm = mw * F.meter / 100; roundRect(g, right ? x - mm : mx, my, Math.max(mm, 1), 10, 5); g.fill();
  g.font = '800 11px system-ui,sans-serif'; g.fillStyle = full ? C.sun : '#8EA2D6';
  g.fillText(full ? 'SPECIAL READY: ' + F.r.sname.toUpperCase() : 'SPECIAL', x + d * (mw + 10), my + 9);
  if (F.guard < 100) { g.fillStyle = C.mint; g.fillRect(right ? x - mw * F.guard / 100 : mx, my + 14, mw * F.guard / 100, 3); }
  if (F.weapon) {
    const w = WEAPONS[F.weapon], tc = TIERS[w.tier].color, bx = right ? x - 44 : x;
    g.fillStyle = C.mid; roundRect(g, bx, my + 20, 44, 34, 8); g.fill(); g.strokeStyle = tc; g.lineWidth = 2; g.stroke();
    drawIcon(g, F.weapon, bx + (F.weapon === 'bomb' || F.weapon === 'boomerang' ? 14 : 6), my + 37, F.weapon === 'staff' || F.weapon === 'sword' || F.weapon === 'hammer' ? 0.42 : 0.6, F.weapon === 'bomb' || F.weapon === 'boomerang' ? 0 : -0.35, 1);
    g.textAlign = right ? 'right' : 'left'; g.font = '900 13px system-ui,sans-serif'; g.fillStyle = tc;
    const tx = right ? bx - 8 : bx + 52;
    g.fillText(w.name.toUpperCase(), tx, my + 33);
    for (let i = 0; i < Math.min(F.ammo, 10); i++) { g.fillStyle = '#fff'; g.fillRect(right ? tx - 6 - i * 9 : tx + i * 9, my + 40, 6, 6); }
  }
}
function render() {
  if (bgArena !== state.arena) { bgCanvas = buildBackground(state.arena); bgArena = state.arena; }
  g.save();
  if (state.shake > 0.5) g.translate(rnd(-1, 1) * state.shake, rnd(-1, 1) * state.shake);
  g.drawImage(bgCanvas, -20, -20, W + 40, H + 40);
  drawCrates();
  for (const F of state.fighters) if (F.ctrl === 'cpu') drawFighter(F);
  for (const F of state.fighters) if (F.ctrl !== 'cpu') drawFighter(F);
  drawProjs(); drawParts();
  g.restore();
  drawHud();
}

/* staged still for the cover art (?cover=1&clean=1) */
function stageCover() {
  save.prefs.p1 = 0; save.prefs.p2 = 3; save.prefs.arena = 0;
  startMatch('cpu');
  state.phase = 'fight'; state.banner = null; state.items = false; state.loose = []; state.reveals = [];
  const [A, B] = state.fighters;
  Object.assign(A, { x: 560, y: 520, ground: null, f: 1, state: 'attack', move: MOVES.dive, moveId: 'dive', st: 10 });
  A.pose = Object.assign({}, P.dive, { lF1: 1.15, lF2: 1.2, lB1: -0.5, lB2: -1.5, lean: -0.42 });
  Object.assign(B, { x: 680, y: 600, f: -1, state: 'hurt' });
  B.ground = platAt(680, 600); B.pose = Object.assign({}, P.hurt);
  A.ctrl = 'cpu'; B.ctrl = 'cpu';
  A.band = [];
  const J = joints(A);
  for (let i = 0; i < 26; i++) { const a = rnd(0, TAU), d = rnd(20, 90); state.parts.push({ x: J.fF[0] + 10 + Math.cos(a) * d * 0.5, y: J.fF[1] + Math.sin(a) * d * 0.5, vx: Math.cos(a) * d * 22, vy: Math.sin(a) * d * 22, life: 0.33, max: 0.35, color: pick([C.sun, C.ink, C.sun, C.coral]), size: rnd(3, 6), type: 'line' }); }
  state.parts.push({ x: J.fF[0] + 6, y: J.fF[1], vx: 0, vy: 0, life: 0.18, max: 0.3, color: C.sun, size: 16, type: 'ring' });
  for (let i = 1; i <= 4; i++) state.parts.push({ x: A.x - i * 34, y: A.y - 60 - i * 26, vx: 0, vy: 0, life: 0.22 - i * 0.04, max: 0.22, type: 'ghost', F: A, pose: Object.assign({}, A.pose) });
  state.crates.push({ x: 860, y: 450, landed: true, t: 0, hp: 2, shake: 0, open: false });
  state.projs.push({ type: 'flare', x: 1000, y: 260, vx: -1, vy: 0, owner: B, r: 17, life: 1 });
  state.paused = true;
}

/* ---------------- loop ---------------- */
let last = 0, acc = 0, slowAcc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!last) last = now;
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (state.paused || BN.paused || !state.fighters.length) { render(); return; }
  if (state.slow > 0) { state.slow -= dt; dt *= 0.3; }
  acc += dt;
  let n = 0;
  while (acc >= DT && n < 5) { step(); acc -= DT; n++; }
  if (n === 5) acc = 0;
  render();
}

/* ---------------- menus ---------------- */
function segBind(id, value, cb) {
  const el = $(id);
  el.querySelectorAll('button').forEach((b) => {
    b.classList.toggle('on', b.dataset.v === String(value));
    b.onclick = () => { el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); cb(b.dataset.v); persist(); refreshMenu(); };
  });
}
function portrait(ri, size) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size * 2;
  const c = cv.getContext('2d'); c.scale(2 * size / 132, 2 * size / 132);
  const F = makeFighter(0, ri, 66, 1, 'p1'); F.y = 126; F.ground = [0, 132, 126]; F.pose = Object.assign({}, P.idle);
  drawStick(c, joints(F), F, 1);
  return cv;
}
function buildPickers() {
  for (const [id, key] of [['p1Pick', 'p1'], ['p2Pick', 'p2']]) {
    const el = $(id); el.innerHTML = '';
    ROSTER.forEach((r, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', r.name); b.title = r.name;
      b.appendChild(portrait(i, 48));
      b.onclick = () => { save.prefs[key] = i; persist(); refreshMenu(); };
      el.appendChild(b);
    });
  }
  const as = $('arenaSeg'); as.innerHTML = '';
  ARENAS.forEach((a, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.v = String(i); b.textContent = a.name; as.appendChild(b); });
}
function refreshMenu() {
  const p = save.prefs;
  segBind('modeSeg', p.mode, (v) => { p.mode = v; });
  segBind('diffSeg', p.diff, (v) => { p.diff = v; });
  segBind('arenaSeg', p.arena, (v) => { p.arena = +v; });
  segBind('roundSeg', p.rounds, (v) => { p.rounds = +v; });
  segBind('itemSeg', p.items, (v) => { p.items = v; });
  $('diffField').hidden = p.mode !== 'cpu';
  document.body.classList.toggle('pvp', p.mode === 'pvp');
  $('p2Label').textContent = p.mode === 'cpu' ? 'CPU' : 'Player 2';
  $('ctlP2').hidden = p.mode !== 'pvp';
  document.querySelector('#ctlP1 .solo').hidden = p.mode !== 'cpu';
  for (const [id, key, nm] of [['p1Pick', 'p1', 'p1Name'], ['p2Pick', 'p2', 'p2Name']]) {
    $(id).querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i === p[key]));
    const r = ROSTER[p[key]]; $(nm).innerHTML = `${r.name}<small>${r.desc}</small>`;
  }
  const s = save.stats;
  $('record').textContent = s.wins || s.losses ? `Record vs CPU: ${s.wins} wins · ${s.losses} losses · best streak ${s.best}` : 'Tip: hit a prize box twice to open it and grab a random weapon.';
}
function showMenu() {
  state.paused = false;
  $('menu').hidden = false; $('pause').hidden = true; $('result').hidden = true; $('topbar').hidden = true; $('touch').hidden = true;
  refreshMenu();
  startMatch('demo');
  BN.focus($('fightBtn'));
}
function play() {
  $('menu').hidden = true; $('result').hidden = true; $('pause').hidden = true;
  $('topbar').hidden = CLEAN;
  $('touch').hidden = !(BN.touch && save.prefs.mode === 'cpu') || CLEAN;
  if (BN.touch && save.prefs.mode === 'pvp') $('touch').hidden = false;
  held.clear();
  state.paused = false;
  startMatch(save.prefs.mode);
  BN.audio.ctx();
  canvas.focus && window.focus();
}
function togglePause(force) {
  if (state.mode === 'demo' || state.phase === 'over') return;
  state.paused = force == null ? !state.paused : force;
  $('pause').hidden = !state.paused;
  if (state.paused) { BN.gameplayStop(); BN.focus($('resumeBtn')); } else BN.gameplayStart();
}
function showResult(w) {
  if (state.mode === 'demo') return;
  const p1 = state.fighters.find((F) => F.ctrl === 'p1');
  const s = state.matchStats;
  $('resultTitle').textContent = state.mode === 'cpu' ? (w === p1 ? 'You win!' : 'CPU wins') : `${w.ctrl === 'p1' ? 'Player 1' : 'Player 2'} wins`;
  $('resultText').textContent = state.mode === 'cpu' ? (w === p1 ? `${w.r.name} takes the match. Current win streak: ${save.stats.streak}.` : `${w.r.name} was too strong this time. Try blocking with down before you strike back.`) : `${w.r.name} takes it ${state.fighters[w.idx].wins}–${state.fighters[1 - w.idx].wins}.`;
  $('resultStats').innerHTML = `<div>HITS<strong>${s.hits}</strong></div><div>BEST COMBO<strong>${s.maxCombo}</strong></div><div>DAMAGE<strong>${Math.round(s.dealt)}</strong></div>`;
  $('result').hidden = false; $('touch').hidden = true;
  BN.focus($('againBtn'));
}
function setupTouch() {
  document.querySelectorAll('#touch button').forEach((b) => {
    const k = b.dataset.k;
    const down = (e) => { e.preventDefault(); touchHeld[k] = true; b.classList.add('on'); BN.audio.ctx(); };
    const up = (e) => { e.preventDefault(); touchHeld[k] = false; b.classList.remove('on'); };
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  });
}
function updateMuteBtn() { $('muteBtn').textContent = save.prefs.mute ? '✕' : '♪'; $('muteBtn').setAttribute('aria-label', save.prefs.mute ? 'Sound off' : 'Sound on'); }

BN.ready(() => {
  loadSave();
  buildPickers();
  setupTouch();
  updateMuteBtn();
  $('fightBtn').onclick = play;
  $('resumeBtn').onclick = () => togglePause(false);
  $('restartBtn').onclick = () => { $('pause').hidden = true; play(); };
  $('quitBtn').onclick = () => { BN.gameplayStop(); showMenu(); };
  $('againBtn').onclick = play;
  $('menuBtn').onclick = showMenu;
  $('pauseBtn').onclick = (e) => { e.currentTarget.blur(); togglePause(); };
  $('muteBtn').onclick = (e) => { e.currentTarget.blur(); save.prefs.mute = !save.prefs.mute; persist(); updateMuteBtn(); };
  BN.onPause((p) => { if (p && state.mode !== 'demo' && state.phase !== 'over' && !state.paused) togglePause(true); });
  if (AUTOPLAY || COVER) {
    $('menu').hidden = true;
    startMatch('demo');
    if (COVER) stageCover();
  } else showMenu();
  requestAnimationFrame(frame);
  BN.loaded();
});
})();
