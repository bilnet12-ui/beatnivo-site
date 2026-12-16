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
  DPR = Math.min(window.devicePixelRatio || 1, TOUCH ? 1.5 : 2);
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
  { w: 'canyon', name: 'First Throttle', time: 15, pts: 500, seed: 3, track: [
    ['flat', 380], ['bolts', 4, 60, 40, 70], ['hills', 2, 420, 20], ['flat', 160], ['slope', 340, 70], ['flat', 120], ['kick', 150, 30, 1], ['flat', 260], ['slope', 420, -100],
    ['cp'], ['barrels', 3, 140], ['flat', 340], ['logs', 3, 170, 11], ['flat', 100], ['boost', 160], ['flat', 60], ['kick', 200, 50], ['bolts', 3, 80, 90, 70, 30],
    ['flat', 420], ['slope', 380, -60], ['hills', 1, 480, 36], ['flat', 200]] },
  { w: 'canyon', name: 'Mesa Hop', time: 17, pts: 1000, seed: 11, track: [
    ['flat', 360], ['slope', 300, 40], ['kick', 200, 50], ['gap', 150], ['land', 260, 60], ['flat', 200], ['bridge', 300], ['flat', 200], ['hills', 2, 340, 40],
    ['cp'], ['flat', 160], ['slope', 360, 120], ['flat', 120], ['kick', 220, 60], ['gap', 230], ['land', 320, 110], ['flat', 220], ['tramp', 120], ['bolts', 4, 60, 220, 60, 30], ['flat', 340], ['slope', 420, -120],
    ['cp'], ['flat', 200], ['boost', 140], ['kick', 230, 80], ['bolts', 3, 140, 110, 90, 40], ['gap', 260, -40], ['land', 360, 90], ['flat', 300]] },
  { w: 'canyon', name: 'Cactus Rollers', time: 27, pts: 1500, seed: 23, track: [
    ['flat', 340], ['hills', 3, 300, 60], ['flat', 160], ['cp'], ['hills', 2, 520, 120], ['flat', 200], ['slope', 300, 90], ['kick', 240, 90], ['bolts', 4, 110, 110, 80, 40], ['gap', 320, -60],
    ['land', 380, 120], ['flat', 160], ['cp'], ['tramp', 120, 1.1], ['bolts', 3, 140, 260, 70, 20], ['flat', 340], ['hills', 4, 260, 46], ['flat', 180], ['slope', 260, 60], ['kick', 260, 110], ['flat', 520], ['slope', 360, -120],
    ['barrels', 4, 80, 2], ['flat', 420]] },
  { w: 'canyon', name: 'Red Steps', time: 38, pts: 800, seed: 31, track: [
    ['flat', 360], ['steps', 4, 120, 16], ['flat', 200], ['steps', 4, 120, -16], ['flat', 140], ['seesaw', 300], ['flat', 140], ['logs', 4, 130, 15],
    ['cp'], ['flat', 200], ['steps', 3, 150, 22], ['flat', 300], ['kick', 220, 60], ['gap', 220], ['land', 260, 60], ['flat', 160], ['steps', 3, 140, -22],
    ['cp'], ['barrels', 2, 120], ['flat', 360], ['slope', 320, 110], ['steps', 2, 180, 20], ['flat', 140], ['slope', 380, -150], ['logs', 3, 150, 15], ['flat', 300]] },
  { w: 'canyon', name: 'Big Sky Drop', time: 18, pts: 3000, seed: 41, track: [
    ['flat', 320], ['slope', 520, 220], ['flat', 120], ['kick', 260, 120], ['bolts', 5, 110, 110, 70, 50], ['gap', 360, -120], ['land', 520, 240], ['flat', 220],
    ['cp'], ['flat', 120], ['slope', 460, 160], ['boost', 140], ['kick', 260, 130], ['saw', 320, 330, 40], ['gap', 400, -160], ['land', 600, 300], ['flat', 300], ['loop', 140], ['flat', 120], ['hills', 2, 400, 60], ['flat', 300]] },

  { w: 'quarry', name: 'Gravel Climb', time: 20, pts: 1200, seed: 51, track: [
    ['flat', 340], ['slope', 420, 150], ['flat', 140], ['slope', 380, 160], ['flat', 120], ['logs', 3, 140, 14], ['slope', 500, -200],
    ['cp'], ['flat', 180], ['line', 260, 120], ['flat', 120], ['line', 240, 120], ['flat', 140], ['seesaw', 320], ['flat', 380], ['kick', 200, 50], ['gap', 200, -30], ['land', 300, 80],
    ['cp'], ['flat', 160], ['hills', 2, 420, 90], ['slope', 520, -180], ['flat', 140], ['bridge', 320], ['flat', 300]] },
  { w: 'quarry', name: 'Pine Gaps', time: 15, pts: 2000, seed: 61, track: [
    ['flat', 360], ['kick', 200, 50], ['gap', 180], ['land', 240, 50], ['flat', 160], ['kick', 220, 70], ['gap', 250], ['land', 280, 70],
    ['cp'], ['flat', 120], ['ball', 200, 330, 250, 0.9], ['flat', 340], ['slope', 360, 100], ['kick', 240, 90], ['bolts', 4, 100, 100, 80, 40], ['gap', 320, -40], ['land', 360, 130], ['flat', 160],
    ['cp'], ['kick', 200, 60], ['gap', 220, 30], ['flat', 100], ['bridge', 260], ['flat', 220], ['kick', 220, 70], ['gap', 280, -30], ['land', 340, 100], ['flat', 300]] },
  { w: 'quarry', name: 'Crane Platforms', time: 15, pts: 1500, seed: 71, track: [
    ['flat', 340], ['slope', 260, 60], ['flat', 220], ['kick', 120, 24, 1], ['flat', 40], ['gap', 140, 10], ['flat', 220], ['kick', 80, 16, 1], ['gap', 160, -10], ['flat', 220], ['slope', 300, -150],
    ['cp'], ['flat', 320], ['plat', 300, 70, 320], ['bolts', 4, 330, 110, 80], ['kick', 220, 70], ['gap', 520, -40], ['flat', 100], ['lift', 60, 6, 160, 0, 150, 3.6], ['bolts', 3, 90, 260, 50], ['flat', 300], ['slope', 300, -60],
    ['cp'], ['flat', 300], ['kick', 220, 80], ['gap', 300, -20], ['land', 340, 100], ['flat', 120], ['ball', 160, 330, 250, 0.85, 1.5], ['flat', 120], ['hills', 1, 360, 70], ['flat', 280]] },
  { w: 'quarry', name: 'Switchback Steps', time: 45, pts: 1000, seed: 81, track: [
    ['flat', 340], ['steps', 5, 110, 18], ['flat', 140], ['slope', 320, -100], ['steps', 3, 140, 24], ['flat', 160], ['logs', 3, 120, 16],
    ['cp'], ['flat', 160], ['line', 200, 110], ['flat', 80], ['steps', 3, 120, -24], ['flat', 100], ['seesaw', 300], ['flat', 100], ['line', 220, 130], ['flat', 420], ['kick', 200, 60], ['gap', 200, -60], ['land', 300, 80],
    ['cp'], ['flat', 160], ['steps', 4, 120, 20], ['flat', 80], ['barrels', 3, 60, 2], ['flat', 260], ['slope', 480, -200], ['flat', 300]] },
  { w: 'quarry', name: 'Quarry Bowl', time: 25, pts: 3500, seed: 91, track: [
    ['flat', 420], ['kick', 260, 120], ['gap', 420, -140], ['land', 520, 240], ['flat', 200], ['loop', 150], ['flat', 200],
    ['cp'], ['bowl', 900, 260], ['flat', 520], ['kick', 200, 80], ['gap', 320, -100], ['land', 440, 160],
    ['cp'], ['flat', 200], ['hills', 2, 520, 140], ['flat', 300], ['boost', 160], ['kick', 280, 140], ['bolts', 5, 160, 150, 100, 50], ['flat', 600], ['slope', 380, -200], ['flat', 300]] },

  { w: 'docks', name: 'Container Row', time: 30, pts: 2000, seed: 101, track: [
    ['flat', 360], ['steps', 1, 300, 26], ['steps', 1, 260, 26], ['steps', 1, 300, -26], ['flat', 120], ['kick', 200, 70], ['saw', 120, -150, 44], ['gap', 240, 0], ['land', 260, 70],
    ['cp'], ['flat', 160], ['line', 240, 100], ['steps', 1, 260, 26], ['flat', 60], ['gap', 220, -40], ['flat', 200], ['gap', 200, -40], ['barrels', 4, 60, 2], ['flat', 300], ['steps', 2, 180, -24],
    ['cp'], ['flat', 520], ['boost', 140], ['kick', 260, 100], ['saw', 200, 400, 40], ['gap', 300, -80], ['land', 380, 140], ['flat', 300]] },
  { w: 'docks', name: 'Crate Stacks', time: 50, pts: 1500, seed: 111, track: [
    ['flat', 340], ['logs', 4, 110, 16], ['flat', 120], ['steps', 3, 100, 22], ['flat', 120], ['steps', 3, 100, -22], ['flat', 60], ['barrels', 4, 60, 3], ['flat', 300],
    ['cp'], ['line', 240, 120], ['flat', 80], ['steps', 4, 90, -20], ['flat', 120], ['logs', 3, 120, 18], ['flat', 320], ['kick', 220, 80], ['gap', 260, -60], ['land', 300, 80],
    ['cp'], ['flat', 160], ['steps', 3, 110, 24], ['flat', 120], ['tramp', 120, 1.1], ['barrels', 3, 220, 2], ['flat', 560], ['kick', 200, 50], ['gap', 220, -60], ['land', 320, 110], ['flat', 300]] },
  { w: 'docks', name: 'Harbor Leap', time: 15, pts: 4000, seed: 121, track: [
    ['flat', 420], ['kick', 260, 120], ['saw', 240, -200, 46], ['bolts', 5, 120, 120, 80, 50], ['gap', 480, -180], ['land', 520, 280], ['flat', 260],
    ['cp'], ['flat', 200], ['kick', 260, 120], ['saw', 260, -160, 46], ['gap', 480, -120], ['land', 460, 220], ['flat', 120], ['loop', 150], ['flat', 120],
    ['cp'], ['flat', 100], ['boost', 120], ['kick', 240, 90], ['gap', 340, -60], ['land', 380, 140], ['flat', 340]] },
  { w: 'docks', name: 'Night Rails', time: 19, pts: 2500, seed: 131, track: [
    ['flat', 360], ['kick', 120, 30, 1], ['flat', 80], ['kick', 80, 20, 1], ['gap', 170, -70], ['flat', 200], ['kick', 80, 20, 1], ['gap', 190, -70], ['flat', 200], ['kick', 80, 20, 1], ['gap', 200, -70], ['flat', 160], ['slope', 300, 60], ['flat', 100],
    ['cp'], ['flat', 320], ['plat', 300, 90, 360], ['saw', 480, 260, 36, 60], ['kick', 220, 80], ['gap', 600, -40], ['flat', 260], ['steps', 3, 110, -24],
    ['cp'], ['flat', 200], ['hills', 3, 300, 70], ['flat', 120], ['boost', 180], ['kick', 240, 100], ['bolts', 4, 110, 110, 80, 40], ['gap', 340, -60], ['land', 380, 140], ['flat', 300]] },
  { w: 'docks', name: 'Torque Ridge', time: 42, pts: 5000, seed: 141, track: [
    ['flat', 320], ['steps', 3, 110, 22], ['flat', 300], ['kick', 220, 70], ['gap', 240, -40], ['land', 300, 90], ['logs', 3, 120, 16],
    ['cp'], ['flat', 300], ['slope', 300, -60], ['flat', 200], ['kick', 260, 130], ['saw', 300, -170, 46], ['gap', 480, -160], ['land', 560, 270], ['flat', 200], ['steps', 3, 130, 24],
    ['cp'], ['flat', 300], ['kick', 120, 30, 1], ['flat', 60], ['kick', 80, 20, 1], ['gap', 200, -70], ['flat', 200], ['kick', 80, 20, 1], ['gap', 220, -80], ['flat', 100], ['seesaw', 300], ['flat', 100], ['slope', 360, -60],
    ['cp'], ['flat', 120], ['loop', 150], ['flat', 120], ['bowl', 900, 280], ['flat', 520], ['kick', 240, 110], ['gap', 400, -180], ['land', 520, 260], ['flat', 120], ['barrels', 5, 80, 3], ['flat', 460]] }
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
  const plats = [], cps = [0], gaps = [], objs = [];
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
    else if (k === 'saw') objs.push({ t: 'saw', bx: x + p[1], by: y - p[2], r: p[3] || 34, amp: p[4] || 0, ph: p[5] || 0, x: x + p[1], y: y - p[2], a: 0 });
    else if (k === 'ball') objs.push({ t: 'ball', px: x + p[1], py: y - p[2], len: p[3], amp: p[4] || 0.9, ph: p[5] || 0, r: 24, x: 0, y: 0 });
    else if (k === 'barrels') {
      const n = p[1], rows = p[3] || 1;
      for (let rI = 0; rI < rows; rI++) for (let i = 0; i < n - rI; i++) objs.push({ t: 'barrel', x0: x + p[2] + i * 36 + rI * 18, y0: y - 17 - rI * 33, r: 17 });
    } else if (k === 'seesaw') {
      const len = p[1];
      objs.push({ t: 'seesaw', cx: x + len / 2, cy: y - 32, half: len / 2 - 16 });
      add(x + len, y);
    } else if (k === 'lift') objs.push({ t: 'lift', x0: x + p[1], y0: y - p[2], len: p[3], ax: p[4] || 0, ay: p[5] || 0, per: p[6] || 3.2 });
    else if (k === 'loop') {
      const Rr = p[1];
      add(x + 80, y);
      objs.push({ t: 'loop', cx: x + Rr, cy: y - Rr, R: Rr });
      add(x + 2 * Rr + 60, y);
    } else if (k === 'boost') { objs.push({ t: 'boost', x0: x, x1: x + p[1], y }); add(x + p[1], y); }
    else if (k === 'tramp') { objs.push({ t: 'tramp', x0: x + 14, x1: x + p[1] - 14, y: y - 10, pow: p[2] || 1 }); add(x + p[1], y); }
    else if (k === 'bridge') {
      const len = p[1], x0 = x, y0 = y;
      pts.push([x0 + 1, PIT]); pts.push([x0 + len - 1, PIT]); gaps.push([x0, x0 + len]);
      objs.push({ t: 'bridge', x0, x1: x0 + len, y: y0 });
      add(x0 + len, y0);
    } else if (k === 'bolts') {
      const n = p[1];
      for (let i = 0; i < n; i++) objs.push({ t: 'bolt', x: x + p[2] + i * (p[4] || 60), y: y - p[3] - (p[5] || 0) * Math.sin(Math.PI * (i + 0.5) / n) });
    }
  }
  const finishX = x + 160;
  add(x + 900, y); add(x, y - 700);
  let maxY = -1e9;
  for (const q of pts) if (q[1] !== PIT && q[1] > maxY) maxY = q[1];
  const killY = maxY + 420, pitY = killY + 300;
  for (const q of pts) if (q[1] === PIT) q[1] = pitY;
  const level = { idx, def, th, pts, plats, cps, finishX, killY, gaps, objs, time: 0 };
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
    if (objs.some((o) => o.t !== 'bolt' && o.t !== 'saw' && o.t !== 'ball' && Math.abs(dx - (o.cx || o.x0 || o.bx || 0)) < 160)) continue;
    const gy = groundAt(level, dx);
    const gy2 = groundAt(level, dx + 20);
    if (Math.abs(gy2 - gy) > 14) continue;
    deco.push({ x: dx, y: gy, k: r(), s: 0.7 + r() * 0.6 });
  }
  level.deco = deco;
  setupObjects(level);
  return level;
}
function mkSeg(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, l = Math.sqrt(l2);
  return { ax, ay, bx, by, dx, dy, l2, nx: dy / l, ny: -dx / l, q: 0, vx: 0, vy: 0 };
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
  for (const s of level.dyn || []) {
    if (!s.on || s.o.t === 'loop' || s.ny > -0.5) continue;
    const x0 = Math.min(s.ax, s.bx), x1 = Math.max(s.ax, s.bx);
    if (x < x0 || x > x1) continue;
    const yy = s.ay + (s.by - s.ay) * (x - s.ax) / (s.bx - s.ax);
    if (yy >= fromY - 10 && yy < best) best = yy;
  }
  return best;
}

