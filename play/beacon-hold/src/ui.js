// Beacon Hold – DOM interface: HUD, menus, reward cards, banners
import * as THREE from 'three';
import { BUILD, BUILD_ORDER, UNLOCK, ENEMY, WEAPON, WEAPON_ORDER, WEAPON_MK, RARITY, GATES, BX, BZ, GW, FINAL_NIGHT } from './data.js';
import { MAT, mesh, buildModel, gunGeo, makeBeacon, gearGeo, playerParts } from './art.js';
import { makeIconRenderer, cx, cz } from './world.js';
import { Rig, dressEnemy } from './rig.js';
import { SFX } from './audio.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class UI {
  constructor() {
    this.icons = {};
    this.menu = null; // {kind, cell, player, opts, sel}
    this.cardSel = 0; this.cardList = null;
  }
  makeIcons() {
    const R = makeIconRenderer();
    this.perkIcon = { tdmg: 'bolt3', wallhp: 'wall3', magnet: 'gear', pdmg: 'w_shotgun', prate: 'w_smg', php: 'player', speed: 'player', scrap: 'gear', interest: 'gear', beaconhp: 'beacon', cheap: 'gear', trate: 'bolt2', trange: 'boltB', crit: 'w_rifle', vamp: 'workshop2', chain: 'teslaA', burn: 'mortarB', nova: 'beacon', laser: 'beacon', twin: 'boltA' };
    const shot = (key, obj, d, y, a) => { this.icons[key] = R.shot(obj, d, y, a); };
    const grp = (M) => { const g = new THREE.Group(); g.add(mesh(M.base)); if (M.head) { const h = mesh(M.head); h.position.y = M.headY; h.rotation.y = 0.5; g.add(h); } if (M.glowY) { const gl = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: M.glowCol })); gl.position.y = M.glowY; g.add(gl); } return g; };
    for (const k of BUILD_ORDER) {
      const tall = k === 'frost' || k === 'tesla';
      shot(k, grp(buildModel(k, 1)), tall ? 6.2 : 4.6, tall ? 1.4 : 0.7, 0.7);
      shot(k + '2', grp(buildModel(k, 2)), tall ? 6.2 : 4.6, tall ? 1.4 : 0.7, 0.7);
      shot(k + '3', grp(buildModel(k, 3)), tall ? 6.2 : 4.6, tall ? 1.4 : 0.7, 0.7);
      shot(k + 'A', grp(buildModel(k, 3, 'A')), tall ? 6.2 : 4.6, tall ? 1.4 : 0.7, 0.7);
      shot(k + 'B', grp(buildModel(k, 3, 'B')), tall ? 6.2 : 4.6, tall ? 1.4 : 0.7, 0.7);
    }
    for (const w of WEAPON_ORDER) { const m = mesh(gunGeo(w)); m.rotation.y = -Math.PI / 2; m.position.x = 0.55; m.scale.setScalar(3.4); shot('w_' + w, m, 2.3, 0.25, 0.05); }
    { const m = mesh(gearGeo()); m.scale.setScalar(3); m.rotation.x = 0.9; shot('gear', m, 3.2, 0.2, 0.3); }
    {
      const P = playerParts('#2fa8d8', '#1f6f9a'), g = new THREE.Group();
      const add = (geo, x, y) => { const m = mesh(geo); m.position.set(x, y, 0); g.add(m); };
      add(P.torso, 0, 0.78); add(P.head, 0, 1.1); add(P.arm, -0.42, 1.0); add(P.arm, 0.42, 1.0); add(P.leg, -0.15, 0.46); add(P.leg, 0.15, 0.46);
      shot('player', g, 3.6, 0.9, 0.5);
    }
    const bc = makeBeacon(); shot('beacon', bc, 9, 1.6, 0.5);
    // zombies via a tiny rig scene
    const s = new THREE.Scene(); const rig = new Rig(s, 2);
    for (const k of Object.keys(ENEMY)) {
      const e = { type: k, x: 0, z: 0, y: 0, rot: 0.5, phase: 0.4, flash: 0, frozen: 0, burn: 0, atkAnim: 0, scaleMul: 1 };
      dressEnemy(e); e.phase = 0.4;
      const sc = e.look.s;
      rig.begin(); rig.enemy(e, 0); rig.end();
      const g = new THREE.Group(); g.add(rig.box.clone(), rig.sph.clone(), rig.eye.clone());
      g.children.forEach(c => { c.count = c === g.children[0] ? rig.nb : c === g.children[1] ? rig.ns : rig.ne; });
      g.scale.setScalar(1 / sc);
      if (k === 'bat') g.position.y = -0.3;
      shot('e_' + k, g, 3.4, 0.8, 0.5);
    }
    R.dispose();
  }
  img(k) { return this.icons[k] ? `<img src="${this.icons[k]}" alt="">` : ''; }

  // ---------------------------------------------------------------- HUD
  phase(ph, game) {
    document.body.classList.toggle('night', ph === 'night');
    $('hud').classList.remove('hidden');
    $('startBtn').classList.toggle('hidden', ph !== 'dusk');
    $('preview').classList.toggle('hidden', ph !== 'dusk');
    $('progress').classList.toggle('hidden', ph !== 'night');
    if (ph === 'dusk') $('startTxt').textContent = 'START NIGHT ' + game.night;
    if (ph !== 'dusk' && ph !== 'night') this.closeMenu();
    this.renderBars(game, true);
  }
  hud(game) {
    $('nightLbl').textContent = (game.phase === 'night' ? 'NIGHT ' : game.phase === 'dusk' ? 'DUSK · NIGHT ' : 'NIGHT ') + game.night + (game.night <= FINAL_NIGHT ? ' / ' + FINAL_NIGHT : '');
    const bf = game.beacon.hp / game.beacon.max;
    $('beaconBar').querySelector('i').style.width = (bf * 100).toFixed(1) + '%';
    $('beaconBar').classList.toggle('low', bf < 0.3);
    const sn = $('scrapN');
    if (this.shownScrap == null) this.shownScrap = game.scrap;
    this.shownScrap += (game.scrap - this.shownScrap) * 0.25;
    if (Math.abs(game.scrap - this.shownScrap) < 0.6) this.shownScrap = game.scrap;
    sn.textContent = Math.round(this.shownScrap);
    for (const p of game.players) {
      const el = $('pc' + p.id);
      el.querySelector('.pbar i').style.width = (p.hp / p.max * 100).toFixed(1) + '%';
      const key = p.weapon + p.mk;
      if (el.dataset.w !== key) { el.dataset.w = key; el.querySelector('img').src = this.icons['w_' + p.weapon] || ''; el.querySelector('span').textContent = WEAPON[p.weapon].name + (p.mk ? ' Mk ' + ['I', 'II', 'III'][p.mk] : ''); }
    }
    if (game.phase === 'night') {
      const done = game.spawnTotal ? 1 - (game.spawnQ.length + game.enemies.length * 0.5) / (game.spawnTotal + 0.001) : 0;
      $('progress').querySelector('i').style.width = Math.max(0, Math.min(100, done * 100)).toFixed(0) + '%';
    }
    if (game.boss) $('bossBar').querySelector('i').style.width = Math.max(0, game.boss.hp / game.boss.max * 100).toFixed(1) + '%';
    if (this.menu) this.refreshMenu(game);
    this.renderBars(game);
  }
  scrapPop() { const b = $('scrapBox'); b.classList.add('pop'); clearTimeout(this._sp); this._sp = setTimeout(() => b.classList.remove('pop'), 80); }
  shakeScrap() { const b = $('scrapBox'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
  hurt() { const v = $('vignette'); v.classList.add('hurt'); clearTimeout(this._h); this._h = setTimeout(() => v.classList.remove('hurt'), 60); }
  beaconHit() { const b = $('beaconBar'); b.classList.add('hit'); clearTimeout(this._bh); this._bh = setTimeout(() => b.classList.remove('hit'), 60); }
  bossBar(e, name) { $('bossBar').classList.toggle('hidden', !e); if (e) $('bossName').textContent = name; }
  combo(n) {
    const c = $('combo');
    if (!n) { c.classList.add('hidden'); return; }
    c.classList.remove('hidden'); c.textContent = n + 'x COMBO';
    c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
  }
  toast(msg, kind = '') {
    const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg;
    const box = $('toasts'); box.appendChild(t);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => t.remove(), 2200);
  }
  banner(t1, t2, kind) {
    const b = $('banner'); b.className = kind || '';
    b.querySelector('.t1').textContent = t1; b.querySelector('.t2').textContent = t2 || '';
    clearTimeout(this._bn1); clearTimeout(this._bn2);
    this._bn1 = setTimeout(() => b.classList.add('out'), 1900);
    this._bn2 = setTimeout(() => b.classList.add('hidden'), 2300);
  }
  preview(plan, game) {
    let h = '<h3>TONIGHT</h3>';
    for (const k of plan.keys) {
      h += `<div class="pv"><div class="g">${GATES[k].name.toUpperCase()} GATE</div><div class="chips">`;
      for (const t in plan.groups[k]) h += `<span class="chip">${this.img('e_' + t)}×${plan.groups[k][t]}</span>`;
      if (plan.boss && plan.bossSide === k) h += `<span class="chip boss">${this.img('e_' + plan.boss)}BOSS</span>`;
      h += '</div></div>';
    }
    const ins = Object.keys(plan.inside);
    if (ins.length) { h += '<div class="pv"><div class="g">INSIDE YOUR BASE</div><div class="chips">'; for (const t of ins) h += `<span class="chip">${this.img('e_' + t)}×${plan.inside[t]}</span>`; h += '</div></div>'; }
    for (const f of plan.fresh) h += `<div class="newE">${this.img('e_' + f)}<div><b>NEW: ${esc(ENEMY[f].name)}</b><br>${esc(ENEMY[f].desc)}</div></div>`;
    if (plan.boss) h += `<div class="newE">${this.img('e_' + plan.boss)}<div><b>BOSS: ${esc(ENEMY[plan.boss].name)}</b><br>${esc(ENEMY[plan.boss].desc)}</div></div>`;
    $('preview').innerHTML = h;
  }

  // ---------------------------------------------------------------- build bars (keyboard)
  renderBars(game, force) {
    const box = $('buildBars');
    if (!game.players) return;
    const key = game.players.map(p => p.sel).join(',') + '|' + game.scrap + '|' + game.night + '|' + game.phase + '|' + game.np;
    if (!force && key === this._barKey) return;
    this._barKey = key;
    if (game.phase !== 'dusk' && game.phase !== 'night') { box.innerHTML = ''; return; }
    let h = '';
    for (const p of game.players) {
      h += `<div class="bbar p${p.id + 1}"><div class="hd"><b>${game.np > 1 ? 'P' + (p.id + 1) : 'BUILD'}</b> · ${p.id ? 'K' : 'Q'} switch · ${p.id ? 'L' : 'E'} build</div><div class="items">`;
      BUILD_ORDER.forEach((k, n) => {
        const lock = !game.unlocked(k), c = game.price(BUILD[k].cost);
        h += `<div class="bi ${n === p.sel ? 'sel' : ''} ${lock ? 'lock' : ''} ${!lock && c > game.scrap ? 'poor' : ''}">${this.img(k)}<div class="c">${lock ? 'N' + UNLOCK[k] : c}</div></div>`;
      });
      h += '</div></div>';
    }
    box.innerHTML = h;
  }

  // ---------------------------------------------------------------- context menu
  openMenu(game, cell, player, screen) {
    this.menu = { cell, player, sel: 0, screen, key: '' };
    if (player != null && game.players[player]) game.players[player].menu = true;
    SFX.click();
    this.refreshMenu(game, true);
  }
  closeMenu(game) {
    if (this.menu && game && this.menu.player != null && game.players[this.menu.player]) game.players[this.menu.player].menu = false;
    if (this.menu && !game && this._game) for (const p of this._game.players || []) p.menu = false;
    this.menu = null; $('menuBox').classList.add('hidden');
  }
  menuOptions(game) {
    const m = this.menu, [i, j] = m.cell;
    const opts = [];
    const pl = m.player != null ? game.players[m.player] : null;
    let head;
    if (i === BX && j === BZ) {
      head = { icon: 'beacon', title: 'The Beacon', sub: Math.ceil(game.beacon.hp) + ' / ' + game.beacon.max + ' health', hp: game.beacon.hp / game.beacon.max };
      const rc = game.repairBeaconCost();
      if (rc > 0 && game.phase !== 'night') opts.push({ icon: 'beacon', label: 'Repair beacon', sub: 'Back to full health', cost: rc, act: () => game.repairBeacon() });
      const who = pl ? [pl] : game.players;
      for (const p of who) {
        if (game.np > 1) opts.push({ sec: 'PLAYER ' + (p.id + 1) + ' GUNS' }); else opts.push({ sec: 'YOUR GUNS' });
        for (const w of WEAPON_ORDER) {
          if (w === p.weapon) continue;
          const own = p.owned[w];
          if (!own && WEAPON_ORDER.indexOf(w) > WEAPON_ORDER.indexOf(p.weapon) + 2) continue;
          const W = WEAPON[w];
          opts.push({ icon: 'w_' + w, label: (own ? 'Equip ' : '') + W.name, sub: wDesc(w), cost: own ? 0 : game.price(W.cost), act: () => game.buyWeapon(p, w) });
        }
        if (p.mk < 2) opts.push({ icon: 'w_' + p.weapon, label: 'Gun upgrade Mk ' + ['II', 'III'][p.mk], sub: '+30% damage for every gun', cost: game.price(WEAPON_MK[p.mk + 1]), act: () => game.buyMk(p) });
      }
      return { head, opts };
    }
    const b = game.bmap[i + j * GW];
    if (b) {
      const D = BUILD[b.type];
      const lvName = b.lv === 4 ? D.branch[b.branch].name : b.type === 'wall' ? D.lvNames[b.lv - 1] : 'Level ' + b.lv;
      head = { icon: b.lv === 4 ? b.type + b.branch : b.type + (b.lv > 1 ? b.lv : ''), title: D.name, sub: lvName + ' · ' + Math.ceil(b.hp) + '/' + b.max + ' health', hp: b.hp / b.max };
      if (b.lv < 3) {
        const c = game.upgradeCost(b);
        opts.push({ icon: b.type + (b.lv + 1), label: 'Upgrade to level ' + (b.lv + 1), sub: upDesc(b.type, b.lv), cost: c, act: () => game.upgrade(b) });
        opts.push({ icon: b.type + 'A', label: 'At level 3: ' + D.branch.A.name + ' or ' + D.branch.B.name, sub: 'Two special versions to choose from', dis: true, info: true });
      } else if (b.lv === 3) {
        for (const k of ['A', 'B']) opts.push({ icon: b.type + k, label: D.branch[k].name, sub: D.branch[k].desc, cost: game.price(D.branch[k].cost), act: () => game.upgrade(b, k), branch: true });
      }
      const rc = game.repairCost(b);
      if (rc > 0) opts.push({ icon: 'workshop', label: 'Repair', sub: 'Back to full health', cost: rc, act: () => game.repair(b) });
      opts.push({ icon: b.type + (b.lv === 4 ? b.branch : b.lv > 1 ? b.lv : ''), label: 'Sell', sub: b.fresh ? 'Full refund (built this dusk)' : 'Get 60% back', cost: -game.sellValue(b), sell: true, act: () => { game.sell(b); this.closeMenu(game); } });
      return { head, opts };
    }
    head = { icon: null, title: 'Build here', sub: 'Pick a building' };
    for (const k of BUILD_ORDER) {
      const lock = !game.unlocked(k);
      opts.push({ icon: k, label: BUILD[k].name, sub: lock ? 'Unlocks on night ' + UNLOCK[k] : BUILD[k].desc, cost: game.price(BUILD[k].cost), dis: lock, act: () => { if (game.place(k, i, j, m.player)) { if (pl) pl.sel = BUILD_ORDER.indexOf(k); this.closeMenu(game); } } });
    }
    return { head, opts };
  }
  refreshMenu(game, force) {
    if (!this.menu) return;
    this._game = game;
    const { head, opts } = this.menuOptions(game);
    const sel = this.menu.sel;
    const key = JSON.stringify([head.title, head.sub, opts.map(o => [o.label, o.cost, o.dis]), sel, game.scrap]);
    if (!force && key === this.menu.key) return;
    this.menu.key = key;
    this.menu.opts = opts;
    const pl = this.menu.player;
    let h = `<div class="mh">${head.icon ? this.img(head.icon) : ''}<div><div class="tt">${esc(head.title)}${pl != null && game.np > 1 ? `<span class="who" style="background:${pl ? 'var(--p2)' : 'var(--p1)'};color:#111">P${pl + 1}</span>` : ''}</div><div class="st">${esc(head.sub)}</div></div><button class="x" data-x="1">✕</button></div>`;
    if (head.hp != null) h += `<div class="hpline"><i style="width:${(head.hp * 100).toFixed(0)}%"></i></div>`;
    let n = 0;
    opts.forEach((o, k) => {
      if (o.sec) { h += `<div class="menuSec">${esc(o.sec)}</div>`; return; }
      const poor = o.cost > 0 && o.cost > game.scrap;
      h += `<button class="mo ${o.dis ? 'dis' : ''} ${poor ? 'poor' : ''} ${o.sell ? 'sell' : ''} ${o.branch ? 'branch' : ''} ${k === this.selIndex(opts, sel) ? 'sel' : ''}" data-k="${k}">${o.icon ? this.img(o.icon) : ''}<span class="lb"><b>${esc(o.label)}${o.branch ? '<span class="tagA">SPECIAL</span>' : ''}</b><small>${esc(o.sub || '')}</small></span>${o.info ? '' : `<span class="cs">${o.cost < 0 ? '+' + (-o.cost) : o.cost === 0 ? 'FREE' : o.cost}${o.cost ? '<span class="gear"></span>' : ''}</span>`}</button>`;
      n++;
    });
    const box = $('menuBox');
    box.innerHTML = h;
    box.classList.remove('hidden');
    box.querySelectorAll('.mo').forEach(el => el.onclick = (ev) => { ev.stopPropagation(); this.pick(game, +el.dataset.k); });
    box.querySelector('[data-x]').onclick = (ev) => { ev.stopPropagation(); this.closeMenu(game); };
    this.place(game);
  }
  selIndex(opts, sel) { const act = opts.map((o, k) => (!o.sec && !o.info) ? k : -1).filter(k => k >= 0); return act.length ? act[((sel % act.length) + act.length) % act.length] : -1; }
  menuMove(game, d) { if (!this.menu) return; this.menu.sel += d; SFX.click(); this.refreshMenu(game, true); }
  menuConfirm(game) { if (!this.menu) return; const k = this.selIndex(this.menu.opts, this.menu.sel); if (k >= 0) this.pick(game, k); }
  pick(game, k) {
    const o = this.menu && this.menu.opts[k]; if (!o || o.dis || o.info) { SFX.deny(); return; }
    const before = this.menu;
    o.act();
    if (this.menu === before) this.refreshMenu(game, true);
  }
  place(game) {
    const box = $('menuBox');
    const [i, j] = this.menu.cell;
    const s = game.project(cx(i), 0.5, cz(j));
    const w = box.offsetWidth, h = box.offsetHeight, W = innerWidth, H = innerHeight;
    let x = s.x + 40, y = s.y - h / 2;
    if (x + w > W - 8) x = s.x - 40 - w;
    x = Math.max(8, Math.min(W - w - 8, x)); y = Math.max(8, Math.min(H - h - 8, y));
    box.style.left = x + 'px'; box.style.top = y + 'px';
  }

  // ---------------------------------------------------------------- reward cards
  cards(list, done) {
    this.cardList = list; this.cardDone = done; this.cardSel = 1;
    const box = $('cards');
    box.innerHTML = list.map((c, n) => {
      const R = RARITY[c.r];
      return `<button class="pc r${c.r}" style="--rc:${R.col};animation-delay:${n * 0.12}s" data-n="${n}"><div class="rar">${R.name.toUpperCase()}</div><div class="ico">${this.img(this.perkIcon[c.id])}</div><div class="nm">${esc(c.name)}</div><div class="tx">${esc(c.text)}</div><div class="lvl">${this._game && this._game.perk(c.id) ? 'You have ' + this._game.perk(c.id) : ''}</div></button>`;
    }).join('');
    $('cardsHint').innerHTML = document.body.classList.contains('touch') ? 'Tap a card' : 'Click a card, or use <kbd>A</kbd>/<kbd>D</kbd> + <kbd>E</kbd> (P2: <kbd>←</kbd>/<kbd>→</kbd> + <kbd>L</kbd>)';
    $('cardsOv').classList.remove('hidden');
    box.querySelectorAll('.pc').forEach(el => el.onclick = () => this.pickCard(+el.dataset.n));
    list.forEach((c, n) => setTimeout(() => SFX.card(c.r), 120 * n + 100));
    this.cardMove(0);
  }
  cardMove(d) {
    if (!this.cardList) return;
    this.cardSel = (this.cardSel + d + this.cardList.length) % this.cardList.length;
    $('cards').querySelectorAll('.pc').forEach((el, n) => el.classList.toggle('sel', n === this.cardSel));
    if (d) SFX.click();
  }
  pickCard(n) {
    if (!this.cardList) return;
    const c = this.cardList[n == null ? this.cardSel : n];
    this.cardList = null;
    $('cardsOv').classList.add('hidden');
    this.toast(c.name + ': ' + c.text, 'good');
    this.cardDone(c);
  }

  // ---------------------------------------------------------------- end screens
  over(win, game) {
    $('over').classList.remove('hidden');
    $('ovTitle').textContent = win ? 'THE BEACON HOLDS!' : 'THE BEACON FELL';
    $('ovSub').textContent = win ? 'You survived all ' + FINAL_NIGHT + ' nights. Keep going in endless mode?' : 'You survived ' + Math.max(0, game.night - 1) + (game.night - 1 === 1 ? ' night' : ' nights') + '.';
    const s = game.stats;
    $('ovStats').innerHTML = `<div><b>${Math.max(0, win ? game.night : game.night - 1)}</b>NIGHTS</div><div><b>${s.kills}</b>ZOMBIES</div><div><b>${s.built}</b>BUILDINGS</div><div><b>${s.scrap}</b>SCRAP COLLECTED</div>`;
    $('bEndless').classList.toggle('hidden', !win);
  }
}

function wDesc(w) {
  return { pistol: 'Reliable all-rounder', smg: 'Sprays bullets fast', shotgun: 'Big hits up close, knocks back', rifle: 'Long range, goes through 4 zombies', launcher: 'Explosive rockets' }[w];
}
function upDesc(t, lv) {
  const D = BUILD[t];
  if (t === 'wall') return D.lvNames[lv] + ': ' + D.hp[lv] + ' health';
  if (D.dmg && D.rate) return 'Damage ' + D.dmg[lv - 1] + ' → ' + D.dmg[lv] + ', more range';
  if (D.dmg) return 'Damage ' + D.dmg[lv - 1] + ' → ' + D.dmg[lv];
  if (D.slow) return 'Slow ' + Math.round(D.slow[lv - 1] * 100) + '% → ' + Math.round(D.slow[lv] * 100) + '%, wider light';
  if (D.heal) return 'Repairs ' + D.heal[lv - 1] + ' → ' + D.heal[lv] + ' per second';
  return 'Stronger';
}
