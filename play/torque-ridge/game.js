/* Torque Ridge, a Beatnivo Original. 2D physics trial bike with flips, wheelies and 15 tracks. */
(function () {
'use strict';
const $ = (id) => document.getElementById(id);
const params = BN.params;
const AUTOPLAY = params.get('autoplay') === '1';
const DEBUG = params.get('debug') === '1';
const SAVE_KEY = 'torqueridge';
const TOUCH = !!BN.touch;
if (TOUCH) document.documentElement.classList.add('touch');

const cv = $('cv');
const ctx = cv.getContext('2d');
let VW = 0, VH = 0, DPR = 1;
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  VW = window.innerWidth; VH = window.innerHeight;
  cv.width = Math.max(1, Math.round(VW * DPR)); cv.height = Math.max(1, Math.round(VH * DPR));
}
window.addEventListener('resize', resize); resize();

function rng(seed) { let s = (seed >>> 0) || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrapA = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const lerp = (a, b, t) => a + (b - a) * t;

/* ---------- themes ---------- */
const THEMES = {
  canyon: { name: 'Dust Canyon', sky: ['#F7885F', '#FFD39A'], sun: '#FFF3CF', l: ['#D9785F', '#B0544F', '#83394A'], ground: '#8A4630', deep: '#55271F', top: '#E9A35B', edge: '#FFD08A', dust: '#E9B47A', prop: 'canyon', sw: '#E9A35B' },
  quarry: { name: 'Pine Quarry', sky: ['#6FBDEB', '#D3F1FF'], sun: '#FFFFFF', l: ['#9CC3D2', '#6C9A93', '#3C6A5E'], ground: '#59646E', deep: '#333B44', top: '#5BB85F', edge: '#93E27F', dust: '#B9C2B0', prop: 'quarry', sw: '#5BB85F' },
  docks: { name: 'Neon Docks', sky: ['#090C29', '#2B1A5C'], sun: '#FF6FD8', l: ['#2C2F6E', '#1F2255', '#15173A'], ground: '#1F2340', deep: '#0F1120', top: '#38D9C5', edge: '#A8FFF4', dust: '#6E7BC0', prop: 'docks', stars: true, sw: '#38D9C5' }
};

/* ---------- tracks ----------
   Pieces (up is positive height):
   flat len | slope len h | line len h | hills n len amp | kick len h [keep] | gap len [h]
   land len h | steps n w h | logs n gap r | plat dx h len | cp | bowl len depth */
const LEVELS = [
  { w: 'canyon', name: 'First Throttle', time: 13, pts: 500, seed: 3, track: [
    ['flat', 380], ['hills', 2, 420, 20], ['flat', 160], ['slope', 340, 70], ['flat', 120], ['kick', 150, 30, 1], ['flat', 260], ['slope', 420, -100],
    ['cp'], ['flat', 220], ['logs', 3, 170, 11], ['flat', 220], ['kick', 200, 50], ['flat', 420], ['slope', 380, -60], ['hills', 1, 480, 36], ['flat', 200]] },
  { w: 'canyon', name: 'Mesa Hop', time: 14, pts: 1000, seed: 11, track: [
    ['flat', 360], ['slope', 300, 40], ['kick', 200, 50], ['gap', 150], ['land', 260, 60], ['flat', 240], ['hills', 2, 340, 40],
    ['cp'], ['flat', 160], ['slope', 360, 120], ['flat', 120], ['kick', 220, 60], ['gap', 230], ['land', 320, 110], ['flat', 220], ['slope', 420, -120],
    ['cp'], ['flat', 200], ['kick', 230, 80], ['gap', 260, -40], ['land', 360, 90], ['flat', 300]] },
  { w: 'canyon', name: 'Cactus Rollers', time: 21, pts: 1500, seed: 23, track: [
    ['flat', 340], ['hills', 3, 300, 60], ['flat', 160], ['cp'], ['hills', 2, 520, 120], ['flat', 200], ['slope', 300, 90], ['kick', 240, 90], ['gap', 320, -60],
    ['land', 380, 120], ['flat', 160], ['cp'], ['hills', 4, 260, 46], ['flat', 180], ['slope', 260, 60], ['kick', 260, 110], ['flat', 520], ['slope', 360, -120], ['flat', 260]] },
  { w: 'canyon', name: 'Red Steps', time: 34, pts: 800, seed: 31, track: [
    ['flat', 360], ['steps', 4, 120, 16], ['flat', 200], ['steps', 4, 120, -16], ['flat', 200], ['logs', 4, 130, 15],
    ['cp'], ['flat', 200], ['steps', 3, 150, 22], ['flat', 160], ['kick', 220, 60], ['gap', 220], ['land', 260, 60], ['flat', 160], ['steps', 3, 140, -22],
    ['cp'], ['flat', 200], ['slope', 320, 110], ['steps', 2, 180, 20], ['flat', 140], ['slope', 380, -150], ['logs', 3, 150, 15], ['flat', 300]] },
  { w: 'canyon', name: 'Big Sky Drop', time: 15, pts: 3000, seed: 41, track: [
    ['flat', 320], ['slope', 520, 220], ['flat', 120], ['kick', 260, 120], ['gap', 360, -120], ['land', 520, 240], ['flat', 220],
    ['cp'], ['flat', 120], ['slope', 460, 160], ['kick', 260, 130], ['gap', 400, -160], ['land', 600, 300], ['flat', 300], ['hills', 2, 400, 60], ['flat', 300]] },

  { w: 'quarry', name: 'Gravel Climb', time: 17, pts: 1200, seed: 51, track: [
    ['flat', 340], ['slope', 420, 150], ['flat', 140], ['slope', 380, 160], ['flat', 120], ['logs', 3, 140, 14], ['slope', 500, -200],
    ['cp'], ['flat', 180], ['line', 260, 120], ['flat', 120], ['line', 240, 120], ['flat', 120], ['kick', 200, 50], ['gap', 200, -30], ['land', 300, 80],
    ['cp'], ['flat', 160], ['hills', 2, 420, 90], ['slope', 520, -180], ['flat', 300]] },
  { w: 'quarry', name: 'Pine Gaps', time: 14, pts: 2000, seed: 61, track: [
    ['flat', 360], ['kick', 200, 50], ['gap', 180], ['land', 240, 50], ['flat', 160], ['kick', 220, 70], ['gap', 250], ['land', 280, 70],
    ['cp'], ['flat', 180], ['slope', 360, 100], ['kick', 240, 90], ['gap', 320, -40], ['land', 360, 130], ['flat', 160],
    ['cp'], ['kick', 200, 60], ['gap', 220, 30], ['flat', 180], ['kick', 220, 70], ['gap', 280, -30], ['land', 340, 100], ['flat', 300]] },
  { w: 'quarry', name: 'Crane Platforms', time: 15, pts: 1500, seed: 71, track: [
    ['flat', 340], ['slope', 260, 60], ['flat', 220], ['kick', 120, 24, 1], ['flat', 40], ['gap', 140, 10], ['flat', 220], ['kick', 80, 16, 1], ['gap', 160, -10], ['flat', 220], ['slope', 300, -150],
    ['cp'], ['flat', 320], ['plat', 300, 70, 320], ['kick', 220, 70], ['gap', 520, -40], ['flat', 260], ['slope', 300, -60],
    ['cp'], ['flat', 300], ['kick', 220, 80], ['gap', 300, -20], ['land', 340, 100], ['flat', 200], ['hills', 1, 360, 70], ['flat', 280]] },
  { w: 'quarry', name: 'Switchback Steps', time: 40, pts: 1000, seed: 81, track: [
    ['flat', 340], ['steps', 5, 110, 18], ['flat', 140], ['slope', 320, -100], ['steps', 3, 140, 24], ['flat', 160], ['logs', 3, 120, 16],
    ['cp'], ['flat', 160], ['line', 200, 110], ['flat', 80], ['steps', 3, 120, -24], ['flat', 120], ['line', 220, 130], ['flat', 420], ['kick', 200, 60], ['gap', 200, -60], ['land', 300, 80],
    ['cp'], ['flat', 160], ['steps', 4, 120, 20], ['flat', 120], ['slope', 480, -200], ['flat', 300]] },
  { w: 'quarry', name: 'Quarry Bowl', time: 21, pts: 3500, seed: 91, track: [
    ['flat', 420], ['kick', 260, 120], ['gap', 420, -140], ['land', 520, 240], ['flat', 200],
    ['cp'], ['bowl', 900, 260], ['flat', 520], ['kick', 200, 80], ['gap', 320, -100], ['land', 440, 160],
    ['cp'], ['flat', 200], ['hills', 2, 520, 140], ['flat', 300], ['kick', 280, 140], ['flat', 600], ['slope', 380, -200], ['flat', 300]] },

  { w: 'docks', name: 'Container Row', time: 23, pts: 2000, seed: 101, track: [
    ['flat', 360], ['steps', 1, 300, 26], ['steps', 1, 260, 26], ['steps', 1, 300, -26], ['flat', 120], ['kick', 200, 70], ['gap', 240, 0], ['land', 260, 70],
    ['cp'], ['flat', 160], ['line', 240, 100], ['steps', 1, 260, 26], ['flat', 60], ['gap', 220, -40], ['flat', 200], ['gap', 200, -40], ['flat', 160], ['steps', 2, 180, -24],
    ['cp'], ['flat', 160], ['kick', 260, 100], ['gap', 360, -60], ['land', 380, 140], ['flat', 300]] },
  { w: 'docks', name: 'Crate Stacks', time: 31, pts: 1500, seed: 111, track: [
    ['flat', 340], ['logs', 4, 110, 16], ['flat', 120], ['steps', 3, 100, 22], ['flat', 120], ['steps', 3, 100, -22], ['flat', 140],
    ['cp'], ['line', 240, 120], ['flat', 80], ['steps', 4, 90, -20], ['flat', 120], ['logs', 3, 120, 18], ['flat', 320], ['kick', 220, 80], ['gap', 260, -60], ['land', 300, 80],
    ['cp'], ['flat', 160], ['steps', 3, 110, 24], ['flat', 320], ['kick', 200, 50], ['gap', 260, -40], ['land', 320, 110], ['flat', 300]] },
  { w: 'docks', name: 'Harbor Leap', time: 14, pts: 4000, seed: 121, track: [
    ['flat', 420], ['kick', 260, 120], ['gap', 480, -180], ['land', 520, 280], ['flat', 260],
    ['cp'], ['flat', 200], ['kick', 260, 120], ['gap', 480, -120], ['land', 460, 220], ['flat', 260],
    ['cp'], ['flat', 100], ['kick', 240, 90], ['gap', 340, -60], ['land', 380, 140], ['flat', 340]] },
  { w: 'docks', name: 'Night Rails', time: 19, pts: 2500, seed: 131, track: [
    ['flat', 360], ['kick', 120, 30, 1], ['flat', 80], ['kick', 80, 20, 1], ['gap', 170, -70], ['flat', 200], ['kick', 80, 20, 1], ['gap', 190, -70], ['flat', 200], ['kick', 80, 20, 1], ['gap', 200, -70], ['flat', 160], ['slope', 300, 60], ['flat', 100],
    ['cp'], ['flat', 320], ['plat', 300, 90, 360], ['kick', 220, 80], ['gap', 600, -40], ['flat', 260], ['steps', 3, 110, -24],
    ['cp'], ['flat', 200], ['hills', 3, 300, 70], ['flat', 300], ['kick', 240, 100], ['gap', 340, -60], ['land', 380, 140], ['flat', 300]] },
  { w: 'docks', name: 'Torque Ridge', time: 42, pts: 5000, seed: 141, track: [
    ['flat', 320], ['steps', 3, 110, 22], ['flat', 300], ['kick', 220, 70], ['gap', 240, -40], ['land', 300, 90], ['logs', 3, 120, 16],
    ['cp'], ['flat', 300], ['slope', 300, -60], ['flat', 200], ['kick', 260, 130], ['gap', 480, -160], ['land', 560, 270], ['flat', 200], ['steps', 3, 130, 24],
    ['cp'], ['flat', 300], ['kick', 120, 30, 1], ['flat', 60], ['kick', 80, 20, 1], ['gap', 200, -70], ['flat', 200], ['kick', 80, 20, 1], ['gap', 220, -80], ['flat', 160], ['slope', 360, -60],
    ['cp'], ['bowl', 900, 280], ['flat', 520], ['kick', 240, 110], ['gap', 400, -180], ['land', 520, 260], ['flat', 360]] }
];
const WORLDS = [
  { id: 'canyon', from: 0 }, { id: 'quarry', from: 5 }, { id: 'docks', from: 10 }
];
function levelCode(i) { return (Math.floor(i / 5) + 1) + '-' + (i % 5 + 1); }

/* ---------- level builder ---------- */
const PIT = 'pit';
function buildLevel(idx) {
  const def = LEVELS[idx];
  const th = THEMES[def.w];
  const pts = [[-600, 0], [0, 0]];
  let x = 0, y = 0;
  const plats = [], cps = [0], gaps = [];
  const add = (nx, ny) => { pts.push([nx, ny]); x = nx; y = ny; };
  for (const p of def.track) {
    const k = p[0];
    if (k === 'flat') add(x + p[1], y);
    else if (k === 'line') add(x + p[1], y - p[2]);
    else if (k === 'slope') {
      const len = p[1], dy = -p[2], n = Math.max(2, Math.ceil(len / 22)), x0 = x, y0 = y;
      for (let i = 1; i <= n; i++) { const t = i / n; add(x0 + len * t, y0 + dy * (0.5 - 0.5 * Math.cos(Math.PI * t))); }
    } else if (k === 'hills') {
      const n = p[1], len = p[2], amp = p[3], seg = Math.ceil(len / 20), x0 = x, y0 = y;
      for (let i = 1; i <= seg * n; i++) { const t = i / seg; add(x0 + len * t, y0 - amp * (0.5 - 0.5 * Math.cos(2 * Math.PI * t))); }
    } else if (k === 'kick') {
      const len = p[1], h = p[2], keep = p[3], n = Math.ceil(len / 16), x0 = x, y0 = y;
      for (let i = 1; i <= n; i++) { const t = i / n; add(x0 + len * t, y0 - h * t * t); }
      if (!keep) { add(x + 10, y + h * 0.45); add(x + 22, y0); }
    } else if (k === 'gap') {
      const len = p[1], dy = -(p[2] || 0), y0 = y, x0 = x;
      pts.push([x0 + 1, PIT]); pts.push([x0 + len - 1, PIT]);
      gaps.push([x0, x0 + len]);
      add(x0 + len, y0 + dy);
    } else if (k === 'land') {
      const len = p[1], h = p[2], n = Math.ceil(len / 18), x0 = x, top = y;
      for (let i = 1; i <= n; i++) { const t = i / n; add(x0 + len * t, top + h * (1 - (1 - t) * (1 - t))); }
    } else if (k === 'steps') {
      const n = p[1], w = p[2], h = p[3];
      for (let i = 0; i < n; i++) {
        const sx = x, sy = y;
        if (h > 0) { add(sx + 3, sy - h * 0.6); add(sx + 7, sy - h); add(sx + w, sy - h); }
        else { add(sx + w - 7, sy); add(sx + w - 3, sy - h * 0.4); add(sx + w, sy - h); }
      }
    } else if (k === 'logs') {
      // smooth rollers: a cosine bump the wheels can roll over
      const n = p[1], gap = p[2], r = p[3], wdt = r * 4.4;
      for (let i = 0; i < n; i++) {
        add(x + gap, y);
        const x0 = x, y0 = y;
        for (let j = 1; j <= 12; j++) { const t = j / 12; pts.push([x0 + wdt * t, y0 - r * (0.5 - 0.5 * Math.cos(2 * Math.PI * t))]); }
        x = x0 + wdt; y = y0;
      }
    } else if (k === 'plat') {
      plats.push([x + p[1], y - p[2], p[3]]);
    } else if (k === 'bowl') {
      const len = p[1], d = p[2], n = Math.ceil(len / 18), x0 = x, y0 = y;
      for (let i = 1; i <= n; i++) { const t = i / n; add(x0 + len * t, y0 + d * Math.sin(Math.PI * t)); }
    } else if (k === 'cp') cps.push(x);
  }
  const finishX = x + 160;
  add(x + 900, y); add(x, y - 700);
  let maxY = -1e9;
  for (const q of pts) if (q[1] !== PIT && q[1] > maxY) maxY = q[1];
  const killY = maxY + 420, pitY = killY + 300;
  for (const q of pts) if (q[1] === PIT) q[1] = pitY;
  const level = { idx, def, th, pts, plats, cps, finishX, killY, gaps };
  // segments
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (a[0] === b[0] && a[1] === b[1]) continue;
    segs.push(mkSeg(a[0], a[1], b[0], b[1]));
  }
  for (const pl of plats) {
    const [px, py, len] = pl, t = 22;
    const poly = [[px, py], [px + len, py], [px + len - 6, py + t], [px + 6, py + t]];
    for (let i = 0; i < 4; i++) { const a = poly[i], b = poly[(i + 1) % 4]; segs.push(mkSeg(a[0], a[1], b[0], b[1])); }
  }
  level.segs = segs;
  const grid = new Map();
  for (const s of segs) {
    const c0 = Math.floor((Math.min(s.ax, s.bx) - 30) / 128), c1 = Math.floor((Math.max(s.ax, s.bx) + 30) / 128);
    for (let c = c0; c <= c1; c++) { let a = grid.get(c); if (!a) grid.set(c, a = []); a.push(s); }
  }
  level.grid = grid;
  // decoration
  const r = rng(def.seed * 7 + 1);
  const deco = [];
  for (let dx = -300; dx < finishX + 600; dx += 70 + r() * 220) {
    if (gaps.some((g) => dx > g[0] - 40 && dx < g[1] + 40)) continue;
    const gy = groundAt(level, dx);
    const gy2 = groundAt(level, dx + 20);
    if (Math.abs(gy2 - gy) > 14) continue;
    deco.push({ x: dx, y: gy, k: r(), s: 0.7 + r() * 0.6 });
  }
  level.deco = deco;
  return level;
}
function mkSeg(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, l = Math.sqrt(l2);
  return { ax, ay, bx, by, dx, dy, l2, nx: dy / l, ny: -dx / l, q: 0 };
}
// top surface height of the main track at x (ignores floating platforms)
function groundAt(level, x) {
  const p = level.pts;
  let lo = 0, hi = p.length - 1;
  if (x <= p[0][0]) return p[0][1];
  if (x >= p[hi][0]) return p[hi][1];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m][0] <= x) lo = m; else hi = m; }
  let best = 1e9;
  for (let i = Math.max(0, lo - 3); i < Math.min(p.length - 1, lo + 4); i++) {
    const a = p[i], b = p[i + 1];
    if (x < Math.min(a[0], b[0]) || x > Math.max(a[0], b[0])) continue;
    const yy = b[0] === a[0] ? Math.min(a[1], b[1]) : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
    if (yy < best) best = yy;
  }
  return best === 1e9 ? p[lo][1] : best;
}
function surfaceAt(level, x, fromY) {
  // highest walkable surface below fromY (platforms included)
  let best = groundAt(level, x);
  for (const pl of level.plats) if (x >= pl[0] && x <= pl[0] + pl[2] && pl[1] >= fromY && pl[1] < best) best = pl[1];
  return best;
}

