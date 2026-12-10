/* Cashout Crew: single-zero roulette for up to 8 players. Play money only. */
(function () {
  'use strict';
  var WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  var REDS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  function color(n) { return n === 0 ? 'green' : REDS.indexOf(n) >= 0 ? 'red' : 'black'; }
  function pays(k, n) {
    if (k.charAt(0) === 'n') return +k.slice(1) === n ? 36 : 0;
    if (n === 0) return 0;
    switch (k) {
      case 'red': return color(n) === 'red' ? 2 : 0;
      case 'black': return color(n) === 'black' ? 2 : 0;
      case 'odd': return n % 2 ? 2 : 0;
      case 'even': return n % 2 ? 0 : 2;
      case 'low': return n <= 18 ? 2 : 0;
      case 'high': return n >= 19 ? 2 : 0;
      case 'd1': return n <= 12 ? 3 : 0;
      case 'd2': return n >= 13 && n <= 24 ? 3 : 0;
      case 'd3': return n >= 25 ? 3 : 0;
      case 'c1': return n % 3 === 1 ? 3 : 0;
      case 'c2': return n % 3 === 2 ? 3 : 0;
      case 'c3': return n % 3 === 0 ? 3 : 0;
    }
    return 0;
  }
  function validKey(k) { return /^n([0-9]|[12][0-9]|3[0-6])$/.test(k) || ['red', 'black', 'odd', 'even', 'low', 'high', 'd1', 'd2', 'd3', 'c1', 'c2', 'c3'].indexOf(k) >= 0; }
  function sum(b) { var t = 0; for (var k in b) t += b[k]; return t; }
  var SPIN_MS = 5600, RESULT_MS = 3800, BET_MS = 20000;

  var E = {
    id: 'roulette', title: 'Roulette', maxSeats: 8,
    create: function (cfg, mode) { return { game: 'roulette', mode: mode, seats: [], phase: 'bet', t0: Date.now(), deadline: 0, result: null, history: [], hand: 0, timed: mode === 'host' }; },
    seat: function (s, p) {
      if (s.seats.length >= E.maxSeats) return false;
      var used = s.seats.map(function (x) { return x.color; });
      var col = CW.SEAT_COLORS.filter(function (c) { return used.indexOf(c) < 0; })[0] || '#ffffff';
      s.seats.push({ id: p.id, name: p.name, chips: p.chips, color: col, bets: {}, last: {}, hist: [], ready: false, net: null });
      return true;
    },
    unseat: function (s, id) { s.seats = s.seats.filter(function (x) { return x.id !== id; }); maybeSpin(s, Date.now()); },
    held: function (s, seat) { return s.phase === 'bet' ? sum(seat.bets) : 0; },
    act: function (s, id, a) {
      var p = null; s.seats.forEach(function (x) { if (x.id === id) p = x; });
      if (!p || !a) return false;
      var now = Date.now();
      if (s.phase !== 'bet') return false;
      if (a.t === 'bet') {
        var amt = Math.floor(a.amt);
        if (!validKey(a.k) || !(amt > 0) || amt > p.chips) return false;
        p.bets[a.k] = (p.bets[a.k] || 0) + amt; p.chips -= amt; p.hist.push([a.k, amt]); p.ready = false;
        if (s.timed && !s.deadline) s.deadline = now + BET_MS;
        return true;
      }
      if (a.t === 'undo') {
        var h = p.hist.pop(); if (!h) return false;
        p.bets[h[0]] -= h[1]; if (p.bets[h[0]] <= 0) delete p.bets[h[0]]; p.chips += h[1]; p.ready = false; return true;
      }
      if (a.t === 'clear') { p.chips += sum(p.bets); p.bets = {}; p.hist = []; p.ready = false; return true; }
      if (a.t === 'rebet' || a.t === 'double') {
        var src = a.t === 'rebet' ? p.last : p.bets, need = sum(src);
        if (!need || need > p.chips) return false;
        for (var k in src) { p.bets[k] = (p.bets[k] || 0) + src[k]; p.hist.push([k, src[k]]); }
        p.chips -= need; p.ready = false;
        if (s.timed && !s.deadline) s.deadline = now + BET_MS;
        return true;
      }
      if (a.t === 'spin') {
        if (!s.timed) { if (!s.seats.some(function (x) { return sum(x.bets) > 0; })) return false; spin(s, now); return true; }
        if (!sum(p.bets)) return false;
        p.ready = true; maybeSpin(s, now); return true;
      }
      return false;
    },
    tick: function (s, now) {
      if (s.phase === 'bet' && s.timed && s.deadline && now >= s.deadline) {
        if (s.seats.some(function (x) { return sum(x.bets) > 0; })) spin(s, now); else s.deadline = 0;
        return true;
      }
      if (s.phase === 'spin' && now - s.t0 >= SPIN_MS) {
        s.phase = 'result'; s.t0 = now;
        s.seats.forEach(function (p) {
          var stake = sum(p.bets), back = 0;
          for (var k in p.bets) back += p.bets[k] * pays(k, s.result);
          p.chips += back; p.net = stake ? back - stake : null;
          if (stake) p.last = p.bets;
        });
        s.history.unshift(s.result); s.history.length = Math.min(s.history.length, 14);
        return true;
      }
      if (s.phase === 'result' && now - s.t0 >= RESULT_MS) {
        s.phase = 'bet'; s.t0 = now; s.deadline = 0;
        s.seats.forEach(function (p) { p.bets = {}; p.hist = []; p.ready = false; });
        return true;
      }
      return false;
    },
    pub: function (s) { return s; },
    info: function (s) { return ''; },
    view: view
  };
  function maybeSpin(s, now) {
    if (s.phase !== 'bet' || !s.timed) return;
    var betting = s.seats.filter(function (x) { return sum(x.bets) > 0; });
    if (betting.length && s.seats.every(function (x) { return x.ready; })) spin(s, now);
  }
  function spin(s, now) { s.phase = 'spin'; s.t0 = now; s.deadline = 0; s.hand++; s.result = WHEEL[CW.rand(37)]; s.seats.forEach(function (p) { p.net = null; }); }

  /* ---------- view ---------- */
  function view(el, ctl) {
    var mode = ctl.mode, chip = CW.W.rlChip || 50, active = null, alive = true, vertical = null, lastHand = -1, lastPhase = '', state = null;
    el.innerHTML =
      '<div class="rl">' +
      '<div class="seatbar" id="seatbar"></div>' +
      '<div class="rlmain">' +
      '<div class="rlwheel"><canvas id="wheel" width="600" height="600" aria-label="Roulette wheel"></canvas><div class="rlres" id="rlres" aria-live="polite"></div>' +
      '<div class="hist" id="hist" aria-label="Last numbers"></div></div>' +
      '<div class="rlboard"><div class="board" id="board"></div></div>' +
      '</div>' +
      '<div class="tctl">' +
      '<div class="tleft"><span class="phase" id="phase"></span></div>' +
      '<div id="picker"></div>' +
      '<div class="tbtns"><button class="ib" id="undoBtn">Undo</button><button class="ib" id="clearBtn">Clear</button><button class="ib" id="rebetBtn">Rebet</button>' +
      '<button class="b go" id="spinBtn">Spin</button></div>' +
      '</div></div>';
    var $ = CW.$;
    function me() { return active ? ctl.seatOf(active) : null; }
    function renderPicker() {
      $('picker').innerHTML = CW.chipPicker([10, 50, 100, 500, 1000, 5000], chip);
      $('picker').querySelectorAll('[data-chip]').forEach(function (b) { b.onclick = function () { chip = +b.getAttribute('data-chip'); CW.W.rlChip = chip; CW.sfx.click(); renderPicker(); }; });
    }
    renderPicker();
    function build() {
      var v = el.clientWidth < 640 || (el.clientWidth < el.clientHeight * 0.9 && el.clientWidth < 900);
      if (v === vertical) return;
      vertical = v;
      var b = $('board'); b.className = 'board ' + (v ? 'vert' : 'horz');
      var cells = [];
      var add = function (k, label, cls, hr, hc, vr, vc) { cells.push({ k: k, label: label, cls: cls, r: v ? vr : hr, c: v ? vc : hc }); };
      add('n0', '0', 'num green', '1 / 4', '1', '1', '3 / 6');
      for (var n = 1; n <= 36; n++) {
        var hcI = 1 + Math.ceil(n / 3), hrI = 3 - ((n - 1) % 3), vrI = 1 + Math.ceil(n / 3), vcI = 3 + ((n - 1) % 3);
        add('n' + n, String(n), 'num ' + color(n), String(hrI), String(hcI), String(vrI), String(vcI));
      }
      add('c3', '2:1', 'out', '1', '14', '14', '5'); add('c2', '2:1', 'out', '2', '14', '14', '4'); add('c1', '2:1', 'out', '3', '14', '14', '3');
      add('d1', '1st 12', 'out', '4', '2 / 6', '2 / 6', '2'); add('d2', '2nd 12', 'out', '4', '6 / 10', '6 / 10', '2'); add('d3', '3rd 12', 'out', '4', '10 / 14', '10 / 14', '2');
      [['low', '1–18'], ['even', 'Even'], ['red', '<i class="dia red"></i>'], ['black', '<i class="dia black"></i>'], ['odd', 'Odd'], ['high', '19–36']].forEach(function (o, i) {
        add(o[0], o[1], 'out ' + o[0], '5', (2 + i * 2) + ' / ' + (4 + i * 2), (2 + i * 2) + ' / ' + (4 + i * 2), '1');
      });
      b.innerHTML = cells.map(function (c) { return '<button class="cell ' + c.cls + '" data-k="' + c.k + '" aria-label="Bet on ' + c.k.replace(/^n/, '') + '"><span>' + c.label + '</span><em class="bets"></em></button>'; }).join('');
      cells.forEach(function (c, i) { var x = b.children[i]; x.style.gridRow = c.r; x.style.gridColumn = c.c; });
      b.querySelectorAll('.cell').forEach(function (x) { x.onclick = function () { place(x.getAttribute('data-k')); }; });
      if (state) update(state);
    }
    function place(k) {
      var p = me(); if (!p || !state || state.phase !== 'bet') return;
      if (p.chips < chip) { CW.toast(p.chips > 0 ? 'Pick a smaller chip' : 'No chips left at the table', 'bad'); if (ctl.mode !== 'local' && p.chips <= 0) topupAsk(); return; }
      CW.sfx.chip(); ctl.act(p.id, { t: 'bet', k: k, amt: chip });
    }
    function topupAsk() {
      var left = ctl.walletLeft();
      if (left <= 0) { CW.walletDialog(); return; }
      CW.modal('<h2>Add chips</h2><p>Bring more chips from your wallet (' + CW.fmt(left) + ') to the table.</p><div class="stack"><button class="b" data-act="all" data-focus>Add ' + CW.fmt(left) + '</button></div>', function (a) {
        if (a === 'all') { ctl.act(active, { t: 'topup', amt: left }); CW.closeModal(); }
      });
    }
    $('undoBtn').onclick = function () { var p = me(); if (p) ctl.act(p.id, { t: 'undo' }); };
    $('clearBtn').onclick = function () { var p = me(); if (p) ctl.act(p.id, { t: 'clear' }); };
    $('rebetBtn').onclick = function () { var p = me(); if (!p) return; CW.sfx.chip(); ctl.act(p.id, { t: Object.keys(p.bets).length ? 'double' : 'rebet' }); };
    $('spinBtn').onclick = function () { var p = me(); if (!p) return; if (CW.run && sum(p.bets) < CW.run.m.minBet) { CW.toast('Minimum bet this mission: ' + CW.run.m.minBet, 'bad'); return; } ctl.act(p.id, { t: 'spin' }); };

    /* ---------- wheel drawing ---------- */
    var cv = $('wheel'), g = cv.getContext('2d'), wAng = 0, ball = null, anim = null, raf = 0;
    var STEP = Math.PI * 2 / 37;
    function draw() {
      var W2 = 300, R = 288;
      g.clearRect(0, 0, 600, 600);
      g.save(); g.translate(W2, W2);
      /* rim */
      var rim = g.createRadialGradient(0, 0, 200, 0, 0, R);
      rim.addColorStop(0, '#2a1710'); rim.addColorStop(0.7, '#6b3a1f'); rim.addColorStop(1, '#2b140a');
      g.fillStyle = rim; g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#1a0d08'; g.beginPath(); g.arc(0, 0, 238, 0, Math.PI * 2); g.fill();
      g.rotate(wAng);
      for (var i = 0; i < 37; i++) {
        var n = WHEEL[i], a0 = -Math.PI / 2 + i * STEP - STEP / 2;
        g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 232, a0, a0 + STEP); g.closePath();
        g.fillStyle = n === 0 ? '#0f9d58' : color(n) === 'red' ? '#d01c32' : '#15151c'; g.fill();
        g.strokeStyle = '#d9b46a'; g.lineWidth = 2; g.stroke();
        g.save(); g.rotate(i * STEP); g.fillStyle = '#fff'; g.font = '800 21px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(String(n), 0, -200); g.restore();
      }
      g.fillStyle = '#20120c'; g.beginPath(); g.arc(0, 0, 170, 0, Math.PI * 2); g.fill();
      /* pocket ring */
      g.strokeStyle = '#d9b46a'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 170, 0, Math.PI * 2); g.stroke();
      var cone = g.createRadialGradient(-30, -30, 10, 0, 0, 165);
      cone.addColorStop(0, '#8a5a32'); cone.addColorStop(1, '#3a1f10');
      g.fillStyle = cone; g.beginPath(); g.arc(0, 0, 160, 0, Math.PI * 2); g.fill();
      /* turret */
      g.fillStyle = '#e8c477';
      for (var k = 0; k < 4; k++) { g.save(); g.rotate(k * Math.PI / 2); g.beginPath(); g.ellipse(0, -60, 10, 52, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
      g.beginPath(); g.arc(0, 0, 26, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff6d8'; g.beginPath(); g.arc(-6, -6, 8, 0, Math.PI * 2); g.fill();
      g.restore();
      if (ball) {
        var bx = W2 + Math.cos(ball.a - Math.PI / 2) * ball.r, by = W2 + Math.sin(ball.a - Math.PI / 2) * ball.r;
        var bg = g.createRadialGradient(bx - 4, by - 4, 1, bx, by, 11);
        bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#b9b9c4');
        g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(bx + 2, by + 3, 10, 0, Math.PI * 2); g.fill();
        g.fillStyle = bg; g.beginPath(); g.arc(bx, by, 10, 0, Math.PI * 2); g.fill();
      }
    }
    var lastT = performance.now(), tickIdx = -1;
    function loop(t) {
      if (!alive) return;
      var dt = Math.min(0.05, (t - lastT) / 1000); lastT = t;
      if (anim) {
        var k = Math.min(1, (t - anim.t0) / anim.dur);
        var ew = 1 - Math.pow(1 - k, 2.2), eb = 1 - Math.pow(1 - k, 3);
        wAng = anim.w0 + anim.wTot * ew;
        var ba = anim.b0 - anim.bTot * eb;
        var r = k < 0.62 ? 262 : k < 0.86 ? 262 - (262 - 212) * ((k - 0.62) / 0.24) : 212 + Math.abs(Math.sin((k - 0.86) * 40)) * 10 * (1 - k) / 0.14;
        ball = { a: ba, r: r };
        var seg = Math.floor(((ba - wAng) / STEP) % 37);
        if (k > 0.62 && seg !== tickIdx && k < 0.97) { tickIdx = seg; CW.sfx.tick(); }
        if (k >= 1) { anim = null; ball = { a: wAng + anim2(lastResultIdx), r: 212 }; }
      } else {
        wAng += dt * 0.35;
        if (ball && lastResultIdx >= 0) ball = { a: wAng + anim2(lastResultIdx), r: 212 };
      }
      draw();
      raf = requestAnimationFrame(loop);
    }
    function anim2(i) { return i * STEP; }
    var lastResultIdx = -1;
    function startSpin(result, elapsed) {
      var idx = WHEEL.indexOf(result); lastResultIdx = idx;
      var dur = SPIN_MS - 400, w0 = wAng, wTot = Math.PI * 2 * 1.6;
      var finalW = w0 + wTot, target = finalW + idx * STEP;
      var b0 = ball ? ball.a : wAng + Math.PI;
      var diff = ((b0 - target) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      anim = { t0: performance.now() - Math.max(0, elapsed || 0), dur: dur, w0: w0, wTot: wTot, b0: b0, bTot: diff + Math.PI * 2 * 5 };
      if (elapsed > dur) { anim.t0 = performance.now() - dur; }
    }
    raf = requestAnimationFrame(loop);
    window.addEventListener('resize', build);
    build();

    /* ---------- update ---------- */
    function update(s) {
      state = s;
      if (!alive) return;
      /* who is betting on this device */
      var mine = s.seats.filter(function (x) { return ctl.mine(x.id); });
      if (!active || !ctl.seatOf(active) || !ctl.mine(active)) active = mine.length ? mine[0].id : null;
      var p = me();
      /* seats */
      $('seatbar').innerHTML = s.seats.map(function (x) {
        var stake = sum(x.bets), net = x.net;
        return '<button class="seat' + (x.id === active ? ' on' : '') + (ctl.mine(x.id) ? ' mine' : '') + '" data-id="' + CW.esc(x.id) + '">' +
          '<i class="dot"></i><span class="nm">' + CW.esc(x.name) + (x.ready && s.phase === 'bet' ? ' ✓' : '') + '</span>' +
          '<b>' + CW.fmt(x.chips) + '</b>' + (stake ? '<small>bet ' + CW.short(stake) + '</small>' : '') +
          (net != null && s.phase === 'result' ? '<em class="' + (net >= 0 ? 'pos' : 'neg') + '">' + (net >= 0 ? '+' : '−') + CW.short(Math.abs(net)) + '</em>' : '') + '</button>';
      }).join('');
      $('seatbar').querySelectorAll('.seat').forEach(function (b, i) {
        b.querySelector('.dot').style.background = s.seats[i].color;
        b.onclick = function () { var id = b.getAttribute('data-id'); if (ctl.mine(id) && mode === 'local') { active = id; update(state); } };
      });
      $('seatbar').classList.toggle('one', s.seats.length < 2);
      /* bets on the board */
      $('board').querySelectorAll('.cell').forEach(function (c) {
        var k = c.getAttribute('data-k'), html = '', others = 0;
        s.seats.forEach(function (x) {
          var v = x.bets[k]; if (!v) return;
          if (x.id === active) html = '<span class="bchip" data-mine="1">' + CW.chipSvg(CW.chipColor(v), CW.short(v)) + '</span>' + html;
          else { others++; html += '<i class="odot" data-c="' + CW.esc(x.color) + '"></i>'; }
        });
        var bx = c.querySelector('.bets'); bx.innerHTML = html;
        bx.querySelectorAll('.odot').forEach(function (d) { d.style.background = d.getAttribute('data-c'); });
        c.classList.toggle('win', s.phase === 'result' && pays(k, s.result) > 0);
        c.disabled = s.phase !== 'bet' || !p;
      });
      /* history */
      $('hist').innerHTML = s.history.map(function (n, i) { return '<span class="hn ' + color(n) + (i === 0 && s.phase !== 'spin' ? ' new' : '') + '">' + n + '</span>'; }).join('');
      /* wheel animation */
      if (s.phase === 'spin' && s.hand !== lastHand) { lastHand = s.hand; startSpin(s.result, ctl.now() - s.t0); CW.sfx.click(); }
      if (s.phase !== 'spin' && lastHand === -1 && s.result != null) { lastHand = s.hand; lastResultIdx = WHEEL.indexOf(s.result); ball = { a: 0, r: 212 }; }
      /* result text */
      var res = $('rlres');
      if (s.phase === 'result') {
        res.innerHTML = '<b class="' + color(s.result) + '">' + s.result + '</b><span>' + (s.result === 0 ? 'Zero' : color(s.result) === 'red' ? 'Red' : 'Black') + '</span>';
        res.className = 'rlres show';
        if (lastPhase !== 'result') {
          var myNet = 0, any = false;
          s.seats.forEach(function (x) { if (ctl.mine(x.id) && x.net != null) { any = true; myNet += x.net; } });
          if (any && mode !== 'local') { if (myNet > 0) { CW.sfx.win(); CW.recordWin(myNet); } else if (myNet < 0) { CW.sfx.lose(); CW.recordWin(myNet); } CW.stat('spins', 1); }
          else if (mode === 'local') CW.sfx.win();
        }
      } else res.className = 'rlres';
      lastPhase = s.phase;
      /* buttons and phase text */
      var bet = p ? sum(p.bets) : 0, betting = s.phase === 'bet' && !!p;
      $('undoBtn').disabled = !betting || !p.hist.length;
      $('clearBtn').disabled = !betting || !bet;
      $('rebetBtn').disabled = !betting || (bet ? bet > p.chips : !sum(p.last) || sum(p.last) > p.chips);
      $('rebetBtn').textContent = bet ? 'Double' : 'Rebet';
      var sb = $('spinBtn');
      if (s.timed) {
        sb.textContent = p && p.ready ? 'Ready ✓' : 'Ready';
        sb.disabled = !betting || !bet || p.ready;
      } else { sb.textContent = 'Spin'; sb.disabled = s.phase !== 'bet' || !s.seats.some(function (x) { return sum(x.bets) > 0; }); }
      phaseText();
      if (p && p.chips <= 0 && !bet && s.phase === 'bet' && mode !== 'local' && ctl.walletLeft() > 0 && !CW.modalOpen()) topupAsk();
    }
    function phaseText() {
      var s = state; if (!s) return;
      var t = '';
      if (s.phase === 'bet') {
        if (s.timed && s.deadline) t = 'Spinning in ' + Math.max(0, Math.ceil((s.deadline - ctl.now()) / 1000)) + ' s';
        else if (s.timed) t = 'Place your bets';
        else t = mode === 'local' && s.seats.length > 1 ? 'Betting: ' + (me() ? me().name : '') + ' · tap a name to switch' : 'Place your bets';
      } else if (s.phase === 'spin') t = 'No more bets';
      else t = s.result + ' ' + color(s.result);
      $('phase').textContent = t;
    }
    var pt = setInterval(phaseText, 500);
    if (CW.demo) {
      var demoT = setInterval(function () {
        if (!state || state.phase !== 'bet') return;
        ['red', 'n17', 'd2', 'n32', 'odd'].forEach(function (k, i) { if (CW.rand(2) || i === 0) ctl.act(active, { t: 'bet', k: k, amt: [100, 50, 500, 10, 100][i] }); });
        setTimeout(function () { ctl.act(active, { t: 'spin' }); }, 700);
      }, 1200);
    }
    return {
      update: update,
      net: function (st) { CW.setSub(ctl.code ? 'Table ' + ctl.code + (st === 'online' ? '' : ' · ' + (st === 'connecting' ? 'connecting…' : 'reconnecting…')) : ''); },
      destroy: function () { alive = false; cancelAnimationFrame(raf); clearInterval(pt); if (demoT) clearInterval(demoT); window.removeEventListener('resize', build); }
    };
  }
  CWTable.engines.roulette = E;
})();