/* ---------- moving and dynamic obstacles ---------- */
function dseg(ax, ay, bx, by, o) { const s = mkSeg(ax, ay, bx, by); s.o = o; s.on = true; s.vx = 0; s.vy = 0; return s; }
function setDseg(s, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, l = Math.sqrt(l2);
  s.ax = ax; s.ay = ay; s.bx = bx; s.by = by; s.dx = dx; s.dy = dy; s.l2 = l2; s.nx = dy / l; s.ny = -dx / l;
}
function setupObjects(level) {
  level.dyn = []; level.barrels = []; level.hazards = [];
  for (const o of level.objs) {
    if (o.t === 'seesaw') {
      o.amax = Math.asin(Math.min(0.9, 30 / o.half)); o.a = -o.amax; o.w = 0;
      o.seg = dseg(0, 0, 1, 0, o); level.dyn.push(o.seg);
    } else if (o.t === 'lift') {
      o.seg = dseg(o.x0, o.y0, o.x0 + o.len, o.y0, o); level.dyn.push(o.seg); o.x = o.x0; o.y = o.y0;
    } else if (o.t === 'loop') {
      o.segs = []; const n = 44;
      for (let i = 0; i < n; i++) {
        const a1 = Math.PI * 2 * (1 - i / n) + Math.PI / 2, a2 = Math.PI * 2 * (1 - (i + 1) / n) + Math.PI / 2;
        const sg = dseg(o.cx + Math.cos(a1) * o.R, o.cy + Math.sin(a1) * o.R, o.cx + Math.cos(a2) * o.R, o.cy + Math.sin(a2) * o.R, o);
        const mx = (sg.ax + sg.bx) / 2 - o.cx, my = (sg.ay + sg.by) / 2 - o.cy;
        sg.entry = mx < 0 && my > 0;
        o.segs.push(sg); level.dyn.push(sg);
      }
    } else if (o.t === 'tramp') {
      o.seg = dseg(o.x0, o.y, o.x1, o.y, o); level.dyn.push(o.seg); o.sq = 0;
    } else if (o.t === 'bridge') {
      o.planks = [];
      const n = Math.max(3, Math.round((o.x1 - o.x0) / 44)), w = (o.x1 - o.x0) / n;
      for (let i = 0; i < n; i++) { const pl = { x: o.x0 + i * w + 2, w: w - 4, y: o.y, t: -1, vy: 0, a: 0 }; pl.seg = dseg(pl.x, o.y, pl.x + pl.w, o.y, o); pl.seg.pl = pl; o.planks.push(pl); level.dyn.push(pl.seg); }
    } else if (o.t === 'barrel') { level.barrels.push(o); }
    else if (o.t === 'saw' || o.t === 'ball') level.hazards.push(o);
  }
  resetObjects(level, true);
}
function resetObjects(level, all) {
  for (const o of level.objs) {
    if (o.t === 'barrel') { o.x = o.ox = o.x0; o.y = o.oy = o.y0; o.vx = 0; o.vy = 0; o.a = 0; o.sleep = true; }
    else if (o.t === 'bridge') for (const pl of o.planks) { pl.t = -1; pl.y = o.y; pl.vy = 0; pl.a = 0; pl.seg.on = true; setDseg(pl.seg, pl.x, o.y, pl.x + pl.w, o.y); }
    else if (o.t === 'loop') { o.active = false; o.top = false; }
    else if (o.t === 'seesaw' && all) { o.a = -o.amax; o.w = 0; }
    else if (o.t === 'bolt' && all) o.got = false;
  }
  updateObjects(level, 0, null);
}
function updateObjects(level, dt, b) {
  level.time += dt;
  const T = level.time;
  for (const o of level.objs) {
    if (o.t === 'seesaw') {
      if (b && dt > 0) for (let i = 0; i < 4; i++) if (b.touch[i] === o) o.w += (b.p[i].x - o.cx) * (i < 2 ? 0.05 : 0.03) * dt * 60;
      o.w *= 0.97; o.a += o.w * dt;
      if (o.a > o.amax) { o.a = o.amax; o.w = 0; } if (o.a < -o.amax) { o.a = -o.amax; o.w = 0; }
      const c = Math.cos(o.a), sn = Math.sin(o.a);
      setDseg(o.seg, o.cx - o.half * c, o.cy - o.half * sn, o.cx + o.half * c, o.cy + o.half * sn);
    } else if (o.t === 'lift') {
      const k = Math.sin(T * Math.PI * 2 / o.per), kv = Math.cos(T * Math.PI * 2 / o.per) * Math.PI * 2 / o.per;
      o.x = o.x0 + o.ax * (k * 0.5 + 0.5); o.y = o.y0 - o.ay * (k * 0.5 + 0.5);
      o.seg.vx = o.ax * kv * 0.5; o.seg.vy = -o.ay * kv * 0.5;
      setDseg(o.seg, o.x, o.y, o.x + o.len, o.y);
    } else if (o.t === 'saw') {
      o.x = o.bx; o.y = o.by - o.amp * (0.5 - 0.5 * Math.cos(T * 2.4 + o.ph)); o.a += dt * 14;
    } else if (o.t === 'ball') {
      const an = o.amp * Math.sin(T * 2.1 + o.ph);
      o.an = an; o.x = o.px + Math.sin(an) * o.len; o.y = o.py + Math.cos(an) * o.len;
    } else if (o.t === 'tramp') { o.sq = Math.max(0, o.sq - dt * 3); }
    else if (o.t === 'bridge') {
      for (const pl of o.planks) {
        if (pl.t >= 0) { pl.t += dt; if (pl.t > 0.28) { pl.seg.on = false; pl.vy += G * dt; pl.y += pl.vy * dt; pl.a += dt * (pl.x % 2 ? 1.5 : -1.5); } }
      }
    }
  }
}
function surfaceVel(s) { return s && s.o ? s : null; }

