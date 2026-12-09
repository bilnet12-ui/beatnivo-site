'use strict';
// The first setup, right after the intro animation: an artist name (optional, kept only on this
// computer) and a work mode. Two calm steps on black, then the start page. It shows once: on a new
// installation after the intro, or again at the next start if the app was closed in the middle of
// it. Skip setup (or Esc) goes straight to the start page with the default mode.
(function (MV) {
  const S = MV.S;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* not saved */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ok */ } },
  };

  // the artist name: what the start page greets you with. Only on this computer; no account.
  const NAME_MAX = 40;
  const clean = (v) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  MV.artist = {
    get name() { return clean(ls.get('mv:artistName')); },
    set name(v) { const n = clean(v); if (n) ls.set('mv:artistName', n); else ls.del('mv:artistName'); },
    MAX: NAME_MAX,
  };

  const MODES = [
    ['essential', 'Beginner', 'Simple and intuitive', 'Bigger buttons, labels on everything and lessons that show the way.'],
    ['studio', 'Studio', 'Complete creative control', 'Every tool with a balanced layout: sampler, mixer and panels you arrange.'],
    ['professional', 'Professional', 'Advanced production', 'Compact, exact numbers, workspaces and your own shortcuts.'],
  ];
  // small line drawings, one per mode (more lines for more control)
  const MODE_ICON = {
    essential: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><path d="M9.5 9.2v5.6l5-2.8z"/></svg>',
    studio: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M12 4v16M17 4v16"/><rect x="5" y="13" width="4" height="3" rx="1"/><rect x="10" y="7" width="4" height="3" rx="1"/><rect x="15" y="11" width="4" height="3" rx="1"/></svg>',
    professional: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="1.8"/><circle cx="15" cy="12" r="1.8"/><circle cx="10" cy="18" r="1.8"/></svg>',
  };

  let cur = null;
  const pending = () => ls.get('mv:onboardPending') === '1';
  const done = () => ls.get('mv:onboarded') === '1';

  function open(opts = {}) {
    if (cur) return cur;
    ls.set('mv:onboardPending', '1');
    if (window.api && window.api.flushStorage) window.api.flushStorage().catch(() => {});
    const root = el('div', 'ob');
    root.id = 'onboarding';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Set up Beatnivo');
    const skip = el('button', 'ob-skip', 'Skip setup');
    skip.title = 'Go to the start page now. You can set your name and work mode in Settings later.';
    const stage = el('div', 'ob-stage');
    root.append(skip, stage);
    document.body.append(root);
    document.body.classList.add('ob-open');
    let step = 0;
    let chosen = MV.MODES && MV.MODES.includes(S.mode) ? S.mode : 'studio';

    const logo = () => { const i = el('img', 'ob-logo'); i.src = 'img/app-icon.png'; i.alt = ''; return i; };
    const stepNo = (n) => el('div', 'ob-step', `Step ${n} of 2`);

    function show(build) {
      const old = stage.firstElementChild;
      const pane = el('div', 'ob-pane');
      build(pane);
      if (old) { old.classList.add('leave'); setTimeout(() => old.remove(), 220); }
      stage.append(pane);
      requestAnimationFrame(() => pane.classList.add('in'));
      return pane;
    }

    function nameStep() {
      step = 1;
      show((p) => {
        p.append(logo(), el('h1', 'ob-h1', 'Welcome to Beatnivo.'), el('p', 'ob-sub', 'Your music starts here.'));
        const form = el('form', 'ob-form');
        const lab = el('label', 'ob-label', 'What should we call you?');
        lab.htmlFor = 'obName';
        const inp = el('input', 'ob-input');
        inp.id = 'obName';
        inp.type = 'text';
        inp.maxLength = NAME_MAX;
        inp.autocomplete = 'nickname';
        inp.spellcheck = false;
        inp.placeholder = 'Artist name';
        inp.value = MV.artist.name;
        const go = el('button', 'ob-primary');
        go.type = 'submit';
        go.innerHTML = '<span>Continue</span><span aria-hidden="true">→</span>';
        const without = el('button', 'ob-quiet', 'Continue without a name');
        without.type = 'button';
        form.append(lab, inp, go);
        form.addEventListener('submit', (e) => { e.preventDefault(); MV.artist.name = inp.value; modeStep(); });
        without.addEventListener('click', () => { MV.artist.name = ''; modeStep(); });
        p.append(form, without, el('p', 'ob-note', 'Any name you like. It stays on this computer and you can change it in Settings. No account needed.'), stepNo(1));
        setTimeout(() => inp.focus({ preventScroll: true }), 60);
      });
    }

    function modeStep() {
      step = 2;
      show((p) => {
        p.append(el('h1', 'ob-h1', 'Choose your workspace'), el('p', 'ob-sub', 'Make Beatnivo work your way.'));
        const list = el('div', 'ob-modes');
        list.setAttribute('role', 'radiogroup');
        list.setAttribute('aria-label', 'Work mode');
        const btns = [];
        const pick = (id) => {
          chosen = id;
          btns.forEach((b) => { const on = b.dataset.mode === id; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; });
        };
        for (const [id, name, line, more] of MODES) {
          const b = el('button', 'ob-mode');
          b.type = 'button';
          b.dataset.mode = id;
          b.setAttribute('role', 'radio');
          b.title = more;
          const ic = el('span', 'ob-mode-ic');
          ic.innerHTML = MODE_ICON[id];
          const tx = el('span', 'ob-mode-tx');
          tx.append(el('b', null, name), el('span', null, line));
          b.append(ic, tx, el('span', 'ob-radio'));
          b.addEventListener('click', () => pick(id));
          b.addEventListener('dblclick', () => { pick(id); finish('done'); });
          btns.push(b);
          list.append(b);
        }
        list.addEventListener('keydown', (e) => {
          const i = MODES.findIndex((m) => m[0] === chosen);
          const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
          if (!d) return;
          e.preventDefault();
          const n = MODES[(i + d + MODES.length) % MODES.length][0];
          pick(n);
          btns.find((b) => b.dataset.mode === n).focus();
        });
        pick(chosen);
        const go = el('button', 'ob-primary');
        go.innerHTML = '<span>Get started</span><span aria-hidden="true">→</span>';
        go.addEventListener('click', () => finish('done'));
        const back = el('button', 'ob-quiet', 'Back');
        back.addEventListener('click', nameStep);
        p.append(list, go, el('p', 'ob-note', 'You can change your workspace at any time.'), back, stepNo(2));
        setTimeout(() => { const on = btns.find((b) => b.dataset.mode === chosen); if (on) on.focus({ preventScroll: true }); }, 60);
      });
    }

    function onKey(e) {
      // the studio's keys (Space plays…) are off while setting up; Esc skips the setup. Keys for the
      // setup itself (typing, arrows, Enter) reach it, and stop there.
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish('skip'); return; }
      if (!root.contains(e.target)) e.stopPropagation();
    }
    window.addEventListener('keydown', onKey, true);
    root.addEventListener('keydown', (e) => e.stopPropagation());

    function finish(how) {
      if (!cur) return;
      window.removeEventListener('keydown', onKey, true);
      if (how === 'done' && MV.setMode) MV.setMode(chosen, true);
      ls.set('mv:onboarded', '1');
      ls.del('mv:onboardPending');
      if (window.api && window.api.flushStorage) window.api.flushStorage().catch(() => {});
      cur = null;
      root.classList.add('out');
      document.body.classList.remove('ob-open');
      setTimeout(() => root.remove(), 320);
      if (opts.lesson && MV.tutorial) { if (MV.startOpen && MV.startOpen()) MV.startScreen.hide(); MV.tutorial.startLesson('first'); }
      else if (MV.startScreen) MV.startScreen.show({ boot: true, restored: !!(S.P && S.P.tracks && S.P.tracks.length && opts.restored) });
      if (MV.fitBars) MV.fitBars();
      if (opts.onDone) opts.onDone(how);
    }
    skip.addEventListener('click', () => finish('skip'));
    nameStep();
    cur = { finish, root, get step() { return step; } };
    return cur;
  }

  MV.onboarding = {
    open,
    get isOpen() { return !!cur; },
    close: () => cur && cur.finish('skip'),
    current: () => cur,
    // a setup that was started and not finished (the app was closed): shown again at the next start
    get pending() { return pending() && !done(); },
  };
})(window.MV = window.MV || {});
