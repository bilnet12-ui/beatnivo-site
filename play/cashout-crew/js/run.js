/* Cashout Crew: the Crew Run (competitive mode), the ticket shop and races with friends. Play money only.
 * A run is a series of days. Each day: grow the bankroll to the goal within a limited number of rounds,
 * then cash out to earn tickets and go straight on to the next, harder day. Miss the goal and the run is over.
 * Tickets buy permanent upgrades and items for the current run. */
(function () {
  'use strict';
  var $ = CW.$, esc = CW.esc;
  var R = CW.Run = {};
  var TK = function (n) { return '<span class="tk">' + CW.icon('ticket') + (n == null ? '' : n) + '</span>'; };
  R.TK = TK;
  var GAME_NAMES = { slots: 'Neon Reels', roulette: 'Roulette', blackjack: 'Blackjack', holdem: "Hold'em" };
  var ALL = ['slots', 'roulette', 'blackjack', 'holdem'];
  var TITLES = ['Neon Heist', 'Midnight Run', 'Lucky Break', 'High Tide', 'Velvet Rope', 'Golden Hour', 'Last Call', 'Pink Diamond', 'Thunder Night', 'Moonlight Deal', 'Big Splash', 'Rooftop Jackpot', 'Silver Fox', 'Red Velvet', 'Wild Card'];
  R.GAME_NAMES = GAME_NAMES;

  /* ---------- upgrades (kept forever, bought with tickets) and items (for the current run) ---------- */
  var UP = [
    { id: 'luck', name: 'Lucky Charm', icon: 'clover', max: 5, cost: [4, 7, 11, 16, 22], text: function (l) { return '+' + (l * 5) + '% extra on every winning round'; } },
    { id: 'rounds', name: 'Night Shift', icon: 'moon', max: 5, cost: [3, 6, 9, 13, 18], text: function (l) { return '+' + (l * 2) + ' rounds every day'; } },
    { id: 'safety', name: 'Safety Net', icon: 'umbrella', max: 4, cost: [5, 9, 14, 20], text: function (l) { return (l * 8) + '% of every losing round back'; } },
    { id: 'start', name: 'Pocket Money', icon: 'purse', max: 5, cost: [3, 6, 10, 15, 21], text: function (l) { return 'Start every run with ' + CW.fmt(1000 + l * 250); } },
    { id: 'magnet', name: 'Ticket Magnet', icon: 'magnet', max: 3, cost: [6, 12, 20], text: function (l) { return '+' + l + ' ticket' + (l === 1 ? '' : 's') + ' every cash-out'; } }
  ];
  var ITEMS = [
    { id: 'insure', name: 'Insurance', icon: 'shield', cost: 3, text: 'Your next losing round is paid back in full.' },
    { id: 'double', name: 'Double Up', icon: 'star', cost: 4, text: 'Your next winning round pays double profit.' },
    { id: 'time', name: 'Extra Time', icon: 'clock', cost: 2, text: '+5 rounds today.' },
    { id: 'lower', name: 'Sweet Talk', icon: 'chat', cost: 5, text: "Lowers today's goal by 10%." }
  ];
  R.UP = UP; R.ITEMS = ITEMS;
  function home() { var h = CW.home; h.up = h.up || {}; h.tickets = h.tickets | 0; h.board = h.board || []; if (!Array.isArray(h.board)) h.board = []; return h; }
  function lvl(id) { return home().up[id] | 0; }
  R.lvl = lvl;
  R.tickets = function () { return home().tickets; };

  function seeded(seed) { var x = seed % 2147483647; if (x <= 0) x += 2147483646; return function (n) { x = x * 16807 % 2147483647; return x % n; }; }

  /* every day the goal is a step up from the bankroll you bring into it */
  R.dayFor = function (seed, day, bank) {
    var rnd = seeded(seed + day * 7919);
    var growth = Math.min(1, 0.3 + (day - 1) * 0.05);               /* +30% on day 1 … +100% from day 15 */
    var goal = Math.ceil(bank * (1 + growth) / 50) * 50;
    var rounds = Math.max(8, 22 - day) + lvl('rounds') * 2;
    var minBet = Math.max(10, Math.round(bank * Math.min(0.06, 0.01 + day * 0.0025) / 10) * 10);
    var games = ALL.slice();
    if (day > 1) {
      for (var i = games.length - 1; i > 0; i--) { var j = rnd(i + 1), t = games[i]; games[i] = games[j]; games[j] = t; }
      games = games.slice(0, 2 + rnd(3));
      games.sort(function (a, b) { return ALL.indexOf(a) - ALL.indexOf(b); });
    }
    return { day: day, title: TITLES[rnd(TITLES.length)], start: bank, target: goal, rounds: rounds, minBet: minBet, games: games };
  };
  R.stars = function (day) { return day <= 2 ? 1 : day <= 5 ? 2 : day <= 9 ? 3 : day <= 14 ? 4 : 5; };
  R.board = function () { return home().board; };
  R.saved = function () { var s = CW.home.run; return s && s.day && s.m ? s : null; };
  R.best = function () { var b = R.board()[0]; return b ? b.d : 0; };
  function persist() {
    var run = CW.run; if (!run) return;
    CW.home.run = { seed: run.seed, day: run.day, chips: Math.floor(CW.total()), m: run.m, left: run.left, items: run.items, tickets: run.tickets };
    CW.save();
  }

  /* ---------- running ---------- */
  function enter(run, bank) {
    CW.W = { chips: bank, stats: {}, table: null, name: CW.home.name, slotBet: Math.max(run.m.minBet, 50), rlChip: 50, bjChip: 50 };
    CW.run = run; run.ending = false; run.last = bank;
    persist(); hud();
    if (CW.Race.room) CW.Race.push('playing');
    R.menu();
  }
  R.newRun = function () {
    home();
    var seed = 1 + CW.rand(1e9), bank = 1000 + lvl('start') * 250;
    var run = { seed: seed, day: 1, items: {}, tickets: 0, m: R.dayFor(seed, 1, bank) };
    run.left = run.m.rounds;
    CW.stat('runs', 1);
    enter(run, bank);
  };
  R.resume = function () {
    var s = R.saved(); if (!s) return R.newRun();
    enter({ seed: s.seed, day: s.day, items: s.items || {}, tickets: s.tickets | 0, m: s.m, left: s.left }, s.chips);
  };
  /* called after every spin or hand: applies upgrades and items, then counts the round */
  R.round = function () {
    var run = CW.run; if (!run || run.ending) return;
    var now = Math.floor(CW.total()), net = now - run.last, extra = 0, note = '';
    if (net > 0) {
      extra += Math.floor(net * lvl('luck') * 0.05);
      if (run.items.double) { run.items.double--; extra += net; note = 'Double Up! +' + CW.fmt(net); }
      else if (extra) note = 'Lucky Charm +' + CW.fmt(extra);
    } else if (net < 0) {
      if (run.items.insure) { run.items.insure--; extra = -net; note = 'Insurance paid back ' + CW.fmt(-net); }
      else { extra = Math.floor(-net * lvl('safety') * 0.08); if (extra) note = 'Safety Net +' + CW.fmt(extra); }
    }
    if (extra > 0) { CW.W.chips += extra; CW.toast(note); }
    run.last = Math.floor(CW.total());
    run.left = Math.max(0, run.left - 1);
    persist(); hud();
    if (CW.Race.room) CW.Race.push('playing');
    var tot = CW.total();
    if (run.left <= 0) {
      if (tot >= run.m.target) { CW.toast('Goal reached! Cashing out…'); setTimeout(function () { if (CW.run === run) R.dayDone(); }, 1700); }
      else { CW.toast('Out of rounds'); setTimeout(function () { if (CW.run === run) R.gameOver('rounds'); }, 1800); }
    } else if (tot < run.m.minBet) setTimeout(function () { if (CW.run === run) R.gameOver('bust'); }, 1500);
    else if (run.left <= 3) CW.toast(run.left === 1 ? 'Last round!' : run.left + ' rounds left');
  };
  R.cashAsk = function () {
    var run = CW.run; if (!run) return;
    var tot = CW.total();
    if (tot >= run.m.target) { R.dayDone(); return; }
    CW.modal('<div class="tag">Day ' + run.day + '</div><h2>Not there yet</h2><p>You have <b>' + CW.fmt(tot) + '</b> and the goal is <b>' + CW.fmt(run.m.target) + '</b>. Reach the goal to cash out and unlock day ' + (run.day + 1) + '.</p>' +
      '<div class="stack"><button class="b" data-act="close" data-focus>Keep playing</button><button class="b ghost" data-act="end">Give up the run</button></div>',
      function (a) { if (a === 'end') R.gameOver('quit'); });
  };
  /* leave any table first, so its chips come back into the bankroll */
  function settle(run) { run.ending = true; CW.goHome(); run.ending = false; return Math.floor(CW.total()); }
  function ticketsFor(run, bank) {
    var over = (bank - run.m.target) / run.m.target;
    return 2 + Math.min(5, Math.floor(over * 10)) + Math.min(4, Math.floor(run.left / 3)) + Math.floor(run.day / 3) + lvl('magnet');
  }
  R.dayDone = function () {
    var run = CW.run; if (!run || run.ending) return;
    var bank = settle(run), t = ticketsFor(run, bank), h = home(), done = run.day;
    h.tickets += t; run.tickets += t;
    CW.sfx.big();
    var next = R.dayFor(run.seed, done + 1, bank);
    run.day = done + 1; run.m = next; run.left = next.rounds; run.last = bank;
    CW.W.chips = bank;
    persist(); hud();
    if (CW.Race.room) { CW.Race.push('playing'); CW.Race.room.send('day', { v: 2, day: done, chips: bank }); }
    R.menu();
    CW.modal('<div class="tag">Day ' + done + ' complete</div><h2>Cashed out ' + CW.fmt(bank) + '!</h2>' +
      '<div class="tix">+' + t + CW.icon('ticket') + '</div><p class="tiny">You have ' + h.tickets + ' tickets to spend in the shop.</p>' +
      '<div class="nextday"><small>Next up · Day ' + run.day + ' · ' + esc(next.title) + '</small><b>Goal ' + CW.fmt(next.target) + '</b><span>' + next.rounds + ' rounds · min bet ' + next.minBet + ' · ' + next.games.map(function (g) { return GAME_NAMES[g]; }).join(', ') + '</span></div>' +
      '<div class="stack"><button class="b go" data-act="shop" data-focus>' + CW.icon('cart') + 'Shop</button><button class="b" data-act="close">Start day ' + run.day + '</button></div>',
      function (a) { if (a === 'shop') R.shop(); });
  };
  R.gameOver = function (why) {
    var run = CW.run; if (!run || run.ending) return;
    var bank = settle(run);
    run.ending = true;
    CW.W = CW.home; CW.run = null; CW.home.run = null;
    var days = run.day - 1, rec = days > 0 && days > R.best();
    var b = R.board(); b.push({ n: CW.name(), d: days, a: bank, at: Date.now() });
    b.sort(function (x, y) { return y.d - x.d || y.a - x.a; }); if (b.length > 10) b.length = 10;
    CW.stat('runDays', days);
    CW.save(true); hud();
    if (CW.Race.room) CW.Race.push('done', bank, days);
    CW.goHome();
    if (rec) CW.sfx.big(); else CW.sfx.lose();
    var head = why === 'bust' ? 'Busted!' : why === 'rounds' ? 'Out of rounds' : 'Run over';
    CW.modal('<div class="tag">Crew Run · day ' + run.day + '</div><h2>' + head + '</h2>' +
      '<div class="bigamt ' + (days ? 'ok' : 'no') + '">' + days + ' day' + (days === 1 ? '' : 's') + ' cleared</div>' +
      '<p>You earned <b>' + run.tickets + ' tickets</b> this run' + (rec ? ' and set a <b>new personal best</b>!' : '.') + ' Spend them on upgrades and go again.</p>' +
      '<div class="stack"><button class="b go" data-act="shop" data-focus>' + CW.icon('cart') + 'Shop ' + TK(home().tickets) + '</button><button class="b" data-act="again">New run</button><button class="b alt" data-act="close">Menu</button></div>',
      function (a) { if (a === 'again') R.newRun(); if (a === 'shop') R.shop(); });
  };

  /* ---------- shop ---------- */
  function dots(l, max) { return '<span class="dots">' + '●'.repeat(l) + '<i>' + '●'.repeat(max - l) + '</i></span>'; }
  R.shop = function () {
    var h = home(), run = CW.run, keep = CW.modalOpen() && $('pn').classList.contains('shop') ? $('pn').scrollTop : 0;
    var ups = UP.map(function (u) {
      var l = lvl(u.id), maxed = l >= u.max, c = maxed ? 0 : u.cost[l];
      return '<div class="shopi"><span class="si">' + CW.icon(u.icon) + '</span><div class="st"><b>' + u.name + ' ' + dots(l, u.max) + '</b><span>' + (maxed ? u.text(l) + ' (max)' : u.text(l + 1)) + '</span></div>' +
        '<button class="ib sbuy" data-act="up" data-id="' + u.id + '"' + (maxed || h.tickets < c ? ' disabled' : '') + '>' + (maxed ? 'Max' : TK(c)) + '</button></div>';
    }).join('');
    var items = run ? ITEMS.map(function (it) {
      var have = run.items[it.id] | 0;
      return '<div class="shopi"><span class="si">' + CW.icon(it.icon) + '</span><div class="st"><b>' + it.name + (have ? ' <em class="have">×' + have + '</em>' : '') + '</b><span>' + it.text + '</span></div>' +
        '<button class="ib sbuy" data-act="item" data-id="' + it.id + '"' + (h.tickets < it.cost ? ' disabled' : '') + '>' + TK(it.cost) + '</button></div>';
    }).join('') : '';
    CW.modal('<div class="tag">Ticket shop</div><h2 class="tickh">' + TK(h.tickets) + '</h2><p class="tiny">You earn tickets every time you cash out a day. More over the goal and rounds to spare give more.</p>' +
      '<div class="lbl">Upgrades · yours to keep</div><div class="shopl">' + ups + '</div>' +
      (run ? '<div class="lbl">Items · for this run</div><div class="shopl">' + items + '</div>' : '<p class="tiny">Items (insurance, double up and more) are sold during a run.</p>') +
      '<div class="stack"><button class="b" data-act="close" data-focus>' + (run ? 'Play day ' + run.day : 'Done') + '</button></div>',
      function (a, b) {
        var id = b.getAttribute('data-id');
        if (a === 'up') {
          var u = UP.filter(function (x) { return x.id === id; })[0], l = lvl(id);
          if (!u || l >= u.max || h.tickets < u.cost[l]) return;
          h.tickets -= u.cost[l]; h.up[id] = l + 1;
          if (id === 'rounds' && CW.run) { CW.run.left += 2; CW.run.m.rounds += 2; }
          CW.sfx.win(); CW.toast(u.name + ' level ' + (l + 1) + '!');
          if (CW.run) persist(); else CW.save(true);
          hud(); R.shop(); if (R.menuRefresh) R.menuRefresh();
        }
        if (a === 'item' && CW.run) {
          var it = ITEMS.filter(function (x) { return x.id === id; })[0];
          if (!it || h.tickets < it.cost) return;
          h.tickets -= it.cost;
          if (id === 'time') CW.run.left += 5;
          else if (id === 'lower') CW.run.m.target = Math.max(CW.run.m.minBet, Math.ceil(CW.run.m.target * 0.9 / 50) * 50);
          else CW.run.items[id] = (CW.run.items[id] | 0) + 1;
          CW.sfx.chip(); CW.toast(it.name + ' bought');
          persist(); hud(); R.shop(); if (R.menuRefresh) R.menuRefresh();
        }
      }, { cls: 'shop' });
    $('pn').scrollTop = keep;
  };

  /* ---------- the run bar under the top bar ---------- */
  function hud() {
    var el = $('runHud');
    if (!el) { el = document.createElement('div'); el.id = 'runHud'; el.className = 'runhud'; $('view').parentNode.insertBefore(el, $('view')); }
    var run = CW.run;
    el.hidden = !run && !CW.Race.room;
    document.getElementById('app').classList.toggle('running', !!run);
    var html = '', tot = 0;
    if (run) {
      tot = CW.total();
      var it = run.items;
      var badges = (it.insure ? '<span class="itb" title="Insurance">' + CW.icon('shield') + (it.insure > 1 ? it.insure : '') + '</span>' : '') + (it.double ? '<span class="itb" title="Double Up">' + CW.icon('star') + (it.double > 1 ? it.double : '') + '</span>' : '');
      html += '<div class="rh"><span class="rhd">Day ' + run.day + '</span>' +
        '<span class="rhg"><small>Goal</small><b>' + CW.fmt(run.m.target) + '</b></span>' +
        '<div class="rbar"><i id="rbarI"></i></div>' + badges +
        '<span class="rhl"><b>' + run.left + '</b><small>rounds</small></span>' +
        '<button class="b ' + (tot >= run.m.target ? 'go' : 'alt') + ' cash" id="cashBtn">Cash out</button></div>';
    }
    if (CW.Race.room) html += CW.Race.strip();
    el.innerHTML = html;
    if (run) { $('rbarI').style.width = Math.min(100, tot / run.m.target * 100) + '%'; $('rbarI').classList.toggle('done', tot >= run.m.target); $('cashBtn').onclick = R.cashAsk; }
  }
  R.hud = hud;
  var origRW = CW.renderWallet;
  CW.renderWallet = function () { origRW(); if (CW.run || CW.Race.room) hud(); };

  R.dialog = function () {
    var run = CW.run; if (!run) return;
    CW.modal('<div class="tag">Day ' + run.day + ' · ' + esc(run.m.title) + '</div><h2>' + CW.fmt(CW.total()) + ' run chips</h2>' +
      R.rules(run.m, run) + '<p class="tiny">Run chips are separate from your wallet, which waits for you outside the run.</p>' +
      '<div class="stack"><button class="b" data-act="cash" data-focus>Cash out</button><button class="b alt" data-act="shop">' + CW.icon('cart') + 'Shop ' + TK(home().tickets) + '</button></div>',
      function (a) { if (a === 'cash') R.cashAsk(); if (a === 'shop') R.shop(); });
  };
  R.rules = function (m, run) {
    return '<ul class="rules2"><li>Reach <b>' + CW.fmt(m.target) + '</b>, then cash out to go to day ' + (m.day + 1) + '</li>' +
      '<li><b>' + (run ? run.left : m.rounds) + '</b> rounds left (a spin or a hand)</li><li>Minimum bet <b>' + m.minBet + '</b></li>' +
      '<li>Open today: <b>' + m.games.map(function (g) { return GAME_NAMES[g]; }).join(', ') + '</b></li></ul>';
  };

  /* ---------- the run screen ---------- */
  R.menu = function () {
    var run = CW.run;
    var draw = function (el) {
      var m = run.m, st = R.stars(run.day), it = run.items;
      var owned = ITEMS.filter(function (x) { return it[x.id]; }).map(function (x) { return x.name + (it[x.id] > 1 ? ' ×' + it[x.id] : ''); });
      el.innerHTML = '<section class="mhead"><div class="stars">' + '★'.repeat(st) + '<i>' + '★'.repeat(5 - st) + '</i></div>' +
        '<div class="mday">Day ' + run.day + '</div><h1>' + esc(m.title) + '</h1>' + R.rules(m, run) +
        (owned.length ? '<p class="tiny">Ready: ' + owned.join(' · ') + '</p>' : '') +
        '<div class="mrow"><button class="b alt" id="shopBtn">' + CW.icon('cart') + 'Shop ' + TK(home().tickets) + '</button></div></section>' +
        '<section class="games mg">' + m.games.map(function (g) {
          return '<button class="mgame t-' + g + '" data-g="' + g + '">' + CW.art(g) + '<b>' + GAME_NAMES[g] + '</b></button>';
        }).join('') + '</section>' +
        '<p class="legal">Every spin or hand you bet on uses one round. Reach the goal, then hit Cash out at the top to go straight to the next day.</p>';
      el.querySelectorAll('[data-g]').forEach(function (b) { b.onclick = function () { CW.playSolo(b.getAttribute('data-g')); }; });
      $('shopBtn').onclick = R.shop;
    };
    CW.go({
      title: 'Crew Run', sub: 'Day ' + run.day, cls: 'lobby mission', back: function () { R.pauseAsk(); },
      mount: function (el) { draw(el); R.menuRefresh = function () { if (el.isConnected && CW.run === run) draw(el); }; },
      unmount: function () { R.menuRefresh = null; }
    });
  };
  R.pauseAsk = function () {
    CW.modal('<h2>Take a break?</h2><p>Your run is saved on this device. Continue it from the menu whenever you like.</p>' +
      '<div class="stack"><button class="b" data-act="pause" data-focus>Save and go to the menu</button><button class="b alt" data-act="close">Keep playing</button><button class="b ghost" data-act="end">Give up the run</button></div>',
      function (a) { if (a === 'pause') R.pause(); if (a === 'end') R.gameOver('quit'); });
  };
  R.pause = function () {
    var run = CW.run; if (!run) return;
    settle(run); persist();
    CW.W = CW.home; CW.run = null; CW.save(true); hud();
    if (CW.Race.room) CW.Race.push('lobby');
    CW.goHome();
  };
  R.minBet = function () { return CW.run ? CW.run.m.minBet : 0; };

  /* ---------- races with friends (live board over Supabase Realtime, no account needed) ---------- */
  var Race = CW.Race = { room: null, code: '', players: {}, me: null };
  Race.join = function (code) {
    if (Race.room) Race.leave();
    Race.code = code; Race.players = {};
    Race.me = { name: CW.name(), status: 'lobby', chips: 0, day: 0, left: 0, best: 0 };
    Race.room = BNNet.room('cashout', 'R' + code, {
      onMessage: function (ev, d, from) {
        if (!d || d.v !== 2) return;
        if (ev === 'st') {
          var p = Race.players[from];
          Race.players[from] = { name: CW.cleanName(d.name) || 'Friend', status: String(d.status || ''), chips: d.chips | 0, day: d.day | 0, left: d.left | 0, best: d.best | 0, at: Date.now() };
          if (!p) { CW.toast(Race.players[from].name + ' joined the race'); Race.push(); }
          if (p && p.status !== 'done' && d.status === 'done') CW.toast(Race.players[from].name + '’s run ended: ' + (d.best | 0) + ' days');
          Race.render();
        } else if (ev === 'day') {
          var q = Race.players[from]; if (q) CW.toast(q.name + ' cleared day ' + (d.day | 0) + '!');
        } else if (ev === 'bye') { delete Race.players[from]; Race.render(); }
      },
      onStatus: function (s) { if (s === 'online') Race.push(); }
    });
    Race.t = setInterval(function () {
      Race.push();
      var now = Date.now(); Object.keys(Race.players).forEach(function (k) { if (now - Race.players[k].at > 15000) delete Race.players[k]; });
      Race.render();
    }, 3000);
    hud();
  };
  Race.push = function (status, amt, days) {
    if (!Race.room) return;
    var me = Race.me;
    me.name = CW.name();
    if (status) me.status = status;
    if (CW.run) { me.chips = Math.floor(CW.total()); me.left = CW.run.left; me.day = CW.run.day; }
    if (status === 'done') { me.chips = amt; me.left = 0; if (days > me.best) me.best = days; }
    Race.room.send('st', { v: 2, name: me.name, status: me.status, chips: me.chips, day: me.day, left: me.left, best: me.best });
    Race.render();
  };
  Race.leave = function () {
    if (!Race.room) return;
    var r = Race.room; Race.room = null; clearInterval(Race.t);
    r.send('bye', { v: 2 }); setTimeout(function () { r.leave(); }, 200);
    Race.players = {}; hud();
  };
  Race.list = function () {
    var list = Object.keys(Race.players).map(function (k) { return Race.players[k]; });
    if (Race.me) list.push({ name: Race.me.name, status: Race.me.status, chips: Race.me.chips, day: Race.me.day, left: Race.me.left, best: Race.me.best, you: true });
    var score = function (p) { return p.status === 'playing' ? p.day * 1e9 + p.chips : (p.best + 1) * 1e9; };
    list.sort(function (a, b) { return score(b) - score(a); });
    return list;
  };
  function statusTxt(p) {
    if (p.status === 'playing') return 'Day ' + p.day + ' · ' + CW.fmt(p.chips);
    if (p.status === 'done') return 'out · ' + p.best + (p.best === 1 ? ' day' : ' days');
    return p.best ? 'best ' + p.best + (p.best === 1 ? ' day' : ' days') : 'ready';
  }
  Race.strip = function () {
    return '<div class="racestrip"><span class="rc">Race ' + esc(Race.code) + '</span>' + Race.list().map(function (p, i) {
      return '<span class="rp' + (p.you ? ' you' : '') + (p.status === 'done' ? ' done' : '') + '"><em>' + (i + 1) + '</em>' + esc(p.name) + ' <b>' + statusTxt(p) + '</b></span>';
    }).join('') + '</div>';
  };
  Race.render = function () {
    hud();
    var el = $('raceList'); if (!el) return;
    el.innerHTML = Race.list().map(function (p, i) {
      return '<div class="trow"><span class="tg">' + (i + 1) + '</span><span class="th">' + esc(p.name) + (p.you ? ' (you)' : '') + '</span><span class="tn">' + statusTxt(p) + '</span><span></span></div>';
    }).join('') + (Object.keys(Race.players).length ? '' : '<p class="tiny">Waiting for friends… share the code ' + esc(Race.code) + '.</p>');
  };
  window.addEventListener('pagehide', function () { if (Race.room) Race.room.send('bye', { v: 2 }); });
})();
