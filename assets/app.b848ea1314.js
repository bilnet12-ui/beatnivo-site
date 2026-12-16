window.BN_ICONS="/assets/icons.b5b2fdee76.svg";window.BN_CATALOG="/data/catalog.json?v=6565fe5f9f";window.BN_ACCOUNT={"url":"https://rozbthuxamlavjucnsgo.supabase.co","anonKey":"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJvemJ0aHV4YW1sYXZqdWNuc2dvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY0MTk3MjQsImV4cCI6MjExMTk5NTcyNH0.UAZ9gHCfU1JT7M0uu9GcvYOyGy37nwfmKhroDUr07U0","storageKey":"mv:account","sdk":"/studio/lib/supabase.js"};
/* Shared between the Node build and the browser. Plain ES5, no dependencies. */
(function (root) {
  'use strict';
  var MP_LABELS = {
    twoPlayer: { short: '2P', long: 'Two players', icon: 'users' },
    coop: { short: 'Co-op', long: 'Co-op', icon: 'handshake' },
    local: { short: 'Local', long: 'Local multiplayer', icon: 'gamepad-2' },
    online: { short: 'Online', long: 'Online multiplayer', icon: 'globe' }
  };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function icon(name, cls) {
    return '<svg class="i' + (cls ? ' ' + cls : '') + '" aria-hidden="true" focusable="false"><use href="' + root.BN_ICONS + '#i-' + name + '"></use></svg>';
  }
  /* most specific multiplayer badge for a card: co-op > 2P > online > local */
  function mpBadge(g) {
    var m = g.mp || {};
    var k = m.coop ? 'coop' : m.twoPlayer ? 'twoPlayer' : m.online ? 'online' : m.local ? 'local' : null;
    return k ? MP_LABELS[k] : null;
  }
  function mpText(g) {
    var m = g.mp || {};
    if (m.coop) return 'Co-op' + (m.maxPlayers ? (m.minPlayers === m.maxPlayers ? ' · ' + m.maxPlayers + ' players' : ' 1–' + m.maxPlayers) : '');
    if (m.twoPlayer) return '2 players';
    if (m.online) return 'Online';
    if (m.local) return 'Local multiplayer';
    return '';
  }
  function isMulti(g) { var m = g.mp || {}; return !!(m.local || m.online || m.coop || m.twoPlayer); }
  /* the play triangle from the logo, used as a small recurring mark */
  var TRI = '<svg class="tri" viewBox="0 0 10 10" aria-hidden="true" focusable="false"><path d="M2.2 1.3 8.6 5 2.2 8.7Z" fill="currentColor"/></svg>';
  /* ---------- who plays and how: shown on every card and on the game page ---------- */
  var DIFF = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
  function mode(g) { var m = g.mp || {}; return m.coop ? 'coop' : (m.twoPlayer || m.local || m.online) ? 'versus' : null; }
  function players(g) {
    var m = g.mp || {}, max = m.maxPlayers || (isMulti(g) ? 2 : 1), min = m.minPlayers || 1;
    return min === max ? String(max) : min + '–' + max;
  }
  function playersText(g) { var p = players(g); return p + (p === '1' ? ' player' : ' players'); }
  function deviceText(g, long) {
    var d = (g.mp || {}).sameDevice;
    if (!d) return '';
    return d === 'keyboard' ? (long ? 'Same keyboard' : 'One keyboard') : (long ? 'Same screen, take turns' : 'One screen');
  }
  /* small chips: players + mode, same device, play time, difficulty */
  function factsHTML(g, long) {
    var md = mode(g), out = '';
    out += '<span class="fact fact--' + (md || 'solo') + '">' + icon(md === 'coop' ? 'handshake' : md === 'versus' ? 'zap' : 'user') +
      esc(md ? (long ? playersText(g) + ' · ' + (md === 'coop' ? 'Co-op' : 'Versus') : players(g) + 'P ' + (md === 'coop' ? 'Co-op' : 'Versus')) : (long ? '1 player' : 'Solo')) + '</span>';
    var dv = deviceText(g, long);
    if (dv) out += '<span class="fact">' + icon((g.mp || {}).sameDevice === 'keyboard' ? 'keyboard' : 'monitor') + esc(dv) + '</span>';
    if (long) {
      if (g.playTime) out += '<span class="fact">' + icon('clock') + 'About ' + g.playTime + ' min a round</span>';
      if (g.difficulty) out += '<span class="fact fact--d" data-d="' + esc(g.difficulty) + '">' + esc(DIFF[g.difficulty]) + '</span>';
    }
    return out;
  }
  function cardHTML(g, opts) {
    opts = opts || {};
    var id = esc(g.id);
    var v = g.mv ? '?v=' + esc(g.mv) : '';
    var srcset = '/media/' + id + '/thumb-sm.webp' + v + ' 400w, /media/' + id + '/thumb.webp' + v + ' 640w' + (opts.xl ? ', /media/' + id + '/cover.webp' + v + ' 1280w' : '');
    var sizes = opts.xl ? '(max-width: 1023px) 100vw, 40vw' : '(max-width: 560px) 50vw, 280px';
    var img = '<img src="/media/' + id + '/thumb.webp' + v + '" srcset="' + srcset + '" sizes="' + sizes + '" width="640" height="360"' +
      (opts.eager ? ' fetchpriority="high"' : ' loading="lazy"') + ' decoding="async" alt="">';
    var cat = (g.categories || [])[0] || '';
    var meta = '<span class="card__cat" data-c="' + esc(cat) + '">' + esc(g.catName || '') + '</span>';
    if (g.playTime) meta += '<span class="card__dot">·</span><span class="card__time" title="About ' + g.playTime + ' minutes a round">' + icon('clock') + g.playTime + ' min</span>';
    if (g.difficulty) meta += '<span class="card__dot">·</span><span class="card__diff" data-d="' + esc(g.difficulty) + '">' + esc(DIFF[g.difficulty]) + '</span>';
    if (!g.mobile) meta += '<span class="card__desk" title="Needs a keyboard. Best on desktop.">' + icon('monitor') + '<span class="sr-only">Desktop</span></span>';
    var badges = (g.original ? '<span class="badge badge--orig">' + TRI + 'Original</span>' : '') + (g.isNew ? '<span class="badge badge--new">New</span>' : '');
    var md = mode(g);
    return '<article class="card' + (opts.xl ? ' card--xl' : '') + '" data-id="' + id + '" data-cats="' + esc((g.categories || []).join(' ')) + (isMulti(g) ? ' multiplayer' : '') + (md ? ' ' + (md === 'coop' ? 'co-op' : 'versus') : '') + '"' + (g.video ? ' data-video="' + esc(g.video) + '"' : '') + '>' +
      '<a class="card__link" href="/game/' + id + '/">' +
      '<span class="card__media">' + img + (badges ? '<span class="card__badges">' + badges + '</span>' : '') + '<span class="card__play" aria-hidden="true">' + TRI + '</span></span>' +
      '<span class="card__body"><span class="card__title">' + esc(g.title) + '</span><span class="card__meta">' + meta + '</span>' +
      '<span class="card__facts">' + factsHTML(g) + '</span>' +
      (opts.xl ? '<span class="card__desc">' + esc(g.description) + '</span>' : '') + '</span></a>' +
      '<button class="card__fav" type="button" aria-pressed="false" aria-label="Add ' + esc(g.title) + ' to favorites" title="Favorite">' + icon('heart') + '</button>' +
      '</article>';
  }

  /* ---------- daily and weekly picks: the same result in the build and in every browser on the same day ---------- */
  function dayNumber(d) { d = d || new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 6e4) / 864e5); }
  function weekNumber(d) { return Math.floor((dayNumber(d) + 3) / 7); } /* weeks start on Monday */
  function strHash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rotate(list, n, salt) {
    if (!list.length) return null;
    var sorted = list.slice().sort(function (a, b) { return strHash(salt + a.id) - strHash(salt + b.id); });
    var cycle = Math.floor(n / sorted.length), seq = sorted.slice();
    /* reshuffle every full cycle so the order is not the same each time round */
    seq.sort(function (a, b) { return strHash(salt + cycle + a.id) - strHash(salt + cycle + b.id); });
    return seq[((n % seq.length) + seq.length) % seq.length];
  }
  function dailyGame(games, day) { return rotate(games.filter(function (g) { return g.scoreLabel && g.mobile; }), day, 'd'); }
  function weeklyGame(games, week) { return rotate(games.filter(function (g) { return g.mp && g.mp.sameDevice === 'keyboard'; }), week, 'w'); }
  function todayHTML(g) {
    if (!g) return '';
    var id = esc(g.id), v = g.mv ? '?v=' + esc(g.mv) : '';
    return '<a class="today__media" href="/game/' + id + '/" tabindex="-1" aria-hidden="true"><img src="/media/' + id + '/thumb.webp' + v + '" srcset="/media/' + id + '/thumb.webp' + v + ' 640w, /media/' + id + '/cover.webp' + v + ' 1280w" sizes="(max-width: 1023px) 100vw, 420px" width="640" height="360" fetchpriority="high" decoding="async" alt=""></a>' +
      '<div class="today__body"><span class="today__k">' + icon('flame') + 'Game of the day</span>' +
      '<h2 class="today__t" id="today-h"><a href="/game/' + id + '/">' + esc(g.title) + '</a></h2>' +
      '<p class="today__d">' + esc(g.description) + '</p>' +
      '<div class="facts">' + factsHTML(g) + (g.playTime ? '<span class="fact">' + icon('clock') + g.playTime + ' min</span>' : '') + (g.difficulty ? '<span class="fact fact--d" data-d="' + esc(g.difficulty) + '">' + esc(DIFF[g.difficulty]) + '</span>' : '') + '</div>' +
      '<a class="btn btn--sun today__play" href="/game/' + id + '/">' + icon('play') + 'Play now</a></div>';
  }

  /* ---------- search ---------- */
  function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
  /* Damerau-Levenshtein distance with early exit */
  function dist(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (j = 0; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) {
      var rowMin = 1e9;
      for (j = 1; j <= b.length; j++) {
        var c = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        if (d[i][j] < rowMin) rowMin = d[i][j];
      }
      if (rowMin > max) return max + 1;
    }
    return d[a.length][b.length];
  }
  function wordScore(q, words) {
    var best = 0;
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (w === q) return 1;
      if (w.indexOf(q) === 0) best = Math.max(best, 0.85);
      else if (q.length >= 3 && w.indexOf(q) > 0) best = Math.max(best, 0.6);
      else if (q.length >= 4) {
        var max = q.length >= 7 ? 2 : 1;
        var pre = w.slice(0, Math.max(q.length, Math.min(w.length, q.length + 1)));
        var dd = Math.min(dist(q, w, max), dist(q, pre, max));
        if (dd <= max) best = Math.max(best, 0.55 - dd * 0.12);
      }
    }
    return best;
  }
  /* index: [{id, title, words:{title:[], cat:[], tag:[]}}] */
  function buildIndex(games, cats) {
    return games.map(function (g) {
      return {
        g: g,
        title: norm(g.title).split(' '),
        cat: [].concat.apply([], (g.categories || []).map(function (c) { return norm((cats[c] && cats[c].name) || c).split(' '); })),
        tag: [].concat.apply([], (g.tags || []).map(function (t) { return norm(t).split(' '); }))
      };
    });
  }
  function search(index, query) {
    var q = norm(query); if (!q) return [];
    var full = q.replace(/ /g, '');
    var terms = q.split(' ');
    var res = [];
    index.forEach(function (it) {
      var total = 0;
      for (var i = 0; i < terms.length; i++) {
        var t = terms[i];
        var s = Math.max(wordScore(t, it.title) * 3, wordScore(t, it.cat) * 2, wordScore(t, it.tag) * 1.5);
        if (!s) return;
        total += s;
      }
      if (norm(it.g.title).replace(/ /g, '').indexOf(full) === 0) total += 2;
      res.push({ g: it.g, s: total });
    });
    res.sort(function (a, b) { return b.s - a.s || a.g.title.localeCompare(b.g.title); });
    return res.map(function (r) { return r.g; });
  }

  var api = { dayNumber: dayNumber, weekNumber: weekNumber, dailyGame: dailyGame, weeklyGame: weeklyGame, todayHTML: todayHTML, mode: mode, players: players, playersText: playersText, deviceText: deviceText, factsHTML: factsHTML, DIFF: DIFF, esc: esc, icon: icon, TRI: TRI, cardHTML: cardHTML, mpText: mpText, isMulti: isMulti, mpBadge: mpBadge, MP_LABELS: MP_LABELS, norm: norm, dist: dist, buildIndex: buildIndex, search: search };
  root.BNShared = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

