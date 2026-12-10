/* Cashout Crew: Neon Reels, a 5-reel, 10-line slot machine. Play money only. */
(function () {
  'use strict';
  var L = {}; /* pure logic (also used by the payout simulation) */
  L.SYM = ['cherry', 'lemon', 'bell', 'clover', 'gem', 'seven', 'wild', 'star'];
  var WILD = 6, STAR = 7;
  L.PAY = [[9, 22, 55], [9, 22, 55], [12, 40, 100], [12, 40, 100], [25, 80, 250], [50, 150, 600], [80, 300, 1500], [0, 0, 0]];
  L.SCATTER = { 3: 4, 4: 20, 5: 100 }; /* times the total bet */
  L.FREE = 8;
  L.LINES = [[1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2], [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [1, 0, 1, 2, 1]];
  var COUNTS = [7, 7, 5, 5, 4, 3, 1, 1];
  /* fixed strips so every reel looks different but the odds stay known */
  L.STRIPS = [];
  (function () {
    var seed = 7;
    var rnd = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (var r = 0; r < 5; r++) {
      var s = [];
      COUNTS.forEach(function (n, i) { for (var k = 0; k < n; k++) s.push(i); });
      for (var i = s.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = s[i]; s[i] = s[j]; s[j] = t; }
      L.STRIPS.push(s);
    }
  })();
  L.window = function (stops) {
    return stops.map(function (p, r) { var s = L.STRIPS[r], n = s.length; return [s[p % n], s[(p + 1) % n], s[(p + 2) % n]]; });
  };
  /* grid[reel][row] -> { win (multiple of line bet), lines: [{ line, n, sym, pay }], stars, scatter (multiple of total bet) } */
  L.evaluate = function (grid) {
    var out = { win: 0, lines: [], stars: 0, scatter: 0 };
    L.LINES.forEach(function (ln, li) {
      var syms = ln.map(function (row, reel) { return grid[reel][row]; });
      /* run of wilds from the left */
      var w = 0; while (w < 5 && syms[w] === WILD) w++;
      var wildPay = w >= 3 ? L.PAY[WILD][w - 3] : 0;
      var base = w < 5 ? syms[w] : WILD, n = 0, pay = 0;
      if (base !== STAR) {
        while (n < 5 && (syms[n] === base || syms[n] === WILD)) n++;
        pay = n >= 3 ? L.PAY[base][n - 3] : 0;
      }
      var best = Math.max(pay, wildPay);
      if (best > 0) { out.win += best; out.lines.push({ line: li, n: pay >= wildPay ? n : w, sym: pay >= wildPay ? base : WILD, pay: best }); }
    });
    grid.forEach(function (col) { col.forEach(function (s) { if (s === STAR) out.stars++; }); });
    if (out.stars >= 3) out.scatter = L.SCATTER[Math.min(5, out.stars)];
    return out;
  };
  L.spin = function (rand) { return L.STRIPS.map(function (s) { return rand(s.length); }); };
  if (typeof module !== 'undefined') { module.exports = L; return; }

  /* ---------- symbols ---------- */
  var ART = {
    cherry: '<path d="M50 18c6 14 14 26 24 34M50 18c-4 12-12 24-24 36" stroke="#3fae4a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M50 18c10-6 22-4 28 4-10 4-20 3-28-4z" fill="#56d06a"/><circle cx="30" cy="66" r="17" fill="url(#gR)"/><circle cx="72" cy="62" r="17" fill="url(#gR)"/><circle cx="24" cy="60" r="4" fill="#fff" opacity=".6"/><circle cx="66" cy="56" r="4" fill="#fff" opacity=".6"/>',
    lemon: '<ellipse cx="50" cy="52" rx="34" ry="25" fill="url(#gY)" transform="rotate(-18 50 52)"/><path d="M80 40l8-6M20 64l-8 6" stroke="#e0a800" stroke-width="7" stroke-linecap="round"/><ellipse cx="40" cy="42" rx="10" ry="5" fill="#fff" opacity=".45" transform="rotate(-18 40 42)"/>',
    bell: '<path d="M50 14c-17 0-24 14-24 30 0 14-6 22-12 28h72c-6-6-12-14-12-28 0-16-7-30-24-30z" fill="url(#gG)"/><rect x="12" y="70" width="76" height="9" rx="4.5" fill="#c98a00"/><circle cx="50" cy="84" r="8" fill="#c98a00"/><circle cx="50" cy="11" r="5" fill="#c98a00"/><path d="M38 28c-4 6-5 14-5 24" stroke="#fff" stroke-width="5" opacity=".45" fill="none" stroke-linecap="round"/>',
    clover: '<path d="M50 54c4 14 8 24 16 34" stroke="#228c3a" stroke-width="6" fill="none" stroke-linecap="round"/><g fill="url(#gC)"><circle cx="36" cy="38" r="15"/><circle cx="64" cy="38" r="15"/><circle cx="36" cy="62" r="15"/><circle cx="64" cy="62" r="15"/></g><circle cx="50" cy="50" r="7" fill="#1f7a33"/>',
    gem: '<path d="M26 22h48l18 20-42 46L8 42z" fill="url(#gB)"/><path d="M8 42h84M26 22l12 20 12-20 12 20 12-20M38 42l12 46 12-46" stroke="#e8fbff" stroke-width="2.5" fill="none" opacity=".7" stroke-linejoin="round"/>',
    seven: '<text x="50" y="82" text-anchor="middle" font-size="86" font-weight="900" font-family="Impact,system-ui,sans-serif" fill="url(#gR)" stroke="#fff" stroke-width="3.5" paint-order="stroke">7</text>',
    wild: '<rect x="8" y="22" width="84" height="56" rx="12" fill="url(#gP)" stroke="#fff" stroke-width="3"/><text x="50" y="61" text-anchor="middle" font-size="27" font-weight="900" font-family="system-ui,sans-serif" fill="#fff" letter-spacing="1">WILD</text>',
    star: '<path d="M50 8l11.8 25.6 28 3.2-20.8 19 5.8 27.6L50 69.4 25.2 83.4 31 55.8 10.2 36.8l28-3.2z" fill="url(#gG)" stroke="#fff6c4" stroke-width="3" stroke-linejoin="round"/><text x="50" y="58" text-anchor="middle" font-size="13" font-weight="900" font-family="system-ui,sans-serif" fill="#7a4a00">FREE</text>'
  };
  var DEFS = '<svg width="0" height="0" class="defs" aria-hidden="true"><defs>' +
    '<radialGradient id="gR" cx=".35" cy=".3"><stop offset="0" stop-color="#ff7a85"/><stop offset="1" stop-color="#c8102e"/></radialGradient>' +
    '<radialGradient id="gY" cx=".35" cy=".3"><stop offset="0" stop-color="#fff59a"/><stop offset="1" stop-color="#f2c200"/></radialGradient>' +
    '<linearGradient id="gG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe680"/><stop offset="1" stop-color="#f0a400"/></linearGradient>' +
    '<radialGradient id="gC" cx=".4" cy=".35"><stop offset="0" stop-color="#8af58f"/><stop offset="1" stop-color="#1e9a3c"/></radialGradient>' +
    '<linearGradient id="gB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9ff3ff"/><stop offset="1" stop-color="#1678e6"/></linearGradient>' +
    '<linearGradient id="gP" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d36bff"/><stop offset="1" stop-color="#5b21d6"/></linearGradient>' +
    '</defs></svg>';
  function sym(i) { return '<div class="sym s-' + L.SYM[i] + '"><svg viewBox="0 0 100 100" aria-hidden="true">' + ART[L.SYM[i]] + '</svg></div>'; }
  var NAMES = { cherry: 'Cherries', lemon: 'Lemon', bell: 'Bell', clover: 'Clover', gem: 'Gem', seven: 'Seven', wild: 'Wild', star: 'Free-spin star' };

  var ALLBETS = [10, 20, 25, 50, 100, 200, 500, 1000, 2500, 5000];

  window.CWSlots = {
    open: function (el, onExit) {
      var W = CW.W, mb = CW.Run.minBet();
      var BETS = ALLBETS.filter(function (b) { return b >= mb; });
      var bet = BETS.indexOf(W.slotBet) >= 0 ? W.slotBet : BETS[Math.min(2, BETS.length - 1)];
      var paid = false, stops = W.slotStops || [3, 9, 14, 20, 26], spinning = false, free = 0, freeWin = 0, auto = 0, alive = true;
      el.innerHTML = DEFS +
        '<div class="slots">' +
        '<div class="machine">' +
        '<div class="marquee"><span>NEON REELS</span></div>' +
        '<div class="reels" id="reels">' + [0, 1, 2, 3, 4].map(function (r) { return '<div class="reel"><div class="strip" id="strip' + r + '"></div></div>'; }).join('') +
        '<svg class="lines" id="lines" viewBox="0 0 500 300" preserveAspectRatio="none" aria-hidden="true"></svg></div>' +
        '<div class="sbar"><div class="win" id="winBox" role="status" aria-live="polite"><small>Win</small><b id="winAmt">0</b></div>' +
        '<div class="freebox" id="freeBox" hidden><small>Free spins</small><b id="freeN">0</b></div></div>' +
        '</div>' +
        '<div class="sctl">' +
        '<div class="betsel"><button class="ib" id="betDn" aria-label="Lower bet">−</button><div class="betv"><small>Bet</small><b id="betV"></b></div><button class="ib" id="betUp" aria-label="Raise bet">+</button></div>' +
        '<button class="spinbtn" id="spinBtn" aria-label="Spin">SPIN</button>' +
        '<div class="sside"><button class="ib" id="autoBtn" aria-pressed="false">Auto</button><button class="ib" id="payBtn">Paytable</button></div>' +
        '</div>' +
        '<p class="note">Play money only. Bets pay across 10 lines from the left. Wild stands in for every symbol except the star; 3 or more stars anywhere give 8 free spins.</p>' +
        '</div>';
      var $ = CW.$;
      function drawStrip(r, extra) {
        var s = L.STRIPS[r], n = s.length, p = stops[r], html = '';
        (extra || []).forEach(function (x) { html += sym(x); });
        for (var k = 0; k < 3; k++) html += sym(s[(p + k) % n]);
        $('strip' + r).innerHTML = html;
      }
      for (var r = 0; r < 5; r++) drawStrip(r);
      function showBet() { $('betV').textContent = CW.fmt(bet); $('betDn').disabled = spinning || free > 0 || bet === BETS[0]; $('betUp').disabled = spinning || free > 0 || bet === BETS[BETS.length - 1]; }
      showBet();
      $('betDn').onclick = function () { var i = BETS.indexOf(bet); if (i > 0) { bet = BETS[i - 1]; W.slotBet = bet; CW.sfx.click(); showBet(); } };
      $('betUp').onclick = function () { var i = BETS.indexOf(bet); if (i < BETS.length - 1) { bet = BETS[i + 1]; W.slotBet = bet; CW.sfx.click(); showBet(); } };
      $('payBtn').onclick = paytable;
      $('autoBtn').onclick = function () { auto = auto ? 0 : 10; $('autoBtn').setAttribute('aria-pressed', String(!!auto)); $('autoBtn').textContent = auto ? 'Stop (' + auto + ')' : 'Auto'; if (auto && !spinning) spin(); };
      $('spinBtn').onclick = function () { spin(); };
      function key(e) { if ((e.code === 'Space' || e.code === 'Enter') && !CW.modalOpen() && e.target.tagName !== 'BUTTON') { e.preventDefault(); spin(); } }
      document.addEventListener('keydown', key);

      function setAuto(n) { auto = n; $('autoBtn').setAttribute('aria-pressed', String(!!auto)); $('autoBtn').textContent = auto ? 'Stop (' + auto + ')' : 'Auto'; }
      function spin() {
        if (spinning || !alive) return;
        if (!free) {
          if (W.chips < bet) {
            setAuto(0);
            CW.toast(W.chips > 0 ? 'Not enough chips for that bet' : 'Out of chips', 'bad');
            if (W.chips < BETS[0]) { if (CW.run) CW.Run.gameOver('bust'); else CW.walletDialog(); }
            return;
          }
          W.chips -= bet; paid = true; CW.save();
        } else { free--; paid = false; }
        spinning = true; showBet();
        $('lines').innerHTML = ''; $('winBox').classList.remove('hot', 'mega');
        $('winAmt').textContent = free || $('freeBox').hidden === false ? $('winAmt').textContent : '0';
        document.querySelectorAll('.sym.hit').forEach(function (x) { x.classList.remove('hit'); });
        $('spinBtn').disabled = true;
        stops = L.spin(CW.rand);
        var res = L.evaluate(L.window(stops));
        var cell = $('reels').querySelector('.reel').clientHeight / 3;
        var done = 0;
        for (var r = 0; r < 5; r++) (function (r) {
          var extra = [], len = 14 + r * 5 + (free ? 0 : 0);
          for (var k = 0; k < len; k++) extra.push(CW.rand(L.SYM.length - 1));
          drawStrip(r, extra);
          var st = $('strip' + r);
          st.style.transition = 'none'; st.style.transform = 'translateY(0)';
          void st.offsetHeight;
          var dur = 0.65 + r * 0.22;
          st.style.transition = 'transform ' + dur + 's cubic-bezier(.3,.05,.25,1.12)';
          st.style.transform = 'translateY(' + (-len * cell) + 'px)';
          var tk = setInterval(CW.sfx.reel, 90);
          setTimeout(function () {
            clearInterval(tk);
            st.style.transition = 'none'; drawStrip(r); st.style.transform = 'translateY(0)';
            CW.sfx.chip();
            if (++done === 5) finish(res);
          }, dur * 1000 + 30);
        })(r);
      }
      function finish(res) {
        if (!alive) return;
        var wasPaid = paid;
        W.slotStops = stops;
        var win = res.win * bet / 10 + res.scatter * bet;
        if (win > 0) {
          W.chips += win; if (free || freeWin) freeWin += win;
          CW.recordWin(win - bet);
          drawLines(res);
          $('winAmt').textContent = CW.fmt(free || freeWin ? freeWin : win);
          $('winBox').classList.add(win >= bet * 20 ? 'mega' : 'hot');
          if (win >= bet * 20) { CW.sfx.big(); CW.toast('Big win! +' + CW.fmt(win)); } else CW.sfx.win();
        } else { if (!free && !freeWin) $('winAmt').textContent = '0'; }
        if (res.stars >= 3) {
          free += L.FREE; if (!freeWin) freeWin = win;
          CW.toast(L.FREE + ' free spins!');
          document.querySelectorAll('.s-star').forEach(function (x) { if (x.closest('.strip')) x.classList.add('hit'); });
        }
        $('freeBox').hidden = free === 0; $('freeN').textContent = free;
        CW.save();
        if (wasPaid) CW.stat('spins', 1);
        spinning = false; $('spinBtn').disabled = false; showBet();
        if (free > 0) { setTimeout(spin, 1100); return; }
        if (freeWin) { var fw = freeWin; freeWin = 0; setTimeout(function () { CW.toast('Free spins paid ' + CW.fmt(fw) + ' chips'); }, 200); }
        if (auto > 0) { setAuto(auto - 1); if (auto > 0) setTimeout(spin, win > 0 ? 1200 : 450); }
        if (CW.demo) setTimeout(spin, 1600);
      }
      function drawLines(res) {
        var svg = '', COLS = ['#ffd166', '#5ee0ff', '#ff7ab6', '#8bff8f', '#c59bff', '#ff9f5a', '#ffffff', '#7af0c8', '#ffb3c7', '#b0c4ff'];
        res.lines.forEach(function (w) {
          var ln = L.LINES[w.line], pts = ln.map(function (row, reel) { return (reel * 100 + 50) + ',' + (row * 100 + 50); }).join(' ');
          svg += '<polyline points="' + pts + '" fill="none" stroke="' + COLS[w.line] + '" stroke-width="7" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>';
          for (var i = 0; i < w.n; i++) { var c = $('strip' + i).children[ln[i]]; if (c) c.classList.add('hit'); }
        });
        $('lines').innerHTML = svg;
      }
      function paytable() {
        var rows = [6, 5, 4, 3, 2, 1, 0].map(function (i) {
          var p = L.PAY[i];
          return '<tr><td>' + sym(i) + '</td><td>' + NAMES[L.SYM[i]] + '</td><td>' + p.map(function (x) { return CW.fmt(x * bet / 10); }).join(' · ') + '</td></tr>';
        }).join('');
        CW.modal('<h2>Paytable</h2><p>Wins for 3 · 4 · 5 in a row from the left on a line, at your bet of ' + CW.fmt(bet) + '.</p>' +
          '<table class="paytab">' + rows + '<tr><td>' + sym(7) + '</td><td>Stars anywhere</td><td>' + [3, 4, 5].map(function (n) { return CW.fmt(L.SCATTER[n] * bet); }).join(' · ') + '<br><small>3+ stars: ' + L.FREE + ' free spins</small></td></tr></table>' +
          '<p class="tiny">Wild replaces every symbol except the star. Only the highest win per line counts; wins on different lines add up. Over many spins the machine pays back about 96% of bets, so in the long run the house wins, just like a real one.</p>', null);
      }
      if (CW.demo) setTimeout(spin, 600);
      return { destroy: function () { alive = false; setAuto(0); document.removeEventListener('keydown', key); CW.save(true); } };
    }
  };
  window.CWSlots.L = L;
})();
