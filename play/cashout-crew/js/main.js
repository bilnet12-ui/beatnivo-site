/* Cashout Crew: lobby and game flows. Play money only. */
(function () {
  'use strict';
  var $ = CW.$, esc = CW.esc;
  var GAMES = [
    { id: 'slots', name: 'Neon Reels', tag: 'Slot machine · 10 lines · free spins', solo: 'Play', friends: false, art: art('slots') },
    { id: 'roulette', name: 'Roulette', tag: 'Single zero · up to 8 players', solo: 'Play', friends: true, art: art('roulette') },
    { id: 'blackjack', name: 'Blackjack', tag: 'Beat the dealer · up to 5 players', solo: 'Play', friends: true, art: art('blackjack') },
    { id: 'holdem', name: "Hold'em Night", tag: 'No-limit poker · 2–6 players', solo: 'Play vs bots', friends: true, art: art('holdem') }
  ];
  function art(id) {
    var C = window.CWCards;
    if (id === 'slots') return '<div class="art a-slots"><span>7</span><span>7</span><span>7</span></div>';
    if (id === 'roulette') return '<div class="art a-roul"><i></i></div>';
    if (id === 'blackjack') return '<div class="art a-cards">' + C.html(48) + C.html(41) + '</div>';
    return '<div class="art a-cards">' + C.html(50) + C.html(49) + '</div>';
  }
  var browse = null, tableList = [];

  /* ---------- lobby: one page with the three ways to play ---------- */
  function home() {
    if (CW.run) { CW.Run.menu(); return; }
    CW.go({
      title: 'Cashout Crew', sub: '', cls: 'lobby',
      mount: function (el) {
        el.innerHTML =
          '<header class="sign"><div class="signchip" aria-hidden="true">' + CW.chipSvg('#ff5b45') + '</div>' +
          '<div><h1>Cashout<br><span>Crew</span></h1><p class="strap">A play-money casino for you and your friends. <b>No real money, ever.</b></p></div></header>' +
          '<nav class="jump" aria-label="Ways to play"><a href="#runP"><em>1</em>Crew Run<small>survive day after day</small></a><a href="#freeP"><em>2</em>Free play<small>four games, your wallet</small></a><a href="#crewP"><em>3</em>With friends<small>tables and races</small></a></nav>' +
          '<div class="lgrid" id="runP"></div>' +
          '<h2 class="shelf" id="freeP"><span>Free play</span><small>Plays with your wallet. A free spin every day.</small></h2>' +
          '<div class="freerow"><button class="dailycard" id="dailyCard"></button></div>' +
          '<section class="games">' + GAMES.map(function (g) {
            return '<article class="gtile t-' + g.id + '">' + g.art + '<div class="gtx"><h3>' + esc(g.name) + '</h3><p>' + esc(g.tag) + '</p></div>' +
              '<div class="gbtns"><button class="b" data-solo="' + g.id + '">' + CW.icon('play') + esc(g.solo) + '</button>' +
              (g.friends ? '<button class="b alt" data-friends="' + g.id + '">' + CW.icon('users') + 'With friends</button>' : '') + '</div></article>';
          }).join('') + '</section>' +
          '<h2 class="shelf" id="crewP"><span>With friends</span><small>Nobody needs an account.</small></h2>' +
          '<section class="crew">' +
          '<div class="panel"><h3>' + CW.icon('trophy') + 'Race a Crew Run</h3><p>Everyone plays their own run on their own phone. A live board shows who is on the highest day.</p>' +
          '<button class="b go" id="raceBtn">' + (CW.Race.room ? 'Back to race ' + esc(CW.Race.code) : 'Start or join a race') + '</button></div>' +
          '<div class="panel"><h3>' + CW.icon('globe') + 'Join a table</h3><p>Got a four-letter code from a friend? Type it here.</p>' +
          '<div class="joinrow"><input class="inp code" id="codeIn" maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Table code"><button class="b" id="joinBtn">Join</button></div>' +
          '<div class="err" id="joinErr"></div><div class="tables" id="tables"></div></div>' +
          '<div class="panel"><h3>' + CW.icon('users') + 'Same screen</h3><p>Pass one phone or laptop around. Pick a game above and tap <b>With friends</b>, then <b>Same screen</b>.</p></div>' +
          '</section>' +
          '<footer class="legal"><p><b>Just for fun.</b> Cashout Crew uses play money. You can not buy chips, win real money or prizes. Real-money gambling is only for adults (18+) and can become a problem; if it worries you, talk to someone you trust or a gambling help line in your country.</p></footer>';
        missionTab($('runP'));
        renderDaily();
        el.querySelectorAll('[data-solo]').forEach(function (b) { b.onclick = function () { solo(b.getAttribute('data-solo')); }; });
        el.querySelectorAll('[data-friends]').forEach(function (b) { b.onclick = function () { friends(b.getAttribute('data-friends')); }; });
        el.querySelectorAll('.jump a').forEach(function (a) { a.onclick = function (e) { e.preventDefault(); var t = $(a.getAttribute('href').slice(1)); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
        $('dailyCard').onclick = function () { CW.dailyDialog(); };
        $('joinBtn').onclick = function () { joinCode($('codeIn').value); };
        $('codeIn').onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); joinCode(this.value); } };
        $('raceBtn').onclick = raceMenu;
        if (window.BNNet && BNNet.available && !CW.demo) {
          $('tables').innerHTML = '<button class="lnk find" id="findBtn">or find an open table</button>';
          $('findBtn').onclick = findTables;
        } else $('tables').innerHTML = '<p class="tiny">Online tables are not available in this browser.</p>';
        if (CW.pendingNote) { CW.toast(CW.pendingNote); CW.pendingNote = null; }
      },
      unmount: function () { if (browse) { browse.stop(); browse = null; } tableList = []; }
    });
  }
  function missionTab(el) {
    var R = CW.Run, saved = R.saved(), board = R.board(), tk = R.tickets();
    var ups = R.UP.filter(function (u) { return R.lvl(u.id); });
    var m = saved ? saved.m : null;
    el.innerHTML =
      '<section class="runcard"><div class="rtop"><span class="tag">Crew Run</span>' + (saved ? '<span class="pill">Day ' + saved.day + ' in progress</span>' : (R.best() ? '<span class="pill">Best: ' + R.best() + (R.best() === 1 ? ' day' : ' days') + '</span>' : '')) + '</div>' +
      (saved
        ? '<h2>' + esc(m.title) + '</h2><div class="goalrow"><div><small>Bankroll</small><b>' + CW.fmt(saved.chips) + '</b></div><span class="arrow" aria-hidden="true">→</span><div class="g"><small>Goal</small><b>' + CW.fmt(m.target) + '</b></div><div><small>Rounds</small><b>' + saved.left + '</b></div></div>'
        : '<h2>How long can you last?</h2>' +
          '<ol class="steps"><li><b>Hit the goal</b><span>Grow your chips before the rounds run out.</span></li><li><b>Cash out</b><span>Go straight to the next, harder day.</span></li><li><b>Spend tickets</b><span>Every cash-out pays tickets for upgrades.</span></li></ol>') +
      '<div class="rbtns"><button class="b go big" id="startRun">' + CW.icon('play') + (saved ? 'Continue day ' + saved.day : 'Start a run') + '</button>' +
      '<button class="b alt" id="shopBtn">' + CW.icon('cart') + 'Shop ' + R.TK(tk) + '</button></div>' +
      (saved ? '<p class="mstat"><button class="lnk" id="newRun">Give up this run and start over</button></p>' : '') +
      (ups.length ? '<div class="owned">' + ups.map(function (u) { return '<span title="' + esc(u.name) + '">' + CW.icon(u.icon) + u.name + ' <b>' + R.lvl(u.id) + '</b></span>'; }).join('') + '</div>' : '') +
      '</section>' +
      '<aside class="panel board"><h3>' + CW.icon('trophy') + 'Best runs here</h3>' +
      (board.length ? '<ol class="lb">' + board.slice(0, 6).map(function (x) { return '<li><span>' + esc(x.n) + '</span><b class="' + (x.d ? 'ok' : '') + '">' + x.d + (x.d === 1 ? ' day' : ' days') + '</b></li>'; }).join('') + '</ol>'
        : '<p class="tiny">Nobody has played a run on this device yet. Take turns and the longest run goes on top.</p>') +
      '<p class="tiny">Run chips are separate from your wallet.</p></aside>';
    $('startRun').onclick = function () { askName(saved ? CW.Run.resume : CW.Run.newRun); };
    $('shopBtn').onclick = function () { CW.Run.shop(); };
    if (saved) $('newRun').onclick = function () {
      CW.modal('<h2>Give up this run?</h2><p>Your day ' + saved.day + ' run ends and goes on the board. Tickets and upgrades stay.</p><div class="stack"><button class="b" data-act="new" data-focus>Start a new run</button><button class="b alt" data-act="close">Keep it</button></div>',
        function (a) { if (a === 'new') { CW.Run.resume(); CW.Run.gameOver('quit'); } });
    };
  }
  function askName(next) {
    if (BN.account || CW.home.name) { next(); return; }
    CW.modal('<h2>What is your name?</h2><p>It is shown on the scoreboard and to friends in a race.</p><input class="inp" id="nameIn" maxlength="16" autocomplete="nickname" placeholder="Name">' +
      '<div class="stack"><button class="b" data-act="go" data-focus>Continue</button></div>', function (a) {
      if (a !== 'go') return; var n = CW.cleanName($('nameIn').value); if (!n) { $('nameIn').focus(); return; }
      CW.home.name = n; CW.save(true); CW.closeModal(); next();
    });
  }
  function raceMenu() {
    if (CW.Race.room) { raceScreen(); return; }
    if (!(window.BNNet && BNNet.available)) { CW.toast('Races need a connection'); return; }
    CW.modal('<div class="tag">Race your friends</div><h2>Who lasts the most days?</h2>' +
      '<p>Everyone plays their own run on their own phone or computer, and the live scoreboard shows who is on the highest day.</p>' + nameField() +
      '<div class="stack"><button class="b" data-act="create" data-focus>' + CW.icon('plus') + 'Start a race</button></div>' +
      '<div class="lbl">Join a friend\'s race</div><div class="joinrow"><input class="inp code" id="raceCode" maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Race code"><button class="b alt" data-act="join">Join</button></div><div class="err" id="raceErr"></div>',
      function (a) {
        if (a === 'create') { readName(); CW.Race.join(BNNet.code(4)); raceScreen(); }
        if (a === 'join') {
          var c = BNNet.cleanCode($('raceCode').value).slice(0, 4);
          if (!/^[A-Z0-9]{4}$/.test(c)) { $('raceErr').textContent = 'Type the four-letter code from your friend.'; return; }
          readName(); CW.Race.join(c); raceScreen();
        }
      });
  }
  function raceScreen() {
    CW.go({
      title: 'Race ' + CW.Race.code, sub: 'Crew Run', cls: 'lobby', back: home,
      mount: function (el) {
        el.innerHTML = '<section class="mcard race"><div class="tag">Share this code with your crew</div><div class="bigcode">' + esc(CW.Race.code) + '</div>' +
          '<p class="tiny">Friends open Cashout Crew on Beatnivo, tap Start or join a race and type the code.</p>' +
          '<h3>Scoreboard</h3><div class="tables" id="raceList"></div>' +
          '<div class="mbtns"><button class="b go" id="raceGo">Start my run</button><button class="b ghost" id="raceLeave">Leave race</button></div></section>';
        $('raceGo').onclick = function () { askName(CW.Run.saved() ? CW.Run.resume : CW.Run.newRun); };
        $('raceLeave').onclick = function () { CW.Race.leave(); home(); };
        CW.Race.render();
      }
    });
  }
  CW.goHome = function () { home(); };
  CW.art = function (id) { return art(id); };
  CW.playSolo = function (id) { solo(id); };
  function findTables() {
    if (browse) return;
    $('tables').innerHTML = '<p class="tiny">Looking for open tables…</p>';
    browse = CWTable.browse(function (list, status) {
      if (list) { tableList = list; renderTables(); }
      else if (status === 'error' || status === 'offline') { if ($('tables') && !tableList.length) $('tables').innerHTML = '<p class="tiny">Can not reach the table service right now. You can still join with a code.</p>'; }
    });
    setTimeout(function () { if (browse && !tableList.length && $('tables')) $('tables').innerHTML = '<p class="tiny">No open tables right now. Start one with “With friends” → Online, or ask a friend for their code.</p>'; }, 6000);
  }
  CW.renderDailyHook = function () { renderDaily(); };
  function renderDaily() {
    var d = $('dailyCard'); if (!d) return;
    var ready = CW.dailyReady();
    d.className = 'dailycard' + (ready ? ' ready' : '');
    d.innerHTML = CW.icon('gift') + '<span><b>' + (ready ? 'Your free daily spin is ready' : 'Daily spin done') + '</b><small>' + (ready ? 'Spin the wheel for up to 10,000 free chips' : 'Come back tomorrow. No streaks, nothing to lose.') + '</small></span>';
  }
  var origRender = CW.renderWallet;
  CW.renderWallet = function () { origRender(); renderDaily(); };
  function renderTables() {
    var t = $('tables'); if (!t) return;
    if (!tableList.length) { t.innerHTML = '<p class="tiny">No open tables right now. Start one with “With friends” → Online, or ask a friend for their code.</p>'; return; }
    t.innerHTML = tableList.map(function (x) {
      var g = GAMES.filter(function (y) { return y.id === x.game; })[0];
      return '<div class="trow"><span class="tg">' + esc(g ? g.name : x.game) + '</span><span class="th">' + esc(x.host) + '’s table' + (x.info ? ' · ' + esc(x.info) : '') + '</span><span class="tn">' + x.n + '/' + x.max + '</span>' +
        '<button class="ib" data-join="' + x.code + '"' + (x.n >= x.max ? ' disabled' : '') + '>Join</button></div>';
    }).join('');
    t.querySelectorAll('[data-join]').forEach(function (b) { b.onclick = function () { var x = tableList.filter(function (y) { return y.code === b.getAttribute('data-join'); })[0]; joinCode(x.code, x.game); }; });
  }

  /* ---------- solo ---------- */
  function needChips(min) {
    if (CW.W.chips >= min) return true;
    if (CW.run) { CW.Run.gameOver('bust'); return false; }
    CW.walletDialog();
    return false;
  }
  function solo(id) {
    if (id === 'slots') {
      var inst = null;
      CW.go({ title: 'Neon Reels', back: home, cls: 'game', mount: function (el) { inst = CWSlots.open(el); }, unmount: function () { if (inst) inst.destroy(); } });
      return;
    }
    if (id === 'holdem') { holdemSolo(); return; }
    if (!needChips(CW.run ? CW.run.m.minBet : 10)) return;
    openTable(id, { mode: 'solo', buy: CW.W.chips, name: CW.name() });
  }
  function holdemSolo() {
    if (CW.run) {
      var bbR = Math.max(20, CW.run.m.minBet), buyR = CW.W.chips, pl = [{ id: 'p0', name: CW.name(), chips: buyR }], nm = CW.shuffle(CWTable.engines.holdem.botNames.slice());
      for (var k = 0; k < 3; k++) pl.push({ id: 'b' + (k + 1), name: nm[k], chips: CW.run.m.start, bot: true });
      openTable('holdem', { mode: 'solo', buy: buyR, name: CW.name(), cfg: { bb: bbR, buy: CW.run.m.start }, players: pl });
      return;
    }
    var bots = CW.W.pkBots || 3, bb = CW.W.pkBB || 20;
    var draw = function () {
      var buy = Math.min(CW.W.chips, bb * 100);
      CW.modal('<div class="tag">Hold\'em Night</div><h2>Play against the computer</h2>' +
        '<div class="lbl">Computer players</div><div class="seg">' + [1, 2, 3, 4, 5].map(function (n) { return '<button data-act="bots" data-v="' + n + '" aria-pressed="' + (n === bots) + '">' + n + '</button>'; }).join('') + '</div>' +
        '<div class="lbl">Blinds</div><div class="seg">' + [20, 100, 500].map(function (v) { return '<button data-act="bb" data-v="' + v + '" aria-pressed="' + (v === bb) + '">' + (v / 2) + '/' + v + '</button>'; }).join('') + '</div>' +
        '<p>You bring <b>' + CW.fmt(buy) + '</b> chips to the table' + (buy < bb * 100 ? ' (all you have)' : '') + '. Whatever you have left comes back to your wallet when you leave.</p>' +
        '<div class="stack"><button class="b" data-act="go" data-focus' + (buy < bb ? ' disabled' : '') + '>Sit down</button></div>' +
        (buy < bb ? '<p class="err">You need at least ' + bb + ' chips. Try lower blinds or spin the daily wheel.</p>' : ''),
        function (a, b) {
          if (a === 'bots') { bots = +b.getAttribute('data-v'); CW.W.pkBots = bots; draw(); }
          if (a === 'bb') { bb = +b.getAttribute('data-v'); CW.W.pkBB = bb; draw(); }
          if (a === 'go') {
            var players = [{ id: 'p0', name: CW.name(), chips: buy }];
            var names = CW.shuffle(CWTable.engines.holdem.botNames.slice());
            for (var i = 0; i < bots; i++) players.push({ id: 'b' + (i + 1), name: names[i], chips: bb * 100, bot: true });
            openTable('holdem', { mode: 'solo', buy: buy, name: CW.name(), cfg: { bb: bb, buy: bb * 100 }, players: players });
          }
        });
    };
    draw();
  }

  /* ---------- with friends ---------- */
  function friends(id) {
    var g = GAMES.filter(function (x) { return x.id === id; })[0];
    CW.modal('<div class="tag">' + esc(g.name) + '</div><h2>Play with friends</h2>' +
      '<div class="stack">' +
      '<button class="b" data-act="local" data-focus>' + CW.icon('users') + 'Same screen<span class="sub">Take turns on this device</span></button>' +
      '<button class="b alt" data-act="online"' + (window.BNNet && BNNet.available ? '' : ' disabled') + '>' + CW.icon('globe') + 'Online table<span class="sub">Friends join with a code</span></button>' +
      '</div><p class="tiny">To join a friend’s table, type their code on the start page.</p>',
      function (a) { if (a === 'local') localSetup(id); if (a === 'online') onlineSetup(id); });
  }
  function localSetup(id) {
    var g = GAMES.filter(function (x) { return x.id === id; })[0];
    var max = id === 'holdem' ? 6 : id === 'blackjack' ? 5 : 6;
    var names = (CW.W.localNames || [CW.name(), 'Player 2']).slice(0, max), stack = CW.W.localStack || 5000, bots = 0;
    var draw = function () {
      CW.modal('<div class="tag">' + esc(g.name) + ' · same screen</div><h2>Who is playing?</h2>' +
        '<div class="names">' + names.map(function (n, i) {
          return '<div class="nrow"><input class="inp" data-i="' + i + '" maxlength="16" value="' + esc(n) + '" aria-label="Player ' + (i + 1) + ' name">' + (names.length > 2 ? '<button class="ib" data-act="del" data-i="' + i + '" aria-label="Remove">' + CW.icon('x') + '</button>' : '') + '</div>';
        }).join('') + '</div>' +
        (names.length + bots < max ? '<button class="b ghost" data-act="add">' + CW.icon('plus') + 'Add player</button>' : '') +
        (id === 'holdem' ? '<div class="lbl">Computer players</div><div class="seg">' + [0, 1, 2, 3].map(function (n) { return '<button data-act="bots" data-v="' + n + '" aria-pressed="' + (n === bots) + '"' + (names.length + n > max ? ' disabled' : '') + '>' + n + '</button>'; }).join('') + '</div>' : '') +
        '<div class="lbl">Everyone starts with</div><div class="seg">' + [1000, 5000, 25000].map(function (v) { return '<button data-act="stack" data-v="' + v + '" aria-pressed="' + (v === stack) + '">' + CW.fmt(v) + '</button>'; }).join('') + '</div>' +
        '<p class="tiny">Party chips: everyone gets the same stack for this game, and your wallet is not touched. Whoever ends with the most chips wins.</p>' +
        '<div class="stack"><button class="b" data-act="go">Start</button></div>',
        function (a, b) {
          read();
          if (a === 'add' && names.length + bots < max) { names.push('Player ' + (names.length + 1)); draw(); }
          if (a === 'del') { names.splice(+b.getAttribute('data-i'), 1); draw(); }
          if (a === 'stack') { stack = +b.getAttribute('data-v'); draw(); }
          if (a === 'bots') { bots = +b.getAttribute('data-v'); draw(); }
          if (a === 'go') {
            names = names.map(function (n, i) { return CW.cleanName(n) || 'Player ' + (i + 1); });
            CW.W.localNames = names; CW.W.localStack = stack; CW.save();
            var players = names.map(function (n, i) { return { id: 'p' + i, name: n, chips: stack }; });
            var bn = CW.shuffle(CWTable.engines.holdem.botNames.slice());
            for (var i = 0; i < bots; i++) players.push({ id: 'b' + (i + 1), name: bn[i], chips: stack, bot: true });
            var bb = Math.max(20, Math.round(stack / 100 / 10) * 10);
            openTable(id, { mode: 'local', name: names[0], players: players, cfg: { bb: bb, buy: stack } });
          }
        });
    };
    function read() { document.querySelectorAll('.names input').forEach(function (x) { names[+x.getAttribute('data-i')] = x.value; }); }
    draw();
  }
  function nameField() {
    return BN.account ? '<p class="tiny">Playing as <b>' + esc(BN.account.name) + '</b></p>' :
      '<div class="lbl">Your name</div><input class="inp" id="nameIn" maxlength="16" autocomplete="nickname" value="' + esc(CW.W.name || '') + '" placeholder="Name">';
  }
  function readName() {
    var el = $('nameIn');
    if (el) { var n = CW.cleanName(el.value); if (n) { CW.W.name = n; CW.save(); } }
    return CW.name() === 'Player' ? 'Player ' + (100 + CW.rand(900)) : CW.name();
  }
  function buyField(def) {
    var w = CW.W.chips;
    return '<div class="lbl">Chips to bring</div><div class="buy"><input type="range" id="buyIn" min="' + Math.min(100, w) + '" max="' + w + '" step="' + (w > 5000 ? 100 : 10) + '" value="' + Math.min(w, def) + '"><b id="buyV">' + CW.fmt(Math.min(w, def)) + '</b></div>' +
      '<p class="tiny">From your wallet of ' + CW.fmt(w) + '. What you have left comes back when you leave.</p>';
  }
  function wireBuy() { var r = $('buyIn'); if (r) r.oninput = function () { $('buyV').textContent = CW.fmt(+r.value); }; }
  function onlineSetup(id) {
    if (!needChips(100)) return;
    var g = GAMES.filter(function (x) { return x.id === id; })[0];
    var pub = CW.W.pubTables !== false, bb = 20;
    var draw = function () {
      CW.modal('<div class="tag">' + esc(g.name) + ' · online</div><h2>Open a table</h2>' + nameField() +
        (id === 'holdem' ? '<div class="lbl">Blinds</div><div class="seg">' + [20, 100, 500].map(function (v) { return '<button data-act="bb" data-v="' + v + '" aria-pressed="' + (v === bb) + '">' + (v / 2) + '/' + v + '</button>'; }).join('') + '</div>' : '') +
        buyField(id === 'holdem' ? bb * 100 : 5000) +
        '<div class="lbl">Who can join</div><div class="seg"><button data-act="pub" data-v="1" aria-pressed="' + pub + '">' + CW.icon('globe') + 'Anyone</button><button data-act="pub" data-v="0" aria-pressed="' + !pub + '">' + CW.icon('lock') + 'Only with code</button></div>' +
        '<div class="stack"><button class="b" data-act="go" data-focus>Open table</button></div>',
        function (a, b) {
          if (a === 'pub') { pub = b.getAttribute('data-v') === '1'; CW.W.pubTables = pub; keep(); draw(); }
          if (a === 'bb') { bb = +b.getAttribute('data-v'); keep(); draw(); }
          if (a === 'go') {
            var name = readName(), buy = +$('buyIn').value, code = CWTable.newCode();
            openTable(id, { mode: 'host', code: code, public: pub, name: name, buy: buy, cfg: { bb: bb, buy: bb * 100 } });
            setTimeout(function () { invite(code); }, 300);
          }
        });
      wireBuy();
    };
    var keepName = '';
    function keep() { var el = $('nameIn'); if (el) { keepName = el.value; CW.W.name = CW.cleanName(keepName) || CW.W.name; } }
    draw();
  }
  function invite(code) {
    CW.modal('<div class="tag">Your table is open</div><h2>Invite your friends</h2><div class="bigcode" id="bigcode">' + esc(code) + '</div>' +
      '<p>Friends open <b>Cashout Crew</b> on Beatnivo, type this code under “Gamble with your friends” and bring their own play chips.</p>' +
      '<div class="stack"><button class="b" data-act="copy" data-focus>' + CW.icon('copy') + 'Copy code</button><button class="b alt" data-act="close">Go to the table</button></div>',
      function (a) {
        if (a === 'copy') {
          var txt = 'Join my table on Cashout Crew (play money) at Beatnivo Games. Code: ' + code;
          if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { CW.toast('Copied'); }, function () { CW.toast('Code: ' + code); });
          else CW.toast('Code: ' + code);
        }
      });
  }
  CW.invite = invite;
  function joinCode(raw, game) {
    var code = BNNet.cleanCode(raw).slice(0, 4);
    if (!/^[A-Z0-9]{4}$/.test(code)) { if ($('joinErr')) $('joinErr').textContent = 'Type the four-letter code from your friend.'; return; }
    if (!needChips(100)) return;
    CW.modal('<div class="tag">Join table ' + esc(code) + '</div><h2>Sit down</h2>' + nameField() + buyField(5000) +
      '<div class="stack"><button class="b" data-act="go" data-focus>Join</button></div>',
      function (a) {
        if (a !== 'go') return;
        var name = readName(), buy = +$('buyIn').value;
        openTable(game || null, { mode: 'client', code: code, name: name, buy: buy });
      });
    wireBuy();
  }

  /* ---------- table screen ---------- */
  function openTable(id, opts) {
    var ctl = null, left = false;
    var titles = { roulette: 'Roulette', blackjack: 'Blackjack', holdem: "Hold'em Night" };
    CW.go({
      title: id ? titles[id] : 'Table ' + opts.code, back: confirmLeave, cls: 'game table-' + (id || 'remote'),
      mount: function (el) {
        opts.onLeave = function (why, quiet) {
          left = true;
          home();
          if (why && !quiet) CW.modal('<h2>Table closed</h2><p>' + esc(why) + '</p><p class="tiny">Your chips are back in your wallet.</p><div class="stack"><button class="b" data-act="close" data-focus>OK</button></div>');
          else if (why) CW.toast(why);
        };
        if (opts.mode === 'client' && !id) {
          /* we learn the game from the first state message */
          el.innerHTML = '<div class="joining"><div class="spin"></div><p>Joining table ' + esc(opts.code) + '…</p></div>';
          remoteJoin(el, opts, function (c) { ctl = c; });
          return;
        }
        opts.el = el;
        ctl = CWTable.start(CWTable.engines[id], opts);
        if (opts.mode === 'host' || opts.mode === 'client') CW.setSub('Table ' + opts.code);
      },
      unmount: function () { if (ctl && !left) { left = true; ctl.leave(); } if (ctl && ctl.destroy) ctl.destroy(); showInvite(null); }
    });
    if (opts.mode === 'host' || opts.mode === 'client') showInvite(opts.code);
    function confirmLeave() {
      if (opts.mode === 'solo' && (id !== 'holdem' || CW.run)) { home(); return; }
      CW.modal('<h2>Leave the table?</h2><p>' + (opts.mode === 'local' ? 'The party chips are only for this game.' : 'Your chips at the table go back to your wallet.' + (id === 'holdem' ? ' Chips already in the pot stay there.' : '')) + '</p>' +
        '<div class="stack"><button class="b" data-act="leave" data-focus>Leave</button><button class="b alt" data-act="close">Stay</button></div>',
        function (a) { if (a === 'leave') home(); });
    }
  }
  /* join without knowing the game: listen for the first state, then start the right view */
  function remoteJoin(el, opts, setCtl) {
    var probe = BNNet.room('cashout', opts.code, {
      onMessage: function (ev, d) {
        if (ev !== 'state' || !d || !d.s || !CWTable.engines[d.s.game] || done) return;
        done = true; clearTimeout(to);
        setTimeout(function () { probe.leave(); }, 100);
        var titles = { roulette: 'Roulette', blackjack: 'Blackjack', holdem: "Hold'em Night" };
        $('ttl').textContent = titles[d.s.game];
        el.className = 'game table-' + d.s.game;
        el.innerHTML = '';
        opts.el = el;
        setCtl(CWTable.start(CWTable.engines[d.s.game], opts));
        CW.setSub('Table ' + opts.code);
      }
    });
    var done = false;
    var to = setTimeout(function () {
      if (done) return; done = true; probe.leave();
      home();
      CW.modal('<h2>Table not found</h2><p>No table with code <b>' + esc(opts.code) + '</b> answered. Check the code and that your friend is still at the table.</p><div class="stack"><button class="b" data-act="close" data-focus>OK</button></div>');
    }, 9000);
  }
  function showInvite(code) {
    var b = $('inviteBtn');
    if (!b) {
      b = document.createElement('button'); b.className = 'ib invite'; b.id = 'inviteBtn';
      b.innerHTML = CW.icon('users') + '<span class="t">Invite</span>';
      $('giftBtn').parentNode.insertBefore(b, $('giftBtn'));
    }
    b.hidden = !code;
    b.onclick = function () { if (code) invite(code); };
  }

  /* ---------- start ---------- */
  BN.ready(boot);
  if (!BN.embedded) setTimeout(boot, 0);
  var booted = false;
  function boot() {
    if (booted) return; booted = true;
    CW.loadWallet();
    CW.mountShell();
    if (CW.demo) {
      var which = BN.params.get('demo') || 'roulette';
      if (which === 'home') home();
      else if (which === 'slots') solo('slots');
      else if (which === 'holdem') {
        CW.W.chips = Math.max(CW.W.chips, 5000);
        openTable('holdem', { mode: 'solo', buy: 2000, name: 'You', cfg: { bb: 20, buy: 2000 }, players: [{ id: 'p0', name: 'You', chips: 2000 }, { id: 'b1', name: 'Rio', chips: 2000, bot: true }, { id: 'b2', name: 'Juno', chips: 2000, bot: true }, { id: 'b3', name: 'Kip', chips: 2000, bot: true }] });
      } else { CW.W.chips = Math.max(CW.W.chips, 5000); openTable(which, { mode: 'solo', buy: CW.W.chips, name: 'You' }); }
    } else home();
    BN.loaded();
    if (CW.dailyReady() && !CW.demo && innerHeight >= 420) setTimeout(function () { if (!CW.modalOpen()) CW.dailyDialog(); }, 700);
  }
})();
