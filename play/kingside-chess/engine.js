/* Kingside Chess rules and computer player. Beatnivo Original (MIT).
 * Board: 64 squares, index 0 = a8, 63 = h1. White pieces 1..6 (P N B R Q K), black -1..-6.
 * Side 0 = white, side 1 = black. Moves are UCI strings such as "e2e4" or "e7e8q". */
(function () {
  'use strict';
  var P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  var KN = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  var KG = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  var DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]], ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  var PROMO = { q: Q, r: R, b: B, n: N }, PROMO_CH = { 5: 'q', 4: 'r', 3: 'b', 2: 'n' };
  var CH = { 1: 'P', 2: 'N', 3: 'B', 4: 'R', 5: 'Q', 6: 'K' };

  function sqName(i) { return 'abcdefgh'[i & 7] + (8 - (i >> 3)); }
  function sqIndex(s) { return (8 - (+s[1])) * 8 + 'abcdefgh'.indexOf(s[0]); }

  function init() {
    var back = [R, N, B, Q, K, B, N, R], b = [];
    for (var i = 0; i < 64; i++) b.push(0);
    for (var c = 0; c < 8; c++) { b[c] = -back[c]; b[8 + c] = -P; b[48 + c] = P; b[56 + c] = back[c]; }
    var s = { b: b, t: 0, c: 15, ep: -1, h: 0, f: 1, rep: [] };
    s.rep = [key(s)];
    return s;
  }
  function key(s) { return s.b.join(',') + '|' + s.t + '|' + s.c + '|' + s.ep; }

  /* ---------- attacks and move generation (work on any array-like board) ---------- */
  function attacked(b, sq, by) { // is sq attacked by side `by`
    var sg = by === 0 ? 1 : -1, r = sq >> 3, c = sq & 7, i, rr, cc, p;
    // pawns: a white pawn attacks upward (towards row 0)
    rr = r + (by === 0 ? 1 : -1);
    if (rr >= 0 && rr < 8) {
      if (c > 0 && b[rr * 8 + c - 1] === sg * P) return true;
      if (c < 7 && b[rr * 8 + c + 1] === sg * P) return true;
    }
    for (i = 0; i < 8; i++) {
      rr = r + KN[i][0]; cc = c + KN[i][1];
      if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === sg * N) return true;
      rr = r + KG[i][0]; cc = c + KG[i][1];
      if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && b[rr * 8 + cc] === sg * K) return true;
    }
    for (i = 0; i < 4; i++) {
      rr = r + DIAG[i][0]; cc = c + DIAG[i][1];
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        p = b[rr * 8 + cc];
        if (p) { if (p === sg * B || p === sg * Q) return true; break; }
        rr += DIAG[i][0]; cc += DIAG[i][1];
      }
      rr = r + ORTH[i][0]; cc = c + ORTH[i][1];
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        p = b[rr * 8 + cc];
        if (p) { if (p === sg * R || p === sg * Q) return true; break; }
        rr += ORTH[i][0]; cc += ORTH[i][1];
      }
    }
    return false;
  }
  function kingSq(b, side) { var k = side === 0 ? K : -K; for (var i = 0; i < 64; i++) if (b[i] === k) return i; return -1; }

  // pseudo-legal moves as packed ints: from | to<<6 | promo<<12 | flag<<15  (flag 1 = en passant, 2 = castle, 3 = double push)
  function gen(b, side, castle, ep, capsOnly, out) {
    var sg = side === 0 ? 1 : -1, i, j, r, c, rr, cc, p, a, t, d;
    for (i = 0; i < 64; i++) {
      p = b[i] * sg; if (p <= 0) continue;
      r = i >> 3; c = i & 7;
      if (p === P) {
        var dir = side === 0 ? -1 : 1, start = side === 0 ? 6 : 1, last = side === 0 ? 0 : 7;
        rr = r + dir;
        if (rr >= 0 && rr < 8) {
          if (!capsOnly || rr === last) {
            if (!b[rr * 8 + c]) {
              if (rr === last) { out.push(i | (rr * 8 + c) << 6 | Q << 12); if (!capsOnly) { out.push(i | (rr * 8 + c) << 6 | N << 12); out.push(i | (rr * 8 + c) << 6 | R << 12); out.push(i | (rr * 8 + c) << 6 | B << 12); } }
              else {
                out.push(i | (rr * 8 + c) << 6);
                if (r === start && !b[(rr + dir) * 8 + c]) out.push(i | ((rr + dir) * 8 + c) << 6 | 3 << 15);
              }
            }
          }
          for (d = -1; d <= 1; d += 2) {
            cc = c + d; if (cc < 0 || cc > 7) continue;
            t = rr * 8 + cc;
            if (b[t] * sg < 0) {
              if (rr === last) { out.push(i | t << 6 | Q << 12); out.push(i | t << 6 | N << 12); out.push(i | t << 6 | R << 12); out.push(i | t << 6 | B << 12); }
              else out.push(i | t << 6);
            } else if (t === ep) out.push(i | t << 6 | 1 << 15);
          }
        }
      } else if (p === N || p === K) {
        var T = p === N ? KN : KG;
        for (j = 0; j < 8; j++) {
          rr = r + T[j][0]; cc = c + T[j][1];
          if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
          t = rr * 8 + cc; a = b[t] * sg;
          if (a > 0 || (capsOnly && !a)) continue;
          out.push(i | t << 6);
        }
        if (p === K && !capsOnly) {
          var o = side === 0 ? 0 : 1, home = side === 0 ? 60 : 4, opp = 1 - side;
          if (i === home && (castle & (o ? 4 : 1)) && !b[home + 1] && !b[home + 2] && b[home + 3] === sg * R &&
            !attacked(b, home, opp) && !attacked(b, home + 1, opp) && !attacked(b, home + 2, opp)) out.push(i | (home + 2) << 6 | 2 << 15);
          if (i === home && (castle & (o ? 8 : 2)) && !b[home - 1] && !b[home - 2] && !b[home - 3] && b[home - 4] === sg * R &&
            !attacked(b, home, opp) && !attacked(b, home - 1, opp) && !attacked(b, home - 2, opp)) out.push(i | (home - 2) << 6 | 2 << 15);
        }
      } else {
        var dirs = p === B ? DIAG : p === R ? ORTH : null;
        for (j = 0; j < (p === Q ? 8 : 4); j++) {
          var dd = dirs ? dirs[j] : (j < 4 ? DIAG[j] : ORTH[j - 4]);
          rr = r + dd[0]; cc = c + dd[1];
          while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
            t = rr * 8 + cc; a = b[t] * sg;
            if (a > 0) break;
            if (a < 0) { out.push(i | t << 6); break; }
            if (!capsOnly) out.push(i | t << 6);
            rr += dd[0]; cc += dd[1];
          }
        }
      }
    }
    return out;
  }

  /* make / unmake on a mutable position {b: Int8Array, t, c, ep} */
  var CASTLE_MASK = new Array(64).fill(15);
  CASTLE_MASK[60] = 15 & ~3; CASTLE_MASK[63] = 15 & ~1; CASTLE_MASK[56] = 15 & ~2;
  CASTLE_MASK[4] = 15 & ~12; CASTLE_MASK[7] = 15 & ~4; CASTLE_MASK[0] = 15 & ~8;
  function make(pos, m) {
    var b = pos.b, f = m & 63, t = (m >> 6) & 63, pr = (m >> 12) & 7, fl = m >> 15, sg = pos.t === 0 ? 1 : -1;
    var u = { m: m, cap: b[t], c: pos.c, ep: pos.ep, capSq: t };
    var piece = b[f];
    if (fl === 1) { u.capSq = t + (pos.t === 0 ? 8 : -8); u.cap = b[u.capSq]; b[u.capSq] = 0; }
    b[t] = pr ? sg * pr : piece; b[f] = 0;
    if (fl === 2) {
      if (t > f) { b[t - 1] = b[t + 1]; b[t + 1] = 0; } else { b[t + 1] = b[t - 2]; b[t - 2] = 0; }
    }
    pos.c &= CASTLE_MASK[f] & CASTLE_MASK[t];
    pos.ep = fl === 3 ? (f + t) >> 1 : -1;
    pos.t = 1 - pos.t;
    return u;
  }
  function unmake(pos, u) {
    var b = pos.b, m = u.m, f = m & 63, t = (m >> 6) & 63, pr = (m >> 12) & 7, fl = m >> 15;
    pos.t = 1 - pos.t;
    var sg = pos.t === 0 ? 1 : -1;
    b[f] = pr ? sg * P : b[t];
    b[t] = 0;
    b[u.capSq] = u.cap;
    if (fl === 2) {
      if (t > f) { b[t + 1] = b[t - 1]; b[t - 1] = 0; } else { b[t - 2] = b[t + 1]; b[t + 1] = 0; }
    }
    pos.c = u.c; pos.ep = u.ep;
  }
  function legalPacked(pos) {
    var out = gen(pos.b, pos.t, pos.c, pos.ep, false, []), res = [], side = pos.t;
    for (var i = 0; i < out.length; i++) {
      var u = make(pos, out[i]);
      if (!attacked(pos.b, kingSq(pos.b, side), 1 - side)) res.push(out[i]);
      unmake(pos, u);
    }
    return res;
  }
  function toUci(m) { var pr = (m >> 12) & 7; return sqName(m & 63) + sqName((m >> 6) & 63) + (pr ? PROMO_CH[pr] : ''); }
  function posOf(s) { return { b: Int8Array.from(s.b), t: s.t, c: s.c, ep: s.ep }; }

  /* ---------- public rules ---------- */
  var cache = { s: null, m: null };
  function moves(s) {
    if (cache.s === s) return cache.m;
    var res = result(s) ? [] : legalPacked(posOf(s)).map(toUci);
    cache.s = s; cache.m = res;
    return res;
  }
  function findPacked(s, uci) {
    var pos = posOf(s), list = legalPacked(pos);
    for (var i = 0; i < list.length; i++) if (toUci(list[i]) === uci) return list[i];
    return null;
  }
  function play(s, uci) {
    var m = findPacked(s, uci); if (m == null) throw new Error('illegal move ' + uci);
    var pos = posOf(s), moving = Math.abs(s.b[m & 63]), u = make(pos, m);
    var irreversible = moving === P || u.cap !== 0;
    var n = { b: Array.from(pos.b), t: pos.t, c: pos.c, ep: pos.ep, h: irreversible ? 0 : s.h + 1, f: s.f + (s.t === 1 ? 1 : 0), rep: null };
    n.rep = (irreversible ? [] : s.rep.slice(-100)).concat([key(n)]);
    return n;
  }
  function inCheck(s) { return attacked(s.b, kingSq(s.b, s.t), 1 - s.t); }
  function insufficient(b) {
    var minors = [], i;
    for (i = 0; i < 64; i++) {
      var p = Math.abs(b[i]);
      if (p === P || p === R || p === Q) return false;
      if (p === N || p === B) minors.push([p, ((i >> 3) + (i & 7)) & 1]);
    }
    if (minors.length <= 1) return true;
    // only bishops, all on the same colour
    return minors.every(function (x) { return x[0] === B && x[1] === minors[0][1]; });
  }
  var rcache = { s: null, r: null };
  function result(s) {
    if (rcache.s === s) return rcache.r;
    var r = null, pos = posOf(s);
    if (!legalPacked(pos).length) r = inCheck(s) ? { winner: 1 - s.t, text: 'Checkmate.' } : { winner: -1, text: 'Stalemate: no legal move.' };
    else if (insufficient(s.b)) r = { winner: -1, text: 'Not enough pieces left to checkmate.' };
    else if (s.h >= 100) r = { winner: -1, text: '50 moves without a capture or pawn move.' };
    else {
      var k = s.rep[s.rep.length - 1], cnt = 0;
      for (var i = 0; i < s.rep.length; i++) if (s.rep[i] === k) cnt++;
      if (cnt >= 3) r = { winner: -1, text: 'The same position three times.' };
    }
    rcache.s = s; rcache.r = r;
    return r;
  }

  /* ---------- evaluation ---------- */
  var VAL = [0, 100, 320, 330, 500, 900, 0];
  // piece-square tables from white's point of view, index 0 = a8
  var PST = {
    1: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
      0, 0, 0, 22, 22, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    2: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
      -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    3: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
      -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    4: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
      -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    5: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
      0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    6: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
      -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
    7: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30,
      -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50]
  };
  function evaluate(b, side) { // from the point of view of `side`
    var s = 0, mat = 0, i, p, a;
    for (i = 0; i < 64; i++) { a = Math.abs(b[i]); if (a > 1 && a < 6) mat += VAL[a]; }
    var endgame = mat <= 1400;
    for (i = 0; i < 64; i++) {
      p = b[i]; if (!p) continue;
      a = p > 0 ? p : -p;
      var tbl = a === K && endgame ? PST[7] : PST[a];
      if (p > 0) s += VAL[a] + tbl[i]; else s -= VAL[a] + tbl[(7 - (i >> 3)) * 8 + (i & 7)];
    }
    return side === 0 ? s : -s;
  }

  /* ---------- search ---------- */
  var MATE = 100000, nodes, deadline, stop;
  function order(b, list) {
    var sc = new Array(list.length);
    for (var i = 0; i < list.length; i++) {
      var m = list[i], cap = Math.abs(b[(m >> 6) & 63]), pr = (m >> 12) & 7;
      sc[i] = (cap ? 10 * VAL[cap] - VAL[Math.abs(b[m & 63])] + 10000 : 0) + (pr ? 9000 : 0);
    }
    var idx = list.map(function (_, i) { return i; }).sort(function (x, y) { return sc[y] - sc[x]; });
    return idx.map(function (i) { return list[i]; });
  }
  function quiesce(pos, alpha, beta, depth) {
    nodes++;
    var stand = evaluate(pos.b, pos.t);
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    if (depth > 6) return alpha;
    var list = order(pos.b, gen(pos.b, pos.t, pos.c, pos.ep, true, [])), side = pos.t;
    for (var i = 0; i < list.length; i++) {
      var u = make(pos, list[i]);
      if (attacked(pos.b, kingSq(pos.b, side), 1 - side)) { unmake(pos, u); continue; }
      var v = -quiesce(pos, -beta, -alpha, depth + 1);
      unmake(pos, u);
      if (v >= beta) return beta;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }
  function negamax(pos, depth, alpha, beta, ply) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) stop = true;
    if (stop) return 0;
    var side = pos.t, check = attacked(pos.b, kingSq(pos.b, side), 1 - side);
    if (check) depth++;
    if (depth <= 0) return quiesce(pos, alpha, beta, 0);
    var list = order(pos.b, gen(pos.b, side, pos.c, pos.ep, false, [])), legal = 0;
    for (var i = 0; i < list.length; i++) {
      var u = make(pos, list[i]);
      if (attacked(pos.b, kingSq(pos.b, side), 1 - side)) { unmake(pos, u); continue; }
      legal++;
      var v = -negamax(pos, depth - 1, -beta, -alpha, ply + 1);
      unmake(pos, u);
      if (stop) return 0;
      if (v >= beta) return beta;
      if (v > alpha) alpha = v;
    }
    if (!legal) return check ? -MATE + ply : 0;
    return alpha;
  }
  function ai(s, level) {
    var pos = posOf(s), root = legalPacked(pos);
    if (root.length === 1) return toUci(root[0]);
    var conf = [{ depth: 1, ms: 300, noise: 140 }, { depth: 4, ms: 800, noise: 18 }, { depth: 7, ms: 1700, noise: 4 }][level];
    nodes = 0; stop = false; deadline = Date.now() + conf.ms;
    var scored = root.map(function (m) { return { m: m, v: 0 }; });
    // the computer avoids repeating a position when it is better (simple anti-draw rule)
    for (var d = 1; d <= conf.depth; d++) {
      var done = [];
      for (var i = 0; i < scored.length; i++) {
        var u = make(pos, scored[i].m);
        var v = -negamax(pos, d - 1, -MATE - 1, MATE + 1, 1);
        unmake(pos, u);
        if (stop) break;
        done.push({ m: scored[i].m, v: v });
      }
      if (stop && d > 1) break;
      if (done.length === scored.length) { scored = done; scored.sort(function (x, y) { return y.v - x.v; }); }
      if (stop || Math.abs(scored[0].v) > MATE - 100) break;
    }
    var pick = scored.map(function (x) { return { m: x.m, v: x.v + (Math.random() - 0.5) * 2 * conf.noise }; });
    pick.sort(function (x, y) { return y.v - x.v; });
    return toUci(pick[0].m);
  }

  window.KChess = {
    init: init, moves: moves, play: play, result: result, ai: ai, inCheck: inCheck,
    sqName: sqName, sqIndex: sqIndex, CH: CH, kingSq: kingSq,
    // test helper: perft node count
    perft: function (s, depth) {
      var pos = posOf(s);
      function rec(d) {
        if (d === 0) return 1;
        var n = 0, list = gen(pos.b, pos.t, pos.c, pos.ep, false, []), side = pos.t;
        for (var i = 0; i < list.length; i++) {
          var u = make(pos, list[i]);
          if (!attacked(pos.b, kingSq(pos.b, side), 1 - side)) n += rec(d - 1);
          unmake(pos, u);
        }
        return n;
      }
      return rec(depth);
    },
    fromFen: function (fen) {
      var parts = fen.split(' '), b = [], map = { p: P, n: N, b: B, r: R, q: Q, k: K };
      parts[0].split('/').forEach(function (row) {
        for (var k = 0; k < row.length; k++) {
          var ch = row[k];
          if (/\d/.test(ch)) for (var z = 0; z < +ch; z++) b.push(0);
          else b.push(ch === ch.toUpperCase() ? map[ch.toLowerCase()] : -map[ch]);
        }
      });
      var c = 0; if (parts[2].indexOf('K') >= 0) c |= 1; if (parts[2].indexOf('Q') >= 0) c |= 2; if (parts[2].indexOf('k') >= 0) c |= 4; if (parts[2].indexOf('q') >= 0) c |= 8;
      var s = { b: b, t: parts[1] === 'w' ? 0 : 1, c: c, ep: parts[3] === '-' ? -1 : sqIndex(parts[3]), h: +(parts[4] || 0), f: +(parts[5] || 1), rep: [] };
      s.rep = [key(s)];
      return s;
    }
  };
})();
