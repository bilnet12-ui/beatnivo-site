/* Flipside: a disc-flipping strategy game. Beatnivo Original. */
(function () {
  'use strict';
  var N = 8, DIRS = [-9, -8, -7, -1, 1, 7, 8, 9];
  var W = [ // positional weights for the computer
    120, -20, 20, 5, 5, 20, -20, 120,
    -20, -40, -5, -5, -5, -5, -40, -20,
    20, -5, 15, 3, 3, 15, -5, 20,
    5, -5, 3, 3, 3, 3, -5, 5,
    5, -5, 3, 3, 3, 3, -5, 5,
    20, -5, 15, 3, 3, 15, -5, 20,
    -20, -40, -5, -5, -5, -5, -40, -20,
    120, -20, 20, 5, 5, 20, -20, 120];

  function init() {
    var b = []; for (var i = 0; i < 64; i++) b.push(-1);
    b[27] = 1; b[36] = 1; b[28] = 0; b[35] = 0;
    return { b: b, t: 0 };
  }
  function flips(b, i, side) {
    if (b[i] !== -1) return null;
    var out = [], x = i % N;
    for (var d = 0; d < 8; d++) {
      var dir = DIRS[d], dx = dir === -9 || dir === -1 || dir === 7 ? -1 : dir === -7 || dir === 1 || dir === 9 ? 1 : 0;
      var j = i, cx = x, run = [];
      for (;;) {
        j += dir; cx += dx;
        if (j < 0 || j >= 64 || cx < 0 || cx >= N) { run = null; break; }
        if (b[j] === 1 - side) run.push(j);
        else if (b[j] === side) break;
        else { run = null; break; }
      }
      if (run && run.length) out = out.concat(run);
    }
    return out.length ? out : null;
  }
  function raw(b, side) {
    var m = [];
    for (var i = 0; i < 64; i++) if (b[i] === -1 && flips(b, i, side)) m.push(i);
    return m;
  }
  function moves(s) {
    var m = raw(s.b, s.t);
    if (m.length) return m;
    return raw(s.b, 1 - s.t).length ? ['pass'] : [];
  }
  function play(s, m) {
    var b = s.b.slice();
    if (m !== 'pass') {
      var f = flips(b, m, s.t);
      b[m] = s.t;
      for (var k = 0; k < f.length; k++) b[f[k]] = s.t;
    }
    return { b: b, t: 1 - s.t };
  }
  function count(b, side) { var n = 0; for (var i = 0; i < 64; i++) if (b[i] === side) n++; return n; }
  function result(s) {
    if (moves(s).length) return null;
    var a = count(s.b, 0), c = count(s.b, 1);
    return { winner: a === c ? -1 : a > c ? 0 : 1, text: a + ' – ' + c + ' discs' };
  }

  /* ---------- computer player ---------- */
  function evaluate(b, side) {
    var p = 0, mine = 0, theirs = 0;
    for (var i = 0; i < 64; i++) {
      if (b[i] === side) { p += W[i]; mine++; } else if (b[i] === 1 - side) { p -= W[i]; theirs++; }
    }
    if (mine + theirs > 54) return (mine - theirs) * 25 + p;
    var mob = raw(b, side).length - raw(b, 1 - side).length;
    return p + mob * 8;
  }
  function search(b, side, depth, alpha, beta, passed) {
    var ms = raw(b, side);
    if (!ms.length) {
      if (passed) { var d = count(b, side) - count(b, 1 - side); return d > 0 ? 10000 + d : d < 0 ? -10000 + d : 0; }
      return -search(b, 1 - side, depth, -beta, -alpha, true);
    }
    if (depth === 0) return evaluate(b, side);
    ms.sort(function (x, y) { return W[y] - W[x]; });
    for (var k = 0; k < ms.length; k++) {
      var nb = b.slice(), f = flips(b, ms[k], side);
      nb[ms[k]] = side; for (var q = 0; q < f.length; q++) nb[f[q]] = side;
      var v = -search(nb, 1 - side, depth - 1, -beta, -alpha, false);
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return alpha;
  }
  function ai(s, level) {
    var ms = moves(s);
    if (ms[0] === 'pass') return 'pass';
    var empty = count(s.b, -1);
    var depth = [1, 3, empty <= 12 ? 9 : 5][level];
    var scored = ms.map(function (m) {
      var nb = play(s, m).b;
      var v = -search(nb, 1 - s.t, depth - 1, -1e9, 1e9, false);
      if (level === 0) v += Math.random() * 60;
      return { m: m, v: v };
    });
    scored.sort(function (x, y) { return y.v - x.v; });
    var best = scored.filter(function (x) { return x.v === scored[0].v; });
    return best[Math.floor(Math.random() * best.length)].m;
  }

  /* ---------- view ---------- */
  function view(el, shell) {
    el.innerHTML = '<div class="fs-board" id="fsb"></div>';
    var grid = el.firstChild, cells = [];
    for (var i = 0; i < 64; i++) {
      var c = document.createElement('button');
      c.className = 'cell'; c.type = 'button'; c.setAttribute('data-i', i);
      c.innerHTML = '<span class="disc"><i class="f0"></i><i class="f1"></i></span>';
      grid.appendChild(c); cells.push(c);
    }
    var cur = null, info = {};
    grid.addEventListener('click', function (e) {
      var c = e.target.closest('.cell'); if (!c || !info.canMove) return;
      shell.move(+c.getAttribute('data-i'));
    });
    grid.addEventListener('keydown', function (e) {
      var c = e.target.closest('.cell'); if (!c) return;
      var i = +c.getAttribute('data-i'), d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key];
      if (d == null) return;
      if (info.flip) d = -d;
      var j = i + d; if (j < 0 || j > 63 || (Math.abs(d) === 1 && Math.floor(j / 8) !== Math.floor(i / 8))) return;
      e.preventDefault(); cells[j].focus();
    });
    return {
      size: function (px) { grid.style.setProperty('--sz', px + 'px'); },
      render: function (s, inf) {
        info = inf; cur = s;
        var legal = inf.canMove ? moves(s) : [];
        grid.classList.toggle('flip', !!inf.flip);
        grid.classList.toggle('t1', s.t === 1);
        for (var i = 0; i < 64; i++) {
          var c = cells[i], v = s.b[i], was = inf.prev ? inf.prev.b[i] : v;
          c.classList.toggle('e', v === -1);
          c.classList.toggle('s0', v === 0);
          c.classList.toggle('s1', v === 1);
          c.classList.toggle('ok', legal.indexOf(i) >= 0);
          c.classList.toggle('last', inf.last === i);
          var turned = was !== -1 && was !== v && v !== -1;
          if (turned) { c.classList.remove('turn'); void c.offsetWidth; c.classList.add('turn'); c.style.setProperty('--dl', (Math.abs((i % 8) - (inf.last % 8)) + Math.abs(Math.floor(i / 8) - Math.floor(inf.last / 8))) * 45 + 'ms'); }
          if (was === -1 && v !== -1) { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
          var col = 'ABCDEFGH'[i % 8], row = Math.floor(i / 8) + 1;
          c.setAttribute('aria-label', col + row + (v === -1 ? (legal.indexOf(i) >= 0 ? ', legal move' : ', empty') : v === 0 ? ', dark' : ', light'));
          c.tabIndex = legal.indexOf(i) >= 0 || (!legal.length && i === 0) ? 0 : -1;
        }
      }
    };
  }

  var DISC = function (x, y, c) { return '<circle cx="' + x + '" cy="' + y + '" r="15" fill="' + c + '" stroke="rgba(0,0,0,.35)" stroke-width="2"/>'; };
  BNBoard.start({
    id: 'flipside', title: 'Flipside', tagline: 'Flip to win',
    art: '<svg viewBox="0 0 150 74">' + '<rect x="2" y="2" width="146" height="70" rx="10" fill="#0f6b4f"/>' + DISC(40, 37, '#1b1d22') + DISC(75, 37, '#f3efe6') + DISC(110, 37, '#1b1d22') + '</svg>',
    sides: [{ name: 'Dark', color: '#1b1d22' }, { name: 'Light', color: '#f3efe6' }],
    init: init, turn: function (s) { return s.t; }, moves: moves, play: play, result: result, ai: ai,
    score: function (s, side) { return count(s.b, side); },
    status: function (s) { return moves(s)[0] === 'pass' ? 'no move, tap Pass' : ''; },
    sound: function (prev, m, next, sfx) {
      if (m === 'pass') return sfx('drop');
      sfx('move'); var n = Math.abs(count(next.b, prev.t) - count(prev.b, prev.t)) - 1;
      for (var i = 0; i < Math.min(n, 6); i++) setTimeout(function () { sfx('flip'); }, 90 + i * 55);
    },
    view: function (el, shell) {
      var v = view(el, shell);
      var pass = document.createElement('button');
      pass.className = 'b fs-pass'; pass.textContent = 'No move: pass'; pass.hidden = true;
      el.appendChild(pass);
      pass.onclick = function () { shell.move('pass'); };
      var r = v.render;
      v.render = function (s, inf) { r(s, inf); pass.hidden = !(inf.canMove && moves(s)[0] === 'pass'); };
      return v;
    },
    help: '<p>Place a disc so that it traps one or more of your opponent\'s discs in a straight line (across, down or diagonally) between the new disc and one of yours. Every trapped disc flips to your colour.</p>' +
      '<ul><li>Dark moves first. A move must flip at least one disc. Legal squares are marked with a dot.</li>' +
      '<li>If you have no legal move you pass, and your opponent moves again.</li>' +
      '<li>The game ends when neither player can move. Most discs wins.</li>' +
      '<li>Tip: corners can never be flipped. Avoid the squares next to an empty corner.</li></ul>'
  });
})();