/* ---------- collision ---------- */
const hit = { nx: 0, ny: 0, d: 0, n: 0 };
let qid = 0;
// One-sided collision: every segment is solid on its right-hand side (tracks run left to right,
// platforms are clockwise). Resolves the shallowest overlap first so thin walls cannot be tunnelled.
function collide(level, q, r) {
  hit.nx = 0; hit.ny = 0; hit.d = 0; hit.n = 0;
  for (let pass = 0; pass < 3; pass++) {
    qid++;
    let best = null, bestSd = -1e9, bnx = 0, bny = 0;
    const c0 = Math.floor((q.x - r) / 128), c1 = Math.floor((q.x + r) / 128);
    for (let c = c0; c <= c1; c++) {
      const cell = level.grid.get(c); if (!cell) continue;
      for (let i = 0; i < cell.length; i++) {
        const s = cell[i];
        if (s.q === qid) continue; s.q = qid;
        let t = ((q.x - s.ax) * s.dx + (q.y - s.ay) * s.dy) / s.l2;
        let sd, nx, ny;
        if (t > 0 && t < 1) {
          nx = s.nx; ny = s.ny;
          sd = (q.x - s.ax) * nx + (q.y - s.ay) * ny;
          if (sd >= r || sd < -r * 0.8) continue;
        } else {
          t = t <= 0 ? 0 : 1;
          const cx = s.ax + s.dx * t, cy = s.ay + s.dy * t, ex = q.x - cx, ey = q.y - cy;
          if (ex * s.nx + ey * s.ny <= 0) continue;
          const d = Math.hypot(ex, ey);
          if (d >= r || d < 1e-6) continue;
          sd = d; nx = ex / d; ny = ey / d;
        }
        if (sd > bestSd) { bestSd = sd; best = s; bnx = nx; bny = ny; }
      }
    }
    if (!best) break;
    const pen = r - bestSd;
    q.x += bnx * pen; q.y += bny * pen;
    hit.nx += bnx * pen; hit.ny += bny * pen; hit.d += pen; hit.n++;
  }
  return hit.n > 0;
}

