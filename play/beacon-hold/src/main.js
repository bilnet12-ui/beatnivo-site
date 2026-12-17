// Beacon Hold – boot, input and main loop
import * as THREE from 'three';
import { World, cx, cz, ci, cj } from './world.js';
import { FX } from './fx.js';
import { Rig } from './rig.js';
import { UI } from './ui.js';
import { Game } from './game.js';
import { BUILD, BUILD_ORDER, GW, GH, BX, BZ } from './data.js';
import { buildModel, MAT } from './art.js';
import { audioInit, setMuted, isMuted, SFX, musicMode } from './audio.js';

const $ = id => document.getElementById(id);
const BN = window.BN || null;
const params = new URLSearchParams(location.search);

const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');

const world = new World($('c'));
const fx = new FX(world.scene, world.camera, $('ftLayer'));
const rig = new Rig(world.scene);
const ui = new UI();
const game = new Game(world, fx, rig, ui);
const _v = new THREE.Vector3();
game.project = (x, y, z) => { _v.set(x, y, z).project(world.camera); return { x: (_v.x + 1) / 2 * innerWidth, y: (1 - _v.y) / 2 * innerHeight }; };
fx.project = game.project;
ui.makeIcons();
world.setNight(0);

let quality = 2;
try { const q = localStorage.getItem('beacon-hold-q'); if (q != null) quality = +q; } catch (e) {}
if (isTouch && quality === 2 && !localStorage.getItem('beacon-hold-q')) quality = 1;
world.setQuality(quality);

// ------------------------------------------------------------ save
let SAVE = { best: 0, sound: true, helpSeen: false };
function loadSave() { try { const d = BN ? BN.load('save', null) : JSON.parse(localStorage.getItem('beacon-hold') || 'null'); if (d && typeof d === 'object') Object.assign(SAVE, d); } catch (e) {} }
function writeSave() { try { if (BN) BN.save('save', SAVE); else localStorage.setItem('beacon-hold', JSON.stringify(SAVE)); } catch (e) {} }
function showBest() { $('best').textContent = SAVE.best ? 'Best: ' + SAVE.best + (SAVE.best === 1 ? ' night' : ' nights') : ''; }