/* Beatnivo Games — site script (runs on every page) */
(function () {
  'use strict';
  var S = window.BNShared;
  var $ = function (sel, el) { return (el || document).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };

  /* ---------- safe local storage ---------- */
  var store = {
    get: function (k, def, check) {
      try {
        var v = JSON.parse(localStorage.getItem('bn:' + k));
        if (v == null) return def;
        return check && !check(v) ? def : v;
      } catch (e) { return def; }
    },
    set: function (k, v) { try { localStorage.setItem('bn:' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem('bn:' + k); } catch (e) { /* ignore */ } }
  };
  var isArr = Array.isArray;
  var isObj = function (v) { return v && typeof v === 'object' && !isArr(v); };

  var catalog = null, byId = {}, ready = [];
  function onCatalog(fn) { if (catalog) fn(catalog); else ready.push(fn); }

  var BNApp = window.BNApp = { store: store, onCatalog: onCatalog, $: $, toast: toast, track: track };

  /* ---------- favorites & history ---------- */
  function favs() { return store.get('favs', [], isArr).filter(function (id) { return typeof id === 'string' && (!catalog || byId[id]); }); }
  function isFav(id) { return favs().indexOf(id) >= 0; }
  function toggleFav(id) {
    var f = favs(), i = f.indexOf(id);
    if (i >= 0) f.splice(i, 1); else f.unshift(id);
    store.set('favs', f.slice(0, 200));
    syncFavButtons();
    renderDynamic();
    var g = byId[id];
    toast(i >= 0 ? 'Removed from favorites' : (g ? g.title + ' added to favorites' : 'Added to favorites'));
    return i < 0;
  }
  function history() {
    return store.get('history', [], isArr).filter(function (h) { return isObj(h) && typeof h.id === 'string' && (!catalog || byId[h.id]); });
  }
  BNApp.favs = favs; BNApp.isFav = isFav; BNApp.toggleFav = toggleFav; BNApp.history = history;
  BNApp.recordPlay = function (id, seconds, started) {
    var h = history(), now = Date.now(), e = null;
    for (var i = 0; i < h.length; i++) if (h[i].id === id) { e = h.splice(i, 1)[0]; break; }
    if (!e && started && BNApp.addPoints) BNApp.addPoints(NEW_GAME_PTS); /* first time in a game */
    e = e || { id: id, first: now, plays: 0, secs: 0 };
    if (started) e.plays = (e.plays || 0) + 1;
    e.secs = Math.min(1e7, (e.secs || 0) + Math.max(0, Math.round(seconds || 0)));
    e.last = now;
    h.unshift(e);
    store.set('history', h.slice(0, 60));
    if (started && catalog) {
      var wk = S.weekNumber(), wg = S.weeklyGame(catalog.games, wk);
      if (wg && wg.id === id) {
        var w = store.get('weekly', null, isObj);
        if (!w || w.w !== wk || w.id !== id) w = { w: wk, id: id, n: 0 };
        w.n = Math.min(99, (w.n || 0) + 1);
        store.set('weekly', w);
        if (w.n >= WEEKLY_GOAL) { var done = store.get('weeklyDone', [], isArr); if (done.indexOf(wk) < 0) { done.push(wk); store.set('weeklyDone', done.slice(-60)); } }
      }
    }
  };
  /* ---------- points: earned by playing (10 a minute, 20 for a game you never played) ---------- */
  var NEW_GAME_PTS = 20;
  function points() { var p = store.get('points', null, isObj); return p && typeof p.n === 'number' && p.n > 0 ? Math.floor(p.n) : 0; }
  var ptsEl = null;
  function fmtPts(n) { return n >= 1e6 ? (Math.floor(n / 1e5) / 10) + 'M' : n >= 1e4 ? (Math.floor(n / 100) / 10) + 'k' : String(n); }
  function paintPoints(gain) {
    if (!ptsEl) {
      var top = $('.top'); if (!top) return;
      ptsEl = document.createElement('span');
      ptsEl.className = 'pts'; ptsEl.setAttribute('role', 'status');
      ptsEl.innerHTML = '<svg class="pts__i" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg><b class="pts__n"></b>';
      var acct = $('#acctBtn', top);
      top.insertBefore(ptsEl, acct || null);
    }
    var n = points();
    $('.pts__n', ptsEl).textContent = fmtPts(n);
    ptsEl.title = n.toLocaleString('en-GB') + ' points. Play games to earn more.';
    ptsEl.setAttribute('aria-label', n + ' points');
    if (gain > 0) {
      var f = document.createElement('i');
      f.className = 'pts__plus'; f.textContent = '+' + gain;
      ptsEl.appendChild(f);
      ptsEl.classList.remove('is-gain'); void ptsEl.offsetWidth; ptsEl.classList.add('is-gain');
      setTimeout(function () { f.remove(); }, 1400);
    }
  }
  BNApp.points = points;
  BNApp.addPoints = function (n) {
    n = Math.round(Number(n) || 0); if (n <= 0 || n > 1000) return;
    store.set('points', { n: Math.min(1e9, points() + n) });
    paintPoints(n);
  };
  paintPoints(0);
  window.addEventListener('storage', function (e) { if (e.key === 'bn:points') paintPoints(0); });
  document.addEventListener('bn:progress', function () { paintPoints(0); });

  /* ---------- home: game of the day, popular, challenges, records and badges ---------- */
  var WEEKLY_GOAL = 3;
  function scores() { return store.get('scores', {}, isObj); }
  function fmtScore(v) { return typeof v === 'number' ? (Math.round(v * 100) / 100).toLocaleString('en-GB') : S.esc(v); }
  function badges() {
    var h = history(), sc = scores(), recs = Object.keys(sc).filter(function (id) { return byId[id]; });
    var multi = h.filter(function (e) { return byId[e.id] && S.isMulti(byId[e.id]); }).length;
    var daily = store.get('dailyDone', [], isArr).length, weekly = store.get('weeklyDone', [], isArr).length;
    return [
      { icon: 'play', name: 'First game', how: 'Play any game', got: h.length >= 1 },
      { icon: 'compass', name: 'Explorer', how: 'Play 5 different games', got: h.length >= 5, p: Math.min(h.length, 5) + '/5' },
      { icon: 'users-round', name: 'Better together', how: 'Play 3 two-player games', got: multi >= 3, p: Math.min(multi, 3) + '/3' },
      { icon: 'trophy', name: 'Record breaker', how: 'Set 3 personal records', got: recs.length >= 3, p: Math.min(recs.length, 3) + '/3' },
      { icon: 'flame', name: 'Daily player', how: 'Finish a daily challenge', got: daily >= 1 },
      { icon: 'sparkles', name: 'Weekly hero', how: 'Finish a weekly challenge', got: weekly >= 1 }
    ];
  }
  BNApp.badges = badges;
  function renderHome() {
    var todayEl = $('#today');
    if (!$('#challenges')) return;
    var day = S.dayNumber(), g = S.dailyGame(catalog.games, day);
    if (g && todayEl && todayEl.querySelector('.today__t a') && todayEl.querySelector('.today__t a').getAttribute('href') !== '/game/' + g.id + '/') todayEl.innerHTML = S.todayHTML(g);
    // Popular: only with real, site-wide play counts. Until then the row stays "Top picks".
    var pop = catalog.popular ? catList(popularIds()) : [], picks = $('#picks');
    if (picks && pop.length >= ((catalog.popular && catalog.popular.minGamesWithData) || 4)) {
      $('#picks-h span').textContent = 'Popular now';
      var note = $('.sec__note', picks); if (note) note.textContent = 'Most played this week';
      var more = $('.railmore', picks);
      $('.grid', picks).innerHTML = cardsHTML(pop.slice(0, 12));
      if (more) $('.grid', picks).appendChild(more);
    }
    // daily challenge: set a personal record in today's game
    var sc = scores(), rec = g && sc[g.id], doneToday = !!(rec && rec.at && S.dayNumber(new Date(rec.at)) === day);
    if (doneToday) { var dd = store.get('dailyDone', [], isArr); if (dd.indexOf(day) < 0) { dd.push(day); store.set('dailyDone', dd.slice(-60)); } }
    var el = $('[data-chal="daily"]');
    if (el && g) el.innerHTML = '<a class="chal__g" href="/game/' + S.esc(g.id) + '/"><img src="/media/' + S.esc(g.id) + '/thumb-sm.webp?v=' + S.esc(g.mv) + '" width="400" height="225" alt="" loading="lazy"><span><b>' + S.esc(g.title) + '</b><small>' + S.esc(g.scoreLabel || 'Best score') + (rec ? ': your best is ' + fmtScore(rec.value) : '') + '</small></span></a>' +
      '<p>' + (doneToday ? S.icon('check') + 'Done. You set a new record today. Come back tomorrow for a new game.' : 'Beat your personal record in today\'s game. A new game every day.') + '</p>' +
      (doneToday ? '' : '<a class="btn btn--sm" href="/game/' + S.esc(g.id) + '/">' + S.icon('play') + 'Take the challenge</a>');
    // weekly: play the week's two-player game a few times
    var wk = S.weekNumber(), wg = S.weeklyGame(catalog.games, wk), w = store.get('weekly', null, isObj);
    var n = w && w.w === wk && wg && w.id === wg.id ? w.n : 0;
    el = $('[data-chal="weekly"]');
    if (el && wg) el.innerHTML = '<a class="chal__g" href="/game/' + S.esc(wg.id) + '/"><img src="/media/' + S.esc(wg.id) + '/thumb-sm.webp?v=' + S.esc(wg.mv) + '" width="400" height="225" alt="" loading="lazy"><span><b>' + S.esc(wg.title) + '</b><small>' + S.factsHTML(wg) + '</small></span></a>' +
      '<p>Grab a friend and play ' + WEEKLY_GOAL + ' rounds this week. New game every Monday.</p>' +
      '<div class="meter" role="progressbar" aria-label="Weekly challenge" aria-valuemin="0" aria-valuemax="' + WEEKLY_GOAL + '" aria-valuenow="' + Math.min(n, WEEKLY_GOAL) + '"><span></span></div>' +
      '<p class="chal__p">' + (n >= WEEKLY_GOAL ? S.icon('check') + 'Challenge done this week' : Math.min(n, WEEKLY_GOAL) + ' of ' + WEEKLY_GOAL + ' rounds played') + '</p>';
    var bar = el && $('.meter span', el); if (bar) bar.style.width = Math.round(Math.min(n, WEEKLY_GOAL) / WEEKLY_GOAL * 100) + '%'; /* CSP: no inline style attributes */
    // personal records and badges
    el = $('[data-chal="me"]');
    if (el) {
      var ids = Object.keys(sc).filter(function (id) { return byId[id] && sc[id] && sc[id].value != null; }).sort(function (a, b) { return (sc[b].at || 0) - (sc[a].at || 0); });
      var recHTML = ids.length ? '<ul class="recs">' + ids.slice(0, 4).map(function (id) { return '<li><a href="/game/' + S.esc(id) + '/">' + S.esc(byId[id].title) + '</a><span>' + S.esc(sc[id].label || 'Best') + '</span><b>' + fmtScore(sc[id].value) + '</b></li>'; }).join('') + '</ul>'
        : '<p class="muted">No records yet. Play a game with a score and your best results show up here.</p>';
      var b = badges(), got = b.filter(function (x) { return x.got; }).length;
      el.innerHTML = recHTML + '<p class="chal__p">' + got + ' of ' + b.length + ' badges</p><ul class="bdg">' + b.map(function (x) {
        return '<li class="bdg__i' + (x.got ? ' is-got' : '') + '" title="' + S.esc(x.name + ': ' + x.how) + '">' + S.icon(x.icon) + '<span class="sr-only">' + S.esc(x.name + ', ' + (x.got ? 'earned' : 'locked: ' + x.how)) + '</span><small aria-hidden="true">' + S.esc(x.got ? x.name : (x.p || 'Locked')) + '</small></li>';
      }).join('') + '</ul>';
    }
  }
  function hasSave(id) { var s = store.get('save:' + id, null, isObj); return !!(s && Object.keys(s).length); }

  function syncFavButtons() {
    var f = favs();
    $$('.card__fav').forEach(function (b) {
      var card = b.closest('.card'), id = card && card.getAttribute('data-id'), on = f.indexOf(id) >= 0;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      var t = card.querySelector('.card__title');
      b.setAttribute('aria-label', (on ? 'Remove ' : 'Add ') + (t ? t.textContent : 'game') + (on ? ' from favorites' : ' to favorites'));
    });
    var fb = $('#favBtn'); if (fb) fb.setAttribute('aria-pressed', f.indexOf(fb.closest('.main').querySelector('#player').getAttribute('data-id')) >= 0 ? 'true' : 'false');
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.card__fav');
    if (!b) return;
    e.preventDefault();
    var id = b.closest('.card').getAttribute('data-id');
    toggleFav(id);
    track('favorite', { g: id });
  });

  /* ---------- personal & data-driven sections ---------- */
  function catList(ids) { return ids.map(function (id) { return byId[id]; }).filter(Boolean); }
  function popularIds() {
    var st = BNApp.stats; if (!st || !isObj(st.starts)) return [];
    var cfg = catalog.popular || {}, min = cfg.minStartsPerGame || 20;
    var ids = Object.keys(st.starts).filter(function (id) { return byId[id] && st.starts[id] >= min; });
    if (ids.length < (cfg.minGamesWithData || 4)) return [];
    return ids.sort(function (a, b) { return st.starts[b] - st.starts[a]; });
  }
  function recommendedIds() {
    var h = history(); if (h.length < 2) return [];
    var w = {}, played = {};
    h.slice(0, 20).forEach(function (e, i) {
      var g = byId[e.id]; if (!g) return; played[e.id] = 1;
      var weight = (1 + Math.min(10, (e.secs || 0) / 120)) * (1 / (1 + i * 0.3));
      g.categories.forEach(function (c, j) { w['c:' + c] = (w['c:' + c] || 0) + weight * (j ? 1 : 2); });
      g.tags.forEach(function (t) { w['t:' + t] = (w['t:' + t] || 0) + weight * 0.5; });
      if (g.mp && (g.mp.twoPlayer || g.mp.local || g.mp.coop)) w.mp = (w.mp || 0) + weight;
    });
    return catalog.games.filter(function (g) { return !played[g.id]; }).map(function (g) {
      var s = 0;
      g.categories.forEach(function (c) { s += w['c:' + c] || 0; });
      g.tags.forEach(function (t) { s += w['t:' + t] || 0; });
      if (g.mp && (g.mp.twoPlayer || g.mp.local || g.mp.coop)) s += w.mp || 0;
      return { id: g.id, s: s };
    }).filter(function (x) { return x.s > 0; }).sort(function (a, b) { return b.s - a.s; }).map(function (x) { return x.id; }).slice(0, 8);
  }
  function dynIds(kind) {
    if (kind === 'favorites') return favs();
    if (kind === 'recent') return history().map(function (e) { return e.id; });
    if (kind === 'continue') return history().filter(function (e) { return Date.now() - e.last < 60 * 864e5; }).map(function (e) { return e.id; }).slice(0, 6);
    if (kind === 'recommended') return recommendedIds();
    if (kind === 'popular') return popularIds();
    if (kind === 'new') return catalog.games.slice().sort(function (a, b) { return (b.addedAt || '').localeCompare(a.addedAt || ''); }).map(function (g) { return g.id; });
    return [];
  }
  function touchSmall() { return window.matchMedia('(pointer: coarse)').matches && window.innerWidth < 1024; }
  BNApp.touchSmall = touchSmall;
  function cardsHTML(list) { return list.map(function (g) { return S.cardHTML(g); }).join(''); }
  function renderDynamic() {
    if (!catalog) return;
    // home sections: hide when empty
    $$('section[data-dyn]').forEach(function (sec) {
      var kind = sec.getAttribute('data-dyn'), list = catList(dynIds(kind)).slice(0, kind === 'continue' ? 6 : 12);
      sec.hidden = !list.length;
      if (list.length) sec.querySelector('.grid').innerHTML = cardsHTML(list);
    });
    // full pages
    $$('[data-dyn-list]').forEach(function (el) {
      var kind = el.getAttribute('data-dyn-list'), list = catList(dynIds(kind));
      el.innerHTML = cardsHTML(list);
      var empty = $('[data-dyn-empty="' + kind + '"]'); if (empty) empty.hidden = list.length > 0;
    });
    // touch devices: swap desktop-only games in "You might also like" for ones that work on this device
    var rel = $('.gp__more .grid');
    if (rel && touchSmall()) {
      var pl = $('#player'), cur = pl ? pl.getAttribute('data-id') : '';
      var cats = byId[cur] ? byId[cur].categories : [];
      var shown = $$('.card', rel).map(function (c) { return c.getAttribute('data-id'); });
      var keep = shown.filter(function (id) { return byId[id] && byId[id].mobile; });
      if (keep.length < shown.length) {
        var share = function (g) { return g.categories.filter(function (c) { return cats.indexOf(c) >= 0; }).length + (g.original ? 0.5 : 0); };
        var extra = catalog.games.filter(function (g) { return g.mobile && g.id !== cur && keep.indexOf(g.id) < 0; })
          .sort(function (a, b) { return share(b) - share(a); }).map(function (g) { return g.id; });
        rel.innerHTML = cardsHTML(catList(keep.concat(extra).slice(0, shown.length)));
      }
    }
    renderHome();
    // sidebar entries
    $$('.sidebar li[data-dyn]').forEach(function (li) { li.hidden = !dynIds(li.getAttribute('data-dyn')).length; });
    syncFavButtons();
    bindVideos();
  }
  BNApp.renderDynamic = renderDynamic;

  /* ---------- in-page filters (event delegation, so they work after client-side navigation) ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target : null; if (!t) return;
    if (t.closest('#clearHistory')) { store.del('history'); renderDynamic(); toast('History cleared'); return; }
    var mpb = t.closest('.filters [data-mp]');
    if (mpb) {
      var k = mpb.getAttribute('data-mp'), shown = 0;
      $$('.filters [data-mp]').forEach(function (x) { var on = x === mpb; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      $$('.grid--page .card').forEach(function (c) {
        var g = byId[c.getAttribute('data-id')], ok = !k || (g && g.mp && g.mp[k]);
        c.hidden = !ok; if (ok) shown++;
      });
      var em = $('#mpEmpty');
      if (!shown && !em) { em = document.createElement('p'); em.id = 'mpEmpty'; em.className = 'muted'; em.textContent = 'No games of this type yet.'; $('.grid--page').insertAdjacentElement('beforebegin', em); }
      if (em) em.hidden = shown > 0;
      return;
    }
    var fb = t.closest('[data-filter]');
    if (fb) {
      var f = fb.getAttribute('data-filter');
      $$('[data-filter]').forEach(function (x) { var on = x === fb; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      $$('#exploreGrid .card').forEach(function (c) { c.hidden = !!f && (' ' + c.getAttribute('data-cats') + ' ').indexOf(' ' + f + ' ') < 0; });
      var more = $('#exploreMore'); if (more) more.setAttribute('href', '/category/' + (f || 'all') + '/');
    }
  });

  /* ---------- sidebar ---------- */
  var root = document.documentElement, body = document.body;
  var mqDrawer = window.matchMedia('(max-width: 1023px)');
  var prefs = store.get('prefs', {}, isObj);
  var onGame = body.classList.contains('is-game');
  if (prefs.sideCollapsed || onGame) body.classList.add('side-collapsed'); /* game pages start with a slim sidebar */
  var navBtn = $('#navToggle'), scrim = $('#scrim');
  function syncNav() {
    var open = mqDrawer.matches ? body.classList.contains('nav-open') : !body.classList.contains('side-collapsed');
    navBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    navBtn.setAttribute('aria-label', open ? 'Hide menu' : 'Show menu');
    if (scrim) scrim.hidden = !(mqDrawer.matches && body.classList.contains('nav-open'));
  }
  function closeDrawer() { body.classList.remove('nav-open'); syncNav(); }
  navBtn.addEventListener('click', function () {
    if (mqDrawer.matches) body.classList.toggle('nav-open');
    else { body.classList.toggle('side-collapsed'); if (!onGame) { prefs.sideCollapsed = body.classList.contains('side-collapsed'); store.set('prefs', prefs); } }
    syncNav();
  });
  if (scrim) scrim.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && body.classList.contains('nav-open')) { closeDrawer(); navBtn.focus(); } });
  (mqDrawer.addEventListener ? mqDrawer.addEventListener.bind(mqDrawer, 'change') : mqDrawer.addListener.bind(mqDrawer))(function () { body.classList.remove('nav-open'); syncNav(); });
  syncNav();

  /* ---------- toast ---------- */
  var toastT;
  function toast(msg) {
    var t = $('#toast'); if (!t) return;
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2400);
  }

  /* ---------- hover video previews (only real clips, muted, never on touch) ---------- */
  var canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saveData = navigator.connection && navigator.connection.saveData;
  function bindVideos() {
    if (!canHover || saveData) return;
    $$('.card[data-video]:not([data-vbound])').forEach(function (card) {
      card.setAttribute('data-vbound', '1');
      var media = card.querySelector('.card__media'), v = null, timer;
      card.addEventListener('mouseenter', function () {
        timer = setTimeout(function () {
          if (!v) {
            v = document.createElement('video');
            v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'none';
            v.setAttribute('muted', ''); v.setAttribute('aria-hidden', 'true');
            v.src = card.getAttribute('data-video');
            v.addEventListener('playing', function () { v.classList.add('on'); });
            media.insertBefore(v, media.querySelector('.card__badges'));
          }
          var p = v.play(); if (p && p.catch) p.catch(function () { /* ignore */ });
        }, 250);
      });
      card.addEventListener('mouseleave', function () { clearTimeout(timer); if (v) { v.pause(); v.classList.remove('on'); } });
    });
  }

  /* ---------- search ---------- */
  var form = $('#search'), input = $('#q'), box = $('#suggest'), idx = null, active = -1, opts = [];
  function recentSearches() { return store.get('searches', [], isArr).filter(function (s) { return typeof s === 'string' && s.length <= 60; }); }
  function saveSearch(q) {
    q = q.trim(); if (!q) return;
    var r = recentSearches().filter(function (s) { return s.toLowerCase() !== q.toLowerCase(); });
    r.unshift(q); store.set('searches', r.slice(0, 6));
  }
  function hl(text, q) {
    var t = S.esc(text), n = S.norm(q); if (!n) return t;
    var i = text.toLowerCase().indexOf(q.toLowerCase().trim());
    if (i < 0) return t;
    return S.esc(text.slice(0, i)) + '<mark>' + S.esc(text.slice(i, i + q.trim().length)) + '</mark>' + S.esc(text.slice(i + q.trim().length));
  }
  function matchCats(q) {
    var n = S.norm(q); if (!n) return [];
    return Object.keys(catalog.cats).filter(function (slug) {
      var name = S.norm(catalog.cats[slug].name);
      return name.indexOf(n) === 0 || (n.length >= 4 && S.dist(n, name.slice(0, n.length), 1) <= 1);
    }).slice(0, 3);
  }
  function renderSuggest() {
    if (!catalog) return;
    var q = input.value, html = '', i = 0;
    opts = [];
    if (!q.trim()) {
      var rs = recentSearches();
      if (!rs.length) { close(); return; }
      html += '<div class="suggest__h"><span>Recent searches</span><button type="button" id="clearSearches">Clear</button></div>';
      rs.forEach(function (s) { html += '<div class="opt" role="option" id="opt' + i + '" data-q="' + S.esc(s) + '">' + S.icon('history') + '<span>' + S.esc(s) + '</span></div>'; opts.push({ q: s }); i++; });
    } else {
      var games = S.search(idx, q).slice(0, 6), cs = matchCats(q);
      cs.forEach(function (slug) {
        var c = catalog.cats[slug];
        html += '<div class="opt" role="option" id="opt' + i + '" data-href="/category/' + slug + '/">' + S.icon(c.icon) + '<span><b>' + hl(c.name, q) + '</b><small>Category</small></span></div>';
        opts.push({ href: '/category/' + slug + '/' }); i++;
      });
      games.forEach(function (g) {
        html += '<div class="opt" role="option" id="opt' + i + '" data-href="/game/' + g.id + '/"><img src="/media/' + g.id + '/thumb-sm.webp' + (g.mv ? '?v=' + g.mv : '') + '" alt="" width="64" height="36"><span><b>' + hl(g.title, q) + '</b><small>' + S.esc(g.catName) + (g.mobile ? '' : ' · Desktop') + '</small></span></div>';
        opts.push({ href: '/game/' + g.id + '/' }); i++;
      });
      if (!opts.length) html = '<div class="suggest__empty">No games match “' + S.esc(q) + '”. Press Enter to see suggestions.</div>';
      else { html += '<div class="opt" role="option" id="opt' + i + '" data-all="1">' + S.icon('search') + '<span>See all results for “' + S.esc(q) + '”</span></div>'; opts.push({ all: true }); }
    }
    box.innerHTML = html; box.hidden = false; active = -1;
    input.setAttribute('aria-expanded', 'true');
    var cb = $('#clearSearches'); if (cb) cb.addEventListener('mousedown', function (e) { e.preventDefault(); store.del('searches'); close(); });
  }
  function close() { box.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; }
  function setActive(n) {
    var els = $$('.opt', box); if (!els.length) return;
    active = (n + els.length) % els.length;
    els.forEach(function (el, i) { el.setAttribute('aria-selected', i === active ? 'true' : 'false'); });
    input.setAttribute('aria-activedescendant', els[active].id);
    els[active].scrollIntoView({ block: 'nearest' });
  }
  function choose(i) {
    var o = opts[i]; if (!o) return;
    if (o.q != null) { input.value = o.q; renderSuggest(); input.focus(); return; }
    saveSearch(input.value);
    if (o.all) { go('/search/?q=' + encodeURIComponent(input.value.trim())); return; }
    go(o.href);
  }
  if (form) {
    input.addEventListener('focus', function () { if (catalog) renderSuggest(); });
    input.addEventListener('input', renderSuggest);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (box.hidden) renderSuggest(); setActive(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
      else if (e.key === 'Enter') { if (active >= 0) { e.preventDefault(); choose(active); } else saveSearch(input.value); }
      else if (e.key === 'Escape') { if (!box.hidden) { e.preventDefault(); close(); } else input.blur(); }
    });
    input.addEventListener('blur', function () { setTimeout(close, 120); });
    box.addEventListener('mousedown', function (e) { var o = e.target.closest('.opt'); if (!o) return; e.preventDefault(); choose($$('.opt', box).indexOf(o)); });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = input.value.trim(); if (!q) { input.focus(); return; }
      saveSearch(q); close(); input.blur();
      go('/search/?q=' + encodeURIComponent(q));
    });
    document.addEventListener('keydown', function (e) {
      var tag = (e.target.tagName || '').toLowerCase();
      if (e.key === '/' && tag !== 'input' && tag !== 'textarea' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); input.focus(); input.select(); }
    });
  }
  function searchPage() {
    var res = $('#searchResults'); if (!res || !idx) return;
    var q = (new URLSearchParams(location.search).get('q') || '').slice(0, 60);
    input.value = q;
    var list = q ? S.search(idx, q) : [];
    $('#searchTitle').textContent = q ? 'Results for “' + q + '”' : 'Search';
    $('#searchSub').textContent = q ? (list.length ? list.length + (list.length === 1 ? ' game' : ' games') : 'No games found') : 'Type a game name, category or tag.';
    document.title = (q ? q + ' - ' : '') + 'Search | Beatnivo Games';
    res.innerHTML = cardsHTML(list);
    $('#searchEmpty').hidden = !q || list.length > 0;
    if (q) { saveSearch(q); track('search', { q: list.length ? 'hit' : 'miss' }); }
  }

  /* ---------- random game ---------- */
  var rnd = $('#randomGame');
  if (rnd) rnd.addEventListener('click', function (e) {
    if (!catalog) return;
    e.preventDefault();
    var cur = (location.pathname.match(/^\/game\/([^/]+)/) || [])[1];
    var pool = catalog.games.filter(function (g) { return g.id !== cur; });
    var g = pool[Math.floor(Math.random() * pool.length)];
    location.href = '/game/' + g.id + '/';
  });

  /* ---------- privacy-friendly analytics ---------- */
  var queue = [];
  function statsOptOut() { return store.get('nostats', false) === true; }
  function analyticsOn() {
    var a = catalog && catalog.analytics;
    if (!a || !a.enabled) return false;
    if (a.provider === 'goatcounter' ? !/^[a-z0-9-]{2,50}$/.test(a.code || '') : !a.endpoint) return false;
    if (statsOptOut()) return false;
    if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl) return false;
    if (/^(localhost|127\.|192\.168\.)/.test(location.hostname) && !/[?&]bn_track=1/.test(location.search)) return false;
    return true;
  }
  var seen = store.get('seen', null), today = new Date().toISOString().slice(0, 10);
  var returning = !!seen && seen !== today;
  if (!seen) store.set('seen', today);
  function deviceClass() { var w = window.innerWidth; return w < 600 ? 's' : w < 1024 ? 'm' : w < 1600 ? 'l' : 'xl'; }
  function track(event, props) {
    var ev = { e: event, p: location.pathname.slice(0, 80), d: deviceClass(), r: returning ? 1 : 0, t: (window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse') };
    if (props) Object.keys(props).forEach(function (k) { ev[k] = props[k]; });
    if (!catalog) { queue.push(ev); return; }
    send(ev);
  }
  /* GoatCounter: no cookies, no local storage, no fingerprinting. Page views are counted per path,
     everything else is counted as an event named "kind/game", e.g. "game_start/tank-duel". */
  function gcSend(ev) {
    var a = catalog.analytics, view = ev.e === 'page_view';
    var name = view ? ev.p : ev.e + (ev.g ? '/' + ev.g : '') + (ev.s ? '/' + ev.s + 's' : '') +
      (ev.ms != null ? '/' + (ev.ms < 1000 ? 'under-1s' : ev.ms < 3000 ? '1-3s' : ev.ms < 8000 ? '3-8s' : 'over-8s') : '') + (ev.l != null ? '/' + ev.l : '');
    var q = 'p=' + encodeURIComponent(name.slice(0, 200)) + '&s=' + encodeURIComponent(window.screen.width) +
      '&b=0&rnd=' + Math.random().toString(36).slice(2, 8);
    if (view) {
      q += '&t=' + encodeURIComponent(document.title.slice(0, 120));
      if (document.referrer && document.referrer.indexOf(location.origin) !== 0) q += '&r=' + encodeURIComponent(document.referrer.split('?')[0].slice(0, 200));
    } else q += '&e=true&t=' + encodeURIComponent(ev.e);
    var url = 'https://' + a.code + '.goatcounter.com/count?' + q;
    if (navigator.sendBeacon) navigator.sendBeacon(url); else fetch(url, { method: 'POST', keepalive: true, credentials: 'omit', mode: 'no-cors' });
  }
  var SKIP_GC = { page_load: 1, search: 1 };
  function send(ev) {
    if (!analyticsOn()) return;
    try {
      if (catalog.analytics.provider === 'goatcounter') { if (!SKIP_GC[ev.e]) gcSend(ev); return; }
      var data = JSON.stringify(ev);
      if (navigator.sendBeacon) navigator.sendBeacon(catalog.analytics.endpoint, new Blob([data], { type: 'text/plain' }));
      else fetch(catalog.analytics.endpoint, { method: 'POST', body: data, keepalive: true, credentials: 'omit' });
    } catch (e) { /* ignore */ }
  }
  window.addEventListener('error', function (e) { if (e.filename && e.filename.indexOf(location.origin) === 0) track('js_error', { m: String(e.message).slice(0, 160) }); });
  track('page_view', {});
  window.addEventListener('load', function () {
    setTimeout(function () {
      var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      if (nav) track('page_load', { ms: Math.round(nav.loadEventEnd || nav.domContentLoadedEventEnd) });
    }, 0);
  });

  /* ---------- privacy notice: we set no cookies; statistics are anonymous and can be turned off ---------- */
  function statsToggleSync() {
    var off = statsOptOut();
    $$('[data-stats-toggle]').forEach(function (b) {
      b.textContent = off ? 'Turn statistics on' : 'Turn statistics off';
      b.setAttribute('aria-pressed', off ? 'true' : 'false');
    });
    $$('[data-stats-state]').forEach(function (el) { el.textContent = off ? 'Statistics are off in this browser.' : 'Statistics are on in this browser.'; });
  }
  function setStats(on) { if (on) store.del('nostats'); else store.set('nostats', true); statsToggleSync(); }
  BNApp.setStats = setStats;
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-stats-toggle]');
    if (t) { setStats(statsOptOut()); toast(statsOptOut() ? 'Statistics turned off' : 'Statistics turned on'); }
  });
  function privacyNotice() {
    if (store.get('notice', 0) >= 1 || $('.pnote')) return;
    if (body.classList.contains('is-game') && window.innerWidth < 1024) return; /* never cover a game on a phone */
    var bar = document.createElement('div');
    bar.className = 'pnote'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Privacy');
    bar.innerHTML = '<p><b>No cookies here.</b> Favorites and saves stay in your browser. We count visits and game starts anonymously, without cookies, to learn which games work. <a href="/privacy/">Privacy</a></p>' +
      '<div class="pnote__b"><button type="button" class="btn btn--ghost" data-pn="off">Turn off statistics</button><button type="button" class="btn" data-pn="ok">OK</button></div>';
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-pn]'); if (!b) return;
      if (b.getAttribute('data-pn') === 'off') { setStats(false); toast('Statistics turned off'); }
      store.set('notice', 1);
      bar.parentNode.removeChild(bar);
    });
    document.body.appendChild(bar);
  }

  /* ---------- 404 tracking ---------- */
  if ($('main[data-404]')) track('not_found', {});

  /* ---------- load catalog ---------- */
  function boot(data) {
    catalog = data;
    data.games.forEach(function (g) { byId[g.id] = g; });
    idx = S.buildIndex(data.games, data.cats);
    BNApp.catalog = data; BNApp.byId = byId;
    queue.splice(0).forEach(send);
    if (analyticsOn()) privacyNotice();
    statsToggleSync();
    renderDynamic();
    searchPage();
    ready.splice(0).forEach(function (fn) { fn(data); });
    if (document.activeElement === input) renderSuggest();
  }
  syncFavButtons();
  bindVideos();
  fetch(window.BN_CATALOG || '/data/catalog.json', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (data) {
    if (!data.popular) { boot(data); return; }
    fetch('/data/stats.json', { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (stats) { BNApp.stats = stats; boot(data); });
  }).catch(function () { /* the static page still works without the catalog */ });

  /* ---------- fast navigation ----------
     Listing pages (home, categories, favorites, history, search, info pages) are real static pages with their own URLs,
     so search engines index them. When a visitor clicks between them we fetch the next page in the background,
     swap only <main> and update the address bar with the History API. No full reload, no re-download of CSS/JS,
     no re-fetch of the catalog. Pages are prefetched on hover/touch, so most switches are instant.
     Game pages always load normally, so leaving a game really stops its sound and processes. */
  var cache = {}, navSeq = 0;
  if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
  function routable(url) {
    if (url.origin !== location.origin) return false;
    if (body.classList.contains('is-game')) return false;
    var p = url.pathname;
    if (/^\/(game|play|media|assets|data|api|studio)\//.test(p)) return false;
    return p === '/' || /\/$/.test(p);
  }
  function fetchPage(href) {
    var key = href.split('#')[0];
    if (!cache[key]) {
      cache[key] = fetch(key, { credentials: 'same-origin' }).then(function (r) {
        if (!r.ok || !/text\/html/.test(r.headers.get('content-type') || '')) throw new Error('nav');
        return r.text();
      });
      cache[key].catch(function () { delete cache[key]; });
    }
    return cache[key];
  }
  function prefetch(a) {
    if (!a || !a.href || a.target || a.hasAttribute('download')) return;
    var u; try { u = new URL(a.href, location.href); } catch (e) { return; }
    if (routable(u) && u.href.split('#')[0] !== location.href.split('#')[0]) fetchPage(u.href).catch(function () { /* fall back to normal navigation */ });
  }
  function setMeta(sel, attr, val) { var el = $(sel); if (el && val != null) el.setAttribute(attr, val); }
  function swap(href, html) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var nm = doc.querySelector('main');
    if (!nm) { location.href = href; return false; }
    var m = $('main');
    m.innerHTML = nm.innerHTML;
    if (nm.hasAttribute('data-404')) m.setAttribute('data-404', '1'); else m.removeAttribute('data-404');
    document.title = doc.title;
    var d = doc.querySelector('meta[name="description"]'); setMeta('meta[name="description"]', 'content', d && d.getAttribute('content'));
    var c = doc.querySelector('link[rel="canonical"]'), cur = $('link[rel="canonical"]');
    if (c && cur) cur.setAttribute('href', c.getAttribute('href'));
    var rob = doc.querySelector('meta[name="robots"]'), curRob = $('meta[name="robots"]');
    if (curRob) curRob.remove();
    if (rob) document.head.appendChild(rob.cloneNode());
    var nb = doc.body;
    body.className = (nb.className || '') + (body.classList.contains('side-collapsed') ? ' side-collapsed' : '');
    var activeHref = (doc.querySelector('.sidebar .nav__a.is-active') || {}).getAttribute ? doc.querySelector('.sidebar .nav__a.is-active').getAttribute('href') : null;
    $$('.sidebar .nav__a').forEach(function (a) {
      var on = a.getAttribute('href') === activeHref;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    return true;
  }
  function pageInit() {
    renderDynamic();
    searchPage();
    syncFavButtons();
    bindVideos();
  }
  function go(href, opts) {
    opts = opts || {};
    var u; try { u = new URL(href, location.href); } catch (e) { location.href = href; return; }
    if (!routable(u)) { location.href = u.href; return; }
    var seq = ++navSeq;
    if (!opts.pop) { try { window.history.replaceState({ y: window.scrollY }, ''); } catch (e) { /* ignore */ } }
    var t0 = performance.now();
    body.classList.add('is-loading');
    fetchPage(u.href).then(function (html) {
      if (seq !== navSeq) return;
      if (!opts.pop) window.history.pushState({ y: 0 }, '', u.href);
      shownPath = u.pathname + u.search;
      if (!swap(u.href, html)) return;
      body.classList.remove('is-loading');
      closeDrawer();
      pageInit();
      window.scrollTo(0, opts.pop && window.history.state && window.history.state.y ? window.history.state.y : 0);
      var h = $('main h1'); var mainEl = $('main');
      if (!opts.pop && mainEl) mainEl.focus({ preventScroll: true });
      if (h && !opts.pop) { /* keep keyboard users oriented */ }
      BNApp.lastNavMs = Math.round(performance.now() - t0);
      track('page_view', { nav: 'soft' });
    }).catch(function () { location.href = u.href; });
  }
  BNApp.go = go;
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target || a.hasAttribute('download')) return;
    var u; try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (!routable(u)) return;
    if (u.pathname === location.pathname && u.search === location.search && u.hash) return; /* in-page anchor */
    e.preventDefault();
    go(u.href);
  });
  var shownPath = location.pathname + location.search;
  window.addEventListener('popstate', function () {
    /* a click on an in-page anchor (#coop) also fires popstate: let the browser just scroll */
    if (location.pathname + location.search === shownPath && location.hash) return;
    if (body.classList.contains('is-game')) { location.reload(); return; }
    go(location.href, { pop: true });
  });
  document.addEventListener('pointerover', function (e) { var a = e.target.closest && e.target.closest('a[href]'); if (a) prefetch(a); }, { passive: true });
  document.addEventListener('touchstart', function (e) { var a = e.target.closest && e.target.closest('a[href]'); if (a) prefetch(a); }, { passive: true });
  document.addEventListener('focusin', function (e) { var a = e.target.closest && e.target.closest('a[href]'); if (a) prefetch(a); });
  /* warm the main menu pages once the browser is idle (they are small HTML files) */
  (window.requestIdleCallback || function (fn) { setTimeout(fn, 1500); })(function () {
    if (navigator.connection && navigator.connection.saveData) return;
    $$('.sidebar .nav__a, .tabs a').slice(0, 14).forEach(prefetch);
  });
  try { window.history.replaceState({ y: window.scrollY }, ''); } catch (e) { /* ignore */ }
})();