/* ---------- bike physics ---------- */
const G = 760;
const WR = 15;            // wheel radius
const MAXOM = 56;         // rad/s top wheel speed (about 840 px/s)
const ENG = 700;          // wheel spin-up (rad/s²), fades toward top speed
const LEAN = 2300;        // lean acceleration on the wheels
const MU = 1.4;
let WHEELIE = 0, PITCH_DAMP = 20;
const SUB = 6, ITER = 4;

function makeBike(x, gy) {
  const by = gy - WR - 2;
  const mk = (px, py, r, m) => ({ x: px, y: py, ox: px, oy: py, vx: 0, vy: 0, r, m, w: 1 / m });
  const p = [mk(x - 30, by, WR, 1), mk(x + 30, by, WR, 1), mk(x - 3, by - 26, 10, 2.2), mk(x + 5, by - 54, 9, 0.6)];
  const L = (i, j) => Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y);
  const cons = [[0, 1, 1], [0, 2, 0.35], [1, 2, 0.35], [2, 3, 0.9], [0, 3, 0.25], [1, 3, 0.25]].map((c) => [c[0], c[1], L(c[0], c[1]), c[2]]);
  return { p, cons, om: [0, 0], wa: [0, 0], ct: [false, false, false, false], cn: [[0, -1], [0, -1]], ang: 0, angV: 0, rot: 0, air: 0, crashed: false };
}

function stepBike(b, level, dt, inp) {
  const p = b.p, R = p[0], F = p[1], H = p[3];
  for (let i = 0; i < 4; i++) p[i].vy += G * dt;
  const ax = F.x - R.x, ay = F.y - R.y, al = Math.hypot(ax, ay) || 1;
  const ux = ax / al, uy = ay / al, nx = uy, ny = -ux;
  if (!b.crashed) {
    let lean = (inp.fwd ? 1 : 0) - (inp.back ? 1 : 0);
    let L = LEAN * lean;
    // throttle on the ground pulls the nose up a little (wheelies)
    if (inp.gas && b.ct[0] && b.om[0] < MAXOM * 0.98) L -= WHEELIE * (1 - Math.max(0, b.om[0]) / MAXOM);
    F.vx -= nx * L * dt; F.vy -= ny * L * dt;
    R.vx += nx * L * dt; R.vy += ny * L * dt;
    // the rider soaks up pitching on the ground, which keeps plain throttle riding stable
    if (b.ct[0] || b.ct[1]) {
      const w = ((F.vx - R.vx) * nx + (F.vy - R.vy) * ny);
      const k = Math.min(1, PITCH_DAMP * dt) * 0.5;
      F.vx -= nx * w * k; F.vy -= ny * w * k; R.vx += nx * w * k; R.vy += ny * w * k;
    }
    // wheelie assist: past ~55 degrees the rider pulls the nose down unless leaning back
    if (b.ct[0] && !b.ct[1] && !inp.back) {
      const cn = b.cn[0], tx = -cn[1], ty = cn[0];
      const up = -(tx * uy - ty * ux);
      if (up > 0.85) {
        const a2 = LEAN * Math.min(1, (up - 0.85) * 4) * 0.9;
        F.vx -= nx * a2 * dt; F.vy -= ny * a2 * dt; R.vx += nx * a2 * dt; R.vy += ny * a2 * dt;
      }
    }
    // rider shifts weight
    H.vx += ux * lean * 260 * dt; H.vy += uy * lean * 260 * dt;
    if (inp.gas) b.om[0] = Math.min(MAXOM, b.om[0] + ENG * (1 - 0.6 * Math.max(0, b.om[0]) / MAXOM) * dt);
    if (inp.brake) {
      for (let i = 0; i < 2; i++) { const s = Math.sign(b.om[i]); b.om[i] -= s * Math.min(Math.abs(b.om[i]), 160 * dt); }
      const sp = (R.vx + F.vx) / 2;
      if (!inp.gas && sp < 40 && b.ct[0]) b.om[0] = Math.max(-MAXOM * 0.22, b.om[0] - ENG * 0.15 * dt);
    }
  }
  if (!inp.gas || b.crashed) b.om[0] *= (1 - 0.25 * dt);
  // integrate
  b.vpre = b.vpre || [[0, 0], [0, 0]];
  for (let i = 0; i < 2; i++) { b.vpre[i][0] = p[i].vx; b.vpre[i][1] = p[i].vy; }
  for (let i = 0; i < 4; i++) { const q = p[i]; q.ox = q.x; q.oy = q.y; q.x += q.vx * dt; q.y += q.vy * dt; }
  const dep = [0, 0, 0, 0], cnx = [0, 0, 0, 0], cny = [0, 0, 0, 0];
  for (let it = 0; it < ITER; it++) {
    for (let c = 0; c < b.cons.length; c++) {
      const cc = b.cons[c], a = p[cc[0]], e = p[cc[1]];
      if (b.crashed && (cc[0] === 3 || cc[1] === 3)) continue;
      const dx = e.x - a.x, dy = e.y - a.y, d = Math.hypot(dx, dy) || 1e-6;
      const diff = (d - cc[2]) / d * cc[3] / (a.w + e.w);
      a.x += dx * diff * a.w; a.y += dy * diff * a.w;
      e.x -= dx * diff * e.w; e.y -= dy * diff * e.w;
    }
    for (let i = 0; i < 4; i++) {
      if (b.crashed && i === 3) continue;
      if (collide(level, p[i], p[i].r)) { dep[i] += hit.d; cnx[i] += hit.nx; cny[i] += hit.ny; }
    }
  }
  for (let i = 0; i < 4; i++) {
    const q = p[i]; q.vx = (q.x - q.ox) / dt; q.vy = (q.y - q.oy) / dt;
    const sp = Math.hypot(q.vx, q.vy); if (sp > 1600) { q.vx *= 1600 / sp; q.vy *= 1600 / sp; }
  }
  // wheel traction
  for (let i = 0; i < 2; i++) {
    b.ct[i] = dep[i] > 0;
    if (!b.ct[i]) { b.wa[i] += b.om[i] * dt; continue; }
    const q = p[i], cl = Math.hypot(cnx[i], cny[i]) || 1, nnx = cnx[i] / cl, nny = cny[i] / cl;
    b.cn[i][0] = nnx; b.cn[i][1] = nny;
    const tx = -nny, ty = nnx;
    const vt = q.vx * tx + q.vy * ty;
    const slip = vt - b.om[i] * WR;
    const Iw = q.m * WR * WR * 0.5;
    const denom = 1 / q.m + WR * WR / Iw;
    let P = slip / denom;
    const vnPre = b.vpre[i][0] * nnx + b.vpre[i][1] * nny;
    const cap = MU * (2.6 * G * dt + q.m * Math.max(0, -vnPre));
    P = clamp(P, -cap, cap);
    q.vx -= P / q.m * tx; q.vy -= P / q.m * ty;
    b.om[i] += P * WR / Iw;
    b.wa[i] += b.om[i] * dt;
    b.slip = i === 0 ? Math.abs(slip) : b.slip;
  }
  if (b.crashed) for (let i = 0; i < 2; i++) b.om[i] *= 1 - 1.2 * dt;
  b.ct[2] = dep[2] > 0; b.ct[3] = dep[3] > 0;
  // light air drag
  for (let i = 0; i < 4; i++) { p[i].vx *= 1 - 0.02 * dt; p[i].vy *= 1 - 0.02 * dt; }
}

/* ---------- state ---------- */
let save = { st: {}, best: {}, skin: 0 };
function persist() { BN.save(SAVE_KEY, save); }
function starsOf(i) { const m = save.st[i] | 0; return (m & 1 ? 1 : 0) + (m & 2 ? 1 : 0) + (m & 4 ? 1 : 0); }
function totalStars() { let s = 0; for (let i = 0; i < LEVELS.length; i++) s += starsOf(i); return s; }
function unlocked(i) { return i === 0 || ((save.st[i - 1] | 0) & 1) === 1 || DEBUG; }

