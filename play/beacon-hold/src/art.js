// Beacon Hold – procedural low-poly art. Every model is built from primitives with baked vertex colours.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const MAT = {
  vc: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  vcGhost: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false }),
};
const glowCache = {};
export function glow(col, op = 1) {
  const k = col + ':' + op;
  if (!glowCache[k]) glowCache[k] = new THREE.MeshBasicMaterial({ color: col, transparent: op < 1, opacity: op, toneMapped: false });
  return glowCache[k];
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
export const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cyl8: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
  cyl12: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cone4: new THREE.ConeGeometry(0.5, 1, 4),
  cone6: new THREE.ConeGeometry(0.5, 1, 6),
  cone8: new THREE.ConeGeometry(0.5, 1, 8),
  ico: new THREE.IcosahedronGeometry(0.5, 0),
  dode: new THREE.DodecahedronGeometry(0.5, 0),
  oct: new THREE.OctahedronGeometry(0.5, 0),
  sph: new THREE.SphereGeometry(0.5, 10, 8),
  torus: new THREE.TorusGeometry(0.5, 0.08, 6, 16),
};
// part: [geo, color, pos[3], scale[3] | number, rot[3]?]
export function bake(parts, jitter = 0) {
  const geos = [];
  for (const pt of parts) {
    const [geo, col, pos, sc, rot] = pt;
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    _e.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0);
    _q.setFromEuler(_e);
    if (typeof sc === 'number') _s.set(sc, sc, sc); else _s.set(sc[0], sc[1], sc[2]);
    _p.set(pos[0], pos[1], pos[2]);
    _m.compose(_p, _q, _s);
    g.applyMatrix4(_m);
    const n = g.attributes.position.count, arr = new Float32Array(n * 3);
    _c.set(col);
    for (let i = 0; i < n; i += 3) {
      // per-face tint for a hand made feel
      const j = jitter ? 1 + (Math.random() - 0.5) * jitter : 1;
      for (let k = 0; k < 3; k++) { arr[(i + k) * 3] = _c.r * j; arr[(i + k) * 3 + 1] = _c.g * j; arr[(i + k) * 3 + 2] = _c.b * j; }
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    g.deleteAttribute('uv');
    geos.push(g);
  }
  const out = mergeGeometries(geos, false);
  out.computeBoundingSphere();
  return out;
}
export function mesh(geo, mat = MAT.vc, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}
const R = (a, b) => a + Math.random() * (b - a);

