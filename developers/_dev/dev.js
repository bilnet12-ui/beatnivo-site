/* Beatnivo Developers: small progressive enhancements (menu, code blocks, table of contents). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  /* ---------- mobile menu ---------- */
  var btn = $('#menuBtn');
  if (btn) {
    btn.addEventListener('click', function () {
      var open = document.body.classList.toggle('nav-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function (e) {
      if (!document.body.classList.contains('nav-open')) return;
      if (e.target.closest('.side') || e.target.closest('#menuBtn')) return;
      document.body.classList.remove('nav-open'); btn.setAttribute('aria-expanded', 'false');
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && document.body.classList.contains('nav-open')) { document.body.classList.remove('nav-open'); btn.setAttribute('aria-expanded', 'false'); btn.focus(); }
    });
  }

  /* ---------- syntax highlighting (tiny, safe: works on textContent) ---------- */
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  var RULES = {
    js: [
      ['t-c', /\/\*[\s\S]*?\*\/|\/\/[^\n]*/y],
      ['t-s', /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/y],
      ['t-bn', /\bBN(?:\.[A-Za-z_]\w*)*/y],
      ['t-k', /\b(?:var|let|const|function|return|if|else|for|while|new|true|false|null|undefined|typeof|this|of|in|async|await|switch|case|break)\b/y],
      ['t-n', /\b\d+(?:\.\d+)?\b/y],
      ['t-f', /\b[A-Za-z_]\w*(?=\()/y]
    ],
    html: [
      ['t-c', /<!--[\s\S]*?-->/y],
      ['t-t', /<\/?[A-Za-z][\w-]*|\/?>/y],
      ['t-s', /"[^"\n]*"/y],
      ['t-a', /\b[\w-]+(?==")/y]
    ],
    json: [
      ['t-s', /"(?:\\.|[^"\\\n])*"/y],
      ['t-n', /-?\b\d+(?:\.\d+)?\b/y],
      ['t-k', /\b(?:true|false|null)\b/y]
    ],
    bash: [
      ['t-c', /#[^\n]*/y],
      ['t-s', /'[^'\n]*'|"[^"\n]*"/y]
    ]
  };
  function highlight(text, lang) {
    var rules = RULES[lang]; if (!rules) return esc(text);
    var out = '', plain = '', i = 0;
    while (i < text.length) {
      var hit = null;
      for (var r = 0; r < rules.length; r++) {
        var re = rules[r][1]; re.lastIndex = i;
        var m = re.exec(text);
        if (m && m[0].length) { hit = [rules[r][0], m[0]]; break; }
      }
      if (hit) {
        if (plain) { out += esc(plain); plain = ''; }
        out += '<span class="' + hit[0] + '">' + esc(hit[1]) + '</span>';
        i += hit[1].length;
      } else {
        /* skip a whole identifier so keywords never match inside words */
        var w = /[A-Za-z_$][\w$]*/y; w.lastIndex = i; var wm = w.exec(text);
        if (wm && lang === 'js' && !/^BN$/.test(wm[0])) { plain += wm[0]; i += wm[0].length; }
        else { plain += text[i]; i++; }
      }
    }
    return out + esc(plain);
  }

  var LANG = { js: 'JavaScript', html: 'HTML', json: 'JSON', bash: 'Terminal', text: 'Text' };
  $$('pre[data-lang]').forEach(function (pre) {
    var lang = pre.getAttribute('data-lang'), code = pre.querySelector('code') || pre;
    var raw = code.textContent.replace(/^\n/, '').replace(/\s+$/, '');
    code.innerHTML = highlight(raw, lang);
    var wrap = document.createElement('div'); wrap.className = 'pre';
    var bar = document.createElement('div'); bar.className = 'pre__bar';
    var label = document.createElement('span');
    var file = pre.getAttribute('data-file');
    label.className = file ? 'pre__file' : 'pre__lang';
    label.textContent = file || LANG[lang] || lang;
    var copy = document.createElement('button'); copy.type = 'button'; copy.className = 'copy';
    copy.innerHTML = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg><span>Copy</span>';
    copy.setAttribute('aria-label', 'Copy code');
    copy.addEventListener('click', function () {
      var raw = code.textContent;
      var done = function () { copy.classList.add('ok'); copy.lastChild.textContent = 'Copied'; setTimeout(function () { copy.classList.remove('ok'); copy.lastChild.textContent = 'Copy'; }, 1600); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(raw).then(done, function () { fallback(raw); done(); });
      else { fallback(raw); done(); }
    });
    bar.appendChild(label); bar.appendChild(copy);
    pre.parentNode.insertBefore(wrap, pre);
    wrap.appendChild(bar); wrap.appendChild(pre);
  });
  function fallback(text) {
    var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { /* ignore */ } document.body.removeChild(ta);
  }

  /* ---------- open FAQ entries linked by #hash ---------- */
  function openHash() {
    var id = decodeURIComponent(location.hash.slice(1)); if (!id) return;
    var el = document.getElementById(id);
    if (el && el.tagName === 'DETAILS') { el.open = true; el.scrollIntoView({ block: 'start' }); }
  }
  window.addEventListener('hashchange', openHash); openHash();

  /* ---------- heading anchors + table of contents ---------- */
  var doc = $('.doc'), toc = $('#toc');
  if (doc) {
    var heads = $$('h2[id], h3[id]', doc);
    heads.forEach(function (h) {
      var a = document.createElement('a'); a.className = 'anchor'; a.href = '#' + h.id; a.textContent = '#'; a.setAttribute('aria-label', 'Link to this section');
      h.appendChild(a);
    });
    if (toc && heads.length > 1) {
      var list = document.createElement('nav'); list.setAttribute('aria-label', 'On this page');
      var links = heads.map(function (h) {
        var a = document.createElement('a'); a.href = '#' + h.id;
        a.textContent = h.getAttribute('data-toc') || h.firstChild.textContent;
        if (h.tagName === 'H3') a.className = 'l3';
        list.appendChild(a); return a;
      });
      toc.appendChild(list); toc.hidden = false;
      var spy = function () {
        var y = window.scrollY + 120, cur = 0;
        for (var i = 0; i < heads.length; i++) if (heads[i].offsetTop <= y) cur = i;
        links.forEach(function (l, i) { l.classList.toggle('on', i === cur); });
      };
      window.addEventListener('scroll', spy, { passive: true }); spy();
    }
  }
})();
