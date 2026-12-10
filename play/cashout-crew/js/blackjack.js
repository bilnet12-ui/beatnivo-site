/* Cashout Crew: blackjack for up to 5 players against the dealer. Play money only.
   Six decks, dealer stands on all 17s, blackjack pays 3 to 2, double on any two cards, one split. */
(function () {
  'use strict';
  var C = window.CWCards;
  var BET_MS = 15000, TURN_MS = 25000, STEP_MS = 700, DONE_MS = 3600;
  function val(cards) { return C.bj(cards); }
  function isBJ(h) { return h.cards.length === 2 && !h.split && val(h.cards).total === 21; }
  function find(s, id) { for (var i = 0; i < s.seats.length; i++) if (s.seats[i].id === id) return s.seats[i]; return null; }
  function draw(s) { if (s.shoe.length < 20) s.shoe = C.deck(6); return s.shoe.pop(); }

  var E = {
    id: 'blackjack', title: 'Blackjack', maxSeats: 5,
    create: function (cfg, mode) { return { game: 'blackjack', mode: mode, seats: [], phase: 'bet', shoe: C.deck(6), dealer: { cards: [], hole: true }, turn: null, t0: Date.now(), deadline: 0, hand: 0, timed: mode === 'host' }; },
    seat: function (s, p) {
      if (s.seats.length >= E.maxSeats) return false;
      var used = s.seats.map(function (x) { return x.color; });
      s.seats.push({ id: p.id, name: p.name, chips: p.chips, color: CW.SEAT_COLORS.filter(function (c) { return used.indexOf(c) < 0; })[0], bet: 0, last: 0, ready: false, hands: [], net: null });
      return true;
    },
    unseat: function (s, id) {
      var p = find(s, id); if (!p) return;
      var wasTurn = s.turn && s.turn.id === id;
      s.seats = s.seats.filter(function (x) { return x.id !== id; });
      if (wasTurn) advance(s, Date.now());
      if (s.phase === 'play' && !s.seats.some(function (x) { return x.hands.length; })) { s.phase = 'done'; s.t0 = Date.now(); }
      maybeDeal(s, Date.now());
    },
    held: function (s, p) { return s.phase === 'bet' ? p.bet : 0; },
    act: function (s, id, a) {
      var p = find(s, id), now = Date.now();
      if (!p || !a) return false;
      if (s.phase === 'bet') {
        if (a.t === 'bet') { var amt = Math.floor(a.amt); if (!(amt > 0) || amt > p.chips) return false; p.bet += amt; p.chips -= amt; p.ready = false; if (s.timed && !s.deadline) s.deadline = now + BET_MS; return true; }
        if (a.t === 'clear') { p.chips += p.bet; p.bet = 0; p.ready = false; return true; }
        if (a.t === 'rebet') { var need = a.double ? p.bet : p.last; if (!need || need > p.chips) return false; p.bet += need; p.chips -= need; p.ready = false; if (s.timed && !s.deadline) s.deadline = now + BET_MS; return true; }
        if (a.t === 'deal') {
          if (!s.timed) { if (!s.seats.some(function (x) { return x.bet > 0; })) return false; deal(s, now); return true; }
          if (!p.bet) return false; p.ready = true; maybeDeal(s, now); return true;
        }
        return false;
      }
      if (s.phase !== 'play' || !s.turn || s.turn.id !== id) return false;
      var h = p.hands[s.turn.h]; if (!h || h.done) return false;
      if (a.t === 'hit') { h.cards.push(draw(s)); var v = val(h.cards).total; if (v >= 21) { h.done = true; advance(s, now); } else s.deadline = s.timed ? now + TURN_MS : 0; return true; }
      if (a.t === 'stand') { h.done = true; advance(s, now); return true; }
      if (a.t === 'double') {
        if (h.cards.length !== 2 || p.chips < h.bet) return false;
        p.chips -= h.bet; h.bet *= 2; h.dbl = true; h.cards.push(draw(s)); h.done = true; advance(s, now); return true;
      }
      if (a.t === 'split') {
        if (!canSplit(p, h)) return false;
        p.chips -= h.bet;
        var aces = (h.cards[0] >> 2) === 12;
        var h2 = { cards: [h.cards[1], draw(s)], bet: h.bet, done: aces, split: true, res: '' };
        h.cards = [h.cards[0], draw(s)]; h.split = true; h.done = aces;
        p.hands.splice(s.turn.h + 1, 0, h2);
        if (!aces && val(h.cards).total === 21) h.done = true;
        if (!aces && val(h2.cards).total === 21) h2.done = true;
        if (h.done) advance(s, now); else s.deadline = s.timed ? now + TURN_MS : 0;
        return true;
      }
      return false;
    },
    tick: function (s, now) {
      if (s.phase === 'bet' && s.timed && s.deadline && now >= s.deadline) {
        if (s.seats.some(function (x) { return x.bet > 0; })) deal(s, now); else s.deadline = 0;
        return true;
      }
      if (s.phase === 'play' && s.timed && s.deadline && now >= s.deadline && s.turn) {
        var p = find(s, s.turn.id); if (p && p.hands[s.turn.h]) p.hands[s.turn.h].done = true;
        advance(s, now); return true;
      }
      if (s.phase === 'dealer' && now - s.t0 >= STEP_MS) {
        s.t0 = now;
        if (s.dealer.hole) { s.dealer.hole = false; return true; }
        var live = s.seats.some(function (x) { return x.hands.some(function (h) { return val(h.cards).total <= 21 && !isBJ(h); }); });
        if (live && val(s.dealer.cards).total < 17) { s.dealer.cards.push(draw(s)); return true; }
        settle(s); s.phase = 'done'; s.t0 = now; return true;
      }
      if (s.phase === 'done' && now - s.t0 >= DONE_MS) {
        s.phase = 'bet'; s.t0 = now; s.deadline = 0; s.turn = null; s.dealer = { cards: [], hole: true };
        s.seats.forEach(function (x) { x.hands = []; x.bet = 0; x.ready = false; });
        return true;
      }
      return false;
    },
    pub: function (s) { var o = JSON.parse(JSON.stringify(s)); delete o.shoe; o.shoeLeft = s.shoe.length; if (o.dealer.hole && o.dealer.cards.length > 1) o.dealer.cards[1] = -1; return o; },
    view: view
  };
  function canSplit(p, h) {
    if (p.hands.length > 1 || h.cards.length !== 2 || p.chips < h.bet) return false;
    var a = h.cards[0] >> 2, b = h.cards[1] >> 2, ten = function (r) { return r >= 8 && r <= 11; };
    return a === b || (ten(a) && ten(b));
  }
  E.canSplit = canSplit;
  function maybeDeal(s, now) {
    if (s.phase !== 'bet' || !s.timed) return;
    var b = s.seats.filter(function (x) { return x.bet > 0; });
    if (b.length && s.seats.every(function (x) { return x.ready; })) deal(s, now);
  }
  function deal(s, now) {
    s.hand++; s.phase = 'play'; s.deadline = 0; s.dealer = { cards: [], hole: true };
    var players = s.seats.filter(function (x) { return x.bet > 0; });
    s.seats.forEach(function (x) { x.hands = []; x.net = null; x.ready = false; });
    players.forEach(function (x) { x.last = x.bet; x.hands = [{ cards: [], bet: x.bet, done: false, res: '' }]; x.bet = 0; CWBJ.count++; });
    for (var r = 0; r < 2; r++) { players.forEach(function (x) { x.hands[0].cards.push(draw(s)); }); s.dealer.cards.push(draw(s)); }
    players.forEach(function (x) { if (isBJ(x.hands[0])) x.hands[0].done = true; });
    var up = s.dealer.cards[0] >> 2;
    if ((up === 12 || (up >= 8 && up <= 11)) && val(s.dealer.cards).total === 21) {
      s.dealer.bj = true; s.seats.forEach(function (x) { x.hands.forEach(function (h) { h.done = true; }); });
      s.phase = 'dealer'; s.t0 = now; s.turn = null; return;
    }
    s.turn = null; advance(s, now);
  }
  function advance(s, now) {
    var list = [];
    s.seats.forEach(function (x) { x.hands.forEach(function (h, i) { list.push({ id: x.id, h: i, hand: h }); }); });
    var start = 0;
    if (s.turn) { for (var i = 0; i < list.length; i++) if (list[i].id === s.turn.id && list[i].h === s.turn.h) start = i; }
    for (var j = 0; j < list.length; j++) if (!list[j].hand.done && (j >= start || !s.turn)) { s.turn = { id: list[j].id, h: list[j].h }; s.deadline = s.timed ? now + TURN_MS : 0; return; }
    /* maybe an earlier hand is still open (after a player left) */
    for (var k = 0; k < list.length; k++) if (!list[k].hand.done) { s.turn = { id: list[k].id, h: list[k].h }; s.deadline = s.timed ? now + TURN_MS : 0; return; }
    s.turn = null; s.phase = 'dealer'; s.t0 = now; s.deadline = 0;
  }
  function settle(s) {
    var d = val(s.dealer.cards).total, dbj = s.dealer.cards.length === 2 && d === 21;
    s.seats.forEach(function (x) {
      if (!x.hands.length) return;
      var stake = 0, back = 0;
      x.hands.forEach(function (h) {
        var v = val(h.cards).total, bj = isBJ(h), pay = 0;
        stake += h.bet;
        if (v > 21) { h.res = 'Bust'; }
        else if (bj && !dbj) { pay = h.bet * 2.5; h.res = 'Blackjack!'; }
        else if (dbj && !bj) { h.res = 'Dealer blackjack'; }
        else if (bj && dbj) { pay = h.bet; h.res = 'Push'; }
        else if (d > 21) { pay = h.bet * 2; h.res = 'Win'; }
        else if (v > d) { pay = h.bet * 2; h.res = 'Win'; }
        else if (v === d) { pay = h.bet; h.res = 'Push'; }
        else h.res = 'Lose';
        pay = Math.floor(pay); h.pay = pay; back += pay;
      });
      x.chips += back; x.net = back - stake;
    });
  }
  window.CWBJ = { count: 0 };

  /* ---------- view ---------- */
  function view(el, ctl) {
    var mode = ctl.mode, chip = CW.W.bjChip || 50, active = null, state = null, alive = true, lastPhase = '', seenCards = {};
    el.innerHTML =
      '<div class="bj felt">' +
      '<div class="dealer"><div class="lab">Dealer <span class="tot" id="dTot"></span></div><div class="cards" id="dCards"></div>' +
      '<div class="rules">Blackjack pays 3 to 2 · Dealer stands on 17</div></div>' +
      '<div class="msg" id="bjMsg" aria-live="polite"></div>' +
      '<div class="bjseats" id="bjSeats"></div>' +
      '</div>' +
      '<div class="tctl">' +
      '<div class="tleft"><span class="phase" id="phase"></span></div>' +
      '<div id="betUi"><div id="picker"></div><div class="tbtns"><button class="ib" id="clearBtn">Clear</button><button class="ib" id="rebetBtn">Rebet</button><button class="b go" id="dealBtn">Deal</button></div></div>' +
      '<div id="playUi" class="tbtns play" hidden><button class="b alt" id="hitBtn">Hit</button><button class="b alt" id="standBtn">Stand</button><button class="b alt" id="dblBtn">Double</button><button class="b alt" id="splitBtn">Split</button></div>' +
      '</div>';
    var $ = CW.$;
    function me() { return active ? ctl.seatOf(active) : null; }
    function renderPicker() {
      $('picker').innerHTML = CW.chipPicker([10, 50, 100, 500, 1000, 5000], chip);
      $('picker').querySelectorAll('[data-chip]').forEach(function (b) { b.onclick = function () { chip = +b.getAttribute('data-chip'); CW.W.bjChip = chip; CW.sfx.click(); renderPicker(); }; });
    }
    renderPicker();
    $('clearBtn').onclick = function () { var p = me(); if (p) ctl.act(p.id, { t: 'clear' }); };
    $('rebetBtn').onclick = function () { var p = me(); if (!p) return; CW.sfx.chip(); ctl.act(p.id, { t: 'rebet', double: p.bet > 0 }); };
    $('dealBtn').onclick = function () { var p = me(); if (!p) return; if (CW.run && p.bet < CW.run.m.minBet) { CW.toast('Minimum bet this mission: ' + CW.run.m.minBet, 'bad'); return; } ctl.act(p.id, { t: 'deal' }); };
    function turnSeat() { return state && state.turn ? state.turn.id : null; }
    function play(t) { var id = turnSeat(); if (id && ctl.mine(id)) { CW.sfx.click(); ctl.act(id, { t: t }); } }
    $('hitBtn').onclick = function () { play('hit'); };
    $('standBtn').onclick = function () { play('stand'); };
    $('dblBtn').onclick = function () { play('double'); };
    $('splitBtn').onclick = function () { play('split'); };
    function key(e) {
      if (CW.modalOpen() || !state || state.phase !== 'play') return;
      var m = { KeyH: 'hit', KeyS: 'stand', KeyD: 'double', KeyP: 'split' }[e.code]; if (m) { e.preventDefault(); play(m); }
    }
    document.addEventListener('keydown', key);
    function betAt(p) {
      if (!state || state.phase !== 'bet') return;
      if (p.chips < chip) { CW.toast(p.chips > 0 ? 'Pick a smaller chip' : 'No chips left at the table', 'bad'); if (p.chips <= 0 && mode !== 'local') topupAsk(); return; }
      CW.sfx.chip(); ctl.act(p.id, { t: 'bet', amt: chip });
    }
    function topupAsk() {
      var left = ctl.walletLeft();
      if (left <= 0) { CW.walletDialog(); return; }
      CW.modal('<h2>Add chips</h2><p>Bring more chips from your wallet (' + CW.fmt(left) + ') to the table.</p><div class="stack"><button class="b" data-act="all" data-focus>Add ' + CW.fmt(left) + '</button></div>', function (a) {
        if (a === 'all') { ctl.act(active, { t: 'topup', amt: left }); CW.closeModal(); }
      });
    }
    function cardsHtml(cards, key) {
      return cards.map(function (c, i) {
        var k = key + ':' + i + ':' + c, fresh = !seenCards[k]; seenCards[k] = 1;
        if (fresh && alive) setTimeout(CW.sfx.card, i * 60);
        return C.html(c, fresh ? 'deal' : '');
      }).join('');
    }
    function update(s) {
      state = s; if (!alive) return;
      if (s.hand !== update.hand) { seenCards = {}; update.hand = s.hand; }
      var mine = s.seats.filter(function (x) { return ctl.mine(x.id); });
      if (!active || !ctl.seatOf(active) || !ctl.mine(active)) active = mine.length ? mine[0].id : null;
      var p = me();
      /* dealer */
      var dc = s.dealer.cards.map(function (c, i) { return s.dealer.hole && i === 1 ? -1 : c; });
      $('dCards').innerHTML = cardsHtml(dc, 'd');
      var dv = dc.filter(function (c) { return c >= 0; });
      $('dTot').textContent = dv.length ? (s.dealer.hole ? C.bj([dv[0]]).total : val(dv).total) : '';
      $('dTot').className = 'tot' + (dv.length && !s.dealer.hole && val(dv).total > 21 ? ' bust' : '');
      /* seats */
      $('bjSeats').innerHTML = s.seats.map(function (x) {
        var hands = x.hands.map(function (h, i) {
          var cards = h.cards, v = val(cards), turn = s.turn && s.turn.id === x.id && s.turn.h === i;
          return '<div class="hand' + (turn ? ' turn' : '') + (h.res ? ' r-' + h.res.split(' ')[0].replace('!', '').toLowerCase() : '') + '">' +
            '<div class="cards">' + cardsHtml(cards, x.id + ':' + i) + '</div>' +
            '<div class="hinfo"><span class="tot' + (v.total > 21 ? ' bust' : '') + '">' + (isBJ(h) ? 'BJ' : (v.soft && v.total < 21 ? (v.total - 10) + '/' : '') + v.total) + '</span>' + CW.stack(h.bet) + (h.res ? '<b class="res">' + h.res + '</b>' : '') + '</div></div>';
        }).join('');
        var betZone = s.phase === 'bet' ? '<div class="spot' + (x.bet ? ' has' : '') + '">' + (x.bet ? CW.stack(x.bet) : '<small>' + (ctl.mine(x.id) ? 'Tap to bet' : 'Betting…') + '</small>') + '</div>' : '';
        return '<div class="bjseat' + (x.id === active ? ' on' : '') + (ctl.mine(x.id) ? ' mine' : '') + (s.turn && s.turn.id === x.id ? ' turn' : '') + '" data-id="' + CW.esc(x.id) + '">' +
          '<div class="hands">' + hands + betZone + '</div>' +
          '<div class="who"><i class="dot"></i><span class="nm">' + CW.esc(x.name) + (x.ready && s.phase === 'bet' ? ' ✓' : '') + '</span><b>' + CW.fmt(x.chips) + '</b>' +
          (x.net != null && s.phase === 'done' ? '<em class="' + (x.net >= 0 ? 'pos' : 'neg') + '">' + (x.net >= 0 ? '+' : '−') + CW.short(Math.abs(x.net)) + '</em>' : '') + '</div></div>';
      }).join('');
      $('bjSeats').querySelectorAll('.bjseat').forEach(function (b, i) {
        b.querySelector('.dot').style.background = s.seats[i].color;
        b.onclick = function () {
          var id = b.getAttribute('data-id'); if (!ctl.mine(id)) return;
          if (mode === 'local' && id !== active) { active = id; update(state); return; }
          if (s.phase === 'bet') betAt(ctl.seatOf(id));
        };
      });
      $('bjSeats').className = 'bjseats n' + s.seats.length;
      /* controls */
      var betting = s.phase === 'bet';
      $('betUi').hidden = !betting; $('playUi').hidden = betting;
      if (betting && p) {
        $('clearBtn').disabled = !p.bet;
        $('rebetBtn').textContent = p.bet ? 'Double' : 'Rebet';
        $('rebetBtn').disabled = p.bet ? p.bet > p.chips : !p.last || p.last > p.chips;
        if (s.timed) { $('dealBtn').textContent = p.ready ? 'Ready ✓' : 'Ready'; $('dealBtn').disabled = !p.bet || p.ready; }
        else { $('dealBtn').textContent = 'Deal'; $('dealBtn').disabled = !s.seats.some(function (x) { return x.bet > 0; }); }
      }
      var tid = turnSeat(), myTurn = s.phase === 'play' && tid && ctl.mine(tid);
      var tp = tid ? ctl.seatOf(tid) : null, th = tp && tp.hands[s.turn.h];
      ['hitBtn', 'standBtn'].forEach(function (b) { $(b).disabled = !myTurn; });
      $('dblBtn').disabled = !myTurn || !th || th.cards.length !== 2 || tp.chips < th.bet;
      $('splitBtn').disabled = !myTurn || !th || !E.canSplit(tp, th);
      /* message */
      var m = '';
      if (s.phase === 'play' && tp) m = myTurn ? (mode === 'local' || s.seats.length > 1 ? CW.esc(tp.name) + ', your move' : 'Your move') + ' · ' + val(th.cards).total : 'Waiting for ' + CW.esc(tp.name) + '…';
      else if (s.phase === 'dealer') m = s.dealer.bj ? 'Dealer has blackjack' : 'Dealer plays';
      else if (s.phase === 'done') {
        var d = val(s.dealer.cards).total;
        m = s.dealer.bj ? 'Dealer blackjack' : d > 21 ? 'Dealer busts!' : 'Dealer has ' + d;
      }
      $('bjMsg').innerHTML = m;
      if (s.phase === 'done' && lastPhase !== 'done') {
        var net = 0, any = false;
        s.seats.forEach(function (x) { if (ctl.mine(x.id) && x.net != null) { any = true; net += x.net; } });
        if (any) { CW.stat('hands', 1); if (mode !== 'local') CW.recordWin(net); if (net > 0) CW.sfx.win(); else if (net < 0) CW.sfx.lose(); }
      }
      lastPhase = s.phase;
      phaseText();
      if (p && p.chips <= 0 && !p.bet && betting && mode !== 'local' && ctl.walletLeft() > 0 && !CW.modalOpen()) topupAsk();
    }
    function phaseText() {
      var s = state; if (!s) return;
      var t = '';
      if (s.phase === 'bet') t = s.timed && s.deadline ? 'Dealing in ' + Math.max(0, Math.ceil((s.deadline - ctl.now()) / 1000)) + ' s' : (mode === 'local' && s.seats.length > 1 ? 'Tap a seat to bet for that player' : 'Place your bet');
      else if (s.phase === 'play' && s.timed && s.deadline) t = Math.max(0, Math.ceil((s.deadline - ctl.now()) / 1000)) + ' s to act';
      $('phase').textContent = t;
    }
    var pt = setInterval(phaseText, 500);
    var demoT = null;
    if (CW.demo) demoT = setInterval(function () {
      if (!state) return;
      var p = me(); if (!p) return;
      if (state.phase === 'bet' && !p.bet) { ctl.act(p.id, { t: 'bet', amt: 500 }); setTimeout(function () { ctl.act(p.id, { t: 'deal' }); }, 500); }
      else if (state.phase === 'play' && state.turn && state.turn.id === p.id) { var h = p.hands[state.turn.h]; ctl.act(p.id, { t: val(h.cards).total < 16 ? 'hit' : 'stand' }); }
    }, 1300);
    return {
      update: update,
      net: function (st) { CW.setSub(ctl.code ? 'Table ' + ctl.code + (st === 'online' ? '' : ' · ' + (st === 'connecting' ? 'connecting…' : 'reconnecting…')) : ''); },
      destroy: function () { alive = false; clearInterval(pt); clearInterval(demoT); document.removeEventListener('keydown', key); }
    };
  }
  CWTable.engines.blackjack = E;
})();
