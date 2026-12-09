window.BN_ICONS="/assets/icons.a201799acf.svg";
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
  function cardHTML(g, opts) {
    opts = opts || {};
    var lg = !!opts.large;
    var img = lg
      ? '<img src="/media/' + esc(g.id) + '/cover.webp" srcset="/media/' + esc(g.id) + '/thumb.webp 640w, /media/' + esc(g.id) + '/cover.webp 1280w" sizes="(max-width: 700px) 100vw, 50vw" width="1280" height="720"'
      : '<img src="/media/' + esc(g.id) + '/thumb.webp" srcset="/media/' + esc(g.id) + '/thumb-sm.webp 400w, /media/' + esc(g.id) + '/thumb.webp 640w" sizes="(max-width: 520px) 50vw, 260px" width="640" height="360"';
    img += (opts.eager ? ' fetchpriority="high"' : ' loading="lazy"') + ' decoding="async" alt="">';
    var badges = '';
    if (g.isNew) badges += '<span class="badge badge--new">New</span>';
    var mp = mpBadge(g);
    if (mp) badges += '<span class="badge" title="' + esc(mp.long) + '">' + icon(mp.icon) + esc(mp.short) + '</span>';
    var meta = esc(g.catName || '');
    if (!g.mobile) meta += '<span class="card__desk" title="Needs a keyboard. Best on desktop.">' + icon('monitor') + 'Desktop</span>';
    return '<article class="card' + (lg ? ' card--lg' : '') + '" data-id="' + esc(g.id) + '"' + (g.video ? ' data-video="' + esc(g.video) + '"' : '') + '>' +
      '<a class="card__link" href="/game/' + esc(g.id) + '/">' +
      '<span class="card__media">' + img + (badges ? '<span class="card__badges">' + badges + '</span>' : '') + '</span>' +
      '<span class="card__body"><span class="card__title">' + esc(g.title) + '</span><span class="card__meta">' + meta + '</span>' +
      (lg && g.description ? '<span class="card__desc">' + esc(g.description) + '</span>' : '') + '</span></a>' +
      '<button class="card__fav" type="button" aria-pressed="false" aria-label="Add ' + esc(g.title) + ' to favorites" title="Favorite">' + icon('heart') + '</button>' +
      '</article>';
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

  var api = { esc: esc, icon: icon, cardHTML: cardHTML, mpBadge: mpBadge, MP_LABELS: MP_LABELS, norm: norm, dist: dist, buildIndex: buildIndex, search: search };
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
    e = e || { id: id, first: now, plays: 0, secs: 0 };
    if (started) e.plays = (e.plays || 0) + 1;
    e.secs = Math.min(1e7, (e.secs || 0) + Math.max(0, Math.round(seconds || 0)));
    e.last = now;
    h.unshift(e);
    store.set('history', h.slice(0, 60));
  };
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
    if (kind === 'continue') return history().filter(function (e) { return hasSave(e.id) && Date.now() - e.last < 30 * 864e5; }).map(function (e) { return e.id; }).slice(0, 6);
    if (kind === 'recommended') return recommendedIds();
    if (kind === 'popular') return popularIds();
    return [];
  }
  function cardsHTML(list) { return list.map(function (g) { return S.cardHTML(g); }).join(''); }
  function renderDynamic() {
    if (!catalog) return;
    // home sections: hide when empty
    $$('section[data-dyn]').forEach(function (sec) {
      var kind = sec.getAttribute('data-dyn'), list = catList(dynIds(kind)).slice(0, kind === 'recent' || kind === 'favorites' ? 12 : 8);
      sec.hidden = !list.length;
      if (list.length) sec.querySelector('.grid').innerHTML = cardsHTML(list);
    });
    // full pages
    $$('[data-dyn-list]').forEach(function (el) {
      var kind = el.getAttribute('data-dyn-list'), list = catList(dynIds(kind));
      el.innerHTML = cardsHTML(list);
      var empty = $('[data-dyn-empty="' + kind + '"]'); if (empty) empty.hidden = list.length > 0;
    });
    // sidebar entries
    $$('.sidebar li[data-dyn]').forEach(function (li) { li.hidden = !dynIds(li.getAttribute('data-dyn')).length; });
    syncFavButtons();
    bindVideos();
  }
  BNApp.renderDynamic = renderDynamic;

  var clr = $('#clearHistory');
  if (clr) clr.addEventListener('click', function () { store.del('history'); renderDynamic(); toast('History cleared'); });

  /* ---------- multiplayer filter ---------- */
  $$('.filters [data-mp]').forEach(function (b) {
    b.addEventListener('click', function () {
      var k = b.getAttribute('data-mp'), shown = 0;
      $$('.filters [data-mp]').forEach(function (x) { var on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      $$('.grid--page .card').forEach(function (c) {
        var g = byId[c.getAttribute('data-id')], ok = !k || (g && g.mp && g.mp[k]);
        c.hidden = !ok; if (ok) shown++;
      });
      var em = $('#mpEmpty'); if (em) em.hidden = shown > 0;
    });
  });

  /* ---------- sidebar ---------- */
  var root = document.documentElement, body = document.body;
  var mqDrawer = window.matchMedia('(max-width: 1023px)');
  var prefs = store.get('prefs', {}, isObj);
  if (prefs.sideCollapsed) body.classList.add('side-collapsed');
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
    else { body.classList.toggle('side-collapsed'); prefs.sideCollapsed = body.classList.contains('side-collapsed'); store.set('prefs', prefs); }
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
        html += '<div class="opt" role="option" id="opt' + i + '" data-href="/game/' + g.id + '/"><img src="/media/' + g.id + '/thumb-sm.webp" alt="" width="64" height="36"><span><b>' + hl(g.title, q) + '</b><small>' + S.esc(g.catName) + (g.mobile ? '' : ' · Desktop') + '</small></span></div>';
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
    if (o.all) { form.submit(); return; }
    location.href = o.href;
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
    form.addEventListener('submit', function (e) { if (!input.value.trim()) { e.preventDefault(); input.focus(); } });
    document.addEventListener('keydown', function (e) {
      var tag = (e.target.tagName || '').toLowerCase();
      if (e.key === '/' && tag !== 'input' && tag !== 'textarea' && !e.ctrlKey && !e.metaKey) { e.preventDefault(); input.focus(); input.select(); }
    });
  }
  function searchPage() {
    var res = $('#searchResults'); if (!res) return;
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
  function analyticsOn() {
    if (!catalog || !catalog.analytics || !catalog.analytics.enabled || !catalog.analytics.endpoint) return false;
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
  function send(ev) {
    if (!analyticsOn()) return;
    try {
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

  /* ---------- 404 tracking ---------- */
  if ($('main[data-404]')) track('not_found', {});

  /* ---------- load catalog ---------- */
  function boot(data) {
    catalog = data;
    data.games.forEach(function (g) { byId[g.id] = g; });
    idx = S.buildIndex(data.games, data.cats);
    BNApp.catalog = data; BNApp.byId = byId;
    queue.splice(0).forEach(send);
    renderDynamic();
    searchPage();
    ready.splice(0).forEach(function (fn) { fn(data); });
    if (document.activeElement === input) renderSuggest();
  }
  syncFavButtons();
  bindVideos();
  fetch('/data/catalog.json', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (data) {
    fetch('/data/stats.json', { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (stats) { BNApp.stats = stats; boot(data); });
  }).catch(function () { /* the static page still works without the catalog */ });
})();
