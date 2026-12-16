/* Sideways Summit: procedural dusk mountain pass. Sky, terrain, road ribbon,
   guardrails, tyre walls, glowing clip zones, trees, lamps and the car. */
(function (G) {
  'use strict';
  var SS = G.SS = G.SS || {};
  var T = SS.track;

  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function hash(x, z) { var h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); }
  function noise(x, z) {
    var ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    var a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
    var ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }
  function fbm(x, z) { return noise(x, z) * 0.55 + noise(x * 2.1, z * 2.1) * 0.28 + noise(x * 4.3, z * 4.3) * 0.17; }

  // nearest-track lookup on a coarse grid (for terrain heights and scenery placement)
  var coarse = [];
  for (var i = 0; i < T.n; i += 3) coarse.push(T.pts[i]);
  function nearest(x, z) {
    var bd = 1e18, bp = null;
    for (var k = 0; k < coarse.length; k++) {
      var p = coarse[k], d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
      if (d < bd) { bd = d; bp = p; }
    }
    return { d: Math.sqrt(bd), p: bp };
  }

  function canvasTex(w, h, draw, repeat) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    t.anisotropy = 4;
    return t;
  }

  function roadTexture() {
    return canvasTex(256, 1024, function (g, w, h) {
      g.fillStyle = '#34333a'; g.fillRect(0, 0, w, h);
      var r = rng(7);
      for (var k = 0; k < 16000; k++) {
        var v = 40 + r() * 40 | 0; g.fillStyle = 'rgba(' + v + ',' + v + ',' + (v + 6) + ',' + (0.25 + r() * 0.4) + ')';
        g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
      }
      // patches and cracks
      for (k = 0; k < 10; k++) { g.fillStyle = 'rgba(20,20,26,0.18)'; g.fillRect(r() * w * 0.8, r() * h, 20 + r() * 60, 30 + r() * 120); }
      // edge lines
      g.fillStyle = '#e9e4da'; g.fillRect(8, 0, 6, h); g.fillRect(w - 14, 0, 6, h);
      // dashed centre
      g.fillStyle = '#f2c14e';
      for (var y = 0; y < h; y += 256) g.fillRect(w / 2 - 3, y, 6, 140);
    }, true);
  }

  var TH = T.theme || {};
  function v3(a) { return 'vec3(' + a.map(function (x) { return x.toFixed(3); }).join(',') + ')'; }
  function makeSky(scene) {
    var geo = new THREE.SphereGeometry(1400, 32, 16);
    var mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { sunDir: { value: new THREE.Vector3(-0.75, 0.08, 0.66).normalize() } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: [
        'uniform vec3 sunDir; varying vec3 vDir;',
        'float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }',
        'void main(){',
        '  float y = vDir.y;',
        '  vec3 top = ' + v3(TH.skyTop || [0.07, 0.06, 0.20]) + '; vec3 mid = ' + v3(TH.skyMid || [0.42, 0.20, 0.46]) + '; vec3 hor = ' + v3(TH.skyHor || [1.0, 0.48, 0.30]) + ';',
        '  vec3 col = mix(hor, mid, smoothstep(-0.02, 0.22, y));',
        '  col = mix(col, top, smoothstep(0.18, 0.75, y));',
        '  float s = max(dot(vDir, sunDir), 0.0);',
        '  col += ' + v3(TH.sun || [1.0, 0.55, 0.25]) + ' * pow(s, 8.0) * 0.55 + vec3(1.0,0.8,0.5) * pow(s, 200.0) * 2.5;',
        '  vec2 g = floor(vDir.xz / max(0.15, vDir.y) * 140.0);',
        '  float st = step(0.9975, h(g)) * smoothstep(0.25, 0.7, y);',
        '  col += vec3(st) * 0.8;',
        '  if (y < 0.0) col = mix(hor * 0.55, vec3(0.16,0.09,0.18), smoothstep(0.0, -0.25, y));',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    var sky = new THREE.Mesh(geo, mat);
    sky.frustumCulled = false; sky.renderOrder = -1;
    scene.add(sky);
    return sky;
  }

  function buildTerrain(scene) {
    var minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
    T.pts.forEach(function (p) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); });
    var pad = 260; minX -= pad; maxX += pad; minZ -= pad; maxZ += pad;
    var nx = 120, nz = 120;
    var hs = [], cols = [];
    var GC = TH.ground || ['#3b3a2a', '#4a5a2c', '#6a5464', '#8f7a86'];
    var cLow = new THREE.Color(GC[0]), cGrass = new THREE.Color(GC[1]), cRock = new THREE.Color(GC[2]), cHigh = new THREE.Color(GC[3]), tmp = new THREE.Color();
    for (var j = 0; j <= nz; j++) for (var i = 0; i <= nx; i++) {
      var x = minX + (maxX - minX) * i / nx, z = minZ + (maxZ - minZ) * j / nz;
      var n = nearest(x, z);
      var base = n.p.y - 0.7;
      var d = n.d - T.WALL - 2;
      var y;
      if (d < 0) y = base;
      else {
        var r = Math.min(1, d / 60);
        var hill = (fbm(x * 0.012, z * 0.012) - 0.42) * 120;
        var near = Math.min(1, d / 18);
        y = base + near * (hill > 0 ? hill * r * 1.2 : hill * 0.6 * r) + r * r * 40 * fbm(x * 0.004 + 3, z * 0.004);
      }
      hs.push(y);
      var hn = Math.max(0, Math.min(1, (y - base) / 60));
      tmp.copy(cLow).lerp(cGrass, Math.min(1, Math.max(0, d / 10)));
      tmp.lerp(cRock, Math.min(1, hn * 1.6)); tmp.lerp(cHigh, Math.max(0, hn - 0.55));
      tmp.multiplyScalar(0.85 + hash(i, j) * 0.25);
      cols.push(tmp.r, tmp.g, tmp.b);
    }
    // non-indexed for a faceted low-poly look
    var pos = [], col = [];
    function v(i, j) { var k = j * (nx + 1) + i; pos.push(minX + (maxX - minX) * i / nx, hs[k], minZ + (maxZ - minZ) * j / nz); col.push(cols[k * 3], cols[k * 3 + 1], cols[k * 3 + 2]); }
    for (j = 0; j < nz; j++) for (i = 0; i < nx; i++) { v(i, j); v(i, j + 1); v(i + 1, j); v(i + 1, j); v(i, j + 1); v(i + 1, j + 1); }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    var m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    m.receiveShadow = true;
    scene.add(m);
    return { minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ, height: function (x, z) {
      var fi = (x - minX) / (maxX - minX) * nx, fj = (z - minZ) / (maxZ - minZ) * nz;
      var i0 = Math.max(0, Math.min(nx - 1, Math.floor(fi))), j0 = Math.max(0, Math.min(nz - 1, Math.floor(fj)));
      var a = hs[j0 * (nx + 1) + i0], b = hs[j0 * (nx + 1) + i0 + 1], c = hs[(j0 + 1) * (nx + 1) + i0], d = hs[(j0 + 1) * (nx + 1) + i0 + 1];
      var u = fi - i0, w = fj - j0; return (a * (1 - u) + b * u) * (1 - w) + (c * (1 - u) + d * u) * w;
    } };
  }

  // ribbon along the track between two lateral offsets
  function ribbon(lat0, lat1, y0, y1, opts) {
    opts = opts || {};
    var N = T.n, step = opts.step || 1, from = opts.from || 0, to = opts.to == null ? N : opts.to, closed = opts.to == null;
    var pos = [], uv = [], idx = [], count = 0;
    for (var s = from; s <= to; s += step) {
      var p = T.pts[s % N];
      pos.push(p.x + p.nx * lat0, p.y + y0, p.z + p.nz * lat0, p.x + p.nx * lat1, p.y + y1, p.z + p.nz * lat1);
      var v = s / (opts.vScale || 16);
      uv.push(0, v, 1, v);
      if (count > 0) { var a = (count - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      count++;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  function buildRoad(scene) {
    var tex = roadTexture();
    var road = new THREE.Mesh(ribbon(-T.HALF, T.HALF, 0.02, 0.02, { vScale: 16 }), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, metalness: 0.05 }));
    road.receiveShadow = true;
    // ribbon goes from -HALF (right) to +HALF; flip winding by checking normal direction
    fixUp(road.geometry);
    scene.add(road);
    var gravelMat = new THREE.MeshLambertMaterial({ color: '#4b4140' });
    [[T.HALF, T.WALL + 0.6], [-T.WALL - 0.6, -T.HALF]].forEach(function (r) {
      var g = new THREE.Mesh(ribbon(r[0], r[1], -0.02, -0.06, { vScale: 8 }), gravelMat);
      fixUp(g.geometry); g.receiveShadow = true; scene.add(g);
    });
  }

  function fixUp(geo) {
    geo.computeVertexNormals();
    var n = geo.attributes.normal;
    if (n.getY(0) < 0) {
      var idx = geo.index.array;
      for (var k = 0; k < idx.length; k += 3) { var t = idx[k + 1]; idx[k + 1] = idx[k + 2]; idx[k + 2] = t; }
      geo.index.needsUpdate = true; geo.computeVertexNormals();
    }
  }

  function buildBarriers(scene) {
    var N = T.n;
    var railMat = new THREE.MeshStandardMaterial({ color: '#b9bcc6', metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide });
    var tyreGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 10);
    var postGeo = new THREE.BoxGeometry(0.12, 0.9, 0.12);
    var reflGeo = new THREE.BoxGeometry(0.06, 0.1, 0.16);
    var tyreSpots = [], posts = [], refl = [];
    [1, -1].forEach(function (side) {
      // where the outside of a tight corner is on this side, use a tyre wall; elsewhere a guardrail
      var isTyre = new Uint8Array(N);
      for (var s = 0; s < N; s++) {
        var c = T.pts[s].curv;
        if (Math.abs(c) > 0.022 && Math.sign(c) === -side) for (var k = -14; k <= 14; k++) isTyre[(s + k + N) % N] = 1;
      }
      var s0 = 0;
      while (s0 < N) {
        var t = isTyre[s0], s1 = s0;
        while (s1 < N && isTyre[s1] === t) s1++;
        if (!t) {
          var g = ribbon(side * T.WALL, side * T.WALL, 0.45, 0.82, { from: s0, to: Math.min(s1, N), step: 1, vScale: 4 });
          scene.add(new THREE.Mesh(g, railMat));
          for (var q = s0; q < s1; q += 4) {
            var p = T.pts[q];
            posts.push([p.x + p.nx * side * (T.WALL + 0.1), p.y + 0.45, p.z + p.nz * side * (T.WALL + 0.1), 0]);
            if (q % 12 === 0) refl.push([p.x + p.nx * side * (T.WALL - 0.02), p.y + 0.66, p.z + p.nz * side * (T.WALL - 0.02), Math.atan2(p.tx, p.tz)]);
          }
        } else {
          for (q = s0; q < s1; q += 0.75) {
            var qi = Math.floor(q) % N, pp = T.pts[qi];
            for (var h = 0; h < 3; h++) tyreSpots.push([pp.x + pp.nx * side * (T.WALL + 0.25), pp.y + 0.14 + h * 0.28, pp.z + pp.nz * side * (T.WALL + 0.25), (Math.floor(q / 0.75) + h) % 2]);
          }
        }
        s0 = s1;
      }
    });
    var m4 = new THREE.Matrix4(), col = new THREE.Color();
    var tyres = new THREE.InstancedMesh(tyreGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), tyreSpots.length);
    tyreSpots.forEach(function (t, k) { m4.makeTranslation(t[0], t[1], t[2]); tyres.setMatrixAt(k, m4); tyres.setColorAt(k, col.set(t[3] ? '#e8e2dc' : '#d8323c')); });
    tyres.castShadow = true;
    scene.add(tyres);
    var postMesh = new THREE.InstancedMesh(postGeo, railMat, posts.length);
    posts.forEach(function (t, k) { m4.makeTranslation(t[0], t[1], t[2]); postMesh.setMatrixAt(k, m4); });
    scene.add(postMesh);
    var reflMesh = new THREE.InstancedMesh(reflGeo, new THREE.MeshBasicMaterial({ color: '#ffb24a' }), refl.length);
    var e = new THREE.Euler();
    refl.forEach(function (t, k) { m4.makeRotationFromEuler(e.set(0, t[3], 0)); m4.setPosition(t[0], t[1], t[2]); reflMesh.setMatrixAt(k, m4); });
    scene.add(reflMesh);
  }

  function buildZones(scene) {
    var zones = [];
    var postGeo = new THREE.CylinderGeometry(0.07, 0.07, 1.5, 6);
    T.zones.forEach(function (z) {
      var color = new THREE.Color(z.kind === 'inner' ? '#2ff3ff' : '#ff3fd2');
      var inner = z.side * (T.HALF - 1.1), outer = z.side * (T.HALF - 0.05);
      var g = ribbon(inner, outer, 0.035, 0.035, { from: z.s0, to: z.s1, vScale: 2 });
      fixUp(g);
      var mat = new THREE.MeshBasicMaterial({ map: stripeTex(), color: color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
      var m = new THREE.Mesh(g, mat);
      scene.add(m);
      // glowing posts on the barrier line (one instanced draw per zone)
      var pm = new THREE.MeshBasicMaterial({ color: color });
      var spots = [];
      for (var s = z.s0; s <= z.s1; s += 4) spots.push(T.pts[s]);
      var posts = new THREE.InstancedMesh(postGeo, pm, spots.length), m4 = new THREE.Matrix4();
      spots.forEach(function (p, k) { m4.makeTranslation(p.x + p.nx * z.side * (T.WALL - 0.3), p.y + 0.75, p.z + p.nz * z.side * (T.WALL - 0.3)); posts.setMatrixAt(k, m4); });
      scene.add(posts);
      zones.push({ mesh: m, mat: mat, postMat: pm, color: color, flash: 0, base: color.clone() });
    });
    return zones;
  }

  var _stripe = null;
  function stripeTex() {
    if (_stripe) return _stripe;
    _stripe = canvasTex(64, 128, function (g, w, h) {
      g.clearRect(0, 0, w, h);
      for (var y = 0; y < h; y += 32) {
        g.fillStyle = 'rgba(255,255,255,0.95)';
        g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 16); g.lineTo(w, y + 30); g.lineTo(0, y + 14); g.fill();
      }
      var gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0.6)');
      g.fillStyle = gr; g.globalCompositeOperation = 'destination-over'; g.fillRect(0, 0, w, h);
    }, true);
    return _stripe;
  }

  function buildScenery(scene, terr, mobile) {
    var r = rng(42);
    // pines
    var trunk = new THREE.CylinderGeometry(0.18, 0.25, 1.6, 5); trunk.translate(0, 0.8, 0);
    var crown = new THREE.ConeGeometry(1.6, 4.8, 6); crown.translate(0, 3.6, 0);
    var crown2 = new THREE.ConeGeometry(1.2, 3.2, 6); crown2.translate(0, 5.4, 0);
    var tree = mergeGeos([trunk, crown, crown2], ['#3a2618', '#20402e', '#26503a']);
    var count = mobile ? 900 : 1800, spots = [];
    for (var k = 0; k < count * 4 && spots.length < count; k++) {
      var x = terr.minX + r() * (terr.maxX - terr.minX), z = terr.minZ + r() * (terr.maxZ - terr.minZ);
      var n = nearest(x, z);
      if (n.d < T.WALL + 4 || n.d > 230) continue;
      if (fbm(x * 0.02, z * 0.02) < 0.38 && n.d > 25) continue;
      spots.push([x, terr.height(x, z) - 0.2, z, 0.7 + r() * 0.8, r() * 6.28]);
    }
    var trees = new THREE.InstancedMesh(tree, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), spots.length);
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    spots.forEach(function (t, k) { q.setFromAxisAngle(up, t[4]); s.set(t[3], t[3] * (0.9 + (k % 5) * 0.08), t[3]); p.set(t[0], t[1], t[2]); m4.compose(p, q, s); trees.setMatrixAt(k, m4); });
    trees.castShadow = !mobile;
    scene.add(trees);

    // rocks
    var rockGeo = new THREE.DodecahedronGeometry(1, 0);
    var rocks = [], rc = mobile ? 120 : 260;
    for (k = 0; k < rc * 4 && rocks.length < rc; k++) {
      x = terr.minX + r() * (terr.maxX - terr.minX); z = terr.minZ + r() * (terr.maxZ - terr.minZ);
      n = nearest(x, z); if (n.d < T.WALL + 3 || n.d > 160) continue;
      rocks.push([x, terr.height(x, z), z, 0.6 + r() * 2.2, r() * 6]);
    }
    var rockMesh = new THREE.InstancedMesh(rockGeo, new THREE.MeshLambertMaterial({ color: '#6d5a66', flatShading: true }), rocks.length);
    rocks.forEach(function (t, k) { q.setFromAxisAngle(up, t[4]); s.set(t[3], t[3] * 0.7, t[3] * 1.1); p.set(t[0], t[1], t[2]); m4.compose(p, q, s); rockMesh.setMatrixAt(k, m4); });
    scene.add(rockMesh);

    // street lamps with glowing heads and light pools
    var poleGeo = new THREE.CylinderGeometry(0.08, 0.1, 6.5, 6); poleGeo.translate(0, 3.25, 0);
    var armGeo = new THREE.BoxGeometry(0.1, 0.1, 1.8); armGeo.translate(0, 6.4, -0.8);
    var pole = mergeGeos([poleGeo, armGeo], ['#2a2b33', '#2a2b33']);
    var headGeo = new THREE.BoxGeometry(0.5, 0.14, 0.8);
    var lamps = [];
    for (var sIdx = 20; sIdx < T.n; sIdx += 55) {
      var tp = T.pts[sIdx], side = (Math.floor(sIdx / 55) % 2) ? 1 : -1;
      lamps.push({ x: tp.x + tp.nx * side * (T.WALL + 0.9), y: tp.y, z: tp.z + tp.nz * side * (T.WALL + 0.9), rot: Math.atan2(tp.nx * side, tp.nz * side), side: side, p: tp });
    }
    var poles = new THREE.InstancedMesh(pole, new THREE.MeshLambertMaterial({ vertexColors: true }), lamps.length);
    var heads = new THREE.InstancedMesh(headGeo, new THREE.MeshBasicMaterial({ color: '#ffd9a0' }), lamps.length);
    var poolTex = canvasTex(128, 128, function (g, w, h) {
      var gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,200,140,0.55)'); gr.addColorStop(1, 'rgba(255,170,110,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    var poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    var poolGeo = new THREE.PlaneGeometry(12, 12); poolGeo.rotateX(-Math.PI / 2);
    var pools = new THREE.InstancedMesh(poolGeo, poolMat, lamps.length); scene.add(pools);
    var e = new THREE.Euler();
    lamps.forEach(function (l, k) {
      m4.makeRotationFromEuler(e.set(0, l.rot + Math.PI, 0)); m4.setPosition(l.x, l.y, l.z); poles.setMatrixAt(k, m4);
      var hx = l.x - l.p.nx * l.side * 1.6, hz = l.z - l.p.nz * l.side * 1.6;
      m4.makeRotationFromEuler(e.set(0, l.rot, 0)); m4.setPosition(hx, l.y + 6.32, hz); heads.setMatrixAt(k, m4);
      m4.makeTranslation(hx - l.p.nx * l.side * 1.5, l.y + 0.06, hz - l.p.nz * l.side * 1.5); pools.setMatrixAt(k, m4);
    });
    scene.add(poles); scene.add(heads);

    // distant ridge silhouettes
    var ring = new THREE.Group();
    var mm = new THREE.MeshBasicMaterial({ color: TH.ridge || '#2a1838', fog: false });
    var cx = (terr.minX + terr.maxX) / 2, cz = (terr.minZ + terr.maxZ) / 2;
    for (k = 0; k < 46; k++) {
      var a = k / 46 * Math.PI * 2 + r() * 0.1, rad = 900 + r() * 150, hgt = 120 + r() * 200;
      var cone = new THREE.Mesh(new THREE.ConeGeometry(150 + r() * 120, hgt, 5), mm);
      cone.position.set(cx + Math.cos(a) * rad, hgt / 2 - 40, cz + Math.sin(a) * rad);
      cone.rotation.y = r() * 6;
      ring.add(cone);
    }
    scene.add(ring);
  }

  function mergeGeos(geos, colors) {
    var pos = [], nor = [], col = [], c = new THREE.Color();
    geos.forEach(function (g, gi) {
      g = g.index ? g.toNonIndexed() : g;
      g.computeVertexNormals();
      c.set(colors[gi]);
      var p = g.attributes.position, n = g.attributes.normal;
      for (var k = 0; k < p.count; k++) { pos.push(p.getX(k), p.getY(k), p.getZ(k)); nor.push(n.getX(k), n.getY(k), n.getZ(k)); col.push(c.r, c.g, c.b); }
    });
    var out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return out;
  }

  function buildGantry(scene) {
    var p = T.pts[T.start + 18];
    var g = new THREE.Group();
    var mat = new THREE.MeshStandardMaterial({ color: '#23232b', metalness: 0.6, roughness: 0.4 });
    var legGeo = new THREE.BoxGeometry(0.5, 7, 0.5);
    [-1, 1].forEach(function (s) { var l = new THREE.Mesh(legGeo, mat); l.position.set(s * (T.WALL + 0.4), 3.5, 0); g.add(l); });
    var beam = new THREE.Mesh(new THREE.BoxGeometry(T.WALL * 2 + 1.4, 1.6, 0.5), mat); beam.position.y = 7.2; g.add(beam);
    var sign = canvasTex(1024, 128, function (c, w, h) {
      c.fillStyle = '#0d0b18'; c.fillRect(0, 0, w, h);
      c.font = '900 84px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.shadowColor = '#ff3fd2'; c.shadowBlur = 24; c.fillStyle = '#ffe4fb'; c.fillText(T.map.sign, w / 2, h / 2 + 4);
    });
    [1, -1].forEach(function (s) {
      var sm = new THREE.Mesh(new THREE.PlaneGeometry(T.WALL * 2 - 1, 1.3), new THREE.MeshBasicMaterial({ map: sign }));
      sm.position.set(0, 7.2, s * 0.26); if (s < 0) sm.rotation.y = Math.PI; g.add(sm);
    });
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = Math.atan2(p.tx, p.tz) + Math.PI;
    scene.add(g);
  }

  /* ---------- the car ---------- */
  function buildCar(paint) {
    var car = new THREE.Group();
    var body = new THREE.Group(); car.add(body);
    var paintMat = new THREE.MeshStandardMaterial({ color: paint, metalness: 0.45, roughness: 0.3, flatShading: true });
    var dark = new THREE.MeshStandardMaterial({ color: '#141419', metalness: 0.3, roughness: 0.55, flatShading: true });
    var glass = new THREE.MeshStandardMaterial({ color: '#7fb4c4', metalness: 0.5, roughness: 0.12, emissive: new THREE.Color('#13202c'), emissiveIntensity: 0.8, flatShading: true });

    /* Loft a closed shape through cross-sections along z. Each section is a list of
       [x, y] points on the left half (x >= 0) from the bottom centre round to the top centre. */
    function loft(stations, mat, capFront, capBack) {
      var pos = [], idx = [], n = stations[0].pts.length, full = n * 2 - 2;
      stations.forEach(function (st) {
        var ring = st.pts.slice();
        for (var k = n - 2; k >= 1; k--) ring.push([-st.pts[k][0], st.pts[k][1]]);
        ring.forEach(function (p) { pos.push(p[0], p[1], st.z); });
      });
      for (var s = 0; s < stations.length - 1; s++) for (var k = 0; k < full; k++) {
        var a = s * full + k, b = s * full + (k + 1) % full, c = a + full, d = b + full;
        idx.push(a, b, c, b, d, c);
      }
      function cap(s, flip) {
        var base = s * full, ci = pos.length / 3, cx = 0, cy = 0;
        for (var k = 0; k < full; k++) { cx += pos[(base + k) * 3]; cy += pos[(base + k) * 3 + 1]; }
        pos.push(cx / full, cy / full, stations[s].z);
        for (k = 0; k < full; k++) { var a = base + k, b = base + (k + 1) % full; if (flip) idx.push(ci, a, b); else idx.push(ci, b, a); }
      }
      if (capFront) cap(stations.length - 1, false);
      if (capBack) cap(0, true);
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      g = g.toNonIndexed(); g.computeVertexNormals();
      // make sure faces point outwards (flip if the first normal points into the body)
      var m = new THREE.Mesh(g, mat);
      return m;
    }
    function lerp(a, b, t) { return a + (b - a) * t; }
    // wheel arches: the body's lower edge lifts in a half circle over each wheel
    function sill(z) {
      var y = 0.24;
      [1.18, -1.42].forEach(function (wz) { var d = Math.abs(z - wz); if (d < 0.5) y = Math.max(y, 0.33 + Math.sqrt(0.25 - d * d) * 0.82); });
      return y;
    }
    // body profile (z from tail to nose): half width, shoulder height, deck height
    var prof = [
      [-2.22, 0.86, 0.62, 0.74], [-2.1, 0.92, 0.66, 0.84], [-1.8, 0.96, 0.68, 0.88], [-1.42, 0.98, 0.7, 0.9],
      [-1.1, 0.97, 0.7, 0.9], [-0.8, 0.93, 0.68, 0.88], [-0.4, 0.9, 0.64, 0.8], [0.0, 0.9, 0.62, 0.74],
      [0.4, 0.92, 0.62, 0.7], [0.8, 0.94, 0.62, 0.66], [1.18, 0.95, 0.6, 0.62], [1.55, 0.93, 0.55, 0.55],
      [1.85, 0.88, 0.47, 0.47], [2.08, 0.8, 0.38, 0.38], [2.22, 0.7, 0.3, 0.31]
    ];
    var st = [];
    for (var i = 0; i < prof.length - 1; i++) {
      var A = prof[i], B = prof[i + 1], steps = (Math.abs(A[0]) < 1.7 && A[0] > -1.95) ? 4 : 1;
      for (var s = 0; s < steps; s++) {
        var t = s / steps, z = lerp(A[0], B[0], t), w = lerp(A[1], B[1], t), sh = lerp(A[2], B[2], t), dk = lerp(A[3], B[3], t);
        var yb = sill(z);
        st.push({ z: z, pts: [[0, 0.2], [w * 0.9, 0.2], [w * 0.97, yb], [w, Math.max(yb + 0.02, sh - 0.12)], [w * 0.97, sh], [w * 0.8, dk], [0, dk + 0.02]] });
      }
    }
    var last = prof[prof.length - 1];
    st.push({ z: last[0], pts: [[0, 0.2], [last[1] * 0.9, 0.2], [last[1] * 0.97, 0.24], [last[1], last[2] - 0.04], [last[1] * 0.97, last[2]], [last[1] * 0.8, last[3]], [0, last[3] + 0.02]] });
    body.add(loft(st, paintMat, true, true));

    // dark lower body inside the arches (so the wheel wells read as openings)
    var tub = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 3.3), dark); tub.position.set(0, 0.36, -0.2); body.add(tub);

    // glasshouse: steep raked windscreen, low roof, long buttresses to the engine cover
    var cab = [
      [0.62, 0.7, 0.68], [0.3, 0.74, 0.86], [-0.05, 0.72, 1.06], [-0.35, 0.66, 1.13], [-0.6, 0.62, 1.12], [-0.85, 0.66, 1.02], [-1.2, 0.74, 0.92], [-1.5, 0.78, 0.88]
    ].map(function (c, k, arr) {
      var base = c[0] > 0 ? 0.62 + (0.62 - c[0]) * 0.1 : 0.66;
      var bw = c[1], tw = Math.min(c[1] - 0.12, 0.58);
      return { z: c[0], pts: [[0, base - 0.02], [bw, base], [bw * 0.97, base + 0.04], [tw, c[2] - 0.03], [tw * 0.85, c[2]], [0, c[2] + 0.01]] };
    });
    cab.reverse();
    body.add(loft(cab, glass, true, true));
    // painted roof panel and buttresses over the glass
    var roofSt = [[0.05, 1.07], [-0.3, 1.145], [-0.62, 1.135], [-0.9, 1.04]].map(function (r) { return { z: r[0], pts: [[0, r[1]], [0.5, r[1] - 0.04], [0.52, r[1] - 0.02], [0, r[1] + 0.02]] }; }).reverse();
    body.add(loft(roofSt, paintMat, true, true));
    [-1, 1].forEach(function (sd) {
      var bt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.9), paintMat);
      bt.position.set(sd * 0.68, 0.93, -1.15); bt.rotation.x = -0.18; body.add(bt);
      // side air intake behind the door
      var intake = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.55), dark);
      intake.position.set(sd * 0.955, 0.56, -0.78); intake.rotation.y = sd * 0.12; body.add(intake);
      // door shut line
      var line = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.36, 0.02), dark); line.position.set(sd * 0.92, 0.5, -0.32); body.add(line);
      // mirror on a stalk
      var mir = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.1), dark); mir.position.set(sd * 0.92, 0.86, 0.4); body.add(mir);
      // side skirt
      var sk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 1.6), dark); sk.position.set(sd * 0.93, 0.26, -0.12); body.add(sk);
    });
    // engine cover louvres
    for (var l = 0; l < 5; l++) {
      var lv = new THREE.Mesh(new THREE.BoxGeometry(0.9 - l * 0.04, 0.025, 0.05), dark);
      lv.position.set(0, 0.915 - l * 0.004, -1.25 - l * 0.13); body.add(lv);
    }
    // short ducktail spoiler
    var duck = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.22), paintMat); duck.position.set(0, 0.88, -2.08); duck.rotation.x = -0.25; body.add(duck);
    // front intakes and rear diffuser
    [-0.55, 0.55].forEach(function (x) { var fi = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.06), dark); fi.position.set(x, 0.3, 2.18); body.add(fi); });
    var diff = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.12), dark); diff.position.set(0, 0.3, -2.2); body.add(diff);

    // lights: swept headlights on the nose, wide tail lights
    var headMat = new THREE.MeshBasicMaterial({ color: '#fff6dc' });
    var tailMat = new THREE.MeshBasicMaterial({ color: '#ff2a3a' });
    [-1, 1].forEach(function (sd) {
      var hg = new THREE.BufferGeometry();
      hg.setAttribute('position', new THREE.Float32BufferAttribute([
        sd * 0.42, 0.535, 1.86, sd * 0.78, 0.52, 1.72, sd * 0.72, 0.44, 2.02,
        sd * 0.42, 0.535, 1.86, sd * 0.72, 0.44, 2.02, sd * 0.4, 0.46, 2.05], 3));
      var hm = new THREE.Mesh(hg, headMat); hm.material.side = THREE.DoubleSide; body.add(hm);
      var t = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.12, 0.05), tailMat); t.position.set(sd * 0.55, 0.64, -2.235); body.add(t);
      var tb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.05), dark); tb.position.set(sd * 0.55, 0.55, -2.23); body.add(tb);
    });
    var exhaustMat = new THREE.MeshStandardMaterial({ color: '#9a9aa2', metalness: 1, roughness: 0.3 });
    [-0.09, 0.09].forEach(function (x) {
      var ex = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.2, 10), exhaustMat);
      ex.rotation.x = Math.PI / 2; ex.position.set(x, 0.34, -2.25); body.add(ex);
    });

    // wheels: tyre, five-spoke rim, glowing brake disc + caliper
    var wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.27, 18); wheelGeo.rotateZ(Math.PI / 2);
    var rimGeo = new THREE.CylinderGeometry(0.23, 0.23, 0.04, 18); rimGeo.rotateZ(Math.PI / 2);
    var spokeGeo = new THREE.BoxGeometry(0.03, 0.4, 0.07);
    var hubGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.06, 8); hubGeo.rotateZ(Math.PI / 2);
    var discGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.03, 16); discGeo.rotateZ(Math.PI / 2);
    var tyreMat = new THREE.MeshStandardMaterial({ color: '#121216', roughness: 0.95 });
    var rimMat = new THREE.MeshStandardMaterial({ color: '#d7dae2', metalness: 0.85, roughness: 0.25 });
    var rimDark = new THREE.MeshStandardMaterial({ color: '#2a2b31', metalness: 0.6, roughness: 0.4 });
    var discMat = new THREE.MeshStandardMaterial({ color: '#555', emissive: new THREE.Color('#ff4a10'), emissiveIntensity: 0, metalness: 0.6, roughness: 0.5 });
    var calMat = new THREE.MeshStandardMaterial({ color: '#d8202c', roughness: 0.5 });
    var wheels = [];
    [[1.18, 0.84], [1.18, -0.84], [-1.42, 0.84], [-1.42, -0.84]].forEach(function (w, i) {
      var sd = Math.sign(w[1]);
      var pivot = new THREE.Group(); pivot.position.set(w[1], 0.34, w[0]);
      var spin = new THREE.Group(); pivot.add(spin);
      spin.add(new THREE.Mesh(wheelGeo, tyreMat));
      var face = new THREE.Group(); face.position.x = sd * 0.125; spin.add(face);
      face.add(new THREE.Mesh(rimGeo, rimDark));
      for (var k = 0; k < 5; k++) { var sp = new THREE.Mesh(spokeGeo, rimMat); sp.rotation.x = k / 5 * Math.PI * 2; sp.position.x = sd * 0.015; face.add(sp); }
      var hub = new THREE.Mesh(hubGeo, rimMat); hub.position.x = sd * 0.02; face.add(hub);
      var lip = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.018, 6, 24), rimMat); lip.rotation.y = Math.PI / 2; lip.position.x = sd * 0.01; face.add(lip);
      var disc = new THREE.Mesh(discGeo, discMat); disc.position.x = sd * 0.08; pivot.add(disc);
      var cal = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.09), calMat); cal.position.set(sd * 0.08, 0.13, w[0] > 0 ? -0.08 : 0.08); pivot.add(cal);
      car.add(pivot);
      wheels.push({ pivot: pivot, spin: spin, front: i < 2 });
    });
    car.traverse(function (o) { if (o.isMesh) o.castShadow = true; });

    // headlight beams
    var spot = new THREE.SpotLight('#fff1d6', 60, 70, 0.5, 0.6, 1.4);
    spot.position.set(0, 0.7, 1.9); spot.target.position.set(0, 0, 14);
    car.add(spot); car.add(spot.target);
    // under-glow
    var glowTex = canvasTex(64, 64, function (g, w, h) {
      var gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    var under = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 6), new THREE.MeshBasicMaterial({ map: glowTex, color: '#b04bff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 }));
    under.rotation.x = -Math.PI / 2; under.position.y = 0.04; car.add(under);
    var shadowBlob = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.0), new THREE.MeshBasicMaterial({ map: glowTex, color: '#000', transparent: true, opacity: 0.55, depthWrite: false }));
    shadowBlob.rotation.x = -Math.PI / 2; shadowBlob.position.y = 0.03; car.add(shadowBlob);

    return { group: car, body: body, wheels: wheels, discMat: discMat, paintMat: paintMat, tailMat: tailMat, spot: spot, glowTex: glowTex };
  }

  function World(renderer, opts) {
    var scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(TH.fog || '#5a2f52', 90, 620);
    this.mobile = !!opts.mobile;
    makeSky(scene);
    var hemi = new THREE.HemisphereLight(TH.hemiSky || '#b39cff', TH.hemiGround || '#4a2a34', 1.6); scene.add(hemi);
    var sun = this.sun = new THREE.DirectionalLight(TH.sunCol || '#ffb27a', 2.8);
    sun.position.set(-75, 18, 66);
    if (!this.mobile) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      var sc = sun.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 200;
      sun.shadow.bias = -0.0008;
    }
    scene.add(sun); scene.add(sun.target);
    var terr = this.terrain = buildTerrain(scene);
    buildRoad(scene);
    buildBarriers(scene);
    this.zones = buildZones(scene);
    buildScenery(scene, terr, this.mobile);
    buildGantry(scene);
    this.car = buildCar(opts.paint || '#ff5a36');
    scene.add(this.car.group);
    this.camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 2000);
  }

  World.prototype.setPaint = function (hex) { this.car.paintMat.color.set(hex); };

  World.prototype.flashZone = function (id) { var z = this.zones[id]; if (z) z.flash = 1; };

  var WHITE = new THREE.Color('#ffffff');
  World.prototype.update = function (dt, t, carState) {
    for (var k = 0; k < this.zones.length; k++) {
      var z = this.zones[k];
      z.flash = Math.max(0, z.flash - dt * 1.4);
      var pulse = 0.65 + 0.25 * Math.sin(t * 4 + k);
      z.mat.opacity = Math.min(1, pulse + z.flash);
      z.mat.color.copy(z.base).lerp(WHITE, z.flash * 0.45);
      z.postMat.color.copy(z.mat.color);
    }
    // keep the shadow camera on the car
    if (carState) {
      this.sun.position.set(carState.x - 75, carState.y + 40, carState.z + 66);
      this.sun.target.position.set(carState.x, carState.y, carState.z);
    }
  };

  SS.World = World;
  SS.worldNoise = { nearest: nearest };
})(window);
