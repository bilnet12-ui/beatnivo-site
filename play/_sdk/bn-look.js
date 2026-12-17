/* Beatnivo look v1: each game's own typefaces, and drawn icons instead of emoji.
 *
 * Load it first in <head>:
 *   <script src="../_sdk/bn-look.js" data-look="toon"></script>
 * Optional: data-display / data-body / data-mono name fonts the game already loads itself,
 * and a game that shows icons loads its own look-icons.js (window.BN_ICONS) before this file.
 *
 * Typefaces: SIL Open Font License 1.1, see look/fonts/LICENSES.txt.
 * Icons: game-icons.net (CC BY 3.0) and Material Design Icons by Pictogrammers, see look/ICONS-LICENSE.txt.
 */
(function () {
  'use strict';
  var FONTS = {"lilita":{"solid":true,"faces":[["lilita-400.woff2","400","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],["lilita-ext-400.woff2","400","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"]]},"nunito":{"solid":false,"faces":[["nunito-ext-200-1000.woff2","200 1000","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],["nunito-200-1000.woff2","200 1000","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"]]},"pixelify":{"solid":false,"faces":[["pixelify-ext-400-700.woff2","400 700","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],["pixelify-400-700.woff2","400 700","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"]]},"russo":{"solid":true,"faces":[["russo-400.woff2","400","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],["russo-ext-400.woff2","400","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"]]},"barlow":{"solid":false,"faces":[["barlow-400.woff2","400","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],["barlow-600.woff2","600","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],["barlow-700.woff2","700","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],["barlow-800.woff2","800","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],["barlow-ext-400.woff2","400","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],["barlow-ext-600.woff2","600","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],["barlow-ext-700.woff2","700","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],["barlow-ext-800.woff2","800","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"]]},"cabinsketch":{"solid":true,"faces":[["cabinsketch-400.woff2","400","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],["cabinsketch-700.woff2","700","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"]]},"patrick":{"solid":true,"faces":[["patrick-400.woff2","400","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],["patrick-ext-400.woff2","400","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"]]},"oswald":{"solid":false,"faces":[["oswald-ext-200-700.woff2","200 700","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],["oswald-200-700.woff2","200 700","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"]]},"archivo":{"solid":false,"faces":[["archivo-ext-100-900.woff2","100 900","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],["archivo-100-900.woff2","100 900","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"]]},"fredoka":{"solid":false,"faces":[["fredoka-ext-300-700.woff2","300 700","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],["fredoka-300-700.woff2","300 700","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"]]},"chakra":{"solid":false,"faces":[["chakra-400.woff2","400","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],["chakra-600.woff2","600","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],["chakra-700.woff2","700","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],["chakra-ext-400.woff2","400","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],["chakra-ext-600.woff2","600","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],["chakra-ext-700.woff2","700","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"]]},"grotesk":{"solid":false,"faces":[["grotesk-ext-300-700.woff2","300 700","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],["grotesk-300-700.woff2","300 700","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"]]},"cinzel":{"solid":false,"faces":[["cinzel-ext-400-900.woff2","400 900","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],["cinzel-400-900.woff2","400 900","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"]]},"jbmono":{"solid":false,"faces":[["jbmono-ext-100-800.woff2","100 800","U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],["jbmono-100-800.woff2","100 800","U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"]]}};
  var THEMES = {
    toon:    { d: 'lilita',      b: 'nunito' },
    pixel:   { d: 'pixelify',    b: 'pixelify', m: 'pixelify' },
    race:    { d: 'russo',       b: 'barlow' },
    sketch:  { d: 'cabinsketch', b: 'patrick' },
    poster:  { d: 'oswald',      b: 'archivo' },
    cozy:    { d: 'fredoka',     b: 'nunito' },
    tech:    { d: 'chakra',      b: 'grotesk' },
    classic: { d: 'cinzel',      b: 'archivo' }
  };

  var me = document.currentScript;
  var cfg = (me && me.dataset) || {};
  var base = me && me.src ? me.src.replace(/[^\/]*$/, '') + 'look/fonts/' : '/play/_sdk/look/fonts/';
  var theme = THEMES[cfg.look] || THEMES.toon;
  var fam = { d: 'BN Display', b: 'BN Body', m: 'BN Mono' };
  var solid = { d: false, b: false, m: false };

  /* ---------- typefaces ---------- */
  var css = '';
  function face(role, key) {
    var f = FONTS[key]; if (!f) return;
    solid[role] = f.solid;
    f.faces.forEach(function (x) {
      css += '@font-face{font-family:"' + fam[role] + '";src:url("' + base + x[0] + '") format("woff2");font-weight:' + x[1] +
        ';font-style:normal;font-display:swap' + (x[2] ? ';unicode-range:' + x[2] : '') + '}\n';
    });
  }
  if (cfg.display) fam.d = cfg.display; else face('d', theme.d);
  if (cfg.body) fam.b = cfg.body; else face('b', theme.b);
  if (cfg.mono) fam.m = cfg.mono; else face('m', theme.m || 'jbmono');
  if (cfg.solidDisplay) solid.d = true;

  function q(n) { return '"' + n + '"'; }
  var STACK = {
    d: q(fam.d) + ',' + q(fam.b) + ',system-ui,sans-serif',
    b: q(fam.b) + ',system-ui,sans-serif',
    m: q(fam.m) + ',ui-monospace,Menlo,Consolas,monospace'
  };
  css += ':root{--bn-d:' + STACK.d + ';--bn-b:' + STACK.b + ';--bn-m:' + STACK.m + '}\n' +
    'html{font-synthesis:none;font-variant-emoji:text}\n' +
    'body{font-family:var(--bn-b)}\n' +
    'h1,h2,.bn-d{font-family:var(--bn-d)}\n' +
    'code,kbd,pre,samp{font-family:var(--bn-m)}\n' +
    'svg.bn-ic{display:inline-block;width:1.15em;height:1.15em;vertical-align:-.2em;fill:currentColor;flex:none;overflow:visible}\n';
  var st = document.createElement('style');
  st.id = 'bn-look';
  st.textContent = css;
  var head = document.head || document.documentElement;
  head.insertBefore(st, head.firstChild);
  if (document.fonts && document.fonts.load) {
    ['d', 'b'].forEach(function (r) {
      try { document.fonts.load('700 16px ' + q(fam[r])); document.fonts.load('16px ' + q(fam[r])); } catch (e) {}
    });
  }

  /* ---------- canvas fonts: generic stacks become the game's typefaces ---------- */
  var SANS = /^(system-ui|-apple-system|blinkmacsystemfont|segoe ui|roboto|helvetica|helvetica neue|arial|arial black|sans-serif|inter|ui-sans-serif|verdana|tahoma|trebuchet ms|impact|futura|century gothic|arial rounded mt bold|georgia)$/;
  var MONO = /^(ui-monospace|monospace|menlo|consolas|monaco|sf mono|sfmono-regular|courier|courier new)$/;
  var fontCache = new Map();
  function mapFont(v) {
    if (typeof v !== 'string') return v;
    var hit = fontCache.get(v); if (hit !== undefined) return hit;
    var out = v;
    var m = /^\s*((?:[\w-]+\s+)*?)(\d*\.?\d+)(px|pt|em|rem|%)(\s*\/\s*\S+)?\s+(.+?)\s*$/.exec(v);
    if (m) {
      var first = m[5].split(',')[0].trim().replace(/^["']|["']$/g, '').toLowerCase();
      var kind = SANS.test(first) ? 'sans' : MONO.test(first) ? 'mono' : null;
      if (kind) {
        var pre = m[1].trim().split(/\s+/).filter(Boolean), w = 400;
        pre.forEach(function (t) { if (/^\d+$/.test(t)) w = +t; else if (t === 'bold' || t === 'bolder') w = 700; });
        if (/^(arial black|impact|futura|century gothic|arial rounded mt bold|georgia)$/.test(first)) w = Math.max(w, 900);
        var big = m[3] !== 'px' || +m[2] >= 14;
        var role = kind === 'mono' ? 'm' : (w >= 800 && big ? 'd' : 'b');
        if (role !== 'b' && solid[role]) pre = pre.filter(function (t) { return !/^(\d+|bold|bolder)$/.test(t); });
        out = (pre.length ? pre.join(' ') + ' ' : '') + m[2] + m[3] + (m[4] || '').replace(/\s+/g, '') + ' ' + STACK[role];
      }
    }
    if (fontCache.size > 800) fontCache.clear();
    fontCache.set(v, out);
    return out;
  }
  function patchFont(P) {
    if (!P) return;
    var d = Object.getOwnPropertyDescriptor(P, 'font');
    if (!d || !d.set) return;
    Object.defineProperty(P, 'font', {
      configurable: true, enumerable: d.enumerable, get: d.get,
      set: function (v) { d.set.call(this, mapFont(v)); }
    });
  }

  /* ---------- icons ---------- */
  var ICONS = window.BN_ICONS || {};
  var keys = Object.keys(ICONS).sort(function (a, b) { return b.length - a.length; });
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  // Emoji that show up without a drawn icon are dropped rather than shown in colour.
  var RX_ICON = new RegExp('(?:' + (keys.length ? '(' + keys.map(esc).join('|') + ')|' : '()') +
    '(\\p{Extended_Pictographic}(?=\\uFE0F)|\\p{Emoji_Presentation}))' +
    '(?:\\uFE0F|[\\u{1F3FB}-\\u{1F3FF}])*(?:\\u200D\\p{Extended_Pictographic}\\uFE0F?)*', 'gu');
  var RX_ICON1 = new RegExp(RX_ICON.source, 'u');
  // Symbols such as hearts, card suits and play triangles stay text, never colour emoji.
  var RX_TEXTSYM = /([\u2190-\u21FF\u2300-\u23FF\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF])\uFE0F?(?!\uFE0E)/g;
  var RX_TEXTSYM1 = /[\u2190-\u21FF\u2300-\u23FF\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF]/;
  function textSym(s) { return RX_TEXTSYM1.test(s) ? s.replace(RX_TEXTSYM, '$1\uFE0E') : s; }

  var segCache = new Map();
  function segments(s) {
    var hit = segCache.get(s); if (hit !== undefined) return hit;
    var out = null;
    if (RX_ICON1.test(s)) {
      out = []; var last = 0, m; RX_ICON.lastIndex = 0;
      while ((m = RX_ICON.exec(s))) {
        if (m.index > last) out.push({ t: s.slice(last, m.index) });
        if (m[1]) out.push({ i: m[1] });
        last = m.index + m[0].length;
      }
      if (last < s.length) out.push({ t: s.slice(last) });
      // "🔒 Locked" without its icon should not keep a leading space.
      if (out.length && out[0].t && !out.some(function (x) { return x.i; })) out[0].t = out[0].t.replace(/^\s+/, '');
    }
    if (segCache.size > 1500) segCache.clear();
    segCache.set(s, out);
    return out;
  }
  function stripEmoji(s) {
    return s.replace(RX_ICON, '').replace(/\s{2,}/g, ' ').trim();
  }

  var paths = {};
  function path(k) {
    var p = paths[k];
    if (!p && typeof Path2D !== 'undefined') p = paths[k] = new Path2D(ICONS[k][1]);
    return p;
  }

  function patchText(P) {
    if (!P || !P.fillText) return;
    var fill = P.fillText, stroke = P.strokeText, measure = P.measureText;
    function px(ctx) {
      var m = /(\d*\.?\d+)px/.exec(ctx.font); return m ? +m[1] : 10;
    }
    function layout(ctx, seg) {
      var size = px(ctx), isz = size * 1.08, gap = size * 0.06, total = 0, ws = [];
      seg.forEach(function (x) {
        var w = x.i ? isz + gap * 2 : measure.call(ctx, textSym(x.t)).width;
        ws.push(w); total += w;
      });
      return { size: size, isz: isz, gap: gap, total: total, ws: ws };
    }
    function draw(ctx, seg, x, y, maxW, isStroke) {
      var L = layout(ctx, seg), sc = maxW > 0 && L.total > maxW ? maxW / L.total : 1;
      var a = ctx.textAlign, rtl = ctx.direction === 'rtl', w = L.total * sc, x0 = x;
      if (a === 'center') x0 = x - w / 2;
      else if (a === 'right' || (a === 'end' && !rtl) || (a === 'start' && rtl)) x0 = x - w;
      var bl = ctx.textBaseline, top;
      if (bl === 'middle') top = -L.isz / 2;
      else if (bl === 'top' || bl === 'hanging') top = L.size * 0.02;
      else if (bl === 'bottom' || bl === 'ideographic') top = -L.isz;
      else top = -L.isz * 0.82;
      ctx.save();
      ctx.translate(x0, y);
      if (sc !== 1) ctx.scale(sc, 1);
      ctx.textAlign = 'left';
      ctx.direction = 'ltr';
      var cx = 0;
      seg.forEach(function (s, n) {
        if (s.i) {
          var ic = ICONS[s.i], p = path(s.i), vb = ic[0], k = L.isz / vb;
          if (p) {
            ctx.save();
            ctx.translate(cx + L.gap + (ic[2] ? L.isz : 0), top);
            ctx.scale(ic[2] ? -k : k, k);
            if (isStroke) { ctx.lineWidth = ctx.lineWidth / k; ctx.stroke(p); } else ctx.fill(p);
            ctx.restore();
          }
        } else if (s.t) {
          (isStroke ? stroke : fill).call(ctx, textSym(s.t), cx, 0);
        }
        cx += L.ws[n];
      });
      ctx.restore();
    }
    P.fillText = function (t, x, y, maxW) {
      var s = typeof t === 'string' ? t : String(t), seg = segments(s);
      if (!seg) return arguments.length > 3 ? fill.call(this, textSym(s), x, y, maxW) : fill.call(this, textSym(s), x, y);
      draw(this, seg, x, y, maxW, false);
    };
    P.strokeText = function (t, x, y, maxW) {
      var s = typeof t === 'string' ? t : String(t), seg = segments(s);
      if (!seg) return arguments.length > 3 ? stroke.call(this, textSym(s), x, y, maxW) : stroke.call(this, textSym(s), x, y);
      draw(this, seg, x, y, maxW, true);
    };
    P.measureText = function (t) {
      var s = typeof t === 'string' ? t : String(t), seg = segments(s);
      if (!seg) return measure.call(this, textSym(s));
      var L = layout(this, seg), plain = seg.map(function (x) { return x.t || ''; }).join('');
      var m = measure.call(this, textSym(plain) || ' '), o = {};
      for (var k in m) { try { if (typeof m[k] !== 'function') o[k] = m[k]; } catch (e) {} }
      o.width = L.total;
      o.actualBoundingBoxLeft = 0;
      o.actualBoundingBoxRight = L.total;
      return o;
    };
  }

  [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D].forEach(function (C) {
    if (C) { patchFont(C.prototype); patchText(C.prototype); }
  });

  /* ---------- page text ---------- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  function icon(k, raw) {
    var ic = ICONS[k], svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'bn-ic');
    svg.setAttribute('viewBox', '0 0 ' + ic[0] + ' ' + ic[0]);
    svg.setAttribute('aria-hidden', 'true');
    if (ic[2]) svg.style.transform = 'scaleX(-1)';
    var d = document.createElementNS(SVGNS, 'desc');
    d.textContent = raw; // keeps textContent the same as before, for game code that reads it back
    var p = document.createElementNS(SVGNS, 'path');
    p.setAttribute('d', ic[1]);
    svg.appendChild(d); svg.appendChild(p);
    return svg;
  }
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, NOSCRIPT: 1, CODE: 1, PRE: 1 };
  var PLAIN = { TITLE: 1, OPTION: 1, OPTGROUP: 1 };
  var made = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function fixNode(n) {
    var par = n.parentNode;
    if (!par || par.namespaceURI === SVGNS || SKIP[par.nodeName] || par.isContentEditable) return;
    var s = n.data, prev = made && made.get(n);
    if (prev) {
      if (prev.data === s) return; // our own write
      prev.els.forEach(function (x) { if (x.parentNode === par) par.removeChild(x); });
      made.delete(n);
    }
    if (!RX_ICON1.test(s)) return;
    if (PLAIN[par.nodeName]) { n.data = stripEmoji(s); return; }
    var seg = segments(s); if (!seg) return;
    var raws = s.match(RX_ICON) || [], ri = 0, after = n.nextSibling, mine = [], i = 0;
    var head = seg[0].t !== undefined ? seg[0].t : '';
    if (seg[0].t !== undefined) i = 1;
    for (; i < seg.length; i++) {
      var x = seg[i], el;
      if (x.i) {
        while (ri < raws.length && raws[ri].indexOf(x.i) !== 0) ri++;
        el = icon(x.i, raws[ri++] || x.i);
      } else el = document.createTextNode(x.t);
      par.insertBefore(el, after); mine.push(el);
    }
    if (made) made.set(n, { els: mine, data: head });
    n.data = head;
  }
  function fixTree(root) {
    if (!root) return;
    if (root.nodeType === 3) { fixNode(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) fixAttrs(root);
    var w = document.createTreeWalker(root, 4 /* text */), list = [], n;
    while ((n = w.nextNode())) if (RX_ICON1.test(n.data)) list.push(n);
    list.forEach(fixNode);
    if (root.querySelectorAll) {
      var els = root.querySelectorAll('[title],[placeholder],[aria-label]');
      for (var i = 0; i < els.length; i++) fixAttrs(els[i]);
    }
  }
  var ATTRS = ['title', 'placeholder', 'aria-label'];
  function fixAttrs(el) {
    if (!el.getAttribute) return;
    for (var i = 0; i < ATTRS.length; i++) {
      var v = el.getAttribute(ATTRS[i]);
      if (v && RX_ICON1.test(v)) el.setAttribute(ATTRS[i], stripEmoji(v));
    }
  }
  function start() {
    fixTree(document.body);
    if (document.title && RX_ICON1.test(document.title)) document.title = stripEmoji(document.title);
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'characterData') fixNode(m.target);
        else if (m.type === 'attributes') fixAttrs(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) {
          var a = m.addedNodes[j];
          if (a.nodeType === 1 && a.namespaceURI === SVGNS && a.getAttribute('class') === 'bn-ic') continue;
          fixTree(a);
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);

  ['alert', 'confirm', 'prompt'].forEach(function (k) {
    var f = window[k]; if (typeof f !== 'function') return;
    window[k] = function (msg) {
      var a = [].slice.call(arguments);
      if (typeof msg === 'string') a[0] = stripEmoji(msg);
      return f.apply(window, a);
    };
  });

  window.BNLook = { font: mapFont, stack: STACK, strip: stripEmoji };
})();
