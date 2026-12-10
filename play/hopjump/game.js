/* Hopjump: checkers (English draughts rules). Beatnivo Original. */
(function () {
  'use strict';
  // board 64 squares, index 0 = top left. Pieces: 1 dark man, 2 dark king, -1 light man, -2 light king. Dark (side 0) starts at the bottom and moves up.
  function init() {
    var b = [];
    for (var i = 0; i < 64; i++) { var r = i >> 3, c = i & 7, dark = (r + c) & 1; b.push(dark && r < 3 ? -1 : dark && r > 4 ? 1 : 0); }
    return { b: b, t: 0, q: 0 };
  }
  function own(p, side) { return side === 0 ? p > 0 : p < 0; }
  function dirs(p) { var a = Math.abs(p); if (a === 2) return [[-1, -1], [-1, 1], [1, -1], [1, 1]]; return p > 0 ? [[-1, -1], [-1, 1]] : [[1, -1], [1, 1]]; }
  function jumps(b, i, p, path, out) {
    var r = i >> 3, c = i & 7, found = false, side = p > 0 ? 0 : 1;
    dirs(p).forEach(function (d) {
      var mr = r + d[0], mc = c + d[1], tr = r + 2 * d[0], tc = c + 2 * d[1];
      if (tr < 0 || tr > 7 || tc < 0 || tc > 7) return;
      var mid = mr * 8 + mc, to = tr * 8 + tc;
      if (!b[mid] || own(b[mid], side) || b[to]) return;
      found = true;
      var nb = b.slice(); nb[to] = p; nb[i] = 0; nb[mid] = 0;
      var crowned = Math.abs(p) === 1 && (tr === 0 || tr === 7);
      if (crowned) out.push(path.concat([to]));
      else jumps(nb, to, p, path.concat([to]), out);
    });
    if (!found && path.length > 1) out.push(path);
  }
  function raw(b, side) {
    var caps = [], steps = [];
    for (var i = 0; i < 64; i++) {
      var p = b[i]; if (!p || !own(p, side)) continue;
      var before = caps.length; jumps(b, i, p, [i], caps);
      if (caps.length === before) {
        var r = i >> 3, c = i & 7;
        dirs(p).forEach(function (d) { var tr = r + d[0], tc = c + d[1]; if (tr >= 0 && tr < 8 && tc >= 0 && tc < 8 && !b[tr * 8 + tc]) steps.push([i, tr * 8 + tc]); });
      }
    }
    return (caps.length ? caps : steps).map(function (p) { return p.join(caps.length ? 'x' : '-'); });
  }
  function moves(s) { return result(s) ? [] : raw(s.b, s.t); }
  function play(s, m) {
    var cap = m.indexOf('x') >= 0, sq = m.split(/[x-]/).map(Number), b = s.b.slice(), p = b[sq[0]], man = Math.abs(p) === 1;
    b[sq[0]] = 0;
    for (var k = 1; k < sq.length; k++) if (cap) b[(sq[k - 1] + sq[k]) / 2] = 0;
    var end = sq[sq.length - 1], er = end >> 3;
    b[end] = man && (er === 0 || er === 7) ? p * 2 : p;
    return { b: b, t: 1 - s.t, q: cap || man ? 0 : s.q + 1 };
  }
  function count(b, side) { var n = 0; for (var i = 0; i < 64; i++) if (b[i] && own(b[i], side)) n++; return n; }
  function result(s) {
    if (!raw(s.b, s.t).length) return { winner: 1 - s.t, text: count(s.b, s.t) ? 'No moves left.' : 'All pieces captured.' };
    if (s.q >= 80) return { winner: -1, text: '40 moves each with only kings moving and no captures.' };
    return null;
  }
  function evaluate(b, side) {
    var v = 0;
    for (var i = 0; i < 64; i++) {
      var p = b[i]; if (!p) continue;
      var r = i >> 3, c = i & 7, a = Math.abs(p);
      var val = a === 2 ? 170 : 100 + (p > 0 ? 7 - r : r) * 3 + (c > 1 && c < 6 ? 4 : 0) + ((p > 0 && r === 7) || (p < 0 && r === 0) ? 6 : 0);
      v += p > 0 ? val : -val;
    }
    return side === 0 ? v : -v;
  }
  var deadline, stop, nodes;
  function nm(s, depth, a, bt) {
    if ((++nodes & 511) === 0 && Date.now() > deadline) stop = true;
    if (stop) return 0;
    var ms = raw(s.b, s.t);
    if (!ms.length) return -10000 - depth;
    if (depth <= 0 && ms[0].indexOf('x') < 0) return evaluate(s.b, s.t);
    for (var i = 0; i < ms.length; i++) {
      var v = -nm(play(s, ms[i]), depth - 1, -bt, -a);
      if (v > a) a = v; if (a >= bt) break;
    }
    return a;
  }
  function ai(s, level) {
    var ms = moves(s); if (ms.length === 1) return ms[0];
    var conf = [{ d: 2, n: 60, ms: 300 }, { d: 5, n: 10, ms: 700 }, { d: 10, n: 2, ms: 1500 }][level];
    deadline = Date.now() + conf.ms; stop = false; nodes = 0;
    var best = ms.map(function (m) { return { m: m, v: 0 }; });
    for (var d = 1; d <= conf.d; d++) {
      var sc = [];
      for (var i = 0; i < best.length && !stop; i++) sc.push({ m: best[i].m, v: -nm(play(s, best[i].m), d - 1, -1e9, 1e9) });
      if (stop) break;
      best = sc.sort(function (x, y) { return y.v - x.v; });
    }
    best = best.map(function (x) { return { m: x.m, v: x.v + (Math.random() - .5) * 2 * conf.n }; }).sort(function (x, y) { return y.v - x.v; });
    return best[0].m;
  }
  function piece(p) { return '<i class="pz ' + (p > 0 ? 'd' : 'l') + (Math.abs(p) === 2 ? ' k' : '') + '"></i>'; }
  function view(el, shell) {
    el.innerHTML = '<div class="hj"></div>';
    var g = el.firstChild, sq = [], info = {}, cur = null, sel = -1;
    for (var d = 0; d < 64; d++) { var c = document.createElement('div'); c.className = 'hs'; g.appendChild(c); sq.push(c); }
    function idx(d) { return info.flip ? 63 - d : d; }
    function from(m) { return +m.split(/[x-]/)[0]; }
    function to(m) { var a = m.split(/[x-]/); return +a[a.length - 1]; }
    g.addEventListener('click', function (e) {
      var c = e.target.closest('.hs'); if (!c || !info.canMove) return;
      var i = idx(sq.indexOf(c)), ms = moves(cur);
      if (sel >= 0) { var m = ms.filter(function (x) { return from(x) === sel && to(x) === i; })[0]; if (m) { sel = -1; shell.move(m); return; } }
      sel = ms.some(function (x) { return from(x) === i; }) ? i : -1; paint();
    });
    function paint() {
      var ms = info.canMove ? moves(cur) : [], tg = ms.filter(function (x) { return from(x) === sel; }).map(to), movable = ms.map(from);
      var last = typeof info.last === 'string' ? info.last.split(/[x-]/).map(Number) : [];
      for (var d = 0; d < 64; d++) {
        var i = idx(d), p = cur.b[i], dark = ((i >> 3) + (i & 7)) & 1;
        sq[d].className = 'hs ' + (dark ? 'dk' : 'lt') + (i === sel ? ' sel' : '') + (tg.indexOf(i) >= 0 ? ' tgt' : '') + (movable.indexOf(i) >= 0 && sel < 0 ? ' mv' : '') + (last.indexOf(i) >= 0 ? ' lm' : '');
        var k = p + '';
        if (sq[d]._k !== k) { sq[d]._k = k; sq[d].innerHTML = p ? piece(p) : ''; }
      }
    }
    return {
      size: function (px) { g.style.setProperty('--sz', px + 'px'); },
      render: function (s, inf) { if (inf.flip !== info.flip) sq.forEach(function (x) { x._k = null; }); if (cur !== s) sel = -1; info = inf; cur = s; paint(); }
    };
  }
  BNBoard.start({
    id: 'hopjump', title: 'Hopjump', tagline: 'Checkers', canFlip: true,
    art: '<svg viewBox="0 0 150 74"><rect x="38" y="2" width="74" height="70" rx="10" fill="#7a2f2f"/><circle cx="60" cy="26" r="12" fill="#f1e6d0" stroke="#b9a989" stroke-width="3"/><circle cx="90" cy="48" r="12" fill="#262222" stroke="#000" stroke-width="3"/><path d="M84 46l3-5 3 4 3-4 3 5z" fill="#f2c14e"/></svg>',
    sides: [{ name: 'Dark', color: '#2a2424' }, { name: 'Light', color: '#f1e6d0' }],
    init: init, turn: function (s) { return s.t; }, moves: moves, play: play, result: result, ai: ai,
    score: function (s, side) { return count(s.b, side); },
    status: function (s) { var m = moves(s); return m.length && m[0].indexOf('x') > 0 ? 'you must capture' : ''; },
    sound: function (p, m, n, sfx) { sfx(m.indexOf('x') > 0 ? 'capture' : 'move'); },
    view: view,
    help: '<p>Checkers on the dark squares. Dark moves first.</p><ul><li>Pieces move one square diagonally forward.</li><li>Jump over an opponent\'s piece to capture it. Capturing is compulsory, and a piece keeps jumping as long as it can (the whole jump is one move).</li><li>A piece that reaches the far row becomes a king (gold crown) and can move backwards too.</li><li>You win when your opponent has no pieces or no legal move.</li><li>Pieces that can move are outlined. Tap one, then tap where it should go.</li></ul>'
  });
})();