// ---------------- Environment ----------------
export function pineGeo(h = 1) {
  const greens = ['#1f4a3a', '#24553f', '#1b3f36', '#2a5e44'];
  const g = greens[(Math.random() * greens.length) | 0];
  return bake([
    [G.cyl6, '#4a3324', [0, 0.4 * h, 0], [0.32 * h, 0.8 * h, 0.32 * h]],
    [G.cone6, g, [0, 1.3 * h, 0], [1.9 * h, 1.4 * h, 1.9 * h], [0, R(0, 1), 0]],
    [G.cone6, g, [0, 2.1 * h, 0], [1.5 * h, 1.3 * h, 1.5 * h], [0, R(0, 1), 0]],
    [G.cone6, g, [0, 2.85 * h, 0], [1.0 * h, 1.2 * h, 1.0 * h], [0, R(0, 1), 0]],
    [G.cone6, '#dfe8f0', [0, 3.42 * h, 0], [0.32 * h, 0.3 * h, 0.32 * h]],
  ], 0.18);
}
export function deadTreeGeo() {
  const c = '#3b2f2a';
  return bake([
    [G.cyl6, c, [0, 1.2, 0], [0.35, 2.4, 0.35]],
    [G.cyl6, c, [0.35, 2.0, 0], [0.16, 1.1, 0.16], [0, 0, -0.8]],
    [G.cyl6, c, [-0.3, 1.6, 0.1], [0.14, 0.9, 0.14], [0.3, 0, 0.9]],
    [G.cyl6, c, [0.1, 2.6, -0.2], [0.12, 0.8, 0.12], [-0.6, 0, 0.2]],
  ], 0.2);
}
export function rockGeo(s = 1) {
  const c = ['#4b5160', '#565c6b', '#3f4452'][(Math.random() * 3) | 0];
  return bake([
    [G.dode, c, [0, 0.35 * s, 0], [1.4 * s, 0.9 * s, 1.1 * s], [R(0, 3), R(0, 3), 0]],
    [G.dode, c, [0.5 * s, 0.2 * s, 0.3 * s], [0.7 * s, 0.5 * s, 0.6 * s], [R(0, 3), R(0, 3), 0]],
  ], 0.25);
}
export function graveGeo() {
  const c = '#6c7383';
  const t = Math.random() < 0.5;
  const parts = t
    ? [[G.box, c, [0, 0.55, 0], [0.7, 1.1, 0.22]], [G.cyl12, c, [0, 1.1, 0], [0.7, 0.22, 0.7], [Math.PI / 2, 0, 0]]]
    : [[G.box, '#5d5148', [0, 0.7, 0], [0.16, 1.4, 0.16]], [G.box, '#5d5148', [0, 1.0, 0], [0.8, 0.16, 0.16]]];
  parts.push([G.box, '#3a2f2a', [0, 0.03, 0.5], [0.8, 0.08, 1.0]]);
  return bake(parts, 0.15);
}
export function fenceGeo(len = 2) {
  const c = '#5a4232', c2 = '#4a3628';
  return bake([
    [G.box, c, [-len / 2 + 0.1, 0.55, 0], [0.18, 1.1, 0.18]],
    [G.box, c, [len / 2 - 0.1, 0.55, 0], [0.18, 1.1, 0.18]],
    [G.box, c2, [0, 0.75, 0], [len, 0.14, 0.08], [0, 0, R(-0.06, 0.06)]],
    [G.box, c2, [0, 0.38, 0], [len, 0.14, 0.08], [0, 0, R(-0.08, 0.08)]],
  ], 0.2);
}
export function lampPostGeo() {
  return bake([
    [G.cyl6, '#2c2f38', [0, 1.1, 0], [0.14, 2.2, 0.14]],
    [G.box, '#2c2f38', [0.25, 2.2, 0], [0.6, 0.08, 0.08]],
    [G.box, '#2c2f38', [0.5, 2.0, 0], [0.32, 0.1, 0.32]],
  ]);
}

// ---------------- Beacon ----------------
export function makeBeacon() {
  const g = new THREE.Group();
  const stone = '#7a8194', dark = '#555b6b';
  const base = mesh(bake([
    [G.cyl8, dark, [0, 0.2, 0], [3.6, 0.4, 3.6], [0, Math.PI / 8, 0]],
    [G.cyl8, stone, [0, 0.55, 0], [2.9, 0.35, 2.9], [0, Math.PI / 8, 0]],
    [G.cyl8, '#8d94a8', [0, 0.85, 0], [2.2, 0.3, 2.2], [0, Math.PI / 8, 0]],
    ...[0, 1, 2, 3].map(i => {
      const a = i * Math.PI / 2 + Math.PI / 4;
      return [G.box, stone, [Math.cos(a) * 1.25, 1.6, Math.sin(a) * 1.25], [0.32, 1.9, 0.32], [0, -a, 0]];
    }),
    ...[0, 1, 2, 3].map(i => {
      const a = i * Math.PI / 2 + Math.PI / 4;
      return [G.cone4, '#9aa2b5', [Math.cos(a) * 1.25, 2.7, Math.sin(a) * 1.25], [0.42, 0.4, 0.42], [0, -a + Math.PI / 4, 0]];
    }),
    [G.cyl8, '#30343f', [0, 1.05, 0], [1.1, 0.25, 1.1]],
  ], 0.12));
  g.add(base);
  const crystal = new THREE.Mesh(G.oct, glow('#7ff6ff'));
  crystal.scale.set(1.0, 1.7, 1.0); crystal.position.y = 2.45;
  g.add(crystal);
  const inner = new THREE.Mesh(G.oct, glow('#d8fdff'));
  inner.scale.set(0.45, 0.85, 0.45); inner.position.y = 2.45;
  g.add(inner);
  const ring1 = new THREE.Mesh(G.torus, glow('#46c8ff', 0.85));
  ring1.scale.setScalar(2.3); ring1.position.y = 2.45; ring1.rotation.x = Math.PI / 2;
  const ring2 = ring1.clone(); ring2.scale.setScalar(1.8);
  g.add(ring1, ring2);
  g.userData = { crystal, inner, ring1, ring2 };
  return g;
}

