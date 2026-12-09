/*
 * Beatnivo: runs simple inline event handlers (onclick="doThing(1, 'a', event)") without eval, so a
 * game also works under a strict Content-Security-Policy (script-src 'self').
 * Every on* attribute added to the page is renamed to data-bn-on* before it can run, and a
 * delegated listener calls the named global functions with literal arguments, `event` or `this`.
 * Handlers that are not plain function calls are ignored.
 */
(function () {
  'use strict';
  var TYPES = ['click', 'change', 'input', 'submit', 'keydown', 'keyup', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'mouseover', 'mouseout', 'mouseenter', 'mouseleave', 'focus', 'blur', 'load', 'error'];
  function rename(el) {
    if (!el.attributes) return;
    for (var i = el.attributes.length - 1; i >= 0; i--) {
      var a = el.attributes[i];
      if (/^on[a-z]+$/.test(a.name)) { el.setAttribute('data-bn-' + a.name, a.value); el.removeAttribute(a.name); }
    }
  }
  function scan(root) { if (root.nodeType !== 1) return; rename(root); var all = root.getElementsByTagName('*'); for (var i = 0; i < all.length; i++) rename(all[i]); }
  new MutationObserver(function (list) {
    list.forEach(function (m) {
      if (m.type === 'attributes') rename(m.target); else m.addedNodes.forEach(scan);
    });
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true });
  scan(document.documentElement);

  function splitArgs(s) {
    var out = [], cur = '', q = null, depth = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s[i];
      if (q) { cur += c; if (c === q && s[i - 1] !== '\\') q = null; continue; }
      if (c === '"' || c === "'") { q = c; cur += c; continue; }
      if (c === '(' || c === '[' || c === '{') depth++;
      if (c === ')' || c === ']' || c === '}') depth--;
      if (c === ',' && !depth) { out.push(cur.trim()); cur = ''; continue; }
      cur += c;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }
  function value(tok, ev, el) {
    if (tok === 'event') return ev; if (tok === 'this') return el;
    if (tok === 'true') return true; if (tok === 'false') return false; if (tok === 'null') return null; if (tok === 'undefined') return undefined;
    if (/^-?\d+(\.\d+)?$/.test(tok)) return Number(tok);
    if (/^(['"]).*\1$/.test(tok)) return tok.slice(1, -1).replace(/\\(['"\\])/g, '$1');
    if (/^this\.[\w$]+$/.test(tok)) return el[tok.slice(5)];
    throw new Error('unsupported argument ' + tok);
  }
  function run(code, ev, el) {
    code.split(';').forEach(function (stmt) {
      stmt = stmt.trim(); if (!stmt) return;
      var m = /^([\w$]+(?:\.[\w$]+)*)\s*\(([\s\S]*)\)$/.exec(stmt);
      if (!m) { console.warn('bn-inline-handlers: skipped', stmt); return; }
      var path = m[1].split('.'), ctx = window, fn = window;
      for (var i = 0; i < path.length; i++) { ctx = fn; fn = fn == null ? undefined : fn[path[i]]; }
      if (typeof fn !== 'function') return;
      try { fn.apply(path.length > 1 ? ctx : el, splitArgs(m[2]).map(function (t) { return value(t, ev, el); })); } catch (e) { console.error(e); }
    });
  }
  TYPES.forEach(function (type) {
    document.addEventListener(type, function (ev) {
      var el = ev.target;
      while (el && el.nodeType === 1) {
        var code = el.getAttribute('data-bn-on' + type);
        if (code != null) { run(code, ev, el); if (ev.cancelBubble) break; }
        el = el.parentNode;
      }
    }, true);
  });
})();
