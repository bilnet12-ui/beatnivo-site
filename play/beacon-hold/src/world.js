// Beacon Hold – scene, lighting, ground, scenery, camera
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CELL, GW, GH, BX, BZ, GATES } from './data.js';
import { MAT, G, glow, bake, mesh, pineGeo, deadTreeGeo, rockGeo, graveGeo, fenceGeo, lampPostGeo, makeBeacon } from './art.js';

export const cx = i => (i - (GW - 1) / 2) * CELL;
export const cz = j => (j - (GH - 1) / 2) * CELL;
export const ci = x => Math.round(x / CELL + (GW - 1) / 2);
export const cj = z => Math.round(z / CELL + (GH - 1) / 2);
export function isGate(i, j) { for (const k in GATES) for (const c of GATES[k].cells) if (c[0] === i && c[1] === j) return k; return null; }
export function isBorder(i, j) { return i <= 0 || j <= 0 || i >= GW - 1 || j >= GH - 1; }

export class World {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    r.setPixelRatio(this.dpr);
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;
    const s = this.scene = new THREE.Scene();
    this.night = 0;
    this.skyDusk = new THREE.Color('#2b2440'); this.skyNight = new THREE.Color('#090d1a');
    s.background = this.skyDusk.clone();
    s.fog = new THREE.Fog(this.skyDusk.clone(), 55, 110);
    this.camera = new THREE.PerspectiveCamera(38, 1, 1, 300);
    this.hemi = new THREE.HemisphereLight('#8fa6d8', '#2a2233', 1.2); s.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffb27a', 2.2);
    this.sun.position.set(-26, 40, 18); this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 24; sc.bottom = -24; sc.near = 5; sc.far = 110;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03;
    s.add(this.sun); s.add(this.sun.target);
    this.beaconLight = new THREE.PointLight('#6fe9ff', 40, 22, 1.6); this.beaconLight.position.set(0, 3.2, 0); s.add(this.beaconLight);
    this.buildGround();
    this.buildScenery();
    this.beacon = makeBeacon(); this.beacon.position.set(cx(BX), 0, cz(BZ)); s.add(this.beacon);
    this.buildOverlay();
    // post
    this.composer = new EffectComposer(r);
    this.composer.addPass(new RenderPass(s, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.45, 0.88);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.useBloom = true;
    this.camBase = new THREE.Vector3(); this.camLook = new THREE.Vector3();
    this.resize();
  }
  setQuality(q) { // 2 high, 1 medium, 0 low
    this.useBloom = q >= 1;
    this.renderer.shadowMap.enabled = q >= 1;
    this.sun.castShadow = q >= 1;
    this.dpr = Math.min(window.devicePixelRatio || 1, q >= 2 ? 2 : q === 1 ? 1.5 : 1);
    this.renderer.setPixelRatio(this.dpr);
    this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    this.resize();
  }
  buildGround() {
    const W = 1024, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    const size = 140; // world units covered
    const toPx = (x, z) => [(x / size + 0.5) * W, (z / size + 0.5) * H];
    g.fillStyle = '#26402f'; g.fillRect(0, 0, W, H);
    // grass blotches
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * W, y = Math.random() * H, r = 2 + Math.random() * 9;
      g.fillStyle = ['#2c4a35', '#223a2b', '#30503a', '#28452f', '#344f37'][(Math.random() * 5) | 0];
      g.globalAlpha = 0.6; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
    // play area: trampled lighter ground
    const [ax, az] = toPx(cx(0) - 1, cz(0) - 1), [bx, bz] = toPx(cx(GW - 1) + 1, cz(GH - 1) + 1);
    g.fillStyle = '#3b5238'; g.fillRect(ax, az, bx - ax, bz - az);
    for (let i = 0; i < 1800; i++) {
      const x = ax + Math.random() * (bx - ax), y = az + Math.random() * (bz - az), r = 1.5 + Math.random() * 6;
      g.fillStyle = ['#435a3e', '#374d35', '#4a5a40', '#3f553b', '#52603f'][(Math.random() * 5) | 0];
      g.globalAlpha = 0.55; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    // dirt roads from gates to the beacon
    g.globalAlpha = 1; g.lineCap = 'round';
    const roads = [[0, -60], [0, 60], [-80, 0], [80, 0]];
    for (const [rx, rz] of roads) {
      const [px, pz] = toPx(rx, rz), [qx, qz] = toPx(0, 0);
      for (let k = 0; k < 3; k++) {
        g.strokeStyle = ['#5a4a35', '#4f4130', '#665338'][k]; g.lineWidth = [44, 34, 14][k]; g.globalAlpha = [0.55, 0.6, 0.35][k];
        g.beginPath(); g.moveTo(px, pz);
        g.quadraticCurveTo((px + qx) / 2 + (Math.random() - 0.5) * 30, (pz + qz) / 2 + (Math.random() - 0.5) * 30, qx, qz); g.stroke();
      }
    }
    // pebbles in dirt
    g.globalAlpha = 0.5;
    for (let i = 0; i < 900; i++) { const x = Math.random() * W, y = Math.random() * H; g.fillStyle = Math.random() < 0.5 ? '#6b5a44' : '#1f3326'; g.fillRect(x, y, 2, 2); }
    // beacon scorch circle
    g.globalAlpha = 1;
    const [ox, oz] = toPx(0, 0);
    const grd = g.createRadialGradient(ox, oz, 4, ox, oz, 60); grd.addColorStop(0, '#6c6f7a'); grd.addColorStop(0.5, '#4f5560'); grd.addColorStop(1, 'rgba(60,70,60,0)');
    g.fillStyle = grd; g.beginPath(); g.arc(ox, oz, 60, 0, 7); g.fill();
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshLambertMaterial({ map: tex }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    this.scene.add(ground);
    this.ground = ground;
  }
  buildScenery() {
    const geos = [];
    const add = (geo, x, z, ry = Math.random() * 6.28, s = 1) => {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s));
      const g = geo.clone(); g.applyMatrix4(m); geos.push(g);
    };
    const xMin = cx(0), xMax = cx(GW - 1), zMin = cz(0), zMax = cz(GH - 1);
    // fence along the border ring (inner edge), skipping gates
    for (let i = 0; i < GW; i++) for (let j = 0; j < GH; j++) {
      if (!isBorder(i, j) || isGate(i, j)) continue;
      const x = cx(i), z = cz(j);
      const r = Math.random();
      if (r < 0.45) add(rockGeo(0.9 + Math.random() * 0.6), x + (Math.random() - 0.5), z + (Math.random() - 0.5));
      else if (r < 0.7) add(pineGeo(0.75 + Math.random() * 0.35), x + (Math.random() - 0.5) * 0.6, z + (Math.random() - 0.5) * 0.6);
      else if (r < 0.85) add(deadTreeGeo(), x, z);
      else add(rockGeo(0.7), x, z);
      // fence on the inside line
      if (i === 0 || i === GW - 1) add(fenceGeo(2), x + (i === 0 ? 0.9 : -0.9), z, Math.PI / 2, 1);
      if (j === 0 || j === GH - 1) add(fenceGeo(2), x, z + (j === 0 ? 0.9 : -0.9), 0, 1);
    }
    // outer forest
    for (let n = 0; n < 340; n++) {
      const x = (Math.random() - 0.5) * 130, z = (Math.random() - 0.5) * 110;
      if (x > xMin - 2.5 && x < xMax + 2.5 && z > zMin - 2.5 && z < zMax + 2.5) continue;
      // keep the roads open
      if (Math.abs(x) < 4.5 && Math.abs(z) > 10) continue;
      if (Math.abs(z) < 4.5 && Math.abs(x) > xMax - 1) continue;
      const r = Math.random();
      if (r < 0.62) add(pineGeo(0.9 + Math.random() * 0.8), x, z);
      else if (r < 0.75) add(deadTreeGeo(), x, z, undefined, 0.9 + Math.random() * 0.5);
      else if (r < 0.9) add(rockGeo(0.8 + Math.random()), x, z);
      else add(graveGeo(), x, z, Math.random() * 0.4 - 0.2);
    }
    // a little graveyard near each corner
    for (const [gx, gz] of [[-30, -21], [30, -21], [-30, 21], [30, 21]]) for (let k = 0; k < 5; k++) add(graveGeo(), gx + (k % 3) * 1.6 - 1.6 + Math.random() * 0.4, gz + Math.floor(k / 3) * 1.8 + Math.random() * 0.3, Math.random() * 0.3 - 0.15);
    const merged = mergeGeometries(geos, false);
    const m = mesh(merged); this.scene.add(m);
    // gate posts with torches
    this.torches = [];
    const postGeo = bake([[G.box, '#5d6372', [0, 1.1, 0], [0.7, 2.2, 0.7]], [G.box, '#727a8b', [0, 2.3, 0], [0.9, 0.25, 0.9]], [G.cyl6, '#2c2f38', [0, 2.65, 0], [0.3, 0.45, 0.3]]], 0.12);
    for (const k in GATES) {
      const c = GATES[k].cells;
      const a = c[0], b = c[c.length - 1];
      const dx = GATES[k].dx, dz = GATES[k].dz;
      const ox = dz !== 0 ? CELL * 0.55 : 0, oz = dx !== 0 ? CELL * 0.55 : 0;
      for (const [p, sgn] of [[a, -1], [b, 1]]) {
        const x = cx(p[0]) + ox * sgn, z = cz(p[1]) + oz * sgn;
        const pm = mesh(postGeo); pm.position.set(x, 0, z); this.scene.add(pm);
        const fl = new THREE.Mesh(G.oct, glow('#ffb347')); fl.position.set(x, 3.05, z); fl.scale.set(0.35, 0.6, 0.35); this.scene.add(fl);
        this.torches.push(fl);
      }
    }
    // a few lamp posts inside
    const lamp = lampPostGeo();
    for (const [x, z] of [[cx(0) - 2.2, cz(2)], [cx(GW - 1) + 2.2, cz(GH - 3)]]) { const lm = mesh(lamp); lm.position.set(x, 0, z); this.scene.add(lm); const b = new THREE.Mesh(G.box, glow('#ffd27a')); b.scale.setScalar(0.22); b.position.set(x + 0.5, 1.88, z); this.scene.add(b); }
  }
  buildOverlay() {
    // build grid (visible at dusk): thin lines on one plane
    {
      const n = 32, cv = document.createElement('canvas'); cv.width = (GW - 2) * n; cv.height = (GH - 2) * n;
      const g = cv.getContext('2d');
      g.strokeStyle = 'rgba(220,240,255,0.9)'; g.lineWidth = 1.5;
      for (let i = 0; i <= GW - 2; i++) { g.beginPath(); g.moveTo(i * n, 0); g.lineTo(i * n, cv.height); g.stroke(); }
      for (let j = 0; j <= GH - 2; j++) { g.beginPath(); g.moveTo(0, j * n); g.lineTo(cv.width, j * n); g.stroke(); }
      const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 4;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.12, depthWrite: false });
      this.grid = new THREE.Mesh(new THREE.PlaneGeometry((GW - 2) * CELL, (GH - 2) * CELL), mat);
      this.grid.rotation.x = -Math.PI / 2; this.grid.position.set((cx(1) + cx(GW - 2)) / 2, 0.03, (cz(1) + cz(GH - 2)) / 2);
      this.scene.add(this.grid);
    }
    // cursor tiles (one per player + mouse)
    this.cursors = [];
    for (const col of ['#4fe3ff', '#ffa04f', '#ffffff']) {
      const g = new THREE.Group();
      const edge = new THREE.Mesh(new THREE.RingGeometry(0.0, 1, 4, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 4), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }));
      edge.scale.setScalar(CELL * 0.68);
      const fr = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 4, 1).rotateX(-Math.PI / 2).rotateY(Math.PI / 4), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
      fr.scale.setScalar(CELL * 0.7);
      g.add(edge, fr); g.position.y = 0.05; g.visible = false;
      this.scene.add(g); this.cursors.push(g);
    }
    // incoming arrows at gates
    this.arrows = {};
    const shape = new THREE.Shape(); shape.moveTo(-1, 0); shape.lineTo(0, 0.9); shape.lineTo(1, 0); shape.lineTo(0.6, 0); shape.lineTo(0, 0.5); shape.lineTo(-0.6, 0); shape.closePath();
    const ag = new THREE.ShapeGeometry(shape); ag.rotateX(-Math.PI / 2);
    for (const k in GATES) {
      const grp = new THREE.Group();
      for (let n = 0; n < 3; n++) { const a = new THREE.Mesh(ag, new THREE.MeshBasicMaterial({ color: '#ff3b3b', transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false })); a.scale.setScalar(1.6); grp.add(a); }
      const gt = GATES[k], c = gt.cells[1];
      grp.position.set(cx(c[0]) - gt.dx * 3.2, 0.08, cz(c[1]) - gt.dz * 3.2);
      grp.rotation.y = Math.atan2(gt.dx, gt.dz); // arrows point toward the beacon (local -z after rotation)
      grp.visible = false; this.scene.add(grp); this.arrows[k] = grp;
    }
    // range ring
    this.range = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }));
    this.rangeFill = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.06, depthWrite: false }));
    this.range.position.y = 0.06; this.rangeFill.position.y = 0.05;
    this.range.visible = this.rangeFill.visible = false;
    this.scene.add(this.range, this.rangeFill);
  }
  showRange(x, z, r, col = '#ffffff') {
    if (!r) { this.range.visible = this.rangeFill.visible = false; return; }
    this.range.visible = this.rangeFill.visible = true;
    this.range.position.x = this.rangeFill.position.x = x; this.range.position.z = this.rangeFill.position.z = z;
    this.range.scale.setScalar(r); this.rangeFill.scale.setScalar(r);
    this.range.material.color.set(col); this.rangeFill.material.color.set(col);
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.composer.setPixelRatio(this.dpr);
    this.camera.aspect = w / h;
    // fit the play area: find the distance where all corners are on screen
    const tilt = 0.95; // radians from horizontal
    const ex = cx(GW - 1) + 1.2, ez = cz(GH - 1) + 1.2;
    const corners = [[-ex, -ez], [ex, -ez], [-ex, ez + 1], [ex, ez + 1]];
    let d = 20;
    for (let it = 0; it < 60; it++) {
      this.placeCam(d, tilt);
      let ok = true;
      for (const [x, z] of corners) { const v = new THREE.Vector3(x, 0, z).project(this.camera); if (Math.abs(v.x) > 0.98 || v.y > 0.86 || v.y < -0.98) { ok = false; break; } }
      if (ok) break; d *= 1.05;
    }
    this.camDist = d; this.tilt = tilt;
    this.placeCam(d, tilt);
  }
  placeCam(d, tilt) {
    this.camLook.set(0, 0, 0.8);
    this.camBase.set(0, Math.sin(tilt) * d, Math.cos(tilt) * d + 0.8);
    this.camera.position.copy(this.camBase); this.camera.lookAt(this.camLook);
    this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
  }
  setNight(k) { // 0 dusk … 1 deep night
    this.night = k;
    this.scene.background.copy(this.skyDusk).lerp(this.skyNight, k);
    this.scene.fog.color.copy(this.scene.background);
    this.sun.color.set('#ffb27a').lerp(new THREE.Color('#9fb4ff'), k);
    this.sun.intensity = 2.2 - k * 0.7;
    this.hemi.intensity = 1.2 - k * 0.25;
    this.hemi.color.set('#8fa6d8').lerp(new THREE.Color('#6f84c8'), k);
    this.grid.material.opacity = 0.07 * (1 - k);
  }
  render(t, shake, focus) {
    const b = this.beacon.userData;
    b.crystal.rotation.y = t * 0.8; b.inner.rotation.y = -t * 1.3;
    b.crystal.position.y = b.inner.position.y = 2.45 + Math.sin(t * 1.6) * 0.12;
    b.ring1.rotation.x = Math.PI / 2 + Math.sin(t * 0.7) * 0.4; b.ring1.rotation.y = t * 0.6;
    b.ring2.rotation.x = Math.PI / 2 + Math.cos(t * 0.9) * 0.5; b.ring2.rotation.z = -t * 0.8;
    for (let i = 0; i < this.torches.length; i++) { const f = this.torches[i]; const k = 0.85 + Math.sin(t * 13 + i * 3) * 0.1 + Math.sin(t * 29 + i) * 0.06; f.scale.set(0.35 * k, 0.6 * k * 1.1, 0.35 * k); }
    for (const k in this.arrows) {
      const g = this.arrows[k]; if (!g.visible) continue;
      g.children.forEach((a, n) => { const p = ((t * 0.9 + n / 3) % 1); a.position.z = 2.5 - p * 5; a.material.opacity = Math.sin(p * Math.PI) * 0.9; });
    }
    // camera: slight drift toward the action, plus shake
    const cam = this.camera;
    cam.position.copy(this.camBase);
    if (focus) { cam.position.x += focus.x * 0.06; cam.position.z += focus.z * 0.04; }
    if (shake > 0) {
      const s = shake * shake * 0.9;
      cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; cam.position.z += (Math.random() - 0.5) * s;
    }
    const lx = this.camLook.x + (focus ? focus.x * 0.06 : 0), lz = this.camLook.z + (focus ? focus.z * 0.04 : 0);
    cam.lookAt(lx, 0, lz);
    if (this.useBloom) this.composer.render(); else this.renderer.render(this.scene, cam);
  }
}

// Render small portraits of models for the UI
export function makeIconRenderer() {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(128, 128); r.setPixelRatio(1);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Scene();
  s.add(new THREE.HemisphereLight('#e0ecff', '#6a5a70', 2.6));
  const rim = new THREE.DirectionalLight('#9fe8ff', 2.0); rim.position.set(4, 3, -5); s.add(rim);
  const d = new THREE.DirectionalLight('#fff1dd', 2.4); d.position.set(-3, 6, 5); s.add(d);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  return {
    shot(obj, dist = 5, y = 0.9, ang = 0.6) {
      s.add(obj);
      cam.position.set(Math.sin(ang) * dist, y + dist * 0.55, Math.cos(ang) * dist); cam.lookAt(0, y * 0.75, 0);
      r.render(s, cam);
      const url = r.domElement.toDataURL('image/png');
      s.remove(obj);
      return url;
    },
    dispose() { r.dispose(); r.forceContextLoss && r.forceContextLoss(); },
  };
}
