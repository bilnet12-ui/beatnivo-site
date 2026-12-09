// The intro: 16 seconds of light, sound and a little beat the first time Beatnivo opens.
//   0–3 s   a point of light pulses on black, the logo lights up like neon, a low synth hums
//   3–7 s   a sound wave runs over the screen, a beat builds (kick, hi-hat, bass), colours follow it
//   7–12 s  three cards: CREATE (a pad is hit), MIX (faders move), PRODUCE (a loop starts)
//   12–16 s a riser and a small drop, the logo moves up left, the studio shows through, READY TO CREATE?
//   then    START CREATING → a short, strong sound and the studio
// It shows once (mv:introSeen). Skip intro (or Esc) goes straight to the studio. Help → Play the
// intro again shows it any time. All sound is made here with Web Audio: no files, nothing to load.
// If sound can not start by itself, it starts at the first click or key.
(function (MV) {
  'use strict';
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* not saved */ } },
  };
  const BEAT = 0.5; // 120 BPM
  const T = { logo: 1.0, s2: 3, s3: 7, create: 7.4, mix: 9.0, produce: 10.6, s4: 12, drop: 14.5, ready: 15.2, loop: 16.5 };
  const reduced = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();
  const NAME = 'BEATNIVO';

  // ---------- the music: one list of timed events, used for both sound and picture ----------
  const A1 = 55, F1 = 43.65, C2 = 65.41, G1 = 49.0;
  const note = (n) => 440 * Math.pow(2, (n - 69) / 12);
  function buildScore() {
    const ev = [];
    const add = (t, type, o) => ev.push(Object.assign({ t, type }, o || {}));
    add(0, 'drone', { dur: 17 });
    [0.5, 1.5, 2.5].forEach((t) => add(t, 'heart'));
    add(T.logo, 'bell', { f: note(81) });
    add(T.logo + 0.24, 'bell', { f: note(88), v: 0.5 });
    add(T.s2, 'whoosh');
    // the beat builds: kick from 3 s, hi-hats from 4 s, clap and bass from 5 s
    for (let t = T.s2; t < T.s4 - 0.01; t += BEAT) add(t, 'kick', { v: t >= T.s3 ? 0.7 : 0.95 });
    for (let t = 4 + BEAT / 2; t < T.s4; t += BEAT) add(t, 'hat', { v: t >= T.s3 ? 0.18 : 0.25 });
    for (let t = 5.5; t < T.s4; t += 2 * BEAT) add(t, 'clap', { v: t >= T.s3 ? 0.35 : 0.5 });
    const roots = [A1, F1, C2, G1];
    for (let t = 5; t < T.s4 - 0.01; t += BEAT) add(t + BEAT / 2, 'bass', { f: roots[Math.floor((t - 5) / 2) % 4], dur: 0.22 });
    // the words of scene 2 come in with small ticks
    [3.6, 3.85, 4.1, 4.35, 4.6].forEach((t, i) => add(t, 'blip', { f: 1200 + i * 180 }));
    // the three cards
    add(T.create, 'card'); [0, 0.125, 0.25, 0.375, 0.625].forEach((d, i) => add(T.create + 0.06 + d, 'pad', { i: [4, 1, 7, 3, 5][i] }));
    add(T.mix, 'card'); add(T.mix + 0.05, 'swell', { dur: 1.4 });
    add(T.produce, 'card');
    const arp = [57, 60, 64, 69, 64, 60, 64, 67];
    for (let t = T.produce + 0.05, i = 0; t < T.s4; t += BEAT / 4, i++) add(t, 'pluck', { f: note(arp[i % 8] + 12) });
    // the build-up: a riser and a snare roll that gets faster, then the drop
    add(T.s4, 'move'); add(T.s4, 'riser', { dur: T.drop - T.s4 });
    for (let t = 12.5; t < 13.5; t += BEAT / 2) add(t, 'snare', { v: 0.2 + (t - 12.5) * 0.15 });
    for (let t = 13.5; t < 14.0; t += BEAT / 4) add(t, 'snare', { v: 0.4 });
    for (let t = 14.0; t < T.drop - 0.01; t += BEAT / 8) add(t, 'snare', { v: 0.45 + (t - 14) * 0.6 });
    add(T.drop, 'impact');
    add(T.drop, 'stab');
    for (let t = T.drop; t < T.loop - 0.01; t += BEAT) add(t, 'kick', { v: 1 });
    for (let t = T.drop + BEAT / 2; t < T.loop; t += BEAT) add(t, 'hat', { v: 0.25 }), add(t, 'bass', { f: A1, dur: 0.2 });
    for (let t = T.drop, i = 0; t < T.loop; t += BEAT / 4, i++) add(t, 'pluck', { f: note(arp[i % 8] + 12), v: 0.8 });
    add(T.ready, 'chime');
    // after the drop a soft loop keeps the room alive while you decide (and fades away after a while)
    for (let i = 0; i < 8; i++) {
      const t0 = T.loop + i * 4, fade = Math.max(0, 1 - i / 8);
      add(t0, 'pad', { chord: i % 2 ? [53, 57, 60, 64] : [57, 60, 64, 67], dur: 3.9, v: 0.5 * fade, soft: true });
      for (let k = 0; k < 8; k++) add(t0 + k * BEAT + BEAT / 2, 'hat', { v: 0.08 * fade });
      for (let k = 0; k < 4; k++) add(t0 + k * BEAT * 2, 'pluck', { f: note(arp[(i * 4 + k) % 8] + 12), v: 0.3 * fade });
    }
    return ev.sort((a, b) => a.t - b.t);
  }

  // ---------- the synth ----------
  function makeSynth(ctx) {
    const master = ctx.createGain();
    master.gain.value = 0.0001;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    // a limiter last, so the kicks and the drop never clip
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    const trim = ctx.createGain();
    trim.gain.value = 0.82;
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    master.connect(comp); comp.connect(lim); lim.connect(trim); trim.connect(an); an.connect(ctx.destination);
    // a delay for the bells, plucks and claps
    const dl = ctx.createDelay(1), fb = ctx.createGain(), dlf = ctx.createBiquadFilter(), send = ctx.createGain();
    dl.delayTime.value = BEAT * 0.75; fb.gain.value = 0.38; dlf.type = 'lowpass'; dlf.frequency.value = 3200; send.gain.value = 0.5;
    send.connect(dl); dl.connect(dlf); dlf.connect(fb); fb.connect(dl); dlf.connect(master);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    { const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const live = new Set();
    const keep = (n, end) => { live.add(n); n.onended = () => live.delete(n); n.stop(end); };

    function env(g, t, a, peak, d, end) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, end || t + a + d);
    }
    function osc(type, f, t, end, dest) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(dest); o.start(t); keep(o, end + 0.05); return o; }
    function noise(t, end, dest) { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.connect(dest); s.start(t, Math.random()); keep(s, end + 0.05); return s; }
    function gain(dest) { const g = ctx.createGain(); g.connect(dest); return g; }
    function filt(type, f, q, dest) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || 0.7; b.connect(dest); return b; }

    const V = {
      drone(t, e, skip) {
        const end = t + e.dur - skip;
        const g = gain(master), lp = filt('lowpass', 180, 6, g);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.13, t + Math.max(0.05, 1.6 - skip));
        g.gain.setValueAtTime(0.13, Math.max(t + 0.06, T.s2 - skip + t));
        g.gain.exponentialRampToValueAtTime(0.07, Math.max(t + 0.1, T.s2 + 1 - skip + t));
        g.gain.setValueAtTime(0.07, Math.max(t + 0.12, T.s4 - skip + t));
        g.gain.exponentialRampToValueAtTime(0.15, Math.max(t + 0.14, T.drop - skip + t));
        g.gain.exponentialRampToValueAtTime(0.0001, end);
        lp.frequency.setValueAtTime(180, t);
        lp.frequency.exponentialRampToValueAtTime(1300, t + Math.max(0.1, 3 - skip));
        lp.frequency.exponentialRampToValueAtTime(500, t + Math.max(0.2, 5 - skip));
        lp.frequency.setValueAtTime(500, Math.max(t + 0.25, T.s4 - skip + t));
        lp.frequency.exponentialRampToValueAtTime(5000, Math.max(t + 0.3, T.drop - skip + t));
        lp.frequency.exponentialRampToValueAtTime(700, Math.max(t + 0.35, T.drop + 1.2 - skip + t));
        [A1, A1 * 1.007, A1 * 2.003, A1 * 1.5].forEach((f, i) => osc(i === 3 ? 'triangle' : 'sawtooth', f, t, end, lp));
        osc('sine', A1 / 2, t, end, g);
      },
      heart(t) { V.kick(t, { v: 0.35 }); },
      kick(t, e) {
        const g = gain(master), o = osc('sine', 160, t, t + 0.4, g);
        o.frequency.exponentialRampToValueAtTime(42, t + 0.13);
        env(g, t, 0.003, 0.95 * (e.v || 1), 0.36);
        const cg = gain(master), n = noise(t, t + 0.02, filt('highpass', 3000, 0.7, cg));
        env(cg, t, 0.001, 0.12 * (e.v || 1), 0.015); void n;
      },
      hat(t, e) { const g = gain(master); noise(t, t + 0.06, filt('highpass', 7600, 0.8, g)); env(g, t, 0.002, e.v || 0.2, 0.045); },
      clap(t, e) {
        const g = gain(master), bp = filt('bandpass', 1600, 1.2, g);
        noise(t, t + 0.25, bp);
        g.gain.setValueAtTime(0.0001, t);
        [0, 0.011, 0.022].forEach((d) => { g.gain.setValueAtTime(e.v || 0.4, t + d); g.gain.exponentialRampToValueAtTime(0.02, t + d + 0.009); });
        g.gain.setValueAtTime(e.v || 0.4, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        const s = gain(send); s.gain.value = 0.25; bp.connect(s);
      },
      snare(t, e) {
        const g = gain(master); noise(t, t + 0.18, filt('bandpass', 1900, 0.9, g)); env(g, t, 0.002, e.v || 0.4, 0.13);
        const tg = gain(master), o = osc('triangle', 200, t, t + 0.12, tg); o.frequency.exponentialRampToValueAtTime(140, t + 0.08); env(tg, t, 0.002, (e.v || 0.4) * 0.6, 0.08);
      },
      bass(t, e) {
        const g = gain(master), lp = filt('lowpass', 900, 7, g), o = osc('sawtooth', e.f, t, t + e.dur + 0.05, lp);
        o.detune.value = -4; osc('square', e.f * 0.5, t, t + e.dur + 0.05, lp);
        lp.frequency.setValueAtTime(1500, t); lp.frequency.exponentialRampToValueAtTime(220, t + e.dur);
        env(g, t, 0.005, 0.3, e.dur);
      },
      bell(t, e) {
        const g = gain(master), s = gain(send);
        s.gain.value = 0.7; g.connect(s);
        osc('sine', e.f, t, t + 1.6, g); osc('sine', e.f * 2.76, t, t + 0.6, g);
        env(g, t, 0.004, 0.16 * (e.v || 1), 1.5);
      },
      blip(t, e) { const g = gain(master); osc('sine', e.f, t, t + 0.08, g); env(g, t, 0.002, 0.05, 0.07); },
      whoosh(t) {
        const g = gain(master), bp = filt('bandpass', 300, 2, g); noise(t, t + 0.9, bp);
        bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(5000, t + 0.7);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      },
      card(t) { const g = gain(master); noise(t, t + 0.03, filt('bandpass', 3400, 1.5, g)); env(g, t, 0.001, 0.35, 0.025); const g2 = gain(master); osc('sine', 1500, t, t + 0.05, g2); env(g2, t, 0.002, 0.08, 0.04); },
      pad(t, e) {
        if (e.chord) {
          const g = gain(master), lp = filt('lowpass', e.soft ? 900 : 2000, 1, g), s = gain(send);
          s.gain.value = 0.3; lp.connect(s);
          e.chord.forEach((n) => { osc('sawtooth', note(n), t, t + e.dur, lp).detune.value = 7; osc('sawtooth', note(n), t, t + e.dur, lp).detune.value = -7; });
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * (e.v || 1), t + 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + e.dur);
          return;
        }
        // a pad on the CREATE card: a drum hit (tom, snare, clap…)
        const kind = e.i % 3;
        if (kind === 0) V.snare(t, { v: 0.45 });
        else if (kind === 1) V.clap(t, { v: 0.45 });
        else { const g = gain(master), o = osc('sine', 220, t, t + 0.3, g); o.frequency.exponentialRampToValueAtTime(110, t + 0.25); env(g, t, 0.003, 0.5, 0.28); }
      },
      swell(t, e) {
        const g = gain(master), lp = filt('lowpass', 300, 4, g), s = gain(send);
        s.gain.value = 0.25; lp.connect(s);
        [57, 60, 64, 69].forEach((n) => [-12, 0, 12].forEach((d) => { osc('sawtooth', note(n), t, t + e.dur + 0.4, lp).detune.value = d; }));
        lp.frequency.setValueAtTime(300, t); lp.frequency.exponentialRampToValueAtTime(3800, t + e.dur * 0.8); lp.frequency.exponentialRampToValueAtTime(900, t + e.dur + 0.3);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.25); g.gain.setValueAtTime(0.05, t + e.dur); g.gain.exponentialRampToValueAtTime(0.0001, t + e.dur + 0.35);
      },
      pluck(t, e) {
        const g = gain(master), lp = filt('lowpass', 3000, 3, g), s = gain(send);
        s.gain.value = 0.35; g.connect(s);
        osc('square', e.f, t, t + 0.2, lp); osc('sawtooth', e.f * 1.003, t, t + 0.2, lp);
        lp.frequency.setValueAtTime(4200, t); lp.frequency.exponentialRampToValueAtTime(500, t + 0.16);
        env(g, t, 0.002, 0.06 * (e.v == null ? 1 : e.v), 0.16);
      },
      move(t) { V.whoosh(t); const g = gain(master); osc('sine', 660, t + 0.05, t + 0.5, g); env(g, t + 0.05, 0.02, 0.05, 0.4); },
      riser(t, e, skip) {
        const d = e.dur - skip; if (d < 0.1) return;
        const g = gain(master), hp = filt('highpass', 300, 2, g); noise(t, t + d, hp);
        hp.frequency.setValueAtTime(300, t); hp.frequency.exponentialRampToValueAtTime(9000, t + d);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + d * 0.95); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.02);
        const sg = gain(master), o = osc('sawtooth', 110, t, t + d, filt('lowpass', 1800, 1, sg));
        o.frequency.exponentialRampToValueAtTime(880, t + d);
        sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(0.05, t + d * 0.9); sg.gain.linearRampToValueAtTime(0.0001, t + d);
      },
      impact(t) {
        V.kick(t, { v: 1.2 });
        const g = gain(master), o = osc('sine', 60, t, t + 1.2, g); o.frequency.exponentialRampToValueAtTime(38, t + 1); env(g, t, 0.005, 0.5, 1.1);
        const cg = gain(master), lp = filt('lowpass', 9000, 0.5, cg); noise(t, t + 1.8, lp);
        lp.frequency.exponentialRampToValueAtTime(1200, t + 1.6); env(cg, t, 0.002, 0.22, 1.7);
      },
      stab(t) {
        const g = gain(master), lp = filt('lowpass', 4000, 2, g), s = gain(send);
        s.gain.value = 0.4; lp.connect(s);
        [57, 64, 69, 72, 76].forEach((n) => { osc('sawtooth', note(n), t, t + 0.7, lp).detune.value = 6; osc('sawtooth', note(n), t, t + 0.7, lp).detune.value = -6; });
        lp.frequency.exponentialRampToValueAtTime(700, t + 0.5);
        env(g, t, 0.004, 0.06, 0.6);
      },
      chime(t) { V.bell(t, { f: note(76), v: 0.6 }); V.bell(t + 0.09, { f: note(81), v: 0.45 }); },
    };
    return {
      master, an,
      play(e, when, skip) { const f = V[e.type]; if (f) f(when, e, skip || 0); },
      stopAll(at) { live.forEach((n) => { try { n.stop(at); } catch (er) { /* already stopped */ } }); live.clear(); },
    };
  }

  // ---------- the picture ----------
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const SPK_ON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16 8.5a4.5 4.5 0 0 1 0 7M18.5 6a8 8 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const SPK_OFF = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  function buildDom() {
    const root = h('div', 'intro');
    root.id = 'intro';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Welcome to Beatnivo');
    const cv = h('canvas', 'in-cv');
    const top = h('div', 'in-top');
    const snd = h('button', 'in-btn in-sound');
    snd.type = 'button';
    const skip = h('button', 'in-btn in-skip', 'Skip intro →');
    skip.type = 'button';
    skip.title = 'Skip to the setup (Esc)';
    top.append(snd, skip);
    const logo = h('div', 'in-logo');
    const word = h('div', 'in-word');
    word.setAttribute('aria-label', NAME);
    [...NAME].forEach((ch, i) => { const s = h('span', null, ch); s.style.setProperty('--d', (0.08 * i + (i % 3) * 0.07).toFixed(2) + 's'); s.setAttribute('aria-hidden', 'true'); word.append(s); });
    const tag = h('div', 'in-tag', 'CREATE WITHOUT LIMITS.');
    logo.append(word, tag);
    const l2 = h('div', 'in-line in-l2');
    'EVERY SOUND HAS A STORY.'.split(' ').forEach((w, i) => { const s = h('span', null, w); s.style.setProperty('--i', i); l2.append(s, ' '); });
    const cards = h('div', 'in-cards');
    const mk = (key, title, sub, vis) => {
      const c = h('button', 'in-card in-' + key);
      c.type = 'button';
      c.dataset.card = key;
      const v = h('div', 'in-vis'); v.append(vis);
      c.append(v, h('div', 'in-ct', title), h('div', 'in-cs', sub));
      cards.append(c);
      return c;
    };
    const grid = h('div', 'in-pads');
    for (let i = 0; i < 9; i++) grid.append(h('span'));
    const fad = h('div', 'in-faders');
    for (let i = 0; i < 3; i++) { const f = h('span', 'in-fader'); f.append(h('i')); fad.append(f); }
    const loop = h('div', 'in-loop');
    loop.innerHTML = '<svg viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 20 Q5 4 10 20 T20 20 T30 20 Q35 8 40 20 T50 20 Q55 2 60 20 T70 20 T80 20 Q85 6 90 20 T100 20 Q105 10 110 20 T120 20" fill="none" stroke="currentColor" stroke-width="2"/></svg><i></i>';
    mk('create', 'CREATE', 'Beats and pads', grid);
    mk('mix', 'MIX', 'Faders and effects', fad);
    mk('produce', 'PRODUCE', 'Loops into songs', loop);
    const l3 = h('div', 'in-line in-l3', 'YOUR BEAT. YOUR STYLE. YOUR MUSIC.');
    const fin = h('div', 'in-final');
    const big = h('h1', 'in-big', 'READY TO CREATE?');
    const go = h('button', 'in-go', 'START CREATING →');
    go.type = 'button';
    const lesson = h('button', 'in-link', 'Or learn step by step: Your first beat (about 2 minutes)');
    lesson.type = 'button';
    const clicks = h('label', 'in-check');
    const cb = h('input'); cb.type = 'checkbox'; cb.checked = MV.uiSound ? MV.uiSound.on : true;
    clicks.append(cb, h('span', null, 'Click sounds on buttons'));
    fin.append(big, go, lesson, clicks);
    const tap = h('button', 'in-tap', 'Tap anywhere for sound');
    tap.type = 'button';
    tap.hidden = true;
    const flash = h('div', 'in-flash');
    root.append(cv, flash, logo, l2, cards, l3, fin, top, tap);
    return { root, cv, snd, skip, logo, l2, cards, l3, fin, go, lesson, cb, tap, flash, pads: [...grid.children], faders: [...fad.querySelectorAll('i')] };
  }

  // ---------- running it ----------
  let cur = null;
  function play(opts = {}) {
    if (cur) return cur;
    const auto = !!opts.auto;
    const ui = buildDom();
    document.body.append(ui.root);
    document.body.classList.add('intro-open');
    const score = buildScore();
    let ctx = null, syn = null, audioT0 = 0, next = 0, muted = ls.get('mv:introMuted') === '1';
    const t0 = performance.now();
    let offset = 0; // seconds skipped ahead (tests and Skip to the end)
    const now = () => (performance.now() - t0) / 1000 + offset;
    let raf = 0, done = false, scene = -1, goFocused = false;
    const parts = [];
    const kicks = score.filter((e) => e.type === 'kick' || e.type === 'impact' || e.type === 'heart').map((e) => e.t);
    const padHits = score.filter((e) => e.type === 'pad' && e.i != null);

    function setSoundLabel() {
      ui.snd.innerHTML = (muted ? SPK_OFF : SPK_ON);
      ui.snd.append(h('span', null, muted ? 'Sound off' : 'Sound on'));
      ui.snd.setAttribute('aria-pressed', String(!muted));
      ui.snd.title = muted ? 'Turn the intro sound on' : 'Turn the intro sound off';
    }
    setSoundLabel();

    // sound starts at once when allowed; otherwise resume() is asked for (at the first click or key,
    // browsers let it run a moment later) and the music begins where the picture is by then
    function begin() {
      syn = makeSynth(ctx);
      syn.master.gain.setValueAtTime(0.0001, ctx.currentTime);
      syn.master.gain.exponentialRampToValueAtTime(muted ? 0.0001 : 0.9, ctx.currentTime + 0.08);
      audioT0 = ctx.currentTime - now() + 0.06;
      // skip what has already passed (a drone that is still on plays from here)
      next = 0;
      const n0 = now();
      while (next < score.length && score[next].t + (score[next].dur || 0.05) < n0) next++;
      ui.tap.hidden = true;
      return true;
    }
    function startAudio() {
      if (syn) return true;
      if (done) return false;
      try {
        if (!ctx) ctx = MV.uiSound ? MV.uiSound.context() : new AudioContext();
        if (!ctx) return false;
        if (ctx.state === 'running') return begin();
        ctx.resume().then(() => { if (!syn && !done && ctx.state === 'running') { begin(); pump(); } }).catch(() => {});
        return false;
      } catch (e) { return false; }
    }
    function pump() {
      if (!syn) return;
      const n = now(), horizon = n + 0.2;
      while (next < score.length && score[next].t <= horizon) {
        const e = score[next++];
        const late = Math.max(0, n - e.t);
        if (late > 0.08 && !e.dur) continue; // a short sound that was missed is left out
        syn.play(e, Math.max(ctx.currentTime + 0.01, audioT0 + e.t + late), late);
      }
    }
    // browsers may block sound until the first click or key: then it starts there
    const unlock = () => { if (!syn && startAudio()) pump(); };
    if (!startAudio()) {
      // ask for a tap only if the sound has not started by itself a moment later
      setTimeout(() => { if (!syn && !done) ui.tap.hidden = false; }, 300);
    }
    ui.root.addEventListener('pointerdown', unlock, true);

    // ---------- canvas ----------
    const g = ui.cv.getContext('2d');
    let W = 0, H = 0, dpr = 1;
    function size() {
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      W = ui.root.clientWidth; H = ui.root.clientHeight;
      ui.cv.width = Math.round(W * dpr); ui.cv.height = Math.round(H * dpr);
    }
    size();
    const ro = new ResizeObserver(size);
    ro.observe(ui.root);
    const tbuf = new Float32Array(512);
    function level(t) {
      if (syn && !muted) {
        syn.an.getFloatTimeDomainData(tbuf);
        let s = 0; for (let i = 0; i < tbuf.length; i += 2) s += tbuf[i] * tbuf[i];
        return Math.min(1, Math.sqrt(s / 256) * 3.2);
      }
      return Math.min(1, kickPulse(t) * 0.8 + (t > T.s2 ? 0.15 : 0));
    }
    function kickPulse(t) {
      let last = -9;
      for (let i = 0; i < kicks.length && kicks[i] <= t; i++) last = kicks[i];
      return Math.exp(-(t - last) * 7);
    }
    let lastKick = -1;
    function draw(t) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      // black, opening up to the studio behind in scene 4
      const reveal = t < T.s4 ? 0 : Math.min(1, (t - T.s4) / 1.6);
      g.globalCompositeOperation = 'source-over';
      g.clearRect(0, 0, W, H);
      g.fillStyle = `rgba(4,5,12,${(1 - reveal * 0.3).toFixed(3)})`;
      g.fillRect(0, 0, W, H);
      const cx = W / 2, cy = H / 2;
      const lv = level(t);
      const kp = kickPulse(t);
      const hue = 195 + ((t * 18) % 110) + kp * 30;
      g.globalCompositeOperation = 'lighter';
      // scene 1: the point of light
      if (t < T.s2 + 0.6) {
        const beat = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 - Math.PI / 2);
        const grow = Math.min(1, t / 2.4);
        const fade = t < T.s2 ? 1 : Math.max(0, 1 - (t - T.s2) / 0.6);
        const r = (4 + 10 * grow + 6 * beat) * (1 + kp * 0.6);
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r * 9);
        gr.addColorStop(0, `rgba(220,245,255,${0.95 * fade})`);
        gr.addColorStop(0.12, `hsla(${hue},100%,65%,${0.55 * fade})`);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.beginPath(); g.arc(cx, cy, r * 9, 0, Math.PI * 2); g.fill();
        // the light stretches into a line just before the wave
        if (t > 2.3) {
          const k = Math.min(1, (t - 2.3) / 0.7) * fade;
          const lg = g.createLinearGradient(cx - W * 0.5 * k, 0, cx + W * 0.5 * k, 0);
          lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(0.5, `hsla(${hue},100%,70%,${0.9 * k})`); lg.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = lg; g.fillRect(cx - W * 0.5 * k, cy - 1, W * k, 2);
        }
      }
      // scenes 2–4: the sound wave over the whole screen
      if (t >= T.s2) {
        const k = Math.min(1, (t - T.s2) / 0.8);
        const yBase = t < T.s3 ? cy : t < T.s4 ? H * 0.82 : H * 0.86;
        const amp = (H * 0.05 + H * 0.16 * lv) * k * (t >= T.s3 && t < T.s4 ? 0.55 : 1);
        for (let layer = 0; layer < 3; layer++) {
          g.beginPath();
          const ph = t * (2.2 + layer * 0.7) + layer * 1.7;
          for (let x = 0; x <= W; x += 6) {
            const u = x / W;
            const env = Math.sin(Math.PI * u);
            const y = yBase + Math.sin(u * (9 + layer * 4) + ph) * amp * env * (1 - layer * 0.25)
              + Math.sin(u * 31 + ph * 2.3) * amp * 0.18 * env;
            if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
          }
          g.strokeStyle = `hsla(${hue + layer * 38},100%,${62 + layer * 6}%,${(0.85 - layer * 0.22) * k})`;
          g.lineWidth = 2.2 - layer * 0.5;
          if (!reduced) { g.shadowColor = `hsla(${hue + layer * 38},100%,60%,0.9)`; g.shadowBlur = 14; }
          g.stroke();
        }
        g.shadowBlur = 0;
        // a soft glow that breathes with the music
        const gl = g.createRadialGradient(cx, yBase, 0, cx, yBase, Math.max(W, H) * 0.6);
        gl.addColorStop(0, `hsla(${hue},90%,55%,${0.08 + lv * 0.16})`);
        gl.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gl; g.fillRect(0, 0, W, H);
      }
      // sparks on every kick
      const lk = kicks.filter((k) => k <= t).pop();
      if (!reduced && lk != null && lk !== lastKick && t - lk < 0.1 && lk >= T.s2) {
        lastKick = lk;
        const yb = t < T.s3 ? cy : H * 0.82;
        const nP = lk >= T.drop - 0.01 && lk < T.drop + 0.01 ? 90 : 16;
        for (let i = 0; i < nP; i++) {
          const a = Math.random() * Math.PI * 2, sp = (nP > 20 ? 4 : 1.6) + Math.random() * (nP > 20 ? 9 : 3);
          parts.push({ x: cx + (Math.random() - 0.5) * W * 0.5, y: yb, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1, life: 1, hue: hue + Math.random() * 60 });
        }
      }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.life -= 0.022;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        g.fillStyle = `hsla(${p.hue},100%,70%,${p.life})`;
        g.fillRect(p.x, p.y, 2.2, 2.2);
      }
      g.globalCompositeOperation = 'source-over';
      ui.root.style.setProperty('--hue', hue.toFixed(0));
      ui.root.style.setProperty('--lv', lv.toFixed(3));
      // the white flash at the drop
      const fl = t >= T.drop && !reduced ? Math.max(0, 1 - (t - T.drop) / 0.5) : 0;
      ui.flash.style.opacity = (fl * 0.7).toFixed(3);
    }

    // ---------- scenes (classes on the root; CSS does the moves) ----------
    function sceneOf(t) { return t < T.s2 ? 1 : t < T.s3 ? 2 : t < T.s4 ? 3 : 4; }
    function step() {
      if (done) return;
      const t = now();
      pump();
      const s = sceneOf(t);
      if (s !== scene) {
        scene = s;
        // one class per scene, switched one by one (resetting className would restart the neon)
        for (let k = 1; k <= 4; k++) ui.root.classList.toggle('s' + k, k === s);
        ui.root.classList.toggle('reduced', reduced);
        ui.root.dataset.scene = String(s);
        if (s >= 4 && auto && MV.startOpen && MV.startOpen()) MV.startScreen.hide();
      }
      ui.root.classList.toggle('logo-on', t >= T.logo);
      ui.root.classList.toggle('docked', t >= T.s4);
      ui.root.classList.toggle('ready', t >= T.drop);
      ui.root.classList.toggle('go-on', t >= T.ready);
      const act = (key, at) => ui.root.querySelector('.in-' + key).classList.toggle('act', t >= at && t < T.s4);
      act('create', T.create); act('mix', T.mix); act('produce', T.produce);
      ui.root.classList.toggle('c-create', t >= T.create - 0.3);
      ui.root.classList.toggle('c-mix', t >= T.mix - 0.3);
      ui.root.classList.toggle('c-produce', t >= T.produce - 0.3);
      // pads that are hit, faders that move
      ui.pads.forEach((p, i) => { const hit = padHits.some((e) => e.i === i && t >= e.t && t < e.t + 0.14); p.classList.toggle('hit', hit); });
      const mixT = Math.max(0, Math.min(1.4, t - T.mix));
      ui.faders.forEach((f, i) => {
        const v = t < T.mix ? 0.25 : 0.25 + 0.6 * Math.sin(Math.min(1, mixT / (1.0 + i * 0.2)) * Math.PI * (0.5 + i * 0.25)) ** 2;
        f.style.bottom = (v * 100).toFixed(1) + '%';
      });
      draw(t);
      if (t >= T.ready && !goFocused) { goFocused = true; if (!document.activeElement || document.activeElement === ui.root || !ui.root.contains(document.activeElement)) ui.go.focus({ preventScroll: true }); }
      raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);

    // ---------- leaving ----------
    function finish(how) {
      if (done) return;
      done = true;
      ls.set('mv:introSeen', INTRO_VERSION);
      try { localStorage.removeItem('mv:introPending'); } catch (e) { /* ok */ }
      if (window.api && window.api.flushStorage) window.api.flushStorage().catch(() => {});
      // the first time, the intro leads to the setup (name and work mode) and then the start page;
      // it no longer hides the start page or makes the app open straight in the studio next time
      const setup = auto && MV.onboarding && ls.get('mv:onboarded') !== '1';
      if (setup) MV.onboarding.open({ lesson: how === 'lesson' });
      if (MV.uiSound) MV.uiSound.set(ui.cb.checked);
      if (syn) {
        const at = ctx.currentTime;
        syn.master.gain.cancelScheduledValues(at);
        syn.master.gain.setValueAtTime(syn.master.gain.value, at);
        syn.master.gain.exponentialRampToValueAtTime(0.0001, at + (how === 'skip' ? 0.25 : 0.6));
        setTimeout(() => { try { syn.stopAll(); syn.master.disconnect(); } catch (e) { /* gone */ } }, 900);
      }
      if (how !== 'skip' && !muted && MV.uiSound) MV.uiSound.play('confirm', true);
      ui.root.classList.add(how === 'skip' ? 'out-skip' : 'out');
      document.body.classList.remove('intro-open');
      window.removeEventListener('keydown', onKey, true);
      setTimeout(() => {
        cancelAnimationFrame(raf); ro.disconnect(); ui.root.remove();
        cur = null;
        if (!setup && how === 'lesson' && MV.tutorial) MV.tutorial.startLesson('first');
        if (MV.fitBars) MV.fitBars();
        if (opts.onDone) opts.onDone(how);
      }, how === 'skip' ? 260 : 520);
    }
    ui.skip.addEventListener('click', () => finish('skip'));
    ui.go.addEventListener('click', () => finish('go'));
    ui.lesson.addEventListener('click', () => finish('lesson'));
    ui.tap.addEventListener('click', unlock);
    ui.snd.addEventListener('click', () => {
      muted = !muted;
      ls.set('mv:introMuted', muted ? '1' : '0');
      if (!syn) startAudio();
      if (syn) { const at = ctx.currentTime; syn.master.gain.cancelScheduledValues(at); syn.master.gain.setValueAtTime(Math.max(0.0001, syn.master.gain.value), at); syn.master.gain.exponentialRampToValueAtTime(muted ? 0.0001 : 0.9, at + 0.15); }
      setSoundLabel();
    });
    ui.cb.addEventListener('change', () => { if (MV.uiSound) { MV.uiSound.set(ui.cb.checked); if (ui.cb.checked) MV.uiSound.play('on'); } });
    // the cards can be played by hand too
    ui.cards.addEventListener('click', (e) => {
      const c = e.target.closest('.in-card');
      if (!c || !syn) return;
      const n = ctx.currentTime + 0.01;
      syn.play({ type: 'card' }, n);
      if (c.dataset.card === 'create') [0, 0.12, 0.24].forEach((d, i) => syn.play({ type: 'pad', i: [4, 1, 7][i] }, n + 0.03 + d));
      if (c.dataset.card === 'mix') syn.play({ type: 'swell', dur: 1 }, n + 0.02);
      if (c.dataset.card === 'produce') [57, 60, 64, 69, 64, 60, 64, 67].forEach((m, i) => syn.play({ type: 'pluck', f: note(m + 12) }, n + 0.02 + i * BEAT / 4));
      c.classList.remove('press'); void c.offsetWidth; c.classList.add('press');
    });
    // the studio's own keys (Space plays the song…) are off while the intro is on
    function onKey(e) {
      unlock();
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish('skip'); return; }
      if (e.key === 'Tab' || ((e.key === 'Enter' || e.key === ' ') && ui.root.contains(document.activeElement) && document.activeElement !== document.body)) { e.stopPropagation(); return; }
      if (e.key === 'Enter' && now() >= T.ready) { e.preventDefault(); e.stopPropagation(); finish('go'); return; }
      e.stopPropagation();
    }
    window.addEventListener('keydown', onKey, true);
    // the intro itself has the focus, so a habit of pressing Space never skips it by mistake
    ui.root.tabIndex = -1;
    ui.root.style.outline = 'none';
    ui.root.focus({ preventScroll: true });

    cur = {
      finish,
      // tests and screenshots: jump to a moment of the intro
      seek(t) { offset += t - now(); while (next < score.length && score[next].t < t - 0.05 && !score[next].dur) next++; },
      get time() { return now(); },
      get audio() { return ctx ? ctx.state : 'none'; },
      root: ui.root,
    };
    return cur;
  }

  // shown once to everyone: on a new install, and once after updating to 1.10 (the intro's version is
  // 2; an intro closed with the app before its end shows again)
  const INTRO_VERSION = '2';
  const firstRun = ls.get('mv:introSeen') !== INTRO_VERSION;
  if (firstRun) ls.set('mv:introPending', '1');
  // the intro's music rendered to a buffer (for a preview video; the same notes and synths)
  async function renderAudio(seconds, sampleRate) {
    const sr = sampleRate || 48000;
    const oc = new OfflineAudioContext(2, Math.ceil(seconds * sr), sr);
    const syn = makeSynth(oc);
    syn.master.gain.setValueAtTime(0.9, 0);
    buildScore().filter((e) => e.t < seconds).forEach((e) => syn.play(e, e.t + 0.06, 0));
    return oc.startRendering();
  }
  MV.intro = {
    play,
    renderAudio,
    firstRun,
    get open() { return !!cur; },
    current: () => cur,
    close: () => cur && cur.finish('skip'),
  };
  if (firstRun) play({ auto: true });
})(window.MV = window.MV || {});