// ---------------- Buildings ----------------
const LVCOL = ['#8a6a48', '#8f95a3', '#5f6878', '#e2b23f'];
function pips(lv, y = 0.42, z = 0.92) {
  const out = [];
  const n = Math.min(lv, 3);
  for (let i = 0; i < n; i++) out.push([G.box, '#ffcf4a', [(i - (n - 1) / 2) * 0.26, y, z], [0.16, 0.16, 0.06]]);
  if (lv >= 4) out.push([G.oct, '#ffcf4a', [0, y + 0.3, z], [0.3, 0.3, 0.12]]);
  return out;
}
function turretBase(lv, top = 0.6) {
  const stone = lv >= 3 ? '#5d6575' : lv === 2 ? '#7c8393' : '#6e5a45';
  const trim = lv >= 3 ? '#3b4250' : lv === 2 ? '#5b6170' : '#53412f';
  return [
    [G.box, trim, [0, 0.12, 0], [1.8, 0.24, 1.8]],
    [G.cyl8, stone, [0, 0.4, 0], [1.5, top - 0.1, 1.5], [0, Math.PI / 8, 0]],
    [G.cyl8, trim, [0, top, 0], [1.25, 0.14, 1.25], [0, Math.PI / 8, 0]],
    ...pips(lv, 0.35, 0.78),
  ];
}

export function wallModel(lv, branch) {
  const parts = [];
  if (lv === 1) {
    for (let i = 0; i < 5; i++) {
      const x = -0.76 + i * 0.38, h = R(1.25, 1.6);
      parts.push([G.cyl6, i % 2 ? '#7a5638' : '#8a6340', [x, h / 2, 0], [0.36, h, 0.36]]);
      parts.push([G.cone6, '#9c7650', [x, h + 0.16, 0], [0.36, 0.32, 0.36]]);
    }
    parts.push([G.box, '#5b3f29', [0, 0.95, 0.2], [1.95, 0.16, 0.1]]);
    parts.push([G.box, '#5b3f29', [0, 0.45, 0.2], [1.95, 0.16, 0.1]]);
    parts.push([G.box, '#5b3f29', [0, 0.95, -0.2], [1.95, 0.16, 0.1]]);
  } else if (lv === 2) {
    for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) {
      const off = r % 2 ? 0.3 : 0;
      const x = -0.65 + i * 0.65 + off - 0.15;
      parts.push([G.box, ['#878d9b', '#7a8090', '#9197a6'][(i + r) % 3], [x, 0.25 + r * 0.48, 0], [0.62, 0.44, 0.9]]);
    }
    parts.push([G.box, '#9ba1af', [0, 1.55, 0], [1.98, 0.18, 1.0]]);
  } else {
    const dark = branch === 'B' ? '#3e5a52' : '#4a5262';
    parts.push([G.box, dark, [0, 0.8, 0], [1.98, 1.6, 0.9]]);
    parts.push([G.box, '#2f3541', [0, 0.1, 0], [2.0, 0.2, 1.1]]);
    parts.push([G.box, '#ffc53d', [0, 1.62, 0], [2.0, 0.12, 0.95]]);
    for (let i = 0; i < 4; i++) parts.push([G.box, '#1d2129', [-0.75 + i * 0.5, 1.62, 0], [0.18, 0.13, 0.97], [0, 0, 0.5]]);
    for (let i = 0; i < 4; i++) for (const zz of [0.46, -0.46]) parts.push([G.box, '#8b93a3', [-0.75 + i * 0.5, 1.15, zz], [0.1, 0.1, 0.04]]);
    if (branch === 'A') for (let i = 0; i < 4; i++) for (const zz of [0.55, -0.55]) parts.push([G.cone4, '#c7ced9', [-0.72 + i * 0.48, 0.8, zz + Math.sign(zz) * 0.2], [0.22, 0.6, 0.22], [Math.sign(zz) * Math.PI / 2, 0, 0]]);
    if (branch === 'B') { parts.push([G.box, '#5f8a7c', [0, 1.85, 0], [1.6, 0.3, 0.7]]); parts.push([G.box, '#7de3b0', [0, 0.8, 0.47], [0.5, 0.5, 0.05]]); }
  }
  return bake(parts, 0.12);
}