const SKINS = [
  { name: 'Ridge Red', need: 0, frame: '#FF795F', acc: '#FFCA42', suit: '#2459F5', helm: '#F4F6FB', visor: '#101D3D' },
  { name: 'Mint Bolt', need: 6, frame: '#38D9C5', acc: '#F4F6FB', suit: '#101D3D', helm: '#38D9C5', visor: '#0b1530' },
  { name: 'Sun Racer', need: 14, frame: '#FFCA42', acc: '#101D3D', suit: '#FF795F', helm: '#FFCA42', visor: '#2a1b10' },
  { name: 'Night Shade', need: 24, frame: '#2a2f45', acc: '#FF6FD8', suit: '#1a1d2e', helm: '#FF6FD8', visor: '#38D9C5' },
  { name: 'Gold Torque', need: 36, frame: '#F2C14E', acc: '#FFFFFF', suit: '#7A3EF0', helm: '#FFF3CF', visor: '#7A3EF0' }
];

let mode = 'menu';       // menu | play | paused | end
let level = null, bike = null, levelIdx = 0;
let run = null;          // timing and tricks for the current attempt
let rider = null;        // ragdoll after a crash
let parts = [];          // dust and sparks
let pops = [];           // trick popups
let cam = { x: 0, y: 0, z: 1 };
let demo = false;        // bot rides in the menu background / autoplay
const input = { gas: false, brake: false, back: false, fwd: false };
const touchIn = { gas: false, brake: false, back: false, fwd: false };

function startLevel(i, asDemo) {
  levelIdx = i; level = buildLevel(i); demo = !!asDemo;
  run = { t: 0, started: false, pts: 0, cp: 0, combo: 0, comboT: 0, wheelie: 0, stoppie: 0, pending: null, done: false, crashT: 0, flips: 0 };
  spawn(0);
  cam.x = bike.p[2].x + 200; cam.y = bike.p[2].y - 40;
  pops = []; parts = [];
  if (!asDemo) { BN.levelStart(i + 1); BN.gameplayStart(); }
  updateHud(true);
}
function spawn(cpIdx) {
  const x = level.cps[cpIdx] + (cpIdx === 0 ? 80 : 40);
  const gy = Math.min(groundAt(level, x - 30), groundAt(level, x + 30), groundAt(level, x));
  bike = makeBike(x, gy);
  bike.ang = 0; rider = null;
  if (run) { run.wheelie = 0; run.stoppie = 0; run.pending = null; run.combo = 0; run.comboT = 0; run.crashT = 0; }
}

/* ---------- tricks ---------- */
function award(name, pts, big) {
  run.combo = run.comboT > 0 ? run.combo + 1 : 1;
  run.comboT = 3;
  const mult = Math.min(run.combo, 3);
  const gain = Math.round(pts * mult / 10) * 10;
  run.pts += gain;
  pops.push({ t: 0, name, txt: '+' + gain + (mult > 1 ? '  x' + mult : ''), big: !!big });
  if (pops.length > 4) pops.shift();
  sfx.trick(big);
  updateHud();
}
function trickLogic(dt) {
  const b = bike, p = b.p, R = p[0], F = p[1];
  const a = Math.atan2(F.y - R.y, F.x - R.x);
  const da = wrapA(a - b.ang); b.ang = a; b.angV = lerp(b.angV, da / dt, 0.3);
  if (b.crashed || (run.done && !demo)) return;
  const grounded = b.ct[0] || b.ct[1];
  const sp = (R.vx + F.vx) / 2;
  if (!grounded) { b.air += dt; b.rot += da; }
  else {
    if (b.air > 0.6 && DEBUG) (run.airs = run.airs || []).push(+b.air.toFixed(2));
    if (b.air > 0.22) {
      const turns = Math.abs(b.rot) / (2 * Math.PI);
      const flips = Math.floor(turns + 0.14);
      run.pending = { flips, back: b.rot < 0, air: b.air, t: 0.32 };
    }
    b.air = 0; b.rot = 0;
  }
  if (run.pending) {
    run.pending.t -= dt;
    if (run.pending.t <= 0) {
      const pd = run.pending; run.pending = null;
      if (pd.flips > 0) {
        const names = ['', '', 'Double ', 'Triple ', 'Quad ', 'Insane '];
        award((names[Math.min(pd.flips, 5)] || '') + (pd.back ? 'Backflip' : 'Frontflip'), 1000 * pd.flips * (pd.flips > 1 ? 1.25 : 1) + (pd.back ? 0 : 200), true);
        run.flips += pd.flips;
      }
      if (pd.air > 1.25) award('Big air ' + pd.air.toFixed(1) + 's', 150 + Math.round((pd.air - 1.25) * 300));
      // clean landing: both wheels down at once
      else if (pd.flips === 0 && pd.air > 0.7 && b.ct[0] && b.ct[1]) award('Clean landing', 80);
    }
  }
  // wheelie / stoppie
  if (grounded && b.ct[0] && !b.ct[1] && sp > 90) run.wheelie += dt;
  else { if (run.wheelie > 1.2) award('Wheelie ' + run.wheelie.toFixed(1) + 's', Math.round(run.wheelie * 120)); run.wheelie = 0; }
  if (grounded && b.ct[1] && !b.ct[0] && sp > 60) run.stoppie += dt;
  else { if (run.stoppie > 0.8) award('Stoppie ' + run.stoppie.toFixed(1) + 's', Math.round(run.stoppie * 200)); run.stoppie = 0; }
  if (grounded && run.wheelie === 0 && run.stoppie === 0 && !run.pending) run.comboT -= dt;
}

/* ---------- crash / checkpoints / finish ---------- */
function crash(reason) {
  if (bike.crashed) return;
  bike.crashed = true; run.crashes = (run.crashes || 0) + 1; run.lastCrash = Math.round(bike.p[2].x);
  const H = bike.p[3], B = bike.p[2];
  rider = { x: (H.x + B.x) / 2, y: (H.y + B.y) / 2, vx: (H.vx + B.vx) / 2, vy: (H.vy + B.vy) / 2 - 120, a: bike.ang, va: (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 4) };
  run.pending = null; run.wheelie = 0; run.stoppie = 0; run.combo = 0; run.comboT = 0;
  run.crashT = reason === 'fall' ? 0.7 : 1.3;
  if (reason !== 'fall') for (let i = 0; i < 16; i++) parts.push({ x: H.x, y: H.y, vx: (Math.random() - 0.5) * 300, vy: -Math.random() * 280, t: 0, life: 0.7, c: level.th.dust, s: 3 + Math.random() * 4 });
  sfx.crash();
}
function checkProgress(dt) {
  const B = bike.p[2], H = bike.p[3];
  if (!bike.crashed) {
    if (bike.ct[3]) crash('head');
    else if (B.y > level.killY || H.y > level.killY) crash('fall');
    // upside down sliding on the seat also ends the ride
    else if (bike.ct[2] && Math.cos(bike.ang) < -0.2) crash('head');
  }
  if (bike.crashed) {
    run.crashT -= dt;
    if (run.crashT <= 0) { spawn(run.cp); }
    return;
  }
  for (let i = run.cp + 1; i < level.cps.length; i++) {
    if (B.x >= level.cps[i]) { run.cp = i; banner('Checkpoint'); sfx.cp(); }
  }
  if (B.x >= level.finishX && !run.done) finish();
}
let bannerT = 0, bannerTxt = '';
function banner(t) { bannerTxt = t; bannerT = 1.3; }

function finish() {
  run.done = true;
  if (demo) { setTimeout(() => { if (demo && (mode === 'menu' || AUTOPLAY)) startLevel(nextDemo(), true); }, 1500); return; }
  BN.levelComplete(levelIdx + 1); BN.gameplayStop();
  const i = levelIdx, def = LEVELS[i];
  let m = 1;
  if (run.t <= def.time) m |= 2;
  if (run.pts >= def.pts) m |= 4;
  const before = save.st[i] | 0;
  save.st[i] = before | m;
  const bst = save.best[i] || {};
  const newT = !bst.t || run.t < bst.t, newP = !bst.p || run.pts > bst.p;
  save.best[i] = { t: newT ? +run.t.toFixed(2) : bst.t, p: newP ? run.pts : bst.p };
  persist();
  BN.score(totalStars(), 'Stars', true);
  if (m === 7) BN.happyTime();
  sfx.finish();
  setTimeout(() => showEnd(m, before, newT, newP), 900);
}

/* ---------- bot (menu background and autoplay) ---------- */
let demoI = 0;
let forceInp = null;
let botFlips = params.get('flips') === '1';
const FLIP_DEMOS = [4, 12];
const DEMO_ORDER = [4, 2, 12, 9, 1, 14];
function nextDemo() { demoI = (demoI + 1) % DEMO_ORDER.length; return DEMO_ORDER[demoI]; }
function airLeft(x, y, vx, vy) {
  for (let t = 0.05; t < 3; t += 0.05) {
    const px = x + vx * t, py = y + vy * t + 0.5 * G * t * t;
    if (py + 40 > surfaceAt(level, px, y)) return t;
  }
  return 3;
}
function botInput() {
  const b = bike, p = b.p, R = p[0], F = p[1], B = p[2];
  const vx = (R.vx + F.vx) / 2;
  const air = !b.ct[0] && !b.ct[1];
  let tgt;
  if (air) {
    const lx = B.x + vx * 0.3;
    const y1 = surfaceAt(level, lx - 40, B.y), y2 = surfaceAt(level, lx + 40, B.y);
    tgt = Math.abs(y2 - y1) > 200 ? 0 : Math.atan2(y2 - y1, 80);
  } else {
    const y1 = surfaceAt(level, R.x, R.y - 20), y2 = surfaceAt(level, F.x + 20, F.y - 20);
    tgt = Math.abs(y2 - y1) > 120 ? 0 : Math.atan2(y2 - y1, F.x + 20 - R.x);
  }
  tgt = clamp(tgt, -0.9, 0.9) - (air ? 0 : 0.06);
  const e = wrapA(b.ang - tgt);
  const u = e * 3.2 + b.angV * 0.45;
  if (air && (botFlips || (demo && FLIP_DEMOS.includes(levelIdx))) && b.air > 0.08 && b.rot > -2 * Math.PI + 1.1 && b.flipOk !== false) {
    // decide once per jump whether there is time for a flip
    if (b.flipOk === undefined) b.flipOk = airLeft(B.x, B.y, vx, B.vy) > 0.95;
    if (b.flipOk) return { gas: true, brake: false, back: true, fwd: false };
  }
  if (!air) b.flipOk = undefined;
  return { gas: !(air && vx > 520), brake: false, back: u > 0.12, fwd: u < -0.12 };
}

