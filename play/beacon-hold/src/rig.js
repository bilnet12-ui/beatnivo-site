// Beacon Hold – zombies drawn with a handful of instanced meshes (one draw call per part shape)
import * as THREE from 'three';
import { G, glow } from './art.js';

const SKINS = ['#7fa36a', '#8fae77', '#6f9460', '#93a982', '#7b9a7e'];
const SHIRTS = ['#8a4b3a', '#3f5a7a', '#a08038', '#5d3f6b', '#4f6b4a', '#7a6a5a', '#9a5a6a'];
const PANTS = ['#3b3a4a', '#4a3d33', '#2f3a4a', '#4b4b3b'];
const pick = a => a[(Math.random() * a.length) | 0];

// look per type: sizes relative to a 1.0 unit tall shambler
export const LOOK = {
  shambler: { s: 1, lean: 0.15, eyes: '#ff6a3d' },
  runner: { s: 0.92, lean: 0.55, thin: 0.8, eyes: '#ffe14a' },
  spitter: { s: 1.0, lean: 0.4, sac: '#a8ff4a', eyes: '#c6ff4a', skin: ['#7d9d5a', '#89a65e'] },
  brute: { s: 1.75, lean: 0.25, bulk: 1.5, eyes: '#ff3b2f', skin: ['#8a8a9a', '#7c7f94'], shirt: ['#4a3a3a', '#3a3a4a'] },
  bloater: { s: 1.15, lean: 0, belly: '#c7d38a', eyes: '#ffb03b', skin: ['#b6c27e', '#a9b874'] },
  bat: { s: 0.9, fly: true, eyes: '#ff4af0' },
  ironclad: { s: 1.12, lean: 0.12, armor: true, eyes: '#4af0ff' },
  burrower: { s: 0.95, lean: 0.6, eyes: '#ffe14a', skin: ['#8a7356', '#7d6a50'], shirt: ['#5a4632'] },
  crawler: { s: 0.55, lean: 1.2, eyes: '#ff6a3d', skin: ['#9fb07a'] },
  gravemaw: { s: 2.7, lean: 0.3, bulk: 1.6, eyes: '#ff2a1a', skin: ['#6d6f86'], shirt: ['#2a2230'], crown: '#c9c0a8' },
  broodmother: { s: 2.6, lean: 0.2, belly: '#a2c25a', sac: '#d4ff6a', eyes: '#d6ff3a', skin: ['#7e9a52'], shirt: ['#4b3a2a'], crown: '#a2c25a' },
  colossus: { s: 3.4, lean: 0.2, bulk: 1.8, armor: true, eyes: '#ff8a1a', skin: ['#6b6f7d'], shirt: ['#3d3f4a'], crown: '#ff8a1a' },
};

export function dressEnemy(e) {
  const L = LOOK[e.type];
  e.look = L;
  e.cSkin = new THREE.Color(pick(L.skin || SKINS));
  e.cShirt = new THREE.Color(pick(L.shirt || SHIRTS));
  e.cPants = new THREE.Color(pick(PANTS));
  if (e.type === 'bat') { e.cSkin.set('#4a3560'); e.cShirt.set('#2f2440'); }
  e.cArmor = new THREE.Color('#8b93a3');
  e.phase = Math.random() * 10;
}

const _m = new THREE.Matrix4(), _base = new THREE.Matrix4(), _l = new THREE.Matrix4(), _t = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const WHITE = new THREE.Color('#ffffff'), ICE = new THREE.Color('#bfe9ff'), FIRE = new THREE.Color('#ff9a4a');