export function boltModel(lv, branch) {
  const base = bake(turretBase(lv), 0.1);
  const metal = lv >= 3 ? '#7c8597' : '#8a6a48', acc = branch === 'A' ? '#e24b3b' : branch === 'B' ? '#3b8de2' : '#d8a23a';
  const hp = [
    [G.box, '#3a3f4b', [0, 0.25, 0], [0.7, 0.5, 0.7]],
    [G.box, metal, [0, 0.55, 0.1], [0.55, 0.35, 1.3]],
    [G.box, acc, [0, 0.76, -0.2], [0.45, 0.08, 0.6]],
  ];
  if (branch === 'A') {
    for (const s of [-0.16, 0.16]) for (const t of [-0.07, 0.07]) hp.push([G.cyl6, '#2a2e36', [s + t, 0.55 + t, 0.95], [0.1, 0.9, 0.1], [Math.PI / 2, 0, 0]]);
    hp.push([G.cyl8, '#4a505e', [0, 0.55, 0.55], [0.5, 0.25, 0.5], [Math.PI / 2, 0, 0]]);
  } else if (branch === 'B') {
    hp.push([G.cyl6, '#2a2e36', [0, 0.6, 1.2], [0.14, 1.8, 0.14], [Math.PI / 2, 0, 0]]);
    hp.push([G.box, '#2a2e36', [0, 0.95, 0.2], [0.12, 0.2, 0.5]]);
    hp.push([G.cyl8, '#3b8de2', [0, 1.05, 0.2], [0.18, 0.5, 0.18], [Math.PI / 2, 0, 0]]);
  } else {
    hp.push([G.box, '#5b3f29', [0, 0.62, 0.7], [1.5, 0.1, 0.12], [0, 0, 0]]);
    hp.push([G.box, '#5b3f29', [-0.7, 0.62, 0.55], [0.1, 0.1, 0.35]]);
    hp.push([G.box, '#5b3f29', [0.7, 0.62, 0.55], [0.1, 0.1, 0.35]]);
    hp.push([G.box, '#d9d9d9', [0, 0.75, 0.6], [0.06, 0.06, 1.1]]);
    if (lv >= 2) hp.push([G.box, '#d9d9d9', [0.15, 0.75, 0.6], [0.06, 0.06, 1.1]]);
    if (lv >= 3) hp.push([G.box, '#d9d9d9', [-0.15, 0.75, 0.6], [0.06, 0.06, 1.1]]);
  }
  const head = bake(hp, 0.1);
  return { base, head, headY: 0.65 };
}
export function mortarModel(lv, branch) {
  const base = bake(turretBase(lv, 0.45), 0.1);
  const tube = branch === 'B' ? '#8a3a28' : branch === 'A' ? '#4d5d3a' : lv >= 3 ? '#4a5262' : '#5d6470';
  const hp = [
    [G.box, '#3a3f4b', [0, 0.18, 0], [1.0, 0.35, 1.0]],
    [G.cyl12, tube, [0, 0.75, 0.25], [0.62, 1.2, 0.62], [-0.6, 0, 0]],
    [G.cyl12, '#2a2e36', [0, 1.25, 0.55], [0.72, 0.18, 0.72], [-0.6, 0, 0]],
    [G.box, '#2f3541', [0.42, 0.45, 0], [0.12, 0.6, 0.5]],
    [G.box, '#2f3541', [-0.42, 0.45, 0], [0.12, 0.6, 0.5]],
  ];
  if (branch === 'A') for (let i = 0; i < 3; i++) hp.push([G.sph, '#4d5d3a', [-0.3 + i * 0.3, 0.45, -0.55], 0.26]);
  if (branch === 'B') hp.push([G.cyl8, '#e8642a', [0, 0.5, -0.6], [0.4, 0.6, 0.4]]);
  const head = bake(hp, 0.1);
  return { base, head, headY: 0.5 };
}
export function frostModel(lv, branch) {
  const parts = [
    ...turretBase(lv, 0.4),
    [G.cyl6, '#3b4250', [0, 1.1, 0], [0.22, 1.4, 0.22]],
    [G.cyl8, '#5a6476', [0, 1.85, 0], [0.9, 0.12, 0.9]],
    [G.cyl8, '#5a6476', [0, 2.6, 0], [0.7, 0.12, 0.7]],
    [G.cone8, '#3d4656', [0, 2.85, 0], [0.8, 0.4, 0.8]],
    ...[0, 1, 2, 3].map(i => { const a = i * Math.PI / 2; return [G.box, '#3d4656', [Math.cos(a) * 0.36, 2.22, Math.sin(a) * 0.36], [0.07, 0.7, 0.07]]; }),
  ];
  if (branch === 'A') parts.push([G.oct, '#bde9ff', [0, 3.3, 0], [0.4, 0.6, 0.4]]);
  if (branch === 'B') for (let i = 0; i < 3; i++) { const a = i * 2.1; parts.push([G.cone4, '#9fd8ff', [Math.cos(a) * 0.55, 0.7, Math.sin(a) * 0.55], [0.25, 0.7, 0.25], [Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4]]); }
  const g = bake(parts, 0.1);
  return { base: g, glowY: 2.22, glowCol: branch === 'B' ? '#7fd0ff' : '#a8f0ff' };
}
export function teslaModel(lv, branch) {
  const coil = branch === 'B' ? '#d2a33a' : '#b87333';
  const parts = [
    ...turretBase(lv, 0.4),
    [G.cyl8, '#3b4250', [0, 1.2, 0], [0.5, 1.6, 0.5]],
  ];
  const n = 3 + Math.min(lv, 3);
  for (let i = 0; i < n; i++) parts.push([G.cyl12, coil, [0, 0.6 + i * (1.3 / n), 0], [0.85 - i * 0.05, 0.1, 0.85 - i * 0.05]]);
  parts.push([G.cyl8, '#2a2e36', [0, 2.05, 0], [0.3, 0.3, 0.3]]);
  if (branch === 'A') for (let i = 0; i < 3; i++) { const a = i * 2.1; parts.push([G.cyl6, '#3b4250', [Math.cos(a) * 0.5, 2.2, Math.sin(a) * 0.5], [0.08, 0.7, 0.08], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]]); }
  const g = bake(parts, 0.1);
  return { base: g, glowY: 2.45, glowCol: branch === 'B' ? '#ffe46b' : '#c58bff' };
}
export function spikesModel(lv, branch) {
  const plate = branch === 'B' ? '#1d1a17' : '#4a4f5c';
  const parts = [[G.box, plate, [0, 0.06, 0], [1.8, 0.12, 1.8]], [G.box, '#33363f', [0, 0.07, 0], [1.6, 0.13, 1.6]]];
  const n = lv >= 2 ? 4 : 3;
  const tip = branch === 'A' ? '#d2d8e2' : lv >= 3 ? '#b8c0cc' : '#9aa1ad';
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = (i - (n - 1) / 2) * (1.4 / n), z = (j - (n - 1) / 2) * (1.4 / n);
    parts.push([G.cone4, tip, [x, 0.36, z], [0.2, 0.5 + (lv * 0.06), 0.2], [0, Math.PI / 4, 0]]);
  }
  if (branch === 'A') parts.push([G.cyl12, '#c3c9d3', [0, 0.25, 0], [1.4, 0.06, 1.4], [0, 0, 0]]);
  if (branch === 'B') parts.push([G.cyl12, '#121110', [0, 0.14, 0], [1.5, 0.04, 1.5]]);
  return bake(parts, 0.1);
}
export function workshopModel(lv, branch) {
  const wood = lv >= 3 ? '#6f5b48' : '#7a5638', roof = branch === 'A' ? '#2f7fb3' : branch === 'B' ? '#b34a2f' : lv >= 2 ? '#a0453a' : '#8f4a2c';
  const parts = [
    [G.box, '#3a3f4b', [0, 0.1, 0], [1.9, 0.2, 1.9]],
    [G.box, wood, [0, 0.75, -0.1], [1.5, 1.1, 1.3]],
    [G.box, roof, [0.0, 1.5, -0.1], [1.75, 0.12, 1.0], [0.55, 0, 0]],
    [G.box, roof, [0.0, 1.5, -0.1], [1.75, 0.12, 1.0], [-0.55, 0, 0]],
    [G.box, '#2b2520', [0, 0.6, 0.56], [0.5, 0.8, 0.05]],
    [G.box, '#555b6b', [0.6, 0.42, 0.75], [0.5, 0.25, 0.3]],
    [G.box, '#555b6b', [0.6, 0.25, 0.75], [0.2, 0.25, 0.2]],
    [G.cyl8, '#ffcf4a', [-0.45, 1.25, 0.6], [0.5, 0.08, 0.5], [Math.PI / 2, 0, 0]],
    [G.box, '#3b4250', [-0.6, 1.95, -0.3], [0.25, 0.7, 0.25]],
    ...pips(lv, 0.32, 0.98),
  ];
  return bake(parts, 0.12);
}

