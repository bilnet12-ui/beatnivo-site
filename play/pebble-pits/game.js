/* Pebble Pits: a sowing game (Kalah rules). Beatnivo Original. */
(function () {
  'use strict';
  // pits 0-5 = side 0 (bottom, left to right), 6 = side 0 store, 7-12 = side 1 (top, right to left), 13 = side 1 store
  function init() { var p = []; for (var i = 0; i < 14; i++) p.push(i === 6 || i === 13 ? 0 : 4); return { p: p, t: 0 }; }
  function store(side) { return side === 0 ? 6 : 13; }
  function mine(i, side) { return side === 0 ? i < 6 : i > 6 && i < 13; }
  function empty(p, side) { for (var i = side ? 7 : 0, n = 0; n < 6; i++, n++) if (p[i]) return false; return true; }
  function moves(s) { if (empty(s.p, 0) || empty(s.p, 1)) return []; var m = []; for (var i = 0; i < 14; i++) if (mine(i, s.t) && s.p[i]) m.push(i); return m; }
  function play(s, m) {
    var p = s.p.slice(), n = p[m], i = m, side = s.t;
    p[m] = 0;
    while (n) { i = (i + 1) % 14; if (i === store(1 - side)) continue; p[i]++; n--; }
    var t = 1 - side;
    if (i === store(side)) t = side;
    else if (mine(i, side) && p[i] === 1 && p[12 - i]) { p[store(side)] += p[12 - i] + 1; p[12 - i] = 0; p[i] = 0; }
    if (empty(p, 0) || empty(p, 1)) { for (var k = 0; k < 14; k++) if (k !== 6 && k !== 13) { p[k < 6 ? 6 : 13] += p[k]; p[k] = 0; } }
    return { p: p, t: t };
  }
  function result(s) {
    if (moves(s).length) return null;
    var a = s.p[6], b = s.p[13];
    return { winner: a === b ? -1 : a > b ? 0 : 1, text: a + ' – ' + b + ' pebbles' };
  }
  function search(s, depth, a, b, me) {
    var ms = moves(s);
    if (!ms.length || depth === 0) { var v = s.p[store(me)] - s.p[store(1 - me)]; return s.t === me ? v : -v; }
    for (var i = 0; i < ms.length; i++) {
      var n = play(s, ms[i]);
      var v2 = n.t === s.t ? search(n, depth - 1, a, b, me) : -search(n, depth - 1, -b, -a, me);
      if (v2 > a) a = v2; if (a >= b) break;
    }
    return a;
  }
  function ai(s, level) {
    var ms = moves(s), d = [1, 5, 11][level];
    var sc = ms.map(function (m) {
      var n = play(s, m), v = n.t === s.t ? search(n, d - 1, -1e9, 1e9, s.t) : -search(n, d - 1, -1e9, 1e9, 1 - s.t);
      return { m: m, v: v + (level === 0 ? Math.random() * 6 : Math.random() * 0.3) };
    });
    sc.sort(function (x, y) { return y.v - x.v; });
    return sc[0].m;
  }
  function view(el, shell) {
    el.innerHTML = '<div class="pp-wrap"><div class="pp-board"></div></div>';
    var board = el.querySelector('.pp-board'), pits = [], info = {};
    var order = [13, 12, 11, 10, 9, 8, 7, 0, 1, 2, 3, 4, 5, 6];
    order.forEach(function (i) {
      var d = document.createElement(i === 6 || i === 13 ? 'div' : 'button');
      d.className = 'pit' + (i === 6 || i === 13 ? ' store s' + (i === 6 ? 0 : 1) : ' p' + (i < 6 ? 0 : 1));
      d.setAttribute('data-i', i); d.innerHTML = '<span class="seeds"></span><b></b>';
      if (i !== 6 && i !== 13) d.type = 'button';
      board.appendChild(d); pits[i] = d;
    });
    board.addEventListener('click', function (e) { var b = e.target.closest('button.pit'); if (b && info.canMove) shell.move(+b.getAttribute('data-i')); });
    function seeds(box, n, i) {
      box.textContent = '';
      for (var j = 0, k = Math.min(n, 24); j < k; j++) {
        var a = (j * 137.5 + i * 31) * Math.PI / 180, r = 12 + 26 * Math.sqrt(j / 24), e = document.createElement('i');
        e.style.left = (50 + Math.cos(a) * r).toFixed(1) + '%'; e.style.top = (50 + Math.sin(a) * r).toFixed(1) + '%';
        box.appendChild(e);
      }
    }
    return {
      size: function (px) { board.parentNode.style.setProperty('--sz', px + 'px'); },
      render: function (s, inf) {
        info = inf; var legal = inf.canMove ? moves(s) : [];
        board.classList.toggle('flip', !!inf.flip);
        for (var i = 0; i < 14; i++) {
          var d = pits[i], n = s.p[i];
          d.classList.toggle('ok', legal.indexOf(i) >= 0);
          d.classList.toggle('last', inf.last === i);
          if (d._n !== n) { d._n = n; d.querySelector('b').textContent = n; seeds(d.querySelector('.seeds'), n, i); }
          d.setAttribute('aria-label', (i === 6 || i === 13 ? 'Store' : 'Pit') + ', ' + n + ' pebbles');
        }
      }
    };
  }
  BNBoard.start({
    id: 'pebble-pits', title: 'Pebble Pits', tagline: 'Sow and capture', canFlip: true,
    art: '<svg viewBox="0 0 150 74"><rect x="6" y="12" width="138" height="50" rx="25" fill="#7a4b26"/><ellipse cx="22" cy="37" rx="10" ry="18" fill="#4e2e15"/><ellipse cx="128" cy="37" rx="10" ry="18" fill="#4e2e15"/><circle cx="48" cy="27" r="8" fill="#4e2e15"/><circle cx="75" cy="27" r="8" fill="#4e2e15"/><circle cx="102" cy="27" r="8" fill="#4e2e15"/><circle cx="48" cy="48" r="8" fill="#4e2e15"/><circle cx="75" cy="48" r="8" fill="#4e2e15"/><circle cx="102" cy="48" r="8" fill="#4e2e15"/><circle cx="46" cy="47" r="2.5" fill="#7fd1ff"/><circle cx="50" cy="50" r="2.5" fill="#ffd166"/><circle cx="75" cy="27" r="2.5" fill="#ff7aa2"/></svg>',
    sides: [{ name: 'South', color: '#ffd166' }, { name: 'North', color: '#7fd1ff' }],
    init: init, turn: function (s) { return s.t; }, moves: moves, play: play, result: result, ai: ai,
    score: function (s, side) { return s.p[store(side)]; },
    sound: function (p, m, n, sfx) { sfx('move'); if (n.t === p.t && !result(n)) setTimeout(function () { sfx('flip'); }, 120); },
    view: view,
    help: '<p>Each player owns the six pits on their side and the big store on their right. South (bottom row) starts.</p><ul><li>Pick one of your pits. Its pebbles are sown one by one counter-clockwise into the next pits and your own store (never the opponent\'s store).</li><li>If the last pebble lands in your store, you move again.</li><li>If the last pebble lands in an empty pit on your side, you capture it and all pebbles in the pit opposite.</li><li>When one side runs out of pebbles, the other player keeps the rest. Most pebbles in the store wins.</li></ul>'
  });
})();
