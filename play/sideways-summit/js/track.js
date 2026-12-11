/* Sideways Summit: track layout and spatial queries (no rendering here).
   The circuit is a closed centripetal Catmull-Rom spline through hand-placed
   control points. It is sampled every metre; the car keeps a cursor into the
   samples so "where am I on the road" is a short local search each step. */
(function (G) {
  'use strict';
  var SS = G.SS = G.SS || {};

  // x, z, height (metres). Driven in this order.
  var CTRL = [
    [0, 0, 0], [70, -2, 0.5], [140, 2, 1.5],
    [205, 25, 3], [240, 75, 5],                    // long right sweeper
    [222, 128, 7], [250, 178, 9], [222, 228, 11],  // S-curves going downhill... (uphill)
    [235, 290, 13], [272, 318, 14],                // into the bottom hairpin
    [300, 296, 15], [305, 255, 16.5],              // hairpin exit
    [330, 195, 19], [350, 125, 22], [342, 55, 25], // climb along the ridge
    [355, -20, 28], [340, -90, 30],
    [310, -132, 31], [270, -140, 31.5], [245, -112, 31], // summit hairpin
    [250, -70, 30], [225, -40, 28.5],              // tight left-right
    [180, -55, 26], [140, -95, 23],                // descending sweeper
    [90, -120, 20], [40, -110, 17], [-5, -125, 14],// S-curves downhill
    [-55, -150, 11], [-110, -140, 8],
    [-150, -105, 6], [-160, -60, 4.5],             // wide apex
    [-130, -20, 3], [-150, 25, 2],                 // chicane
    [-120, 55, 1.2], [-65, 40, 0.6], [-30, 8, 0.2]
  ];

  var ROAD_W = 13;          // asphalt width
  var HALF = ROAD_W / 2;
  var WALL = HALF + 1.6;    // barrier line from centre (gravel run-off strip before it)

  function cr(p0, p1, p2, p3, t, alpha) {
    // centripetal Catmull-Rom on [x,z,y]
    function d(a, b) { var dx = b[0] - a[0], dz = b[1] - a[1], dy = b[2] - a[2]; return Math.pow(Math.sqrt(dx * dx + dz * dz + dy * dy), alpha) || 1e-4; }
    var t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    var tt = t1 + (t2 - t1) * t, out = [0, 0, 0];
    for (var i = 0; i < 3; i++) {
      var a1 = (t1 - tt) / (t1 - t0) * p0[i] + (tt - t0) / (t1 - t0) * p1[i];
      var a2 = (t2 - tt) / (t2 - t1) * p1[i] + (tt - t1) / (t2 - t1) * p2[i];
      var a3 = (t3 - tt) / (t3 - t2) * p2[i] + (tt - t2) / (t3 - t2) * p3[i];
      var b1 = (t2 - tt) / (t2 - t0) * a1 + (tt - t0) / (t2 - t0) * a2;
      var b2 = (t3 - tt) / (t3 - t1) * a2 + (tt - t1) / (t3 - t1) * a3;
      out[i] = (t2 - tt) / (t2 - t1) * b1 + (tt - t1) / (t2 - t1) * b2;
    }
    return out;
  }

  function build() {
    var n = CTRL.length, dense = [];
    for (var i = 0; i < n; i++) {
      var p0 = CTRL[(i - 1 + n) % n], p1 = CTRL[i], p2 = CTRL[(i + 1) % n], p3 = CTRL[(i + 2) % n];
      for (var k = 0; k < 60; k++) dense.push(cr(p0, p1, p2, p3, k / 60, 0.5));
    }
    // resample at 1 m arc length
    var cum = [0];
    for (i = 1; i <= dense.length; i++) {
      var a = dense[i - 1], b = dense[i % dense.length];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    var total = cum[cum.length - 1], N = Math.floor(total), pts = [], j = 0;
    for (i = 0; i < N; i++) {
      var s = i * total / N;
      while (cum[j + 1] < s) j++;
      var f = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
      var A = dense[j], B = dense[(j + 1) % dense.length];
      pts.push({ x: A[0] + (B[0] - A[0]) * f, z: A[1] + (B[1] - A[1]) * f, y: A[2] + (B[2] - A[2]) * f });
    }
    // smooth heights a bit and compute frames + curvature
    var ys = pts.map(function (p) { return p.y; });
    for (var pass = 0; pass < 3; pass++) {
      var ny = ys.slice();
      for (i = 0; i < N; i++) { var acc = 0; for (k = -6; k <= 6; k++) acc += ys[(i + k + N) % N]; ny[i] = acc / 13; }
      ys = ny;
    }
    for (i = 0; i < N; i++) {
      var p = pts[i], q = pts[(i + 1) % N], r = pts[(i - 1 + N) % N];
      p.y = ys[i];
      var tx = q.x - r.x, tz = q.z - r.z, l = Math.hypot(tx, tz) || 1;
      p.tx = tx / l; p.tz = tz / l;       // tangent (driving direction)
      p.nx = -p.tz; p.nz = p.tx;          // left normal... (right-hand: n = up x t)
      p.s = i;
    }
    for (i = 0; i < N; i++) {
      var a2 = pts[(i - 4 + N) % N], b2 = pts[(i + 4) % N];
      var cross = a2.tx * b2.tz - a2.tz * b2.tx;
      pts[i].curv = Math.asin(Math.max(-1, Math.min(1, cross))) / 8; // rad per metre, sign = turn direction
    }
    return pts;
  }

  var PTS = build();
  var N = PTS.length;

  // Clipping zones: painted glowing strips at road edges. side +1 = the n side, -1 = the other.
  // Placed automatically: outer edge in the middle of every real corner, inner edge at its apex.
  function makeZones() {
    var zones = [], i = 0, used = new Uint8Array(N);
    var abs = PTS.map(function (p) { return Math.abs(p.curv); });
    while (i < N) {
      if (abs[i] > 0.012 && !used[i]) {
        var a = i; while (a > 0 && abs[a - 1] > 0.008) a--;
        var b = i; while (b < N - 1 && abs[b + 1] > 0.008) b++;
        var peak = a, sum = 0;
        for (var k = a; k <= b; k++) { used[k] = 1; sum += PTS[k].curv; if (abs[k] > abs[peak]) peak = k; }
        var len = b - a;
        if (len > 14) {
          var turn = sum > 0 ? 1 : -1; // + means curving toward +n
          var mid = Math.round((a + b) / 2);
          // inner apex zone (on the inside of the turn = +n side when turn>0)
          zones.push({ s0: Math.max(a, peak - 7), s1: Math.min(b, peak + 7), side: turn, kind: 'inner' });
          // outer zone a bit after the apex where the rear swings wide
          if (len > 30) zones.push({ s0: mid, s1: Math.min(b + 10, mid + Math.min(34, len)), side: -turn, kind: 'outer' });
        }
        i = b + 1;
      } else i++;
    }
    zones.forEach(function (z, idx) { z.id = idx; z.s1 = Math.min(z.s1, N - 1); });
    return zones;
  }

  var ZONES = makeZones();

  /* Find nearest sample to (x,z), searching around hint. Returns {i, lat, along, p}
     lat = signed distance from centreline along n. */
  function locate(x, z, hint) {
    var best = -1, bd = 1e18, i, p, d, range = 60;
    if (hint == null || hint < 0) { range = N; hint = 0; }
    for (var k = -range; k <= range; k++) {
      i = ((hint + k) % N + N) % N; p = PTS[i];
      d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
      if (d < bd) { bd = d; best = i; }
    }
    p = PTS[best];
    var dx = x - p.x, dz = z - p.z;
    var along = dx * p.tx + dz * p.tz;
    var lat = dx * p.nx + dz * p.nz;
    // interpolate height along the road
    var q = PTS[(best + (along >= 0 ? 1 : -1) + N) % N];
    var y = p.y + (q.y - p.y) * Math.min(1, Math.abs(along));
    return { i: best, lat: lat, along: along, y: y, p: p };
  }

  function grade(i) { var a = PTS[(i - 3 + N) % N], b = PTS[(i + 3) % N]; return (b.y - a.y) / 6; }

  SS.track = {
    pts: PTS, n: N, zones: ZONES, ctrl: CTRL,
    ROAD_W: ROAD_W, HALF: HALF, WALL: WALL,
    locate: locate, grade: grade,
    start: 6
  };
})(typeof window !== 'undefined' ? window : globalThis);