/* ---------- main loop ---------- */
let last = performance.now(), acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.1) dt = 0.1;
  const running = (mode === 'play' || (mode === 'menu' && level) || (mode === 'end' && level)) && !BN.paused;
  if (running) {
    acc += dt;
    let n = 0;
    while (acc >= 1 / 60 && n < 4) { tick(1 / 60); acc -= 1 / 60; n++; }
    if (n === 4) acc = 0;
  }
  render(dt);
  BN.endFrame();
}
function readInput() {
  const k = (a, b2) => BN.key(a) || BN.key(b2);
  input.gas = k('ArrowUp', 'KeyW') || touchIn.gas;
  input.brake = k('ArrowDown', 'KeyS') || touchIn.brake;
  input.back = k('ArrowLeft', 'KeyA') || touchIn.back;
  input.fwd = k('ArrowRight', 'KeyD') || touchIn.fwd;
}
function tick(dt) {
  let inp;
  if (forceInp === 'bot') { inp = botInput(); if (run) run.started = true; }
  else if (forceInp) inp = forceInp;
  else if (demo) inp = botInput();
  else if (mode === 'play') {
    readInput(); inp = input;
    if (!run.started && (inp.gas || inp.brake || inp.back || inp.fwd)) run.started = true;
    if (BN.hit('KeyR') && !run.done) { spawn(run.cp); }
  } else inp = { gas: false, brake: !run.done ? false : true, back: false, fwd: false };
  if (mode === 'end' || (run.done && !demo)) inp = { gas: false, brake: true, back: false, fwd: false };
  const sdt = dt / SUB;
  for (let s = 0; s < SUB; s++) stepBike(bike, level, sdt, inp);
  if (run.started && !run.done && !demo) run.t += dt;
  trickLogic(dt);
  if (!run.done || demo) checkProgress(dt);
  if (run.done && !demo && bike.crashed) { /* crashed after the flag: ignore */ }
  // rider ragdoll
  if (rider) {
    rider.vy += G * dt; rider.x += rider.vx * dt; rider.y += rider.vy * dt; rider.a += rider.va * dt;
    const q = { x: rider.x, y: rider.y };
    if (collide(level, q, 12)) {
      const l = Math.hypot(hit.nx, hit.ny) || 1, nx = hit.nx / l, ny = hit.ny / l;
      const vn = rider.vx * nx + rider.vy * ny;
      if (vn < 0) { rider.vx -= 1.4 * vn * nx; rider.vy -= 1.4 * vn * ny; }
      rider.vx *= 0.82; rider.va *= 0.8; rider.x = q.x; rider.y = q.y;
    }
  }
  // dust
  const R = bike.p[0];
  if (bike.ct[0] && !bike.crashed && (inp.gas || Math.abs(bike.om[0]) > 20) && Math.random() < 0.5) {
    const n = bike.cn[0];
    parts.push({ x: R.x - n[0] * WR, y: R.y - n[1] * WR, vx: -n[1] * 0 - bike.om[0] * 3 * (n[1] < 0 ? 1 : -1) * 0.6 * Math.random(), vy: -40 - Math.random() * 80, t: 0, life: 0.5 + Math.random() * 0.3, c: level.th.dust, s: 2 + Math.random() * 4 });
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const q = parts[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 300 * dt; q.vx *= 0.96;
    if (q.t > q.life) parts.splice(i, 1);
  }
  if (parts.length > 160) parts.splice(0, parts.length - 160);
  for (let i = pops.length - 1; i >= 0; i--) { pops[i].t += dt; if (pops[i].t > 1.8) pops.splice(i, 1); }
  if (bannerT > 0) bannerT -= dt;
  if (mode === 'play') updateHud();
  engineSound(inp);
}

/* ---------- camera and drawing ---------- */
function updateCam(dt, snap) {
  const B = bike.p[2];
  const vx = (bike.p[0].vx + bike.p[1].vx) / 2, vy = B.vy;
  const tx = B.x + clamp(vx * 0.32, -120, 240), ty = B.y - 30 + clamp(vy * 0.12, -60, 90);
  const k = snap ? 1 : 1 - Math.pow(0.02, dt);
  cam.x = lerp(cam.x, tx, k); cam.y = lerp(cam.y, ty, k * 0.8);
  const sp = Math.hypot(vx, vy);
  const base = Math.min(VH / 560, VW / 860) * (TOUCH && VW < 700 ? 0.92 : 1);
  const tz = base * (1 - clamp(sp / 900, 0, 1) * 0.14);
  cam.z = lerp(cam.z, tz, snap ? 1 : 1 - Math.pow(0.2, dt));
}

function render(dt) {
  if (!level) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#101D3D'; ctx.fillRect(0, 0, cv.width, cv.height); return; }
  updateCam(dt);
  const th = level.th;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // sky
  const g = ctx.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  if (th.stars) {
    const r = rng(9);
    for (let i = 0; i < 90; i++) {
      const sx = ((r() * 3000 - cam.x * 0.03) % VW + VW) % VW, sy = r() * VH * 0.6;
      ctx.globalAlpha = 0.3 + r() * 0.6; ctx.fillStyle = '#fff'; ctx.fillRect(sx, sy, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
  }
  // sun / moon
  const sunX = VW * 0.74 - cam.x * 0.01 % 40, sunY = VH * 0.24;
  const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 140);
  sg.addColorStop(0, th.sun); sg.addColorStop(0.3, th.sun + 'cc'); sg.addColorStop(1, th.sun + '00');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY, 140, 0, 7); ctx.fill();
  ctx.fillStyle = th.sun; ctx.beginPath(); ctx.arc(sunX, sunY, 38, 0, 7); ctx.fill();
  // parallax layers
  const hz = VH * 0.62;
  for (let li = 0; li < 3; li++) {
    const par = [0.1, 0.25, 0.45][li], amp = [90, 70, 55][li], base = hz + [-40, 10, 60][li] - (cam.y * par * 0.25 * cam.z);
    ctx.fillStyle = th.l[li];
    ctx.beginPath(); ctx.moveTo(0, VH);
    for (let sx = 0; sx <= VW + 16; sx += 16) {
      const wx = (sx - VW / 2) / (cam.z * 0.8) + cam.x * par;
      ctx.lineTo(sx, base - layerH(th.prop, li, wx) * amp);
    }
    ctx.lineTo(VW, VH); ctx.closePath(); ctx.fill();
  }
  // world
  const z = cam.z;
  ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (VW / 2 - cam.x * z), DPR * (VH / 2 - cam.y * z));
  const x0 = cam.x - VW / 2 / z - 60, x1 = cam.x + VW / 2 / z + 60, yb = cam.y + VH / 2 / z + 60;
  for (const d of level.deco) if (d.x > x0 - 80 && d.x < x1 + 80) drawProp(th.prop, d);
  drawGround(x0, x1, yb);
  // platforms
  for (const pl of level.plats) {
    if (pl[0] > x1 || pl[0] + pl[2] < x0) continue;
    drawPlatform(pl, th);
  }
  // checkpoints and finish
  for (let i = 1; i < level.cps.length; i++) { const x = level.cps[i]; if (x > x0 - 50 && x < x1 + 50) drawFlag(x, groundAt(level, x), i <= run.cp); }
  if (level.finishX > x0 - 200 && level.finishX < x1 + 200) drawFinish(level.finishX, groundAt(level, level.finishX));
  // particles
  for (const q of parts) { ctx.globalAlpha = 1 - q.t / q.life; ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(q.x, q.y, q.s, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  drawBike(ctx, bike, SKINS[save.skin] || SKINS[0], !bike.crashed);
  if (rider) drawRagdoll(ctx, rider, SKINS[save.skin] || SKINS[0]);
  // screen overlays
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (mode === 'play' || mode === 'end') drawOverlay();
}
function layerH(kind, li, x) {
  const s = li * 13.7;
  let h = 0.5 * Math.sin(x * 0.0021 + s) + 0.3 * Math.sin(x * 0.0057 + s * 2) + 0.2 * Math.sin(x * 0.013 + s * 3);
  if (kind === 'canyon' && li > 0) { h = Math.round(h * 2.2) / 2.2; }      // mesas
  if (kind === 'docks') { const c = Math.floor(x / (60 + li * 30)); h = ((Math.sin(c * 12.9898 + s) * 43758.5453) % 1 + 1) % 1 * 1.3 - 0.2; }
  return h + 0.4;
}
function drawGround(x0, x1, yb) {
  const th = level.th, pts = level.pts;
  let i0 = 0; while (i0 < pts.length - 1 && pts[i0 + 1][0] < x0) i0++;
  let i1 = i0; while (i1 < pts.length - 1 && pts[i1][0] < x1) i1++;
  const bottom = Math.max(yb, level.killY + 400);
  ctx.beginPath(); ctx.moveTo(pts[i0][0], bottom);
  for (let i = i0; i <= i1; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.lineTo(pts[i1][0], bottom); ctx.closePath();
  const gg = ctx.createLinearGradient(0, cam.y - 200, 0, cam.y + 500);
  gg.addColorStop(0, th.ground); gg.addColorStop(1, th.deep);
  ctx.fillStyle = gg; ctx.fill();
  // strata stripes
  ctx.save(); ctx.clip();
  ctx.strokeStyle = th.deep; ctx.globalAlpha = 0.35; ctx.lineWidth = 6;
  for (let k = 1; k <= 3; k++) {
    ctx.beginPath();
    for (let i = i0; i <= i1; i++) { const y = pts[i][1] > level.killY ? pts[i][1] : pts[i][1] + 30 * k + 8 * Math.sin(pts[i][0] * 0.01 + k); if (i === i0) ctx.moveTo(pts[i][0], y); else ctx.lineTo(pts[i][0], y); }
    ctx.stroke();
  }
  ctx.restore(); ctx.globalAlpha = 1;
  // top surface
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = th.top; ctx.lineWidth = 12;
  ctx.beginPath(); let pen = false;
  for (let i = i0; i <= i1; i++) {
    const a = pts[i], b = pts[i + 1];
    const vertical = b && Math.abs(b[0] - a[0]) < 3 && Math.abs(b[1] - a[1]) > 30;
    if (!pen) { ctx.moveTo(a[0], a[1] + 4); pen = true; } else ctx.lineTo(a[0], a[1] + 4);
    if (vertical || a[1] > level.killY) { pen = false; }
  }
  ctx.stroke();
  ctx.strokeStyle = th.edge; ctx.lineWidth = 3;
  ctx.beginPath(); pen = false;
  for (let i = i0; i <= i1; i++) {
    const a = pts[i], b = pts[i + 1];
    const vertical = b && Math.abs(b[0] - a[0]) < 3 && Math.abs(b[1] - a[1]) > 30;
    if (!pen) { ctx.moveTo(a[0], a[1] + 1); pen = true; } else ctx.lineTo(a[0], a[1] + 1);
    if (vertical || a[1] > level.killY) pen = false;
  }
  ctx.stroke();
  if (th.prop === 'docks') {
    // neon glow along the edge
    ctx.globalAlpha = 0.25; ctx.lineWidth = 14; ctx.strokeStyle = th.edge; ctx.stroke(); ctx.globalAlpha = 1;
  }
}
function drawPlatform(pl, th) {
  const [x, y, len] = pl;
  ctx.fillStyle = th.prop === 'docks' ? '#3a3f66' : th.prop === 'quarry' ? '#E8A23A' : '#8A4630';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.lineTo(x + len - 6, y + 22); ctx.lineTo(x + 6, y + 22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = th.edge; ctx.fillRect(x, y - 1, len, 4);
  ctx.strokeStyle = '#00000044'; ctx.lineWidth = 3;
  for (let k = x + 20; k < x + len - 10; k += 30) { ctx.beginPath(); ctx.moveTo(k, y + 4); ctx.lineTo(k + 14, y + 20); ctx.stroke(); }
  // cables
  ctx.strokeStyle = '#00000055'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + 10, y); ctx.lineTo(x + 10, y - 900); ctx.moveTo(x + len - 10, y); ctx.lineTo(x + len - 10, y - 900); ctx.stroke();
}
function drawProp(kind, d) {
  const s = d.s, x = d.x, y = d.y + 6;
  if (kind === 'canyon') {
    if (d.k < 0.55) { // cactus
      ctx.fillStyle = '#4F8A4A';
      const h = 50 * s;
      rr(x - 6 * s, y - h, 12 * s, h, 6 * s);
      rr(x - 20 * s, y - h * 0.7, 8 * s, h * 0.35, 4 * s); rr(x - 20 * s, y - h * 0.42, 16 * s, 7 * s, 3 * s);
      rr(x + 12 * s, y - h * 0.85, 8 * s, h * 0.4, 4 * s); rr(x + 4 * s, y - h * 0.52, 16 * s, 7 * s, 3 * s);
    } else { ctx.fillStyle = '#B5643F'; ctx.beginPath(); ctx.ellipse(x, y - 8 * s, 22 * s, 14 * s, 0, Math.PI, 0); ctx.fill(); }
  } else if (kind === 'quarry') {
    if (d.k < 0.7) {
      const h = 90 * s;
      ctx.fillStyle = '#5A3A26'; ctx.fillRect(x - 3 * s, y - 16 * s, 6 * s, 16 * s);
      ctx.fillStyle = d.k < 0.35 ? '#2F7A4A' : '#3C8F57';
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x, y - h + k * 22 * s); ctx.lineTo(x - (18 + k * 8) * s, y - 14 * s - (2 - k) * 22 * s); ctx.lineTo(x + (18 + k * 8) * s, y - 14 * s - (2 - k) * 22 * s); ctx.closePath(); ctx.fill(); }
    } else { ctx.fillStyle = '#8A949E'; ctx.beginPath(); ctx.moveTo(x - 24 * s, y); ctx.lineTo(x - 10 * s, y - 24 * s); ctx.lineTo(x + 14 * s, y - 20 * s); ctx.lineTo(x + 26 * s, y); ctx.fill(); }
  } else {
    if (d.k < 0.5) { // lamp post
      ctx.fillStyle = '#2b2f55'; ctx.fillRect(x - 2, y - 110 * s, 4, 110 * s); ctx.fillRect(x - 2, y - 110 * s, 22 * s, 4);
      const lg = ctx.createRadialGradient(x + 20 * s, y - 104 * s, 0, x + 20 * s, y - 104 * s, 60 * s);
      lg.addColorStop(0, '#FF6FD8aa'); lg.addColorStop(1, '#FF6FD800');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(x + 20 * s, y - 104 * s, 60 * s, 0, 7); ctx.fill();
      ctx.fillStyle = '#FFD1F3'; ctx.fillRect(x + 14 * s, y - 104 * s, 12 * s, 4);
    } else { // container
      const cols = ['#C2457A', '#2459F5', '#E07A2E', '#2DB8A8'];
      ctx.fillStyle = cols[Math.floor(d.k * 40) % 4]; ctx.globalAlpha = 0.85;
      ctx.fillRect(x - 40 * s, y - 44 * s, 80 * s, 44 * s); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#00000044'; ctx.lineWidth = 2;
      for (let k = -32; k <= 32; k += 8) { ctx.beginPath(); ctx.moveTo(x + k * s, y - 40 * s); ctx.lineTo(x + k * s, y - 4 * s); ctx.stroke(); }
    }
  }
}
function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); ctx.fill(); }
function drawFlag(x, y, done) {
  ctx.fillStyle = '#F4F6FB'; ctx.fillRect(x - 2, y - 90, 4, 90);
  ctx.fillStyle = done ? '#38D9C5' : '#FFCA42';
  ctx.beginPath(); ctx.moveTo(x + 2, y - 90); ctx.lineTo(x + 40, y - 78); ctx.lineTo(x + 2, y - 64); ctx.fill();
}
function drawFinish(x, y) {
  for (const sx of [-70, 70]) { ctx.fillStyle = '#F4F6FB'; ctx.fillRect(x + sx - 4, y - 150, 8, 150); }
  const cw = 14;
  for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#101D3D' : '#F4F6FB'; ctx.fillRect(x - 70 + i * cw, y - 160 + j * cw, cw, cw); }
  ctx.fillStyle = '#FFCA42'; ctx.font = '900 16px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('FINISH', x, y - 168);
}