// ------------------------------------------------------------ keyboard
const keys = {};
const KEYS = {
  p1: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', cycle: ['KeyQ'], act: ['KeyE'] },
  p2: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', cycle: ['KeyK', 'ShiftRight'], act: ['KeyL', 'Enter', 'NumpadEnter'] },
};
addEventListener('keydown', ev => {
  audioInit();
  if (ev.repeat && !/Arrow|Key[WASD]/.test(ev.code)) { if (!['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'].includes(ev.code)) return; }
  keys[ev.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(ev.code)) ev.preventDefault();
  onKey(ev.code);
});
addEventListener('keyup', ev => { keys[ev.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

function playerOf(code) {
  const solo = game.np === 1;
  for (const [pid, K] of [[0, KEYS.p1], [1, KEYS.p2]]) {
    const id = solo ? 0 : pid;
    if (K.cycle.includes(code)) return { id, what: 'cycle' };
    if (K.act.includes(code)) return { id, what: 'act' };
    if (code === K.up) return { id, what: 'up' };
    if (code === K.down) return { id, what: 'down' };
    if (code === K.left) return { id, what: 'left' };
    if (code === K.right) return { id, what: 'right' };
  }
  return null;
}
function onKey(code) {
  if (code === 'KeyP' || code === 'Escape') {
    if (ui.menu && code === 'Escape') { ui.closeMenu(game); return; }
    togglePause(); return;
  }
  if (game.phase === 'paused' || game.phase === 'menu' || game.phase === 'over') return;
  const a = playerOf(code);
  if (ui.cardList) {
    if (!a) return;
    if (a.what === 'left' || a.what === 'up') ui.cardMove(-1);
    else if (a.what === 'right' || a.what === 'down') ui.cardMove(1);
    else if (a.what === 'act') ui.pickCard();
    return;
  }
  if (code === 'Space') { if (game.phase === 'dusk') { game.startNight(); } return; }
  if (!a || !game.players[a.id]) return;
  const p = game.players[a.id];
  const menuMine = ui.menu && ui.menu.player === a.id;
  if (menuMine) {
    if (a.what === 'up') ui.menuMove(game, -1);
    else if (a.what === 'down') ui.menuMove(game, 1);
    else if (a.what === 'act') ui.menuConfirm(game);
    else if (a.what === 'cycle') ui.closeMenu(game);
    return;
  }
  if (game.phase !== 'dusk' && game.phase !== 'night') return;
  if (p.down) return;
  if (a.what === 'cycle') {
    const n = BUILD_ORDER.length;
    for (let k = 1; k <= n; k++) { const s = (p.sel + k) % n; if (game.unlocked(BUILD_ORDER[s])) { p.sel = s; break; } }
    SFX.click();
  } else if (a.what === 'act') {
    const [i, j] = ghostCell(p);
    if (i === BX && j === BZ) { if (ui.menu) ui.closeMenu(game); ui.openMenu(game, [i, j], p.id); return; }
    const b = game.bmap[i + j * GW];
    if (b) { if (ui.menu) ui.closeMenu(game); ui.openMenu(game, [i, j], p.id); return; }
    game.place(BUILD_ORDER[p.sel], i, j, p.id);
  }
}
function ghostCell(p) {
  // the tile in front of the player; the beacon counts when you are next to it
  const fx_ = p.fx, fz_ = p.fz;
  let i = ci(p.x + fx_ * 1.7), j = cj(p.z + fz_ * 1.7);
  if (Math.hypot(p.x - cx(BX), p.z - cz(BZ)) < 3.1 && Math.abs(i - BX) <= 1 && Math.abs(j - BZ) <= 1 && (fx_ * (cx(BX) - p.x) + fz_ * (cz(BZ) - p.z)) > 0.5) { i = BX; j = BZ; }
  i = Math.max(1, Math.min(GW - 2, i)); j = Math.max(1, Math.min(GH - 2, j));
  return [i, j];
}

// ------------------------------------------------------------ pointer: hover + tap a tile
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ndc = new THREE.Vector2(), hit = new THREE.Vector3();
let hoverCell = null;
function cellAtScreen(x, y) {
  ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, world.camera);
  if (!ray.ray.intersectPlane(plane, hit)) return null;
  const i = ci(hit.x), j = cj(hit.z);
  if (i < 1 || j < 1 || i > GW - 2 || j > GH - 2) return null;
  // the beacon is big: count clicks on its body
  return [i, j];
}
const canvas = $('c');
canvas.addEventListener('mousemove', ev => { if (isTouch) return; hoverCell = cellAtScreen(ev.clientX, ev.clientY); });
canvas.addEventListener('mouseleave', () => { hoverCell = null; });

// touch sticks: each half of the screen is one player's stick in 2P; tap = open tile menu
const sticks = {}; // pointerId -> {pid, x0,y0,x,y, moved, el, t}
const stickInput = [{ x: 0, z: 0 }, { x: 0, z: 0 }];
canvas.addEventListener('pointerdown', ev => {
  audioInit();
  if (game.phase === 'menu' || game.phase === 'over' || game.phase === 'paused') return;
  if (ui.menu && ev.pointerType === 'mouse') { ui.closeMenu(game); }
  if (ev.pointerType === 'mouse') {
    if (ev.button !== 0) return;
    const c = cellAtScreen(ev.clientX, ev.clientY);
    if (c && (game.phase === 'dusk' || game.phase === 'night')) ui.openMenu(game, c, null);
    return;
  }
  const pid = game.np > 1 && ev.clientX > innerWidth / 2 ? 1 : 0;
  const el = document.createElement('div'); el.className = 'stick p' + (pid + 1); el.innerHTML = '<i></i>';
  el.style.left = ev.clientX + 'px'; el.style.top = ev.clientY + 'px'; el.style.opacity = 0;
  $('sticks').appendChild(el);
  sticks[ev.pointerId] = { pid, x0: ev.clientX, y0: ev.clientY, x: ev.clientX, y: ev.clientY, moved: false, el, t: performance.now() };
  canvas.setPointerCapture(ev.pointerId);
});
canvas.addEventListener('pointermove', ev => {
  const s = sticks[ev.pointerId]; if (!s) return;
  s.x = ev.clientX; s.y = ev.clientY;
  const dx = s.x - s.x0, dy = s.y - s.y0, d = Math.hypot(dx, dy);
  if (d > 12 && !s.moved) { s.moved = true; s.el.style.opacity = 1; if (ui.menu) ui.closeMenu(game); }
  const max = 55, k = Math.min(1, d / max);
  const nx = d ? dx / d * k : 0, ny = d ? dy / d * k : 0;
  s.el.querySelector('i').style.transform = `translate(${nx * max}px,${ny * max}px)`;
  if (s.moved) { stickInput[s.pid].x = nx; stickInput[s.pid].z = ny; }
});
function endStick(ev) {
  const s = sticks[ev.pointerId]; if (!s) return;
  s.el.remove(); delete sticks[ev.pointerId];
  stickInput[s.pid].x = 0; stickInput[s.pid].z = 0;
  if (!s.moved && performance.now() - s.t < 400) {
    if (ui.menu) { ui.closeMenu(game); return; }
    const c = cellAtScreen(s.x0, s.y0);
    if (c && (game.phase === 'dusk' || game.phase === 'night')) ui.openMenu(game, c, game.np > 1 ? s.pid : 0);
  }
}
canvas.addEventListener('pointerup', endStick);
canvas.addEventListener('pointercancel', endStick);
$('menuBox').addEventListener('pointerdown', ev => ev.stopPropagation());

function readInput() {
  const solo = game.np === 1;
  const a = (k) => keys[k] ? 1 : 0;
  const inp = [{ x: 0, z: 0 }, { x: 0, z: 0 }];
  const K1 = KEYS.p1, K2 = KEYS.p2;
  inp[0].x = a(K1.right) - a(K1.left); inp[0].z = a(K1.down) - a(K1.up);
  const p2x = a(K2.right) - a(K2.left), p2z = a(K2.down) - a(K2.up);
  if (solo) { inp[0].x += p2x; inp[0].z += p2z; } else { inp[1].x = p2x; inp[1].z = p2z; }
  // menus freeze the owner's movement keys
  for (let p = 0; p < 2; p++) { if (stickInput[p].x || stickInput[p].z) { inp[p].x = stickInput[p].x; inp[p].z = stickInput[p].z; } }
  return inp;
}

// ------------------------------------------------------------ ghosts (preview of what you will build)
function updateGhosts() {
  const active = game.phase === 'dusk' || game.phase === 'night';
  let rangeShown = false;
  for (const p of game.players || []) {
    const cur = world.cursors[p.id];
    if (!active || p.down || isTouch) { cur.visible = false; if (p.ghost) p.ghost.visible = false; continue; }
    const [i, j] = ghostCell(p);
    cur.visible = true; cur.position.x = cx(i); cur.position.z = cz(j);
    const b = game.bmap[i + j * GW];
    const type = BUILD_ORDER[p.sel];
    const isBeacon = i === BX && j === BZ;
    const ok = !b && !isBeacon && game.buildable(i, j) === true && game.unlocked(type) && game.scrap >= game.price(BUILD[type].cost);
    cur.children[1].material.color.set(b || isBeacon ? '#ffffff' : ok ? (p.id ? '#ffa04f' : '#4fe3ff') : '#ff5a4a');
    cur.scale.setScalar(isBeacon ? 1.6 : 1 + Math.sin(performance.now() / 180) * 0.03);
    // ghost model
    const key = type;
    if (p.ghostKey !== key) {
      if (p.ghost) world.scene.remove(p.ghost);
      const M = buildModel(type, 1);
      const g = new THREE.Group();
      g.add(new THREE.Mesh(M.base, MAT.vcGhost));
      if (M.head) { const h = new THREE.Mesh(M.head, MAT.vcGhost); h.position.y = M.headY; g.add(h); }
      world.scene.add(g); p.ghost = g; p.ghostKey = key;
    }
    p.ghost.visible = !b && !isBeacon && !p.menu;
    p.ghost.position.set(cx(i), 0, cz(j));
    if (!rangeShown && game.phase === 'dusk' && !b && !isBeacon && BUILD[type].range) { world.showRange(cx(i), cz(j), game.range({ type, lv: 1 }), p.id ? '#ffa04f' : '#4fe3ff'); rangeShown = true; }
  }
  // mouse hover
  const hc = world.cursors[2];
  if (active && hoverCell && !isTouch) {
    hc.visible = true; hc.position.x = cx(hoverCell[0]); hc.position.z = cz(hoverCell[1]);
    hc.scale.setScalar(hoverCell[0] === BX && hoverCell[1] === BZ ? 1.6 : 1);
    const b = game.bmap[hoverCell[0] + hoverCell[1] * GW];
    if (b && game.range(b)) { world.showRange(b.x, b.z, game.range(b), '#ffffff'); rangeShown = true; }
  } else hc.visible = false;
  if (ui.menu) {
    const [i, j] = ui.menu.cell; const b = game.bmap[i + j * GW];
    if (b && game.range(b)) { world.showRange(b.x, b.z, game.range(b), '#ffd84a'); rangeShown = true; }
    const mc = world.cursors[2]; mc.visible = true; mc.position.x = cx(i); mc.position.z = cz(j); mc.scale.setScalar(i === BX && j === BZ ? 1.6 : 1);
  }
  if (!rangeShown) world.showRange(0);
}

// ------------------------------------------------------------ menus / buttons
function startGame(n) {
  audioInit();
  $('title').classList.add('hidden'); $('over').classList.add('hidden');
  document.body.classList.toggle('solo', n === 1);
  world.beacon.userData.crystal.visible = true; world.beacon.userData.inner.visible = true;
  ui.shownScrap = null;
  game.newGame(n);
  canvas.focus();
  if (!SAVE.helpSeen) { SAVE.helpSeen = true; writeSave(); }
}
function showTitle() {
  game.clearAll(); game.phase = 'menu';
  musicMode('off');
  $('hud').classList.add('hidden'); $('startBtn').classList.add('hidden'); $('preview').classList.add('hidden'); $('progress').classList.add('hidden');
  $('bossBar').classList.add('hidden'); $('buildBars').innerHTML = ''; $('combo').classList.add('hidden');
  $('over').classList.add('hidden'); $('pause').classList.add('hidden'); $('cardsOv').classList.add('hidden'); ui.cardList = null; ui.closeMenu(game);
  $('title').classList.remove('hidden');
  showBest();
}
let prevPhase = null;
function togglePause() {
  if (game.phase === 'paused') { game.phase = prevPhase; $('pause').classList.add('hidden'); return; }
  if (game.phase === 'menu' || game.phase === 'over') return;
  prevPhase = game.phase; game.phase = 'paused'; $('pause').classList.remove('hidden');
}
function soundLabel() { const t = 'SOUND: ' + (isMuted() ? 'OFF' : 'ON'); $('bSound').textContent = t; $('bSound2').textContent = t; }
function toggleSound() { audioInit(); setMuted(!isMuted()); SAVE.sound = !isMuted(); writeSave(); soundLabel(); }
function qualityLabel() { $('bQuality').textContent = 'GRAPHICS: ' + ['LOW', 'MEDIUM', 'HIGH'][quality]; }
$('b2p').onclick = () => startGame(2);
$('b1p').onclick = () => startGame(1);
$('bHelp').onclick = () => $('help').classList.remove('hidden');
$('bHelpOk').onclick = () => $('help').classList.add('hidden');
$('bSound').onclick = toggleSound; $('bSound2').onclick = toggleSound;
$('bQuality').onclick = () => { quality = (quality + 2) % 3; world.setQuality(quality); try { localStorage.setItem('beacon-hold-q', quality); } catch (e) {} qualityLabel(); };
$('pauseBtn').onclick = () => togglePause();
$('bResume').onclick = () => togglePause();
$('bQuit').onclick = () => { try { BN && BN.gameplayStop(); } catch (e) {} showTitle(); };
$('bAgain').onclick = () => startGame(game.np || 2);
$('bMenu').onclick = () => showTitle();
$('bEndless').onclick = () => { $('over').classList.add('hidden'); game.continueEndless(); };
$('startBtn').onclick = () => { audioInit(); game.startNight(); };
qualityLabel();

// ------------------------------------------------------------ loop
let last = performance.now(), fpsAcc = 0, fpsN = 0, lowT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let rdt = Math.min(0.05, (now - last) / 1000); last = now;
  // auto quality: drop a level if we are slow for a while
  fpsAcc += rdt; fpsN++;
  if (fpsAcc > 2) { const fps = fpsN / fpsAcc; if (fps < 38 && quality > 0 && game.phase !== 'menu') { lowT++; if (lowT >= 2) { quality--; world.setQuality(quality); qualityLabel(); lowT = 0; } } else lowT = 0; fpsAcc = 0; fpsN = 0; }
  const input = readInput();
  game.update(rdt, input);
  if (game.phase !== 'menu') {
    game.sync(rdt);
    updateGhosts();
    if (game.phase !== 'paused') ui.hud(game);
    if (game.phase === 'over' && game.np && game.stats.best > SAVE.best) { SAVE.best = game.stats.best; writeSave(); }
  } else {
    // title screen: let the scene breathe
    game.t += rdt;
    world.setNight(0.35);
  }
  const dt = game.phase === 'paused' ? 0 : rdt * (game.slowmo || 1);
  fx.update(dt, rdt);
  fx.updateTexts(rdt, game.project);
  let focus = null;
  if (game.players && game.players.length && game.phase !== 'menu') { focus = { x: 0, z: 0 }; for (const p of game.players) { focus.x += p.x / game.players.length; focus.z += p.z / game.players.length; } }
  world.render(game.t, fx.shakeAmt, focus);
  if (ui.menu) ui.place(game);
}
addEventListener('resize', () => { world.resize(); checkRotate(); });
function checkRotate() { $('rotate').classList.toggle('hidden', !(isTouch && innerHeight > innerWidth * 1.1)); }
checkRotate();

// title backdrop: a few zombies wander at the edge for atmosphere
function titleScene() {
  game.enemies = []; game.hash = new Map();
}
titleScene();

function boot() {
  loadSave(); setMuted(!SAVE.sound); soundLabel(); showBest();
  game.phase = 'menu';
  requestAnimationFrame(frame);
  if (params.get('autostart')) startGame(+params.get('autostart'));
}
if (BN) {
  BN.ready(() => { boot(); try { BN.loaded(); } catch (e) {} });
  BN.onMute(m => setMuted(!!m));
  BN.onPause(p => { if (p && game.phase !== 'paused' && game.phase !== 'menu' && game.phase !== 'over') togglePause(); });
} else boot();
if (params.get('debug')) window.__bh = { game, ui, world, fx, startGame };
