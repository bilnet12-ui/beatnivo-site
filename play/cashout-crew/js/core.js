/* Cashout Crew: core (wallet, screens, dialogs, sound). Play money only. (c) Beatnivo Games */
(function () {
  'use strict';
  var CW = window.CW = {};
  var $ = CW.$ = function (id) { return document.getElementById(id); };
  CW.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  CW.fmt = function (n) { n = Math.floor(Number(n) || 0); return n.toLocaleString('en-US'); };
  CW.short = function (n) {
    n = Math.floor(Number(n) || 0);
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e4) return Math.round(n / 1e3) + 'K';
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(n);
  };
  CW.rand = function (n) { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n; };
  CW.shuffle = function (arr) { for (var i = arr.length - 1; i > 0; i--) { var j = CW.rand(i + 1), t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; };
  CW.cleanName = function (s) { return String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16); };
  CW.today = function () { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  CW.demo = BN.params.get('autoplay') === '1';

  var ICON = {
    back: '<path d="M15 18l-6-6 6-6"/>',
    gift: '<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18M12 8S10.5 3 8 3.5 7 8 12 8zm0 0s1.5-5 4-4.5S17 8 12 8z"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.8.2 5 2.6 5 5.8"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 3 2.5 15 0 18M12 3c-2.5 3-2.5 15 0 18"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20.5c0-3.9 3.1-7 7-7s7 3.1 7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    exit: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    ticket: '<path d="M3 8a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v2a2 2 0 0 0 0 4v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2a2 2 0 0 0 0-4z"/><path d="M14 7v2M14 11v2M14 15v2"/>',
    cart: '<circle cx="9" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.3"/><path d="M2.5 3h2.6l2.4 12h11.2l2-8H6.2"/>',
    clover: '<circle cx="9" cy="8.5" r="3.3"/><circle cx="15" cy="8.5" r="3.3"/><circle cx="12" cy="13.5" r="3.3"/><path d="M12 16.8c0 2.2-.8 3.6-2.5 4.7"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    umbrella: '<path d="M21 12a9 9 0 0 0-18 0z"/><path d="M12 12v7a2 2 0 0 0 4 0"/>',
    purse: '<path d="M4 9h16l-1.4 10.2a2 2 0 0 1-2 1.8H7.4a2 2 0 0 1-2-1.8z"/><path d="M8.5 9a3.5 3.5 0 0 1 7 0"/><path d="M12 13v3"/>',
    magnet: '<path d="M6 3v8a6 6 0 0 0 12 0V3"/><path d="M6 7h4M14 7h4M10 3v8a2 2 0 0 0 4 0V3"/>',
    shield: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    dice: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><circle cx="8.5" cy="8.5" r="1"/><circle cx="15.5" cy="15.5" r="1"/><circle cx="12" cy="12" r="1"/>'
  };
  CW.icon = function (n) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + (ICON[n] || '') + '</svg>'; };
  CW.chipSvg = function (color, label) {
    color = color || '#e8b931';
    return '<svg class="chipsvg" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="' + color + '"/>' +
      '<circle cx="20" cy="20" r="19" fill="none" stroke="#fff" stroke-width="5" stroke-dasharray="6 8.9" opacity=".9"/>' +
      '<circle cx="20" cy="20" r="12.5" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1.5" stroke-dasharray="2 2"/>' +
      (label ? '<text x="20" y="24.5" text-anchor="middle" font-size="' + (label.length > 3 ? 9 : 12) + '" font-weight="800" fill="#fff" font-family="system-ui,sans-serif">' + label + '</text>' : '') + '</svg>';
  };
  CW.CHIPS = [
    { v: 10, c: '#4a86c8' }, { v: 50, c: '#e04a3a' }, { v: 100, c: '#2f9a5f' }, { v: 500, c: '#6a4a94' },
    { v: 1000, c: '#e8a32e' }, { v: 5000, c: '#c94f7c' }, { v: 25000, c: '#3fb0a0' }
  ];
  CW.chipColor = function (v) { var c = CW.CHIPS[0].c; CW.CHIPS.forEach(function (x) { if (v >= x.v) c = x.c; }); return c; };
  CW.SEAT_COLORS = ['#fbf1df', '#5ee0ff', '#ff7ab6', '#8bff8f', '#c59bff', '#ff9f5a'];

  /* ---------- wallet (play money, saved through the platform; synced with a Beatnivo account) ---------- */
  var START = 5000;
  CW.loadWallet = function () {
    var w = BN.load('wallet', null);
    if (!w || typeof w !== 'object' || typeof w.chips !== 'number') w = { chips: START, daily: '', created: Date.now() };
    w.chips = Math.max(0, Math.floor(w.chips) || 0);
    w.stats = w.stats || { spins: 0, hands: 0, biggest: 0, won: 0, lost: 0, dailies: 0 };
    CW.W = CW.home = w;
    /* chips left at a table when the page was closed come back to the wallet */
    if (w.table && w.table.chips > 0) { var back = Math.floor(w.table.chips); w.chips += back; CW.pendingNote = 'Welcome back! ' + CW.fmt(back) + ' chips from your last table were returned to your wallet.'; }
    w.table = null;
    CW.save(true);
  };
  var saveT = 0;
  CW.save = function (now) {
    clearTimeout(saveT);
    var go = function () { BN.save('wallet', CW.home); if (!CW.run) BN.score(CW.total(), 'Chips'); };
    if (now) go(); else saveT = setTimeout(go, 400);
    CW.renderWallet();
  };
  CW.total = function () { return CW.W.chips + (CW.W.table ? CW.W.table.chips : 0); };
  CW.stat = function (k, v) { CW.W.stats[k] = (CW.W.stats[k] || 0) + v; if (CW.run && (k === 'spins' || k === 'hands') && CW.Run) setTimeout(CW.Run.round, 0); };
  CW.recordWin = function (net) {
    if (net > 0) { CW.stat('won', net); if (net > (CW.W.stats.biggest || 0)) CW.W.stats.biggest = net; if (net >= 1000) BN.happyTime(); }
    else if (net < 0) CW.stat('lost', -net);
  };
  CW.dailyReady = function () { return !CW.demo && !CW.run && CW.home.daily !== CW.today(); };
  CW.name = function () { return CW.cleanName((BN.account && BN.account.name) || CW.W.name || '') || 'Player'; };

  /* ---------- sound ---------- */
  var A = BN.audio;
  CW.sfx = {
    chip: function () { A.tone(1800, 0.04, 'triangle', 0.25); setTimeout(function () { A.tone(2400, 0.03, 'triangle', 0.18); }, 30); },
    card: function () { A.noise(0.06, 0.18); },
    tick: function () { A.tone(1200, 0.02, 'square', 0.08); },
    click: function () { A.tone(660, 0.04, 'triangle', 0.15); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { setTimeout(function () { A.tone(f, 0.16, 'triangle', 0.3); }, i * 90); }); },
    big: function () { [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { setTimeout(function () { A.tone(f, 0.18, 'square', 0.18); }, i * 100); }); },
    lose: function () { A.tone(300, 0.25, 'sawtooth', 0.12, 160); },
    reel: function () { A.tone(220, 0.05, 'square', 0.07); }
  };

  /* ---------- shell ---------- */
  var cur = null;
  CW.mountShell = function () {
    document.getElementById('app').innerHTML =
      '<header class="top">' +
      '<button class="ib" id="backBtn" aria-label="Back to the lobby" hidden>' + CW.icon('back') + '</button>' +
      '<div class="brand" id="brand"><span class="logo" aria-hidden="true">' + CW.chipSvg('#ff5b45') + '</span><span id="ttl">Cashout Crew</span><small id="sub"></small></div>' +
      '<button class="ib gift" id="giftBtn" aria-label="Daily free chips">' + CW.icon('gift') + '<span class="t">Daily spin</span></button>' +
      '<button class="wallet" id="walletBtn" aria-label="Your play chips">' + CW.chipSvg('#e8a321') + '<span id="wal">0</span></button>' +
      '</header>' +
      '<main id="view"></main>' +
      '<div class="ov" id="ov" hidden><div class="pn" id="pn" role="dialog" aria-modal="true"></div></div>' +
      '<div class="toast" id="toast" role="status" aria-live="polite"></div>';
    $('backBtn').onclick = function () { if (cur && cur.back) cur.back(); };
    $('giftBtn').onclick = function () { CW.dailyDialog(); };
    $('walletBtn').onclick = function () { CW.walletDialog(); };
    CW.renderWallet();
  };
  var shownTotal = null, walAnim = 0;
  CW.renderWallet = function () {
    if (!$('wal') || !CW.W) return;
    var target = CW.total();
    if (shownTotal === null || Math.abs(target - shownTotal) < 2) { shownTotal = target; $('wal').textContent = CW.fmt(target); }
    else {
      cancelAnimationFrame(walAnim);
      var from = shownTotal, t0 = performance.now();
      var step = function (t) {
        var k = Math.min(1, (t - t0) / 600); k = 1 - Math.pow(1 - k, 3);
        shownTotal = Math.round(from + (target - from) * k);
        $('wal').textContent = CW.fmt(shownTotal);
        if (k < 1) walAnim = requestAnimationFrame(step);
      };
      walAnim = requestAnimationFrame(step);
      $('walletBtn').classList.remove('up', 'down'); void $('walletBtn').offsetWidth;
      $('walletBtn').classList.add(target > from ? 'up' : 'down');
    }
    $('giftBtn').classList.toggle('ready', CW.dailyReady());
  };
  /* screen = { title, sub, back(), mount(el), unmount() } */
  CW.go = function (screen) {
    if (cur && cur.unmount) try { cur.unmount(); } catch (e) { console.error(e); }
    cur = screen;
    CW.closeModal();
    var v = $('view'); v.innerHTML = ''; v.className = screen.cls || '';
    $('ttl').textContent = screen.title || 'Cashout Crew';
    $('sub').textContent = screen.sub || '';
    $('backBtn').hidden = !screen.back;
    $('brand').classList.toggle('home', !screen.back);
    screen.mount(v);
    v.scrollTop = 0;
  };
  CW.setSub = function (s) { $('sub').textContent = s || ''; };

  /* ---------- dialogs ---------- */
  var modalAct = null;
  CW.modal = function (html, onAct, opts) {
    opts = opts || {};
    $('pn').innerHTML = (opts.closable === false ? '' : '<button class="x" data-act="close" aria-label="Close">' + CW.icon('x') + '</button>') + html;
    $('pn').className = 'pn' + (opts.cls ? ' ' + opts.cls : '');
    $('ov').hidden = false;
    modalAct = onAct || null;
    $('ov').dataset.closable = opts.closable === false ? '0' : '1';
    var f = $('pn').querySelector('[data-focus]'); if (f && !BN.touch) f.focus();
  };
  CW.closeModal = function () { $('ov').hidden = true; $('pn').innerHTML = ''; modalAct = null; };
  CW.modalOpen = function () { return !$('ov').hidden; };
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('#ov [data-act]');
    if (b) {
      var a = b.getAttribute('data-act');
      if (a === 'close') { CW.closeModal(); return; }
      if (modalAct) modalAct(a, b);
    } else if (e.target.id === 'ov' && $('ov').dataset.closable === '1') CW.closeModal();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('ov').hidden && $('ov').dataset.closable === '1') CW.closeModal(); });

  var toastT = 0;
  CW.toast = function (msg, kind) {
    var t = $('toast'); if (!t) return;
    t.textContent = msg; t.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastT); toastT = setTimeout(function () { t.className = 'toast'; }, 2600);
  };

  /* ---------- wallet dialog ---------- */
  CW.REFILL = 1000;
  CW.walletDialog = function () {
    if (CW.run) { CW.Run.dialog(); return; }
    var s = CW.W.stats, canRefill = CW.total() < 100 && Date.now() - (CW.W.refillAt || 0) > 3600e3;
    CW.modal('<div class="tag">Your wallet</div><h2>' + CW.fmt(CW.total()) + ' chips</h2>' +
      '<p>Cashout Crew uses <b>play money only</b>. Chips are free, can never be bought and are never worth real money. They are just for fun.</p>' +
      '<div class="stats"><div><b>' + CW.fmt(s.biggest || 0) + '</b><small>Biggest win</small></div><div><b>' + CW.fmt(s.hands || 0) + '</b><small>Hands played</small></div><div><b>' + CW.fmt(s.spins || 0) + '</b><small>Spins</small></div></div>' +
      (CW.W.table ? '<p class="tiny">' + CW.fmt(CW.W.table.chips) + ' of them are on the table right now.</p>' : '') +
      '<div class="stack">' +
      (CW.dailyReady() ? '<button class="b" data-act="daily" data-focus>' + CW.icon('gift') + 'Spin the daily wheel</button>' : '') +
      (CW.total() < 100 ? (canRefill ? '<button class="b alt" data-act="refill">Out of chips? Get ' + CW.fmt(CW.REFILL) + ' free</button>' : '<p class="tiny">Out of chips? A free top-up is available once an hour, and the daily wheel resets at midnight.</p>') : '') +
      '</div>' +
      '<p class="tiny">' + (BN.account ? 'Signed in as <b>' + CW.esc(BN.account.name) + '</b>: your chips follow your Beatnivo account.' : 'Chips are saved on this device. Sign in to Beatnivo to keep them on all your devices.') + '</p>',
      function (a) {
        if (a === 'daily') CW.dailyDialog();
        if (a === 'refill') { CW.W.chips += CW.REFILL; CW.W.refillAt = Date.now(); CW.save(true); CW.sfx.win(); CW.closeModal(); CW.toast('+' + CW.fmt(CW.REFILL) + ' free chips'); }
      });
  };

  /* ---------- daily wheel: one free spin per calendar day, no streaks, nothing lost by skipping a day ---------- */
  var PRIZES = [1000, 2500, 1500, 5000, 1000, 2000, 1500, 10000, 1000, 3000, 2000, 1500];
  var PCOL = ['#ff5b45', '#3b2a55', '#4fc7b0', '#ffc23d', '#ff5b45', '#3b2a55', '#4fc7b0', '#8fd16a', '#ff5b45', '#3b2a55', '#4fc7b0', '#d8903a'];
  var PW = [14, 7, 12, 3, 14, 9, 12, 1, 14, 5, 9, 12]; /* weights */
  function wheelSvg() {
    var n = PRIZES.length, s = '', r = 140;
    for (var i = 0; i < n; i++) {
      var a0 = (i / n) * Math.PI * 2 - Math.PI / 2 - Math.PI / n, a1 = a0 + Math.PI * 2 / n;
      var x0 = 150 + r * Math.cos(a0), y0 = 150 + r * Math.sin(a0), x1 = 150 + r * Math.cos(a1), y1 = 150 + r * Math.sin(a1);
      s += '<path d="M150 150L' + x0.toFixed(1) + ' ' + y0.toFixed(1) + 'A' + r + ' ' + r + ' 0 0 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'Z" fill="' + PCOL[i] + '" stroke="#0e0a10" stroke-width="2"/>';
      var am = (a0 + a1) / 2 * 180 / Math.PI;
      s += '<text transform="rotate(' + (am + 90).toFixed(1) + ' 150 150)" x="150" y="40" text-anchor="middle" font-size="' + (PRIZES[i] >= 10000 ? 17 : 19) + '" fill="#fbf1df" stroke="#0e0a10" stroke-width="3" paint-order="stroke" font-family="Bungee,system-ui,sans-serif">' + CW.short(PRIZES[i]) + '</text>';
    }
    return '<svg viewBox="0 0 300 300" class="dw"><circle cx="150" cy="150" r="148" fill="#0e0a10"/><g id="dwg">' + s + '</g>' +
      '<circle cx="150" cy="150" r="146" fill="none" stroke="#fbf1df" stroke-width="4"/>' +
      '<circle cx="150" cy="150" r="30" fill="#0e0a10" stroke="#fbf1df" stroke-width="4"/><text x="150" y="157" text-anchor="middle" font-size="18" fill="#fbf1df" font-family="Bungee,system-ui,sans-serif">FREE</text></svg>';
  }
  CW.dailyDialog = function () {
    if (CW.run) { CW.toast('The daily spin waits until you leave the run'); return; }
    if (!CW.dailyReady()) {
      CW.modal('<div class="tag">Daily spin</div><h2>See you tomorrow!</h2><p>You have already spun the wheel today. It resets at midnight. There are no streaks, so missing a day never costs you anything.</p>' +
        '<div class="stack"><button class="b" data-act="close" data-focus>OK</button></div>');
      return;
    }
    CW.modal('<div class="tag">Daily spin</div><h2>Free chips, once a day</h2>' +
      '<div class="dwbox"><div class="dwpin" aria-hidden="true"></div>' + wheelSvg() + '</div>' +
      '<div class="stack"><button class="b" data-act="spin" id="dwBtn" data-focus>Spin the wheel</button></div>' +
      '<p class="tiny">No streaks and nothing to lose: come back when you like.</p>',
      function (a) {
        if (a !== 'spin' || !CW.dailyReady()) return;
        var tot = PW.reduce(function (x, y) { return x + y; }, 0), r = CW.rand(tot), i = 0;
        while (r >= PW[i]) { r -= PW[i]; i++; }
        var prize = PRIZES[i];
        CW.W.daily = CW.today(); CW.W.chips += prize; CW.stat('dailies', 1); BN.save('wallet', CW.home);
        $('dwBtn').disabled = true; $('ov').dataset.closable = '0';
        var g = $('dwg'), deg = 360 * 6 - i * (360 / PRIZES.length) + (CW.rand(20) - 10) * 0.8, t0 = performance.now(), last = -1;
        g.style.transformOrigin = '150px 150px';
        var step = function (t) {
          var k = Math.min(1, (t - t0) / 4200), e = 1 - Math.pow(1 - k, 4), d = deg * e;
          g.style.transform = 'rotate(' + d + 'deg)';
          var seg = Math.floor((d + 15) / 30); if (seg !== last) { last = seg; CW.sfx.tick(); }
          if (k < 1) requestAnimationFrame(step);
          else {
            CW.sfx.win(); CW.save(true); $('ov').dataset.closable = '1';
            $('dwBtn').outerHTML = '<div class="prize">+' + CW.fmt(prize) + ' chips</div><button class="b" data-act="close" data-focus>Let\'s play</button>';
          }
        };
        requestAnimationFrame(step);
      }, { cls: 'daily' });
  };

  /* chip value picker shared by the tables */
  CW.chipPicker = function (values, sel) {
    return '<div class="chips" role="radiogroup" aria-label="Chip value">' + values.map(function (v) {
      return '<button class="chipbtn' + (v === sel ? ' on' : '') + '" data-chip="' + v + '" role="radio" aria-checked="' + (v === sel) + '" aria-label="' + v + ' chips">' + CW.chipSvg(CW.chipColor(v), CW.short(v)) + '</button>';
    }).join('') + '</div>';
  };
  /* stacked chips showing an amount */
  CW.stack = function (amount, color) {
    if (!amount) return '';
    return '<span class="stk">' + CW.chipSvg(color || CW.chipColor(amount)) + '<b>' + CW.short(amount) + '</b></span>';
  };
})();