function drawBike(c, b, sk, withRider) {
  const p = b.p, R = p[0], F = p[1], B = p[2], H = p[3];
  const ax = F.x - R.x, ay = F.y - R.y, al = Math.hypot(ax, ay) || 1, ux = ax / al, uy = ay / al, nx = uy, ny = -ux;
  const L = (fx, fy) => [B.x + ux * fx + nx * fy, B.y + uy * fx + ny * fy]; // local: fx forward, fy up from body point
  c.lineCap = 'round'; c.lineJoin = 'round';
  // wheels
  for (let i = 0; i < 2; i++) {
    const q = p[i];
    c.fillStyle = '#1a1c24'; c.beginPath(); c.arc(q.x, q.y, WR + 1, 0, 7); c.fill();
    c.strokeStyle = '#3a3d4a'; c.lineWidth = 2;
    c.beginPath(); c.arc(q.x, q.y, WR - 2, 0, 7); c.stroke();
    c.strokeStyle = sk.acc; c.lineWidth = 2.2;
    c.beginPath(); c.arc(q.x, q.y, WR - 6, 0, 7); c.stroke();
    c.lineWidth = 1.4; c.strokeStyle = '#cfd5e6';
    c.beginPath();
    for (let k = 0; k < 5; k++) { const a = b.wa[i] + k * Math.PI * 2 / 5; c.moveTo(q.x, q.y); c.lineTo(q.x + Math.cos(a) * (WR - 6), q.y + Math.sin(a) * (WR - 6)); }
    c.stroke();
    c.fillStyle = '#cfd5e6'; c.beginPath(); c.arc(q.x, q.y, 2.5, 0, 7); c.fill();
  }
  // swingarm and fork
  const pivot = L(-6, -10), head = L(22, 18), mid = L(2, -2);
  c.strokeStyle = '#2a2d3a'; c.lineWidth = 5;
  c.beginPath(); c.moveTo(pivot[0], pivot[1]); c.lineTo(R.x, R.y); c.stroke();
  c.strokeStyle = '#c9ced9'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(head[0], head[1]); c.lineTo(F.x, F.y); c.stroke();
  // engine
  const e = [L(-10, -4), L(10, -4), L(12, -16), L(-6, -18)];
  c.fillStyle = '#3a3d4a'; poly(c, e); c.fill();
  // frame
  c.strokeStyle = sk.frame; c.lineWidth = 4;
  c.beginPath(); const f1 = L(-14, 6), f2 = L(20, 16), f3 = L(8, -14);
  c.moveTo(f1[0], f1[1]); c.lineTo(f2[0], f2[1]); c.lineTo(f3[0], f3[1]); c.lineTo(pivot[0], pivot[1]); c.closePath(); c.stroke();
  // tank and seat / fenders
  c.fillStyle = sk.frame; poly(c, [L(-2, 10), L(20, 16), L(16, 4), L(0, 2)]); c.fill();
  c.fillStyle = '#1a1c24'; poly(c, [L(-26, 9), L(0, 11), L(0, 6), L(-24, 5)]); c.fill();
  c.fillStyle = sk.frame; poly(c, [L(-30, 8), L(-44, 4), L(-42, 1), L(-26, 4)]); c.fill();
  c.fillStyle = sk.acc; poly(c, [L(24, 18), L(36, 12), L(34, 9), L(22, 14)]); c.fill();
  // number plate
  c.fillStyle = sk.acc; poly(c, [L(22, 20), L(28, 24), L(30, 14), L(25, 12)]); c.fill();
  // exhaust
  c.strokeStyle = '#9aa1b2'; c.lineWidth = 3; const ex1 = L(4, -12), ex2 = L(-30, 0);
  c.beginPath(); c.moveTo(ex1[0], ex1[1]); c.lineTo(ex2[0], ex2[1]); c.stroke();
  // handlebar
  const bar = L(18, 26);
  c.strokeStyle = '#1a1c24'; c.lineWidth = 3; c.beginPath(); c.moveTo(head[0], head[1]); c.lineTo(bar[0], bar[1]); c.stroke();
  if (!withRider) return;
  // rider
  const hip = L(-12, 14), peg = L(-2, -6);
  const sh = [lerp(hip[0], H.x, 0.78), lerp(hip[1], H.y, 0.78)];
  const knee = ik(hip, peg, 16, 16, ux, uy);
  const elbow = ik(sh, bar, 14, 14, -nx * 0 + ux, uy, true);
  c.strokeStyle = sk.suit; c.lineWidth = 8;
  c.beginPath(); c.moveTo(hip[0], hip[1]); c.lineTo(knee[0], knee[1]); c.lineTo(peg[0], peg[1]); c.stroke();
  c.strokeStyle = '#1a1c24'; c.lineWidth = 6; c.beginPath(); c.moveTo(peg[0], peg[1]); c.lineTo(peg[0] + ux * 7, peg[1] + uy * 7); c.stroke();
  c.strokeStyle = sk.suit; c.lineWidth = 11;
  c.beginPath(); c.moveTo(hip[0], hip[1]); c.lineTo(sh[0], sh[1]); c.stroke();
  c.strokeStyle = sk.acc; c.lineWidth = 3;
  c.beginPath(); c.moveTo(lerp(hip[0], sh[0], 0.2), lerp(hip[1], sh[1], 0.2)); c.lineTo(lerp(hip[0], sh[0], 0.85), lerp(hip[1], sh[1], 0.85)); c.stroke();
  c.strokeStyle = sk.suit; c.lineWidth = 6;
  c.beginPath(); c.moveTo(sh[0], sh[1]); c.lineTo(elbow[0], elbow[1]); c.lineTo(bar[0], bar[1]); c.stroke();
  drawHelmet(c, H.x, H.y, Math.atan2(uy, ux), sk);
}
function drawHelmet(c, x, y, a, sk) {
  c.save(); c.translate(x, y); c.rotate(a);
  c.fillStyle = sk.helm; c.beginPath(); c.arc(0, 0, 10, 0, 7); c.fill();
  c.fillStyle = sk.visor; c.beginPath(); c.moveTo(2, -4); c.lineTo(11, -2); c.lineTo(10, 4); c.lineTo(2, 3); c.closePath(); c.fill();
  c.fillStyle = sk.acc; c.fillRect(-9, -2, 8, 3);
  c.fillStyle = sk.helm; c.beginPath(); c.moveTo(6, -9); c.lineTo(16, -6); c.lineTo(8, -5); c.fill();
  c.restore();
}
function drawRagdoll(c, r, sk) {
  c.save(); c.translate(r.x, r.y); c.rotate(r.a);
  c.lineCap = 'round';
  c.strokeStyle = sk.suit; c.lineWidth = 10; c.beginPath(); c.moveTo(0, 12); c.lineTo(0, -10); c.stroke();
  c.lineWidth = 7; c.beginPath(); c.moveTo(0, 12); c.lineTo(-10, 26); c.moveTo(0, 12); c.lineTo(9, 27); c.moveTo(0, -6); c.lineTo(-12, 4); c.moveTo(0, -6); c.lineTo(12, 2); c.stroke();
  c.restore();
  drawHelmet(c, r.x + Math.sin(r.a) * 20, r.y - Math.cos(r.a) * 20, r.a, sk);
}
function poly(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); }
function ik(a, b, l1, l2, fx, fy, back) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01) || 1;
  const t = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - t * t));
  const mx = a[0] + dx / Math.hypot(dx, dy) * t, my = a[1] + dy / Math.hypot(dx, dy) * t;
  let px = -dy / Math.hypot(dx, dy), py = dx / Math.hypot(dx, dy);
  // bend toward the bike's forward direction (knees) or backward (elbows)
  const dot = px * fx + py * fy;
  if ((dot < 0) !== !!back) { px = -px; py = -py; }
  return [mx + px * h, my + py * h];
}

