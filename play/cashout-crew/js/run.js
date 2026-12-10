/* Cashout Crew: the daily mission (competitive mode) and races with friends. Play money only.
 * Everyone gets the same mission each day (by UTC date): start with a bankroll, grow it to the goal
 * within a limited number of rounds, then cash out. Missions get harder day by day. */
(function () {
  'use strict';
  var $ = CW.$, esc = CW.esc;
  var R = CW.Run = {};
  var DAY0 = Date.UTC(2026, 11, 10);
  var TITLES = ['Neon Heist', 'Midnight Run', 'Lucky Break', 'High Tide', 'Velvet Rope', 'Golden Hour', 'Last Call', 'Pink Diamond', 'Thunder Night', 'Moonlight Deal', 'Big Splash', 'Rooftop Jackpot', 'Silver Fox', 'Red Velvet', 'Wild Card'];
  var GAME_NAMES = { slots: 'Neon Reels', roulette: 'Roulette', blackjack: 'Blackjack', holdem: "Hold'em" };
  R.GAME_NAMES = GAME_NAMES;

  function seeded(seed) { var x = seed % 2147483647; if (x <= 0) x += 2147483646; return function (n) { x = x * 16807 % 2147483647; return x % n; }; }
  R.dayKey = function (d) { d = d || new Date(); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };
  R.mission = function (d) {
    d = d || new Date();
    var day = Math.max(1, Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - DAY0) / 864e5) + 1);
    var level = Math.min(day, 40), rnd = seeded(day * 7919 + 13);
    var start = 1000;
    var mult = Math.min(5, 1.4 + 0.1 * (level - 1));
    var target = Math.round(start * mult / 50) * 50;
    var rounds = Math.max(12, 36 - Math.floor(level * 0.6));
    var minBet = [10, 20, 25, 50, 50, 100][Math.min(5, Math.floor(level / 6))];
    var games = ['slots', 'roulette', 'blackjack', 'holdem'];
    if (level > 2) {
      for (var i = games.length - 1; i > 0; i--) { var j = rnd(i + 1), t = games[i]; games[i] = games[j]; games[j] = t; }
      games = games.slice(0, 2 + rnd(3));
      games.sort(function (a, b) { return ['slots', 'roulette', 'blackjack', 'holdem'].indexOf(a) - ['slots', 'roulette', 'blackjack', 'holdem'].indexOf(b); });
    }
    return { key: R.dayKey(d), day: day, level: level, title: TITLES[rnd(TITLES.length)], start: start, target: target, rounds: rounds, minBet: minBet, games: games, reward: 1000 + 250 * level };
  };
  R.stars = function (level) { return level <= 3 ? 1 : level <= 8 ? 2 : level <= 15 ? 3 : level <= 25 ? 4 : 5; };
  R.today = function () {
    var h = CW.home, m = R.mission();
    h.runs = h.runs || {};
    var r = h.runs[m.key] || { best: 0, ok: false, tries: 0, rewarded: false };
    return { m: m, r: r };
  };
  R.board = function () {
    var h = CW.home, k = R.dayKey();
    if (!h.board || h.board.key !== k) h.board = { key: k, list: [] };
    return h.board;
  };

  /* ---------- running a mission ---------- */
  R.start = function () {
    var m = R.mission();
    var t = R.today();
    t.r.tries++; CW.home.runs[m.key] = t.r; pruneRuns();
    CW.W = { chips: m.start, stats: {}, table: null, name: CW.home.name, slotBet: Math.max(m.minBet, 50), rlChip: 50, bjChip: 50 };
    CW.run = { m: m, left: m.rounds, ending: false, startAt: Date.now() };
    CW.save(true);
    hud();
    if (CW.Race.room) CW.Race.push('playing');
    R.menu();
  };
  function pruneRuns() {
    var keys = Object.keys(CW.home.runs).sort();
    while (keys.length > 10) delete CW.home.runs[keys.shift()];
  }
  R.round = function () {
    var run = CW.run; if (!run || run.ending) return;
    run.left = Math.max(0, run.left - 1);
    hud();
    if (CW.Race.room) CW.Race.push('playing');
    if (run.left <= 0) { CW.toast('That was your last round!'); setTimeout(function () { R.finish('rounds'); }, 1900); }
    else if (CW.total() < run.m.minBet) { setTimeout(function () { R.finish('bust'); }, 1600); }
    else if (run.left <= 3) CW.toast(run.left === 1 ? 'Last round!' : run.left + ' rounds left');
  };
  R.cashAsk = function () {
    var run = CW.run; if (!run) return;
    var tot = CW.total(), ok = tot >= run.m.target;
    CW.modal('<div class="tag">Cash out</div><h2>' + CW.fmt(tot) + ' chips</h2>' +
      (ok ? '<p>You reached the goal of ' + CW.fmt(run.m.target) + '. Cash out now and lock it in, or keep playing for a bigger score?</p>'
        : '<p>The goal is <b>' + CW.fmt(run.m.target) + '</b>. If you cash out now the mission fails, but your score still counts on the board.</p>') +
      (CW.W.table ? '<p class="tiny">Chips at the table come with you. In poker, chips already in the pot stay there.</p>' : '') +
      '<div class="stack"><button class="b ' + (ok ? 'go' : 'alt') + '" data-act="cash" data-focus>Cash out ' + CW.fmt(tot) + '</button><button class="b ' + (ok ? 'alt' : '') + '" data-act="close">Keep playing</button></div>',
      function (a) { if (a === 'cash') R.finish('cash'); });
  };
  R.finish = function (why) {
    var run = CW.run; if (!run || run.ending) return;
    run.ending = true;
    CW.goHome(); /* leaves any table: its chips go back to the mission bankroll */
    var m = run.m, amt = Math.floor(CW.total()), ok = amt >= m.target && why !== 'bust';
    CW.W = CW.home; CW.run = null;
    var t = R.today(), r = t.r, first = ok && !r.rewarded;
    if (amt > r.best) r.best = amt;
    if (ok) r.ok = true;
    if (first) { r.rewarded = true; CW.home.chips += m.reward; }
    CW.home.runs[m.key] = r;
    var b = R.board(); b.list.push({ n: CW.name(), a: amt, ok: ok, at: Date.now() }); b.list.sort(function (x, y) { return y.a - x.a; }); b.list.length = Math.min(b.list.length, 12);
    CW.stat('missions', 1);
    CW.save(true); hud();
    if (CW.Race.room) CW.Race.push('done', amt, ok);
    CW.goHome();
    if (ok) CW.sfx.big(); else CW.sfx.lose();
    var head = why === 'bust' ? 'Busted!' : ok ? 'Mission complete!' : why === 'rounds' ? 'Out of rounds' : 'Cashed out';
    CW.modal('<div class="tag">Day ' + m.day + ' · ' + esc(m.title) + '</div><h2>' + head + '</h2>' +
      '<div class="bigamt ' + (ok ? 'ok' : 'no') + '">' + CW.fmt(amt) + '</div><p>Goal ' + CW.fmt(m.target) + ' · best today ' + CW.fmt(r.best) + '</p>' +
      (first ? '<div class="reward">+' + CW.fmt(m.reward) + ' bonus chips to your wallet</div>' : '') +
      '<div class="stack"><button class="b" data-act="again" data-focus>' + (ok ? 'Beat your score' : 'Try again') + '</button><button class="b alt" data-act="close">Menu</button></div>' +
      '<p class="tiny">Tomorrow brings a new, harder mission.</p>',
      function (a) { if (a === 'again') R.start(); });
  };

  /* ---------- the mission bar under the top bar ---------- */
  function hud() {
    var el = $('runHud');
    if (!el) { el = document.createElement('div'); el.id = 'runHud'; el.className = 'runhud'; $('view').parentNode.insertBefore(el, $('view')); }
    var run = CW.run;
    el.hidden = !run && !CW.Race.room;
    document.getElementById('app').classList.toggle('running', !!run);
    var html = '';
    if (run) {
      var tot = CW.total(), pct = Math.min(100, tot / run.m.target * 100);
      html += '<div class="rh"><span class="rhd">Day ' + run.m.day + '</span>' +
        '<span class="rhg"><small>Goal</small><b>' + CW.fmt(run.m.target) + '</b></span>' +
        '<div class="rbar"><i id="rbarI"></i></div>' +
        '<span class="rhl"><b>' + run.left + '</b><small>rounds</small></span>' +
        '<button class="b ' + (tot >= run.m.target ? 'go' : 'alt') + ' cash" id="cashBtn">Cash out</button></div>';
    }
    if (CW.Race.room) html += CW.Race.strip();
    el.innerHTML = html;
    if (run) { $('rbarI').style.width = pct + '%'; $('rbarI').classList.toggle('done', tot >= run.m.target); $('cashBtn').onclick = R.cashAsk; }
  }
  R.hud = hud;
  var origRW = CW.renderWallet;
  CW.renderWallet = function () { origRW(); if (CW.run || CW.Race.room) hud(); };

  R.dialog = function () {
    var run = CW.run; if (!run) return;
    CW.modal('<div class="tag">Day ' + run.m.day + ' · ' + esc(run.m.title) + '</div><h2>' + CW.fmt(CW.total()) + ' mission chips</h2>' +
      R.rules(run.m) + '<p class="tiny">Mission chips are separate from your wallet. Your wallet waits for you when the mission is over.</p>' +
      '<div class="stack"><button class="b" data-act="cash" data-focus>Cash out</button></div>', function (a) { if (a === 'cash') R.cashAsk(); });
  };
  R.rules = function (m) {
    return '<ul class="rules2"><li>Start with <b>' + CW.fmt(m.start) + '</b>, cash out with <b>' + CW.fmt(m.target) + '</b> or more</li>' +
      '<li><b>' + m.rounds + '</b> rounds (a spin or a hand)</li><li>Minimum bet <b>' + m.minBet + '</b></li>' +
      '<li>Games: <b>' + m.games.map(function (g) { return GAME_NAMES[g]; }).join(', ') + '</b></li></ul>';
  };

  /* ---------- the mission screen ---------- */
  R.menu = function () {
    var run = CW.run, m = run.m;
    CW.go({
      title: m.title, sub: 'Day ' + m.day, cls: 'lobby mission', back: function () { R.cashAsk(); },
      mount: function (el) {
        el.innerHTML = '<section class="mhead"><div class="stars">' + '★'.repeat(R.stars(m.level)) + '<i>' + '★'.repeat(5 - R.stars(m.level)) + '</i></div>' +
          '<h1>' + esc(m.title) + '</h1>' + R.rules(m) + '</section>' +
          '<section class="games mg">' + m.games.map(function (g) {
            return '<button class="mgame t-' + g + '" data-g="' + g + '">' + CW.art(g) + '<b>' + GAME_NAMES[g] + '</b></button>';
          }).join('') + '</section>' +
          '<p class="legal">Every spin or hand you bet on uses one round. Cash out any time with the button at the top.</p>';
        el.querySelectorAll('[data-g]').forEach(function (b) { b.onclick = function () { CW.playSolo(b.getAttribute('data-g')); }; });
      }
    });
  };
  R.minBet = function () { return CW.run ? CW.run.m.minBet : 0; };

  /* ---------- races with friends (live board over Supabase Realtime, no account needed) ---------- */
  var Race = CW.Race = { room: null, code: '', players: {}, me: null };
  Race.join = function (code) {
    if (Race.room) Race.leave();
    Race.code = code; Race.players = {};
    Race.me = { name: CW.name(), status: 'lobby', chips: 0, left: 0, ok: false, best: 0 };
    Race.room = BNNet.room('cashout', 'R' + code, {
      onMessage: function (ev, d, from) {
        if (!d || d.v !== 1) return;
        if (ev === 'st') {
          var p = Race.players[from];
          Race.players[from] = { name: CW.cleanName(d.name) || 'Friend', status: String(d.status || ''), chips: d.chips | 0, left: d.left | 0, ok: !!d.ok, best: d.best | 0, day: d.day | 0, at: Date.now() };
          if (!p) { CW.toast(Race.players[from].name + ' joined the race'); Race.push(); }
          if (p && p.status !== 'done' && d.status === 'done') CW.toast(Race.players[from].name + ' cashed out ' + CW.fmt(d.chips));
          Race.render();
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
  Race.push = function (status, amt, ok) {
    if (!Race.room) return;
    var me = Race.me;
    me.name = CW.name();
    if (status) me.status = status;
    if (CW.run) { me.chips = Math.floor(CW.total()); me.left = CW.run.left; }
    if (status === 'done') { me.chips = amt; me.ok = ok; me.left = 0; if (amt > me.best) me.best = amt; }
    Race.room.send('st', { v: 1, name: me.name, status: me.status, chips: me.chips, left: me.left, ok: me.ok, best: me.best, day: R.mission().day });
    Race.render();
  };
  Race.leave = function () {
    if (!Race.room) return;
    var r = Race.room; Race.room = null; clearInterval(Race.t);
    r.send('bye', { v: 1 }); setTimeout(function () { r.leave(); }, 200);
    Race.players = {}; hud();
  };
  Race.list = function () {
    var list = Object.keys(Race.players).map(function (k) { return Race.players[k]; });
    if (Race.me) list.push({ name: Race.me.name + ' (you)', status: Race.me.status, chips: Race.me.chips, left: Race.me.left, ok: Race.me.ok, best: Race.me.best, you: true });
    var score = function (p) { return p.status === 'lobby' ? p.best : p.chips; };
    list.sort(function (a, b) { return score(b) - score(a); });
    return list;
  };
  function statusTxt(p) {
    if (p.status === 'playing') return CW.fmt(p.chips) + ' · ' + p.left + ' left';
    if (p.status === 'done') return CW.fmt(p.chips) + (p.ok ? ' ✓' : ' ✗');
    return p.best ? 'best ' + CW.fmt(p.best) : 'ready';
  }
  Race.strip = function () {
    return '<div class="racestrip"><span class="rc">Race ' + esc(Race.code) + '</span>' + Race.list().map(function (p, i) {
      return '<span class="rp' + (p.you ? ' you' : '') + (p.status === 'done' ? ' done' : '') + '"><em>' + (i + 1) + '</em>' + esc(p.name.replace(' (you)', '')) + ' <b>' + statusTxt(p) + '</b></span>';
    }).join('') + '</div>';
  };
  Race.render = function () {
    hud();
    var el = $('raceList'); if (!el) return;
    el.innerHTML = Race.list().map(function (p, i) {
      return '<div class="trow"><span class="tg">' + (i + 1) + '</span><span class="th">' + esc(p.name) + '</span><span class="tn">' + statusTxt(p) + '</span><span></span></div>';
    }).join('') + (Object.keys(Race.players).length ? '' : '<p class="tiny">Waiting for friends… share the code ' + esc(Race.code) + '.</p>');
  };
  window.addEventListener('pagehide', function () { if (Race.room) Race.room.send('bye', { v: 1 }); });
})();
