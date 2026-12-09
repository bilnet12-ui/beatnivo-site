// Interface sounds: a short, soft click when you use a menu (opening it and picking an item). They play in their own little audio context, straight to the speakers, so they
// are never recorded, never exported and never go through the song's mixer.
// Settings → Interface sounds turns them off (saved as mv:uiSounds).
(function (MV) {
  'use strict';
  const KEY = 'mv:uiSounds';
  const read = () => { try { return localStorage.getItem(KEY) !== '0'; } catch (e) { return true; } };
  let on = read();
  let ctx = null, out = null;
  let lastAt = 0;

  function audio() {
    if (ctx) return ctx;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      out = ctx.createGain();
      out.gain.value = 0.55;
      out.connect(ctx.destination);
      // follow the output the user picked for the app (Settings → Sound output)
      try { const id = MV.audioOut && MV.audioOut.current(); if (id && ctx.setSinkId) ctx.setSinkId(id).catch(() => {}); } catch (e) { /* default */ }
    } catch (e) { ctx = null; }
    return ctx;
  }

  // one short tone with a fast envelope
  function blip(c, t, f0, f1, dur, vol, type) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.02);
  }
  // a tiny burst of filtered noise (the "tick" of a real switch)
  let noiseBuf = null;
  function tick(c, t, freq, vol, dur) {
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, Math.round(c.sampleRate * 0.05), c.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noiseBuf;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.4;
    g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t); s.stop(t + (dur || 0.04));
  }

  const SOUNDS = {
    click(c, t) { tick(c, t, 3200, 0.35, 0.03); blip(c, t, 1500, 1100, 0.035, 0.05); },
    soft(c, t) { tick(c, t, 2400, 0.22, 0.025); },
    primary(c, t) { tick(c, t, 2000, 0.3, 0.03); blip(c, t, 520, 780, 0.09, 0.09); blip(c, t + 0.035, 780, 1040, 0.08, 0.05); },
    on(c, t) { tick(c, t, 2800, 0.25, 0.03); blip(c, t, 880, 880, 0.05, 0.05); blip(c, t + 0.045, 1320, 1320, 0.06, 0.05); },
    off(c, t) { tick(c, t, 2200, 0.25, 0.03); blip(c, t, 1100, 1100, 0.05, 0.045); blip(c, t + 0.045, 740, 740, 0.06, 0.045); },
    menu(c, t) { tick(c, t, 4200, 0.18, 0.04); blip(c, t, 1300, 1700, 0.05, 0.03); },
    // START CREATING: short and strong (a chord with a low thump)
    confirm(c, t) {
      blip(c, t, 140, 45, 0.28, 0.5);
      [440, 554.37, 659.25, 880].forEach((f, i) => blip(c, t + 0.005 * i, f, f, 0.45, 0.07, 'triangle'));
      tick(c, t, 5000, 0.4, 0.05);
    },
  };

  // play by name (a click within 25 ms of the last one is skipped, so nothing ever stacks up)
  function play(name, force) {
    if (!on && !force) return;
    const now = performance.now();
    if (now - lastAt < 25) return;
    lastAt = now;
    const c = audio();
    if (!c) return;
    if (c.state !== 'running') c.resume().catch(() => {});
    (SOUNDS[name] || SOUNDS.click)(c, c.currentTime + 0.005);
  }

  // which sound a click on this element makes, or none (pads, piano keys and the transport make
  // music themselves; text fields and sliders get no click)
  // Only the menus click: the items in an open menu, and the buttons that open a menu
  // (File, View, Help, Snap, the ⋯ buttons…). Everything else in the studio stays quiet.
  const MENU_OPENERS = '#fileMenuBtn, #viewMenuBtn, #helpBtn, #snapBtn, .tb-more, [aria-haspopup], [data-menu], .tl-menu, .more-btn, button[title="More"], button[title="More kinds of sound"]';
  function soundFor(el) {
    const b = el && el.closest && el.closest('button, [role="button"], [role="menuitem"], [role="menuitemcheckbox"]');
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return null;
    if (b.closest('#menuLayer, .menu')) return b.matches('.on, [aria-checked="true"]') ? 'off' : 'menu';
    if (b.matches(MENU_OPENERS)) return 'click';
    return null;
  }
  function soundForAll(el) {
    const b = el && el.closest && el.closest('button, [role="button"], [role="tab"], [role="menuitem"], [role="switch"], a[href], input[type="checkbox"], input[type="radio"], select, .st-card');
    if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return null;
    if (b.closest('[data-nosound], .pad, .cell, .mk-key, .pr-keys, .pr-key, .lib-item, .tile, .inst-tile, #intro')) return null;
    if (b.matches('#playBtn, #stopBtn, #recBtn, #metroBtn, .lp-play, .preview')) return null;
    if (b.matches('.primary, .btn-primary, #exportBtn, #saveBtn')) return 'primary';
    if (b.closest('#menuLayer')) return 'menu';
    if (b.matches('[aria-pressed], [role="switch"], input[type="checkbox"]')) {
      // the state after this click: aria-pressed flips on click, so read it before it changes
      const was = b.getAttribute('aria-pressed') === 'true' || b.checked === true || b.getAttribute('aria-checked') === 'true';
      return b.matches('input[type="checkbox"]') ? (b.checked ? 'off' : 'on') : (was ? 'off' : 'on');
    }
    if (b.matches('.ms, .mini, .sm, .ibtn.sm')) return 'soft';
    return 'click';
  }
  // pointerdown feels instant; a keyboard press (Enter / Space) comes as a click with detail 0
  document.addEventListener('pointerdown', (e) => {
    if (!on || e.button !== 0) return;
    const s = soundFor(e.target);
    if (s) play(s);
  }, true);
  document.addEventListener('click', (e) => {
    if (!on || e.detail !== 0) return;
    const s = soundFor(e.target);
    if (s) play(s);
  }, true);

  MV.uiSound = {
    play,
    get on() { return on; },
    set(v) { on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* not saved */ } },
    soundFor,
    soundForAll,
    // the intro shares this context so its music and the clicks never fight over the speakers
    context: audio,
  };
})(window.MV = window.MV || {});
