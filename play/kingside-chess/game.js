/* Kingside Chess: board, pieces and input. Beatnivo Original. Rules and computer player in engine.js. */
(function () {
  'use strict';
  var C = window.KChess;
  // Original piece drawings on a 45 x 45 grid.
  var BASE = '<path d="M10 36.5h25a2 2 0 0 1 2 2V41H8v-2.5a2 2 0 0 1 2-2z"/>';
  var SHAPES = {
    P: '<circle cx="22.5" cy="12.5" r="5.5"/><path d="M18.5 19.5h8l-1.6 3.2c3 2.6 4.6 7 4.6 13.8h-14c0-6.8 1.6-11.2 4.6-13.8z"/>' + BASE,
    R: '<path d="M12 9h4.2v3.4h3.3V9h6v3.4h3.3V9H33v8.5H12z"/><path d="M15 17.5h15l1.4 19H13.6z"/><path class="d" d="M15.5 21.5h14"/>' + BASE,
    N: '<path d="M15 36.5c-.4-6.4 1.8-10.3 6-13.8-2.2-.4-4.6.6-6.4 2.6-1.6-.4-3.6-1.7-3.9-3.4 1.1-4.8 4.7-9.4 8.8-11.4l.6-3.9 3.2 3c7.8 1 11.6 8.4 11.4 15.2-.1 4.6-.7 8.4-1.2 11.7z"/><circle class="d" cx="20.2" cy="15.3" r="1.3"/>' + BASE,
    B: '<circle cx="22.5" cy="7.2" r="2.6"/><path d="M22.5 9.6c4.6 3.4 7.4 7.6 7.4 11.8 0 3.6-2.8 5.6-7.4 5.6s-7.4-2-7.4-5.6c0-4.2 2.8-8.4 7.4-11.8z"/><path d="M18.4 27h8.2l2.4 9.5H16z"/><path class="d" d="M24.6 14.6l-3.8 4.6"/>' + BASE,
    Q: '<path d="M9.5 14.5l4.6 15.5h16.8l4.6-15.5-6.4 7-3-11-3.6 10.4-3.6-10.4-3 11z"/><circle cx="9.5" cy="12.6" r="2.3"/><circle cx="16.1" cy="9" r="2.3"/><circle cx="22.5" cy="8" r="2.3"/><circle cx="28.9" cy="9" r="2.3"/><circle cx="35.5" cy="12.6" r="2.3"/><path d="M14.1 30h16.8l1.2 6.5H12.9z"/><path class="d" d="M14.6 30.4h15.8"/>' + BASE,
    K: '<path d="M21 3.5h3v3.6h3.5v3H24v3.4h-3v-3.4h-3.5v-3H21z"/><path d="M22.5 14.5c7.2 0 11.4 4.4 10.8 10.2L31.4 36.5H13.6l-1.9-11.8c-.6-5.8 3.6-10.2 10.8-10.2z"/><path class="d" d="M14.3 27.5h16.4"/>' + BASE
  };
  function pieceSvg(p) {
    var a = Math.abs(p), ch = C.CH[a];
    return '<svg viewBox="0 0 45 45" class="pc-svg ' + (p > 0 ? 'w' : 'k') + '" aria-hidden="true">' + SHAPES[ch] + '</svg>';
  }
  var NAMES = { 1: 'pawn', 2: 'knight', 3: 'bishop', 4: 'rook', 5: 'queen', 6: 'king' };

  function view(el, shell) {
    el.innerHTML = '<div class="kc"><div class="kc-grid"></div><div class="kc-promo" hidden></div></div>';
    var root = el.firstChild, grid = root.firstChild, promo = root.lastChild;
    var sq = [], info = {}, cur = null, sel = -1, sqPx = 50, drag = null, lastAnim = null;
    for (var d = 0; d < 64; d++) {
      var c = document.createElement('div');
      c.className = 'sq'; c.setAttribute('role', 'button');
      grid.appendChild(c); sq.push(c);
    }
    function idxOf(dispIdx) { return info.flip ? 63 - dispIdx : dispIdx; }
    function dispOf(i) { return info.flip ? 63 - i : i; }
    function legalFrom(i) {
      if (!info.canMove) return [];
      var from = C.sqName(i);
      return shell_moves().filter(function (m) { return m.slice(0, 2) === from; });
    }
    function shell_moves() { return C.moves(cur); }
    function mine(i) { var p = cur.b[i]; return p && (p > 0 ? 0 : 1) === cur.t && info.canMove; }
    function tryMove(from, to) {
      var cands = legalFrom(from).filter(function (m) { return m.slice(2, 4) === C.sqName(to); });
      if (!cands.length) return false;
      if (cands.length > 1) { askPromo(from, to); return true; }
      sel = -1; shell.move(cands[0]);
      return true;
    }
    function askPromo(from, to) {
      var side = cur.t, base = C.sqName(from) + C.sqName(to);
      promo.innerHTML = '';
      [['q', 5], ['r', 4], ['b', 3], ['n', 2]].forEach(function (x) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'pp'; b.innerHTML = pieceSvg(side === 0 ? x[1] : -x[1]);
        b.setAttribute('aria-label', 'Promote to ' + NAMES[x[1]]);
        b.onclick = function () { promo.hidden = true; sel = -1; shell.move(base + x[0]); };
        promo.appendChild(b);
      });
      var cancel = document.createElement('button');
      cancel.type = 'button'; cancel.className = 'pp x'; cancel.textContent = '×'; cancel.setAttribute('aria-label', 'Cancel');
      cancel.onclick = function () { promo.hidden = true; sel = -1; paint(); };
      promo.appendChild(cancel);
      promo.hidden = false;
      var first = promo.querySelector('button'); if (first) first.focus();
    }
    function sqFromPoint(x, y) {
      var r = grid.getBoundingClientRect();
      var cx = Math.floor((x - r.left) / (r.width / 8)), cy = Math.floor((y - r.top) / (r.height / 8));
      if (cx < 0 || cx > 7 || cy < 0 || cy > 7) return -1;
      return idxOf(cy * 8 + cx);
    }
    grid.addEventListener('pointerdown', function (e) {
      if (!cur || !info.canMove || !promo.hidden) return;
      var i = sqFromPoint(e.clientX, e.clientY); if (i < 0) return;
      if (sel >= 0 && sel !== i && tryMove(sel, i)) { e.preventDefault(); return; }
      if (mine(i)) {
        e.preventDefault();
        sel = i; paint();
        var pe = sq[dispOf(i)].querySelector('.kp');
        if (pe) {
          drag = { from: i, el: pe, x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
          try { grid.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        }
      } else { sel = -1; paint(); }
    });
    grid.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
      drag.moved = true;
      drag.el.classList.add('drag');
      drag.el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(1.12)';
    });
    function endDrag(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dd = drag; drag = null;
      dd.el.classList.remove('drag'); dd.el.style.transform = '';
      if (!dd.moved) return;
      var i = sqFromPoint(e.clientX, e.clientY);
      if (i >= 0 && i !== dd.from) tryMove(dd.from, i);
    }
    grid.addEventListener('pointerup', endDrag);
    grid.addEventListener('pointercancel', endDrag);
    // keyboard: arrows move focus, Enter selects / moves
    grid.addEventListener('keydown', function (e) {
      var t = e.target.closest('.sq'); if (!t) return;
      var d = sq.indexOf(t), nd = d;
      if (e.key === 'ArrowLeft' && d % 8) nd = d - 1;
      else if (e.key === 'ArrowRight' && d % 8 < 7) nd = d + 1;
      else if (e.key === 'ArrowUp' && d >= 8) nd = d - 8;
      else if (e.key === 'ArrowDown' && d < 56) nd = d + 8;
      else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        var i = idxOf(d);
        if (sel >= 0 && tryMove(sel, i)) return;
        sel = mine(i) ? i : -1; paint(); sq[d].focus();
        return;
      } else if (e.key === 'Escape') { sel = -1; paint(); return; }
      else return;
      e.preventDefault(); sq[nd].focus();
    });

    function paint() {
      if (!cur) return;
      var s = cur, targets = sel >= 0 ? legalFrom(sel).map(function (m) { return C.sqIndex(m.slice(2, 4)); }) : [];
      var last = info.last && typeof info.last === 'string' ? [C.sqIndex(info.last.slice(0, 2)), C.sqIndex(info.last.slice(2, 4))] : [];
      var check = !info.over || info.over.winner >= 0 ? (C.inCheck(s) ? C.kingSq(s.b, s.t) : -1) : -1;
      for (var dsp = 0; dsp < 64; dsp++) {
        var i = idxOf(dsp), el = sq[dsp], p = s.b[i], r = i >> 3, f = i & 7;
        var cls = 'sq ' + ((r + f) & 1 ? 'dk' : 'lt') + (last.indexOf(i) >= 0 ? ' lm' : '') + (i === sel ? ' sel' : '') +
          (targets.indexOf(i) >= 0 ? (p ? ' tgt cap' : ' tgt') : '') + (i === check ? ' chk' : '') + (p && mine(i) ? ' my' : '');
        el.className = cls;
        var key = p + ':' + i;
        if (el._k !== key) {
          el._k = key;
          el.innerHTML = (p ? '<div class="kp">' + pieceSvg(p) + '</div>' : '') +
            (dsp % 8 === 0 ? '<span class="rk">' + (8 - r) + '</span>' : '') + (dsp >= 56 ? '<span class="fl">' + 'abcdefgh'[f] + '</span>' : '');
        }
        el.setAttribute('aria-label', C.sqName(i) + (p ? ' ' + (p > 0 ? 'white ' : 'black ') + NAMES[Math.abs(p)] : '') + (targets.indexOf(i) >= 0 ? ', can move here' : ''));
        el.tabIndex = dsp === 56 ? 0 : -1;
      }
    }
    function animate() {
      if (!info.last || info.last === lastAnim || !info.prev) return;
      lastAnim = info.last;
      var from = C.sqIndex(info.last.slice(0, 2)), to = C.sqIndex(info.last.slice(2, 4));
      var fd = dispOf(from), td = dispOf(to);
      var pe = sq[td].querySelector('.kp'); if (!pe) return;
      var dx = ((fd & 7) - (td & 7)) * sqPx, dy = ((fd >> 3) - (td >> 3)) * sqPx;
      pe.style.transition = 'none'; pe.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      void pe.offsetWidth;
      pe.style.transition = ''; pe.style.transform = '';
      // castling: also slide the rook
      var piece = Math.abs(cur.b[to]);
      if (piece === 6 && Math.abs(to - from) === 2) {
        var rf = to > from ? to + 1 : to - 2, rt = to > from ? to - 1 : to + 1;
        var re = sq[dispOf(rt)].querySelector('.kp');
        if (re) {
          var rdx = ((dispOf(rf) & 7) - (dispOf(rt) & 7)) * sqPx;
          re.style.transition = 'none'; re.style.transform = 'translate(' + rdx + 'px,0)'; void re.offsetWidth; re.style.transition = ''; re.style.transform = '';
        }
      }
    }
    return {
      size: function (px) { sqPx = px / 8; root.style.setProperty('--sz', px + 'px'); },
      render: function (s, inf) {
        var flipChanged = info.flip !== inf.flip;
        if (cur !== s) { sel = -1; promo.hidden = true; }
        info = inf; cur = s;
        if (flipChanged) sq.forEach(function (e) { e._k = null; });
        paint();
        if (!inf.over || true) animate();
      }
    };
  }

  var ART = '<svg viewBox="0 0 150 74"><rect x="18" y="2" width="114" height="70" rx="10" fill="#c9a774"/>' +
    '<g transform="translate(30 10) scale(1.2)" class="pc-svg k">' + SHAPES.N + '</g>' +
    '<g transform="translate(66 8) scale(1.25)" class="pc-svg w">' + SHAPES.K + '</g></svg>';

  BNBoard.start({
    id: 'kingside-chess', title: 'Kingside Chess', tagline: 'Classic chess', canFlip: true,
    art: ART,
    sides: [{ name: 'White', color: '#f4f0e6' }, { name: 'Black', color: '#24262c' }],
    init: C.init, turn: function (s) { return s.t; }, moves: C.moves, play: C.play, result: C.result, ai: C.ai,
    status: function (s) { return C.inCheck(s) && !C.result(s) ? 'Check!' : ''; },
    sound: function (prev, m, next, sfx) {
      var cap = prev.b[C.sqIndex(m.slice(2, 4))] !== 0 || next.b.filter(Boolean).length < prev.b.filter(Boolean).length;
      if (C.inCheck(next)) sfx('check'); else sfx(cap ? 'capture' : 'move');
    },
    view: view,
    footer: 'Full chess rules: castling, en passant, promotion and draws. Online play needs no account.',
    help: '<p>Standard chess. White moves first. Checkmate the other king to win.</p>' +
      '<ul><li>Tap or click a piece to see where it can go, then tap a highlighted square. You can also drag pieces.</li>' +
      '<li>Castling: move the king two squares towards a rook. En passant and promotion work as in the rules; you pick the new piece when a pawn reaches the last row.</li>' +
      '<li>The game is a draw on stalemate, the same position three times, 50 moves without a capture or pawn move, or when neither side can checkmate.</li>' +
      '<li>Same screen: use the turn button at the top to face the board towards the player to move.</li>' +
      '<li>Keyboard: Tab to the board, arrow keys to move around, Enter to pick a piece and Enter again to move it.</li></ul>'
  });
})();
