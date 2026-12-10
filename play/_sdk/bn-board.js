/*
 * Beatnivo Boards (MIT): shared shell for two-player, turn-based board games.
 * Modes: against the computer, two players on the same screen, and online rooms (needs bn-net.js).
 *
 * A game calls BNBoard.start(spec). The spec is pure rules plus a view:
 *   id, title, tagline, art (svg string), help (html string, trusted, written by us)
 *   sides: [{ name, color }, { name, color }]     side 0 moves first
 *   init() -> state                                plain JSON, deterministic
 *   turn(state) -> 0 | 1
 *   moves(state) -> [move]                         legal moves for the side to move (JSON values)
 *   play(state, move) -> new state                 never mutates the old state
 *   result(state) -> null | { winner: 0 | 1 | -1, text }
 *   score(state, side) -> number | null            optional, shown on the player cards
 *   ai(state, level) -> move                       level 0 easy, 1 medium, 2 hard
 *   view(el, shell) -> { render(state, info), size(px) }
 *       info = { canMove, mySide, flip, last, over }. The view calls shell.move(m) for a human move.
 *   sound(state, move, next)                       optional
 */
(function () {
  'use strict';
  var PROTO = 1;
  var BN = window.BN;
  var $ = function (id) { return document.getElementById(id); };
  var ICON = {
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    flag: '<path d="M4 22V4M4 4h12l-2 4 2 4H4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/>',
    cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>',
    two: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M3 20c0-3 2.2-5 5-5s5 2 5 5M11 20c0-3 2.2-5 5-5s5 2 5 5"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    flip: '<path d="M7 4v16M7 4 3 8M7 4l4 4M17 20V4M17 20l-4-4M17 20l4-4"/>'
  };
  function svg(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[name] + '</svg>'; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function cleanName(s) { return String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16); }

  function start(G) {
    var params = BN.params;
    var demo = params.get('autoplay') === '1';
    var saved = BN.load('boards', {}) || {};
    var S = {
      mode: null, level: saved.level == null ? 1 : saved.level, aiSide: 1, sides: ['me', 'me'],
      states: [G.init()], moves: [], over: null, flip: false, names: ['', ''], tally: [0, 0], round: 0,
      busy: false, aiTimer: 0, mySide: 0
    };
    var NET = null; // online session
    var view;

    /* ---------- DOM ---------- */
    document.body.innerHTML =
      '<div class="bb" id="bb">' +
      '<header class="bb-top">' +
      '<button class="ib" id="menuBtn" aria-label="Menu">' + svg('menu') + '<span class="t">Menu</span></button>' +
      '<div class="bb-title">' + esc(G.title) + '<small id="modeTxt"></small></div>' +
      '<span class="bb-net" id="net" hidden></span>' +
      '<button class="ib" id="flipBtn" aria-label="Turn the board" hidden>' + svg('flip') + '</button>' +
      '<button class="ib" id="undoBtn" aria-label="Undo">' + svg('undo') + '<span class="t">Undo</span></button>' +
      '<button class="ib" id="resignBtn" aria-label="Resign" hidden>' + svg('flag') + '<span class="t">Resign</span></button>' +
      '<button class="ib" id="helpBtn" aria-label="How to play">' + svg('help') + '</button>' +
      '</header>' +
      '<div class="bb-players">' + card(0) + card(1) + '</div>' +
      '<main class="bb-stage" id="stage"><div class="bb-banner" id="banner" hidden></div><div class="bb-board" id="board"></div></main>' +
      '<div class="bb-msg" id="msg" role="status" aria-live="polite"></div>' +
      '</div>' +
      '<div class="ov" id="ov" hidden><div class="pn" id="pn" role="dialog" aria-modal="true"></div></div>';
    function card(i) {
      return '<div class="pc p' + i + '" id="pc' + i + '"><span class="chip" id="chip' + i + '"></span>' +
        '<span class="nm"><span id="nm' + i + '"></span><small id="sd' + i + '">' + esc(G.sides[i].name) + '</small></span><span class="sc" id="sc' + i + '"></span></div>';
    }
    $('chip0').style.background = G.sides[0].color; $('chip1').style.background = G.sides[1].color;
    view = G.view($('board'), { move: humanMove, sound: sfx });

    function fit() {
      var st = $('stage');
      var w = st.clientWidth - 20, h = st.clientHeight - 20;
      var px = Math.max(160, Math.floor(Math.min(w, h)));
      $('board').style.width = px + 'px'; $('board').style.height = px + 'px';
      if (view.size) view.size(px);
    }
    window.addEventListener('resize', fit);

    /* ---------- sound ---------- */
    function sfx(kind) {
      var a = BN.audio;
      if (kind === 'move') { a.tone(520, 0.07, 'triangle', 0.35); a.tone(780, 0.05, 'sine', 0.15); }
      else if (kind === 'capture') { a.tone(300, 0.1, 'square', 0.22, 180); a.noise(0.06, 0.15); }
      else if (kind === 'flip') { a.tone(880, 0.05, 'sine', 0.2, 1320); }
      else if (kind === 'drop') { a.tone(240, 0.12, 'triangle', 0.4, 120); }
      else if (kind === 'check') { a.tone(990, 0.08, 'square', 0.18); setTimeout(function () { a.tone(990, 0.08, 'square', 0.15); }, 110); }
      else if (kind === 'win') { [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { a.tone(f, 0.18, 'triangle', 0.35); }, i * 110); }); }
      else if (kind === 'lose') { [392, 330, 262].forEach(function (f, i) { setTimeout(function () { a.tone(f, 0.22, 'triangle', 0.3); }, i * 150); }); }
      else if (kind === 'draw') { a.tone(440, 0.2, 'triangle', 0.3); setTimeout(function () { a.tone(440, 0.2, 'triangle', 0.3); }, 220); }
      else if (kind === 'join') { a.tone(660, 0.1, 'sine', 0.3); setTimeout(function () { a.tone(990, 0.14, 'sine', 0.3); }, 100); }
    }

    /* ---------- game flow ---------- */
    function cur() { return S.states[S.states.length - 1]; }
    function newGame(mode, opts) {
      opts = opts || {};
      clearTimeout(S.aiTimer);
      S.mode = mode; S.states = [G.init()]; S.moves = []; S.over = null;
      if (mode === 'ai') {
        S.aiSide = opts.aiSide; S.sides = [S.aiSide === 0 ? 'ai' : 'me', S.aiSide === 1 ? 'ai' : 'me'];
        var lv = ['Easy', 'Medium', 'Hard'][S.level];
        S.names = S.aiSide === 0 ? ['Computer · ' + lv, 'You'] : ['You', 'Computer · ' + lv];
        S.flip = S.aiSide === 0; S.mySide = 1 - S.aiSide;
      } else if (mode === 'local') {
        S.sides = ['me', 'me']; S.names = ['Player 1', 'Player 2']; S.flip = false; S.mySide = 0;
      } else if (mode === 'online') {
        S.mySide = opts.mySide; S.sides = [opts.mySide === 0 ? 'me' : 'remote', opts.mySide === 1 ? 'me' : 'remote'];
        S.names = opts.mySide === 0 ? [NET.myName, NET.oppName] : [NET.oppName, NET.myName];
        S.flip = opts.mySide === 1;
      } else if (mode === 'demo') {
        S.sides = ['ai', 'ai']; S.names = ['Computer', 'Computer']; S.flip = false; S.level = 1;
      }
      if (opts.moves) opts.moves.forEach(function (m) { S.states.push(G.play(cur(), m)); S.moves.push(m); });
      S.over = G.result(cur());
      $('modeTxt').textContent = { ai: 'vs computer', local: 'same screen', online: 'online', demo: '' }[mode];
      $('undoBtn').hidden = mode === 'online' || mode === 'demo';
      $('resignBtn').hidden = mode !== 'online';
      $('flipBtn').hidden = mode !== 'local' || !G.canFlip;
      $('net').hidden = mode !== 'online';
      hideOv(); fit(); update();
      BN.gameplayStart();
      scheduleAI();
    }
    function humanMove(m) {
      if (S.over || S.busy) return false;
      var t = G.turn(cur());
      if (S.sides[t] !== 'me') return false;
      var ok = G.moves(cur()).some(function (x) { return same(x, m); });
      if (!ok) return false;
      commit(m);
      if (S.mode === 'online') NET.send('move', { seq: S.moves.length - 1, m: m, round: NET.round });
      return true;
    }
    function commit(m) {
      var prev = cur(), next = G.play(prev, m);
      S.states.push(next); S.moves.push(m);
      if (G.sound) G.sound(prev, m, next, sfx); else sfx('move');
      S.over = G.result(next);
      update();
      if (S.over) finish(); else scheduleAI();
    }
    function scheduleAI() {
      clearTimeout(S.aiTimer);
      if (S.over) return;
      var t = G.turn(cur());
      if (S.sides[t] !== 'ai') return;
      S.busy = true; update();
      var st = cur(), at = Date.now();
      S.aiTimer = setTimeout(function () {
        var m = G.ai(st, S.level);
        var wait = Math.max(0, (demo ? 250 : 450) - (Date.now() - at));
        S.aiTimer = setTimeout(function () {
          S.busy = false;
          if (cur() !== st || S.over) return;
          commit(m);
        }, wait);
      }, 60);
    }
    function undo() {
      if (S.mode !== 'local' && S.mode !== 'ai') return;
      clearTimeout(S.aiTimer); S.busy = false;
      var n = 1;
      if (S.mode === 'ai') {
        // go back to the last position where it was the human's turn
        n = 0;
        do { n++; } while (S.states.length - n > 1 && S.sides[G.turn(S.states[S.states.length - 1 - n])] !== 'me');
      }
      if (!n || S.states.length - n < 1) return;
      S.states.length -= n; S.moves.length -= n; S.over = null;
      update(); scheduleAI();
    }
    function finish() {
      var r = S.over, w = r.winner;
      BN.gameplayStop();
      if (w >= 0) S.tally[w]++;
      update();
      var mine = S.mode === 'ai' || S.mode === 'online';
      if (mine) {
        if (w === S.mySide) { sfx('win'); BN.happyTime(); } else if (w < 0) sfx('draw'); else sfx('lose');
      } else sfx(w < 0 ? 'draw' : 'win');
      if (S.mode === 'ai' && w === S.mySide) {
        var wins = (BN.load('boards', {}) || {}).wins || 0;
        saveCfg({ wins: wins + 1 });
        BN.score(wins + 1, 'Wins vs computer', true);
      }
      setTimeout(function () { if (S.over === r) showEnd(); }, demo ? 1200 : 900);
      if (demo) setTimeout(function () { if (S.over === r) newGame('demo'); }, 2600);
    }
    function saveCfg(o) {
      var c = BN.load('boards', {}) || {};
      for (var k in o) c[k] = o[k];
      BN.save('boards', c);
    }

    function who(side) { return S.names[side] || G.sides[side].name; }
    function update() {
      var st = cur(), t = G.turn(st);
      for (var i = 0; i < 2; i++) {
        $('nm' + i).textContent = who(i);
        var sc = G.score ? G.score(st, i) : null;
        $('sc' + i).textContent = sc == null ? (S.tally[0] + S.tally[1] ? S.tally[i] : '') : sc;
        $('pc' + i).classList.toggle('turn', !S.over && t === i);
      }
      var msg;
      if (S.over) msg = S.over.winner < 0 ? '<b>Draw.</b> ' + esc(S.over.text || '') : '<b>' + (S.mode !== 'local' && S.mode !== 'demo' && S.over.winner === S.mySide ? 'You win.' : esc(who(S.over.winner)) + ' wins.') + '</b> ' + esc(S.over.text || '');
      else if (S.sides[t] === 'ai') msg = esc(who(t)) + ' is thinking…';
      else if (S.sides[t] === 'remote') msg = 'Waiting for <b>' + esc(who(t)) + '</b>…';
      else if (S.mode === 'local') msg = '<b>' + esc(G.sides[t].name) + '</b> to move' + (G.status && G.status(st) ? ' · ' + esc(G.status(st)) : '');
      else msg = '<b>Your move</b> (' + esc(G.sides[t].name) + ')' + (G.status && G.status(st) ? ' · ' + esc(G.status(st)) : '');
      $('msg').innerHTML = msg;
      $('undoBtn').disabled = S.states.length < 2 || (S.mode === 'ai' && S.busy);
      var flip = S.flip;
      view.render(st, {
        canMove: !S.over && !S.busy && S.sides[t] === 'me', mySide: S.mode === 'local' ? t : S.mySide, flip: flip,
        last: S.moves[S.moves.length - 1], prev: S.states[S.states.length - 2], over: S.over, demo: demo
      });
    }

    /* ---------- overlays ---------- */
    var ovStack = [];
    function showOv(html, onBack) {
      $('pn').innerHTML = html; $('ov').hidden = false;
      var first = $('pn').querySelector('[data-focus]') || $('pn').querySelector('button');
      if (first) BN.focus(first);
      ovStack.onBack = onBack || null;
    }
    function hideOv() { $('ov').hidden = true; }
    $('ov').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (b && !b.disabled) act(b.getAttribute('data-act'), b);
    });
    $('ov').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.id === 'codeIn') { e.preventDefault(); act('join'); }
      if (e.key === 'Escape' && S.mode) { e.preventDefault(); act('close'); }
    });

    function lobby() {
      var cont = S.mode && S.mode !== 'demo' && !S.over && S.moves.length > 0;
      showOv(
        '<div class="art">' + (G.art || '') + '</div>' +
        '<div class="tag">' + esc(G.tagline || 'Board game') + '</div><h1>' + esc(G.title) + '</h1>' +
        '<div class="stack">' +
        (cont ? '<button class="b" data-act="close" data-focus>' + svg('back') + 'Continue game</button>' : '') +
        '<button class="b' + (cont ? ' alt' : '') + '" data-act="ai"' + (cont ? '' : ' data-focus') + '>' + svg('cpu') + 'Play vs computer</button>' +
        '<button class="b alt" data-act="local">' + svg('two') + '2 players · same screen</button>' +
        '<button class="b alt" data-act="online"' + (window.BNNet ? '' : ' disabled') + '>' + svg('globe') + 'Play online with a friend</button>' +
        '</div>' +
        '<p class="tiny">' + (G.footer ? esc(G.footer) : 'Online play needs no account. Share a room code or use Quick match.') + '</p>');
    }
    function aiMenu() {
      var sideBtns = '<button data-act="side" data-v="0" aria-pressed="' + (S.aiSide === 1) + '">' + esc(G.sides[0].name) + '</button>' +
        '<button data-act="side" data-v="1" aria-pressed="' + (S.aiSide === 0) + '">' + esc(G.sides[1].name) + '</button>';
      showOv('<h2>Play vs computer</h2>' +
        '<div class="lbl">Difficulty</div><div class="seg">' +
        ['Easy', 'Medium', 'Hard'].map(function (n, i) { return '<button data-act="level" data-v="' + i + '" aria-pressed="' + (S.level === i) + '">' + n + '</button>'; }).join('') + '</div>' +
        '<div class="lbl">You play</div><div class="seg">' + sideBtns + '</div>' +
        '<div class="stack"><button class="b" data-act="go-ai" data-focus>Start game</button><button class="b ghost" data-act="lobby">Back</button></div>');
    }
    function myName() {
      var acc = BN.account && BN.account.name;
      return cleanName(acc || saved.name || '') || ('Player ' + (1000 + Math.floor(Math.random() * 9000)));
    }
    function onlineMenu(err) {
      showOv('<h2>Play online</h2><p>Play with a friend on another phone or computer.</p>' +
        '<div class="lbl">Your name</div><input class="inp" id="nameIn" maxlength="16" autocomplete="nickname" value="' + esc(myName()) + '">' +
        '<div class="stack">' +
        '<button class="b" data-act="quick" data-focus>' + svg('bolt') + 'Quick match</button>' +
        '<button class="b alt" data-act="create">' + svg('plus') + 'Create a private room</button>' +
        '</div>' +
        '<div class="lbl">Join a friend</div><div class="joinrow"><input class="inp code" id="codeIn" maxlength="4" placeholder="CODE" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Room code"><button class="b alt" data-act="join">Join</button></div>' +
        '<div class="err" id="err">' + esc(err || '') + '</div>' +
        '<div class="stack"><button class="b ghost" data-act="lobby">Back</button></div>');
    }
    function readName() {
      var el = $('nameIn'); var n = cleanName(el ? el.value : '') || myName();
      saved.name = n; saveCfg({ name: n });
      return n;
    }
    function showEnd() {
      var r = S.over, w = r.winner, head;
      if (S.mode === 'local' || S.mode === 'demo') head = w < 0 ? 'Draw' : esc(who(w)) + ' wins!';
      else head = w < 0 ? 'Draw' : (w === S.mySide ? 'You win!' : (S.mode === 'online' ? esc(who(w)) + ' wins' : 'Computer wins'));
      var again = S.mode === 'online'
        ? '<button class="b" data-act="rematch" id="rmBtn" data-focus>' + (NET && NET.theyWant ? 'Accept rematch' : 'Rematch') + '</button>'
        : '<button class="b" data-act="again" data-focus>Play again</button>';
      showOv('<h2>' + head + '</h2><div class="res">' + esc(r.text || '') + '</div>' +
        '<div class="tally"><span>' + S.tally[0] + '<small>' + esc(who(0)) + '</small></span><span>' + S.tally[1] + '<small>' + esc(who(1)) + '</small></span></div>' +
        '<div class="stack">' + again +
        '<button class="b alt" data-act="close">See the board</button>' +
        '<button class="b ghost" data-act="' + (S.mode === 'online' ? 'leave' : 'lobby') + '">' + (S.mode === 'online' ? 'Leave room' : 'Menu') + '</button></div>' +
        '<div class="err" id="err"></div>');
    }
    function help() {
      showOv('<h2>How to play</h2><div class="help">' + G.help + '</div><div class="stack"><button class="b" data-act="close" data-focus>Got it</button></div>');
    }
    function confirmResign() {
      showOv('<h2>Resign this game?</h2><p>' + esc(who(1 - S.mySide)) + ' wins the game.</p><div class="row2"><button class="b alt" data-act="close" data-focus>Keep playing</button><button class="b" data-act="resign-yes">Resign</button></div>');
    }

    function act(a, b) {
      var v = b && b.getAttribute('data-v');
      if (a === 'lobby') { if (NET) netLeave(); lobby(); }
      else if (a === 'close') { if (!S.mode || S.mode === 'demo') lobby(); else hideOv(); }
      else if (a === 'ai') aiMenu();
      else if (a === 'level') { S.level = +v; saveCfg({ level: S.level }); aiMenu(); }
      else if (a === 'side') { S.aiSide = 1 - (+v); aiMenu(); }
      else if (a === 'go-ai') { if (NET) netLeave(); S.tally = [0, 0]; newGame('ai', { aiSide: S.aiSide }); }
      else if (a === 'local') { if (NET) netLeave(); S.tally = [0, 0]; newGame('local'); }
      else if (a === 'online') onlineMenu();
      else if (a === 'again') {
        if (S.mode === 'ai') { S.aiSide = 1 - S.aiSide; newGame('ai', { aiSide: S.aiSide }); }
        else newGame(S.mode);
      }
      else if (a === 'create') netHost(readName(), BNNet.code(4), false);
      else if (a === 'join') {
        var c = BNNet.cleanCode($('codeIn') && $('codeIn').value);
        if (c.length !== 4) { $('err').textContent = 'Type the 4-letter code from your friend.'; return; }
        netJoin(readName(), c, false);
      }
      else if (a === 'quick') netSeek(readName());
      else if (a === 'cancel') { netLeave(); onlineMenu(); }
      else if (a === 'leave') { netLeave(); S.mode = null; lobby(); }
      else if (a === 'rematch') netRematch();
      else if (a === 'resign-yes') netResign();
      else if (a === 'resignask') confirmResign();
    }
    $('menuBtn').onclick = function () { if (S.mode === 'online' && !S.over) showOnlineMenu(); else lobby(); };
    $('helpBtn').onclick = help;
    $('undoBtn').onclick = undo;
    $('resignBtn').onclick = function () { if (!S.over) confirmResign(); };
    $('flipBtn').onclick = function () { S.flip = !S.flip; update(); };
    function showOnlineMenu() {
      showOv('<h2>Online game</h2><p>Room <b>' + esc(NET.code) + '</b> · playing ' + esc(NET.oppName || 'opponent') + '</p>' +
        '<div class="stack"><button class="b" data-act="close" data-focus>Back to the game</button>' +
        '<button class="b alt" data-act="resignask">Resign</button><button class="b ghost" data-act="leave">Leave room</button></div>');
    }

    /* ---------- online ---------- */
    function setNet(s) {
      var el = $('net'); if (!el) return;
      el.className = 'bb-net' + (s === 'online' ? ' on' : s === 'offline' || s === 'error' ? ' off' : '');
      el.textContent = s === 'online' ? '● Online' : s === 'connecting' ? 'Connecting…' : '● Offline';
    }
    function banner(t) { var b = $('banner'); b.textContent = t || ''; b.hidden = !t; }
    function netLeave() {
      if (!NET) return;
      var n = NET; NET = null;
      clearInterval(n.pingT); clearInterval(n.helloT); clearInterval(n.seekT); clearTimeout(n.giveUp);
      if (n.room) { if (n.opp) n.room.send('bye', { to: n.opp }); var r = n.room; setTimeout(function () { r.leave(); }, 150); }
      if (n.lobby) n.lobby.leave();
      banner('');
      if (S.mode === 'online') { S.mode = null; BN.gameplayStop(); }
    }
    function waiting(title, text, code) {
      showOv('<h2>' + title + '</h2>' + (code ? '<div class="bigcode">' + esc(code) + '</div>' : '') +
        '<p>' + text + '</p><div class="spin"></div><div class="err" id="err"></div>' +
        '<div class="stack"><button class="b ghost" data-act="cancel" data-focus>Cancel</button></div>');
    }
    function makeNet(name, code, host, quick) {
      if (NET) netLeave();
      NET = { code: code, host: host, quick: quick, myName: name, oppName: '', opp: null, round: 0, hostSide: 0,
        lastSeen: 0, theyWant: false, iWant: false };
      var n = NET;
      n.room = BNNet.room(G.id, code, {
        onStatus: function (s) {
          if (NET !== n) return;
          setNet(s);
          if (s === 'online' && !n.host && !n.opp) sendHello(n);
          if (s === 'online' && n.opp) n.room.send('ping', { to: n.opp, n: S.moves.length, round: n.round });
          if ((s === 'error' || s === 'offline') && !n.opp && $('err')) $('err').textContent = s === 'error' ? 'Could not reach the game server. Trying again…' : 'Connection lost. Trying again…';
          if (s === 'online' && $('err')) $('err').textContent = '';
        },
        onMessage: function (ev, d, from) { if (NET === n) onNet(n, ev, d || {}, from); }
      });
      n.send = function (ev, d) { d = d || {}; d.v = PROTO; if (n.opp) d.to = n.opp; n.room.send(ev, d); };
      n.pingT = setInterval(function () {
        if (!n.opp) return;
        n.send('ping', { n: S.moves.length, round: n.round });
        var gone = Date.now() - n.lastSeen;
        if (S.mode === 'online' && n.lastSeen && gone > 14000 && !n.left) banner(n.oppName + ' lost connection. Waiting…');
        if (!n.host && gone > 10000) n.room.send('hello', { v: PROTO, name: n.myName });
      }, 4000);
      return n;
    }
    function sendHello(n) {
      clearInterval(n.helloT);
      var hello = function () { n.room.send('hello', { v: PROTO, name: n.myName }); };
      hello();
      n.helloT = setInterval(hello, 2000);
      clearTimeout(n.giveUp);
      n.giveUp = setTimeout(function () {
        if (NET !== n || n.opp) return;
        if (n.quick) { netSeek(n.myName); return; }
        netLeave(); onlineMenu('No game found with code ' + n.code + '. Check the code and that your friend is still waiting.');
      }, n.quick ? 7000 : 15000);
    }
    function netHost(name, code, quick) {
      var n = makeNet(name, code, true, quick);
      if (quick) {
        waiting('Opponent found', 'Connecting…');
        n.giveUp = setTimeout(function () { if (NET === n && !n.opp) netSeek(name); }, 7000);
      } else {
        waiting('Room created', 'Ask your friend to open <b>' + esc(G.title) + '</b> on Beatnivo, choose <b>Play online</b> and type this code.', code);
      }
    }
    function netJoin(name, code, quick) {
      makeNet(name, code, false, quick);
      waiting(quick ? 'Opponent found' : 'Joining room ' + esc(code), 'Connecting to the other player…');
    }
    function netSeek(name) {
      if (NET) netLeave();
      NET = { seeking: true, myName: name };
      var n = NET;
      waiting('Quick match', 'Looking for another player who is searching right now…');
      n.lobby = BNNet.room(G.id, 'LOBBY', {
        onStatus: function (s) {
          if (NET !== n) return;
          if (s === 'online') n.lobby.send('seek', { v: PROTO });
          if ($('err')) $('err').textContent = s === 'error' || s === 'offline' ? 'Could not reach the game server. Trying again…' : '';
        },
        onMessage: function (ev, d, from) {
          if (NET !== n || !n.seeking || !d || d.v !== PROTO) return;
          if (ev === 'seek' && BNNet.id < from) {
            n.seeking = false;
            var code = BNNet.code(4);
            n.lobby.send('pair', { v: PROTO, to: from, code: code });
            var lb = n.lobby; setTimeout(function () { lb.leave(); }, 300); n.lobby = null;
            clearInterval(n.seekT); NET = null;
            netHost(name, code, true);
          } else if (ev === 'pair' && d.to === BNNet.id && /^[A-Z0-9]{4}$/.test(d.code || '')) {
            n.seeking = false; clearInterval(n.seekT); n.lobby.leave(); n.lobby = null; NET = null;
            netJoin(name, d.code, true);
          }
        }
      });
      n.seekT = setInterval(function () { if (n.seeking) n.lobby.send('seek', { v: PROTO }); }, 1500);
    }
    function onNet(n, ev, d, from) {
      if (d.v !== PROTO) return;
      if (d.to && d.to !== BNNet.id) return;
      if (ev === 'hello') {
        if (!n.host) return;
        var stale = n.left || Date.now() - n.lastSeen > 10000;
        if (n.opp && n.opp !== from && !stale) { n.room.send('full', { v: PROTO, to: from }); return; }
        var fresh = !n.opp;
        n.opp = from; n.oppName = cleanName(d.name) || 'Opponent'; n.lastSeen = Date.now(); n.left = false;
        clearTimeout(n.giveUp);
        n.send('welcome', { name: n.myName, hostSide: n.hostSide, round: n.round, moves: S.mode === 'online' ? S.moves : [] });
        if (fresh) { sfx('join'); S.tally = [0, 0]; newGame('online', { mySide: n.hostSide }); }
        banner('');
        return;
      }
      if (ev === 'full' && !n.host && !n.opp) {
        netLeave(); onlineMenu('That room already has two players.'); return;
      }
      if (ev === 'welcome' && !n.host) {
        if (n.opp && n.opp !== from && Date.now() - n.lastSeen < 10000) return;
        var first = !n.opp, swapped = !!n.opp && n.opp !== from;
        n.opp = from; n.oppName = cleanName(d.name) || 'Opponent'; n.lastSeen = Date.now(); n.left = false;
        clearInterval(n.helloT); clearTimeout(n.giveUp);
        if (first || swapped || d.round !== n.round || S.mode !== 'online') {
          if (first) { sfx('join'); S.tally = [0, 0]; }
          n.round = d.round; n.hostSide = d.hostSide;
          if (!loadMoves(d.moves, 1 - d.hostSide)) newGame('online', { mySide: 1 - d.hostSide });
        } else syncFrom(d.moves);
        banner('');
        return;
      }
      if (from !== n.opp) return;
      n.lastSeen = Date.now();
      if (n.left && ev !== 'bye') { n.left = false; }
      banner('');
      if (ev === 'move') {
        if (S.mode !== 'online' || d.round != null && d.round !== n.round) return;
        if (d.seq === S.moves.length) {
          var t = G.turn(cur());
          if (S.sides[t] !== 'remote' || S.over) return;
          if (!G.moves(cur()).some(function (x) { return same(x, d.m); })) { n.send('sync', {}); return; }
          commit(d.m);
        } else if (d.seq > S.moves.length) n.send('sync', {});
      } else if (ev === 'ping') {
        if (d.round === n.round && d.n > S.moves.length) n.send('sync', {});
        if (n.host && d.round !== n.round) n.send('welcome', { name: n.myName, hostSide: n.hostSide, round: n.round, moves: S.moves });
      } else if (ev === 'sync') {
        n.send('state', { round: n.round, moves: S.moves, hostSide: n.hostSide, resigned: S.over && S.over.resigned != null ? S.over.resigned : null });
      } else if (ev === 'state') {
        if (d.round === n.round) syncFrom(d.moves);
      } else if (ev === 'resign') {
        if (S.mode === 'online' && !S.over && d.round === n.round) {
          var side = 1 - S.mySide;
          S.over = { winner: S.mySide, text: who(side) + ' resigned.', resigned: side };
          update(); finish();
        }
      } else if (ev === 'rematch') {
        if (!S.over) return;
        n.theyWant = true;
        if (n.host && n.iWant) newRound(n);
        else { var rb = $('rmBtn'); if (rb) rb.textContent = 'Accept rematch'; if ($('err')) $('err').textContent = n.oppName + ' wants a rematch.'; else banner(n.oppName + ' wants a rematch'); }
      } else if (ev === 'round') {
        if (n.host) return;
        n.round = d.round; n.hostSide = d.hostSide; n.iWant = n.theyWant = false;
        newGame('online', { mySide: 1 - d.hostSide });
      } else if (ev === 'bye') {
        n.left = true;
        if (S.mode === 'online') { banner(n.oppName + ' left the room.'); if ($('err')) $('err').textContent = n.oppName + ' left the room.'; }
      }
    }
    function loadMoves(moves, mySide) {
      if (!Array.isArray(moves) || !moves.length) return false;
      try {
        var st = G.init();
        for (var i = 0; i < moves.length; i++) {
          if (!G.moves(st).some(function (x) { return same(x, moves[i]); })) return false;
          st = G.play(st, moves[i]);
        }
      } catch (e) { return false; }
      newGame('online', { mySide: mySide, moves: moves });
      if (S.over) finish();
      return true;
    }
    function syncFrom(moves) {
      if (!Array.isArray(moves) || moves.length <= S.moves.length || S.mode !== 'online') return;
      for (var i = 0; i < S.moves.length; i++) if (!same(moves[i], S.moves[i])) return;
      for (var j = S.moves.length; j < moves.length; j++) {
        if (S.over || !G.moves(cur()).some(function (x) { return same(x, moves[j]); })) return;
        commit(moves[j]);
      }
    }
    function netRematch() {
      var n = NET; if (!n || !n.opp) return;
      n.iWant = true;
      if (n.host && n.theyWant) { newRound(n); return; }
      n.send('rematch', {});
      var rb = $('rmBtn'); if (rb) { rb.disabled = true; rb.textContent = 'Waiting for ' + n.oppName + '…'; }
    }
    function newRound(n) {
      n.round++; n.hostSide = 1 - n.hostSide; n.iWant = n.theyWant = false;
      n.send('round', { round: n.round, hostSide: n.hostSide });
      newGame('online', { mySide: n.hostSide });
    }
    function netResign() {
      var n = NET; if (!n || S.over) return;
      n.send('resign', { round: n.round });
      S.over = { winner: 1 - S.mySide, text: 'You resigned.', resigned: S.mySide };
      update(); finish();
    }
    window.addEventListener('pagehide', function () { if (NET && NET.opp) NET.room.send('bye', { v: PROTO, to: NET.opp }); });

    /* ---------- boot ---------- */
    BN.ready(function () {
      saved = BN.load('boards', {}) || {};
      if (saved.level != null) S.level = saved.level;
      fit();
      if (demo) { newGame('demo'); }
      else { S.states = [G.init()]; update(); lobby(); }
      BN.loaded();
    });
    BN.onPause(function (p) { if (!p) update(); });
    window.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
    });
  }

  window.BNBoard = { start: start, same: same };
})();
