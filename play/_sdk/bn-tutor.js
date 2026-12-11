/* Beatnivo tutor: learn by playing (MIT).
   Shows one small step at a time ("WASD move", "Space jump", "walk onto the glowing pad")
   and ticks it off as soon as the player has done it. No text walls, no modal.

   BNTutor.run({
     id: 'my-game',                     // saved as done per game
     ready: () => bool,                 // start once this is true (e.g. the start card is closed)
     replay: element,                   // optional button that replays the tutor
     steps: [{ keys: ['W','A','S','D'], touch: 'Left stick', text: 'move', done: (t) => t.moved }, ...]
   });
   Each step's done(t) is polled; t has: moved, jumped, looked, pressed(code), num(id), text(id), since (seconds in step), start (values at step start). */
(function () {
  'use strict';
  var css = '.bnt{position:absolute;left:50%;bottom:max(76px,calc(env(safe-area-inset-bottom) + 70px));transform:translate(-50%,12px);z-index:5;' +
    'display:flex;align-items:center;gap:10px;padding:10px 16px 10px 12px;border-radius:14px;background:rgba(12,14,20,.9);border:1px solid rgba(255,255,255,.14);' +
    'color:#f4f6fb;font:600 16px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 12px 32px rgba(0,0,0,.35);opacity:0;pointer-events:none;' +
    'transition:opacity .25s,transform .25s;white-space:nowrap;max-width:94vw}' +
    '.bnt.on{opacity:1;transform:translate(-50%,0)}.bnt.ok{border-color:#3be08a}' +
    '.bnt .k{display:inline-grid;place-items:center;min-width:30px;height:30px;padding:0 8px;border-radius:7px;background:#f4f6fb;color:#12141a;font:800 14px/1 system-ui,sans-serif;box-shadow:0 3px 0 #9aa3b5}' +
    '.bnt .ks{display:flex;gap:4px}.bnt .tx{padding-left:2px}.bnt .ck{display:none;color:#3be08a;font-size:20px}.bnt.ok .ck{display:inline}' +
    '.bnt .dots{display:flex;gap:4px;margin-left:6px}.bnt .dots i{width:6px;height:6px;border-radius:50%;background:rgba(255,255,255,.22)}.bnt .dots i.on{background:#ffca42}' +
    '.bnt-hl{outline:3px solid #ffca42;outline-offset:3px;animation:bnthl 1.2s ease-in-out infinite}@keyframes bnthl{50%{outline-color:rgba(255,202,66,.25)}}' +
    '@media (prefers-reduced-motion:reduce){.bnt-hl{animation:none}}' +
    '.clean .bnt,.cover .bnt{display:none!important}';
  function addCss() { if (document.getElementById('bnt-css')) return; var s = document.createElement('style'); s.id = 'bnt-css'; s.textContent = css; document.head.appendChild(s); }

  var MOVE = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1 };
  function numOf(id) { var e = document.getElementById(id); if (!e) return NaN; var m = (e.textContent || '').replace(/[,\s]/g, '').match(/-?\d+(\.\d+)?/); if (!m) return NaN; var n = parseFloat(m[0]), t = e.textContent; if (/k/i.test(t)) n *= 1e3; if (/M/.test(t)) n *= 1e6; return n; }
  function textOf(id) { var e = document.getElementById(id); return e ? e.textContent : ''; }

  function run(cfg) {
    addCss();
    var touch = (window.BN && BN.touch) || matchMedia('(pointer:coarse)').matches;
    var key = 'tutor-' + cfg.id;
    var done = !!(window.BN && BN.load ? BN.load(key, false) : false);
    var t = { moved: false, jumped: false, looked: false, codes: {}, since: 0, start: {},
      pressed: function (c) { return !!t.codes[c]; }, num: numOf, text: textOf };
    var moveHeld = 0, dragD = 0, down = null;
    addEventListener('keydown', function (e) { t.codes[e.code] = true; if (MOVE[e.code]) moveHeld = moveHeld || performance.now(); if (e.code === 'Space') t.jumped = true; }, true);
    addEventListener('keyup', function (e) { if (MOVE[e.code] && moveHeld && performance.now() - moveHeld > 350) t.moved = true; if (MOVE[e.code]) moveHeld = 0; }, true);
    addEventListener('pointerdown', function (e) { down = { x: e.clientX, y: e.clientY, left: e.clientX < innerWidth / 2 }; dragD = 0; }, true);
    addEventListener('pointermove', function (e) { if (!down) return; dragD = Math.hypot(e.clientX - down.x, e.clientY - down.y); if (dragD > 60) { if (touch && down.left) t.moved = true; else t.looked = true; } }, true);
    addEventListener('pointerup', function () { down = null; }, true);
    var jb = document.querySelectorAll('.tb.jump,#jumpBtn'); jb.forEach(function (b) { b.addEventListener('pointerdown', function () { t.jumped = true; }); });

    var el = document.createElement('div'); el.className = 'bnt'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    if (cfg.top) { el.style.bottom = 'auto'; el.style.top = cfg.top; }
    document.body.appendChild(el);
    var i = -1, okT = 0, running = false, hl = null;
    function setHL(sel) { if (hl) hl.classList.remove('bnt-hl'); hl = sel ? document.querySelector(sel) : null; if (hl) hl.classList.add('bnt-hl'); }
    function show(k) {
      var s = cfg.steps[k]; t.since = 0; t.start = { cash: s.watch ? numOf(s.watch) : NaN, text: s.watchText ? textOf(s.watchText) : '' };
      var keys = touch ? [] : (s.keys || []);
      var label = touch && s.touch ? s.touch : s.text;
      el.innerHTML = (keys.length ? '<span class="ks">' + keys.map(function (x) { return '<span class="k"></span>'; }).join('') + '</span>' : '') +
        '<span class="tx"></span><span class="ck" aria-hidden="true">✓</span><span class="dots">' + cfg.steps.map(function (_, j) { return '<i' + (j <= k ? ' class="on"' : '') + '></i>'; }).join('') + '</span>';
      var ks = el.querySelectorAll('.k'); keys.forEach(function (x, j) { if (typeof x === 'object') { ks[j].textContent = x.t; ks[j].style.background = x.c; ks[j].style.boxShadow = 'none'; if (x.ink) ks[j].style.color = x.ink; } else ks[j].textContent = x; });
      el.querySelector('.tx').textContent = label;
      el.classList.remove('ok'); el.classList.add('on');
      setHL(s.highlight);
    }
    function begin() {
      running = true; i = 0; okT = 0; t.moved = t.jumped = t.looked = false; t.codes = {};
      show(0);
    }
    function finish() { running = false; el.classList.remove('on'); setHL(null); if (window.BN && BN.save) BN.save(key, true); done = true; }
    var last = performance.now();
    setInterval(function () {
      var now = performance.now(), dt = (now - last) / 1000; last = now;
      if (moveHeld && now - moveHeld > 350) t.moved = true;
      if (!running) { if (!done && cfg.ready()) begin(); return; }
      if (!cfg.ready()) { el.classList.remove('on'); return; } else if (!el.classList.contains('on') && !okT) el.classList.add('on');
      t.since += dt;
      var s = cfg.steps[i];
      if (okT) { okT -= dt; if (okT <= 0) { okT = 0; i++; if (i >= cfg.steps.length) finish(); else show(i); } return; }
      var ok = false; try { ok = s.done(t); } catch (e) { ok = t.since > 20; }
      if (ok || (s.max && t.since > s.max)) { el.classList.add('ok'); setHL(null); okT = 0.8; }
    }, 100);
    if (cfg.replay) cfg.replay.addEventListener('click', function () { done = false; running = false; el.classList.remove('on'); });
  }
  window.BNTutor = { run: run };
})();