/* ---------- collision ---------- */
const hit = { nx: 0, ny: 0, d: 0, n: 0, seg: null };
let qid = 0;
// One-sided collision: every segment is solid on its right-hand side (tracks run left to right,
// platforms are clockwise). Resolves the shallowest overlap first so thin walls cannot be tunnelled.
function collide(level, q, r) {
  hit.nx = 0; hit.ny = 0; hit.d = 0; hit.n = 0; hit.seg = null;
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
    const dyn = level.dyn;
    for (let i = 0; i < dyn.length; i++) {
      const s = dyn[i];
      if (!s.on || (s.o.t === 'loop' && (!s.o.active || (s.entry && !s.o.top)))) continue;
      if (q.x + r < Math.min(s.ax, s.bx) || q.x - r > Math.max(s.ax, s.bx)) continue;
      let t = ((q.x - s.ax) * s.dx + (q.y - s.ay) * s.dy) / s.l2, sd, nx, ny;
      if (t > 0 && t < 1) {
        nx = s.nx; ny = s.ny; sd = (q.x - s.ax) * nx + (q.y - s.ay) * ny;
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
    if (!best) break;
    hit.seg = best;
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
const SPIN_RATE = 4.6, SPIN_GRIP = 5, SPIN_CALM = 1.4;
const SUB = 6, ITER = 4;

function makeBike(x, gy) {
  const by = gy - WR - 2;
  const mk = (px, py, r, m) => ({ x: px, y: py, ox: px, oy: py, vx: 0, vy: 0, r, m, w: 1 / m });
  const p = [mk(x - 30, by, WR, 1), mk(x + 30, by, WR, 1), mk(x - 3, by - 26, 10, 2.2), mk(x + 5, by - 54, 9, 0.6)];
  const L = (i, j) => Math.hypot(p[i].x - p[j].x, p[i].y - p[j].y);
  const cons = [[0, 1, 1], [0, 2, 0.35], [1, 2, 0.35], [2, 3, 0.9], [0, 3, 0.25], [1, 3, 0.25]].map((c) => [c[0], c[1], L(c[0], c[1]), c[2]]);
  return { p, cons, touch: [null, null, null, null], tseg: [null, null], om: [0, 0], wa: [0, 0], ct: [false, false, false, false], cn: [[0, -1], [0, -1]], ang: 0, angV: 0, rot: 0, air: 0, crashed: false };
}

function stepBike(b, level, dt, inp) {
  const p = b.p, R = p[0], F = p[1], H = p[3];
  for (let i = 0; i < 4; i++) p[i].vy += G * dt;
  const ax = F.x - R.x, ay = F.y - R.y, al = Math.hypot(ax, ay) || 1;
  const ux = ax / al, uy = ay / al, nx = uy, ny = -ux;
  if (!b.crashed) {
    let lean = (inp.fwd ? 1 : 0) - (inp.back ? 1 : 0);
    const airborne = !b.ct[0] && !b.ct[1];
    let L = airborne ? 0 : LEAN * lean;
    if (airborne) {
      // air control steers the spin rate toward a target instead of adding raw torque:
      // leaning spins up smoothly to SPIN_RATE, letting go slowly calms the rotation
      const w = ((F.vx - R.vx) * nx + (F.vy - R.vy) * ny) / al;
      const target = -lean * SPIN_RATE;
      const k = lean ? SPIN_GRIP : SPIN_CALM;
      const dw = (target - w) * Math.min(1, k * dt);
      const dv = dw * al / 2;
      F.vx += nx * dv; F.vy += ny * dv; R.vx -= nx * dv; R.vy -= ny * dv;
    }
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
  // nearby barrels share the solver with the bike
  const brl = level.barrels, act = [];
  for (let i = 0; i < brl.length; i++) {
    const o = brl[i];
    if (Math.abs(o.x - p[2].x) > 900) continue;
    act.push(o);
    if (o.sleep && Math.abs(o.x - p[2].x) > 140) continue;
    o.vy += G * dt; o.ox = o.x; o.oy = o.y; o.x += o.vx * dt; o.y += o.vy * dt; o.awake = true;
  }
  const dep = [0, 0, 0, 0], cnx = [0, 0, 0, 0], cny = [0, 0, 0, 0];
  b.ct[3] = false;
  b.touch[0] = b.touch[1] = b.touch[2] = b.touch[3] = null;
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
      if (collide(level, p[i], p[i].r)) {
        dep[i] += hit.d; cnx[i] += hit.nx; cny[i] += hit.ny;
        if (hit.seg) { b.touch[i] = hit.seg.o; if (i < 2) b.tseg[i] = hit.seg; if (hit.seg.pl && hit.seg.pl.t < 0) hit.seg.pl.t = 0; }
        else if (i < 2) b.tseg[i] = null;
      }
    }
    for (let j = 0; j < act.length; j++) {
      const o = act[j];
      if (o.sleep && !o.awake) continue;
      for (let i = 0; i < 4; i++) {
        if (b.crashed && i === 3) continue;
        const q = p[i], dx = q.x - o.x, dy = q.y - o.y, rr = q.r + o.r, d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2) || 1e-6, pen = rr - d, nx2 = dx / d, ny2 = dy / d;
        const wq = q.w, wo = 1 / 0.35, f = pen / (wq + wo);
        q.x += nx2 * f * wq; q.y += ny2 * f * wq; o.x -= nx2 * f * wo; o.y -= ny2 * f * wo;
        o.sleep = false; o.kick = Math.max(o.kick || 0, Math.min(1, pen / 4));
        if (i < 2 || i === 2) { dep[i] += pen * 0.5; cnx[i] += nx2 * pen; cny[i] += ny2 * pen; }
      }
      if (o.sleep && !o.awake) continue;
      for (let k = j + 1; k < act.length; k++) {
        const e = act[k], dx = e.x - o.x, dy = e.y - o.y, rr = o.r + e.r, d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) continue;
        const d = Math.sqrt(d2) || 1e-6, h2 = (rr - d) / 2;
        o.x -= dx / d * h2; o.y -= dy / d * h2; e.x += dx / d * h2; e.y += dy / d * h2;
        if (Math.abs(o.vx) + Math.abs(o.vy) > 60) e.sleep = false;
      }
      collide(level, o, o.r);
    }
  }
  for (let j = 0; j < act.length; j++) {
    const o = act[j];
    if (!o.awake) continue;
    o.awake = false;
    o.vx = (o.x - o.ox) / dt; o.vy = (o.y - o.oy) / dt;
    if (o.kick) { o.vy -= 260 * o.kick; o.vx += 220 * o.kick * Math.sign(o.vx || 1); o.va = (o.va || 0) + 8; o.kick = 0; }
    o.vx *= 1 - 0.4 * dt; o.a += o.vx / o.r * dt;
    const sp = Math.hypot(o.vx, o.vy); if (sp > 1400) { o.vx *= 1400 / sp; o.vy *= 1400 / sp; }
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
    const ts = b.tseg[i];
    const svx = ts ? ts.vx : 0, svy = ts ? ts.vy : 0;
    const vt = (q.vx - svx) * tx + (q.vy - svy) * ty;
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
  b.tramCool = Math.max(0, (b.tramCool || 0) - dt);
  for (let i = 0; i < 2; i++) {
    const o = b.touch[i];
    if (!o) continue;
    if (o.t === 'tramp' && b.tramCool <= 0) {
      const v = -620 * o.pow;
      for (let k = 0; k < 4; k++) if (p[k].vy > v) p[k].vy = v;
      b.tramCool = 0.35; o.sq = 1; b.tramped = true;
    }
  }
  for (let i = 0; i < 2; i++) {
    const o = b.touch[i];
    if (!o || o.t !== 'loop' || b.crashed) continue;
    const ts = b.tseg[i]; if (!ts) continue;
    const tl = Math.sqrt(ts.l2), tx = ts.dx / tl, ty = ts.dy / tl;
    const sp = p[i].vx * tx + p[i].vy * ty;
    if (sp < 900) for (let k = 0; k < 4; k++) { p[k].vx += tx * 1700 * dt; p[k].vy += ty * 1700 * dt; }
  }
  for (const o of level.objs) {
    if (o.t !== 'boost' || b.crashed) continue;
    if (R.x > o.x0 && R.x < o.x1 && Math.abs(R.y + WR - o.y) < 12 && b.ct[0]) {
      for (let k = 0; k < 4; k++) if (p[k].vx < 1150) p[k].vx += 1500 * dt;
      b.boosted = 0.6;
    }
  }
  b.ct[2] = dep[2] > 0; b.ct[3] = b.ct[3] || dep[3] > 0;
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
  resetObjects(level, false);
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
  for (const o of level.objs) if (o.t === 'loop' && o.active) return { gas: true, brake: false, back: false, fwd: false };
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
    if (b.flipOk === undefined) b.flipOk = airLeft(B.x, B.y, vx, B.vy) > 1.45;
    if (b.flipOk) return { gas: true, brake: false, back: true, fwd: false };
  }
  if (!air) b.flipOk = undefined;
  return { gas: !(air && vx > 520), brake: false, back: u > 0.12, fwd: u < -0.12 };
}

