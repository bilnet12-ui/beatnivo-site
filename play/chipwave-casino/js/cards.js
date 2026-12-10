/* Chipwave Casino: playing cards and poker hand ranking. Card = 0..51, rank = c >> 2 (0 = two .. 12 = ace), suit = c & 3. */
(function () {
  'use strict';
  var C = window.CWCards = {};
  var RANKS = '23456789TJQKA', SUITS = ['s', 'h', 'd', 'c'];
  var SUIT_PATH = {
    s: '<path d="M12 2C9 7 3 9.5 3 14a4.5 4.5 0 0 0 7.6 3.2L9.5 22h5l-1.1-4.8A4.5 4.5 0 0 0 21 14c0-4.5-6-7-9-12z"/>',
    h: '<path d="M12 21.5S2.5 15 2.5 8.6A5 5 0 0 1 12 6a5 5 0 0 1 9.5 2.6C21.5 15 12 21.5 12 21.5z"/>',
    d: '<path d="M12 1.8 20.5 12 12 22.2 3.5 12z"/>',
    c: '<path d="M12 2.2a4.6 4.6 0 0 0-4.1 6.7A4.6 4.6 0 1 0 10.6 16L9.5 22h5l-1.1-6a4.6 4.6 0 1 0 2.7-7.1A4.6 4.6 0 0 0 12 2.2z"/>'
  };
  C.rank = function (c) { return c >> 2; };
  C.suit = function (c) { return c & 3; };
  C.deck = function (n) { var d = []; for (var k = 0; k < (n || 1); k++) for (var i = 0; i < 52; i++) d.push(i); return CW.shuffle(d); };
  C.label = function (c) { var r = RANKS[c >> 2]; return (r === 'T' ? '10' : r); };
  C.name = function (c) { return C.label(c) + ['♠', '♥', '♦', '♣'][c & 3]; };
  /* html for a card; c < 0 or null = face down */
  C.html = function (c, cls) {
    if (c == null || c < 0) return '<div class="card back' + (cls ? ' ' + cls : '') + '" aria-label="Face-down card"><i></i></div>';
    var s = SUITS[c & 3], red = s === 'h' || s === 'd', lab = C.label(c);
    var pip = '<svg viewBox="0 0 24 24" aria-hidden="true">' + SUIT_PATH[s] + '</svg>';
    return '<div class="card ' + (red ? 'red' : 'blk') + (cls ? ' ' + cls : '') + '" aria-label="' + C.name(c) + '">' +
      '<span class="cr">' + lab + pip + '</span><span class="cc">' + pip + '</span><span class="cr br">' + lab + pip + '</span></div>';
  };

  /* blackjack value: { total, soft } */
  C.bj = function (cards) {
    var t = 0, aces = 0;
    cards.forEach(function (c) { var r = c >> 2; if (r === 12) { aces++; t += 11; } else t += r >= 8 ? 10 : r + 2; });
    while (t > 21 && aces) { t -= 10; aces--; }
    return { total: t, soft: aces > 0 };
  };

  /* ---------- poker ---------- */
  var NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
  C.handName = function (score) { var cat = Math.floor(score / 371293); return cat === 8 && score % 371293 === 12 * 28561 ? 'Royal flush' : NAMES[cat]; };
  /* score of exactly five cards: category * 13^5 + tie breakers (higher is better) */
  function eval5(a, b, c, d, e) {
    var r = [a >> 2, b >> 2, c >> 2, d >> 2, e >> 2].sort(function (x, y) { return y - x; });
    var flush = (a & 3) === (b & 3) && (b & 3) === (c & 3) && (c & 3) === (d & 3) && (d & 3) === (e & 3);
    var straightHi = -1;
    if (r[0] !== r[1] && r[1] !== r[2] && r[2] !== r[3] && r[3] !== r[4]) {
      if (r[0] - r[4] === 4) straightHi = r[0];
      else if (r[0] === 12 && r[1] === 3) straightHi = 3; /* wheel A-2-3-4-5 */
    }
    var B = 28561; /* 13^4 */
    if (straightHi >= 0 && flush) return 8 * 371293 + straightHi * B;
    /* group by count */
    var cnt = {}; r.forEach(function (x) { cnt[x] = (cnt[x] || 0) + 1; });
    var g = Object.keys(cnt).map(Number).sort(function (x, y) { return cnt[y] - cnt[x] || y - x; });
    var k = function (arr) { var s = 0; for (var i = 0; i < 5; i++) s = s * 13 + (arr[i] || 0); return s; };
    var c0 = cnt[g[0]], c1 = cnt[g[1]];
    if (c0 === 4) return 7 * 371293 + k(g);
    if (c0 === 3 && c1 === 2) return 6 * 371293 + k(g);
    if (flush) return 5 * 371293 + k(r);
    if (straightHi >= 0) return 4 * 371293 + straightHi * B;
    if (c0 === 3) return 3 * 371293 + k(g);
    if (c0 === 2 && c1 === 2) return 2 * 371293 + k(g);
    if (c0 === 2) return 1 * 371293 + k(g);
    return k(r);
  }
  /* best five of 5..7 cards: { score, cards } */
  C.best = function (cards) {
    var n = cards.length, best = -1, bc = null;
    for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) for (var c = b + 1; c < n; c++) for (var d = c + 1; d < n; d++) for (var e = d + 1; e < n; e++) {
      var s = eval5(cards[a], cards[b], cards[c], cards[d], cards[e]);
      if (s > best) { best = s; bc = [cards[a], cards[b], cards[c], cards[d], cards[e]]; }
    }
    return { score: best, cards: bc };
  };
  C.score7 = function (cards) {
    var n = cards.length, best = -1;
    for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) for (var c = b + 1; c < n; c++) for (var d = c + 1; d < n; d++) for (var e = d + 1; e < n; e++) {
      var s = eval5(cards[a], cards[b], cards[c], cards[d], cards[e]); if (s > best) best = s;
    }
    return best;
  };
  /* Monte Carlo win chance of hole cards vs `opp` random hands, given the board */
  C.equity = function (hole, board, opp, iters) {
    iters = iters || 250; opp = Math.max(1, opp);
    var used = {}; hole.concat(board).forEach(function (c) { used[c] = 1; });
    var rest = []; for (var i = 0; i < 52; i++) if (!used[i]) rest.push(i);
    var win = 0;
    for (var it = 0; it < iters; it++) {
      /* partial shuffle */
      var need = (5 - board.length) + opp * 2;
      for (var j = 0; j < need; j++) { var x = j + Math.floor(Math.random() * (rest.length - j)), t = rest[j]; rest[j] = rest[x]; rest[x] = t; }
      var bd = board.concat(rest.slice(0, 5 - board.length)), p = 5 - board.length;
      var me = C.score7(hole.concat(bd)), best = 0, ties = 0, lost = false;
      for (var o = 0; o < opp; o++) {
        var s = C.score7([rest[p + o * 2], rest[p + o * 2 + 1]].concat(bd));
        if (s > me) { lost = true; break; }
        if (s === me) ties++;
      }
      if (!lost) win += ties ? 1 / (ties + 1) : 1;
      best = best; /* keep linters quiet */
    }
    return win / iters;
  };
})();
