/* Chipwave Casino: no-limit Texas hold'em for 2 to 6 players (friends and computer players). Play money only. */
(function () {
  'use strict';
  var C = window.CWCards;
  var TURN_MS = 30000, SHOW_MS = 6500, FOLD_WIN_MS = 3000, RUN_MS = 1300, START_MS = 2200;
  var BOT_NAMES = ['Dot', 'Rio', 'Vex', 'Juno', 'Kip', 'Nova', 'Ash', 'Lumi'];
  function find(s, id) { for (var i = 0; i < s.seats.length; i++) if (s.seats[i].id === id) return s.seats[i]; return null; }
  function idx(s, id) { for (var i = 0; i < s.seats.length; i++) if (s.seats[i].id === id) return i; return -1; }
  function live(s) { return s.seats.filter(function (x) { return x.inHand && !x.folded; }); }
  function canAct(x) { return x.inHand && !x.folded && !x.allIn; }
  function pot(s) { return s.seats.reduce(function (t, x) { return t + x.total; }, 0) + (s.dead || 0); }
  function betting(s) { return ['preflop', 'flop', 'turn', 'river'].indexOf(s.phase) >= 0; }

  var E = {
    id: 'holdem', title: "Hold'em", maxSeats: 6,
    create: function (cfg, mode) {
      var bb = cfg.bb || 20;
      return { game: 'holdem', mode: mode, seats: [], bb: bb, sb: Math.floor(bb / 2), buy: cfg.buy || bb * 100, phase: 'wait', board: [], deck: [], toAct: null,
        curBet: 0, minRaise: bb, button: null, hand: 0, nextAt: Date.now() + START_MS, deadline: 0, timed: mode === 'host', runout: false, winners: [], dead: 0, botAt: 0, log: '' };
    },
    seat: function (s, p) {
      if (s.seats.length >= E.maxSeats) return false;
      var used = s.seats.map(function (x) { return x.color; });
      s.seats.push({ id: p.id, name: p.name, chips: p.chips, bot: !!p.bot, color: CW.SEAT_COLORS.filter(function (c) { return used.indexOf(c) < 0; })[0],
        cards: [], inHand: false, folded: true, allIn: false, bet: 0, total: 0, acted: false, shown: false, act: '', win: 0, best: '', sitOut: p.chips <= 0 });
      if (!betting(s) && s.phase === 'wait') s.nextAt = Math.max(s.nextAt, Date.now() + 800);
      return true;
    },
    unseat: function (s, id) {
      var p = find(s, id); if (!p) return;
      if (p.inHand && betting(s)) {
        s.dead += p.total; /* chips already in the pot stay there */
        p.total = 0; p.bet = 0;
        var wasTurn = s.toAct === id;
        p.folded = true; p.inHand = false;
        s.seats.splice(idx(s, id), 1);
        if (wasTurn || live(s).length <= 1) { if (wasTurn) s.toAct = null; progress(s, Date.now(), wasTurn ? id : null, true); }
        return;
      }
      s.seats.splice(idx(s, id), 1);
      if (s.button === id) s.button = null;
    },
    onTopup: function (s, p) { if (p.chips > 0) p.sitOut = false; },
    act: function (s, id, a) {
      var p = find(s, id); if (!p || !a) return false;
      if (a.t === 'sit') { p.sitOut = !!a.out && !p.inHand ? true : false; return true; }
      if (!betting(s) || s.runout || s.toAct !== id) return false;
      return doAct(s, p, a, Date.now());
    },
    tick: function (s, now) {
      if ((s.phase === 'wait' || s.phase === 'show') && now >= s.nextAt) {
        if (startHand(s, now)) return true;
        if (s.phase === 'show') { s.phase = 'wait'; clearHand(s); return true; }
        s.nextAt = now + 1000; return false;
      }
      if (s.runout && now >= s.nextAt) { nextStreet(s, now); return true; }
      if (betting(s) && !s.runout && s.toAct) {
        var p = find(s, s.toAct);
        if (!p) { s.toAct = null; progress(s, now, null, true); return true; }
        if (p.bot && now >= s.botAt) { doAct(s, p, botMove(s, p), now); return true; }
        if (s.timed && s.deadline && now >= s.deadline) { doAct(s, p, { t: p.bet >= s.curBet ? 'check' : 'fold', auto: true }, now); return true; }
      }
      return false;
    },
    pub: function (s) {
      var o = JSON.parse(JSON.stringify(s)); delete o.deck;
      o.seats.forEach(function (x) { if (!x.shown) x.cards = x.cards.map(function () { return -1; }); });
      return o;
    },
    priv: function (s, id) { var p = find(s, id); return p && p.cards.length ? { hand: s.hand, cards: p.cards } : null; },
    info: function (s) { return 'Blinds ' + s.sb + '/' + s.bb; },
    view: view
  };

  function clearHand(s) {
    s.board = []; s.winners = []; s.dead = 0; s.toAct = null; s.runout = false;
    s.seats.forEach(function (x) { x.cards = []; x.inHand = false; x.folded = true; x.allIn = false; x.bet = 0; x.total = 0; x.acted = false; x.shown = false; x.act = ''; x.win = 0; x.best = ''; });
  }
  function nextFrom(s, i, pred) {
    var n = s.seats.length;
    for (var k = 1; k <= n; k++) { var x = s.seats[(i + k) % n]; if (pred(x)) return (i + k) % n; }
    return -1;
  }
  function startHand(s, now) {
    s.seats.forEach(function (x) { if (x.bot && x.chips < s.bb) { x.chips = s.buy; x.act = 'Rebuy'; } if (!x.bot && x.chips <= 0) x.sitOut = true; });
    var ok = s.seats.filter(function (x) { return x.chips > 0 && !x.sitOut; });
    if (ok.length < 2) return false;
    clearHand(s);
    s.hand++; s.deck = C.deck(1); s.curBet = 0; s.minRaise = s.bb;
    s.seats.forEach(function (x) { if (x.chips > 0 && !x.sitOut) { x.inHand = true; x.folded = false; } });
    var bi = idx(s, s.button); if (bi < 0) bi = s.seats.length - 1;
    bi = nextFrom(s, bi, function (x) { return x.inHand; });
    s.button = s.seats[bi].id;
    var heads = ok.length === 2;
    var sbi = heads ? bi : nextFrom(s, bi, function (x) { return x.inHand; });
    var bbi = nextFrom(s, sbi, function (x) { return x.inHand; });
    put(s, s.seats[sbi], s.sb); s.seats[sbi].act = 'SB';
    put(s, s.seats[bbi], s.bb); s.seats[bbi].act = 'BB';
    s.curBet = s.bb;
    for (var r = 0; r < 2; r++) s.seats.forEach(function (x) { if (x.inHand) x.cards.push(s.deck.pop()); });
    s.phase = 'preflop';
    var first = nextFrom(s, bbi, canAct);
    s.toAct = null;
    if (first < 0 || (s.seats.filter(canAct).length === 1 && s.seats[first].bet >= s.curBet)) { closeRound(s, now); return true; }
    setTurn(s, s.seats[first], now);
    return true;
  }
  function put(s, x, amt) {
    amt = Math.min(amt, x.chips);
    x.chips -= amt; x.bet += amt; x.total += amt;
    if (x.chips === 0) x.allIn = true;
    return amt;
  }
  function setTurn(s, x, now) {
    s.toAct = x.id;
    s.deadline = s.timed && !x.bot ? now + TURN_MS : 0;
    s.botAt = now + 700 + Math.random() * 1100;
  }
  function doAct(s, p, a, now) {
    var toCall = s.curBet - p.bet;
    if (a.t === 'fold') { p.folded = true; p.act = a.auto ? 'Fold (time)' : 'Fold'; }
    else if (a.t === 'check') { if (toCall > 0) return false; p.act = 'Check'; }
    else if (a.t === 'call') { if (toCall <= 0) { p.act = 'Check'; } else { put(s, p, toCall); p.act = p.allIn ? 'All-in' : 'Call ' + CW.short(toCall); } }
    else if (a.t === 'raise' || a.t === 'allin') {
      var max = p.bet + p.chips, to = a.t === 'allin' ? max : Math.floor(a.to);
      if (!(to > s.curBet)) { if (a.t === 'allin' && max > 0) { put(s, p, p.chips); p.act = 'All-in'; } else return false; }
      else {
        if (to > max) to = max;
        if (to < s.curBet + s.minRaise && to < max) return false;
        var size = to - s.curBet;
        if (size >= s.minRaise) s.minRaise = size;
        s.curBet = to;
        put(s, p, to - p.bet);
        s.seats.forEach(function (x) { if (x !== p && canAct(x)) x.acted = false; });
        p.act = p.allIn ? 'All-in' : (toCall > 0 || s.phase === 'preflop' ? 'Raise ' : 'Bet ') + CW.short(to);
      }
    } else return false;
    p.acted = true;
    progress(s, now, p.id);
    return true;
  }
  function progress(s, now, lastId, skipAct) {
    var L = live(s);
    if (L.length <= 1) {
      /* everyone else folded */
      var w = L[0];
      if (w) { var won = pot(s); w.chips += won; w.win = won; s.winners = [{ id: w.id, amt: won, best: '' }]; }
      s.seats.forEach(function (x) { x.bet = 0; });
      s.phase = 'show'; s.toAct = null; s.deadline = 0; s.nextAt = now + FOLD_WIN_MS; s.runout = false;
      return;
    }
    var need = s.seats.filter(function (x) { return canAct(x) && (!x.acted || x.bet < s.curBet); });
    if (!need.length) { closeRound(s, now); return; }
    var from = lastId != null ? idx(s, lastId) : -1;
    if (from < 0) from = idx(s, s.button);
    var ni = nextFrom(s, from < 0 ? 0 : from, function (x) { return canAct(x) && (!x.acted || x.bet < s.curBet); });
    setTurn(s, s.seats[ni], now);
  }
  function closeRound(s, now) {
    s.seats.forEach(function (x) { x.bet = 0; x.acted = false; });
    s.curBet = 0; s.minRaise = s.bb; s.toAct = null; s.deadline = 0;
    var actors = s.seats.filter(canAct).length;
    if (s.phase === 'river') { showdown(s, now); return; }
    if (actors <= 1) {
      s.runout = true; s.nextAt = now + RUN_MS;
      live(s).forEach(function (x) { x.shown = true; });
      return;
    }
    nextStreet(s, now);
  }
  function nextStreet(s, now) {
    if (s.phase === 'preflop') { s.deck.pop(); s.board.push(s.deck.pop(), s.deck.pop(), s.deck.pop()); s.phase = 'flop'; }
    else if (s.phase === 'flop') { s.deck.pop(); s.board.push(s.deck.pop()); s.phase = 'turn'; }
    else if (s.phase === 'turn') { s.deck.pop(); s.board.push(s.deck.pop()); s.phase = 'river'; }
    else { showdown(s, now); return; }
    s.seats.forEach(function (x) { if (x.inHand && !x.folded && x.act !== 'All-in') x.act = ''; });
    if (s.runout) { s.nextAt = now + RUN_MS; return; }
    var bi = idx(s, s.button);
    var first = nextFrom(s, bi < 0 ? 0 : bi, canAct);
    setTurn(s, s.seats[first], now);
  }
  function showdown(s, now) {
    s.runout = false; s.toAct = null;
    var L = live(s);
    L.forEach(function (x) { var b = C.best(x.cards.concat(s.board)); x.score = b.score; x.bestCards = b.cards; x.best = C.handName(b.score); x.shown = true; });
    /* side pots */
    var levels = [];
    s.seats.forEach(function (x) { if (x.total > 0 && levels.indexOf(x.total) < 0) levels.push(x.total); });
    levels.sort(function (a, b) { return a - b; });
    var prev = 0, pots = [];
    levels.forEach(function (lv) {
      var amt = 0;
      s.seats.forEach(function (x) { amt += Math.min(x.total, lv) - Math.min(x.total, prev); });
      var elig = L.filter(function (x) { return x.total >= lv; });
      if (!elig.length) elig = L.slice().sort(function (a, b) { return b.total - a.total; }).slice(0, 1);
      var last = pots[pots.length - 1];
      if (last && last.elig.map(function (x) { return x.id; }).join() === elig.map(function (x) { return x.id; }).join()) last.amt += amt;
      else pots.push({ amt: amt, elig: elig });
      prev = lv;
    });
    if (s.dead) { if (pots.length) pots[0].amt += s.dead; else pots.push({ amt: s.dead, elig: L }); }
    var bi = idx(s, s.button), won = {};
    pots.forEach(function (pt) {
      var top = Math.max.apply(null, pt.elig.map(function (x) { return x.score; }));
      var ws = pt.elig.filter(function (x) { return x.score === top; });
      /* odd chip goes to the first winner left of the button */
      ws.sort(function (a, b) { return ((idx(s, a.id) - bi + 99) % s.seats.length) - ((idx(s, b.id) - bi + 99) % s.seats.length); });
      var share = Math.floor(pt.amt / ws.length), rest = pt.amt - share * ws.length;
      ws.forEach(function (x, i) { var g = share + (i === 0 ? rest : 0); x.chips += g; won[x.id] = (won[x.id] || 0) + g; });
    });
    s.winners = Object.keys(won).map(function (id) { var x = find(s, id); x.win = won[id]; return { id: id, amt: won[id], best: x.best, cards: x.bestCards }; });
    s.phase = 'show'; s.nextAt = now + SHOW_MS; s.deadline = 0;
  }

  /* ---------- computer players ---------- */
  function botMove(s, p) {
    var toCall = s.curBet - p.bet, P = pot(s), opp = live(s).length - 1;
    var eq = C.equity(p.cards, s.board, opp, s.board.length ? 260 : 180);
    var mood = (p.id.charCodeAt(p.id.length - 1) % 5) / 20; /* each bot is a little different */
    var r = Math.random();
    var raiseTo = function (frac) {
      var to = s.curBet + Math.max(s.minRaise, Math.floor((P + toCall) * frac / s.bb) * s.bb);
      if (to >= p.bet + p.chips * 0.85) return { t: 'allin' };
      return { t: 'raise', to: to };
    };
    if (toCall <= 0) {
      if (eq > 0.62 - mood || r < 0.07 + mood / 3) return raiseTo(eq > 0.8 ? 0.9 : 0.55);
      return { t: 'check' };
    }
    var odds = toCall / (P + toCall);
    if (eq > 0.78 - mood && r < 0.75) return raiseTo(0.8);
    if (eq + 0.04 + mood / 2 >= odds || (toCall <= s.bb && r < 0.6)) {
      if (toCall >= p.chips && eq < 0.5) return { t: 'fold' };
      return { t: 'call' };
    }
    if (r < 0.04) return { t: 'call' };
    return { t: 'fold' };
  }
  E.botNames = BOT_NAMES;

  /* ---------- view ---------- */
  function view(el, ctl) {
    var mode = ctl.mode, state = null, alive = true, revealed = {}, lastHand = -1, lastPhase = '', seen = {}, raiseTo = 0;
    el.innerHTML =
      '<div class="pk felt">' +
      '<div class="ptable" id="ptable"><div class="pmid"><div class="pot" id="pot"></div><div class="board cards" id="pBoard"></div><div class="pmsg" id="pMsg" aria-live="polite"></div></div>' +
      '<div id="pSeats"></div></div>' +
      '</div>' +
      '<div class="tctl pctl">' +
      '<div class="tleft"><span class="phase" id="phase"></span></div>' +
      '<div class="pacts" id="pActs">' +
      '<button class="b alt" id="foldBtn">Fold</button><button class="b alt" id="callBtn">Check</button>' +
      '<div class="raise"><input type="range" id="rSlider" aria-label="Raise amount"><div class="rquick"><button class="ib" data-q=".5">½ pot</button><button class="ib" data-q="1">Pot</button><button class="ib" data-q="all">All-in</button></div></div>' +
      '<button class="b go" id="raiseBtn">Raise</button>' +
      '</div>' +
      '<div class="pwait" id="pWait"></div>' +
      '</div>' +
      '<div class="curtain" id="curtain" hidden><div><p id="curTxt"></p><button class="b" id="curBtn">Show my cards</button></div></div>';
    var $ = CW.$;
    function turnSeat() { return state && state.toAct ? ctl.seatOf(state.toAct) : null; }
    function humans() { return state ? state.seats.filter(function (x) { return !x.bot && ctl.mine(x.id); }) : []; }
    function viewer() {
      /* whose cards and actions this screen shows */
      if (mode !== 'local') return ctl.seatOf(ctl.meId);
      var t = turnSeat(); if (t && !t.bot) return t;
      return null;
    }
    function act(a) { var t = turnSeat(); if (!t || !ctl.mine(t.id) || t.bot) return; CW.sfx.chip(); ctl.act(t.id, a); }
    $('foldBtn').onclick = function () { act({ t: 'fold' }); };
    $('callBtn').onclick = function () { var t = turnSeat(); if (!t) return; act({ t: state.curBet > t.bet ? 'call' : 'check' }); };
    $('raiseBtn').onclick = function () { var t = turnSeat(); if (!t) return; act(raiseTo >= t.bet + t.chips ? { t: 'allin' } : { t: 'raise', to: raiseTo }); };
    $('rSlider').oninput = function () { raiseTo = +this.value; label(); };
    $('pActs').querySelectorAll('[data-q]').forEach(function (b) {
      b.onclick = function () {
        var t = turnSeat(); if (!t) return;
        var q = b.getAttribute('data-q'), max = t.bet + t.chips, P = pot(state), call = state.curBet - t.bet;
        raiseTo = q === 'all' ? max : Math.min(max, Math.max(state.curBet + state.minRaise, state.curBet + Math.floor((P + call) * +q)));
        $('rSlider').value = raiseTo; label();
      };
    });
    function label() {
      var t = turnSeat(); if (!t) return;
      var all = raiseTo >= t.bet + t.chips;
      $('raiseBtn').textContent = all ? 'All-in ' + CW.short(t.bet + t.chips) : (state.curBet > 0 ? 'Raise to ' : 'Bet ') + CW.short(raiseTo);
    }
    $('curBtn').onclick = function () { var t = turnSeat(); if (t) { revealed[state.hand + ':' + t.id] = true; $('curtain').hidden = true; update(state); } };
    function key(e) {
      if (CW.modalOpen() || !state) return;
      if (e.code === 'KeyF') $('foldBtn').click(); else if (e.code === 'KeyC') $('callBtn').click(); else if (e.code === 'KeyR') $('raiseBtn').click();
    }
    document.addEventListener('keydown', key);

    function cardHtml(cards, key, extra) {
      return cards.map(function (c, i) {
        var k = key + ':' + i + ':' + c, fresh = !seen[k]; seen[k] = 1;
        if (fresh && c != null) setTimeout(CW.sfx.card, i * 70);
        return C.html(c, (fresh ? 'deal ' : '') + (extra && extra(c) ? 'glow' : ''));
      }).join('');
    }
    function update(s) {
      state = s; if (!alive) return;
      if (s.hand !== lastHand) { seen = {}; lastHand = s.hand; if (mode === 'local') revealed = {}; }
      var v = viewer(), hs = humans(), multiLocal = mode === 'local' && hs.length > 1;
      /* seat layout: this screen's player at the bottom */
      var n = s.seats.length, anchor = Math.max(0, idx(s, v ? v.id : (hs[0] ? hs[0].id : '')));
      if (multiLocal) anchor = Math.max(0, idx(s, hs[0].id));
      var win = {}; (s.winners || []).forEach(function (w) { win[w.id] = w; });
      var bestSet = {}; (s.winners || []).forEach(function (w) { (w.cards || []).forEach(function (c) { bestSet[c] = 1; }); });
      $('pSeats').innerHTML = s.seats.map(function (x, i) {
        var k = (i - anchor + n) % n, ang = Math.PI / 2 + k * (Math.PI * 2 / Math.max(n, 2));
        var cards;
        if (x.shown) cards = x.cards;
        else if (mode === 'local' && !x.bot) cards = revealed[s.hand + ':' + x.id] && v && v.id === x.id ? x.cards : x.cards.map(function () { return -1; });
        else cards = ctl.cards(x);
        var w = win[x.id];
        return '<div class="pseat k' + k + (s.toAct === x.id ? ' turn' : '') + (x.folded && x.inHand === false && s.phase !== 'wait' ? ' out' : '') + (x.folded ? ' folded' : '') + (w ? ' won' : '') + (ctl.mine(x.id) && !x.bot ? ' mine' : '') + '" data-a="' + ang.toFixed(3) + '">' +
          '<div class="pcards cards">' + (x.cards.length ? cardHtml(cards, x.id, function (c) { return s.phase === 'show' && bestSet[c] && w; }) : '') + '</div>' +
          '<div class="pplate"><i class="av">' + CW.esc(x.name.charAt(0).toUpperCase()) + '</i><span class="nm">' + CW.esc(x.name) + (x.bot ? ' <small>bot</small>' : '') + '</span><b>' + (x.sitOut && !x.inHand ? 'Sitting out' : CW.fmt(x.chips)) + '</b>' +
          (s.button === x.id ? '<span class="btn-d" title="Dealer button">D</span>' : '') + '</div>' +
          '<div class="pact">' + (w ? '<span class="wtag">+' + CW.short(w.amt) + (w.best ? ' · ' + w.best : '') + '</span>' : x.best && s.phase === 'show' ? '<span>' + x.best + '</span>' : x.act ? '<span>' + CW.esc(x.act) + '</span>' : '') + '</div>' +
          (x.bet ? '<div class="pbet">' + CW.stack(x.bet) + '</div>' : '') +
          (s.toAct === x.id && s.deadline ? '<i class="timer"></i>' : '') + '</div>';
      }).join('');
      $('pSeats').querySelectorAll('.pseat').forEach(function (d, i) {
        var a = +d.getAttribute('data-a');
        d.style.left = (50 + Math.cos(a) * 42) + '%'; d.style.top = (50 + Math.sin(a) * 37) + '%';
        d.querySelector('.av').style.background = s.seats[i].color;
        var bet = d.querySelector('.pbet'); if (bet) { bet.style.left = (50 - Math.cos(a) * 70) + '%'; bet.style.top = (50 - Math.sin(a) * 95) + '%'; }
        var tm = d.querySelector('.timer'); if (tm) tm.style.animationDuration = Math.max(0, (s.deadline - ctl.now()) / 1000) + 's';
      });
      $('pBoard').innerHTML = cardHtml(s.board, 'b', function (c) { return s.phase === 'show' && bestSet[c]; }) + '<i class="slot"></i>'.repeat(5 - s.board.length);
      var P = pot(s);
      $('pot').innerHTML = P ? 'Pot <b>' + CW.fmt(P) + '</b>' : '';
      /* message */
      var m = '';
      if (s.phase === 'wait') m = s.seats.filter(function (x) { return x.chips > 0 && !x.sitOut; }).length < 2 ? 'Waiting for players…' : 'Next hand starting…';
      else if (s.phase === 'show') m = (s.winners || []).map(function (w) { var x = ctl.seatOf(w.id); return x ? CW.esc(x.name) + ' wins ' + CW.fmt(w.amt) + (w.best ? ' with ' + w.best.toLowerCase() : '') : ''; }).join(' · ');
      else if (s.runout) m = 'All-in! Running the board…';
      $('pMsg').innerHTML = m;
      /* actions */
      var t = turnSeat(), mine = t && !t.bot && ctl.mine(t.id) && betting(s) && !s.runout;
      var needCurtain = mine && multiLocal && !revealed[s.hand + ':' + t.id];
      $('curtain').hidden = !needCurtain;
      if (needCurtain) $('curTxt').innerHTML = 'Pass the device to <b>' + CW.esc(t.name) + '</b>.<br>Others, look away!';
      $('pActs').hidden = !mine || needCurtain;
      $('pWait').hidden = !!mine && !needCurtain;
      if (mine && !needCurtain) {
        var call = s.curBet - t.bet, max = t.bet + t.chips, minTo = Math.min(max, s.curBet + s.minRaise);
        $('callBtn').textContent = call > 0 ? (call >= t.chips ? 'All-in ' + CW.short(t.chips) : 'Call ' + CW.short(call)) : 'Check';
        $('foldBtn').disabled = false;
        var canRaise = max > s.curBet && s.seats.filter(canAct).length > 1;
        $('rSlider').disabled = !canRaise || minTo >= max; $('raiseBtn').disabled = !canRaise;
        $('pActs').querySelector('.raise').hidden = !canRaise;
        if (actsFor !== s.hand + ':' + s.phase + ':' + t.id + ':' + s.curBet) {
          actsFor = s.hand + ':' + s.phase + ':' + t.id + ':' + s.curBet;
          raiseTo = minTo;
          $('rSlider').min = minTo; $('rSlider').max = max; $('rSlider').step = Math.max(1, Math.min(s.bb, max - minTo)); $('rSlider').value = minTo;
          if (!BN.touch && mode !== 'local') CW.sfx.tick();
        }
        label();
      } else {
        var w = '';
        if (v && v.sitOut && !v.inHand) w = v.chips > 0 ? '' : 'You are out of chips.';
        else if (t && betting(s) && !s.runout) w = 'Waiting for ' + CW.esc(t.name) + '…';
        $('pWait').innerHTML = w + (v && !v.inHand && v.chips <= 0 && mode !== 'local' ? ' <button class="ib" id="rebuyBtn">Add chips</button>' : '');
        var rb = $('rebuyBtn'); if (rb) rb.onclick = topupAsk;
      }
      /* stats and sounds at the end of a hand */
      if (s.phase === 'show' && lastPhase !== 'show') {
        var mineSeats = s.seats.filter(function (x) { return ctl.mine(x.id) && !x.bot && x.total + x.win > 0; });
        if (mineSeats.length) CW.stat('hands', 1);
        var me = v || mineSeats[0];
        if (me && win[me.id]) { CW.sfx.win(); if (mode !== 'local') CW.recordWin(win[me.id].amt - me.total); }
        else if (me && mode !== 'local' && me.total) CW.recordWin(-me.total);
      }
      lastPhase = s.phase;
      phaseText();
    }
    var actsFor = '';
    function topupAsk() {
      var left = ctl.walletLeft();
      if (left <= 0) { CW.walletDialog(); return; }
      var amt = Math.min(left, state.buy);
      CW.modal('<h2>Add chips</h2><p>Bring ' + CW.fmt(amt) + ' chips from your wallet to the table.</p><div class="stack"><button class="b" data-act="add" data-focus>Add ' + CW.fmt(amt) + '</button></div>', function (a) {
        if (a === 'add') { ctl.act(ctl.meId, { t: 'topup', amt: amt }); CW.closeModal(); }
      });
    }
    function phaseText() {
      var s = state; if (!s) return;
      var t = s.phase === 'wait' ? 'Blinds ' + s.sb + '/' + s.bb : s.phase === 'show' ? 'Showdown' : s.phase.charAt(0).toUpperCase() + s.phase.slice(1);
      if (s.deadline && betting(s)) t += ' · ' + Math.max(0, Math.ceil((s.deadline - ctl.now()) / 1000)) + ' s';
      $('phase').textContent = t;
    }
    var pt = setInterval(phaseText, 500);
    var demoT = null;
    if (CW.demo) demoT = setInterval(function () { var t = turnSeat(); if (t && !t.bot && ctl.mine(t.id) && betting(state) && !state.runout) act({ t: state.curBet > t.bet ? 'call' : 'check' }); }, 900);
    return {
      update: update,
      net: function (st) { CW.setSub(ctl.code ? 'Table ' + ctl.code + (st === 'online' ? '' : ' · ' + (st === 'connecting' ? 'connecting…' : 'reconnecting…')) : ''); },
      destroy: function () { alive = false; clearInterval(pt); clearInterval(demoT); document.removeEventListener('keydown', key); }
    };
  }
  CWTable.engines.holdem = E;
})();