/* ---------- obstacles: hazards, loops, pickups ---------- */
const NOHAZ = DEBUG && params.get('nohaz') === '1';
function objectLogic(dt) {
  const b = bike, p = b.p, B = p[2];
  if (b.boosted > 0) { b.boosted -= dt; if (Math.random() < 0.6) parts.push({ x: p[0].x - 10, y: p[0].y, vx: -200 - Math.random() * 200, vy: -Math.random() * 60, t: 0, life: 0.35, c: '#FFCA42', s: 2 + Math.random() * 3 }); }
  if (b.tramped) { b.tramped = false; sfx.boing(); }
  for (const o of level.objs) {
    if (o.t === 'loop') {
      if (!o.active) {
        if (!b.crashed && B.x > o.cx - o.R - 40 && B.x < o.cx - 10 && B.y > o.cy && (p[0].vx + p[1].vx) > 0) { o.active = true; o.top = false; }
      } else {
        if (B.y < o.cy - o.R * 0.4) o.top = true;
        if ((o.top && B.y > o.cy + o.R * 0.3 && B.x > o.cx - 10) || B.x < o.cx - o.R - 60 || B.x > o.cx + o.R + 60) {
          if (o.top && !b.crashed && B.x > o.cx - 10 && (!run.done || demo)) award('Loop', 600, true);
          o.active = false; o.top = false;
        }
      }
    } else if (o.t === 'bolt' && !o.got && !b.crashed) {
      for (let i = 0; i < 4; i++) {
        const dx = p[i].x - o.x, dy = p[i].y - o.y;
        if (dx * dx + dy * dy < 30 * 30) {
          o.got = true; run.pts += 50; run.bolts = (run.bolts || 0) + 1;
          for (let k = 0; k < 8; k++) parts.push({ x: o.x, y: o.y, vx: (Math.random() - 0.5) * 260, vy: (Math.random() - 0.5) * 260, t: 0, life: 0.4, c: '#FFCA42', s: 2 + Math.random() * 2 });
          sfx.bolt(); break;
        }
      }
    }
  }
  if (b.crashed || NOHAZ) return;
  for (const o of level.hazards) {
    if (Math.abs(o.x - B.x) > 400) continue;
    for (let i = 0; i < 4; i++) {
      const dx = p[i].x - o.x, dy = p[i].y - o.y, rr = o.r + p[i].r - 4;
      if (dx * dx + dy * dy < rr * rr) {
        if (o.t === 'saw') for (let k = 0; k < 14; k++) parts.push({ x: p[i].x, y: p[i].y, vx: (Math.random() - 0.5) * 500, vy: -Math.random() * 400, t: 0, life: 0.5, c: '#FFE39A', s: 1.5 + Math.random() * 2 });
        else { for (let k = 0; k < 4; k++) { p[k].vx += dx / Math.sqrt(dx * dx + dy * dy) * 500; p[k].vy -= 200; } }
        crash(o.t);
        return;
      }
    }
  }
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
  updateObjects(level, dt, bike);
  objectLogic(dt);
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
    const r = rng(9), sp = new Path2D(), sp2 = new Path2D();
    for (let i = 0; i < 90; i++) {
      const sx = ((r() * 3000 - cam.x * 0.03) % VW + VW) % VW, sy = r() * VH * 0.6;
      (r() > 0.5 ? sp : sp2).rect(sx, sy, 1.6, 1.6);
    }
    ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.8; ctx.fill(sp); ctx.globalAlpha = 0.4; ctx.fill(sp2);
    ctx.globalAlpha = 1;
  }
  // sun / moon
  const sunX = VW * 0.74 - cam.x * 0.01 % 40, sunY = VH * 0.24;
  const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 140);
  sg.addColorStop(0, th.sun); sg.addColorStop(0.3, th.sun + 'cc'); sg.addColorStop(1, th.sun + '00');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY, 140, 0, 7); ctx.fill();
  ctx.fillStyle = th.sun; ctx.beginPath(); ctx.arc(sunX, sunY, 38, 0, 7); ctx.fill();
  if (th.prop === 'docks') { ctx.fillStyle = th.sky[0]; ctx.globalAlpha = 0.35; for (let i = 0; i < 5; i++) ctx.fillRect(sunX - 40, sunY + 4 + i * 8, 80, 3 + i * 0.6); ctx.globalAlpha = 1; }
  else drawClouds(th);
  // parallax layers
  const hz = VH * 0.62;
  for (let li = 0; li < 3; li++) {
    const par = [0.1, 0.25, 0.45][li], amp = [90, 70, 55][li], base = hz + [-40, 10, 60][li] - (cam.y * par * 0.25 * cam.z);
    ctx.fillStyle = th.l[li];
    // sample in layer space on a fixed grid so the skyline scrolls smoothly instead of shimmering
    const kz = cam.z * 0.8, wa = -VW / 2 / kz + cam.x * par, wb = VW / 2 / kz + cam.x * par;
    const toS = (wx) => (wx - cam.x * par) * kz + VW / 2;
    ctx.beginPath(); ctx.moveTo(-2, VH);
    if (th.prop === 'docks') {
      const bw = 60 + li * 30;
      for (let c = Math.floor(wa / bw); c <= Math.floor(wb / bw); c++) {
        const y = base - layerH(th.prop, li, c * bw + 1) * amp;
        ctx.lineTo(toS(c * bw), y); ctx.lineTo(toS((c + 1) * bw), y);
      }
    } else {
      const st = 24;
      for (let wx = Math.floor(wa / st) * st; wx <= wb + st; wx += st) ctx.lineTo(toS(wx), base - layerH(th.prop, li, wx) * amp);
    }
    ctx.lineTo(VW + 2, VH); ctx.closePath(); ctx.fill();
    if (th.prop === 'docks' && li === 1) drawWindows(base, amp, par);
  }
  // world
  const z = cam.z;
  ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (VW / 2 - cam.x * z), DPR * (VH / 2 - cam.y * z));
  const x0 = cam.x - VW / 2 / z - 60, x1 = cam.x + VW / 2 / z + 60, yb = cam.y + VH / 2 / z + 60;
  for (const d of level.deco) if (d.x > x0 - 80 && d.x < x1 + 80) drawProp(th.prop, d);
  drawLiquid(x0, x1, yb);
  drawObjectsBack(x0, x1);
  drawGround(x0, x1, yb);
  drawSurface(x0, x1);
  // platforms
  for (const pl of level.plats) {
    if (pl[0] > x1 || pl[0] + pl[2] < x0) continue;
    drawPlatform(pl, th);
  }
  // checkpoints and finish
  for (let i = 1; i < level.cps.length; i++) { const x = level.cps[i]; if (x > x0 - 50 && x < x1 + 50) drawFlag(x, groundAt(level, x), i <= run.cp); }
  if (level.finishX > x0 - 200 && level.finishX < x1 + 200) drawFinish(level.finishX, groundAt(level, level.finishX));
  drawObjectsFront(x0, x1);
  drawShadow();
  // particles
  for (const q of parts) { ctx.globalAlpha = 1 - q.t / q.life; ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(q.x, q.y, q.s, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  drawBike(ctx, bike, SKINS[save.skin] || SKINS[0], !bike.crashed);
  if (rider) drawRagdoll(ctx, rider, SKINS[save.skin] || SKINS[0]);
  // screen overlays
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  drawSpeedLines();
  if (mode === 'play' || mode === 'end') drawOverlay();
}
function drawClouds(th) {
  const r = rng(level.def.seed + 5);
  ctx.fillStyle = '#ffffff'; 
  for (let i = 0; i < 7; i++) {
    const w = VW + 600, sx = ((r() * 4000 - cam.x * (0.04 + i * 0.006) - level.time * (6 + i)) % w + w) % w - 300, sy = VH * (0.08 + r() * 0.32), sc = 0.6 + r() * 0.9;
    ctx.globalAlpha = th.prop === 'canyon' ? 0.28 : 0.6;
    ctx.beginPath(); ctx.ellipse(sx, sy, 60 * sc, 18 * sc, 0, 0, 7); ctx.ellipse(sx - 30 * sc, sy + 4, 34 * sc, 14 * sc, 0, 0, 7); ctx.ellipse(sx + 18 * sc, sy - 10 * sc, 36 * sc, 20 * sc, 0, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
const winCache = new Map();
function windowsFor(c) {
  let w = winCache.get(c);
  if (w) return w;
  w = [];
  const r = rng(c * 7919 + 13);
  const n = 6 + Math.floor(r() * 10);
  for (let i = 0; i < n; i++) w.push([8 + Math.floor(r() * 6) * 12, 10 + Math.floor(r() * 14) * 14, r() > 0.85]);
  if (winCache.size > 400) winCache.clear();
  winCache.set(c, w);
  return w;
}
function drawWindows(base, amp, par) {
  const bw = 90, k = cam.z * 0.8;
  const wx0 = (0 - VW / 2) / k + cam.x * par, wx1 = (VW - VW / 2) / k + cam.x * par;
  const warm = new Path2D(), pink = new Path2D();
  for (let c = Math.floor(wx0 / bw); c <= Math.floor(wx1 / bw); c++) {
    const top = base - layerH('docks', 1, c * bw + 1) * amp;
    const sx = (c * bw - cam.x * par) * k + VW / 2, sw = bw * k;
    for (const q of windowsFor(c)) { if (q[0] > sw - 12) continue; (q[2] ? pink : warm).rect(sx + q[0], top + q[1], 5, 6); }
  }
  ctx.globalAlpha = 0.5; ctx.fillStyle = '#FFD27A'; ctx.fill(warm); ctx.fillStyle = '#FF6FD8'; ctx.fill(pink); ctx.globalAlpha = 1;
}
function drawLiquid(x0, x1, yb) {
  const th = level.th, top = level.killY - 70, T = level.time;
  if (top > yb) return;
  const col = th.prop === 'canyon' ? ['#3E6E8E', '#1F3A52'] : th.prop === 'quarry' ? ['#3FA7C9', '#1B5E7A'] : ['#1B1F4A', '#0A0C22'];
  const g2 = ctx.createLinearGradient(0, top, 0, top + 300); g2.addColorStop(0, col[0]); g2.addColorStop(1, col[1]);
  ctx.fillStyle = g2;
  ctx.beginPath(); ctx.moveTo(x0, yb + 400);
  for (let x = Math.floor(x0 / 20) * 20; x <= x1 + 20; x += 20) ctx.lineTo(x, top + Math.sin(x * 0.03 + T * 2) * 4);
  ctx.lineTo(x1 + 20, yb + 400); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = th.prop === 'docks' ? '#38D9C5' : '#ffffff'; ctx.globalAlpha = 0.45; ctx.lineWidth = 2;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    for (let x = Math.floor(x0 / 30) * 30; x <= x1; x += 30) { const yy = top + 18 + k * 26 + Math.sin(x * 0.05 + T * (1.5 + k)) * 3; if ((Math.floor(x / 30) + k) % 3) ctx.moveTo(x, yy); else ctx.lineTo(x + 24, yy); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function buildSurface(level) {
  // decorations along the track, built once per level and drawn as a few batched paths per screen chunk
  const th = level.th, pts = level.pts, CH = 600, chunks = new Map();
  const get = (x) => { const c = Math.floor(x / CH); let o = chunks.get(c); if (!o) chunks.set(c, o = { a: new Path2D(), b: new Path2D(), c: new Path2D(), d: new Path2D() }); return o; };
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 8 || Math.abs(dx) < 3 || a[1] > level.killY || b[1] > level.killY) continue;
    for (let d = 0; d < len; d += 14) {
      const x = a[0] + dx * d / len, y = a[1] + dy * d / len, o = get(x);
      const h = Math.abs(Math.sin(x * 12.9898) * 43758.5453) % 1;
      if (th.prop === 'quarry') {
        if (h < 0.55) { const P = h < 0.25 ? o.a : o.b; P.moveTo(x, y + 2); P.lineTo(x - 2 + h * 6, y - 5 - h * 8); }
        if (h > 0.93) { o.c.moveTo(x + 2.2, y - 4); o.c.arc(x, y - 4, 2.2, 0, 7); }
      } else if (th.prop === 'canyon') {
        if (h > 0.7) { const P = h > 0.85 ? o.a : o.b; P.moveTo(x + 6, y + 10 + h * 10); P.ellipse(x, y + 10 + h * 10, 3 + h * 3, 2 + h * 2, 0, 0, 7); }
        if (h < 0.06) { o.c.moveTo(x - 4, y); o.c.lineTo(x, y - 7); o.c.lineTo(x + 4, y); }
      } else {
        if (h > 0.55 && h < 0.75) { o.a.moveTo(x + 1.8, y + 12); o.a.arc(x, y + 12, 1.8, 0, 7); }
        if (h > 0.95) o.b.rect(x - 6, y + 20, 12, 3);
      }
    }
  }
  level.surf = { CH, chunks };
}
function drawSurface(x0, x1) {
  const th = level.th;
  if (!level.surf) buildSurface(level);
  const { CH, chunks } = level.surf;
  for (let c = Math.floor(x0 / CH); c <= Math.floor(x1 / CH); c++) {
    const o = chunks.get(c); if (!o) continue;
    if (th.prop === 'quarry') {
      ctx.lineWidth = 2; ctx.strokeStyle = '#3E9445'; ctx.stroke(o.a); ctx.strokeStyle = '#7AD46C'; ctx.stroke(o.b);
      ctx.fillStyle = '#F4F6FB'; ctx.fill(o.c);
    } else if (th.prop === 'canyon') {
      ctx.fillStyle = '#6E3A2A'; ctx.fill(o.a); ctx.fillStyle = '#C8834C'; ctx.fill(o.b);
      ctx.strokeStyle = '#9A8A4A'; ctx.lineWidth = 1.5; ctx.stroke(o.c);
    } else {
      ctx.fillStyle = '#2E3460'; ctx.fill(o.a); ctx.globalAlpha = 0.7; ctx.fillStyle = '#FF6FD8'; ctx.fill(o.b); ctx.globalAlpha = 1;
    }
  }
}
function drawShadow() {
  if (bike.crashed) return;
  const B = bike.p[2], gy = surfaceAt(level, B.x, B.y);
  const h = gy - B.y;
  if (h < 0 || h > 500) return;
  ctx.globalAlpha = 0.22 * (1 - h / 500); ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.ellipse(B.x + 4, gy + 2, 44 * (1 - h / 900), 6, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
}
function drawSpeedLines() {
  if (!bike || bike.crashed) return;
  const vx = (bike.p[0].vx + bike.p[1].vx) / 2;
  const k = clamp((Math.abs(vx) - 650) / 400, 0, 1) + (bike.boosted > 0 ? 0.6 : 0);
  if (k <= 0) return;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  const r = rng(Math.floor(level.time * 20) + 1);
  for (let i = 0; i < 10 * k; i++) {
    const y = r() * VH, x = r() * VW, l = 60 + r() * 120;
    ctx.globalAlpha = 0.12 + 0.2 * r() * Math.min(1, k); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + l, y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function drawObjectsBack(x0, x1) {
  const th = level.th;
  for (const o of level.objs) {
    if (o.t === 'loop') {
      if (o.cx + o.R < x0 - 40 || o.cx - o.R > x1 + 40) continue;
      // supports
      ctx.strokeStyle = th.prop === 'docks' ? '#3a3f66' : '#6b5a4a'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(o.cx - o.R * 0.7, o.cy + o.R); ctx.lineTo(o.cx, o.cy - o.R * 0.2); ctx.lineTo(o.cx + o.R * 0.7, o.cy + o.R); ctx.stroke();
      ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(o.cx, o.cy - o.R * 0.2); ctx.lineTo(o.cx, o.cy + o.R); ctx.stroke();
      ctx.strokeStyle = th.deep; ctx.lineWidth = 26; ctx.beginPath(); ctx.arc(o.cx, o.cy, o.R + 13, 0, 7); ctx.stroke();
      ctx.strokeStyle = th.top; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(o.cx, o.cy, o.R + 3, 0, 7); ctx.stroke();
      ctx.strokeStyle = th.edge; ctx.lineWidth = 2; ctx.setLineDash([10, 12]); ctx.beginPath(); ctx.arc(o.cx, o.cy, o.R + 18, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#FFCA42'; ctx.font = '900 18px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('LOOP', o.cx, o.cy - o.R - 34);
    } else if (o.t === 'lift') {
      if (o.x0 > x1 + 50 || o.x0 + o.len + o.ax < x0 - 50) continue;
      ctx.strokeStyle = '#00000040'; ctx.lineWidth = 3;
      if (o.ay) { ctx.beginPath(); ctx.moveTo(o.x0 + 8, o.y0 + 20); ctx.lineTo(o.x0 + 8, o.y0 - o.ay - 40); ctx.moveTo(o.x0 + o.len - 8, o.y0 + 20); ctx.lineTo(o.x0 + o.len - 8, o.y0 - o.ay - 40); ctx.stroke(); }
      if (o.ax) { ctx.beginPath(); ctx.moveTo(o.x0, o.y0 + 26); ctx.lineTo(o.x0 + o.ax + o.len, o.y0 + 26); ctx.stroke(); }
    } else if (o.t === 'ball') {
      if (Math.abs(o.px - (x0 + x1) / 2) > (x1 - x0) / 2 + o.len) continue;
      ctx.fillStyle = '#2a2d3a'; ctx.fillRect(o.px - 60, o.py - 10, 120, 10);
      ctx.fillRect(o.px - 56, o.py, 8, 600); ctx.fillRect(o.px + 48, o.py, 8, 600);
    }
  }
}
function drawObjectsFront(x0, x1) {
  const th = level.th, T = level.time;
  for (const o of level.objs) {
    const ox = o.x !== undefined ? o.x : (o.cx !== undefined ? o.cx : o.x0);
    if (ox < x0 - 400 || ox > x1 + 400) continue;
    if (o.t === 'seesaw') {
      ctx.fillStyle = '#5A4636'; ctx.beginPath(); ctx.moveTo(o.cx, o.cy + 4); ctx.lineTo(o.cx - 22, o.cy + 34); ctx.lineTo(o.cx + 22, o.cy + 34); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.translate(o.cx, o.cy); ctx.rotate(o.a);
      ctx.fillStyle = '#B9773E'; ctx.fillRect(-o.half, 0, o.half * 2, 12);
      ctx.fillStyle = '#8A5226'; for (let k = -o.half + 30; k < o.half; k += 40) ctx.fillRect(k, 1, 3, 10);
      ctx.fillStyle = '#FFCA42'; ctx.fillRect(-o.half, 0, o.half * 2, 3);
      ctx.restore();
      ctx.fillStyle = '#cfd5e6'; ctx.beginPath(); ctx.arc(o.cx, o.cy + 5, 5, 0, 7); ctx.fill();
    } else if (o.t === 'lift') {
      ctx.fillStyle = '#4A5468'; ctx.fillRect(o.x, o.y, o.len, 18);
      for (let k = 0; k < o.len; k += 20) { ctx.fillStyle = (k / 20) % 2 ? '#FFCA42' : '#101D3D'; ctx.beginPath(); ctx.moveTo(o.x + k, o.y + 18); ctx.lineTo(o.x + k + 10, o.y + 18); ctx.lineTo(o.x + k + 20, o.y + 8); ctx.lineTo(o.x + k + 10, o.y + 8); ctx.fill(); }
      ctx.fillStyle = th.edge; ctx.fillRect(o.x, o.y - 1, o.len, 4);
    } else if (o.t === 'tramp') {
      const sq = o.sq * 6;
      ctx.fillStyle = '#2a2d3a'; ctx.fillRect(o.x0 - 8, o.y + 2, o.x1 - o.x0 + 16, 8);
      ctx.strokeStyle = '#cfd5e6'; ctx.lineWidth = 2; ctx.beginPath();
      for (let k = o.x0; k <= o.x1; k += 14) { ctx.moveTo(k, o.y + 2); ctx.lineTo(k + 7, o.y - 4 + sq); }
      ctx.stroke();
      ctx.fillStyle = '#FF795F'; ctx.fillRect(o.x0, o.y - 6 + sq, o.x1 - o.x0, 6);
      ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.7; ctx.font = '900 11px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('JUMP', (o.x0 + o.x1) / 2, o.y + 22); ctx.globalAlpha = 1;
    } else if (o.t === 'boost') {
      ctx.fillStyle = '#101D3D'; ctx.fillRect(o.x0, o.y - 2, o.x1 - o.x0, 7);
      for (let k = o.x0 + 6; k < o.x1 - 12; k += 22) {
        const ph = ((k - o.x0) / 22 - T * 6) % 3; ctx.fillStyle = ph < 0 || ph > 1 ? '#FFCA4255' : '#FFCA42';
        ctx.beginPath(); ctx.moveTo(k, o.y - 1); ctx.lineTo(k + 10, o.y - 1); ctx.lineTo(k + 16, o.y + 2); ctx.lineTo(k + 10, o.y + 5); ctx.lineTo(k, o.y + 5); ctx.lineTo(k + 6, o.y + 2); ctx.fill();
      }
      ctx.fillStyle = '#FFCA42'; ctx.globalAlpha = 0.18 + 0.1 * Math.sin(T * 8); ctx.fillRect(o.x0, o.y - 30, o.x1 - o.x0, 28); ctx.globalAlpha = 1;
    } else if (o.t === 'bridge') {
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(o.x0, o.y - 26); ctx.quadraticCurveTo((o.x0 + o.x1) / 2, o.y - 6, o.x1, o.y - 26); ctx.stroke();
      for (const pl of o.planks) {
        if (pl.y - o.y > 900) continue;
        ctx.save(); ctx.translate(pl.x + pl.w / 2, pl.y + 5); ctx.rotate(pl.a);
        ctx.fillStyle = pl.t >= 0 && pl.t < 0.28 ? '#E0A060' : '#A86B3A'; ctx.fillRect(-pl.w / 2, -5, pl.w, 10);
        ctx.fillStyle = '#7A4A24'; ctx.fillRect(-pl.w / 2 + 4, -3, 2, 6); ctx.fillRect(pl.w / 2 - 6, -3, 2, 6);
        ctx.restore();
      }
      for (const px of [o.x0, o.x1]) { ctx.fillStyle = '#6b4a2a'; ctx.fillRect(px - 4, o.y - 34, 8, 40); }
    } else if (o.t === 'barrel') {
      ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.a);
      const red = (o.x0 / 36 | 0) % 3 !== 1;
      ctx.fillStyle = red ? '#D9483B' : '#2459F5'; ctx.beginPath(); ctx.arc(0, 0, o.r, 0, 7); ctx.fill();
      ctx.strokeStyle = '#00000055'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, o.r * 0.62, 0, 7); ctx.stroke();
      ctx.fillStyle = '#F4F6FB'; ctx.fillRect(-o.r * 0.7, -3, o.r * 1.4, 6);
      ctx.fillStyle = '#1a1c24'; ctx.beginPath(); ctx.arc(o.r * 0.35, -o.r * 0.35, 2.5, 0, 7); ctx.fill();
      ctx.restore();
    } else if (o.t === 'saw') {
      if (o.amp) { ctx.strokeStyle = '#2a2d3a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(o.bx, o.by + 30); ctx.lineTo(o.bx, o.by - o.amp - 20); ctx.stroke(); }
      else { ctx.fillStyle = '#2a2d3a'; ctx.fillRect(o.x - 4, o.y, 8, 400); }
      ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.a);
      ctx.fillStyle = '#C9CED9'; ctx.beginPath();
      const n = 14;
      for (let k = 0; k < n * 2; k++) { const rr = k % 2 ? o.r * 0.8 : o.r; const a = k / (n * 2) * Math.PI * 2; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8A93A6'; ctx.beginPath(); ctx.arc(0, 0, o.r * 0.55, 0, 7); ctx.fill();
      ctx.strokeStyle = '#C9CED9'; ctx.lineWidth = 2; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(k * 1.57) * o.r * 0.5, Math.sin(k * 1.57) * o.r * 0.5); ctx.stroke(); }
      ctx.fillStyle = '#FF795F'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, 7); ctx.fill();
      ctx.restore();
    } else if (o.t === 'ball') {
      ctx.strokeStyle = '#9aa1b2'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(o.px, o.py); ctx.lineTo(o.x, o.y); ctx.stroke(); ctx.setLineDash([]);
      const bg = ctx.createRadialGradient(o.x - 8, o.y - 8, 2, o.x, o.y, o.r);
      bg.addColorStop(0, '#8A93A6'); bg.addColorStop(1, '#2a2d3a');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, 7); ctx.fill();
      ctx.fillStyle = '#FFCA42'; ctx.fillRect(o.x - o.r, o.y - 3, o.r * 2, 6);
    } else if (o.t === 'bolt' && !o.got) {
      const sc = Math.abs(Math.cos(T * 3 + o.x * 0.01));
      ctx.save(); ctx.translate(o.x, o.y + Math.sin(T * 3 + o.x) * 3); ctx.scale(sc * 0.8 + 0.2, 1);
      ctx.fillStyle = '#FFCA4255'; ctx.beginPath(); ctx.arc(0, 0, 16, 0, 7); ctx.fill();
      ctx.fillStyle = '#FFCA42'; ctx.beginPath();
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; ctx.lineTo(Math.cos(a) * 10, Math.sin(a) * 10); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#B57F12'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 7); ctx.fill();
      ctx.restore();
    }
  }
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
  // (no clip: the offsets stay under a height-field surface; the path breaks at pits)
  ctx.strokeStyle = th.deep; ctx.globalAlpha = 0.35; ctx.lineWidth = 6;
  ctx.beginPath();
  for (let k = 1; k <= 3; k++) {
    let pen = false;
    for (let i = i0; i <= i1; i++) {
      const a = pts[i], nb = pts[i + 1];
      if (a[1] > level.killY || (nb && Math.abs(nb[0] - a[0]) < 3 && Math.abs(nb[1] - a[1]) > 60)) { pen = false; continue; }
      const y = a[1] + 30 * k + 8 * Math.sin(a[0] * 0.01 + k);
      if (!pen) { ctx.moveTo(a[0], y); pen = true; } else ctx.lineTo(a[0], y);
    }
  }
  ctx.stroke(); ctx.globalAlpha = 1;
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
  start() { BN.audio.tone(330, 0.08, 'square', 0.15); },
  bolt() { BN.audio.tone(1320, 0.07, 'sine', 0.2); },
  boing() { BN.audio.tone(220, 0.25, 'sine', 0.35, 660); }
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
