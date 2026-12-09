/*
 * Beatnivo compatibility layer for existing games that were not written for the Beatnivo SDK.
 * Load after bn-sdk.js and before the game. Mark the game script with data-bn-game.
 *  - localStorage/sessionStorage: in-memory Storage persisted through the platform (sandboxed
 *    frames have no storage of their own).
 *  - Sound: every AudioContext routes through a master gain that follows the platform's mute and
 *    pause; <audio>/<video> elements follow mute.
 *  - Fullscreen: element.requestFullscreen() asks the platform to toggle its own full screen.
 *  - The real game scripts (every script[data-bn-game], in order) only start once saved data has arrived.
 *  - Load listeners added late still fire, history/cookie calls do not throw, no pop-ups or service workers.
 */
(function () {
  'use strict';
  var BN = window.BN;

  /* ---------- storage ---------- */
  function makeStorage(persistKey) {
    var data = {};
    if (persistKey) {
      var saved = BN.load(persistKey, null);
      if (saved && typeof saved === 'object') Object.keys(saved).forEach(function (k) { data[k] = String(saved[k]); });
    }
    var timer = null;
    function persist() {
      if (!persistKey) return;
      clearTimeout(timer);
      timer = setTimeout(function () { BN.save(persistKey, data); }, 150);
    }
    var api = {
      getItem: function (k) { k = String(k); return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
      setItem: function (k, v) { data[String(k)] = String(v); persist(); },
      removeItem: function (k) { delete data[String(k)]; persist(); },
      clear: function () { data = {}; persist(); },
      key: function (i) { var ks = Object.keys(data); return i >= 0 && i < ks.length ? ks[i] : null; }
    };
    Object.defineProperty(api, 'length', { get: function () { return Object.keys(data).length; } });
    window.addEventListener('pagehide', function () { if (persistKey && timer) { clearTimeout(timer); BN.save(persistKey, data); } });
    return api;
  }
  function needsShim(name) { try { var s = window[name]; s.getItem('x'); return false; } catch (e) { return true; } }

  /* ---------- sound ---------- */
  var gains = [];
  function applyVolume() {
    var v = BN.muted || BN.paused ? 0 : 1;
    gains.forEach(function (g) { try { g.gain.value = v; } catch (e) { /* ignore */ } });
    document.querySelectorAll('audio,video').forEach(function (m) { m.muted = BN.muted || m.defaultMuted; });
  }
  ['AudioContext', 'webkitAudioContext'].forEach(function (name) {
    var Orig = window[name]; if (!Orig) return;
    var destGetter = Object.getOwnPropertyDescriptor((window.BaseAudioContext || Orig).prototype, 'destination');
    if (!destGetter || !destGetter.get) return;
    function Wrapped(opts) {
      var ctx = opts === undefined ? new Orig() : new Orig(opts);
      var g = ctx.createGain();
      g.connect(destGetter.get.call(ctx));
      g.gain.value = BN.muted || BN.paused ? 0 : 1;
      gains.push(g);
      Object.defineProperty(ctx, 'destination', { get: function () { return g; } });
      return ctx;
    }
    Wrapped.prototype = Orig.prototype;
    window[name] = Wrapped;
  });
  BN.onMute(applyVolume);
  BN.onPause(applyVolume);
  var origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { if (BN.muted) this.muted = true; return origPlay.apply(this, arguments); };

  /* ---------- images and video: request with CORS so WebGL can use them ----------
     In an opaque-origin sandbox every file counts as cross-origin; without crossOrigin the
     image taints canvases and WebGL refuses it. The server sends Access-Control-Allow-Origin. */
  function corsify(el) { var t = (el.tagName || '').toLowerCase(); if ((t === 'img' || t === 'video' || t === 'audio') && el.crossOrigin == null) el.crossOrigin = 'anonymous'; return el; }
  var ce = Document.prototype.createElement, cens = Document.prototype.createElementNS;
  Document.prototype.createElement = function () { return corsify(ce.apply(this, arguments)); };
  Document.prototype.createElementNS = function () { return corsify(cens.apply(this, arguments)); };
  var OrigImage = window.Image;
  window.Image = function (w, h) { var i = arguments.length > 1 ? new OrigImage(w, h) : arguments.length ? new OrigImage(w) : new OrigImage(); i.crossOrigin = 'anonymous'; return i; };
  window.Image.prototype = OrigImage.prototype;

  /* ---------- focus: browsers block focus() in an unfocused sandboxed frame ---------- */
  var origFocus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function () {
    if (document.hasFocus()) return origFocus.apply(this, arguments);
    BN.focus(this);
  };

  /* ---------- fullscreen ---------- */
  function askFs() { window.parent.postMessage({ bn: 1, type: 'fullscreen', payload: null }, '*'); return Promise.resolve(); }
  Element.prototype.requestFullscreen = askFs;
  Element.prototype.webkitRequestFullscreen = askFs;

  /* ---------- APIs that throw in an opaque-origin sandbox ---------- */
  ['pushState', 'replaceState'].forEach(function (name) {
    var orig = History.prototype[name];
    History.prototype[name] = function (state, title, url) {
      try { return orig.call(this, state, title, url); } catch (e) {
        try { return orig.call(this, state, title); } catch (e2) { /* ignore */ }
      }
    };
  });
  try { document.cookie; } catch (e) {
    var jar = {};
    Object.defineProperty(Document.prototype, 'cookie', { configurable: true,
      get: function () { return Object.keys(jar).map(function (k) { return k + '=' + jar[k]; }).join('; '); },
      set: function (v) { var kv = String(v).split(';')[0]; var i = kv.indexOf('='); if (i > 0) jar[kv.slice(0, i).trim()] = kv.slice(i + 1).trim(); } });
  }
  try { Object.defineProperty(Navigator.prototype, 'serviceWorker', { configurable: true, get: function () { return undefined; } }); } catch (e) { /* ignore */ }
  /* No pop-ups or navigation away from the game. */
  window.open = function () { return null; };
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var u; try { u = new URL(a.getAttribute('href'), location.href); } catch (err) { return; }
    if (u.host !== location.host || u.protocol !== location.protocol) e.preventDefault();
  }, true);

  /* ---------- load events: the game scripts run after the page has loaded ----------
     Listeners for DOMContentLoaded/load that are added after those events fired are called once. */
  function lateEvents(target, origAdd) {
    target.addEventListener = function (type, fn, opts) {
      origAdd.call(this, type, fn, opts);
      var late = (type === 'DOMContentLoaded' && document.readyState !== 'loading') ||
        (type === 'load' && this === window && document.readyState === 'complete');
      if (late && fn) setTimeout(function () { var ev = new Event(type); if (typeof fn === 'function') fn.call(target, ev); else if (fn.handleEvent) fn.handleEvent(ev); }, 0);
    };
  }
  var docAdd = Document.prototype.addEventListener, winAdd = window.addEventListener;

  /* ---------- start the game after saved data has arrived ---------- */
  function domReady(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }
  BN.ready(function () { domReady(start); });
  function start() {
    if (needsShim('localStorage')) Object.defineProperty(window, 'localStorage', { configurable: true, get: (function (s) { return function () { return s; }; })(makeStorage('localStorage')) });
    if (needsShim('sessionStorage')) Object.defineProperty(window, 'sessionStorage', { configurable: true, get: (function (s) { return function () { return s; }; })(makeStorage(null)) });
    applyVolume();
    lateEvents(document, docAdd);
    lateEvents(window, winAdd);
    var list = Array.prototype.slice.call(document.querySelectorAll('script[data-bn-game]'));
    var hadOnload = window.onload;
    (function next(i) {
      if (i >= list.length) {
        if (typeof window.onload === 'function' && window.onload !== hadOnload && document.readyState === 'complete') {
          try { window.onload(new Event('load')); } catch (e) { console.error(e); }
        }
        BN.loaded();
        return;
      }
      var tpl = list[i];
      var s = document.createElement('script');
      if (tpl.getAttribute('data-type')) s.type = tpl.getAttribute('data-type');
      s.src = tpl.getAttribute('data-bn-game');
      s.async = false;
      s.onload = function () { next(i + 1); };
      s.onerror = function () { BN.error('game script failed to load: ' + s.src); };
      tpl.parentNode.insertBefore(s, tpl.nextSibling);
    })(0);
  }
})();