export function buildModel(type, lv, branch) {
  switch (type) {
    case 'wall': return { base: wallModel(lv, branch) };
    case 'bolt': return boltModel(lv, branch);
    case 'mortar': return mortarModel(lv, branch);
    case 'frost': return frostModel(lv, branch);
    case 'tesla': return teslaModel(lv, branch);
    case 'spikes': return { base: spikesModel(lv, branch) };
    case 'workshop': return { base: workshopModel(lv, branch) };
  }
}

// ---------------- Players ----------------
export function playerParts(col, col2) {
  const skin = '#e8b48f';
  return {
    torso: bake([[G.box, col, [0, 0, 0], [0.62, 0.62, 0.42]], [G.box, '#2c2f38', [0, -0.25, 0], [0.64, 0.12, 0.44]], [G.box, col2, [0, 0.05, -0.3], [0.5, 0.5, 0.2]], [G.box, '#ffcf4a', [0, -0.25, 0.23], [0.14, 0.1, 0.02]]], 0.08),
    head: bake([[G.box, skin, [0, 0.22, 0], [0.48, 0.44, 0.44]], [G.box, col2, [0, 0.47, -0.02], [0.56, 0.18, 0.54]], [G.box, col2, [0, 0.4, 0.22], [0.56, 0.06, 0.2]], [G.box, '#222', [-0.1, 0.24, 0.225], [0.07, 0.09, 0.02]], [G.box, '#222', [0.1, 0.24, 0.225], [0.07, 0.09, 0.02]]], 0.05),
    arm: bake([[G.box, col, [0, -0.15, 0], [0.2, 0.34, 0.2]], [G.box, skin, [0, -0.38, 0], [0.18, 0.14, 0.18]]], 0.05),
    leg: bake([[G.box, '#3a3f4b', [0, -0.18, 0], [0.24, 0.36, 0.26]], [G.box, '#1f2229', [0, -0.37, 0.04], [0.26, 0.1, 0.32]]], 0.05),
  };
}
export function gunGeo(kind) {
  const d = '#2a2e36', m = '#5a6172';
  switch (kind) {
    case 'smg': return bake([[G.box, d, [0, 0, 0.25], [0.14, 0.16, 0.6]], [G.box, m, [0, -0.12, 0.15], [0.08, 0.2, 0.1]], [G.box, '#ffcf4a', [0, 0.1, 0.2], [0.04, 0.04, 0.3]]]);
    case 'shotgun': return bake([[G.box, '#6b4a2f', [0, 0, 0.05], [0.14, 0.14, 0.4]], [G.cyl6, d, [0.04, 0.03, 0.45], [0.08, 0.6, 0.08], [Math.PI / 2, 0, 0]], [G.cyl6, d, [-0.04, 0.03, 0.45], [0.08, 0.6, 0.08], [Math.PI / 2, 0, 0]]]);
    case 'rifle': return bake([[G.box, d, [0, 0, 0.3], [0.12, 0.14, 0.8]], [G.cyl6, '#4fb8ff', [0, 0.1, 0.3], [0.06, 0.6, 0.06], [Math.PI / 2, 0, 0]], [G.box, m, [0, 0.14, 0.05], [0.08, 0.08, 0.2]]]);
    case 'launcher': return bake([[G.cyl8, '#4d5d3a', [0, 0.05, 0.2], [0.24, 0.8, 0.24], [Math.PI / 2, 0, 0]], [G.cyl8, d, [0, 0.05, 0.62], [0.28, 0.1, 0.28], [Math.PI / 2, 0, 0]], [G.box, d, [0, -0.12, 0.1], [0.08, 0.2, 0.1]]]);
    default: return bake([[G.box, d, [0, 0, 0.12], [0.1, 0.13, 0.32]], [G.box, m, [0, -0.1, 0.02], [0.08, 0.16, 0.08]]]);
  }
}

// ---------------- Scrap pickup ----------------
export function gearGeo() {
  const parts = [[G.cyl8, '#ffcf4a', [0, 0, 0], [0.34, 0.1, 0.34]]];
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; parts.push([G.box, '#e8a92e', [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], [0.1, 0.1, 0.1], [0, -a, 0]]); }
  return bake(parts);
}
