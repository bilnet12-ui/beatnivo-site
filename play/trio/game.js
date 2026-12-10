/* Trio: three in a row. Beatnivo Original. */
(function () {
  'use strict';
  var L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  function init() { return { b: [-1, -1, -1, -1, -1, -1, -1, -1, -1], t: 0 }; }
  function line(b) { for (var i = 0; i < 8; i++) { var l = L[i]; if (b[l[0]] >= 0 && b[l[0]] === b[l[1]] && b[l[1]] === b[l[2]]) return l; } return null; }
  function full(b) { return b.indexOf(-1) < 0; }
  function moves(s) { if (line(s.b) || full(s.b)) return []; var m = []; for (var i = 0; i < 9; i++) if (s.b[i] < 0) m.push(i); return m; }
  function play(s, i) { var b = s.b.slice(); b[i] = s.t; return { b: b, t: 1 - s.t }; }
  function result(s) {
    var l = line(s.b);
    if (l) return { winner: s.b[l[0]], text: 'Three in a row!', line: l };
    if (full(s.b)) return { winner: -1, text: 'Nobody got three in a row.' };
    return null;
  }
  function mm(b, side, me, depth) {
    var l = line(b); if (l) return b[l[0]] === me ? 10 - depth : depth - 10;
    if (full(b)) return 0;
    var best = side === me ? -99 : 99;
    for (var i = 0; i < 9; i++) if (b[i] < 0) {
      b[i] = side; var v = mm(b, 1 - side, me, depth + 1); b[i] = -1;
      best = side === me ? Math.max(best, v) : Math.min(best, v);
    }
    return best;
  }
  function ai(s, level) {
    var ms = moves(s);
    if (level === 0 && Math.random() < 0.6 || level === 1 && Math.random() < 0.2) return ms[Math.floor(Math.random() * ms.length)];
    var b = s.b.slice(), sc = ms.map(function (i) { b[i] = s.t; var v = mm(b, 1 - s.t, s.t, 1); b[i] = -1; return { m: i, v: v }; });
    var top = Math.max.apply(null, sc.map(function (x) { return x.v; }));
    var best = sc.filter(function (x) { return x.v === top; });
    return best[Math.floor(Math.random() * best.length)].m;
  }
  var X = '<svg viewBox="0 0 40 40" class="mk x"><path d="M10 10l20 20M30 10L10 30"/></svg>';
  var O = '<svg viewBox="0 0 40 40" class="mk o"><circle cx="20" cy="20" r="11"/></svg>';
  function view(el, shell) {
    el.innerHTML = '<div class="tr"></div>';
    var g = el.firstChild, cells = [], info = {};
    for (var i = 0; i < 9; i++) { var c = document.createElement('button'); c.type = 'button'; c.className = 'tc'; c.setAttribute('data-i', i); g.appendChild(c); cells.push(c); }
    g.addEventListener('click', function (e) { var c = e.target.closest('.tc'); if (c && info.canMove) shell.move(+c.getAttribute('data-i')); });
    return {
      size: function (px) { g.style.setProperty('--sz', px + 'px'); },
      render: function (s, inf) {
        info = inf; var win = inf.over && inf.over.line || [];
        g.classList.toggle('t1', s.t === 1);
        for (var i = 0; i < 9; i++) {
          var v = s.b[i], c = cells[i], k = v + ':' + (win.indexOf(i) >= 0);
          c.className = 'tc' + (v < 0 && inf.canMove ? ' ok' : '') + (win.indexOf(i) >= 0 ? ' win' : '') + (inf.last === i ? ' last' : '');
          if (c._k !== k) { c._k = k; c.innerHTML = v === 0 ? X : v === 1 ? O : ''; }
          c.setAttribute('aria-label', 'Square ' + (i + 1) + (v === 0 ? ', cross' : v === 1 ? ', ring' : ', empty'));
        }
      }
    };
  }
  BNBoard.start({
    id: 'trio', title: 'Trio', tagline: 'Three in a row',
    art: '<svg viewBox="0 0 150 74"><rect x="38" y="2" width="74" height="70" rx="10" fill="#2a1f4a"/><path d="M62 10v54M88 10v54M44 30h62M44 52h62" stroke="#6b5bb0" stroke-width="3"/><path d="M47 13l10 10M57 13L47 23" stroke="#ff5fa2" stroke-width="4" stroke-linecap="round"/><circle cx="75" cy="41" r="6" fill="none" stroke="#5ee0ff" stroke-width="4"/><path d="M95 56l9 9M104 56l-9 9" stroke="#ff5fa2" stroke-width="4" stroke-linecap="round"/></svg>',
    sides: [{ name: 'Cross', color: '#ff5fa2' }, { name: 'Ring', color: '#5ee0ff' }],
    init: init, turn: function (s) { return s.t; }, moves: moves, play: play, result: result, ai: ai,
    sound: function (p, m, n, sfx) { sfx('move'); }, view: view,
    help: '<p>Take turns placing your mark on the 3 × 3 grid.</p><ul><li>Cross starts. Three of your marks in a row, column or diagonal wins.</li><li>A full grid with no line is a draw. On Hard the computer never loses, so a draw is a good result!</li><li>Play again to swap who starts.</li></ul>'
  });
})();