export class Rig {
  constructor(scene, cap = 320) {
    this.box = new THREE.InstancedMesh(G.box, new THREE.MeshLambertMaterial({ flatShading: true, emissive: '#2a3340' }), cap * 11);
    this.sph = new THREE.InstancedMesh(G.ico, new THREE.MeshLambertMaterial({ flatShading: true }), cap);
    this.eye = new THREE.InstancedMesh(G.box, glow('#ffffff'), cap * 2);
    this.bars = new THREE.InstancedMesh(G.box, new THREE.MeshBasicMaterial({ toneMapped: false }), cap * 2 + 400);
    for (const m of [this.box, this.sph, this.eye, this.bars]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.setColorAt(0, WHITE); scene.add(m); }
    this.box.castShadow = true; this.sph.castShadow = true;
    this.nb = 0; this.ns = 0; this.ne = 0; this.nbar = 0;
  }
  begin() { this.nb = 0; this.ns = 0; this.ne = 0; this.nbar = 0; }
  end() {
    for (const [m, n] of [[this.box, this.nb], [this.sph, this.ns], [this.eye, this.ne], [this.bars, this.nbar]]) {
      m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
  // limb: joint position, rotation (x pitch, z roll), size; pivot at the top of the box
  part(mesh, which, jx, jy, jz, rx, ry, rz, sx, sy, sz, col, pivotTop) {
    _e.set(rx, ry, rz); _q.setFromEuler(_e);
    _v.set(jx, jy, jz); _s.set(1, 1, 1);
    _l.compose(_v, _q, _s);
    if (pivotTop) { _t.makeTranslation(0, -sy / 2, 0); _l.multiply(_t); }
    _t.makeScale(sx, sy, sz); _l.multiply(_t);
    _m.multiplyMatrices(_base, _l);
    let i;
    if (which === 0) { if (this.nb >= this.box.instanceMatrix.count) return; i = this.nb++; }
    else if (which === 1) { if (this.ns >= this.sph.instanceMatrix.count) return; i = this.ns++; }
    else { if (this.ne >= this.eye.instanceMatrix.count) return; i = this.ne++; }
    mesh.setMatrixAt(i, _m); mesh.setColorAt(i, col);
  }
  bar(x, y, z, w, frac, col) {
    if (this.nbar + 2 > this.bars.instanceMatrix.count) return;
    _q.identity();
    _m.compose(_v.set(x, y, z), _q, _s.set(w + 0.08, 0.14, 0.05)); this.bars.setMatrixAt(this.nbar, _m); this.bars.setColorAt(this.nbar++, _c.set('#14161d'));
    const fw = Math.max(0.001, w * frac);
    _m.compose(_v.set(x - w / 2 + fw / 2, y, z + 0.03), _q, _s.set(fw, 0.09, 0.05)); this.bars.setMatrixAt(this.nbar, _m); this.bars.setColorAt(this.nbar++, _c.set(col));
  }
  enemy(e, t) {
    const L = e.look, s = L.s * (e.scaleMul || 1) * 1.3;
    const tint = e.flash > 0 ? WHITE : e.frozen > 0 ? ICE : null;
    const burn = e.burn > 0 && ((t * 20) | 0) % 2 === 0;
    const mix = (c) => tint ? tint : burn ? _c.copy(c).lerp(FIRE, 0.5) : c;
    const skin = mix(e.cSkin).clone(), shirt = mix(e.cShirt).clone(), pants = mix(e.cPants).clone(), armor = mix(e.cArmor).clone();
    const y0 = (e.y || 0) + (e.rise != null ? e.rise : 0);
    _e.set(0, e.rot, 0); _q.setFromEuler(_e);
    _base.compose(_v.set(e.x, y0, e.z), _q, _s.set(s, s, s));
    const ph = e.frozen > 0 ? e.phase : e.phase;
    const walk = Math.sin(ph * 2), walk2 = Math.cos(ph * 2);
    const atk = e.atkAnim > 0 ? Math.sin((1 - e.atkAnim / 0.35) * Math.PI) : 0;
    if (L.fly) {
      const flap = Math.sin(t * 22 + e.phase) * 0.8;
      this.part(this.box, 0, 0, 0, 0, 0.3, 0, 0, 0.34, 0.3, 0.5, skin);
      this.part(this.box, 0, 0, 0.16, 0.25, 0, 0, 0, 0.28, 0.26, 0.26, skin);
      this.part(this.box, 0, -0.17, 0.08, 0, 0, 0, 0.3 + flap, 0.7, 0.05, 0.4, shirt, false);
      this.part(this.box, 0, 0.17, 0.08, 0, 0, 0, -0.3 - flap, 0.7, 0.05, 0.4, shirt, false);
      // wings: shift outward
      this.part(this.box, 0, -0.55, 0.08 + flap * 0.25, 0, 0, 0, 0.3 + flap, 0.5, 0.04, 0.3, shirt);
      this.part(this.box, 0, 0.55, 0.08 + flap * 0.25, 0, 0, 0, -0.3 - flap, 0.5, 0.04, 0.3, shirt);
      const ec = _c.set(L.eyes);
      this.part(this.eye, 2, -0.07, 0.2, 0.39, 0, 0, 0, 0.06, 0.06, 0.03, ec);
      this.part(this.eye, 2, 0.07, 0.2, 0.39, 0, 0, 0, 0.06, 0.06, 0.03, ec);
      return;
    }
    const bulk = L.bulk || 1, thin = L.thin || 1, lean = L.lean || 0;
    const bob = Math.abs(walk) * 0.04;
    const hip = 0.5;
    const tw = 0.44 * bulk * thin, td = 0.28 * bulk;
    // legs
    const legLen = L.belly ? 0.38 : 0.5;
    const hy = L.belly ? 0.38 : hip;
    this.part(this.box, 0, -0.11 * bulk, hy + bob, 0, walk * 0.6, 0, 0, 0.17 * bulk, legLen, 0.18 * bulk, pants, true);
    this.part(this.box, 0, 0.11 * bulk, hy + bob, 0, -walk * 0.6, 0, 0, 0.17 * bulk, legLen, 0.18 * bulk, pants, true);
    // torso (leaning)
    const ty = hy + bob + 0.25;
    this.part(this.box, 0, 0, ty, 0.02, lean, 0, walk2 * 0.06, tw, 0.5, td, shirt, false);
    const lz = Math.sin(lean) * 0.3, ly = Math.cos(lean) * 0.3;
    // belly / sac
    if (L.belly) this.part(this.sph, 1, 0, ty, 0.12, 0, 0, 0, 0.78, 0.72, 0.72, mix(_c.set(L.belly)).clone());
    if (L.sac) this.part(this.sph, 1, 0, ty + 0.25, -0.22, 0, 0, 0, 0.42, 0.42, 0.38, mix(_c.set(L.sac)).clone());
    // head
    const hy2 = ty + ly + 0.14, hz = lz + 0.03;
    const hs = L.bulk ? 0.3 : 0.34;
    this.part(this.box, 0, 0, hy2, hz, lean * 0.3 - atk * 0.3, 0, Math.sin(ph * 0.7) * 0.18, hs, hs, hs, skin, false);
    if (L.armor) {
      this.part(this.box, 0, 0, hy2 + 0.08, hz, 0, 0, 0, hs + 0.06, hs * 0.6, hs + 0.06, armor, false);
      this.part(this.box, 0, 0, ty, 0.04, lean, 0, 0, tw + 0.06, 0.36, td + 0.06, armor, false);
    }
    if (L.crown) for (let i = -1; i <= 1; i++) this.part(this.box, 0, i * 0.1, hy2 + hs * 0.6, hz, 0, 0, i * 0.3, 0.06, 0.16, 0.06, mix(_c.set(L.crown)).clone(), false);
    // eyes
    const ec = _c.set(L.eyes);
    const ez = hz + hs / 2 + 0.005;
    this.part(this.eye, 2, -0.075, hy2 + 0.03, ez, 0, 0, 0, 0.07, 0.05, 0.02, ec);
    this.part(this.eye, 2, 0.075, hy2 + 0.03, ez, 0, 0, 0, 0.07, 0.05, 0.02, ec);
    // arms reach forward like a zombie, smash when attacking
    const ay = ty + ly * 0.8, az = lz * 0.8;
    const reach = -1.35 - atk * 1.2 + (e.type === 'runner' ? 0.9 : 0);
    const aw = 0.13 * bulk * (L.bulk ? 1.2 : 1);
    const al = 0.5 * (L.bulk ? 1.15 : 1);
    this.part(this.box, 0, -(tw / 2 + aw / 2), ay, az, reach + walk * 0.25, 0, -0.08, aw, al, aw, skin, true);
    this.part(this.box, 0, (tw / 2 + aw / 2), ay, az, reach - walk * 0.25, 0, 0.08, aw, al, aw, skin, true);
    if (e.type === 'burrower' || e.type === 'brute' || e.type === 'gravemaw') {
      // claws / fists
      const fz = az + Math.sin(-reach) * al, fy = ay - Math.cos(-reach) * al;
      this.part(this.box, 0, -(tw / 2 + aw / 2), fy, fz, 0, 0, 0, aw * 1.4, aw * 1.4, aw * 1.4, skin, false);
      this.part(this.box, 0, (tw / 2 + aw / 2), fy, fz, 0, 0, 0, aw * 1.4, aw * 1.4, aw * 1.4, skin, false);
    }
  }
}