/* Beatnivo Games — accounts and cloud saves (runs on every page, after app.js).
   Uses the same Supabase project and the same username accounts as the DJ Mixa studio,
   so one Beatnivo account works in both places. The Supabase library is only loaded
   when someone opens the sign-in box or already has a saved session. */
(function () {
  'use strict';
  var App = window.BNApp, CFG = window.BN_ACCOUNT;
  if (!App || !CFG || !CFG.url || !CFG.anonKey) return;
  var $ = App.$, store = App.store;
  var btn = $('#acctBtn'), dlg = $('#acctDlg');
  if (!btn || !dlg) return;
  btn.hidden = false;

  var USER_DOMAIN = 'users.beatnivo.com'; /* never mailed: the username is the whole login */
  var TABLE = 'bn_progress';
  var sb = null, loading = null, session = null, me = null;
  var syncState = 'idle'; /* idle | syncing | ok | offline | unavailable */
  var lastSync = 0, pushT = 0, applying = false, inflight = null, again = false;

  var userEmail = function (u) { return u + '@' + USER_DOMAIN; };
  var usernameOf = function (email) { return String(email || '').replace('@' + USER_DOMAIN, ''); };
  var isObj = function (v) { return v && typeof v === 'object' && !Array.isArray(v); };
  var hasSaved = function () { try { return !!localStorage.getItem(CFG.storageKey); } catch (e) { return false; } };

  /* ---------- the Supabase client, loaded on demand ---------- */
  function client() {
    if (sb) return Promise.resolve(sb);
    if (loading) return loading;
    loading = new Promise(function (resolve, reject) {
      var done = function () {
        if (!window.supabase || !window.supabase.createClient) { reject(new Error('Could not load the sign-in service.')); return; }
        sb = window.supabase.createClient(CFG.url, CFG.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: CFG.storageKey } });
        sb.auth.onAuthStateChange(function (ev, s) {
          var was = session && session.user.id;
          session = s || null;
          if (!s && was) signedOut(false);
        });
        resolve(sb);
      };
      if (window.supabase && window.supabase.createClient) { done(); return; }
      var s = document.createElement('script');
      s.src = CFG.sdk; s.async = true;
      s.onload = done;
      s.onerror = function () { loading = null; reject(new Error('No connection. Check the internet and try again.')); };
      document.head.appendChild(s);
    });
    return loading;
  }

  /* ---------- who is signed in (cached so the header and games know at once) ---------- */
  function setMe(v) { me = v; if (v) store.set('acct:me', v); else store.del('acct:me'); paintButton(); }
  me = store.get('acct:me', null, function (v) { return isObj(v) && typeof v.id === 'string' && typeof v.name === 'string'; });

  function paintButton() {
    var t = $('.acct__t', btn), av = $('.acct__av', btn);
    if (me) {
      btn.classList.add('is-in');
      t.textContent = me.name;
      av.textContent = (me.name || '?').charAt(0).toUpperCase();
      btn.setAttribute('aria-label', 'Your account: ' + me.name);
      btn.title = 'Signed in as ' + me.name;
    } else {
      btn.classList.remove('is-in');
      t.textContent = 'Sign in';
      av.textContent = '';
      btn.setAttribute('aria-label', 'Sign in or create an account');
      btn.title = 'Sign in to save your progress';
    }
  }

  function loadName(user) {
    var uname = usernameOf(user.email);
    var base = { id: user.id, name: uname, user: uname };
    return sb.from('profiles').select('artist_name').eq('id', user.id).maybeSingle()
      .then(function (r) { if (r && r.data && r.data.artist_name) base.name = r.data.artist_name; return base; }, function () { return base; });
  }

  /* ---------- cloud saves ---------- */
  var SAVE_MAX = 400000, TOTAL_MAX = 3500000;
  function localData() {
    var saves = {}, at = store.get('saveAt', {}, isObj);
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('bn:save:') === 0) {
          var id = k.slice(8), raw = localStorage.getItem(k);
          if (!raw || raw.length > SAVE_MAX) continue;
          try { var d = JSON.parse(raw); if (isObj(d) && Object.keys(d).length) saves[id] = { at: Number(at[id]) || 0, d: d }; } catch (e) { /* skip */ }
        }
      }
    } catch (e) { /* storage blocked */ }
    return {
      v: 1,
      favs: store.get('favs', [], Array.isArray).filter(function (x) { return typeof x === 'string'; }),
      history: store.get('history', [], Array.isArray).filter(function (h) { return isObj(h) && typeof h.id === 'string'; }),
      scores: store.get('scores', {}, isObj),
      points: Math.max(0, Number(store.get('points', {}, isObj).n) || 0),
      saves: saves
    };
  }
  /* Three-way keep rule: with the ids from the last sync on this device (base), something
     removed on one side stays removed; with no base (first sign-in here) both sides are joined. */
  function keep(id, inL, inC, base) { return (inL && inC) || ((inL || inC) && !base[id]); }
  function idSet(list) { var o = {}; list.forEach(function (x) { o[x] = 1; }); return o; }
  function merge(L, C, B) {
    C = isObj(C) ? C : {};
    var out = { v: 1 }, cf = Array.isArray(C.favs) ? C.favs : [], bf = idSet(B.favs || []);
    var lset = idSet(L.favs), cset = idSet(cf);
    out.favs = L.favs.concat(cf.filter(function (x) { return !lset[x]; })).filter(function (x) { return keep(x, lset[x], cset[x], bf); }).slice(0, 200);

    var hist = {}, order = [], bh = idSet(B.history || []);
    var addH = function (h, side) {
      if (!isObj(h) || typeof h.id !== 'string') return;
      var e = hist[h.id];
      if (!e) { hist[h.id] = e = { v: {}, L: false, C: false }; order.push(h.id); }
      e[side] = true;
      var v = e.v;
      v.id = h.id;
      v.plays = Math.max(v.plays || 0, Number(h.plays) || 0);
      v.secs = Math.max(v.secs || 0, Number(h.secs) || 0);
      v.last = Math.max(v.last || 0, Number(h.last) || 0);
      v.first = v.first ? Math.min(v.first, Number(h.first) || v.first) : Number(h.first) || 0;
    };
    L.history.forEach(function (h) { addH(h, 'L'); });
    (Array.isArray(C.history) ? C.history : []).forEach(function (h) { addH(h, 'C'); });
    out.history = order.filter(function (id) { return keep(id, hist[id].L, hist[id].C, bh); }).map(function (id) { return hist[id].v; })
      .sort(function (a, b) { return b.last - a.last; }).slice(0, 60);

    out.scores = {};
    var cs = isObj(C.scores) ? C.scores : {};
    Object.keys(L.scores).concat(Object.keys(cs)).forEach(function (id) {
      var a = L.scores[id], b = cs[id];
      if (!isObj(b) || typeof b.value !== 'number') { if (isObj(a)) out.scores[id] = a; return; }
      if (!isObj(a) || typeof a.value !== 'number') { out.scores[id] = b; return; }
      out.scores[id] = (a.higher ? a.value >= b.value : a.value <= b.value) ? a : b;
    });

    /* points only grow, so the higher total wins */
    out.points = Math.max(Number(L.points) || 0, Math.min(1e9, Number(C.points) || 0));

    out.saves = {};
    var csv = isObj(C.saves) ? C.saves : {}, bs = B.saves || {}, total = 0;
    Object.keys(L.saves).concat(Object.keys(csv).filter(function (id) { return !L.saves[id]; })).forEach(function (id) {
      var a = L.saves[id], b = isObj(csv[id]) && isObj(csv[id].d) ? csv[id] : null;
      if (!keep(id, !!a, !!b, bs)) return;
      var pick = !b ? a : !a ? b : (a.at > b.at ? a : b.at > a.at ? b : (JSON.stringify(a.d).length >= JSON.stringify(b.d).length ? a : b));
      var size = JSON.stringify(pick.d).length;
      if (total + size > TOTAL_MAX) return;
      total += size;
      out.saves[id] = pick;
    });
    return out;
  }
  function baseOf(d) { var s = {}; Object.keys(d.saves).forEach(function (id) { s[id] = 1; }); return { favs: d.favs.slice(), history: d.history.map(function (h) { return h.id; }), saves: s }; }
  var same = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };

  function applyLocal(d) {
    applying = true;
    try {
      store.set('favs', d.favs); store.set('history', d.history); store.set('scores', d.scores); store.set('points', { n: d.points || 0 });
      var at = store.get('saveAt', {}, isObj);
      Object.keys(d.saves).forEach(function (id) { store.set('save:' + id, d.saves[id].d); if (d.saves[id].at) at[id] = d.saves[id].at; });
      /* a save removed on another device */
      try {
        for (var i = localStorage.length - 1; i >= 0; i--) {
          var k = localStorage.key(i);
          if (k && k.indexOf('bn:save:') === 0 && !d.saves[k.slice(8)]) {
            var raw = localStorage.getItem(k);
            if (raw && raw.length <= SAVE_MAX) localStorage.removeItem(k);
          }
        }
      } catch (e) { /* ignore */ }
      store.set('saveAt', at);
    } finally { applying = false; }
    if (App.renderDynamic) try { App.renderDynamic(); } catch (e) { /* ignore */ }
    document.dispatchEvent(new CustomEvent('bn:progress'));
  }

  function setSync(s) { syncState = s; paintPanel(); }
  function sync(force) {
    if (!sb || !session) return Promise.resolve();
    if (syncState === 'unavailable') return Promise.resolve();
    if (!force && Date.now() - lastSync < 90000) return Promise.resolve();
    if (inflight) { if (force) again = true; return inflight; }
    setSync('syncing');
    var uid = session.user.id;
    inflight = sb.from(TABLE).select('data').eq('user_id', uid).maybeSingle().then(function (r) {
      if (r.error) throw r.error;
      var L = localData(), C = r.data ? r.data.data : null;
      var baseAll = store.get('acct:base', null, isObj);
      var B = baseAll && baseAll.uid === uid ? baseAll : {};
      var M = merge(L, C, B);
      if (!same(M, L)) applyLocal(M);
      var p = same(M, C) ? null : sb.from(TABLE).upsert({ user_id: uid, data: M, updated_at: new Date().toISOString() });
      return Promise.resolve(p).then(function (w) {
        if (w && w.error) throw w.error;
        var b = baseOf(M); b.uid = uid; store.set('acct:base', b);
        lastSync = Date.now();
        setSync('ok');
      });
    }).catch(function (e) {
      var m = String((e && (e.message || e.code)) || e);
      if (/PGRST205|42P01|does not exist|schema cache/i.test(m)) setSync('unavailable');
      else setSync('offline');
    }).then(function () {
      inflight = null;
      if (again) { again = false; return sync(true); }
    });
    return inflight;
  }
  /* a change here: read, merge and write, so changes made on another device are kept */
  function push() { if (session) sync(true); }
  /* every change to favorites, history, scores and saves is sent a few seconds later */
  var rawSet = store.set, rawDel = store.del;
  var SYNCED = /^(favs|history|scores|points|save:.+)$/;
  store.set = function (k, v) {
    var ok = rawSet.call(store, k, v);
    if (!applying && k.indexOf('save:') === 0) { var at = store.get('saveAt', {}, isObj); at[k.slice(5)] = Date.now(); rawSet.call(store, 'saveAt', at); }
    if (!applying && SYNCED.test(k)) dirty();
    return ok;
  };
  store.del = function (k) { rawDel.call(store, k); if (!applying && SYNCED.test(k)) dirty(); };
  function dirty() {
    if (!me) return;
    clearTimeout(pushT);
    pushT = setTimeout(function () { client().then(function () { if (session) push(); }); }, 4000);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden' && pushT && session) { clearTimeout(pushT); pushT = 0; push(); }
    else if (document.visibilityState === 'visible' && session) sync(false);
  });

  /* ---------- sign in, sign out ---------- */
  function signedIn(s, fresh) {
    session = s;
    return loadName(s.user).then(function (who) {
      setMe(who);
      if (fresh) App.toast('Signed in as ' + who.name);
      return sync(true);
    });
  }
  function signedOut(local) {
    session = null;
    setMe(null);
    store.del('acct:base');
    lastSync = 0; syncState = 'idle';
    if (local !== false) App.toast('Signed out. Your progress stays on this device too.');
    if (dlg.open) render();
  }
  function restore() {
    return client().then(function () { return sb.auth.getSession(); }).then(function (r) {
      var s = r && r.data && r.data.session;
      if (s) return signedIn(s, false);
      if (me) signedOut(false);
    }).catch(function () { /* offline: keep the cached name, try again later */ });
  }

  /* ---------- the dialog ---------- */
  var mode = 'signin', deleting = false;
  var form = $('#acctForm', dlg), panel = $('#acctPanel', dlg), msg = $('#acctMsg', dlg);
  var head = $('#acct-h', dlg), lead = $('#acctLead', dlg), go = $('#acctGo', dlg);
  var uIn = form.elements.user, pIn = form.elements.pw, p2In = form.elements.pw2, p2Wrap = $('#acctPw2', dlg);
  function say(t, kind) { msg.textContent = t || ''; msg.hidden = !t; msg.className = 'dlg__msg' + (kind ? ' ' + kind : ''); }
  function setMode(m) {
    mode = m;
    var c = m === 'create';
    $$('.seg__b', dlg).forEach(function (b) { var on = b.getAttribute('data-mode') === m; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    head.textContent = c ? 'Create a Beatnivo account' : 'Sign in to Beatnivo';
    lead.textContent = c ? 'Pick a username and a password. No e-mail needed. Your favorites, best scores and game saves follow you to every device.' : 'Sign in to get your favorites, best scores and game saves on this device.';
    p2Wrap.hidden = !c;
    pIn.autocomplete = c ? 'new-password' : 'current-password';
    go.textContent = c ? 'Create account' : 'Sign in';
    $('#acctHint', dlg).textContent = c ? 'Username: 3 to 20 letters (a-z), digits, _ . or -. Password: at least 8 characters. Write it down: without an e-mail it cannot be reset.' : 'The same account works in the DJ Mixa studio.';
    say('');
  }
  function $$(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function render() {
    var inn = !!me;
    form.hidden = inn; panel.hidden = !inn;
    if (inn) paintPanel(); else setMode(mode);
  }
  var SYNC_TEXT = {
    idle: '', syncing: 'Saving to your account…', ok: 'Saved to your account', offline: 'Not connected. Changes are kept here and saved when you are back online.',
    unavailable: 'Cloud saves are being set up. Your progress is kept on this device for now.'
  };
  function paintPanel() {
    if (!me || panel.hidden) return;
    $('.acct__big', panel).textContent = (me.name || '?').charAt(0).toUpperCase();
    $('#acctName', panel).textContent = me.name;
    $('#acctUser', panel).textContent = me.user && me.user !== me.name ? '@' + me.user : '';
    var st = $('#acctSync', panel);
    st.textContent = SYNC_TEXT[syncState] || '';
    st.setAttribute('data-s', syncState);
    var conf = $('#acctDelConfirm', panel);
    conf.hidden = !deleting; $('#acctActions', panel).hidden = deleting;
  }
  function open() {
    deleting = false;
    render();
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    if (!me) setTimeout(function () { uIn.focus(); }, 30);
    client().catch(function (e) { if (!me) say(e.message, 'err'); });
    if (me) sync(false);
  }
  function close() { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }

  btn.addEventListener('click', open);
  $$('[data-close]', dlg).forEach(function (b) { b.addEventListener('click', close); });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
  $$('.seg__b', dlg).forEach(function (b) { b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); uIn.focus(); }); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var c = mode === 'create', u = uIn.value.trim().toLowerCase(), p = pIn.value;
    if (!/^[a-z0-9][a-z0-9_.-]{2,19}$/.test(u)) { say('The username is 3 to 20 letters (a-z), digits, _ . or -, starting with a letter or digit.', 'err'); uIn.focus(); return; }
    if (p.length < 8) { say('The password needs at least 8 characters.', 'err'); pIn.focus(); return; }
    if (c && p !== p2In.value) { say('The two passwords are not the same.', 'err'); p2In.focus(); return; }
    go.disabled = true; say(c ? 'Creating your account…' : 'Signing in…');
    client().then(function () {
      return c ? sb.auth.signUp({ email: userEmail(u), password: p }) : sb.auth.signInWithPassword({ email: userEmail(u), password: p });
    }).then(function (res) {
      var err = res.error;
      if (err || !res.data || !res.data.session) {
        var m = err ? String(err.message || '') : '';
        if (c && /already|registered|exists/i.test(m)) throw new Error('That username is taken. Try another one.');
        if (!c && /invalid login|credentials/i.test(m)) throw new Error('Wrong username or password.');
        if (/rate|too many|security purposes/i.test(m)) throw new Error('Too many tries. Wait a minute and try again.');
        if (c && /weak|password/i.test(m)) throw new Error('Choose a stronger password (longer, with letters and digits).');
        throw new Error(m || 'Could not sign in. Try again.');
      }
      pIn.value = ''; p2In.value = '';
      return signedIn(res.data.session, true);
    }).then(function () {
      go.disabled = false;
      render();
    }, function (e2) {
      go.disabled = false;
      var m = String((e2 && e2.message) || e2);
      say(/Failed to fetch|NetworkError|network/i.test(m) ? 'No connection to the Beatnivo server. Check the internet and try again.' : m, 'err');
    });
  });

  $('#acctOut', dlg).addEventListener('click', function () {
    var b = this; b.disabled = true;
    var finish = function () { b.disabled = false; signedOut(); close(); };
    clearTimeout(pushT);
    client().then(function () { if (session) push(); return sb.auth.signOut(); }).then(finish, finish);
  });
  $('#acctDel', dlg).addEventListener('click', function () { deleting = true; paintPanel(); });
  $('#acctDelNo', dlg).addEventListener('click', function () { deleting = false; paintPanel(); });
  $('#acctDelYes', dlg).addEventListener('click', function () {
    var b = this; b.disabled = true;
    client().then(function () {
      if (!session) throw new Error('Sign in again first.');
      var uid = session.user.id;
      /* beats shared in the studio's weekly challenge are removed with the account */
      return sb.storage.from('beats').list(uid).then(function (mine) {
        if (mine && mine.data && mine.data.length) return sb.storage.from('beats').remove(mine.data.map(function (f) { return uid + '/' + f.name; }));
      }).catch(function () { /* nothing stored */ }).then(function () {
        return sb.from(TABLE).delete().eq('user_id', uid).then(function () {}, function () {});
      }).then(function () { return sb.rpc('delete_my_account', {}); }).then(function (r) {
        if (r && r.error) throw r.error;
        return sb.auth.signOut().catch(function () {});
      });
    }).then(function () {
      b.disabled = false; deleting = false;
      session = null; setMe(null); store.del('acct:base');
      close();
      App.toast('Your account is deleted. Progress on this device is kept.');
    }, function (e) {
      b.disabled = false;
      App.toast(String((e && e.message) || 'Could not delete the account. Try again.'));
    });
  });

  /* ---------- start ---------- */
  paintButton();
  if (hasSaved()) (window.requestIdleCallback || function (fn) { setTimeout(fn, 800); })(restore);
  else if (me) setMe(null);

  App.account = {
    get user() { return me ? { id: me.id, name: me.name } : null; },
    open: open,
    client: function () { return client().then(function () { return sb; }); },
    sync: function () { return sync(true); }
  };
})();
