// Beacon Hold – particles, floating numbers, rings, beams, flashes and camera shake
import * as THREE from 'three';
import { G, glow } from './art.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

class Particles {
  constructor(scene, cap, mat, geo) {
    this.cap = cap; this.n = 0;
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.p = [];
    for (let i = 0; i < cap; i++) this.p.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, vr: 0, s: 1, life: 0, max: 1, g: 0, col: new THREE.Color(), shrink: true, bounce: 0, drag: 0 });
    this.mesh.setColorAt(0, _c.set('#fff'));
    scene.add(this.mesh);
  }
  spawn(x, y, z, vx, vy, vz, s, life, col, g = 18, opts) {
    if (this.n >= this.cap) return;
    const p = this.p[this.n++];
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.s = s; p.life = p.max = life; p.g = g;
    p.rx = Math.random() * 6; p.ry = Math.random() * 6; p.vr = (Math.random() - 0.5) * 14;
    p.col.set(col); p.shrink = !opts || opts.shrink !== false; p.bounce = opts && opts.bounce || 0; p.drag = opts && opts.drag || 0;
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      const p = this.p[i];
      p.life -= dt;
      if (p.life <= 0) { const last = this.p[this.n - 1]; this.p[this.n - 1] = p; this.p[i] = last; this.n--; continue; }
      p.vy -= p.g * dt;
      if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vz *= k; p.vy *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.s * 0.5 && p.bounce) { p.y = p.s * 0.5; p.vy = -p.vy * p.bounce; p.vx *= 0.6; p.vz *= 0.6; p.vr *= 0.5; if (Math.abs(p.vy) < 1) p.vy = 0; }
      else if (p.y < 0.02 && p.g > 0) { p.y = 0.02; p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; }
      p.rx += p.vr * dt; p.ry += p.vr * 0.7 * dt;
      const k = p.shrink ? Math.min(1, p.life / p.max * 2.2) : 1;
      _e.set(p.rx, p.ry, 0); _q.setFromEuler(_e);
      _p.set(p.x, p.y, p.z); _s.setScalar(p.s * k);
      _m.compose(_p, _q, _s);
      this.mesh.setMatrixAt(i, _m);
      this.mesh.setColorAt(i, p.col);
      i++;
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  clear() { this.n = 0; this.mesh.count = 0; }
}

