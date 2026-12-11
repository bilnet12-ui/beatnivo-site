/* Sideways Summit: juice. Persistent skid marks, tyre smoke, sparks,
   backfire flames and tail-light trails. All pooled, no per-frame allocation. */
(function (G) {
  'use strict';
  var SS = G.SS = G.SS || {};

  /* ---- skid marks: ring buffer of quads, one strip per rear tyre ---- */
  function Skids(scene, max) {
    this.max = max;
    var pos = new Float32Array(max * 4 * 3), col = new Float32Array(max * 4 * 4), idx = new Uint32Array(max * 6);
    for (var k = 0; k < max; k++) { var a = k * 4; idx.set([a, a + 2, a + 1, a + 1, a + 2, a + 3], k * 6); }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    var m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.frustumCulled = false; m.renderOrder = 1;
    scene.add(m);
    this.mesh = m; this.pos = pos; this.col = col; this.head = 0; this.last = [null, null, null, null];
  }
  Skids.prototype.clear = function () { this.col.fill(0); this.geoDirty(); this.last = [null, null, null, null]; };
  Skids.prototype.geoDirty = function (i) {
    if (i == null) { this.dMin = 0; this.dMax = this.max - 1; return; }
    if (this.dMin == null || i < this.dMin) this.dMin = i;
    if (this.dMax == null || i > this.dMax) this.dMax = i;
  };
  // upload only the quads written since the last frame
  Skids.prototype.flush = function () {
    if (this.dMin == null) return;
    var g = this.mesh.geometry, pa = g.attributes.position, ca = g.attributes.color;
    pa.clearUpdateRanges(); ca.clearUpdateRanges();
    pa.addUpdateRange(this.dMin * 12, (this.dMax - this.dMin + 1) * 12);
    ca.addUpdateRange(this.dMin * 16, (this.dMax - this.dMin + 1) * 16);
    pa.needsUpdate = true; ca.needsUpdate = true;
    this.dMin = this.dMax = null;
  };
  /* wheel k at (x,y,z), side vector (sx,sz), intensity 0..1 (0 breaks the strip) */
  Skids.prototype.add = function (k, x, y, z, sx, sz, a) {
    var prev = this.last[k];
    if (a <= 0.02) { this.last[k] = null; return; }
    var w = 0.16;
    var cur = { lx: x + sx * w, lz: z + sz * w, rx: x - sx * w, rz: z - sz * w, y: y + 0.03, a: a };
    if (prev) {
      var d = (prev.lx - cur.lx) * (prev.lx - cur.lx) + (prev.lz - cur.lz) * (prev.lz - cur.lz);
      if (d < 0.09) return; // wait for ~30 cm of travel
      if (d > 9) { this.last[k] = cur; return; }
      var i = this.head, p = this.pos, c = this.col, o = i * 12, oc = i * 16;
      p[o] = prev.lx; p[o + 1] = prev.y; p[o + 2] = prev.lz;
      p[o + 3] = prev.rx; p[o + 4] = prev.y; p[o + 5] = prev.rz;
      p[o + 6] = cur.lx; p[o + 7] = cur.y; p[o + 8] = cur.lz;
      p[o + 9] = cur.rx; p[o + 10] = cur.y; p[o + 11] = cur.rz;
      for (var v = 0; v < 4; v++) { var aa = (v < 2 ? prev.a : cur.a) * 0.78; c[oc + v * 4] = 0.03; c[oc + v * 4 + 1] = 0.025; c[oc + v * 4 + 2] = 0.03; c[oc + v * 4 + 3] = aa; }
      this.head = (i + 1) % this.max;
      this.geoDirty(i);
    }
    this.last[k] = cur;
  };

  /* ---- generic soft particle points ---- */
  var PVERT = [
    'attribute float aSize; attribute float aAlpha; attribute vec3 aColor;',
    'varying float vAlpha; varying vec3 vColor; uniform float uScale;',
    'void main(){ vColor = aColor; vec4 mv = modelViewMatrix * vec4(position,1.0);',
    ' float z = max(0.5, -mv.z); vAlpha = aAlpha * smoothstep(1.5, 7.0, z);',
    ' gl_PointSize = min(aSize * uScale / z, uScale * 0.35); gl_Position = projectionMatrix * mv; }'
  ].join('\n');
  var PFRAG_SOFT = [
    'varying float vAlpha; varying vec3 vColor;',
    'void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard;',
    ' float a = smoothstep(0.5, 0.0, r); a *= a; gl_FragColor = vec4(vColor, a * vAlpha); }'
  ].join('\n');
  var PFRAG_HOT = [
    'varying float vAlpha; varying vec3 vColor;',
    'void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard;',
    ' float a = smoothstep(0.5, 0.05, r); gl_FragColor = vec4(vColor * (1.0 + a), a * vAlpha); }'
  ].join('\n');

  function Particles(scene, max, additive) {
    this.max = max;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.color = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.grow = new Float32Array(max); this.a0 = new Float32Array(max);
    this.drag = new Float32Array(max); this.grav = new Float32Array(max);
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.color, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 400 } }, vertexShader: PVERT, fragmentShader: additive ? PFRAG_HOT : PFRAG_SOFT,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 2;
    scene.add(this.points);
    this.next = 0;
  }
  Particles.prototype.spawn = function (x, y, z, vx, vy, vz, size, grow, life, alpha, r, g, b, drag, grav) {
    var i = this.next; this.next = (i + 1) % this.max;
    this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z;
    this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.size[i] = size; this.grow[i] = grow; this.life[i] = life; this.maxLife[i] = life; this.a0[i] = alpha;
    this.color[i * 3] = r; this.color[i * 3 + 1] = g; this.color[i * 3 + 2] = b; this.drag[i] = drag; this.grav[i] = grav;
  };
  Particles.prototype.update = function (dt) {
    for (var i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      var k = Math.max(0, this.life[i] / this.maxLife[i]);
      var dr = Math.max(0, 1 - this.drag[i] * dt);
      this.v[i * 3] *= dr; this.v[i * 3 + 1] = this.v[i * 3 + 1] * dr - this.grav[i] * dt; this.v[i * 3 + 2] *= dr;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      // fade in quickly, out slowly
      var fin = Math.min(1, (1 - k) * 8);
      this.alpha[i] = this.a0[i] * k * fin;
    }
    var g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.aSize.needsUpdate = true; g.attributes.aAlpha.needsUpdate = true; g.attributes.aColor.needsUpdate = true;
  };
  Particles.prototype.clear = function () { this.life.fill(0); this.alpha.fill(0); };

  /* ---- light trails: ribbon of the last N tail-light positions ---- */
  function Trail(scene, n, color) {
    this.n = n; this.pts = []; this.pos = new Float32Array(n * 2 * 3); this.col = new Float32Array(n * 2 * 4);
    var idx = [];
    for (var k = 0; k < n - 1; k++) { var a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
    this.c = new THREE.Color(color);
    scene.add(this.mesh);
  }
  Trail.prototype.push = function (x, y, z, strength) {
    this.pts.unshift([x, y, z, strength]);
    if (this.pts.length > this.n) this.pts.pop();
    var P = this.pos, C = this.col, L = this.pts.length;
    for (var k = 0; k < this.n; k++) {
      var q = this.pts[Math.min(k, L - 1)], q2 = this.pts[Math.min(k + 1, L - 1)];
      var dx = q2[0] - q[0], dz = q2[2] - q[2], l = Math.hypot(dx, dz) || 1, w = 0.035;
      var sx = -dz / l * w, sz = dx / l * w;
      P.set([q[0] + sx, q[1] + 0.04, q[2] + sz, q[0] - sx, q[1] - 0.04, q[2] - sz], k * 6);
      var a = (1 - k / this.n) * (1 - k / this.n) * q[3] * 0.7 * (k < L ? 1 : 0);
      C.set([this.c.r, this.c.g, this.c.b, a, this.c.r, this.c.g, this.c.b, a], k * 8);
    }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mesh.geometry.attributes.color.needsUpdate = true;
  };
  Trail.prototype.clear = function () { this.pts.length = 0; this.col.fill(0); this.mesh.geometry.attributes.color.needsUpdate = true; };

  function FX(scene, mobile) {
    this.skids = new Skids(scene, mobile ? 2500 : 5000);
    this.smoke = new Particles(scene, mobile ? 380 : 800, false);
    this.sparks = new Particles(scene, 260, true);
    this.flames = new Particles(scene, 120, true);
    this.trails = [new Trail(scene, 34, '#ff2438'), new Trail(scene, 34, '#ff2438')];
    this.smokeAcc = 0;
  }
  FX.prototype.setScale = function (h) {
    var s = h * 0.9;
    this.smoke.mat.uniforms.uScale.value = s; this.sparks.mat.uniforms.uScale.value = s; this.flames.mat.uniforms.uScale.value = s;
  };
  FX.prototype.clear = function () { this.skids.clear(); this.smoke.clear(); this.sparks.clear(); this.flames.clear(); this.trails.forEach(function (t) { t.clear(); }); };

  /* called each physics step with the car + sim */
  FX.prototype.step = function (dt, car, sim) {
    var spd = car.speed();
    var s = Math.sin(car.psi), c = Math.cos(car.psi);
    var slideSpeed = Math.abs(car.v || 0);
    // how hard the rear tyres are working: sideways slide, wheelspin, handbrake lock
    var slip = Math.min(1, Math.max(0, (Math.abs(car.beta()) - 0.1) * 2.2) * Math.min(1, spd / 8) + car.spin * 0.45 * Math.min(1, spd / 12) + (car.hand && spd > 3 ? 0.6 : 0));
    slip = Math.min(1, slip);
    var frontSlip = Math.min(1, Math.max(0, car.slipF - 0.16) * 3) * Math.min(1, spd / 10);
    this.slip = slip;
    var wheels = [[-1.42, 0.84], [-1.42, -0.84], [1.18, 0.84], [1.18, -0.84]];
    for (var k = 0; k < 4; k++) {
      var w = wheels[k];
      var px = car.x + s * w[0] + c * w[1], pz = car.z + c * w[0] - s * w[1];
      var a = k < 2 ? slip : frontSlip * 0.7;
      this.skids.add(k, px, car.y, pz, c, -s, a > 0.18 ? a : 0);
    }
    // smoke density scales with slip angle
    this.smokeAcc += slip * slip * dt * 70;
    while (this.smokeAcc > 1) {
      this.smokeAcc -= 1;
      var wk = wheels[(Math.random() * 2) | 0];
      var x = car.x + s * wk[0] + c * wk[1], z = car.z + c * wk[0] - s * wk[1];
      var r = 0.78 + Math.random() * 0.1;
      this.smoke.spawn(x + (Math.random() - 0.5) * 0.4, car.y + 0.35, z + (Math.random() - 0.5) * 0.4,
        car.vx * 0.25 + (Math.random() - 0.5) * 2, 0.6 + Math.random() * 1.1, car.vz * 0.25 + (Math.random() - 0.5) * 2,
        1.2 + slip, 2.8 + Math.random() * 2, 1.5 + Math.random() * 1.5, 0.2 + slip * 0.32, r, r * 0.9, r * 0.95, 1.3, -0.25);
    }
    // backfire flames from the exhaust
    if (car.backfire > 0.3 && Math.random() < car.backfire) {
      var ex = car.x + s * -2.3 + c * 0.55, ez = car.z + c * -2.3 - s * 0.55;
      for (var f = 0; f < 3; f++) this.flames.spawn(ex, car.y + 0.3, ez, -s * (6 + Math.random() * 4) + car.vx, Math.random(), -c * (6 + Math.random() * 4) + car.vz,
        0.7 + Math.random() * 0.5, -1.5, 0.08 + Math.random() * 0.08, 1, 1, 0.45 + Math.random() * 0.3, 0.1, 2, 0);
    }
    // tail-light trails
    var trailOn = Math.min(1, Math.max(0, (spd - 12) / 10)) * Math.min(1, 0.25 + slideSpeed / 12);
    for (k = 0; k < 2; k++) {
      var lx = k ? 0.62 : -0.62;
      this.trails[k].push(car.x + s * -2.18 + c * lx, car.y + 0.66, car.z + c * -2.18 - s * lx, Math.min(1, trailOn));
    }
  };

  FX.prototype.sparksAt = function (x, y, z, nx, nz, impact, vx, vz) {
    var n = Math.min(40, 6 + impact * 3);
    for (var k = 0; k < n; k++) {
      var sp = 3 + Math.random() * 6 + impact * 0.4;
      this.sparks.spawn(x, y + 0.4 + Math.random() * 0.3, z,
        vx * 0.6 + nx * sp * 0.6 + (Math.random() - 0.5) * sp, 1 + Math.random() * 4, vz * 0.6 + nz * sp * 0.6 + (Math.random() - 0.5) * sp,
        0.18 + Math.random() * 0.16, -0.1, 0.25 + Math.random() * 0.4, 1, 1, 0.7, 0.3, 0.6, 14);
    }
  };

  FX.prototype.update = function (dt) { this.skids.flush(); this.smoke.update(dt); this.sparks.update(dt); this.flames.update(dt); };

  SS.FX = FX;
})(window);
