/*
 * Beatnivo Games SDK v2 (MIT). v1 games keep working unchanged.
 * Small bridge between a sandboxed game iframe and the platform.
 * Games run in an opaque-origin sandbox and can not read platform storage.
 * Everything goes through postMessage and is namespaced per game by the parent.
 */
(function () {
  'use strict';
  var embedded = window.parent && window.parent !== window;
  var gameId = (document.documentElement.getAttribute('data-game') || 'game');
  var store = {};
  var readyCbs = [];
  var isReady = false;
  var muteCbs = [];
  var pauseCbs = [];
  var BN = {
    version: 2,
    muted: false,
    paused: false,
    embedded: embedded,
    account: null,
    touch: ('ontouchstart' in window) || navigator.maxTouchPoints > 0,
    params: new URLSearchParams(location.search)
  };
  if (BN.params.get('clean')) document.documentElement.className += ' clean';

  function post(type, payload) {
    if (!embedded) return;
    try { window.parent.postMessage({ bn: 1, type: type, payload: payload || null }, '*'); } catch (e) { /* ignore */ }
  }

  function localKey() { return 'bn-standalone:' + gameId; }

  function finishReady() {
    if (isReady) return;
    isReady = true;
    readyCbs.splice(0).forEach(function (cb) { try { cb(); } catch (e) { console.error(e); } });
  }

  window.addEventListener('message', function (ev) {
    if (!embedded || ev.source !== window.parent) return;
    var m = ev.data;
    if (!m || m.bn !== 1 || typeof m.type !== 'string') return;
    if (m.type === 'init') {
      var p = m.payload || {};
      if (p.data && typeof p.data === 'object') store = p.data;
      /* the signed-in Beatnivo account, if any: { id, name } (never a password or token) */
      if (p.account && typeof p.account.id === 'string' && typeof p.account.name === 'string') BN.account = { id: p.account.id.slice(0, 64), name: p.account.name.slice(0, 40) };
      BN.muted = !!p.muted;
      finishReady();
    } else if (m.type === 'mute') {
      BN.muted = !!m.payload;
      if (BN.muted) BN.audio.silence();
      muteCbs.forEach(function (cb) { cb(BN.muted); });
    } else if (m.type === 'adDone') {
      var a = m.payload || {}, cb = adCbs[a.id];
      if (cb) { delete adCbs[a.id]; cb(!!a.shown, !!a.rewarded); }
    } else if (m.type === 'pause') {
      BN.paused = !!m.payload;
      if (BN.paused) BN.audio.silence();
      pauseCbs.forEach(function (cb) { cb(BN.paused); });
    }
  });

  BN.ready = function (cb) { if (isReady) cb(); else readyCbs.push(cb); };
  BN.onMute = function (cb) { muteCbs.push(cb); };
  BN.onPause = function (cb) { pauseCbs.push(cb); };

  BN.load = function (key, fallback) {
    return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : fallback;
  };
  BN.save = function (key, value) {
    store[key] = value;
    var json = JSON.stringify(store);
    if (json.length > 2000000) { console.warn('BN.save: save data too large'); return; }
    if (embedded) post('save', { key: key, value: value });
    else { try { localStorage.setItem(localKey(), json); } catch (e) { /* ignore */ } }
  };
  /* Reports a finished run. The platform keeps the best value per game. */
  BN.score = function (value, label, higherIsBetter) {
    post('score', { value: Number(value) || 0, label: String(label || 'Score').slice(0, 24), higher: higherIsBetter !== false });
  };
  BN.gameplayStart = function () { post('gameplay', true); };
  BN.gameplayStop = function () { post('gameplay', false); };
  BN.error = function (msg) { post('error', String(msg).slice(0, 300)); };

  /* ---------- v2: loading, levels and ad breaks ---------- */
  /* Loading progress from 0 to 1. The platform shows it as a percentage; 1 counts as loaded. */
  BN.loadingProgress = function (p) { post('progress', Math.max(0, Math.min(1, Number(p) || 0))); };
  /* Level or stage events, used for anonymous statistics such as where players stop. */
  BN.levelStart = function (n) { post('level', { n: Number(n) || 0, done: false }); };
  BN.levelComplete = function (n) { post('level', { n: Number(n) || 0, done: true }); };
  /* A highlight moment (a win, a record). Counted in statistics, nothing is shown. */
  BN.happyTime = function () { post('happy', null); };
  /* Ad breaks. Call them only at natural pauses (between rounds), never during play.
     The callback always runs: right away when ads are off (the default), after the ad when they are on.
     The game must mute its own audio and wait for the callback before it goes on. */
  var adCbs = {}, adSeq = 0;
  function adBreak(kind, done) {
    done = typeof done === 'function' ? done : function () {};
    if (!embedded) { setTimeout(function () { done(false, false); }, 0); return; }
    var id = ++adSeq, finished = false;
    var finish = function (shown, rewarded) { if (finished) return; finished = true; done(shown, rewarded); };
    adCbs[id] = finish;
    post('adRequest', { id: id, kind: kind });
    /* never leave a game waiting if the platform does not answer */
    setTimeout(function () { if (adCbs[id] && !BN.paused) { delete adCbs[id]; finish(false, false); } }, 1500);
  }
  BN.commercialBreak = function (done) { adBreak('midgame', function (shown) { done && done(shown); }); };
  BN.rewardedBreak = function (done) { adBreak('rewarded', function (shown, rewarded) { done && done(rewarded); }); };

  window.addEventListener('error', function (e) { BN.error(e.message || 'error'); });

  /* ---------- tiny audio synth (respects mute) ---------- */
  var actx = null;
  var master = null;
  BN.audio = {
    ctx: function () {
      if (!actx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        actx = new AC();
        master = actx.createGain();
        master.gain.value = 0.25;
        master.connect(actx.destination);
      }
      if (actx.state === 'suspended') actx.resume();
      return actx;
    },
    tone: function (freq, dur, type, vol, slideTo) {
      if (BN.muted || BN.paused) return;
      var c = BN.audio.ctx(); if (!c) return;
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, c.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
      g.gain.setValueAtTime(vol == null ? 0.5 : vol, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      o.connect(g); g.connect(master);
      o.start(); o.stop(c.currentTime + dur + 0.02);
    },
    noise: function (dur, vol) {
      if (BN.muted || BN.paused) return;
      var c = BN.audio.ctx(); if (!c) return;
      var len = Math.floor(c.sampleRate * dur);
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var s = c.createBufferSource();
      var g = c.createGain();
      g.gain.value = vol == null ? 0.4 : vol;
      s.buffer = buf; s.connect(g); g.connect(master); s.start();
    },
    silence: function () { if (actx && actx.state === 'running') actx.suspend(); },
    resume: function () { if (actx && !BN.muted && !BN.paused) actx.resume(); }
  };
  BN.onMute(function (m) { if (!m) BN.audio.resume(); });
  BN.onPause(function (p) { if (!p) BN.audio.resume(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) BN.audio.silence(); else BN.audio.resume();
  });

  /* ---------- fixed-resolution canvas with letterboxing ---------- */
  BN.stage = function (canvas, w, h) {
    var ctx = canvas.getContext('2d');
    var st = { ctx: ctx, w: w, h: h, scale: 1, ox: 0, oy: 0 };
    function fit() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var vw = window.innerWidth, vh = window.innerHeight;
      var s = Math.min(vw / w, vh / h);
      var cw = Math.floor(w * s), ch = Math.floor(h * s);
      canvas.style.width = cw + 'px';
      canvas.style.height = ch + 'px';
      canvas.style.left = Math.floor((vw - cw) / 2) + 'px';
      canvas.style.top = Math.floor((vh - ch) / 2) + 'px';
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      st.scale = s; st.ox = (vw - cw) / 2; st.oy = (vh - ch) / 2;
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      ctx.imageSmoothingEnabled = true;
    }
    st.toLocal = function (cx, cy) {
      return { x: (cx - st.ox) / st.scale, y: (cy - st.oy) / st.scale };
    };
    st.fit = fit;
    window.addEventListener('resize', fit);
    fit();
    return st;
  };

  /* ---------- keyboard state ---------- */
  var keys = {};
  var pressed = {};
  var GAME_KEYS = { ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1, ' ': 1, Space: 1 };
  window.addEventListener('keydown', function (e) {
    if (!keys[e.code]) pressed[e.code] = true;
    keys[e.code] = true;
    if (GAME_KEYS[e.key] || GAME_KEYS[e.code]) e.preventDefault();
  });
  window.addEventListener('keyup', function (e) { keys[e.code] = false; });
  window.addEventListener('blur', function () { keys = {}; });
  BN.key = function (code) { return !!keys[code]; };
  BN.anyKey = function (codes) { for (var i = 0; i < codes.length; i++) if (keys[codes[i]]) return true; return false; };
  /* true once per physical press; call BN.endFrame() at the end of each frame */
  BN.hit = function (code) { return !!pressed[code]; };
  BN.endFrame = function () { pressed = {}; };
  BN.setKey = function (code, down) { if (down && !keys[code]) pressed[code] = true; keys[code] = down; };

  /* ---------- simple on-screen touch buttons mapped to key codes ---------- */
  BN.touchPad = function (buttons) {
    if (!BN.touch) return null;
    var wrap = document.createElement('div');
    wrap.className = 'bn-pad';
    buttons.forEach(function (b) {
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'bn-btn ' + (b.cls || '');
      el.textContent = b.label;
      el.setAttribute('aria-label', b.aria || b.label);
      var down = function (e) { e.preventDefault(); BN.setKey(b.code, true); el.classList.add('on'); };
      var up = function (e) { e.preventDefault(); BN.setKey(b.code, false); el.classList.remove('on'); };
      el.addEventListener('touchstart', down, { passive: false });
      el.addEventListener('touchend', up, { passive: false });
      el.addEventListener('touchcancel', up, { passive: false });
      el.addEventListener('mousedown', down);
      el.addEventListener('mouseup', up);
      el.addEventListener('mouseleave', up);
      wrap.appendChild(el);
    });
    document.body.appendChild(wrap);
    return wrap;
  };

  /* ---------- standalone boot ---------- */
  if (embedded) {
    post('hello', { sdk: 1 });
    setTimeout(finishReady, 1500); /* never block a game if the parent is silent */
  } else {
    try { store = JSON.parse(localStorage.getItem(localKey()) || '{}') || {}; } catch (e) { store = {}; }
    setTimeout(finishReady, 0);
  }

  BN.loaded = function () { post('loaded', null); };
  /* Poki/CrazyGames-style names, so games written for those SDKs need fewer changes. */
  BN.gameLoadingFinished = BN.loaded;

  /* Focus helper: browsers block focus() in an unfocused sandboxed frame, so remember the
     element and focus it as soon as the frame receives focus. */
  var pendingFocus = null;
  var nativeFocus = HTMLElement.prototype.focus;
  BN.focus = function (el) {
    pendingFocus = el;
    if (document.hasFocus()) { try { nativeFocus.call(el, { preventScroll: true }); } catch (e) { /* ignore */ } }
  };
  window.addEventListener('focus', function () {
    if (pendingFocus && pendingFocus.offsetParent !== null && (document.activeElement === document.body || !document.activeElement)) {
      try { nativeFocus.call(pendingFocus, { preventScroll: true }); } catch (e) { /* ignore */ }
    }
  });

  window.BN = BN;
})();