export class FX {
  constructor(scene, camera, layer) {
    this.scene = scene; this.camera = camera; this.layer = layer;
    this.gibs = new Particles(scene, 900, new THREE.MeshLambertMaterial({ flatShading: true }), G.box);
    this.gibs.mesh.castShadow = true;
    this.sparks = new Particles(scene, 900, new THREE.MeshBasicMaterial({ toneMapped: false }), G.box);
    this.smoke = new Particles(scene, 300, new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.55, depthWrite: false }), G.ico);
    this.rings = [];
    this.beams = [];
    this.texts = [];
    this.shakeAmt = 0; this.shakeT = 0;
    this.lights = [];
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight('#ffb347', 0, 9, 2); l.position.y = 1.5; scene.add(l); this.lights.push({ l, t: 0, max: 1, I: 0 }); }
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 40); this.ringGeo.rotateX(-Math.PI / 2);
    this.discGeo = new THREE.CircleGeometry(1, 32); this.discGeo.rotateX(-Math.PI / 2);
  }
  shake(a) { this.shakeAmt = Math.min(1.4, Math.max(this.shakeAmt, a)); }
  flash(x, z, col, I = 30, t = 0.12, y = 1.4) {
    let best = this.lights[0];
    for (const L of this.lights) if (L.t <= 0) { best = L; break; } else if (L.t < best.t) best = L;
    best.l.color.set(col); best.l.position.set(x, y, z); best.t = best.max = t; best.I = I;
  }
  burst(x, y, z, n, col, speed = 6, size = 0.16, life = 0.6, opts) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random();
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.sparks.spawn(x, y, z, Math.cos(a) * sp * (1 - u * 0.5), (opts && opts.up != null ? opts.up : 3) + Math.random() * speed * 0.8, Math.sin(a) * sp * (1 - u * 0.5), size * (0.6 + Math.random() * 0.8), life * (0.6 + Math.random() * 0.8), Array.isArray(col) ? col[(Math.random() * col.length) | 0] : col, opts && opts.g != null ? opts.g : 14, opts);
    }
  }
  chunks(x, y, z, n, cols, speed = 5, size = 0.22, life = 1.4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = speed * (0.3 + Math.random());
      this.gibs.spawn(x, y, z, Math.cos(a) * sp, 3 + Math.random() * speed, Math.sin(a) * sp, size * (0.5 + Math.random()), life * (0.7 + Math.random() * 0.6), cols[(Math.random() * cols.length) | 0], 20, { bounce: 0.35 });
    }
  }
  puff(x, y, z, n, col = '#8a8f9c', size = 0.6, life = 0.8, speed = 1.5) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.smoke.spawn(x + Math.cos(a) * 0.3, y, z + Math.sin(a) * 0.3, Math.cos(a) * speed, 0.8 + Math.random(), Math.sin(a) * speed, size * (0.6 + Math.random() * 0.7), life * (0.7 + Math.random() * 0.6), col, -1.5, { drag: 2.5 });
    }
  }
  ring(x, z, col, r1, t = 0.4, y = 0.08, fill = false) {
    const m = new THREE.Mesh(fill ? this.discGeo : this.ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.scale.setScalar(0.1);
    this.scene.add(m);
    this.rings.push({ m, t: 0, max: t, r1, fill });
  }
  beam(pts, col, t = 0.15, w = 0.07) {
    // jagged lightning between points
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const segs = 5;
      for (let s = 0; s < segs; s++) {
        const t0 = s / segs, t1 = (s + 1) / segs;
        const j0 = s === 0 ? 0 : 0.35, j1 = s === segs - 1 ? 0 : 0.35;
        out.push([a.x + (b.x - a.x) * t0 + (Math.random() - 0.5) * j0, a.y + (b.y - a.y) * t0 + (Math.random() - 0.5) * j0, a.z + (b.z - a.z) * t0 + (Math.random() - 0.5) * j0,
          a.x + (b.x - a.x) * t1 + (Math.random() - 0.5) * j1, a.y + (b.y - a.y) * t1 + (Math.random() - 0.5) * j1, a.z + (b.z - a.z) * t1 + (Math.random() - 0.5) * j1]);
      }
    }
    const grp = new THREE.Group();
    const mat = glow(col);
    for (const s of out) {
      const dx = s[3] - s[0], dy = s[4] - s[1], dz = s[5] - s[2];
      const len = Math.hypot(dx, dy, dz) || 0.01;
      const m = new THREE.Mesh(G.box, mat);
      m.position.set((s[0] + s[3]) / 2, (s[1] + s[4]) / 2, (s[2] + s[5]) / 2);
      m.scale.set(w, w, len);
      m.lookAt(s[3], s[4], s[5]);
      grp.add(m);
    }
    this.scene.add(grp);
    this.beams.push({ g: grp, t });
  }
  line(ax, ay, az, bx, by, bz, col, t = 0.08, w = 0.08) {
    const m = new THREE.Mesh(G.box, glow(col));
    const len = Math.hypot(bx - ax, by - ay, bz - az) || 0.01;
    m.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); m.scale.set(w, w, len); m.lookAt(bx, by, bz);
    const grp = new THREE.Group(); grp.add(m); this.scene.add(grp);
    this.beams.push({ g: grp, t, w0: w, m });
  }
  // floating text (DOM), styles: dmg, crit, scrap, big, heal
  text(x, y, z, str, cls = 'dmg', life = 0.9) {
    if (this.texts.length > 70) { const o = this.texts.shift(); o.el.remove(); }
    const el = document.createElement('div');
    el.className = 'ft ' + cls; el.textContent = str;
    this.layer.appendChild(el);
    this.texts.push({ el, x, y, z, t: 0, life, vx: (Math.random() - 0.5) * 0.6 });
  }
  update(dt, rdt) {
    this.gibs.update(dt); this.sparks.update(dt); this.smoke.update(dt);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt;
      const k = r.t / r.max;
      const e = 1 - Math.pow(1 - Math.min(1, k), 3);
      r.m.scale.setScalar(0.1 + r.r1 * e);
      r.m.material.opacity = (r.fill ? 0.4 : 0.9) * (1 - k);
      if (k >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); }
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i]; b.t -= dt;
      if (b.m) b.m.scale.x = b.m.scale.y = Math.max(0.01, b.w0 * (b.t / 0.08));
      if (b.t <= 0) { this.scene.remove(b.g); this.beams.splice(i, 1); }
    }
    for (const L of this.lights) {
      if (L.t > 0) { L.t -= rdt; L.l.intensity = Math.max(0, L.I * (L.t / L.max)); } else L.l.intensity = 0;
    }
    this.shakeAmt = Math.max(0, this.shakeAmt - rdt * 2.6);
  }
  updateTexts(rdt, project) {
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i]; t.t += rdt;
      const k = t.t / t.life;
      if (k >= 1) { t.el.remove(); this.texts.splice(i, 1); continue; }
      const s = project(t.x + t.vx * t.t, t.y + t.t * 1.6, t.z);
      const pop = k < 0.15 ? 0.6 + k / 0.15 * 0.6 : k < 0.3 ? 1.2 - (k - 0.15) / 0.15 * 0.2 : 1;
      t.el.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-50%) scale(${pop})`;
      t.el.style.opacity = k > 0.7 ? (1 - k) / 0.3 : 1;
    }
  }
  clear() {
    this.gibs.clear(); this.sparks.clear(); this.smoke.clear();
    for (const r of this.rings) this.scene.remove(r.m); this.rings = [];
    for (const b of this.beams) this.scene.remove(b.g); this.beams = [];
    for (const t of this.texts) t.el.remove(); this.texts = [];
  }
}