function drawOverlay() {
  // trick popups
  ctx.textAlign = 'center';
  const cx = VW / 2, top = Math.max(96, VH * 0.2);
  for (let i = 0; i < pops.length; i++) {
    const q = pops[i];
    const a = q.t < 0.15 ? q.t / 0.15 : q.t > 1.4 ? 1 - (q.t - 1.4) / 0.4 : 1;
    const sc = q.t < 0.15 ? 0.6 + 0.4 * q.t / 0.15 : 1;
    const y = top + (pops.length - 1 - i) * -46 + 0;
    ctx.globalAlpha = Math.max(0, a);
    ctx.save(); ctx.translate(cx, y + (pops.length - 1 - i) * 92); ctx.scale(sc, sc);
    ctx.font = '900 ' + (q.big ? 34 : 24) + 'px system-ui,sans-serif';
    ctx.lineWidth = 6; ctx.strokeStyle = '#101D3D'; ctx.strokeText(q.name, 0, 0);
    ctx.fillStyle = q.big ? '#FFCA42' : '#F4F6FB'; ctx.fillText(q.name, 0, 0);
    ctx.font = '800 18px system-ui,sans-serif'; ctx.strokeText(q.txt, 0, 26); ctx.fillStyle = '#38D9C5'; ctx.fillText(q.txt, 0, 26);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  if (bannerT > 0) {
    ctx.globalAlpha = Math.min(1, bannerT * 3);
    ctx.font = '900 22px system-ui,sans-serif'; ctx.lineWidth = 6; ctx.strokeStyle = '#101D3D';
    ctx.strokeText(bannerTxt, cx, VH * 0.36); ctx.fillStyle = '#38D9C5'; ctx.fillText(bannerTxt, cx, VH * 0.36);
    ctx.globalAlpha = 1;
  }
  if (bike.crashed && !run.done && mode === 'play') {
    ctx.font = '900 30px system-ui,sans-serif'; ctx.lineWidth = 7; ctx.strokeStyle = '#101D3D';
    ctx.strokeText('Crashed!', cx, VH * 0.42); ctx.fillStyle = '#FF795F'; ctx.fillText('Crashed!', cx, VH * 0.42);
  }
  if (mode === 'play' && !run.started) {
    ctx.font = '800 18px system-ui,sans-serif'; ctx.lineWidth = 6; ctx.strokeStyle = '#101D3D';
    const t = TOUCH ? 'Hold GAS to ride' : 'Hold ↑ or W to ride, ← → to lean';
    ctx.strokeText(t, cx, VH * 0.34); ctx.fillStyle = '#F4F6FB'; ctx.fillText(t, cx, VH * 0.34);
  }
  if (DEBUG && bike) {
    ctx.textAlign = 'left'; ctx.font = '12px monospace'; ctx.fillStyle = '#000';
    ctx.fillText('x ' + bike.p[2].x.toFixed(0) + ' om ' + bike.om[0].toFixed(1) + ' ang ' + bike.ang.toFixed(2) + ' ct ' + bike.ct.map(Number).join(''), 10, VH - 10);
  }
}

/* ---------- HUD ---------- */
let hudCache = {};
function setTxt(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function updateHud(force) {
  if (force) hudCache = {};
  if (!level || !run) return;
  setTxt('hLevel', levelCode(levelIdx));
  setTxt('hWorld', LEVELS[levelIdx].name);
  setTxt('hTime', run.t.toFixed(2));
  setTxt('hPts', String(run.pts));
  $('hTime').parentElement.classList.toggle('over', run.t > LEVELS[levelIdx].time);
  const B = bike.p[2];
  const pr = clamp((B.x - level.cps[0]) / (level.finishX - level.cps[0]), 0, 1);
  const w = Math.round(pr * 1000) / 10 + '%';
  if (hudCache.prog !== w) { hudCache.prog = w; $('progBar').style.width = w; }
}

/* ---------- screens ---------- */
function show(id, on) { $(id).hidden = !on; }
function openMenu() {
  mode = 'menu'; BN.gameplayStop();
  show('hud', false); show('tc', false); show('progress', false); show('pauseOv', false); show('endOv', false);
  buildMenu();
  show('menu', true);
  if (!demo || !level) startLevel(DEMO_ORDER[demoI], true);
}
function buildMenu() {
  $('starTotal').textContent = totalStars();
  const wrap = $('worlds'); wrap.innerHTML = '';
  let nextSet = false;
  WORLDS.forEach((w, wi) => {
    const th = THEMES[w.id];
    const box = document.createElement('div'); box.className = 'world';
    let ws = 0; for (let i = w.from; i < w.from + 5; i++) ws += starsOf(i);
    box.innerHTML = '<h3><span class="sw"></span>World ' + (wi + 1) + ': ' + th.name + ' <small>★ ' + ws + ' / 15</small></h3>';
    box.querySelector('.sw').style.background = 'linear-gradient(90deg,' + th.sky[0] + ',' + th.sw + ')';
    const grid = document.createElement('div'); grid.className = 'lvls';
    for (let i = w.from; i < w.from + 5; i++) {
      const bt = document.createElement('button'); bt.className = 'lv';
      const open = unlocked(i), s = save.st[i] | 0;
      bt.disabled = !open;
      if (open && !(s & 1) && !nextSet) { bt.classList.add('next'); nextSet = true; }
      bt.innerHTML = levelCode(i) + '<small>' + LEVELS[i].name + '</small><span class="st">' + [1, 2, 4].map((m) => (s & m) ? '<i>★</i>' : '★').join('') + '</span>';
      bt.setAttribute('aria-label', 'Track ' + levelCode(i) + ' ' + LEVELS[i].name + (open ? ', ' + starsOf(i) + ' of 3 stars' : ', locked'));
      bt.addEventListener('click', () => play(i));
      grid.appendChild(bt);
    }
    box.appendChild(grid); wrap.appendChild(box);
  });
  const sk = $('skins'); sk.innerHTML = '';
  const tot = totalStars();
  SKINS.forEach((s, i) => {
    const bt = document.createElement('button'); bt.className = 'skin' + (save.skin === i ? ' sel' : '');
    const open = tot >= s.need;
    bt.disabled = !open;
    const c = document.createElement('canvas'); c.width = 208; c.height = 120;
    bt.appendChild(c);
    bt.appendChild(document.createTextNode(s.name));
    const sm = document.createElement('small'); sm.textContent = open ? (save.skin === i ? 'Riding' : 'Unlocked') : '★ ' + s.need + ' to unlock'; bt.appendChild(sm);
    bt.addEventListener('click', () => { save.skin = i; persist(); buildMenu(); });
    sk.appendChild(bt);
    const cc = c.getContext('2d'); cc.setTransform(2, 0, 0, 2, 0, 0);
    const fake = makeBike(52, 52); fake.wa = [0.3, 1.1];
    cc.translate(0, 2);
    drawBike(cc, fake, s, true);
  });
}
function play(i) {
  show('menu', false); show('endOv', false); show('pauseOv', false);
  show('hud', true); show('progress', true); show('tc', TOUCH);
  mode = 'play';
  startLevel(i, false);
  updateCam(0, true);
  sfx.start();
}
function pause(on) {
  if (on && mode === 'play') { mode = 'paused'; show('pauseOv', true); BN.gameplayStop(); $('pResume').focus(); }
  else if (!on && mode === 'paused') { mode = 'play'; show('pauseOv', false); BN.gameplayStart(); last = performance.now(); }
}
function showEnd(m, before, newT, newP) {
  if (mode !== 'play') return;
  mode = 'end';
  show('tc', false);
  const def = LEVELS[levelIdx];
  $('eLevel').textContent = 'TRACK ' + levelCode(levelIdx);
  $('eTitle').textContent = def.name;
  const all = save.st[levelIdx] | 0;
  $('eStars').innerHTML = [1, 2, 4].map((k) => '<span class="' + ((m & k) ? 'on' : '') + '">★</span>').join('');
  const bst = save.best[levelIdx];
  $('eGoals').innerHTML =
    '<li class="ok"><i>★</i><span>Reach the finish</span><b>Done</b></li>' +
    '<li class="' + ((m & 2) ? 'ok' : '') + '"><i>★</i><span>Finish in ' + def.time + 's</span><b>' + run.t.toFixed(2) + 's</b></li>' +
    '<li class="' + ((m & 4) ? 'ok' : '') + '"><i>★</i><span>Score ' + def.pts + ' trick points</span><b>' + run.pts + '</b></li>' +
    '<li class="best"><span>Best ' + bst.t.toFixed(2) + 's' + (newT ? ' (new)' : '') + ' · Best tricks ' + bst.p + (newP ? ' (new)' : '') + ' · Saved stars ' + ((all & 1) + ((all & 2) >> 1) + ((all & 4) >> 2)) + '/3</span></li>';
  const hasNext = levelIdx + 1 < LEVELS.length;
  $('eNext').hidden = !hasNext;
  show('endOv', true);
  (hasNext ? $('eNext') : $('eRetry')).focus();
}

/* ---------- input wiring ---------- */
document.querySelectorAll('#tc button').forEach((el) => {
  const k = el.dataset.k;
  const on = (e) => { e.preventDefault(); touchIn[k] = true; el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch (_) {} BN.audio.ctx(); };
  const off = (e) => { e.preventDefault(); touchIn[k] = false; el.classList.remove('on'); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('lostpointercapture', off);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
});
$('restartBtn').addEventListener('click', () => { if (mode === 'play' && run && !run.done) spawn(run.cp); });
$('pauseBtn').addEventListener('click', () => pause(true));
$('pResume').addEventListener('click', () => pause(false));
$('pRestart').addEventListener('click', () => play(levelIdx));
$('pLevels').addEventListener('click', openMenu);
$('eLevels').addEventListener('click', openMenu);
$('eRetry').addEventListener('click', () => play(levelIdx));
$('eNext').addEventListener('click', () => { if (levelIdx + 1 < LEVELS.length) play(levelIdx + 1); });
$('helpBtn').addEventListener('click', () => { show('helpOv', true); $('helpClose').focus(); });
$('helpClose').addEventListener('click', () => { show('helpOv', false); save.seenHelp = 1; persist(); });
window.addEventListener('keydown', (e) => {
  if (!$('helpOv').hidden) { if (e.code === 'Escape' || e.code === 'Enter') { e.preventDefault(); $('helpClose').click(); } return; }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (mode === 'play') pause(true); else if (mode === 'paused') pause(false); else if (mode === 'end') openMenu();
  }
  if (mode === 'end' && e.code === 'Enter' && document.activeElement === document.body) { e.preventDefault(); $('eNext').hidden ? $('eRetry').click() : $('eNext').click(); }
  if (mode === 'play' && ['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'].includes(e.code)) BN.audio.ctx();
});
BN.onPause((p) => { if (p && mode === 'play') pause(true); });

/* ---------- sound ---------- */
let eng = null;
function engineSound(inp) {
  const c = (mode === 'play' && !BN.muted && !BN.paused) ? BN.audio.ctx() : null;
  if (!c) { if (eng) eng.g.gain.value = 0; return; }
  if (!eng) {
    const o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g); g.connect(c.destination); o.start(); o2.start();
    eng = { o, o2, f, g };
  }
  const rpm = Math.abs(bike.om[0]) / MAXOM;
  const fr = 42 + rpm * 110 + (inp.gas ? 14 : 0);
  eng.o.frequency.setTargetAtTime(fr, c.currentTime, 0.05);
  eng.o2.frequency.setTargetAtTime(fr * 0.5, c.currentTime, 0.05);
  eng.f.frequency.setTargetAtTime(500 + rpm * 1100, c.currentTime, 0.05);
  const vol = bike.crashed || run.done ? 0 : (inp.gas ? 0.05 : 0.025);
  eng.g.gain.setTargetAtTime(vol, c.currentTime, 0.08);
}
BN.onMute((m) => { if (m && eng) eng.g.gain.value = 0; });
const sfx = {
  trick(big) { BN.audio.tone(big ? 660 : 520, 0.12, 'triangle', 0.35); setTimeout(() => BN.audio.tone(big ? 990 : 780, 0.18, 'triangle', 0.3), 90); },
  crash() { BN.audio.noise(0.35, 0.45); BN.audio.tone(140, 0.3, 'sawtooth', 0.25, 50); },
  cp() { BN.audio.tone(700, 0.1, 'sine', 0.3); setTimeout(() => BN.audio.tone(1050, 0.14, 'sine', 0.3), 80); },
  finish() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => BN.audio.tone(f, 0.2, 'triangle', 0.35), i * 110)); },
  start() { BN.audio.tone(330, 0.08, 'square', 0.15); }
};

/* ---------- boot ---------- */
BN.ready(() => {
  const s = BN.load(SAVE_KEY, null);
  if (s && typeof s === 'object') save = Object.assign(save, s);
  save.st = save.st || {}; save.best = save.best || {};
  if (!(save.skin < SKINS.length) || totalStars() < SKINS[save.skin].need) save.skin = 0;
  if (AUTOPLAY) {
    demoI = 0; startLevel(DEMO_ORDER[0], true); mode = 'menu';
    show('menu', false); show('hud', false);
    updateCam(0, true);
  } else {
    openMenu();
    if (!save.seenHelp) { show('helpOv', true); }
  }
  requestAnimationFrame((t) => { last = t; frame(t); });
  BN.loaded();
});
if (DEBUG) window.__tr = { wh(v) { WHEELIE = v; }, pd(v) { PITCH_DAMP = v; }, force(v) { forceInp = v; }, setFlips(v) { botFlips = v; }, snap() { updateCam(0, true); }, sim(n) { for (let i = 0; i < n; i++) { tick(1 / 60); if (demo) run.t += 1 / 60; } }, tick, get bike() { return bike; }, get level() { return level; }, get run() { return run; }, play, startLevel, LEVELS, buildLevel, get mode() { return mode; } };
})();
