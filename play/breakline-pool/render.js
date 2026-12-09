/* Small self-contained WebGL renderer. No remote assets. */
class PoolRenderer {
 constructor(canvas) {
  this.canvas = canvas;
  const gl = this.gl = canvas.getContext('webgl', {
   antialias: true,
   alpha: false,
   preserveDrawingBuffer: true
  });
  if (!gl) throw Error('WebGL is unavailable');
  const vs = `attribute vec3 aPos,aNormal;attribute vec2 aUV;uniform vec3 uPos,uScale,uEye,uRight,uUp,uForward;uniform mat3 uRot;uniform vec2 uLens;varying vec3 vWorld,vNormal;varying vec2 vUV;void main(){vec3 p=uRot*(aPos*uScale)+uPos;vWorld=p;vNormal=normalize(uRot*(aNormal/uScale));vUV=aUV;vec3 d=p-uEye;float z=dot(d,uForward);gl_Position=vec4(dot(d,uRight)*uLens.x,dot(d,uUp)*uLens.y,1.020202*z-.1010101,z);}`;
  const fs = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec4 uColor;uniform vec3 uEye;uniform float uKind;uniform sampler2D uTex,uTex2;varying vec3 vWorld,vNormal;varying vec2 vUV;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}void main(){vec3 n=normalize(vNormal);vec3 c=uColor.rgb;float grain=hash(floor(vWorld.xz*430.0));if(uKind==1.0){c*=.93+.13*grain+.03*sin(vWorld.x*960.0);}if(uKind==2.0){float g=sin(vWorld.x*66.0+sin(vWorld.z*5.0)*2.5)+sin(vWorld.x*183.0+sin(vWorld.z*12.0));c*=.89+.065*g+.06*grain;}if(uKind==3.0)c=texture2D(uTex,vUV).rgb;if(uKind==6.0){if(texture2D(uTex2,vUV).r<.5)discard;c=texture2D(uTex,vUV).rgb*1.12;}if(uKind==7.0)c=texture2D(uTex,vUV).rgb;if(uKind==4.0){gl_FragColor=uColor;return;}if(uKind==5.0){float d=length(vUV-.5)*2.0;gl_FragColor=vec4(c,uColor.a*(1.0-smoothstep(.15,1.0,d)));return;}vec3 light=normalize(vec3(-.6,2.4,.8));float dif=max(0.0,dot(n,light));vec3 h=normalize(light+normalize(uEye-vWorld));float spec=pow(max(0.0,dot(n,h)),uKind==3.0?75.0:uKind>=6.0?40.0:24.0)*(uKind==3.0?.65:uKind==7.0?.35:uKind==6.0?.12:uKind==2.0?.14:.025);float ambience=.62+.40*dif;gl_FragColor=vec4(c*ambience+spec,uColor.a);}`;

  function shader(type, src) {
   let s = gl.createShader(type);
   gl.shaderSource(s, src);
   gl.compileShader(s);
   if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
   return s;
  }
  let pr = this.program = gl.createProgram();
  gl.attachShader(pr, shader(gl.VERTEX_SHADER, vs));
  gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pr));
  gl.useProgram(pr);
  this.a = {};
  this.u = {};
  for (let k of ['aPos', 'aNormal', 'aUV']) this.a[k] = gl.getAttribLocation(pr, k);
  for (let k of ['uPos', 'uScale', 'uEye', 'uRight', 'uUp', 'uForward', 'uRot', 'uLens', 'uColor', 'uKind', 'uTex', 'uTex2']) this.u[k] = gl.getUniformLocation(pr, k);
  this.meshes = {
   box: this.mesh(this.box()),
   sphere: this.mesh(this.sphere(32, 20)),
   disk: this.mesh(this.disk(64)),
   rod: this.mesh(this.rod(20))
  };
  this.textures = PoolPhysics.colors.map((c, i) => this.texture(c, i));
  gl.uniform1i(this.u.uTex, 0);
  gl.uniform1i(this.u.uTex2, 1);
  this.models = {};
  if (window.PoolAssets) {
   let A = window.PoolAssets;
   for (let k of ['table', 'cue']) {
    if (!A[k]) continue;
    let v = new Float32Array(this.bytes(A[k].v)),
     ix = new Uint16Array(this.bytes(A[k].i));
    this.meshes[k] = this.mesh(v, ix);
    this.models[k] = {
     tex: this.image(A[k].tex),
     alpha: A[k].alpha ? this.image(A[k].alpha) : null
    };
   }
  }
  this.top = false;
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  this.I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
 }
 mesh(v, ix = null) {
  let gl = this.gl,
   b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, v instanceof Float32Array ? v : new Float32Array(v), gl.STATIC_DRAW);
  let m = {
   b,
   count: v.length / 8
  };
  if (ix) {
   m.ib = gl.createBuffer();
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
   m.icount = ix.length
  }
  return m;
 }
 bytes(b64) {
  let s = atob(b64),
   u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u.buffer
 }
 /* Texture from a data URI: a 1x1 placeholder until the image has decoded. */
 image(src) {
  let gl = this.gl,
   t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([60, 70, 55, 255]));
  let img = new Image();
  img.onload = () => {
   gl.bindTexture(gl.TEXTURE_2D, t);
   gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
   let pot = (img.width & (img.width - 1)) === 0 && (img.height & (img.height - 1)) === 0;
   gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, pot ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
   if (!pot) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
   }
   if (pot) gl.generateMipmap(gl.TEXTURE_2D);
   let ext = gl.getExtension('EXT_texture_filter_anisotropic');
   if (ext) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
   this.loaded = (this.loaded || 0) + 1
  };
  img.src = src;
  return t
 }
 box() {
  let v = [],
   faces = [
    [
     [1, 0, 0],
     [.5, -.5, -.5],
     [.5, .5, -.5],
     [.5, .5, .5],
     [.5, -.5, .5]
    ],
    [
     [-1, 0, 0],
     [-.5, -.5, .5],
     [-.5, .5, .5],
     [-.5, .5, -.5],
     [-.5, -.5, -.5]
    ],
    [
     [0, 1, 0],
     [-.5, .5, -.5],
     [-.5, .5, .5],
     [.5, .5, .5],
     [.5, .5, -.5]
    ],
    [
     [0, -1, 0],
     [-.5, -.5, .5],
     [-.5, -.5, -.5],
     [.5, -.5, -.5],
     [.5, -.5, .5]
    ],
    [
     [0, 0, 1],
     [.5, -.5, .5],
     [.5, .5, .5],
     [-.5, .5, .5],
     [-.5, -.5, .5]
    ],
    [
     [0, 0, -1],
     [-.5, -.5, -.5],
     [-.5, .5, -.5],
     [.5, .5, -.5],
     [.5, -.5, -.5]
    ]
   ];
  for (let [n, ...p] of faces)
   for (let i of [0, 1, 2, 0, 2, 3]) v.push(...p[i], ...n, i === 1 || i === 2 ? 1 : 0, i >= 2 ? 1 : 0);
  return v;
 }
 sphere(m, n) {
  let v = [];

  function point(i, j) {
   let t = i / n * Math.PI,
    p = j / m * Math.PI * 2,
    x = Math.sin(t) * Math.cos(p),
    y = Math.cos(t),
    z = Math.sin(t) * Math.sin(p);
   return [x, y, z, x, y, z, j / m, i / n];
  }
  for (let i = 0; i < n; i++)
   for (let j = 0; j < m; j++)
    for (let [a, b] of [
      [i, j],
      [i + 1, j],
      [i + 1, j + 1],
      [i, j],
      [i + 1, j + 1],
      [i, j + 1]
     ]) v.push(...point(a, b));
  return v;
 }
 disk(n) {
  let v = [];
  for (let i = 0; i < n; i++) {
   v.push(0, 0, 0, 0, 1, 0, .5, .5);
   for (let j of [i, i + 1]) {
    let t = j / n * 2 * Math.PI,
     x = Math.cos(t),
     z = Math.sin(t);
    v.push(x, 0, z, 0, 1, 0, (x + 1) / 2, (z + 1) / 2);
   }
  }
  return v;
 }
 rod(n) {
  let v = [];
  for (let i = 0; i < n; i++) {
   let p = j => {
    let t = j / n * Math.PI * 2,
     y = Math.cos(t),
     z = Math.sin(t);
    return [y, z]
   };
   let a = p(i),
    b = p(i + 1);
   for (let [x, k] of [
     [-.5, a],
     [.5, a],
     [.5, b],
     [-.5, a],
     [.5, b],
     [-.5, b]
    ]) v.push(x, ...k, 0, ...k, 0, 0);
  }
  return v;
 }
 texture(color, n) {
  let c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  let g = c.getContext('2d');
  g.fillStyle = n >= 9 ? '#f4f0e2' : color;
  g.fillRect(0, 0, 512, 256);
  if (n >= 9) {
   g.fillStyle = color;
   g.fillRect(0, 70, 512, 116);
  }
  if (n) {
   for (let x of [64, 320]) {
    for (let y of [83, 173]) {
     g.fillStyle = '#f8f6e8';
     g.beginPath();
     g.ellipse(x, y, 30, 30, 0, 0, Math.PI * 2);
     g.fill();
     g.fillStyle = '#151716';
     g.font = 'bold 34px Arial';
     g.textAlign = 'center';
     g.textBaseline = 'middle';
     g.fillText(n, x, y + 1);
    }
   }
  }
  let gl = this.gl,
   t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return t;
 }
 rgb(s) {
  if (Array.isArray(s)) return s;
  return [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255, 1];
 }
 obj(mesh, pos, scale, color, kind = 0, rot = this.I, tex = null, tex2 = null) {
  let gl = this.gl,
   u = this.u,
   m = this.meshes[mesh];
  gl.bindBuffer(gl.ARRAY_BUFFER, m.b);
  for (let [k, n, off] of [
    ['aPos', 3, 0],
    ['aNormal', 3, 12],
    ['aUV', 2, 24]
   ]) {
   gl.enableVertexAttribArray(this.a[k]);
   gl.vertexAttribPointer(this.a[k], n, gl.FLOAT, false, 32, off);
  }
  gl.uniform3fv(u.uPos, pos);
  gl.uniform3fv(u.uScale, scale);
  gl.uniformMatrix3fv(u.uRot, false, rot);
  gl.uniform4fv(u.uColor, this.rgb(color));
  gl.uniform1f(u.uKind, kind);
  if (tex2) {
   gl.activeTexture(gl.TEXTURE1);
   gl.bindTexture(gl.TEXTURE_2D, tex2);
   gl.activeTexture(gl.TEXTURE0)
  }
  if (tex) gl.bindTexture(gl.TEXTURE_2D, tex);
  if (m.ib) {
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
   gl.drawElements(gl.TRIANGLES, m.icount, gl.UNSIGNED_SHORT, 0)
  } else gl.drawArrays(gl.TRIANGLES, 0, m.count);
 }
 /* Cue elevation (radians): low for an open table, raised when the cue ball sits near a cushion so the
    stick passes over the rail instead of through it. */
 static cueTilt(c, a, gap) {
  let {
   R,
   L,
   W
  } = PoolPhysics, bx = -Math.cos(a), bz = -Math.sin(a), s = Infinity;
  if (Math.abs(bx) > 1e-6) s = Math.min(s, ((bx > 0 ? L : -L) - c.x) / bx);
  if (Math.abs(bz) > 1e-6) s = Math.min(s, ((bz > 0 ? W : -W) - c.z) / bz);
  s = Math.max(0, s);
  // height the cue needs above the ball centre where the rail starts (rail top 5.4 cm + cue radius + margin)
  let need = .054 + .007 + .01 * s + .006 - R;
  return Math.min(.75, Math.max(.07, Math.atan2(need, s + gap)))
 }
 /* Aim guide: contact point, object-ball path, cue-ball path after contact, or first cushion bounce. */
 static guide(balls, a) {
  let {
   R,
   L,
   W
  } = PoolPhysics, c = balls[0], dx = Math.cos(a), dz = Math.sin(a), tr = PoolPhysics.trace(balls, a);
  if (!Number.isFinite(tr.x)) return null;
  let g = {
   x: tr.x,
   z: tr.z
  };
  if (tr.hit) {
   let b = tr.hit,
    nx = b.x - tr.x,
    nz = b.z - tr.z,
    nl = Math.hypot(nx, nz) || 1;
   nx /= nl;
   nz /= nl;
   let cos = Math.max(0, dx * nx + dz * nz),
    ol = .12 + .5 * cos;
   g.obj = {
    x0: b.x + nx * R,
    z0: b.z + nz * R,
    x1: b.x + nx * (R + ol),
    z1: b.z + nz * (R + ol)
   };
   let tx = dx - cos * nx,
    tz = dz - cos * nz,
    tl = Math.hypot(tx, tz);
   if (tl > .02) {
    let cl = .45 * tl;
    g.cue = {
     x1: tr.x + tx / tl * cl,
     z1: tr.z + tz / tl * cl
    };
   }
  } else {
   let bx = Math.abs(tr.x) >= L - R - 1e-6 ? -dx : dx,
    bz = Math.abs(tr.z) >= W - R - 1e-6 ? -dz : dz;
   g.bounce = {
    x1: tr.x + bx * .3,
    z1: tr.z + bz * .3
   };
  }
  return g;
 }
 rotate(a) {
  return [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
 }
 line(x, z, x2, z2, y, width, color) {
  let dx = x2 - x,
   dz = z2 - z;
  this.obj('box', [(x + x2) / 2, y, (z + z2) / 2], [Math.max(.0001, Math.hypot(dx, dz)), .001, width], color, 4, this.rotate(Math.atan2(dz, dx)));
 }
 /* Camera shared by both renderers. k: 1 = overhead, 0 = perspective; framing is fitted to the canvas. */
 static camera(k, aspect) {
  let norm = a => {
    let d = Math.hypot(...a);
    return a.map(v => v / d)
   },
   cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let fy = 1 / Math.tan(36 * Math.PI / 360),
   fx = fy / aspect;
  // overhead: just enough height to show table and cushions with a small margin
  let hTop = Math.max(.76 * fy, 1.31 * fy / aspect);
  let top = [0, hTop, .001];
  let d3 = Math.max(.76, 1.32 / aspect);
  let persp = [0, 2.3 * d3, 2.2 * d3];
  let e = k * k * (3 - 2 * k);
  let eye = top.map((v, i) => v * e + persp[i] * (1 - e));
  // lift the arc a little mid-transition so the camera swings over the rail instead of through it
  eye[1] += Math.sin(e * Math.PI) * .35;
  let target = [0, -.045 * (1 - e), 0],
   f = norm(target.map((v, i) => v - eye[i])),
   right = norm(cross(f, [0, 1, 0])),
   up = cross(right, f);
  return {
   eye,
   f,
   right,
   up,
   fx,
   fy
  };
 }
 /* Advance the camera blend toward the requested view. */
 blend() {
  let now = performance.now(),
   dt = Math.min(.1, ((now - (this.lastT || now)) / 1000));
  this.lastT = now;
  let goal = this.top ? 1 : 0;
  if (this.k === undefined) this.k = goal;
  let step = dt / .55;
  this.k = this.k < goal ? Math.min(goal, this.k + step) : Math.max(goal, this.k - step);
  return this.k;
 }
 setup() {
  let c = this.canvas,
   gl = this.gl,
   d = Math.min(1.7, devicePixelRatio || 1),
   w = Math.max(1, Math.round(c.clientWidth * d)),
   h = Math.max(1, Math.round(c.clientHeight * d));
  if (c.width !== w || c.height !== h) {
   c.width = w;
   c.height = h;
  }
  gl.viewport(0, 0, w, h);
  this.view = PoolRenderer.camera(this.blend(), w / h);
  let {
   eye,
   f,
   right,
   up,
   fx,
   fy
  } = this.view;
  gl.uniform3fv(this.u.uEye, eye);
  gl.uniform3fv(this.u.uForward, f);
  gl.uniform3fv(this.u.uRight, right);
  gl.uniform3fv(this.u.uUp, up);
  gl.uniform2fv(this.u.uLens, [fx, fy]);
  gl.clearColor(.075, .1, .085, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
 }
 point(clientX, clientY) {
  if (!this.view) return null;
  let r = this.canvas.getBoundingClientRect(),
   nx = 2 * (clientX - r.left) / r.width - 1,
   ny = 1 - 2 * (clientY - r.top) / r.height,
   {
    eye,
    f,
    right,
    up,
    fx,
    fy
   } = this.view,
   dir = f.map((v, i) => v + right[i] * nx / fx + up[i] * ny / fy);
  if (Math.abs(dir[1]) < .0001) return null;
  let t = (PoolPhysics.R - eye[1]) / dir[1];
  return {
   x: eye[0] + t * dir[0],
   z: eye[2] + t * dir[2]
  };
 }
 draw(state) {
  this.setup();
  let {
   R,
   L,
   W,
   P
  } = PoolPhysics;
  let o = (...a) => this.obj(...a);
  let gl = this.gl;
  // ---- the room: plank floor, rug, panelled walls, pictures and a cue rack
  o('box', [0, -.786, 0], [14, .05, 12], '#4a3020', 2);
  for (let i = -13; i <= 13; i++) o('box', [i * .5 + .25, -.760, 0], [.006, .002, 12], '#2a1b12', 4);
  o('box', [0, -.759, 0], [4.6, .006, 3.1], '#b48a4e', 1);
  o('box', [0, -.755, 0], [4.4, .006, 2.9], '#5b1d22', 1);
  o('box', [0, -.752, 0], [4.0, .006, 2.5], '#c39a58', 1);
  o('box', [0, -.749, 0], [3.94, .006, 2.44], '#6d2329', 1);
  gl.depthMask(false);
  o('disk', [0, -.744, 0], [2.4, 1, 1.7], [1, .86, .55, .2], 5);
  gl.depthMask(true);
  // back wall and side walls (close enough to frame the 3D view)
  const BZ = -1.74, SX = 3.4;
  o('box', [0, .6, BZ - .05], [9, 2.9, .1], '#22352d', 1);
  o('box', [0, -.38, BZ + .02], [9, .82, .04], '#4b2d1c', 2);
  o('box', [0, .05, BZ + .04], [9, .06, .06], '#7a5030', 2);
  for (let x of [-1, 1]) {
   o('box', [x * (SX + .05), .6, 0], [.1, 2.9, 8], '#22352d', 1);
   o('box', [x * (SX - .02), -.38, 0], [.04, .82, 8], '#4b2d1c', 2);
   o('box', [x * (SX - .04), .05, 0], [.06, .06, 8], '#7a5030', 2);
  }
  // framed pictures on the back wall
  for (let [x, w, col] of [[-2.25, .8, '#3c6a5a'], [0, 1.3, '#8a5a35'], [2.25, .8, '#4d4a78']]) {
   o('box', [x, .5, BZ + .03], [w + .1, .56, .04], '#c49a5a', 2);
   o('box', [x, .5, BZ + .055], [w, .46, .02], col, 1);
   o('box', [x, .44, BZ + .07], [w * .7, .035, .01], '#e8d6a8', 4);
  }
  // cue rack on the left wall
  o('box', [-SX + .06, -.05, -.4], [.05, .07, 1.1], '#5a3520', 2);
  for (let i = 0; i < 5; i++) o('box', [-SX + .08, .25, -.84 + i * .22], [.024, 1.1, .024], i % 2 ? '#c49a62' : '#8a5a34', 2);
  // wall lamps throwing warm light
  for (let x of [-1.15, 1.15]) {
   o('box', [x, .98, BZ + .06], [.2, .12, .1], '#e0be76', 0);
   gl.depthMask(false);
   o('disk', [x, .75, BZ + .08], [.75, 1, .75], [1, .85, .5, .16], 5, [1, 0, 0, 0, 0, 1, 0, -1, 0]);
   gl.depthMask(true);
  }

  if (this.models.table) {
   o('table', [0, 0, 0], [1, 1, 1], '#ffffff', 6, this.I, this.models.table.tex, this.models.table.alpha);
  } else {
   // no model data: plain cloth and rails sized to the playing area
   o('box', [0, -.004, 0], [2 * L, .008, 2 * W], '#326f48', 1);
   for (let z of [-1, 1]) o('box', [0, .03, z * (W + .06)], [2 * L + .24, .06, .12], '#664128', 2);
   for (let x of [-1, 1]) o('box', [x * (L + .06), .03, 0], [.12, .06, 2 * W], '#664128', 2);
  }
  gl.depthMask(false);
  for (let b of state.balls)
   if (b.active) o('disk', [b.x + .009, .002, b.z + .009], [R * 1.65, 1, R * 1.36], [0.02, .04, .025, .5], 5);
  gl.depthMask(true);
  // placing the cue ball: translucent preview that turns red on an illegal spot
  if (state.placing && state.hover) {
   let h = state.hover;
   gl.depthMask(false);
   o('disk', [h.x, .004, h.z], [R * 1.25, 1, R * 1.25], h.ok ? [1, 1, 1, .28] : [.9, .25, .2, .4], 4);
   gl.depthMask(true);
   if (h.ok) o('sphere', [h.x, R, h.z], [R, R, R], [1, 1, 1, .55], 0);
  }
  if (state.lock != null) {
   let t = state.balls.find(b => b.n === state.lock && b.active);
   if (t && state.ready) {
    gl.depthMask(false);
    o('disk', [t.x, .003, t.z], [R * 1.55, 1, R * 1.55], [.95, .8, .45, .35], 4);
    gl.depthMask(true);
   }
  }
  if ((state.ready || state.strike > 0) && state.balls[0].active && !state.placing) {
   let c = state.balls[0],
    a = state.angle,
    dx = Math.cos(a),
    dz = Math.sin(a);
   if (state.ready && state.guide !== false) {
    let g = PoolRenderer.guide(state.balls, a);
    gl.depthMask(false);
    if (g) {
     this.line(c.x + dx * R, c.z + dz * R, g.x, g.z, .003, .004, [.94, .94, .79, .6]);
     // ghost ball where the cue ball will be at contact
     o('disk', [g.x, .0035, g.z], [R, 1, R], [1, 1, 1, .22], 4);
     o('disk', [g.x, .0036, g.z], [R * .82, 1, R * .82], [.14, .3, .2, .55], 4);
     if (g.obj) {
      this.line(g.obj.x0, g.obj.z0, g.obj.x1, g.obj.z1, .003, .0045, [.98, .86, .52, .75]);
      if (g.cue) this.line(g.x, g.z, g.cue.x1, g.cue.z1, .003, .003, [.85, .9, 1, .4]);
     } else if (g.bounce) this.line(g.x, g.z, g.bounce.x1, g.bounce.z1, .003, .003, [.94, .94, .79, .3]);
    }
    gl.depthMask(true);
   }
   // cue stick: pulls back with power, strikes forward, and is raised enough to clear the rails
   let back = R + .024 + state.power * .0011,
    gap = state.strike > 0 ? R + .004 + (back - R - .004) * (1 - state.strike) : back,
    tilt = PoolRenderer.cueTilt(c, a, gap),
    ct = Math.cos(tilt),
    st = Math.sin(tilt),
    d = [dx * ct, -st, dz * ct],
    up = [dx * st, ct, dz * st],
    side = [d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]],
    tip = [c.x - d[0] * gap, R - d[1] * gap, c.z - d[2] * gap];
   if (this.models.cue) o('cue', tip, [1, 1, 1], '#ffffff', 7, [...d, ...up, ...side], this.models.cue.tex);
   else {
    let len = .96,
     mid = [tip[0] - d[0] * len / 2, tip[1] - d[1] * len / 2, tip[2] - d[2] * len / 2];
    o('rod', mid, [len, .012, .012], '#b78d56', 2, [...d, ...up, ...side]);
   }
  }
  for (let b of state.balls)
   if (b.active) {
    let a = b.roll,
     ux = b.axisX,
     uz = b.axisZ,
     cs = Math.cos(a),
     sn = Math.sin(a),
     t = 1 - cs;
    let rot = [t * ux * ux + cs, uz * sn, t * ux * uz, -uz * sn, cs, ux * sn, t * ux * uz, -ux * sn, t * uz * uz + cs];
    o('sphere', [b.x, R, b.z], [R, R, R], '#ffffff', 3, rot, this.textures[b.n]);
   }
  for (let d of state.sinking || []) {
   let t = Math.min(1, d.t),
    x = d.x + (d.px - d.x) * Math.min(1, t * 1.6),
    z = d.z + (d.pz - d.z) * Math.min(1, t * 1.6),
    sc = R * (1 - .35 * t);
   o('sphere', [x, R - t * .09, z], [sc, sc, sc], '#ffffff', 3, this.I, this.textures[d.n]);
  }
  if (state.called >= 0 && state.ready && state.onEight) {
   let [x, z] = P[state.called];
   o('disk', [x, .011, z], [.103, 1, .103], [.95, .74, .3, .45], 4);
   o('disk', [x, .012, z], [.084, 1, .084], '#090b09', 4);
  }
 }
}