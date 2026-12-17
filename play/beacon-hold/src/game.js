// Beacon Hold – game rules and simulation
import * as THREE from 'three';
import { CELL, GW, GH, BX, BZ, GATES, START_SCRAP, FINAL_NIGHT, BUILD, BUILD_ORDER, UNLOCK, ENEMY, BOSS_AT, WEAPON, WEAPON_ORDER, WEAPON_MK, PERKS } from './data.js';
import { cx, cz, ci, cj, isGate, isBorder } from './world.js';
import { MAT, G, glow, mesh, buildModel, playerParts, gearGeo, gunGeo } from './art.js';
import { dressEnemy } from './rig.js';
import { SFX, musicMode } from './audio.js';

const INF = 1e9;
const idx = (i, j) => i + j * GW;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
const PCOL = [['#2fa8d8', '#1f6f9a'], ['#ff8a3d', '#b4521f']];
const BEACON_R = 1.7;

export class Game {
  constructor(world, fx, rig, ui) {
    this.w = world; this.fx = fx; this.rig = rig; this.ui = ui;
    this.scene = world.scene;
    this.dist = new Float32Array(GW * GH);
    this.bmap = new Array(GW * GH).fill(null);
    // pooled renderers
    this.bulletMesh = new THREE.InstancedMesh(G.box, new THREE.MeshBasicMaterial({ toneMapped: false }), 500);
    this.lobMesh = new THREE.InstancedMesh(G.ico, new THREE.MeshLambertMaterial({ flatShading: true }), 120);
    this.gearMesh = new THREE.InstancedMesh(gearGeo(), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: '#4a3000' }), 600);
    for (const m of [this.bulletMesh, this.lobMesh, this.gearMesh]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; this.scene.add(m); }
    this.bulletMesh.setColorAt(0, new THREE.Color()); this.lobMesh.setColorAt(0, new THREE.Color());
    this.gearMesh.castShadow = true; this.lobMesh.castShadow = true;
    this.frostDiscs = [];
    this.t = 0;
    this.phase = 'menu';
  }

  // ------------------------------------------------------------ setup
  newGame(nPlayers) {
    this.clearAll();
    this.np = nPlayers;
    this.night = 1; this.scrap = START_SCRAP; this.perks = {};
    this.beacon = { hp: 1000, max: 1000, hitT: 0, novaT: 4, laserT: 1 };
    this.stats = { kills: 0, built: 0, scrap: 0, bosses: 0, best: 0 };
    this.combo = 0; this.comboT = 0; this.slowmo = 1; this.slowT = 0;
    this.players = [];
    for (let p = 0; p < nPlayers; p++) this.players.push(this.makePlayer(p));
    this.computeFlow();
    this.endless = false;
    this.startDusk(true);
  }
  clearAll() {
    for (const b of this.buildings || []) this.scene.remove(b.g);
    for (const p of this.players || []) { this.scene.remove(p.g); if (p.ghost) this.scene.remove(p.ghost); }
    for (const d of this.frostDiscs) this.scene.remove(d);
    this.frostDiscs = [];
    this.buildings = []; this.bmap.fill(null);
    this.enemies = []; this.bullets = []; this.lobs = []; this.gears = []; this.fires = [];
    this.spawnQ = []; this.boss = null;
    this.fx.clear();
    for (const c of this.w.cursors) c.visible = false;
    for (const k in this.w.arrows) this.w.arrows[k].visible = false;
    this.w.showRange(0);
  }
  makePlayer(id) {
    const [c1, c2] = PCOL[id];
    const parts = playerParts(c1, c2);
    const g = new THREE.Group();
    const torso = mesh(parts.torso), head = mesh(parts.head);
    const armL = mesh(parts.arm), armR = mesh(parts.arm), legL = mesh(parts.leg), legR = mesh(parts.leg);
    const gun = new THREE.Group(); const gunMesh = mesh(gearGeo()); gun.add(gunMesh);
    torso.position.y = 0.78; head.position.y = 1.1;
    armL.position.set(-0.42, 1.0, 0); armR.position.set(0.42, 1.0, 0);
    legL.position.set(-0.15, 0.46, 0); legR.position.set(0.15, 0.46, 0);
    gun.position.set(0.42, 0.72, 0.3);
    const body = new THREE.Group(); body.add(torso, head, armL, armR, legL, legR, gun);
    g.add(body);
    // ring under feet
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c1, transparent: true, opacity: 0.8, toneMapped: false, depthWrite: false }));
    ring.position.y = 0.04; g.add(ring);
    const x = cx(BX) + (id === 0 ? -2.6 : 2.6), z = cz(BZ) + 2.6;
    g.position.set(x, 0, z);
    g.scale.setScalar(1.35);
    this.scene.add(g);
    const p = { id, g, body, torso, head, armL, armR, legL, legR, gun, gunMesh, ring, x, z, vx: 0, vz: 0, fx: 0, fz: 1, rot: 0, hp: 100, max: 100, weapon: 'pistol', mk: 0, owned: { pistol: true }, cd: 0, down: false, downT: 0, revive: 0, sel: 0, anim: 0, hurtT: 0, ix: 0, iz: 0, menu: false, ghostKey: '', recoil: 0, kills: 0, aimT: 0 };
    this.setGun(p);
    return p;
  }
  setGun(p) { p.gunMesh.geometry = gunGeo(p.weapon); }

  // ------------------------------------------------------------ helpers
  perk(id) { return this.perks[id] || 0; }
  costMul() { return Math.pow(0.88, this.perk('cheap')); }
  price(n) { return Math.max(1, Math.round(n * this.costMul())); }
  terrainBlocked(i, j) { if (i < 0 || j < 0 || i >= GW || j >= GH) return false; return isBorder(i, j) && !isGate(i, j); }
  buildable(i, j) {
    if (i < 1 || j < 1 || i > GW - 2 || j > GH - 2) return false;
    if (i === BX && j === BZ) return false;
    if (this.bmap[idx(i, j)]) return false;
    // keep the beacon reachable for the players: not on a cell with a player standing on it
    for (const e of this.enemies) if (Math.abs(e.x - cx(i)) < CELL * 0.5 && Math.abs(e.z - cz(j)) < CELL * 0.5) return 'enemy';
    return true;
  }
  solidAt(i, j) {
    if (i < 0 || j < 0 || i >= GW || j >= GH) return false;
    if (this.terrainBlocked(i, j)) return true;
    const b = this.bmap[idx(i, j)];
    return !!(b && BUILD[b.type].solid);
  }
  unlocked(type) { return this.night >= UNLOCK[type]; }

  // ------------------------------------------------------------ flow field (Dijkstra toward the beacon)
  computeFlow() {
    const d = this.dist; d.fill(INF);
    const heap = [];
    const push = (k, v) => { heap.push([v, k]); let i = heap.length - 1; while (i > 0) { const pa = (i - 1) >> 1; if (heap[pa][0] <= heap[i][0]) break; [heap[pa], heap[i]] = [heap[i], heap[pa]]; i = pa; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    d[idx(BX, BZ)] = 0; push(idx(BX, BZ), 0);
    while (heap.length) {
      const [v, k] = pop();
      if (v > d[k]) continue;
      const i = k % GW, j = (k / GW) | 0;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue;
        if (this.terrainBlocked(ni, nj)) continue;
        if (di && dj && (this.solidAt(i + di, j) || this.solidAt(i, j + dj))) continue;
        const b = this.bmap[idx(ni, nj)];
        let c = di && dj ? 1.414 : 1;
        if (b && BUILD[b.type].solid) c += 2 + b.hp / 22;
        const nv = v + c;
        if (nv < d[idx(ni, nj)]) { d[idx(ni, nj)] = nv; push(idx(ni, nj), nv); }
      }
    }
  }

  // ------------------------------------------------------------ waves
  planNight(n) {
    const boss = BOSS_AT[n] || (n > FINAL_NIGHT && n % 5 === 0 ? ['gravemaw', 'broodmother', 'colossus'][(n / 5) % 3] : null);
    let sides = n === 1 ? 1 : n <= 4 ? 2 : n <= 9 ? (Math.random() < 0.5 ? 2 : 3) : n <= 13 ? 3 : 4;
    if (n === 2) sides = 1;
    const keys = Object.keys(GATES).sort(() => Math.random() - 0.5).slice(0, sides);
    let budget = Math.round(8 + n * 6 + n * n * 1.0);
    if (boss) budget = Math.round(budget * 0.6);
    const pool = Object.keys(ENEMY).filter(k => !ENEMY[k].boss && ENEMY[k].from <= n);
    const W = { shambler: 5, runner: 3, spitter: 1.8, brute: 1.2, bloater: 1.4, bat: 1.8, ironclad: 1.2, burrower: 1.1 };
    const groups = {}; for (const k of keys) groups[k] = {};
    const inside = {};
    // guarantee newly unlocked types show up
    const fresh = pool.filter(k => ENEMY[k].from === n);
    const add = (type, side) => { const tgt = type === 'burrower' ? inside : groups[side]; tgt[type] = (tgt[type] || 0) + 1; budget -= ENEMY[type].cost; };
    for (const f of fresh) add(f, keys[0]), add(f, keys[keys.length - 1]);
    let guard = 0;
    while (budget > 0 && guard++ < 500) {
      const opts = pool.filter(k => ENEMY[k].cost <= budget);
      if (!opts.length) break;
      let tot = 0; for (const o of opts) tot += W[o] || 1;
      let r = Math.random() * tot, pick = opts[0];
      for (const o of opts) { r -= W[o] || 1; if (r <= 0) { pick = o; break; } }
      add(pick, keys[(Math.random() * keys.length) | 0]);
    }
    return { n, keys, groups, inside, boss, bossSide: keys[0], fresh };
  }
  startDusk(first) {
    this.phase = 'dusk';
    this.plan = this.planNight(this.night);
    for (const k in this.w.arrows) this.w.arrows[k].visible = this.plan.keys.includes(k);
    for (const b of this.buildings) b.fresh = b.fresh || false;
    musicMode('dusk');
    this.ui.preview(this.plan, this);
    this.ui.phase('dusk', this);
    const newB = BUILD_ORDER.filter(k => UNLOCK[k] === this.night && this.night > 1);
    if (newB.length) setTimeout(() => this.ui.toast('New building: ' + newB.map(k => BUILD[k].name).join(', '), 'good'), first ? 0 : 900);
    this.ui.banner(first ? 'BUILD YOUR DEFENCE' : 'DUSK · NIGHT ' + this.night, first ? 'Zombies come from the red arrows' : 'Build, upgrade, then start the night', 'dusk');
  }
  startNight() {
    if (this.phase !== 'dusk') return;
    this.phase = 'night';
    this.nightT = 0;
    for (const b of this.buildings) b.fresh = false;
    for (const p of this.players) p.menu = false;
    this.ui.closeMenu();
    const plan = this.plan;
    const mul = 1 + (this.night - 1) * 0.15 + Math.max(0, this.night - 5) * 0.2 + Math.max(0, this.night - 9) * 0.2 + Math.max(0, this.night - FINAL_NIGHT) * 0.15;
    this.hpMul = mul;
    // schedule spawns: each side drips its group over time
    const q = [];
    const dur = 16 + this.night * 1.8;
    this.nightDur = dur;
    for (const k of plan.keys) {
      const list = [];
      for (const t in plan.groups[k]) for (let c = 0; c < plan.groups[k][t]; c++) list.push(t);
      list.sort(() => Math.random() - 0.5);
      // tough ones later
      list.sort((a, b) => ENEMY[a].cost - ENEMY[b].cost + (Math.random() - 0.5) * 3);
      list.forEach((t, n) => {
        const burst = Math.floor(n / 4);
        q.push({ t: 1.5 + (n / Math.max(1, list.length)) * dur + (n % 4) * 0.35 + burst * 0.1, type: t, side: k });
      });
    }
    let n = 0;
    for (const t in plan.inside) for (let c = 0; c < plan.inside[t]; c++) q.push({ t: 6 + (n++ / 3) * dur * 0.5 + Math.random() * 3, type: t, side: 'in' });
    if (plan.boss) q.push({ t: dur * 0.35, type: plan.boss, side: plan.bossSide });
    q.sort((a, b) => a.t - b.t);
    this.spawnQ = q; this.spawnTotal = q.length;
    SFX.horn();
    musicMode(plan.boss ? 'boss' : 'night');
    this.ui.phase('night', this);
    this.ui.banner('NIGHT ' + this.night, plan.boss ? 'A boss is coming' : this.night === FINAL_NIGHT ? 'The final night' : 'Protect the beacon', 'night');
    try { if (window.BN) { BN.levelStart(this.night); BN.gameplayStart(); } } catch (e) {}
  }
  spawn(type, side) {
    const E = ENEMY[type];
    const e = { type, hp: 0, max: 0, x: 0, z: 0, y: 0, rot: 0, vx: 0, vz: 0, r: E.r, cd: 0, atkCd: 0.5, atkAnim: 0, flash: 0, slowT: 0, slowAmt: 0, frozen: 0, stun: 0, burn: 0, shatter: 0, dead: false, boss: !!E.boss, fly: !!E.fly, abilityT: 3, rise: null, spit: null, scaleMul: 1 };
    const hm = this.hpMul || 1;
    e.max = e.hp = Math.round(E.hp * (E.boss ? (1 + (this.night - 5) * 0.08) : hm));
    if (side === 'in') {
      // burrow up somewhere inside the base
      let tries = 0, i, j;
      do { i = 2 + ((Math.random() * (GW - 4)) | 0); j = 2 + ((Math.random() * (GH - 4)) | 0); tries++; }
      while (tries < 60 && (this.bmap[idx(i, j)] || Math.hypot(i - BX, j - BZ) < 4.5));
      e.x = cx(i) + rnd(-0.4, 0.4); e.z = cz(j) + rnd(-0.4, 0.4); e.rise = -1.6;
      this.fx.chunks(e.x, 0.2, e.z, 10, ['#5a4632', '#6b5640', '#3f3123'], 4, 0.25, 1);
      this.fx.puff(e.x, 0.3, e.z, 5, '#6b5640');
    } else {
      const g = GATES[side], c = g.cells[(Math.random() * g.cells.length) | 0];
      const out = rnd(2.5, 5);
      e.x = cx(c[0]) + g.dx * out + (g.dz ? rnd(-1.6, 1.6) : 0);
      e.z = cz(c[1]) + g.dz * out + (g.dx ? rnd(-1.6, 1.6) : 0);
      e.gate = c; e.gdx = g.dx; e.gdz = g.dz;
    }
    if (e.fly) e.y = 1.6;
    e.rot = Math.atan2(-e.x, -e.z);
    dressEnemy(e);
    this.enemies.push(e);
    if (e.boss) {
      this.boss = e; SFX.bossRoar(); this.fx.shake(1);
      this.ui.banner(ENEMY[type].name.toUpperCase(), ENEMY[type].desc, 'boss');
      this.ui.bossBar(e, ENEMY[type].name);
    }
    if (Math.random() < 0.15) SFX.groan();
    return e;
  }

  // ------------------------------------------------------------ building
  place(type, i, j, who) {
    if (!this.unlocked(type)) { this.ui.toast(BUILD[type].name + ' unlocks on night ' + UNLOCK[type], 'bad'); SFX.deny(); return false; }
    const ok = this.buildable(i, j);
    if (ok !== true) { this.ui.toast(ok === 'player' ? 'Step off the tile first' : ok === 'enemy' ? 'A zombie is in the way' : 'Cannot build here', 'bad'); SFX.deny(); return false; }
    const cost = this.price(BUILD[type].cost);
    if (this.scrap < cost) { this.ui.toast('Need ' + cost + ' scrap', 'bad'); SFX.deny(); this.ui.shakeScrap(); return false; }
    this.scrap -= cost;
    const lv = (this.perk('twin') && type !== 'wall' && type !== 'spikes') ? 2 : 1;
    const b = { type, i, j, x: cx(i), z: cz(j), lv, branch: null, hp: 0, max: 0, cd: rnd(0, 0.5), aim: Math.PI, invested: cost, fresh: this.phase === 'dusk', anim: 0, hitT: 0, tick: 0, g: new THREE.Group() };
    this.bmap[idx(i, j)] = b; this.buildings.push(b);
    this.refreshBuilding(b, true);
    b.hp = b.max;
    this.computeFlow(); this.computeBuffs();
    this.stats.built++;
    SFX.thud();
    this.fx.text(b.x, 1.5, b.z, '-' + cost, 'cost');
    return true;
  }
  refreshBuilding(b, fresh) {
    const D = BUILD[b.type];
    const lvi = Math.min(b.lv, 3) - 1;
    let max = D.hp[lvi];
    if (b.type === 'wall') { max *= 1 + this.perk('wallhp') * 0.3; if (b.branch === 'B') max *= 2; }
    else if (b.lv === 4) max *= 1.3;
    const ratio = b.max ? b.hp / b.max : 1;
    b.max = Math.round(max); b.hp = fresh ? b.max : Math.max(1, Math.round(b.max * ratio));
    // model
    while (b.g.children.length) b.g.remove(b.g.children[0]);
    const M = buildModel(b.type, Math.min(b.lv, 3), b.branch);
    b.base = mesh(M.base); b.g.add(b.base);
    b.head = null; b.glow = null;
    if (M.head) { b.head = mesh(M.head); b.head.position.y = M.headY; b.head.rotation.y = b.aim; b.g.add(b.head); }
    if (M.glowY) {
      b.glow = new THREE.Mesh(b.type === 'tesla' ? G.sph : G.oct, glow(M.glowCol));
      b.glow.position.y = M.glowY; b.glow.scale.setScalar(b.type === 'tesla' ? 0.5 : 0.42); b.g.add(b.glow);
    }
    if (b.type === 'frost') {
      if (!b.disc) {
        b.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7fd8ff', transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false }));
        b.disc.position.set(b.x, 0.045, b.z); this.scene.add(b.disc); this.frostDiscs.push(b.disc);
      }
      b.disc.scale.setScalar(this.range(b));
    }
    b.g.position.set(b.x, 0, b.z);
    if (fresh) { b.anim = 1; this.scene.add(b.g); }
  }
  range(b) {
    const D = BUILD[b.type]; if (!D.range) return 0;
    let r = D.range[Math.min(b.lv, 3) - 1];
    if (b.type === 'bolt' && b.branch === 'B') r += 4;
    if (b.type !== 'workshop' && b.type !== 'frost') r *= 1 + this.perk('trange') * 0.12;
    return r;
  }
  upgradeCost(b) {
    const D = BUILD[b.type];
    if (b.lv < 3) return this.price(D.up[b.lv - 1]);
    return null;
  }
  upgrade(b, branch) {
    const D = BUILD[b.type];
    let cost;
    if (b.lv < 3) cost = this.price(D.up[b.lv - 1]);
    else if (b.lv === 3 && branch) cost = this.price(D.branch[branch].cost);
    else return false;
    if (this.scrap < cost) { this.ui.toast('Need ' + cost + ' scrap', 'bad'); SFX.deny(); this.ui.shakeScrap(); return false; }
    this.scrap -= cost; b.invested += cost;
    b.lv++; if (branch) b.branch = branch;
    this.refreshBuilding(b);
    b.hp = Math.min(b.max, b.hp + b.max * 0.5);
    b.anim = 0.5;
    SFX.upgrade();
    this.fx.burst(b.x, 1.2, b.z, 30, ['#ffd84a', '#fff3b0', '#ffffff'], 6, 0.14, 0.8, { up: 6 });
    this.fx.ring(b.x, b.z, '#ffd84a', 2.4, 0.5);
    this.fx.text(b.x, 2.2, b.z, b.lv === 4 ? D.branch[b.branch].name.toUpperCase() + '!' : 'LEVEL ' + b.lv + '!', 'lvl', 1.3);
    this.computeFlow(); this.computeBuffs();
    return true;
  }
  repairCost(b) { const m = b.max - b.hp; return m < 1 ? 0 : this.price(Math.ceil(m * 0.12)); }
  repair(b) {
    const c = this.repairCost(b);
    if (c <= 0) return;
    if (this.scrap < c) { this.ui.toast('Need ' + c + ' scrap', 'bad'); SFX.deny(); return; }
    this.scrap -= c; b.hp = b.max; b.invested += Math.round(c * 0.5);
    SFX.buy(); this.fx.burst(b.x, 1, b.z, 14, ['#7dff9b', '#ffffff'], 4, 0.12, 0.6);
    this.computeFlow();
  }
  sellValue(b) { return b.fresh ? b.invested : Math.floor(b.invested * 0.6); }
  sell(b) {
    const v = this.sellValue(b);
    this.scrap += v;
    this.removeBuilding(b);
    this.fx.text(b.x, 1.5, b.z, '+' + v, 'scrap');
    SFX.wood(); this.fx.puff(b.x, 0.5, b.z, 6);
  }
  removeBuilding(b) {
    this.scene.remove(b.g);
    if (b.disc) { this.scene.remove(b.disc); this.frostDiscs = this.frostDiscs.filter(d => d !== b.disc); }
    this.bmap[idx(b.i, b.j)] = null;
    this.buildings = this.buildings.filter(x => x !== b);
    this.computeFlow(); this.computeBuffs();
  }
  destroyBuilding(b) {
    const cols = b.type === 'wall' ? (b.lv === 1 ? ['#7a5638', '#8a6340', '#5b3f29'] : b.lv === 2 ? ['#878d9b', '#7a8090', '#9197a6'] : ['#4a5262', '#ffc53d', '#2f3541']) : ['#5d6575', '#3b4250', '#8a6a48', '#d8a23a'];
    this.fx.chunks(b.x, 1, b.z, 22, cols, 6, 0.32, 1.6);
    this.fx.puff(b.x, 0.6, b.z, 8, '#5a5f6b', 0.9, 1.1);
    this.fx.shake(0.45); SFX.boom(0.7);
    this.ui.toast(BUILD[b.type].name + ' destroyed!', 'bad');
    this.removeBuilding(b);
  }
  computeBuffs() {
    for (const b of this.buildings) b.oc = 1;
    for (const w of this.buildings) if (w.type === 'workshop' && w.branch === 'B') {
      const r = this.range(w);
      for (const b of this.buildings) if (b !== w && dist2(b.x, b.z, w.x, w.z) <= r * r) b.oc = 1.25;
    }
  }

  // ------------------------------------------------------------ weapons
  buyWeapon(p, w) {
    if (p.owned[w]) { p.weapon = w; this.setGun(p); SFX.click(); return true; }
    const c = this.price(WEAPON[w].cost);
    if (this.scrap < c) { this.ui.toast('Need ' + c + ' scrap', 'bad'); SFX.deny(); this.ui.shakeScrap(); return false; }
    this.scrap -= c; p.owned[w] = true; p.weapon = w; this.setGun(p);
    SFX.upgrade(); this.fx.burst(p.x, 1.2, p.z, 24, ['#ffd84a', '#ffffff'], 5, 0.12, 0.7, { up: 5 });
    this.fx.text(p.x, 2.2, p.z, WEAPON[w].name.toUpperCase() + '!', 'lvl', 1.3);
    return true;
  }
  buyMk(p) {
    if (p.mk >= 2) return false;
    const c = this.price(WEAPON_MK[p.mk + 1]);
    if (this.scrap < c) { this.ui.toast('Need ' + c + ' scrap', 'bad'); SFX.deny(); return false; }
    this.scrap -= c; p.mk++;
    SFX.upgrade(); this.fx.burst(p.x, 1.2, p.z, 24, ['#4fe3ff', '#ffffff'], 5, 0.12, 0.7, { up: 5 });
    this.fx.text(p.x, 2.2, p.z, 'GUNS MK ' + ['I', 'II', 'III'][p.mk] + '!', 'lvl', 1.3);
    return true;
  }
  repairBeaconCost() { const m = this.beacon.max - this.beacon.hp; return m < 1 ? 0 : this.price(Math.ceil(m * 0.15)); }
  repairBeacon() {
    const c = this.repairBeaconCost(); if (c <= 0) return;
    if (this.scrap < c) { this.ui.toast('Need ' + c + ' scrap', 'bad'); SFX.deny(); return; }
    this.scrap -= c; this.beacon.hp = this.beacon.max; SFX.upgrade();
    this.fx.ring(0, 0, '#7ff6ff', 4, 0.6);
  }

  // ------------------------------------------------------------ combat
  damageEnemy(e, dmg, o = {}) {
    if (e.dead || (e.rise != null && e.rise < -0.2)) return;
    let d = dmg;
    let crit = false;
    if (o.player || o.turret) {
      if (this.perk('crit') && Math.random() < 0.15 * this.perk('crit')) { d *= 3; crit = true; }
    }
    if (o.turret) d *= 1 + this.perk('tdmg') * 0.15;
    if (o.player) d *= (1 + this.perk('pdmg') * 0.2) * (1 + (o.mk || 0) * 0.3);
    const armor = ENEMY[e.type].armor;
    if (armor) d = Math.max(1, d - (o.ap ? armor * 0.3 : armor));
    if (e.shatter > 0) d *= 1.4;
    e.hp -= d; e.flash = 0.07;
    if (o.knock && !e.boss) { const k = o.knock / (ENEMY[e.type].r * 2); e.vx += (o.kx || 0) * k; e.vz += (o.kz || 0) * k; }
    if (o.burn || (o.player && this.perk('burn'))) e.burn = Math.max(e.burn, 2.5);
    if (o.stun && !e.boss) e.stun = Math.max(e.stun, o.stun);
    if (o.showNum !== false && (crit || d >= 30 || (o.player && d >= 6))) this.fx.text(e.x + rnd(-0.3, 0.3), 1.6 * (e.look.s || 1) + (e.y || 0), e.z, '' + Math.round(d), crit ? 'crit' : d >= 40 ? 'big' : 'dmg', crit ? 0.9 : 0.6);
    if (e.hp <= 0) this.kill(e, o);
  }
  kill(e, o) {
    if (e.dead) return;
    e.dead = true;
    const E = ENEMY[e.type];
    this.stats.kills++;
    if (o && o.pid != null && this.players[o.pid]) this.players[o.pid].kills++;
    const s = e.look.s;
    const cols = ['#' + e.cSkin.getHexString(), '#' + e.cShirt.getHexString(), '#' + e.cPants.getHexString(), '#3f6a2a'];
    this.fx.chunks(e.x, 0.8 * s + (e.y || 0), e.z, e.boss ? 40 : 7 + Math.round(s * 3), cols, 5 * Math.sqrt(s), 0.2 * Math.sqrt(s), 1.6);
    this.fx.burst(e.x, 0.7 * s + (e.y || 0), e.z, e.boss ? 40 : 8, ['#8bd14a', '#5a9a2a', '#b6ff6a'], 4, 0.12, 0.5);
    SFX.squish();
    if (e.type === 'bloater' || e.type === 'broodmother') this.explode(e.x, e.z, e.type === 'bloater' ? 2.8 : 4, 40, { zombies: 45, color: '#b6ff6a' });
    if (e.boss) {
      this.fx.shake(1.3); SFX.boom(2); this.slowT = 1.2; this.stats.bosses++;
      this.fx.ring(e.x, e.z, '#ffd84a', 8, 0.9);
      this.ui.banner(E.name.toUpperCase() + ' DEFEATED!', '+' + E.scrap + ' scrap', 'win');
      this.ui.bossBar(null);
      if (this.boss === e) this.boss = null;
      try { if (window.BN) BN.happyTime(); } catch (err) {}
    } else if (e.type === 'brute' || e.type === 'ironclad') this.fx.shake(0.25);
    // combo
    this.combo++; this.comboT = 1.6;
    if (this.combo >= 5) this.ui.combo(this.combo);
    // scrap drop
    let v = Math.round(E.scrap * (1 + this.perk('scrap') * 0.2) + (this.combo >= 10 ? 1 : 0));
    const n = e.boss ? 24 : Math.min(5, Math.max(1, Math.ceil(v / 3)));
    for (let k = 0; k < n; k++) {
      const share = Math.floor(v / (n - k)); v -= share;
      if (share <= 0) continue;
      const a = Math.random() * 6.28, sp = rnd(1.5, 3.5) * (e.boss ? 2 : 1);
      this.gears.push({ x: e.x, z: e.z, y: 0.8 + (e.y || 0), vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: rnd(4, 7), v: share, t: 0, spin: Math.random() * 6 });
    }
  }
  explode(x, z, r, dmg, o = {}) {
    this.fx.burst(x, 0.6, z, 34, o.color ? [o.color, '#ffffff', '#fff3a0'] : ['#ffb347', '#ff6a2a', '#fff3a0'], 8, 0.2, 0.6, { up: 4 });
    this.fx.puff(x, 0.5, z, 7, o.color ? '#6f8a3a' : '#55505a', 1.1, 1);
    this.fx.ring(x, z, o.color || '#ffb347', r, 0.35, 0.1, true);
    this.fx.ring(x, z, '#ffffff', r * 1.1, 0.3);
    this.fx.flash(x, z, o.color || '#ff9a3a', 60, 0.18);
    this.fx.shake(Math.min(0.8, 0.25 + r * 0.08));
    SFX.boom(r > 3 ? 1.3 : 1);
    const r2 = r * r;
    // hurts buildings, beacon and players (enemy explosions only)
    if (o.zombies != null) {
      for (const b of this.buildings.slice()) if (dist2(b.x, b.z, x, z) < (r + 0.8) * (r + 0.8)) this.hurtBuilding(b, dmg);
      if (dist2(0, 0, x, z) < (r + BEACON_R) * (r + BEACON_R)) this.hurtBeacon(dmg * 0.8);
      for (const p of this.players) if (!p.down && dist2(p.x, p.z, x, z) < r2) this.hurtPlayer(p, dmg * 0.6);
      for (const e of this.enemies) if (!e.dead && dist2(e.x, e.z, x, z) < r2) this.damageEnemy(e, o.zombies, { showNum: true });
    } else {
      for (const e of this.enemies) if (!e.dead && dist2(e.x, e.z, x, z) < (r + e.r) * (r + e.r)) {
        const dd = Math.sqrt(dist2(e.x, e.z, x, z)) || 1;
        this.damageEnemy(e, dmg, Object.assign({ ap: true, knock: 3, kx: (e.x - x) / dd, kz: (e.z - z) / dd }, o.src || {}));
      }
    }
  }
  hurtBuilding(b, d) {
    if (!this.bmap[idx(b.i, b.j)] || b.hp <= 0) return;
    b.hp -= d; b.hitT = 0.15;
    if (Math.random() < 0.5) SFX.wood();
    this.fx.chunks(b.x + rnd(-0.6, 0.6), 1, b.z + rnd(-0.6, 0.6), 2, b.type === 'wall' && b.lv === 1 ? ['#7a5638', '#5b3f29'] : ['#7c8393', '#5b6170'], 3, 0.15, 0.7);
    if (b.hp <= 0) this.destroyBuilding(b);
    else if (b.type === 'wall' || BUILD[b.type].solid) { b.dirty = (b.dirty || 0) + d; if (b.dirty > 40) { b.dirty = 0; this.computeFlow(); } }
  }
  hurtBeacon(d) {
    if (this.phase !== 'night') return;
    this.beacon.hp -= d; this.beacon.hitT = 0.25;
    SFX.beaconHit(); this.fx.shake(0.18);
    this.fx.burst(rnd(-0.6, 0.6), 2.4, rnd(-0.6, 0.6), 5, ['#7ff6ff', '#ffffff'], 3, 0.12, 0.5);
    this.ui.beaconHit();
    if (this.beacon.hp <= 0) { this.beacon.hp = 0; this.gameOver(); }
  }
  hurtPlayer(p, d) {
    if (p.down || p.hurtT > 0.25) return;
    p.hp -= d; p.hurtT = 0.4;
    SFX.hurt(); this.ui.hurt(p.id);
    this.fx.burst(p.x, 1, p.z, 6, ['#ff4a4a', '#ff9a9a'], 3, 0.12, 0.4);
    if (p.hp <= 0) {
      p.hp = 0; p.down = true; p.downT = this.np > 1 ? 12 : 6; p.revive = 0;
      this.fx.shake(0.5); this.ui.toast((this.np > 1 ? 'Player ' + (p.id + 1) : 'You') + ' went down!' + (this.np > 1 ? ' Stand next to them to revive' : ''), 'bad');
    }
  }

  // ------------------------------------------------------------ main update
  update(dt, input) {
    if (this.phase === 'menu' || this.phase === 'over' || this.phase === 'paused') return;
    // slow motion
    if (this.slowT > 0) { this.slowT -= dt; this.slowmo = 0.3; } else this.slowmo = Math.min(1, this.slowmo + dt * 2);
    dt *= this.slowmo;
    this.t += dt;
    const night = this.phase === 'night';
    this.w.setNight(clamp(this.w.night + (night ? dt * 0.8 : -dt * 0.6), 0, 1));
    // spawns
    if (night) {
      this.nightT += dt;
      while (this.spawnQ.length && this.spawnQ[0].t <= this.nightT) { const s = this.spawnQ.shift(); this.spawn(s.type, s.side); }
      if (!this.spawnQ.length && this.enemies.length === 0) this.endNight();
      if (Math.random() < dt * 0.35 && this.enemies.length) SFX.groan();
    }
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) { if (this.combo >= 5) this.ui.combo(0, this.combo); this.combo = 0; } }
    this.buildHash();
    this.updatePlayers(dt, input);
    this.updateEnemies(dt);
    this.updateBuildings(dt);
    this.updateBullets(dt);
    this.updateLobs(dt);
    this.updateGears(dt);
    this.updateFires(dt);
    this.updateBeacon(dt);
    if (this.phase === 'dawn') this.updateDawn(dt);
    this.enemies = this.enemies.filter(e => !e.dead);
  }
  buildHash() {
    const h = this.hash = new Map();
    for (const e of this.enemies) {
      if (e.dead) continue;
      const k = (Math.floor(e.x / 2) + 64) * 256 + (Math.floor(e.z / 2) + 64);
      let a = h.get(k); if (!a) h.set(k, a = []); a.push(e);
    }
  }
  near(x, z, r, cb) {
    const x0 = Math.floor((x - r) / 2), x1 = Math.floor((x + r) / 2), z0 = Math.floor((z - r) / 2), z1 = Math.floor((z + r) / 2);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) {
      const a = this.hash.get((i + 64) * 256 + (j + 64)); if (!a) continue;
      for (const e of a) if (!e.dead) cb(e);
    }
  }
  // push a circle out of solid cells and the beacon
  collide(o, r, isEnemy) {
    const i0 = ci(o.x), j0 = cj(o.z);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const i = i0 + di, j = j0 + dj;
      if (!this.solidAt(i, j)) continue;
      if (isEnemy && o.fly) continue;
      const bx = cx(i), bz = cz(j), h = CELL / 2;
      const nx = clamp(o.x, bx - h, bx + h), nz = clamp(o.z, bz - h, bz + h);
      const dx = o.x - nx, dz = o.z - nz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-6) { const d = Math.sqrt(d2), p = (r - d); o.x += dx / d * p; o.z += dz / d * p; }
        else { // inside: push to nearest edge
          const ex = o.x - bx, ez = o.z - bz;
          if (Math.abs(ex) > Math.abs(ez)) o.x = bx + Math.sign(ex || 1) * (h + r); else o.z = bz + Math.sign(ez || 1) * (h + r);
        }
      }
    }
    if (!o.fly) {
      const d = Math.hypot(o.x, o.z), m = BEACON_R + r * 0.6;
      if (d < m && d > 0.001) { o.x *= m / d; o.z *= m / d; }
    }
  }

  // ------------------------------------------------------------ players
  updatePlayers(dt, input) {
    const speedMul = 1 + this.perk('speed') * 0.12;
    for (const p of this.players) {
      const inp = input[p.id] || { x: 0, z: 0 };
      p.hurtT = Math.max(0, p.hurtT - dt);
      if (p.down) {
        p.downT -= dt;
        // revive by a teammate
        const mate = this.players.find(q => q !== p && !q.down && dist2(q.x, q.z, p.x, p.z) < 2.2 * 2.2);
        if (mate) { p.revive += dt; if (p.revive > 1.6) this.revivePlayer(p); }
        else p.revive = Math.max(0, p.revive - dt);
        if (p.downT <= 0 && (this.np === 1 || this.players.every(q => q.down) || p.downT < -6)) this.revivePlayer(p, true);
        p.g.rotation.x = -Math.PI / 2 * 0.9; p.g.position.y = 0.35;
        continue;
      }
      p.g.rotation.x = 0; p.g.position.y = 0;
      let ix = p.menu ? 0 : inp.x, iz = p.menu ? 0 : inp.z;
      const m = Math.hypot(ix, iz); if (m > 1) { ix /= m; iz /= m; }
      const sp = 6.4 * speedMul;
      p.vx += (ix * sp - p.vx) * Math.min(1, dt * 14);
      p.vz += (iz * sp - p.vz) * Math.min(1, dt * 14);
      p.x += p.vx * dt; p.z += p.vz * dt;
      p.x = clamp(p.x, cx(1) - 0.9, cx(GW - 2) + 0.9); p.z = clamp(p.z, cz(1) - 0.9, cz(GH - 2) + 0.9);
      this.collide(p, 0.42, false);
      const moving = m > 0.15;
      if (moving) { p.fx = ix / (m || 1); p.fz = iz / (m || 1); if (m > 1) { p.fx = ix; p.fz = iz; } }
      // weapon
      const W = WEAPON[p.weapon];
      p.cd -= dt;
      let tgt = null, best = W.range * W.range;
      for (const e of this.enemies) { if (e.dead || (e.rise != null && e.rise < -0.2)) continue; const d = dist2(e.x, e.z, p.x, p.z); if (d < best) { best = d; tgt = e; } }
      let face = Math.atan2(p.fx, p.fz);
      if (tgt) {
        face = Math.atan2(tgt.x - p.x, tgt.z - p.z);
        if (p.cd <= 0) {
          p.cd = 1 / (W.rate * (1 + this.perk('prate') * 0.15));
          this.playerShoot(p, tgt, W);
        }
      }
      // smooth turn
      let dr = face - p.rot; while (dr > Math.PI) dr -= Math.PI * 2; while (dr < -Math.PI) dr += Math.PI * 2;
      p.rot += dr * Math.min(1, dt * 16);
      p.g.position.x = p.x; p.g.position.z = p.z; p.g.rotation.y = p.rot;
      // limbs
      const spd = Math.hypot(p.vx, p.vz);
      p.anim += dt * spd * 1.7;
      const sw = Math.sin(p.anim) * Math.min(1, spd / 4);
      p.legL.rotation.x = sw * 0.8; p.legR.rotation.x = -sw * 0.8;
      p.armL.rotation.x = -sw * 0.6 - (tgt ? 1.2 : 0); p.armR.rotation.x = tgt ? -1.45 : sw * 0.6;
      p.body.position.y = Math.abs(Math.sin(p.anim)) * 0.06 * Math.min(1, spd / 4);
      p.recoil = Math.max(0, p.recoil - dt * 8);
      p.gun.position.set(0.42, 0.72 + (tgt ? 0.25 : 0), 0.3 + (tgt ? 0.2 : 0) - p.recoil * 0.15);
      p.gun.rotation.x = tgt ? 0 : 0.6;
      const pulse = p.hurtT > 0 ? 1 + p.hurtT * 0.4 : 1;
      p.body.scale.setScalar(pulse);
      p.ring.material.opacity = 0.5 + Math.sin(this.t * 4) * 0.2;
      // workshop healing handled in buildings; natural regen at dusk
      if (this.phase !== 'night') p.hp = Math.min(p.max, p.hp + dt * 25);
    }
  }
  revivePlayer(p, atBeacon) {
    p.down = false; p.hp = p.max * 0.6; p.hurtT = 1.5;
    if (atBeacon) { p.x = (p.id ? 2.4 : -2.4); p.z = 2.4; }
    this.fx.ring(p.x, p.z, '#7dff9b', 2.5, 0.5); this.fx.burst(p.x, 1, p.z, 20, ['#7dff9b', '#ffffff'], 4, 0.12, 0.6);
    SFX.levelUp();
  }
  playerShoot(p, tgt, W) {
    const ang = Math.atan2(tgt.x - p.x, tgt.z - p.z);
    const muzzleX = p.x + Math.sin(ang) * 0.9, muzzleZ = p.z + Math.cos(ang) * 0.9;
    for (let k = 0; k < W.pellets; k++) {
      const a = ang + (Math.random() - 0.5) * W.spread * 2;
      this.bullets.push({ x: muzzleX, z: muzzleZ, y: 1.0, vx: Math.sin(a) * W.speed, vz: Math.cos(a) * W.speed, dmg: W.dmg, life: W.range / W.speed * 1.15, pierce: W.pierce || 1, splash: W.splash, knock: W.knock || 0.6, hits: [], o: { player: true, pid: p.id, mk: p.mk }, col: p.weapon === 'rifle' ? '#7fdcff' : p.weapon === 'launcher' ? '#ff9a3a' : p.id ? '#ffd27a' : '#c9f6ff', w: p.weapon === 'rifle' ? 0.14 : p.weapon === 'launcher' ? 0.3 : 0.1, len: p.weapon === 'rifle' ? 2.2 : p.weapon === 'launcher' ? 0.5 : 0.9 });
    }
    p.recoil = 1;
    SFX.shot(p.weapon);
    this.fx.burst(muzzleX, 1.0, muzzleZ, 2, ['#fff3a0', '#ffb347'], 2, 0.08, 0.12, { up: 0.5, g: 0 });
    if (W.pellets > 1 || p.weapon === 'launcher' || p.weapon === 'rifle') this.fx.flash(muzzleX, muzzleZ, '#ffcf7a', 14, 0.07);
  }

  // ------------------------------------------------------------ enemies
  updateEnemies(dt) {
    const t = this.t;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const E = ENEMY[e.type];
      e.flash -= dt; e.atkAnim = Math.max(0, e.atkAnim - dt);
      if (e.burn > 0) { e.burn -= dt; e.burnTick = (e.burnTick || 0) - dt; if (e.burnTick <= 0) { e.burnTick = 0.33; this.damageEnemy(e, 5, { showNum: false }); this.fx.burst(e.x, 1, e.z, 2, ['#ff9a3a', '#ffd84a'], 1.5, 0.12, 0.5, { up: 2, g: -2 }); } if (e.dead) continue; }
      if (e.shatter > 0) e.shatter -= dt;
      if (e.slowT > 0) e.slowT -= dt; else e.slowAmt = 0;
      if (e.frozen > 0) { e.frozen -= dt; continue; }
      if (e.stun > 0) { e.stun -= dt; continue; }
      if (e.rise != null) {
        if (e.rise < 0) { e.rise = Math.min(0, e.rise + dt * 1.6); if (Math.random() < 0.3) this.fx.chunks(e.x, 0.1, e.z, 1, ['#5a4632', '#6b5640'], 2, 0.15, 0.6); continue; }
      }
      let speed = E.speed * (1 - e.slowAmt);
      // knockback velocity decays
      e.x += e.vx * dt; e.z += e.vz * dt; e.vx *= Math.max(0, 1 - dt * 8); e.vz *= Math.max(0, 1 - dt * 8);
      e.atkCd -= dt;
      // bosses' special moves
      if (e.boss) this.bossAbility(e, dt);
      // pick what to do
      let mx = 0, mz = 0, attack = null;
      const pl = this.nearestPlayer(e.x, e.z, e.boss ? 3.5 : 2.4);
      const reach = e.r + 0.55;
      const db = Math.hypot(e.x, e.z);
      const late = this.nightT > this.nightDur + 35;
      if (late) speed *= 1.6;
      if (e.walkT > 0) e.walkT -= dt;
      if (e.type === 'spitter' && !(e.walkT > 0) && !late) {
        const tg = this.spitTarget(e);
        if (tg) {
          e.rot = Math.atan2(tg.x - e.x, tg.z - e.z);
          if (e.atkCd <= 0) { e.atkCd = 2.1; e.atkAnim = 0.35; e.spitN = (e.spitN || 0) + 1; if (e.spitN >= 4) { e.spitN = 0; e.walkT = 2.2; } this.lobs.push({ kind: 'acid', x0: e.x, z0: e.z, x1: tg.x + rnd(-0.3, 0.3), z1: tg.z + rnd(-0.3, 0.3), t: 0, T: 0.8, h: 2.5, dmg: E.dmg }); }
          e.phase += dt * 0.5;
          this.enemySeparate(e);
          continue;
        }
      }
      if (db < BEACON_R + e.r + 0.35 + (e.fly ? 0.3 : 0)) attack = { kind: 'beacon', x: 0, z: 0 };
      else if (pl && pl.d < reach) attack = { kind: 'player', p: pl.p, x: pl.p.x, z: pl.p.z };
      else if (pl && !e.fly) { mx = pl.p.x - e.x; mz = pl.p.z - e.z; }
      else if (e.fly) { mx = -e.x; mz = -e.z; }
      else {
        const i = ci(e.x), j = cj(e.z);
        if (i < 0 || j < 0 || i >= GW || j >= GH) {
          // walk in to the gate
          mx = cx(e.gate[0]) - e.x; mz = cz(e.gate[1]) - e.z;
        } else {
          const nxt = this.nextCell(i, j);
          if (nxt) {
            const b = this.bmap[idx(nxt[0], nxt[1])];
            if (b && BUILD[b.type].solid) {
              // walk up and chew on it
              const hx = clamp(e.x, b.x - CELL / 2, b.x + CELL / 2), hz = clamp(e.z, b.z - CELL / 2, b.z + CELL / 2);
              if (dist2(hx, hz, e.x, e.z) < (e.r + 0.35) * (e.r + 0.35)) attack = { kind: 'building', b, x: b.x, z: b.z };
              else { mx = b.x - e.x; mz = b.z - e.z; }
            } else { mx = cx(nxt[0]) - e.x; mz = cz(nxt[1]) - e.z; }
          } else { mx = -e.x; mz = -e.z; }
        }
      }
      // bloater blows up on contact
      if (attack && e.type === 'bloater') { e.hp = 0; this.kill(e, {}); continue; }
      if (attack) {
        e.rot = Math.atan2(attack.x - e.x, attack.z - e.z);
        if (e.atkCd <= 0) {
          e.atkCd = 1 / E.rate; e.atkAnim = 0.35;
          const dmg = E.dmg * (1 + Math.max(0, this.night - 4) * 0.07);
          if (attack.kind === 'beacon') this.hurtBeacon(dmg);
          else if (attack.kind === 'player') this.hurtPlayer(attack.p, dmg);
          else {
            this.hurtBuilding(attack.b, dmg * (E.bDmg || 1));
            if (attack.b.type === 'wall' && attack.b.branch === 'A') this.damageEnemy(e, 10 + attack.b.max * 0.03, { showNum: true });
          }
          if (e.boss || e.type === 'brute') this.fx.shake(0.2);
        }
        e.phase += dt * 1.5;
      } else {
        const m = Math.hypot(mx, mz) || 1;
        e.x += mx / m * speed * dt; e.z += mz / m * speed * dt;
        const want = Math.atan2(mx, mz);
        let dr = want - e.rot; while (dr > Math.PI) dr -= 6.283; while (dr < -Math.PI) dr += 6.283;
        e.rot += dr * Math.min(1, dt * 8);
        e.phase += dt * speed * 1.6;
      }
      this.enemySeparate(e);
      if (!e.fly) {
        const i = ci(e.x), j = cj(e.z);
        if (i >= 0 && j >= 0 && i < GW && j < GH) this.collide(e, e.r, true);
      } else e.y = 1.6 + Math.sin(t * 3 + e.phase) * 0.25;
    }
  }
  nextCell(i, j) {
    const d = this.dist;
    let best = d[idx(i, j)], out = null;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue;
      if (di && dj && (this.solidAt(i + di, j) || this.solidAt(i, j + dj))) continue;
      const v = d[idx(ni, nj)];
      if (v < best - 0.01) { best = v; out = [ni, nj]; }
    }
    return out;
  }
  nearestPlayer(x, z, r) {
    let best = r * r, out = null;
    for (const p of this.players) { if (p.down) continue; const d = dist2(p.x, p.z, x, z); if (d < best) { best = d; out = p; } }
    return out ? { p: out, d: Math.sqrt(best) } : null;
  }
  spitTarget(e) {
    const r = ENEMY.spitter.range, r2 = r * r;
    let best = r2, out = null;
    for (const b of this.buildings) { if (!BUILD[b.type].solid) continue; const d = dist2(b.x, b.z, e.x, e.z) * (b.type === 'wall' ? 1.6 : 1); if (d < best) { best = d; out = b; } }
    if (dist2(0, 0, e.x, e.z) < r2 && !out) out = { x: 0, z: 0 };
    for (const p of this.players) if (!p.down && dist2(p.x, p.z, e.x, e.z) < r2 * 0.5) { out = p; break; }
    // only start spitting once inside the fence
    if (out && (Math.abs(e.x) > cx(GW - 1) || Math.abs(e.z) > cz(GH - 1))) return null;
    return out;
  }
  enemySeparate(e) {
    this.near(e.x, e.z, 1.6, o => {
      if (o === e || o.fly !== e.fly) return;
      const dx = e.x - o.x, dz = e.z - o.z, rr = e.r + o.r, d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-5) {
        const d = Math.sqrt(d2), p = (rr - d) * 0.5;
        const wa = o.boss ? 1 : e.boss ? 0 : 0.5;
        e.x += dx / d * p * wa * 2 * 0.5; e.z += dz / d * p * wa * 2 * 0.5;
      }
    });
  }
  bossAbility(e, dt) {
    e.abilityT -= dt;
    if (e.abilityT > 0) return;
    if (e.type === 'gravemaw' || (e.type === 'colossus' && Math.random() < 0.4)) {
      e.abilityT = 6; e.atkAnim = 0.35;
      const r = 4.5;
      this.fx.ring(e.x, e.z, '#ff6a3a', r, 0.5, 0.1, true); this.fx.ring(e.x, e.z, '#ffffff', r, 0.45);
      this.fx.chunks(e.x, 0.3, e.z, 24, ['#5a4632', '#3f3123', '#6b6f7d'], 7, 0.3, 1.2);
      this.fx.shake(1); SFX.slam();
      for (const p of this.players) if (!p.down && dist2(p.x, p.z, e.x, e.z) < r * r) { this.hurtPlayer(p, 30); const d = Math.hypot(p.x - e.x, p.z - e.z) || 1; p.vx += (p.x - e.x) / d * 14; p.vz += (p.z - e.z) / d * 14; }
      for (const b of this.buildings.slice()) if (dist2(b.x, b.z, e.x, e.z) < r * r) this.hurtBuilding(b, 40);
    } else if (e.type === 'broodmother') {
      e.abilityT = 4.5;
      for (let k = 0; k < 4; k++) { const c = this.spawnAt('crawler', e.x + rnd(-1.5, 1.5), e.z + rnd(-1.5, 1.5)); }
      this.fx.burst(e.x, 1.5, e.z, 16, ['#b6ff6a', '#d4ff6a'], 4, 0.15, 0.6);
      SFX.squish();
    } else if (e.type === 'colossus') {
      e.abilityT = 4;
      let tgt = null, best = 16 * 16;
      for (const b of this.buildings) if (b.type !== 'wall' && b.type !== 'spikes') { const d = dist2(b.x, b.z, e.x, e.z); if (d < best) { best = d; tgt = b; } }
      if (!tgt) tgt = { x: 0, z: 0 };
      e.atkAnim = 0.35;
      this.lobs.push({ kind: 'boulder', x0: e.x, z0: e.z, x1: tgt.x, z1: tgt.z, t: 0, T: 1.3, h: 7, dmg: 110 });
    }
  }
  spawnAt(type, x, z) {
    const E = ENEMY[type];
    const e = { type, hp: E.hp, max: E.hp, x, z, y: 0, rot: 0, vx: 0, vz: 0, r: E.r, atkCd: 0.5, atkAnim: 0, flash: 0, slowT: 0, slowAmt: 0, frozen: 0, stun: 0, burn: 0, shatter: 0, dead: false, boss: false, fly: false, abilityT: 0, rise: null, scaleMul: 1, gate: [BX, 0] };
    dressEnemy(e); this.enemies.push(e); return e;
  }

  // ------------------------------------------------------------ buildings
  updateBuildings(dt) {
    const night = this.phase === 'night';
    for (const b of this.buildings) {
      // drop-in animation
      if (b.anim > 0) {
        b.anim = Math.max(0, b.anim - dt * 2.4);
        const k = b.anim;
        b.g.position.y = k > 0.5 ? (k - 0.5) * 2 * 5 : 0;
        const sq = k < 0.5 ? 1 + Math.sin(k / 0.5 * Math.PI) * 0.25 : 1;
        b.g.scale.set(sq, 2 - sq, sq);
        if (b.anim === 0 || (k <= 0.5 && !b.landed)) { if (!b.landed) { b.landed = true; this.fx.puff(b.x, 0.2, b.z, 6, '#7a7468', 0.7, 0.7, 2.5); this.fx.shake(0.12); } }
      } else if (b.hitT > 0) {
        b.hitT -= dt; const s = 1 + b.hitT * 0.5; b.g.scale.set(s, 1 / s, s);
      } else b.g.scale.set(1, 1, 1);
      if (b.hp < b.max * 0.35 && Math.random() < dt * 3) this.fx.puff(b.x + rnd(-0.5, 0.5), 1.3, b.z + rnd(-0.5, 0.5), 1, '#3a3a40', 0.5, 1.2, 0.3);
      if (b.glow) { b.glow.rotation.y += dt * 2; const s = (b.type === 'tesla' ? 0.5 : 0.42) * (1 + Math.sin(this.t * 4 + b.i) * 0.08 + (b.zap || 0)); b.glow.scale.setScalar(s); b.zap = Math.max(0, (b.zap || 0) - dt * 4); }
      if (b.type === 'wall' && b.branch === 'B' && b.hp < b.max) b.hp = Math.min(b.max, b.hp + dt * b.max * 0.02);
      if (!night && b.type !== 'workshop') { this.idleAim(b, dt); continue; }
      const D = BUILD[b.type], lv = Math.min(b.lv, 3) - 1;
      b.cd -= dt * (b.oc || 1) * (1 + (b.type !== 'workshop' && b.type !== 'frost' && b.type !== 'spikes' ? this.perk('trate') * 0.12 : 0));
      switch (b.type) {
        case 'bolt': {
          const r = this.range(b);
          const tgt = this.turretTarget(b, r, 0, true);
          if (tgt) { this.aim(b, tgt, dt); }
          if (tgt && b.cd <= 0) {
            b.cd = 1 / (D.rate[lv] * (b.branch === 'A' ? 2 : 1));
            const a = Math.atan2(tgt.x - b.x, tgt.z - b.z);
            const sp = 30;
            const off = b.branch === 'A' ? ((b.alt = !b.alt) ? 0.16 : -0.16) : 0;
            const sx = b.x + Math.sin(a) * 0.9 + Math.cos(a) * off, sz = b.z + Math.cos(a) * 0.9 - Math.sin(a) * off;
            this.bullets.push({ x: sx, z: sz, y: 1.25, vx: Math.sin(a) * sp, vz: Math.cos(a) * sp, dmg: D.dmg[lv] * (b.lv === 4 ? 1.3 : 1), life: r / sp * 1.2, pierce: b.branch === 'B' ? 3 : 1, knock: 0.4, hits: [], o: { turret: true, ap: b.branch === 'B' }, col: b.branch === 'B' ? '#7fdcff' : '#ffe9a8', w: 0.09, len: 1.1 });
            SFX.turret('bolt');
            b.recoil = 1;
          }
          if (b.head) { b.recoil = Math.max(0, (b.recoil || 0) - dt * 6); b.head.position.z = 0; }
          break;
        }
        case 'mortar': {
          const r = this.range(b);
          const tgt = this.turretTarget(b, r, D.minRange, false);
          if (tgt) this.aim(b, tgt, dt);
          if (tgt && b.cd <= 0) {
            b.cd = 1 / D.rate[lv];
            const T = 1.0 + Math.sqrt(dist2(b.x, b.z, tgt.x, tgt.z)) * 0.03;
            const px = tgt.x + tgt.vx * 0 + Math.sin(tgt.rot) * ENEMY[tgt.type].speed * (1 - tgt.slowAmt) * T * 0.8;
            const pz = tgt.z + Math.cos(tgt.rot) * ENEMY[tgt.type].speed * (1 - tgt.slowAmt) * T * 0.8;
            this.lobs.push({ kind: 'shell', x0: b.x, z0: b.z, x1: px, z1: pz, t: 0, T, h: 6, dmg: D.dmg[lv] * (b.lv === 4 ? 1.2 : 1), splash: D.splash[lv], cluster: b.branch === 'A', fire: b.branch === 'B' });
            SFX.turret('mortar');
            this.fx.puff(b.x + Math.sin(b.aim) * 0.6, 1.6, b.z + Math.cos(b.aim) * 0.6, 3, '#8a8f9c', 0.5, 0.6, 1);
            b.hitT = 0.12;
          }
          break;
        }
        case 'frost': {
          b.tick -= dt;
          if (b.tick <= 0) {
            b.tick = 0.25;
            const r = this.range(b), slow = D.slow[lv] + (b.lv === 4 ? 0.1 : 0);
            this.near(b.x, b.z, r, e => {
              if (dist2(e.x, e.z, b.x, b.z) > r * r) return;
              e.slowT = 0.4; e.slowAmt = Math.max(e.slowAmt, e.boss ? slow * 0.5 : slow);
              if (b.branch === 'B') e.shatter = 0.4;
              if (b.branch === 'A' && !e.boss && Math.random() < 0.035) { e.frozen = 1.6; SFX.freeze(); this.fx.burst(e.x, 1, e.z, 8, ['#bde9ff', '#ffffff'], 3, 0.12, 0.5); }
              if (Math.random() < 0.12) this.fx.sparks.spawn(e.x + rnd(-0.3, 0.3), 1.2, e.z + rnd(-0.3, 0.3), 0, 0.5, 0, 0.08, 0.6, '#cfefff', 1);
            });
          }
          if (b.disc) b.disc.material.opacity = 0.08 + Math.sin(this.t * 2 + b.i) * 0.03;
          break;
        }
        case 'tesla': {
          const r = this.range(b);
          if (b.cd <= 0) {
            const first = this.turretTarget(b, r, 0, true, true);
            if (first) {
              b.cd = 1 / D.rate[lv];
              const chain = D.chain[lv] + (b.branch === 'A' ? 4 : 0) + this.perk('chain') * 2;
              const hit = [first]; let cur = first;
              for (let k = 1; k < chain; k++) {
                let nx = null, best = 3.6 * 3.6;
                this.near(cur.x, cur.z, 3.6, e => { if (hit.includes(e)) return; const d = dist2(e.x, e.z, cur.x, cur.z); if (d < best) { best = d; nx = e; } });
                if (!nx) break; hit.push(nx); cur = nx;
              }
              const pts = [new THREE.Vector3(b.x, 2.4, b.z), ...hit.map(e => new THREE.Vector3(e.x, 1 * e.look.s + (e.y || 0), e.z))];
              this.fx.beam(pts, b.branch === 'B' ? '#ffe46b' : '#d6a8ff', 0.12, 0.08);
              this.fx.flash(first.x, first.z, '#b07bff', 25, 0.1);
              const dmg = D.dmg[lv] * (b.lv === 4 ? 1.2 : 1);
              hit.forEach((e, n) => this.damageEnemy(e, dmg * Math.pow(0.85, n), { turret: true, stun: b.branch === 'B' ? 0.6 : 0, ap: true }));
              b.zap = 0.6;
              SFX.turret('tesla');
            }
          }
          break;
        }
        case 'spikes': {
          b.tick -= dt;
          if (b.tick <= 0) {
            b.tick = 0.5;
            let any = false;
            const dmg = D.dmg[lv] * (b.branch === 'A' ? 3 : 1);
            this.near(b.x, b.z, 1.6, e => {
              if (e.fly || Math.abs(e.x - b.x) > CELL / 2 + 0.1 || Math.abs(e.z - b.z) > CELL / 2 + 0.1) return;
              any = true;
              this.damageEnemy(e, dmg, { turret: true, showNum: true });
              if (b.branch === 'B') { e.slowT = 0.6; e.slowAmt = Math.max(e.slowAmt, 0.6); }
            });
            if (any) { b.hitT = 0.1; this.fx.burst(b.x, 0.4, b.z, 4, ['#8bd14a', '#c7ced9'], 2, 0.1, 0.4); SFX.hit(); }
          }
          break;
        }
        case 'workshop': {
          b.tick -= dt;
          if (b.tick <= 0) {
            b.tick = 1;
            const r = this.range(b), heal = D.heal[lv] * (b.lv === 4 ? 1.3 : 1);
            let any = false;
            for (const o of this.buildings) if (o !== b && o.hp < o.max && dist2(o.x, o.z, b.x, b.z) <= r * r) { o.hp = Math.min(o.max, o.hp + heal * (o.type === 'wall' ? 2 : 1)); any = true; this.fx.sparks.spawn(o.x, 1.4, o.z, 0, 2, 0, 0.12, 0.5, '#7dff9b', 0); }
            for (const p of this.players) if (!p.down && p.hp < p.max && dist2(p.x, p.z, b.x, b.z) <= r * r) { p.hp = Math.min(p.max, p.hp + heal); any = true; }
            if (b.branch === 'A' && this.phase === 'night' && this.beacon.hp < this.beacon.max) { this.beacon.hp = Math.min(this.beacon.max, this.beacon.hp + heal * 1.2); any = true; this.fx.line(b.x, 1.5, b.z, 0, 2.4, 0, '#7dff9b', 0.25, 0.05); }
            if (any) this.fx.ring(b.x, b.z, '#7dff9b', r, 0.6);
          }
          break;
        }
      }
    }
  }
  idleAim(b, dt) { if (b.head) { b.aim += dt * 0.3; b.head.rotation.y = b.aim; } }
  aim(b, e, dt) {
    if (!b.head) return;
    const want = Math.atan2(e.x - b.x, e.z - b.z);
    let dr = want - b.aim; while (dr > Math.PI) dr -= 6.283; while (dr < -Math.PI) dr += 6.283;
    b.aim += dr * Math.min(1, dt * 12); b.head.rotation.y = b.aim;
  }
  // target the zombie closest to the beacon (lowest path distance) in range
  turretTarget(b, r, minR, air) {
    let best = INF, out = null;
    const r2 = r * r, m2 = minR * minR;
    this.near(b.x, b.z, r, e => {
      if (e.rise != null && e.rise < -0.2) return;
      if (e.fly && !air) return;
      const d = dist2(e.x, e.z, b.x, b.z);
      if (d > r2 || d < m2) return;
      const i = ci(e.x), j = cj(e.z);
      let v = (i >= 0 && j >= 0 && i < GW && j < GH) ? this.dist[idx(i, j)] : 60;
      if (e.fly) v = Math.hypot(e.x, e.z) / 2;
      if (v < best) { best = v; out = e; }
    });
    return out;
  }

  // ------------------------------------------------------------ projectiles
  updateBullets(dt) {
    const out = [];
    for (const u of this.bullets) {
      let alive = true;
      const steps = 2;
      for (let s = 0; s < steps && alive; s++) {
        u.x += u.vx * dt / steps; u.z += u.vz * dt / steps;
        // walls stop enemy-side bullets? player bullets fly over buildings
        this.near(u.x, u.z, 1.8, e => {
          if (!alive || u.hits.includes(e) || (e.rise != null && e.rise < -0.2)) return;
          const rr = e.r + 0.15;
          if (dist2(u.x, u.z, e.x, e.z) < rr * rr) {
            u.hits.push(e);
            if (u.splash) { this.explode(u.x, u.z, u.splash, u.dmg, { src: u.o }); alive = false; return; }
            const sp = Math.hypot(u.vx, u.vz) || 1;
            this.damageEnemy(e, u.dmg, Object.assign({ knock: u.knock, kx: u.vx / sp, kz: u.vz / sp }, u.o));
            this.fx.burst(u.x, u.y, u.z, 3, ['#9be36a', '#ffffff'], 3, 0.08, 0.25, { up: 1 });
            SFX.hit();
            if (--u.pierce <= 0) alive = false;
          }
        });
      }
      u.life -= dt;
      if (u.life <= 0) { if (u.splash && alive) this.explode(u.x, u.z, u.splash, u.dmg, { src: u.o }); alive = false; }
      if (alive) out.push(u);
    }
    this.bullets = out;
  }
  updateLobs(dt) {
    const out = [];
    for (const l of this.lobs) {
      l.t += dt;
      const k = Math.min(1, l.t / l.T);
      l.x = l.x0 + (l.x1 - l.x0) * k; l.z = l.z0 + (l.z1 - l.z0) * k; l.y = 1.2 + Math.sin(k * Math.PI) * l.h - k * 1.1;
      if (l.kind === 'shell' && Math.random() < 0.5) this.fx.smoke.spawn(l.x, l.y, l.z, 0, 0, 0, 0.25, 0.4, '#8a8f9c', -1, { drag: 1 });
      if (l.kind === 'acid' && Math.random() < 0.6) this.fx.sparks.spawn(l.x, l.y, l.z, 0, 0, 0, 0.1, 0.3, '#b6ff6a', 3);
      if (k >= 1) {
        if (l.kind === 'shell') {
          this.explode(l.x, l.z, l.splash, l.dmg, { src: { turret: true } });
          if (l.cluster) for (let n = 0; n < 4; n++) { const a = n * 1.57 + Math.random(); this.lobs.push({ kind: 'bomblet', x0: l.x, z0: l.z, x1: l.x + Math.cos(a) * 2.2, z1: l.z + Math.sin(a) * 2.2, t: 0, T: 0.4, h: 1.5, dmg: l.dmg * 0.45, splash: 1.5 }); }
          if (l.fire) this.fires.push({ x: l.x, z: l.z, t: 4, r: l.splash * 0.8 });
        } else if (l.kind === 'bomblet') this.explode(l.x, l.z, l.splash, l.dmg, { src: { turret: true } });
        else if (l.kind === 'acid') {
          this.fx.burst(l.x, 0.3, l.z, 10, ['#b6ff6a', '#7fd13a'], 3, 0.12, 0.5);
          for (const b of this.buildings.slice()) if (Math.abs(b.x - l.x) < CELL * 0.6 + 0.4 && Math.abs(b.z - l.z) < CELL * 0.6 + 0.4) this.hurtBuilding(b, l.dmg);
          if (dist2(l.x, l.z, 0, 0) < (BEACON_R + 0.5) ** 2) this.hurtBeacon(l.dmg);
          for (const p of this.players) if (!p.down && dist2(p.x, p.z, l.x, l.z) < 1.1) this.hurtPlayer(p, l.dmg);
        } else if (l.kind === 'boulder') {
          this.fx.chunks(l.x, 0.5, l.z, 18, ['#6b6f7d', '#4b5160', '#565c6b'], 6, 0.35, 1.4); this.fx.shake(0.7); SFX.boom(1.3);
          for (const b of this.buildings.slice()) if (dist2(b.x, b.z, l.x, l.z) < 2.6 * 2.6) this.hurtBuilding(b, l.dmg);
          if (dist2(l.x, l.z, 0, 0) < (BEACON_R + 1.5) ** 2) this.hurtBeacon(l.dmg * 0.5);
          for (const p of this.players) if (!p.down && dist2(p.x, p.z, l.x, l.z) < 4) this.hurtPlayer(p, 35);
        }
      } else out.push(l);
    }
    this.lobs = out;
  }
  updateFires(dt) {
    for (const f of this.fires) {
      f.t -= dt; f.tick = (f.tick || 0) - dt;
      if (Math.random() < 0.7) this.fx.sparks.spawn(f.x + rnd(-f.r, f.r) * 0.7, 0.2, f.z + rnd(-f.r, f.r) * 0.7, rnd(-0.3, 0.3), rnd(1.5, 3), rnd(-0.3, 0.3), rnd(0.1, 0.22), 0.6, Math.random() < 0.5 ? '#ff7a2a' : '#ffd84a', -1);
      if (f.tick <= 0) { f.tick = 0.33; this.near(f.x, f.z, f.r, e => { if (!e.fly && dist2(e.x, e.z, f.x, f.z) < f.r * f.r) { this.damageEnemy(e, 6, { turret: true, showNum: false }); e.burn = Math.max(e.burn, 1.5); } }); }
    }
    this.fires = this.fires.filter(f => f.t > 0);
  }
  updateGears(dt) {
    const mag = 2.6 * (1 + this.perk('magnet') * 0.6);
    const vacuum = this.phase === 'dawn';
    const out = [];
    for (const g of this.gears) {
      g.t += dt; g.spin += dt * 5;
      let tgt = null, best = INF;
      for (const p of this.players) { if (p.down) continue; const d = dist2(p.x, p.z, g.x, g.z); if (d < best) { best = d; tgt = p; } }
      const homing = g.t > 0.35 && tgt && (vacuum || best < mag * mag);
      if (homing) {
        const d = Math.sqrt(best) || 1, sp = 10 + g.t * 8;
        g.vx += ((tgt.x - g.x) / d * sp - g.vx) * Math.min(1, dt * 10);
        g.vz += ((tgt.z - g.z) / d * sp - g.vz) * Math.min(1, dt * 10);
        g.vy = (1.2 - g.y) * 6;
        if (d < 0.6) { this.collect(g, tgt); continue; }
      } else {
        g.vy -= 22 * dt;
        g.vx *= Math.max(0, 1 - dt * 2.5); g.vz *= Math.max(0, 1 - dt * 2.5);
      }
      g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt;
      if (g.y < 0.2) { g.y = 0.2; g.vy = Math.abs(g.vy) > 2 ? -g.vy * 0.4 : 0; }
      if (g.t > 25) continue;
      out.push(g);
    }
    this.gears = out;
  }
  collect(g, p) {
    this.scrap += g.v; this.stats.scrap += g.v;
    this.gearStreak = (this.gearStreakT > 0 ? (this.gearStreak || 0) + 1 : 0); this.gearStreakT = 0.6;
    SFX.scrap(this.gearStreak);
    this.fx.text(p.x, 2.1, p.z, '+' + g.v, 'scrap', 0.7);
    this.fx.burst(p.x, 1.2, p.z, 3, ['#ffd84a', '#fff3b0'], 2, 0.08, 0.3);
    this.ui.scrapPop();
    if (this.perk('vamp')) p.hp = Math.min(p.max, p.hp + g.v * 0.6);
  }
  updateBeacon(dt) {
    const b = this.beacon;
    b.hitT = Math.max(0, b.hitT - dt);
    const u = this.w.beacon.userData;
    const low = b.hp / b.max;
    const flick = b.hitT > 0 ? 1 : 0;
    u.crystal.material.color.set(flick ? '#ff6a6a' : low < 0.3 && Math.sin(this.t * 10) > 0 ? '#ff9a7a' : '#7ff6ff');
    this.w.beaconLight.intensity = 50 + Math.sin(this.t * 2) * 8 + flick * 40;
    this.w.beaconLight.color.set(flick ? '#ff7a6a' : '#6fe9ff');
    if (this.gearStreakT > 0) this.gearStreakT -= dt;
    if (this.phase !== 'night') return;
    if (this.perk('nova')) {
      b.novaT -= dt;
      if (b.novaT <= 0) {
        let any = false; this.near(0, 0, 5.5, e => { if (dist2(e.x, e.z, 0, 0) < 30) any = true; });
        if (any) {
          b.novaT = 5;
          this.fx.ring(0, 0, '#7ff6ff', 5.5, 0.5, 0.1, true); this.fx.ring(0, 0, '#ffffff', 5.8, 0.45); SFX.boom(1); this.fx.shake(0.4);
          this.near(0, 0, 5.5, e => { const d = Math.hypot(e.x, e.z) || 1; if (d < 5.5) this.damageEnemy(e, 60, { turret: true, knock: 6, kx: e.x / d, kz: e.z / d }); });
        } else b.novaT = 0.5;
      }
    }
    if (this.perk('laser')) {
      b.laserT -= dt;
      if (b.laserT <= 0) {
        b.laserT = 0.5;
        let tgt = null, best = 12 * 12;
        for (const e of this.enemies) { if (e.dead) continue; const d = dist2(e.x, e.z, 0, 0); if (d < best) { best = d; tgt = e; } }
        if (tgt) { this.fx.line(0, 2.5, 0, tgt.x, 1 + (tgt.y || 0), tgt.z, '#7ff6ff', 0.12, 0.14); this.damageEnemy(tgt, 34, { turret: true, ap: true }); }
      }
    }
  }

  // ------------------------------------------------------------ night end / rewards / game over
  endNight() {
    if (this.phase !== 'night') return;
    this.phase = 'dawn';
    this.slowT = 0.6;
    const survived = this.night;
    this.stats.best = Math.max(this.stats.best, survived);
    for (const k in this.w.arrows) this.w.arrows[k].visible = false;
    const bonus = 50 + this.night * 15;
    let interest = this.perk('interest') ? Math.min(150, Math.floor(this.scrap * 0.1 * this.perk('interest'))) : 0;
    SFX.fanfare();
    musicMode('dusk');
    this.ui.phase('dawn', this);
    this.ui.banner('NIGHT ' + this.night + ' SURVIVED!', '+' + bonus + ' scrap' + (interest ? ' · +' + interest + ' interest' : ''), 'win');
    this.fx.burst(0, 3, 0, 60, ['#ffd84a', '#7ff6ff', '#ff8a3d', '#c67bff', '#7dff9b'], 9, 0.18, 1.6, { up: 10 });
    try { if (window.BN) { BN.levelComplete(this.night); BN.gameplayStop(); } } catch (e) {}
    for (const p of this.players) if (p.down) this.revivePlayer(p);
    this.dawn = { t: 0, gave: false, bonus: bonus + interest, survived };
  }
  updateDawn(dt) {
    const d = this.dawn; d.t += dt;
    if (!d.gave && d.t > 0.5) {
      d.gave = true;
      let v = d.bonus;
      const n = 14;
      for (let k = 0; k < n; k++) {
        const share = Math.floor(v / (n - k)); v -= share;
        const a = Math.random() * 6.28, sp = rnd(2, 5);
        this.gears.push({ x: 0, z: 0, y: 2.6, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: rnd(6, 9), v: share, t: -0.3, spin: 0 });
      }
    }
    if (d.t > 2.6) {
      // make sure every gear lands in the bank
      for (const g of this.gears) { this.scrap += g.v; this.stats.scrap += g.v; }
      this.gears = [];
      if (d.survived === FINAL_NIGHT && !this.endless) { this.victory(); return; }
      this.showCards();
    }
  }
  rollCards() {
    const boss = !!this.plan.boss;
    const avail = PERKS.filter(p => this.perk(p.id) < p.max);
    const out = [];
    for (let n = 0; n < 3 && avail.length; n++) {
      let r = Math.random() * 100;
      let rar = r < (boss ? 12 : 3) ? 3 : r < (boss ? 40 : 14) ? 2 : r < (boss ? 75 : 42) ? 1 : 0;
      if (boss && n === 0) rar = Math.max(rar, 2);
      let opts = avail.filter(p => p.r === rar && !out.includes(p));
      while (!opts.length && rar >= 0) { rar--; opts = avail.filter(p => p.r === rar && !out.includes(p)); }
      if (!opts.length) opts = avail.filter(p => !out.includes(p));
      if (!opts.length) break;
      out.push(opts[(Math.random() * opts.length) | 0]);
    }
    return out;
  }
  showCards() {
    this.phase = 'cards';
    this.ui.phase('cards', this);
    const cards = this.rollCards();
    this.ui.cards(cards, (c) => {
      this.applyPerk(c);
      this.night++;
      this.startDusk();
    });
  }
  applyPerk(c) {
    this.perks[c.id] = (this.perks[c.id] || 0) + 1;
    SFX.levelUp();
    if (c.id === 'php') for (const p of this.players) { p.max += 30; p.hp = p.max; }
    if (c.id === 'beaconhp') { this.beacon.max = Math.round(this.beacon.max * 1.3); this.beacon.hp = this.beacon.max; }
    if (c.id === 'wallhp') for (const b of this.buildings) if (b.type === 'wall') this.refreshBuilding(b);
    if (c.id === 'trange') for (const b of this.buildings) if (b.disc) b.disc.scale.setScalar(this.range(b));
  }
  victory() {
    this.phase = 'over';
    musicMode('off');
    this.ui.over(true, this);
    this.reportScore();
  }
  continueEndless() {
    this.endless = true;
    this.phase = 'dawn';
    this.showCards();
  }
  gameOver() {
    if (this.phase === 'over') return;
    this.phase = 'over';
    this.stats.best = Math.max(this.stats.best, this.night - 1);
    this.slowT = 2;
    // beacon shatters
    this.fx.shake(1.4); SFX.boom(2); SFX.lose();
    this.fx.burst(0, 2.5, 0, 90, ['#7ff6ff', '#ffffff', '#46c8ff'], 12, 0.25, 2, { up: 8 });
    this.fx.chunks(0, 1.5, 0, 40, ['#7a8194', '#555b6b', '#8d94a8'], 8, 0.4, 2);
    this.fx.ring(0, 0, '#7ff6ff', 14, 1.2, 0.1, true);
    this.w.beacon.userData.crystal.visible = false; this.w.beacon.userData.inner.visible = false;
    musicMode('off');
    this.reportScore();
    setTimeout(() => this.ui.over(false, this), 1800);
  }
  reportScore() {
    try { if (window.BN) { BN.gameplayStop(); BN.score(this.stats.best, 'Nights', true); } } catch (e) {}
  }

  // ------------------------------------------------------------ render sync
  sync(rdt) {
    const t = this.t;
    const rig = this.rig;
    rig.begin();
    for (const e of this.enemies) {
      if (e.dead) continue;
      rig.enemy(e, t);
      if (e.hp < e.max && !e.boss) rig.bar(e.x, (e.y || 0) + 2.0 * e.look.s + 0.25, e.z, 0.9 * Math.min(1.6, Math.sqrt(e.look.s)), e.hp / e.max, '#ff5a4a');
    }
    for (const b of this.buildings) if (b.hp < b.max && b.type !== 'spikes') rig.bar(b.x, 2.4, b.z + 0.6, 1.4, b.hp / b.max, b.hp / b.max > 0.5 ? '#7dff9b' : b.hp / b.max > 0.25 ? '#ffd84a' : '#ff5a4a');
    for (const p of this.players) {
      if (p.down) { rig.bar(p.x, 1.6, p.z, 1.1, p.revive / 1.6, '#7dff9b'); continue; }
      rig.bar(p.x, 2.75, p.z, 1.0, p.hp / p.max, p.id ? '#ffa04f' : '#4fe3ff');
    }
    rig.end();
    // bullets
    const bm = this.bulletMesh, m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    let n = 0;
    for (const u of this.bullets) {
      if (n >= 500) break;
      q.setFromAxisAngle(up, Math.atan2(u.vx, u.vz));
      m.compose(v.set(u.x, u.y, u.z), q, s.set(u.w, u.w, u.len)); bm.setMatrixAt(n, m); bm.setColorAt(n, c.set(u.col)); n++;
    }
    bm.count = n; bm.instanceMatrix.needsUpdate = true; if (bm.instanceColor) bm.instanceColor.needsUpdate = true;
    n = 0;
    const lm = this.lobMesh;
    for (const l of this.lobs) {
      if (n >= 120) break;
      const sc = l.kind === 'boulder' ? 1.3 : l.kind === 'shell' ? 0.45 : l.kind === 'bomblet' ? 0.3 : 0.35;
      q.setFromAxisAngle(up, l.t * 6);
      m.compose(v.set(l.x, l.y, l.z), q, s.set(sc, sc, sc)); lm.setMatrixAt(n, m);
      lm.setColorAt(n, c.set(l.kind === 'acid' ? '#8bd14a' : l.kind === 'boulder' ? '#6b6f7d' : '#2a2e36')); n++;
    }
    lm.count = n; lm.instanceMatrix.needsUpdate = true; if (lm.instanceColor) lm.instanceColor.needsUpdate = true;
    n = 0;
    const gm = this.gearMesh;
    for (const g of this.gears) {
      if (n >= 600) break;
      q.setFromEuler(new THREE.Euler(0.5, g.spin, 0));
      m.compose(v.set(g.x, g.y + Math.sin(t * 5 + g.spin) * 0.05, g.z), q, s.set(1.1, 1.1, 1.1)); gm.setMatrixAt(n++, m);
    }
    gm.count = n; gm.instanceMatrix.needsUpdate = true;
  }
}
