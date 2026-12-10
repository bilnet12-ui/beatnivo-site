/* Fourfall: drop discs, line up four. Beatnivo Original. */
(function () {
  'use strict';
  var C = 7, R = 6; // cell index = row * C + col, row 0 at the top

  function init() { var b = []; for (var i = 0; i < C * R; i++) b.push(-1); return { b: b, t: 0, n: 0 }; }
  function top(b, c) { for (var r = R - 1; r >= 0; r--) if (b[r * C + c] === -1) return r; return -1; }
  function moves(s) {
    if (winLine(s.b) || s.n >= C * R) return [];
    var m = []; for (var c = 0; c < C; c++) if (b0(s.b, c)) m.push(c); return m;
  }
  function b0(b, c) { return b[c] === -1; }
  function play(s, c) {
    var b = s.b.slice(), r = top(b, c);
    b[r * C + c] = s.t;
    return { b: b, t: 1 - s.t, n: s.n + 1 };
  }
  var LINES = (function () {
    var L = [], d = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) for (var k = 0; k < 4; k++) {
      var er = r + d[k][0] * 3, ec = c + d[k][1] * 3;
      if (er < 0 || er >= R || ec < 0 || ec >= C) continue;
      var line = []; for (var q = 0; q < 4; q++) line.push((r + d[k][0] * q) * C + c + d[k][1] * q);
      L.push(line);
    }
    return L;
  })();
  function winLine(b) {
    for (var i = 0; i < LINES.length; i++) {
      var l = LINES[i], v = b[l[0]];
      if (v !== -1 && b[l[1]] === v && b[l[2]] === v && b[l[3]] === v) return l;
    }
    return null;
  }
  function result(s) {
    var l = winLine(s.b);
    if (l) return { winner: s.b[l[0]], text: 'Four in a row!', line: l };
    if (s.n >= C * R) return { winner: -1, text: 'The board is full.' };
    return null;
  }

  /* ---------- computer player (negamax with alpha-beta) ---------- */
  var ORDER = [3, 2, 4, 1, 5, 0, 6];
  function evalSide(b, side) {
    var sc = 0;
    for (var i = 0; i < LINES.length; i++) {
      var l = LINES[i], me = 0, op = 0;
      for (var q = 0; q < 4; q++) { var v = b[l[q]]; if (v === side) me++; else if (v === 1 - side) op++; }
      if (me && !op) sc += me === 3 ? 40 : me === 2 ? 6 : 1;
      else if (op && !me) sc -= op === 3 ? 45 : op === 2 ? 6 : 1;
    }
    for (var r = 0; r < R; r++) { if (b[r * C + 3] === side) sc += 4; else if (b[r * C + 3] === 1 - side) sc -= 4; }
    return sc;
  }
  var nodes = 0;
  function negamax(b, side, n, depth, alpha, beta) {
    nodes++;
    if (n >= C * R) return 0;
    if (depth === 0 || nodes > 900000) return evalSide(b, side);
    for (var k = 0; k < C; k++) {
      var c = ORDER[k], r = top(b, c); if (r < 0) continue;
      var i = r * C + c; b[i] = side;
      var won = isWinAt(b, i, side);
      var v = won ? 100000 + depth : -negamax(b, 1 - side, n + 1, depth - 1, -beta, -alpha);
      b[i] = -1;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return alpha;
  }
  function isWinAt(b, i, side) {
    var r0 = Math.floor(i / C), c0 = i % C, d = [[0, 1], [1, 0], [1, 1], [1, -1]];
    for (var k = 0; k < 4; k++) {
      var cnt = 1;
      for (var s = -1; s <= 1; s += 2) {
        var r = r0 + d[k][0] * s, c = c0 + d[k][1] * s;
        while (r >= 0 && r < R && c >= 0 && c < C && b[r * C + c] === side) { cnt++; r += d[k][0] * s; c += d[k][1] * s; }
      }
      if (cnt >= 4) return true;
    }
    return false;
  }
  function ai(s, level) {
    var ms = moves(s), b = s.b.slice(), depth = [2, 5, 8][level];
    nodes = 0;
    var scored = ms.map(function (c) {
      var r = top(b, c), i = r * C + c; b[i] = s.t;
      var v = isWinAt(b, i, s.t) ? 1e6 : -negamax(b, 1 - s.t, s.n + 1, depth - 1, -1e9, 1e9);
      b[i] = -1;
      if (level === 0) v += Math.random() * 30;
      return { m: c, v: v };
    });
    scored.sort(function (x, y) { return y.v - x.v || Math.abs(3 - x.m) - Math.abs(3 - y.m); });
    var best = scored.filter(function (x) { return x.v === scored[0].v; });
    return best[Math.floor(Math.random() * best.length)].m;
  }

  /* ---------- view ---------- */
  function view(el, shell) {
    el.innerHTML = '<div class="ff"><div class="ff-ghosts"></div><div class="ff-grid"></div></div>';
    var root = el.firstChild, grid = root.lastChild, ghosts = root.firstChild, cols = [], cells = [], info = {}, cur = null, hover = -1;
    for (var c = 0; c < C; c++) {
      var col = document.createElement('button');
      col.type = 'button'; col.className = 'col'; col.setAttribute('data-c', c); col.setAttribute('aria-label', 'Column ' + (c + 1));
      for (var r = 0; r < R; r++) { var h = document.createElement('span'); h.className = 'hole'; h.innerHTML = '<i></i>'; col.appendChild(h); cells[r * C + c] = h; }
      grid.appendChild(col); cols.push(col);
      var g = document.createElement('span'); g.className = 'ghost'; ghosts.appendChild(g);
    }
    grid.addEventListener('click', function (e) {
      var col = e.target.closest('.col'); if (!col || !info.canMove) return;
      shell.move(+col.getAttribute('data-c'));
    });
    grid.addEventListener('pointerover', function (e) { var col = e.target.closest('.col'); hover = col ? +col.getAttribute('data-c') : -1; paintGhost(); });
    grid.addEventListener('pointerleave', function () { hover = -1; paintGhost(); });
    grid.addEventListener('keydown', function (e) {
      var col = e.target.closest('.col'); if (!col) return;
      var c = +col.getAttribute('data-c');
      if (e.key === 'ArrowLeft' && c > 0) { e.preventDefault(); cols[c - 1].focus(); hover = c - 1; paintGhost(); }
      if (e.key === 'ArrowRight' && c < C - 1) { e.preventDefault(); cols[c + 1].focus(); hover = c + 1; paintGhost(); }
      if (/^[1-7]$/.test(e.key) && info.canMove) shell.move(+e.key - 1);
    });
    function paintGhost() {
      for (var c = 0; c < C; c++) ghosts.children[c].className = 'ghost' + (info.canMove && c === hover && cur && top(cur.b, c) >= 0 ? ' on s' + cur.t : '');
    }
    return {
      size: function (px) { root.style.setProperty('--sz', px + 'px'); },
      render: function (s, inf) {
        info = inf; cur = s;
        var legal = inf.canMove ? moves(s) : [], win = inf.over && inf.over.line || [];
        for (var c = 0; c < C; c++) { cols[c].classList.toggle('ok', legal.indexOf(c) >= 0); cols[c].tabIndex = 0; }
        var lastI = -1;
        if (inf.last != null && inf.prev) { var lr = top(inf.prev.b, inf.last); lastI = lr * C + inf.last; }
        for (var i = 0; i < C * R; i++) {
          var h = cells[i], v = s.b[i];
          var cls = 'hole' + (v === 0 ? ' s0' : v === 1 ? ' s1' : '') + (i === lastI ? ' last' : '') + (win.indexOf(i) >= 0 ? ' win' : '');
          if (h.className !== cls) {
            h.className = cls;
            if (i === lastI) { h.style.setProperty('--fall', (Math.floor(i / C) + 1)); }
          }
        }
        paintGhost();
      }
    };
  }

  var D = function (x, y, c) { return '<circle cx="' + x + '" cy="' + y + '" r="11" fill="' + c + '"/>'; };
  BNBoard.start({
    id: 'fourfall', title: 'Fourfall', tagline: 'Four in a row',
    art: '<svg viewBox="0 0 150 74"><rect x="10" y="2" width="130" height="70" rx="10" fill="#2848c8"/>' +
      D(36, 22, '#162466') + D(62, 22, '#ff4f6d') + D(88, 22, '#162466') + D(114, 22, '#162466') +
      D(36, 52, '#ffc531') + D(62, 52, '#ff4f6d') + D(88, 52, '#ffc531') + D(114, 52, '#ff4f6d') + '</svg>',
    sides: [{ name: 'Red', color: '#ff4f6d' }, { name: 'Gold', color: '#ffc531' }],
    init: init, turn: function (s) { return s.t; }, moves: moves, play: play, result: result, ai: ai,
    sound: function (prev, m, next, sfx) { sfx('drop'); },
    view: view,
    help: '<p>Take turns dropping a disc into one of the seven columns. It falls to the lowest free space.</p>' +
      '<ul><li>Red moves first.</li><li>Get four of your discs in a line across, up and down or diagonally to win.</li>' +
      '<li>If the board fills up with no line of four, the game is a draw.</li>' +
      '<li>On a keyboard: arrow keys to choose a column and Enter, or press 1 to 7.</li></ul>'
  });
})();
