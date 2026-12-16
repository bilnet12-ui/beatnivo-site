/* Beatnivo Games — game page player (loaded only on /game/ pages) */
(function () {
  'use strict';
  var App = window.BNApp; if (!App) return;
  var $ = App.$, store = App.store;
  var player = $('#player'); if (!player) return;
  var stage = $('#stage'), ov = $('#playOv'), loadEl = $('#playLoad'), errEl = $('#playErr'), exitBtn = $('#exitFs');
  var id = player.getAttribute('data-id'), src = player.getAttribute('data-src'), version = player.getAttribute('data-version'), title = player.getAttribute('data-title');
  var isLocal = src.indexOf('/play/') === 0;
  var frame = null, loadedAt = 0, startedAt = 0, loadTimer = null, playing = false, secs = 0, reported = 0;
  var prefs = store.get('prefs', {}, function (v) { return v && typeof v === 'object'; });
  var muted = !!prefs.muted;
  var coarse = window.matchMedia('(pointer: coarse)').matches;

  /* ---------- save data bridge ---------- */
  var SAVE_KEY = 'save:' + id, MAX_SAVE = 2000000;
  function saveData() { var s = store.get(SAVE_KEY, {}, function (v) { return v && typeof v === 'object' && !Array.isArray(v); }); return s; }
  function post(type, payload) { if (frame && frame.contentWindow) frame.contentWindow.postMessage({ bn: 1, type: type, payload: payload }, '*'); }

  window.addEventListener('message', function (ev) {
    if (!frame || ev.source !== frame.contentWindow) return;
    var m = ev.data; if (!m || m.bn !== 1 || typeof m.type !== 'string') return;
    var p = m.payload;
    switch (m.type) {
      case 'hello': post('init', { data: saveData(), muted: muted, gameId: id, account: App.account ? App.account.user : null }); break;
      case 'loaded': onLoaded(); break;
      case 'save':
        if (!p || typeof p.key !== 'string' || p.key.length > 64) return;
        var s = saveData(); s[p.key] = p.value;
        var json = JSON.stringify(s); if (json.length > MAX_SAVE) return;
        store.set(SAVE_KEY, s);
        break;
      case 'score':
        if (!p || typeof p.value !== 'number' || !isFinite(p.value)) return;
        var sc = store.get('scores', {}, function (v) { return v && typeof v === 'object'; }), cur = sc[id];
        var better = !cur || (p.higher ? p.value > cur.value : p.value < cur.value);
        if (better) { sc[id] = { value: p.value, label: String(p.label || 'Best').slice(0, 30), higher: !!p.higher, at: Date.now() }; store.set('scores', sc); showBest(); }
        break;
      case 'fullscreen': if (isFs()) exitFs(); else enterFs(); break;
      case 'error': if (reported++ < 3) App.track('game_error', { g: id, m: String(p || '').slice(0, 160) }); break;
      /* SDK v2 */
      case 'progress':
        if (loadedAt || typeof p !== 'number' || !isFinite(p)) return;
        progEl.textContent = ' · ' + Math.max(0, Math.min(100, Math.round(p * 100))) + '%';
        if (p >= 1) onLoaded();
        break;
      case 'gameplay':
        if (p && !inRound) { inRound = true; rounds++; if (rounds <= 20) App.track('round_start', { g: id }); }
        else if (!p) inRound = false;
        break;
      case 'level':
        if (!p || typeof p.n !== 'number' || !isFinite(p.n) || levelEvents++ >= 30) return;
        App.track(p.done ? 'level_complete' : 'level_start', { g: id, l: Math.max(0, Math.min(9999, Math.round(p.n))) });
        break;
      case 'happy': if (happyEvents++ < 5) App.track('happy_time', { g: id }); break;
      case 'adRequest': adRequest(p); break;
    }
  });

  /* ---------- ad breaks (off until catalog.ads.enabled is true and a provider is wired in) ---------- */
  var inRound = false, rounds = 0, levelEvents = 0, happyEvents = 0, lastAd = 0;
  function adRequest(p) {
    var reqId = p && typeof p.id === 'number' ? p.id : 0, kind = p && p.kind === 'rewarded' ? 'rewarded' : 'midgame';
    var ads = App.catalog && App.catalog.ads, provider = ads && ads.enabled && window.BNAds;
    var gap = ((ads && ads.minSecondsBetween) || 120) * 1000;
    if (!provider || (kind === 'midgame' && Date.now() - lastAd < gap)) { post('adDone', { id: reqId, shown: false, rewarded: false }); return; }
    post('pause', true);
    provider.show(kind, function (shown, rewarded) {
      if (shown) lastAd = Date.now();
      post('pause', false);
      post('adDone', { id: reqId, shown: !!shown, rewarded: !!rewarded });
    });
  }

  function showBest() {
    var el = $('#bestScore'); if (!el) return;
    var sc = store.get('scores', {}, function (v) { return v && typeof v === 'object'; })[id];
    if (!sc) { el.hidden = true; return; }
    var v = sc.value;
    if (/time/i.test(sc.label) && !sc.higher) { var m = Math.floor(v / 60), s = (v % 60).toFixed(2); v = m + ':' + (s < 10 ? '0' : '') + s; }
    el.textContent = 'Your ' + sc.label.charAt(0).toLowerCase() + sc.label.slice(1) + ': ' + v;
    el.hidden = false;
  }
  showBest();

  /* ---------- start / stop ---------- */
  function onLoaded() {
    if (loadedAt) return;
    loadedAt = performance.now();
    clearTimeout(loadTimer);
    loadEl.hidden = true;
    App.track('game_loaded', { g: id, ms: Math.round(loadedAt - startedAt) });
    try { frame.focus(); } catch (e) { /* ignore */ }
  }

  function start(auto) {
    if (frame) return;
    errEl.hidden = true;
    ov.hidden = true; loadEl.hidden = false; player.classList.add('is-on');
    frame = document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-scripts allow-pointer-lock');
    frame.setAttribute('allow', 'autoplay; gamepad');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.setAttribute('title', title + ' game');
    frame.setAttribute('loading', 'eager');
    frame.src = src;
    if (!isLocal) frame.addEventListener('load', onLoaded);
    stage.appendChild(frame);
    startedAt = performance.now(); loadedAt = 0;
    tickLoad();
    loadTimer = setTimeout(function () {
      if (loadedAt) return;
      stop();
      errEl.textContent = 'The game did not finish loading. Check your connection and try again. If it keeps happening, please report it.';
      errEl.hidden = false;
      App.track('game_timeout', { g: id });
    }, 20000);
    playing = true;
    $('#restartBtn').disabled = false;
    App.recordPlay(id, 0, true);
    App.track('game_start', { g: id });
    if (coarse && window.innerWidth < 1024 && auto !== true) enterFs(); /* full screen needs a tap, so only on a real Play press */
  }

  var secsEl = $('#loadSecs'), progEl = secsEl, loadTick = null;
  function tickLoad() {
    clearInterval(loadTick); secsEl.textContent = '';
    loadTick = setInterval(function () {
      if (loadedAt || !frame) { clearInterval(loadTick); return; }
      var s = Math.round((performance.now() - startedAt) / 1000);
      if (s >= 3 && !/%/.test(secsEl.textContent)) secsEl.textContent = ' · ' + s + ' s';
    }, 1000);
  }
  function stop() {
    flushTime();
    if (frame) { frame.remove(); frame = null; }
    playing = false; loadedAt = 0; player.classList.remove('is-on');
    loadEl.hidden = true; ov.hidden = false;
  }

  $('#playBtn').addEventListener('click', start);
  /* desktop-only game on a phone or tablet: be honest about it and offer a game that works here */
  if (coarse && window.innerWidth < 1024 && player.getAttribute('data-mobile') === '0') {
    var pb = $('#playBtn');
    pb.classList.remove('btn--play'); pb.classList.add('btn--ghost');
    pb.lastChild.textContent = 'Try anyway';
    var alt = document.createElement('a');
    alt.className = 'btn btn--play'; alt.href = '/category/all/';
    alt.textContent = 'Find a game for this device';
    pb.parentNode.insertBefore(alt, pb);
    App.onCatalog(function (c) {
      var me = c.games.filter(function (g) { return g.id === id; })[0], cats = me ? me.categories : [];
      var pick = c.games.filter(function (g) { return g.mobile && g.id !== id && g.categories.some(function (x) { return cats.indexOf(x) >= 0; }); })
        .sort(function (a, b) { return (b.original || 0) - (a.original || 0); })[0];
      if (pick) { alt.href = '/game/' + pick.id + '/'; alt.textContent = 'Play ' + pick.title + ' instead'; }
    });
  }
  /* Clicking a game is the choice to play it, so it starts straight away. Desktop-only games on touch devices
     keep the Play screen with its keyboard warning. Browsers keep game sound off until the first tap or key press. */
  if (!(coarse && player.getAttribute('data-mobile') === '0') && !/[?&]noplay\b/.test(location.search)) start(true);
  $('#restartBtn').addEventListener('click', function () {
    if (!frame) return;
    flushTime();
    App.track('game_restart', { g: id });
    loadedAt = 0; startedAt = performance.now(); loadEl.hidden = false; tickLoad();
    frame.src = src;
    try { frame.focus(); } catch (e) { /* ignore */ }
  });

  /* ---------- play time (only while visible) ---------- */
  var ptSecs = 0; /* 10 points for every full minute played */
  setInterval(function () {
    if (!(playing && loadedAt && !document.hidden)) return;
    secs++;
    if (++ptSecs >= 60) { ptSecs = 0; if (App.addPoints) App.addPoints(10); }
  }, 1000);
  function flushTime() {
    if (!secs) return;
    App.recordPlay(id, secs, false);
    var bucket = secs < 30 ? 30 : secs < 60 ? 60 : secs < 180 ? 180 : secs < 600 ? 600 : secs < 1800 ? 1800 : 3600;
    App.track('game_end', { g: id, s: bucket });
    secs = 0;
  }
  window.addEventListener('pagehide', function () { flushTime(); if (frame) stop(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted && frame) stop(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { flushTime(); post('pause', true); } else post('pause', false);
  });

  /* ---------- sound ---------- */
  var muteBtn = $('#muteBtn');
  function syncMute() { muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false'); muteBtn.title = muted ? 'Unmute sound' : 'Mute sound'; muteBtn.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound'); }
  muteBtn.addEventListener('click', function () {
    muted = !muted; prefs = store.get('prefs', {}); prefs.muted = muted; store.set('prefs', prefs);
    post('mute', muted); syncMute();
  });
  syncMute();

  /* ---------- favorites ---------- */
  App.onCatalog(function () {
    var fb = $('#favBtn');
    fb.setAttribute('aria-pressed', App.isFav(id) ? 'true' : 'false');
    fb.addEventListener('click', function () { var on = App.toggleFav(id); fb.setAttribute('aria-pressed', on ? 'true' : 'false'); App.track('favorite', { g: id }); });
  });

  /* ---------- full screen ---------- */
  var fsBtn = $('#fsBtn'), pseudo = false, scrollY = 0;
  function nativeFs() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function isFs() { return !!nativeFs() || pseudo; }
  function enterFs() {
    var req = player.requestFullscreen || player.webkitRequestFullscreen;
    if (req) {
      try {
        var p = req.call(player, { navigationUI: 'hide' });
        if (p && p.then) p.then(lockOrientation).catch(enterPseudo); else lockOrientation();
      } catch (e) { enterPseudo(); }
    } else enterPseudo();
  }
  function lockOrientation() {
    var o = player.getAttribute('data-orient');
    if (o !== 'any' && screen.orientation && screen.orientation.lock) screen.orientation.lock(o).catch(function () { /* not supported */ });
  }
  function enterPseudo() {
    scrollY = window.scrollY; pseudo = true;
    player.classList.add('is-pseudo-fs', 'is-fs'); document.documentElement.classList.add('is-pseudo-fs-open'); document.body.classList.add('is-pseudo-fs-open');
    sync();
  }
  function exitFs() {
    if (nativeFs()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    if (pseudo) {
      pseudo = false;
      player.classList.remove('is-pseudo-fs', 'is-fs'); document.documentElement.classList.remove('is-pseudo-fs-open'); document.body.classList.remove('is-pseudo-fs-open');
      window.scrollTo(0, scrollY); sync();
    }
  }
  function sync() {
    var on = isFs();
    player.classList.toggle('is-fs', on);
    exitBtn.hidden = !on;
    fsBtn.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
    fsBtn.title = on ? 'Exit full screen' : 'Full screen (F)';
    if (frame) { try { frame.focus(); } catch (e) { /* ignore */ } }
    if (!on && screen.orientation && screen.orientation.unlock) { try { screen.orientation.unlock(); } catch (e) { /* ignore */ } }
  }
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  fsBtn.addEventListener('click', function () { if (isFs()) exitFs(); else { if (!frame) start(); enterFs(); } });
  exitBtn.addEventListener('click', exitFs);
  document.addEventListener('keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); fsBtn.click(); }
    if ((e.key === 't' || e.key === 'T') && !isFs()) { e.preventDefault(); theaterBtn.click(); }
    if (e.key === 'Escape' && pseudo) exitFs();
  });

  /* ---------- theater mode: wider game, no sidebar, page stays scrollable ---------- */
  var theaterBtn = $('#theaterBtn');
  function setTheater(on, save) {
    document.body.classList.toggle('theater', on);
    theaterBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    theaterBtn.title = on ? 'Exit theater mode (T)' : 'Theater mode (T)';
    if (save) { prefs = store.get('prefs', {}); prefs.theater = on; store.set('prefs', prefs); }
    if (on) player.scrollIntoView({ block: 'start' });
    if (frame) { try { frame.focus(); } catch (e) { /* ignore */ } }
  }
  theaterBtn.addEventListener('click', function () { setTheater(!document.body.classList.contains('theater'), true); });
  if (prefs.theater && window.innerWidth >= 1024) setTheater(true, false);

  /* ---------- share ---------- */
  $('#shareBtn').addEventListener('click', function () {
    var url = location.origin + '/game/' + id + '/';
    App.track('share', { g: id });
    if (navigator.share && coarse) { navigator.share({ title: title, text: 'Play ' + title + ' free in your browser', url: url }).catch(function () { /* cancelled */ }); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { App.toast('Link copied'); }, function () { App.toast(url); });
    else App.toast(url);
  });

  /* ---------- report ---------- */
  var dlg = $('#reportDlg'), msg = $('#reportMsg'), form = $('#reportForm');
  $('#reportBtn').addEventListener('click', function () {
    msg.hidden = true; form.reset(); $('#reportSend').disabled = false;
    if (isFs()) exitFs();
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
  });
  $('#reportSend').addEventListener('click', function () {
    var kind = form.querySelector('input[name=kind]:checked');
    if (!kind) { msg.textContent = 'Please choose what went wrong.'; msg.className = 'dlg__msg err'; msg.hidden = false; return; }
    var endpoint = App.catalog && App.catalog.reports && App.catalog.reports.endpoint;
    var data = { game: id, version: version, kind: kind.value, message: form.message.value.slice(0, 500), viewport: window.innerWidth + 'x' + window.innerHeight, browser: browserName() };
    var btn = this; btn.disabled = true;
    if (!endpoint) {
      var mail = App.catalog && App.catalog.contactEmail;
      if (!mail) { fail(); return; }
      var body = 'Game: ' + title + ' (' + id + ' ' + version + ')\nProblem: ' + kind.value + '\nScreen: ' + data.viewport + '\nBrowser: ' + data.browser + '\n\n' + data.message;
      location.href = 'mailto:' + mail + '?subject=' + encodeURIComponent('Beatnivo Games report: ' + title) + '&body=' + encodeURIComponent(body);
      msg.textContent = 'Your e-mail app should open with the report filled in. Send it from there.'; msg.className = 'dlg__msg ok'; msg.hidden = false; btn.disabled = false;
      return;
    }
    fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), credentials: 'omit' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); msg.textContent = 'Thanks. Your report was sent.'; msg.className = 'dlg__msg ok'; msg.hidden = false; setTimeout(function () { if (dlg.open) dlg.close(); }, 1600); })
      .catch(fail);
    function fail() { btn.disabled = false; msg.textContent = 'The report could not be sent right now. Please try again later.'; msg.className = 'dlg__msg err'; msg.hidden = false; }
  });
  function browserName() {
    var u = navigator.userAgent;
    return /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'Other';
  }
})();
