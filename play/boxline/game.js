/* Boxline: dots and boxes. Beatnivo Original. */
(function () {
  'use strict';
  var N = 5, H = (N + 1) * N, E = H * 2; // 5 x 5 boxes, 30 horizontal + 30 vertical lines
  function boxEdges(k) { var r = Math.floor(k / N), c = k % N; return [r * N + c, (r + 1) * N + c, H + r * (N + 1) + c, H + r * (N + 1) + c + 1]; }
  var BOXES = []; for (var k = 0; k < N * N; k++) BOXES.push(boxEdges(k));
  var EDGE_BOXES = []; for (var e = 0; e < E; e++) EDGE_BOXES.push([]);
  BOXES.forEach(function (be, k) { be.forEach(function (e) { EDGE_BOXES[e].push(k); }); });
  function init() { var e = [], b = []; for (var i = 0; i < E; i++) e.push(-1); for (i = 0; i < N * N; i++) b.push(-1); return { e: e, b: b, t: 0 }; }
  function sides(e, k) { var n = 0; BOXES[k].forEach(function (x) { if (e[x] >= 0) n++; }); return n; }
  function moves(s) { if (s.b.indexOf(-1) < 0) return []; var m = []; for (var i = 0; i < E; i++) if (s.e[i] < 0) m.push(i); return m; }
  function play(s, m) {
    var e = s.e.slice(), b = s.b.slice(), got = false;
    e[m] = s.t;
    EDGE_BOXES[m].forEach(function (k) { if (b[k] < 0 && sides(e, k) === 4) { b[k] = s.t; got = true; } });
    return { e: e, b: b, t: got ? s.t : 1 - s.t };
  }
  function count(s, side) { return s.b.filter(function (x) { return x === side; }).length; }
  function result(s) {
    if (s.b.indexOf(-1) >= 0) return null;
    var a = count(s, 0), c = count(s, 1);
    return { winner: a === c ? -1 : a > c ? 0 : 1, text: a + ' – ' + c + ' boxes' };
  }
  // computer: take free boxes, otherwise play a safe line, otherwise give away the shortest chain
  function giveaway(e, m) {
    var x = e.slice(); x[m] = 9; var n = 0, again = true;
    while (again) {
      again = false;
      for (var k = 0; k < N * N; k++) {
        if (sides(x, k) === 3) { BOXES[k].forEach(function (q) { if (x[q] < 0) x[q] = 9; }); n++; again = true; }
      }
    }
    return n;
  }
  function ai(s, level) {
    var ms = moves(s), pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
    var taking = ms.filter(function (m) { return EDGE_BOXES[m].some(function (k) { return s.b[k] < 0 && sides(s.e, k) === 3; }); });
    if (taking.length && !(level === 0 && Math.random() < 0.3)) return pick(taking);
    var safe = ms.filter(function (m) { return EDGE_BOXES[m].every(function (k) { return sides(s.e, k) < 2; }); });
    if (safe.length && !(level === 0 && Math.random() < 0.5)) return pick(safe);
    if (level === 0) return pick(ms);
    var best = null, bv = 1e9;
    ms.forEach(function (m) { var v = giveaway(s.e, m) + Math.random() * (level === 1 ? 1.5 : 0.1); if (v < bv) { bv = v; best = m; } });
    return best;
  }
  function view(el, shell) {
    var S = 100, P = 8, step = (S - 2 * P) / N, svgNS = 'http://www.w3.org/2000/svg';
    el.innerHTML = '<svg class="bx" viewBox="0 0 100 100"></svg>';
    var svg = el.firstChild, info = {}, lines = [], boxes = [];
    function mk(tag, at, parent) { var n = document.createElementNS(svgNS, tag); for (var k in at) n.setAttribute(k, at[k]); (parent || svg).appendChild(n); return n; }
    for (var k = 0; k < N * N; k++) { var r = Math.floor(k / N), c = k % N; boxes.push(mk('rect', { x: P + c * step + 1.2, y: P + r * step + 1.2, width: step - 2.4, height: step - 2.4, rx: 1.5, class: 'box' })); }
    for (var i = 0; i < E; i++) {
      var x1, y1, x2, y2;
      if (i < H) { var hr = Math.floor(i / N), hc = i % N; x1 = P + hc * step; y1 = P + hr * step; x2 = x1 + step; y2 = y1; }
      else { var j = i - H, vr = Math.floor(j / (N + 1)), vc = j % (N + 1); x1 = P + vc * step; y1 = P + vr * step; x2 = x1; y2 = y1 + step; }
      var g = mk('g', { class: 'ln', 'data-i': i });
      mk('line', { x1: x1, y1: y1, x2: x2, y2: y2, class: 'hit' }, g);
      mk('line', { x1: x1, y1: y1, x2: x2, y2: y2, class: 'vis' }, g);
      lines.push(g);
    }
    for (var dr = 0; dr <= N; dr++) for (var dc = 0; dc <= N; dc++) mk('circle', { cx: P + dc * step, cy: P + dr * step, r: 1.3, class: 'dot' });
    svg.addEventListener('click', function (e) { var g = e.target.closest('.ln'); if (g && info.canMove) shell.move(+g.getAttribute('data-i')); });
    return {
      size: function (px) { svg.style.width = px + 'px'; svg.style.height = px + 'px'; },
      render: function (s, inf) {
        info = inf;
        svg.setAttribute('class', 'bx t' + s.t + (inf.canMove ? ' live' : ''));
        for (var i = 0; i < E; i++) lines[i].setAttribute('class', 'ln' + (s.e[i] === 0 ? ' s0' : s.e[i] === 1 ? ' s1' : ' free') + (inf.last === i ? ' last' : ''));
        for (var k = 0; k < N * N; k++) boxes[k].setAttribute('class', 'box' + (s.b[k] === 0 ? ' s0' : s.b[k] === 1 ? ' s1' : ''));
      }
    };
  }
  BNBoard.start({
    id: 'boxline', title: 'Boxline', tagline: 'Dots and boxes',
    art: '<svg viewBox="0 0 150 74"><rect x="40" y="4" width="70" height="66" rx="10" fill="#10282b"/><rect x="52" y="14" width="22" height="22" rx="3" fill="#ff7a59"/><rect x="76" y="38" width="22" height="22" rx="3" fill="#47d7c9"/><path d="M52 14h46M52 38h46M52 60h46M52 14v46M75 14v46M98 14v46" stroke="#e8f3f2" stroke-width="2" opacity=".55"/></svg>',
    sides: [{ name: 'Coral', color: '#ff7a59' }, { name: 'Teal', color: '#47d7c9' }],
    init: init, turn: function (s) { return s.t; }, moves: moves, play: play, result: result, ai: ai,
    score: count,
    sound: function (p, m, n, sfx) { if (count(n, p.t) > count(p, p.t)) sfx('flip'); else sfx('move'); },
    view: view,
    help: '<p>Take turns drawing one line between two neighbouring dots.</p><ul><li>Draw the fourth side of a box to claim it. Then you must draw another line.</li><li>When every box is claimed, the player with most boxes wins.</li><li>Tip: avoid drawing the third side of a box, that hands it to your opponent.</li></ul>'
  });
})();
