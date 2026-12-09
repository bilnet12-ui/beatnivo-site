/* CPU-rendered perspective fallback for browsers without WebGL. */
class PoolFallback {
 constructor(canvas) {
  this.canvas = canvas;
  this.g = canvas.getContext('2d');
  if (!this.g) throw Error('Canvas unavailable');
  this.top = false;
 }
 setup() {
  let c = this.canvas,
   d = Math.min(1.7, devicePixelRatio || 1),
   w = Math.max(1, Math.round(c.clientWidth * d)),
   h = Math.max(1, Math.round(c.clientHeight * d));
  if (c.width !== w || c.height !== h) {
   c.width = w;
   c.height = h;
  }
  this.w = w;
  this.h = h;
  this.view = PoolRenderer.camera(PoolRenderer.prototype.blend.call(this), w / h);
  let g = this.g,
   bg = g.createRadialGradient(w * .5, h * .45, 0, w * .5, h * .45, w * .6);
  bg.addColorStop(0, '#2d4238');
  bg.addColorStop(1, '#141c18');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
 }
 point(x, y) {
  return PoolRenderer.prototype.point.call(this, x, y)
 }
 proj(p) {
  let {
   eye,
   f,
   right,
   up,
   fx,
   fy
  } = this.view, d = p.map((v, i) => v - eye[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), z = dot(d, f);
  return [this.w * (.5 + .5 * fx * dot(d, right) / z), this.h * (.5 - .5 * fy * dot(d, up) / z), z];
 }
 poly(points, color, stroke = null) {
  let g = this.g;
  g.beginPath();
  points.map(p => this.proj(p)).forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]));
  g.closePath();
  g.fillStyle = color;
  g.fill();
  if (stroke) {
   g.strokeStyle = stroke;
   g.lineWidth = .8;
   g.stroke();
  }
 }
 rect(x, z, w, h, y, color) {
  this.poly([
   [x - w / 2, y, z - h / 2],
   [x + w / 2, y, z - h / 2],
   [x + w / 2, y, z + h / 2],
   [x - w / 2, y, z + h / 2]
  ], color)
 }
 shade(hex, k) {
  return '#' + [1, 3, 5].map(i => Math.round(Math.max(0, Math.min(255, parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('')
 }
 box(x, y, z, w, h, d, c) {
  let a = x - w / 2,
   b = x + w / 2,
   e = z - d / 2,
   f = z + d / 2,
   l = y - h / 2,
   u = y + h / 2;
  let side = [
   [
    [a, l, e],
    [b, l, e],
    [b, u, e],
    [a, u, e]
   ],
   [
    [a, l, f],
    [b, l, f],
    [b, u, f],
    [a, u, f]
   ],
   [
    [a, l, e],
    [a, l, f],
    [a, u, f],
    [a, u, e]
   ],
   [
    [b, l, e],
    [b, l, f],
    [b, u, f],
    [b, u, e]
   ]
  ];
  side.sort((A, B) => this.proj(A[0])[2] < this.proj(B[0])[2] ? 1 : -1);
  for (let p of side) this.poly(p, this.shade(c, .65));
  this.poly([
   [a, u, e],
   [b, u, e],
   [b, u, f],
   [a, u, f]
  ], c);
 }
 disk(x, z, y, r, c) {
  let pts = [];
  for (let i = 0; i < 48; i++) {
   let a = i / 48 * Math.PI * 2;
   pts.push([x + r * Math.cos(a), y, z + r * Math.sin(a)])
  }
  this.poly(pts, c)
 }
 line(x, z, x2, z2, y, width, color) {
  let a = this.proj([x, y, z]),
   b = this.proj([x2, y, z2]),
   g = this.g;
  g.strokeStyle = color;
  g.lineWidth = width * this.h / Math.max(1, a[2]);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(a[0], a[1]);
  g.lineTo(b[0], b[1]);
  g.stroke()
 }
 draw(state) {
  this.setup();
  let {
   R,
   L,
   W,
   P,
   colors
  } = PoolPhysics, g = this.g;
  const b = (...args) => this.box(...args),
   d = (...args) => this.disk(...args);
  let floor = [
   [-6, -.81, -6],
   [6, -.81, -6],
   [6, -.81, 6],
   [-6, -.81, 6]
  ];
  this.poly(floor, '#4a3020');
  this.rect(0, 0, 4.9, 3.3, -.8, '#b48a4e');
  this.rect(0, 0, 4.7, 3.1, -.799, '#5b1d22');
  this.rect(0, 0, 4.3, 2.7, -.798, '#c39a58');
  this.rect(0, 0, 4.24, 2.64, -.797, '#6d2329');
  for (let x of [-.98, .98])
   for (let z of [-.44, .44]) b(x, -.47, z, .19, .67, .19, '#4e3020');
  b(0, -.20, 0, 2.62, .34, 1.42, '#66452b');
  b(0, -.345, 0, 2.52, .035, 1.36, '#33251a');
  b(0, -.022, 0, 2.46, .04, 1.3, '#22583c');
  this.rect(0, 0, 2 * L, 2 * W, 0, '#39774f');
  for (let i = 0; i < 44; i++) {
   let z = -W + (i + .5) * 2 * W / 44;
   this.rect(0, z, 2 * L, .0014, .0002, '#35734b')
  }
  for (let z of [-1, 1])
   for (let x of [-1, 1]) {
    let a = x * L * .524;
    b(a, .045, z * (W + .073), L * .9, .12, .145, '#825334');
    b(a, .026, z * (W + .019), L * .9, .052, .045, '#28603e');
    b(a, .11, z * (W + .076), L * .9, .012, .135, '#97663e');
    for (let off of [-.037, .035]) this.line(a - L * .43, z * (W + .076) + off, a + L * .43, z * (W + .076) + off, .117, .0015, '#785030')
   }
  for (let x of [-1, 1]) {
   b(x * (L + .073), .045, 0, .145, .12, 2 * W * .97, '#825334');
   b(x * (L + .019), .026, 0, .045, .052, 2 * W * .97, '#28603e');
   b(x * (L + .076), .11, 0, .135, .012, 2 * W * .97, '#97663e')
  }
  for (let [x, z] of P) {
   let rad = x === 0 ? .077 : .091;
   d(x, z, .007, rad * 1.14, '#25271f');
   d(x, z, .008, rad * .84, '#0d100e')
  }
  for (let z of [-1, 1])
   for (let x of [-.88, -.59, -.29, .29, .59, .88]) this.poly([
    [x - .012, .118, z * (W + .085)],
    [x, .118, z * (W + .085) - .012],
    [x + .012, .118, z * (W + .085)],
    [x, .118, z * (W + .085) + .012]
   ], '#e5d0a1');
  for (let x of [-1, 1])
   for (let z of [-.28, 0, .28]) d(x * (L + .085), z, .118, .008, '#d7c296');
  for (let x of [-.635, .635]) d(x, 0, .001, .006, '#9dac8e');
  for (let ball of state.balls)
   if (ball.active) {
    let p = this.proj([ball.x + .009, .001, ball.z + .009]),
     q = this.proj([ball.x + R, .001, ball.z]),
     r = Math.max(2, Math.abs(q[0] - p[0]));
    g.save();
    g.translate(p[0], p[1]);
    g.scale(1, .54);
    let grad = g.createRadialGradient(0, 0, r * .3, 0, 0, r * 1.65);
    grad.addColorStop(0, '#132b1b8c');
    grad.addColorStop(1, '#132b1b00');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, r * 1.65, 0, Math.PI * 2);
    g.fill();
    g.restore()
   }
  if (state.placing && state.hover) d(state.hover.x, state.hover.z, .004, R * 1.2, state.hover.ok ? '#ffffff55' : '#e0402f77');
  if ((state.ready || state.strike > 0) && state.balls[0].active && !state.placing) {
   let c = state.balls[0],
    a = state.angle,
    dx = Math.cos(a),
    dz = Math.sin(a);
   if (state.ready && state.guide !== false) {
    let gd = PoolRenderer.guide(state.balls, a);
    if (gd) {
     this.line(c.x + dx * R, c.z + dz * R, gd.x, gd.z, .004, .007, '#e7e5c4aa');
     d(gd.x, gd.z, .004, R, '#ffffff40');
     if (gd.obj) {
      this.line(gd.obj.x0, gd.obj.z0, gd.obj.x1, gd.obj.z1, .004, .007, '#f0d38dcc');
      if (gd.cue) this.line(gd.x, gd.z, gd.cue.x1, gd.cue.z1, .004, .005, '#d8e4ff66');
     } else if (gd.bounce) this.line(gd.x, gd.z, gd.bounce.x1, gd.bounce.z1, .004, .005, '#e7e5c455');
    }
   }
   let back = R + .024 + state.power * .0011,
    gap = state.strike > 0 ? R + .004 + (back - R - .004) * (1 - state.strike) : back;
   let t = Math.tan(PoolRenderer.cueTilt(c, a, gap)),
    seg = (s0, s1, w, col) => {
     let p = this.proj([c.x - dx * s0, R + (s0 - gap + gap) * t, c.z - dz * s0]),
      q = this.proj([c.x - dx * s1, R + s1 * t, c.z - dz * s1]),
      g = this.g;
     g.strokeStyle = col;
     g.lineWidth = w * this.h / Math.max(1, p[2]);
     g.lineCap = 'round';
     g.beginPath();
     g.moveTo(p[0], p[1]);
     g.lineTo(q[0], q[1]);
     g.stroke()
    };
   seg(gap, gap + 1.3, .026, '#b9935d');
   seg(gap + .9, gap + 1.3, .034, '#3f2a1c');
   seg(gap, gap + .04, .023, '#dfd7bd');
  }
  let visible = state.balls.filter(b => b.active).sort((a, b) => this.proj([b.x, R, b.z])[2] - this.proj([a.x, R, a.z])[2]);
  for (let ball of visible) {
   let p = this.proj([ball.x, R, ball.z]),
    r = this.h * .5 * this.view.fy * R / p[2],
    x = p[0],
    y = p[1],
    n = ball.n;
   g.save();
   g.beginPath();
   g.arc(x, y, r, 0, Math.PI * 2);
   g.clip();
   g.fillStyle = n >= 9 ? '#f4f0e2' : colors[n];
   g.fillRect(x - r, y - r, 2 * r, 2 * r);
   if (n >= 9) {
    g.save();
    g.translate(x, y);
    g.rotate(ball.roll * .35);
    g.fillStyle = colors[n];
    g.fillRect(-r, -r * .55, 2 * r, 1.1 * r);
    g.restore()
   }
   let gr = g.createRadialGradient(x - r * .35, y - r * .42, r * .04, x + r * .23, y + r * .25, r * 1.1);
   gr.addColorStop(0, '#ffffff8a');
   gr.addColorStop(.45, '#ffffff04');
   gr.addColorStop(.8, '#00000022');
   gr.addColorStop(1, '#00000094');
   g.fillStyle = gr;
   g.fillRect(x - r, y - r, 2 * r, 2 * r);
   if (n) {
    let rr = r * .40;
    g.fillStyle = '#f3f0e6';
    g.beginPath();
    g.arc(x + r * .16, y - r * .12, rr, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#20231f';
    g.font = `bold ${Math.max(5,rr*1.4)}px Arial`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(n, x + r * .16, y - r * .10)
   }
   g.fillStyle = '#ffffffb0';
   g.beginPath();
   g.ellipse(x - r * .31, y - r * .4, r * .20, r * .09, -.55, 0, Math.PI * 2);
   g.fill();
   g.restore()
  }
  if (state.called >= 0 && state.ready && state.onEight) {
   let [x, z] = P[state.called];
   d(x, z, .011, .1, '#d9b56b99');
   d(x, z, .012, .078, '#090b09')
  }
 }
}