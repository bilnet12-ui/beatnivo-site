'use strict';
// The start screen (new project, open, recent projects, tutorials, sound library, templates),
// the settings dialog and backup versions of the song.
(function (MV) {
  const S = MV.S;
  const SPB = MV.SPB;
  const $ = (s) => document.querySelector(s);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ok */ } },
  };
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));

  // ---------- Settings ----------
  MV.settings = {
    get startup() { return store.get('mv:startup') === 'last' ? 'last' : 'start'; },
    set startup(v) { store.set('mv:startup', v === 'last' ? 'last' : 'start'); },
    // bars of clicks before a recording starts (0, 1 or 2)
    get countIn() { const v = store.get('mv:countIn'); return v == null || v === '' ? 1 : Math.max(0, Math.min(2, Number(v) || 0)); },
    set countIn(v) { store.set('mv:countIn', String(Math.max(0, Math.min(2, Number(v) || 0)))); },
  };

  // ---------- Small song pictures (one row per track, a block per clip) ----------
  function lanesOf(P) {
    return {
      end: Math.max(MV.songEnd(P), SPB * 4),
      lanes: P.tracks.slice(0, 8).map((t) => ({ c: t.color, k: t.clips.slice(0, 60).map((c) => [c.start, c.length]) })),
    };
  }
  function drawLanes(cv, info) {
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth || 200, h = cv.clientHeight || 56;
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const g = cv.getContext('2d');
    g.scale(dpr, dpr);
    const lanes = (info && info.lanes) || [];
    const css = getComputedStyle(document.documentElement);
    if (!lanes.length || !lanes.some((l) => l.k.length)) {
      g.strokeStyle = css.getPropertyValue('--line-2').trim();
      g.setLineDash([3, 4]);
      g.strokeRect(8.5, 8.5, w - 17, h - 17);
      return;
    }
    const pad = 7, n = Math.max(lanes.length, 3);
    const rowH = (h - pad * 2) / n;
    const end = info.end || SPB * 8;
    lanes.forEach((l, i) => {
      g.fillStyle = l.c || '#888';
      for (const [s, len] of l.k) {
        const x = pad + (s / end) * (w - pad * 2);
        const cw = Math.max(2, (len / end) * (w - pad * 2) - 1.5);
        const y = pad + i * rowH + 1;
        g.beginPath();
        if (g.roundRect) g.roundRect(x, y, cw, Math.max(2, rowH - 2.5), 2); else g.rect(x, y, cw, Math.max(2, rowH - 2.5));
        g.fill();
      }
    });
  }

  function when(ms) {
    if (!ms) return '';
    const d = new Date(ms), now = new Date();
    const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 86400000);
    if (diff === 0) return 'Today ' + time;
    if (diff === 1) return 'Yesterday ' + time;
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  }
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

  // ---------- The start screen ----------
  let inUse = false; // a song is open behind the start screen (you can go back to it)
  const root = $('#startScreen');
  // decide at once, before anything else draws, so the studio never flashes at start
  if (root) root.hidden = MV.settings.startup === 'last';

  MV.startOpen = () => !!root && !root.hidden;

  function card(cls, onClick, title) {
    const b = el('button', 'st-card ' + (cls || ''));
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  }

  async function leaveTo(fn) {
    // returns true when the start screen should close
    try {
      const ok = await fn();
      if (ok === false) return;
      hide();
    } catch (e) {
      console.error(e);
      MV.toast('Something went wrong: ' + e.message, 5000);
    }
  }

  async function useTemplate(tpl) {
    if (!(await MV.confirmDiscard())) return false;
    const P = tpl.build();
    await MV.loadProject(clone(P), { dirty: false });
    MV.setView('song');
    if (tpl.after) await tpl.after(S.P);
    if (MV.fitSong && S.view === 'song') MV.fitSong();
    MV.toast(S.P.tracks.length ? `${tpl.name} template: ${plural(S.P.tracks.length, 'track')} at ${S.P.bpm} BPM` : `A blank song at ${S.P.bpm} BPM`);
    return true;
  }

  // ---------- 1.3: a studio home with a side navigation ----------
  const TPL_IMG = { house: 'house', hiphop: 'hiphop', techno: 'techno', pop: 'pop', sampling: 'sampling' };
  const NAV = [
    ['home', 'house', 'Home'], ['projects', 'folderOpen', 'Projects'], ['templates', 'grid4', 'Templates'],
    ['learn', 'cap', 'Learn'], ['sounds', 'library', 'Sound Library'], ['settings', 'settings', 'Settings'],
  ];
  let page = 'home';
  let tplInfo = null; // key, lanes of each template, built once
  function templateInfo() {
    if (tplInfo) return tplInfo;
    tplInfo = {};
    for (const tpl of MV.TEMPLATES) {
      try { const P = tpl.build(); tplInfo[tpl.id] = { key: P.key, tracks: P.tracks.length, lanes: lanesOf(P) }; } catch (e) { tplInfo[tpl.id] = {}; }
    }
    return tplInfo;
  }
  const shortKey = (k) => String(k || '').replace(' minor', ' min').replace(' major', ' maj');

  function templateCard(tpl) {
    const info = templateInfo()[tpl.id] || {};
    const b = card('st-tpl', () => leaveTo(() => useTemplate(tpl)), `${tpl.name}: ${tpl.blurb}. Opens a new song with ${plural(info.tracks || 0, 'track')}.`);
    b.dataset.tpl = tpl.id;
    const art = el('div', 'st-art' + (TPL_IMG[tpl.id] ? '' : ' plain'));
    if (TPL_IMG[tpl.id]) {
      const im = el('img');
      im.src = `img/start/${TPL_IMG[tpl.id]}.webp`;
      im.alt = '';
      im.draggable = false;
      art.append(im);
    } else art.innerHTML = MV.icon('waveform', 34);
    const body = el('div', 'st-tpl-body');
    body.append(el('b', 'st-name', tpl.name), el('span', 'st-blurb', tpl.blurb));
    const chips = el('div', 'st-chips');
    if (tpl.id !== 'empty') { chips.append(el('span', 'st-chip', tpl.bpm + ' BPM')); if (info.key) chips.append(el('span', 'st-chip', shortKey(info.key))); }
    else chips.append(el('span', 'st-chip', tpl.bpm + ' BPM'));
    body.append(chips);
    b.append(art, body);
    // a star to keep a template at the front (favourites)
    const wrap = el('div', 'st-tpl-wrap');
    const fav = el('button', 'st-fav' + (tplFavs().includes(tpl.id) ? ' on' : ''));
    const isFav = tplFavs().includes(tpl.id);
    fav.innerHTML = MV.icon('star', 16);
    fav.setAttribute('aria-pressed', String(isFav));
    fav.setAttribute('aria-label', (isFav ? 'Remove from favourites: ' : 'Add to favourites: ') + tpl.name);
    fav.title = isFav ? 'A favourite (shown first). Click to remove.' : 'Add to favourites (shown first)';
    fav.addEventListener('click', (e) => {
      e.stopPropagation();
      const f = tplFavs();
      const i = f.indexOf(tpl.id);
      if (i >= 0) f.splice(i, 1); else f.unshift(tpl.id);
      store.set('mv:tplFav', JSON.stringify(f));
      render();
    });
    wrap.append(b, fav);
    return wrap;
  }
  function tplFavs() { try { const f = JSON.parse(store.get('mv:tplFav') || '[]'); return Array.isArray(f) ? f : []; } catch (e) { return []; } }
  // favourites first, then the usual order
  function templatesSorted() { const f = tplFavs(); return [...MV.TEMPLATES].sort((a, b) => (f.includes(b.id) ? 1 : 0) - (f.includes(a.id) ? 1 : 0)); }
  // a search box over the project list (by name or folder)
  function projectSearch(sec) {
    const box = el('div', 'st-search');
    const inp = el('input');
    inp.type = 'search';
    inp.placeholder = 'Search your projects';
    inp.setAttribute('aria-label', 'Search your projects');
    box.innerHTML = MV.icon('search', 15);
    box.append(inp);
    const none = el('p', 'st-none', 'No project matches. Try a shorter word.');
    none.hidden = true;
    inp.addEventListener('input', () => {
      const q = inp.value.trim().toLowerCase();
      let shown = 0;
      sec.querySelectorAll('.st-recent').forEach((r) => { const hit = !q || r.textContent.toLowerCase().includes(q); r.hidden = !hit; if (hit) shown++; });
      none.hidden = shown > 0;
    });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Escape' && inp.value) { e.stopPropagation(); inp.value = ''; inp.dispatchEvent(new Event('input')); } });
    sec.querySelector('.st-sec-head').after(box);
    box.after(none);
    return inp;
  }

  function section(title, sub, ...right) {
    const sec = el('section', 'st-sec');
    const head = el('div', 'st-sec-head');
    const tx = el('div', 'st-sec-tx');
    tx.append(el('h2', null, title));
    if (sub) tx.append(el('p', null, sub));
    head.append(tx, ...right.filter(Boolean));
    sec.append(head);
    return sec;
  }
  const linkBtn = (text, run, title) => { const b = el('button', 'st-link', text); if (title) b.title = title; b.addEventListener('click', run); return b; };

  async function recentRows(sec, max) {
    let recent = [];
    try { recent = await window.api.recentProjects(); } catch (e) { recent = []; }
    const norm = (p) => String(p || '').replace(/\\/g, '/').toLowerCase();
    const showCur = S.P && S.P.tracks.length && (inUse || bootRestored);
    const list = recent.filter((r) => !(showCur && S.filePath && norm(r.path) === norm(S.filePath)));
    // songs with the same name show which folder they are in
    const nameOf = (r) => String(r.title || r.name || '').trim().toLowerCase();
    const count = {};
    list.forEach((r) => { count[nameOf(r)] = (count[nameOf(r)] || 0) + 1; });
    if (showCur) { const n = String(S.P.name || '').trim().toLowerCase(); if (count[n]) count[n]++; }
    const folderOf = (p, depth) => String(p || '').replace(/\\/g, '/').split('/').slice(-1 - depth, -1).join('/');
    const folderFor = (r) => {
      const one = folderOf(r.path, 1);
      return list.some((x) => x !== r && nameOf(x) === nameOf(r) && folderOf(x.path, 1).toLowerCase() === one.toLowerCase()) ? folderOf(r.path, 2) : one;
    };
    const box = el('div', 'st-rows');
    const cards = [];
    const row = (cls, name, tag, meta, chips, folder, onOpen, info, title) => {
      const r = card('st-recent st-row ' + cls, () => leaveTo(onOpen), title);
      const cv = el('canvas', 'st-prev');
      const nm = el('div', 'st-rtx');
      const nr = el('div', 'st-namerow');
      nr.append(el('b', 'st-name', name));
      if (tag) nr.append(el('span', 'st-tag', tag));
      nm.append(nr, el('span', 'st-meta', meta));
      if (folder) { const f = el('span', 'st-folder'); f.innerHTML = MV.icon('folder', 12); f.append(el('span', null, folder)); nm.append(f); }
      const ch = el('div', 'st-chips');
      chips.filter(Boolean).forEach((c) => ch.append(el('span', 'st-chip', c)));
      const open = el('span', 'btn primary st-open');
      open.innerHTML = MV.icon('play', 14) + '<span>Open</span>';
      r.append(cv, nm, ch, open);
      box.append(r);
      cards.push([cv, info]);
    };
    if (showCur) row('current', S.P.name || 'Untitled', S.dirty ? 'Unsaved' : 'Open now', `${plural(S.P.tracks.length, 'track')} · continue where you left off`, [Math.round(S.P.bpm) + ' BPM', shortKey(S.P.key)], S.filePath ? folderOf(S.filePath, 1) : '', async () => true, lanesOf(S.P), 'Continue where you left off' + (S.filePath ? ': ' + S.filePath : ''));
    const total = list.length + (showCur ? 1 : 0);
    for (const r of list) {
      if (box.children.length >= max) break;
      const bits = [];
      if (r.tracks != null) bits.push(plural(r.tracks, 'track'));
      if (r.time) bits.push(when(r.time));
      row('', r.title || r.name, '', bits.join(' · '), [r.bpm ? Math.round(r.bpm) + ' BPM' : '', r.key ? shortKey(r.key) : ''], count[nameOf(r)] > 1 ? folderFor(r) : '', () => MV.openRecent(r.path), r.lanes ? { lanes: r.lanes, end: r.end } : null, r.path);
    }
    if (!box.children.length) box.append(el('div', 'st-empty', 'Songs you save show up here. Start a new project or a template, or open a song you have.'));
    sec.append(box);
    requestAnimationFrame(() => cards.forEach(([cv, info]) => { cv.__lanes = info; drawLanes(cv, info); }));
    return total;
  }

  function lessonsBox(compact) {
    const lessons = (MV.tutorial && MV.tutorial.LESSONS) || [];
    const prog = MV.tutorial ? MV.tutorial.progress() : { done: {} };
    const done = lessons.filter((l) => prog.done && prog.done[l.id]).length;
    const next = lessons.find((l) => !(prog.done && prog.done[l.id])) || lessons[0];
    if (compact) {
      const b = card('st-learn', () => leaveTo(async () => { await MV.tutorial.startLesson(next.id); return true; }), 'Start the next lesson: ' + (next ? next.title : ''));
      const tx = el('div', 'st-learn-tx');
      tx.append(el('span', 'st-kicker', 'Learn the studio'), el('b', null, next ? next.title : 'Lessons'), el('span', null, `Interactive lesson · ${done} of ${lessons.length} done`));
      const go = el('span', 'btn primary');
      go.innerHTML = MV.icon('play', 14) + `<span>${done ? 'Continue' : 'Start'}</span>`;
      b.append(tx, go);
      return b;
    }
    // 1.16: one lesson per row, top to bottom, with the progress on top and the next lesson marked
    const box = el('div', 'st-lessons list');
    const bar = el('div', 'st-lprog');
    const barTx = el('div', 'st-lprog-tx');
    barTx.append(el('b', null, `${done} / ${lessons.length}`), el('span', null, done === lessons.length ? 'All lessons done. Well played!' : 'lessons done'));
    const track = el('div', 'st-lprog-bar');
    const fill = el('span');
    fill.style.width = (lessons.length ? (done / lessons.length) * 100 : 0) + '%';
    track.append(fill);
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', String(lessons.length));
    track.setAttribute('aria-valuenow', String(done));
    bar.append(barTx, track);
    box.append(bar);
    lessons.forEach((l, i) => {
      const ok = !!(prog.done && prog.done[l.id]);
      const isNext = !ok && next && next.id === l.id;
      const started = !ok && prog.step && prog.step[l.id] > 0;
      const r = card('st-lesson' + (ok ? ' done' : '') + (isNext ? ' next' : ''), () => leaveTo(async () => { await MV.tutorial.startLesson(l.id); return true; }), l.blurb);
      const n = el('span', 'st-ln num', ok ? '' : String(i + 1));
      if (ok) n.innerHTML = MV.icon('check', 16);
      const tx = el('div', 'st-rtx');
      tx.append(el('b', 'st-name', l.title), el('span', 'st-meta', l.blurb));
      const status = el('span', 'st-lstat', ok ? 'Completed' : isNext ? 'Next lesson' : started ? 'Started' : `Lesson ${i + 1}`);
      const go = el('span', 'btn st-open' + (isNext ? ' primary' : ''));
      go.innerHTML = `<span>${ok ? 'Again' : started ? 'Continue' : 'Start'}</span>`;
      r.append(n, tx, status, go);
      box.append(r);
    });
    return box;
  }

  let renderTok = 0;
  let shownPage = null;
  async function render() {
    // a new page: whatever the last page was playing stops (the library's preview, a community beat)
    if (shownPage !== page) {
      if (shownPage !== null) { if (MV.lobbyLibrary) MV.lobbyLibrary.stop(); if (MV.community && MV.community.stopAudio) MV.community.stopAudio(); }
      shownPage = page;
    }
    // two renders can overlap (the start and the end of the setup both show the page): only the
    // newest one is put on the screen
    const tok = ++renderTok;
    const shell = el('div', 'st-shell');
    // side navigation
    const nav = el('aside', 'st-nav');
    const brand = el('div', 'st-brand');
    const img = el('img');
    img.src = 'img/app-icon.png';
    img.alt = '';
    brand.append(img, el('span', null, 'Beatnivo'));
    nav.append(brand);
    // 1.15: one clear way back to the song that is open, always in the same place
    if (S.P && S.P.tracks) {
      const st = el('button', 'st-studio');
      st.innerHTML = MV.icon('arrange', 18);
      const tx = el('span', 'st-studio-tx');
      // the song's name is text the user typed: it goes in as text, never as HTML
      tx.append(el('b', null, 'Studio'), el('span', null, S.P.name || 'Untitled song'));
      st.append(tx, el('span', 'st-studio-go', '→'));
      st.title = 'Back to the studio with your song (Esc)';
      st.addEventListener('click', hide);
      nav.append(st);
    }
    nav.append(el('div', 'st-nav-head', 'Workspace'));
    for (const [id, icon, label] of NAV) {
      if (id === 'settings') continue; // at the bottom
      const b = el('button', 'st-nav-btn' + (page === id ? ' on' : ''));
      b.dataset.page = id;
      b.innerHTML = MV.icon(icon, 18) + `<span>${label}</span>`;
      b.addEventListener('click', () => {
        if (id === 'settings') { openSettings(); return; }
        page = id; render(); root.scrollTop = 0;
      });
      nav.append(b);
    }
    // the community: only when a server is set up and answering (no buttons that lead nowhere)
    // 1.16: always there when a server is set up; while it cannot be reached it says so
    if (MV.community && MV.community.configured) {
      nav.append(el('div', 'st-nav-head', 'Community'));
      const cst = MV.community.status;
      for (const [id, icon, label] of MV.community.NAV) {
        const b = el('button', 'st-nav-btn' + (page === id ? ' on' : ''));
        b.dataset.page = id;
        b.innerHTML = MV.icon(icon, 18) + `<span>${label}</span>`;
        if (id === 'challenge' && cst !== 'online') { const tag = el('i', 'st-nav-dot ' + cst); const w = cst === 'connecting' ? 'Connecting to the server…' : 'Offline: the server could not be reached'; tag.title = w; tag.setAttribute('aria-label', w); b.append(tag); b.title = 'Weekly Challenge (' + (cst === 'connecting' ? 'connecting' : 'offline') + ')'; }
        b.addEventListener('click', () => { page = id; render(); root.scrollTop = 0; });
        nav.append(b);
      }
    }
    nav.append(el('div', 'spacer'));
    {
      const sb = el('button', 'st-nav-btn');
      sb.dataset.page = 'settings';
      sb.innerHTML = MV.icon('settings', 18) + '<span>Settings</span>';
      sb.addEventListener('click', openSettings);
      nav.append(sb);
    }
    // the theme that is on, and a list to choose another (the same list as in the studio)
    const cur = MV.theme ? MV.theme() : 'light';
    const curName = (MV.THEME_NAME && MV.THEME_NAME[cur]) || 'Light';
    const themeBtn = el('button', 'st-nav-btn st-theme');
    themeBtn.innerHTML = MV.icon((MV.THEME_ICON && MV.THEME_ICON[cur]) || 'sun', 18) + `<span>Theme: ${curName}</span>` + MV.icon('chevDown', 14);
    themeBtn.title = `Colour theme: ${curName}. Click to choose Light, Dark or Graphite.`;
    themeBtn.setAttribute('aria-haspopup', 'menu');
    themeBtn.addEventListener('click', () => { if (MV.themeMenu) MV.themeMenu(themeBtn, () => render()); });
    nav.append(themeBtn, el('div', 'st-ver', 'Beatnivo ' + (MV.appVersion || '')));

    const main = el('main', 'st-main');
    const newSong = async () => {
      if (!(await MV.confirmDiscard())) return false;
      await MV.loadProject(clone(MV.starterProject()), { dirty: false });
      MV.setView('song');
      return true;
    };
    const openSong = async () => (await MV.openProject()) === true;
    if (page === 'home') {
      const mode = S.mode || 'studio';
      const lessons = (MV.tutorial && MV.tutorial.LESSONS) || [];
      const prog = MV.tutorial ? MV.tutorial.progress() : { done: {} };
      const firstDone = !!(prog.done && prog.done.first);
      // a calm greeting and the two things you do most: no big picture, no gradients
      const name = MV.artist ? MV.artist.name : '';
      const hero = el('header', 'st-welcome');
      const tx = el('div', 'st-hero-tx');
      const back = bootRestored || inUse || !!(S.P && S.filePath);
      const hello = (back ? 'Welcome back' : 'Welcome') + (name ? ', ' : '') ;
      const h1 = el('h1', 'st-h1');
      h1.append(hello);
      if (name) h1.append(el('span', 'st-artist-name', name));
      h1.append('.');
      const sub = mode === 'essential' && !firstDone ? 'Make your first beat in about two minutes. Then go on with a melody, a bassline and a whole song.' : 'What will you create today?';
      tx.append(h1, el('p', 'st-sub', sub));
      const acts = el('div', 'st-hero-acts');
      const nb = el('button', 'btn ' + (mode === 'essential' && !firstDone ? '' : 'primary ') + 'big');
      nb.innerHTML = MV.icon('plus', 18) + '<span>New project</span>';
      nb.title = 'A new song with a beat and an empty bassline (Ctrl+N)';
      nb.addEventListener('click', () => leaveTo(newSong));
      const ob = el('button', 'btn big');
      ob.innerHTML = MV.icon('folderOpen', 18) + '<span>Open project</span>';
      ob.title = 'Open a saved song (Ctrl+O)';
      ob.addEventListener('click', () => leaveTo(openSong));
      if (mode === 'essential' && !firstDone && MV.tutorial) {
        const lb = el('button', 'btn primary big');
        lb.innerHTML = MV.icon('play', 18) + '<span>Start: Your first beat</span>';
        lb.title = 'An interactive lesson: kick, clap and hi-hat, and why they go where they go';
        lb.addEventListener('click', () => { hide(); MV.tutorial.startLesson('first'); });
        acts.append(lb);
      }
      acts.append(nb, ob);
      hero.append(tx, acts);
      main.append(hero);

      const templatesSec = (n) => {
        const tsec = section('Start from a template', 'A few bars of drums and bass in the style you pick, ready to build on. Star the ones you like to keep them first.', linkBtn('View all', () => { page = 'templates'; render(); }));
        const grid = el('div', 'st-grid tpl');
        for (const tpl of templatesSorted().slice(0, n || 99)) grid.append(templateCard(tpl));
        tsec.append(grid);
        main.append(tsec);
      };
      const recentSec = async (n, search) => {
        const rsec = section('Recent projects', 'Pick up where you left off.');
        main.append(rsec);
        const total = await recentRows(rsec, n);
        const head = rsec.querySelector('.st-sec-head');
        if (total > n) head.append(linkBtn(`Show all (${total})`, () => { page = 'projects'; render(); }, 'Every song you have opened lately'));
        head.append(linkBtn('Backups…', openBackups, 'Earlier versions of your songs, saved automatically every five minutes'));
        if (search && total > 0) projectSearch(rsec);
      };
      const learnSec = () => {
        const lsec = section('Learn', 'Short lessons you do in a practice song.', linkBtn('All lessons', () => { page = 'learn'; render(); }));
        const two = el('div', 'st-two');
        two.append(lessonsBox(true));
        const snd = card('st-learn sounds', () => { page = 'sounds'; render(); root.scrollTop = 0; }, 'Browse, listen to and import sounds');
        const stx = el('div', 'st-learn-tx');
        stx.append(el('span', 'st-kicker', 'Sound library'), el('b', null, 'Explore your sounds'), el('span', null, `${(S.libItems || []).length} loops, one-shots and instruments`));
        const sgo = el('span', 'btn');
        sgo.innerHTML = MV.icon('library', 14) + '<span>Browse</span>';
        snd.append(stx, sgo);
        two.append(snd);
        lsec.append(two);
        main.append(lsec);
      };
      // the order follows the work mode
      // your own songs first, then ways to start something new, then learning
      const challengeSec = () => {
        if (!(MV.community && MV.community.configured)) return;
        main.append(MV.community.homeCard({ section, linkBtn, leaveTo, hide, rerender: () => render(), go: (p) => { page = p; render(); root.scrollTop = 0; } }));
      };
      if (mode === 'essential') { await recentSec(3); challengeSec(); learnSec(); templatesSec(4); }
      else if (mode === 'professional') { await recentSec(8, true); challengeSec(); templatesSec(); learnSec(); }
      else { await recentSec(5); challengeSec(); templatesSec(6); learnSec(); }
      void lessons;
    } else if (page === 'projects') {
      const sec = section('Projects', 'Every song you have opened lately.', linkBtn('Open a song…', () => leaveTo(openSong)), linkBtn('Backups…', openBackups));
      main.append(sec);
      if (await recentRows(sec, 24)) projectSearch(sec);
    } else if (page === 'templates') {
      const sec = section('Templates', 'Each one opens a new song you can play and change at once.');
      const grid = el('div', 'st-grid tpl big');
      for (const tpl of templatesSorted()) grid.append(templateCard(tpl));
      sec.append(grid);
      main.append(sec);
    } else if (page === 'learn') {
      const sec = section('Learn', 'Nine short lessons. Each one opens a practice song, so your own song is safe.');
      sec.append(lessonsBox(false));
      main.append(sec);
    } else if (page === 'sounds' && MV.lobbyLibrary) {
      MV.lobbyLibrary.page(main, { section, linkBtn, leaveTo, hide, rerender: () => render() });
    } else if (MV.community && MV.community.NAV.some((n) => n[0] === page)) {
      await MV.community.page(page, main, { section, linkBtn, leaveTo, hide, rerender: () => render(), go: (p) => { page = p; render(); root.scrollTop = 0; } });
    }
    shell.append(nav, main);
    if (tok !== renderTok) return;
    root.replaceChildren(shell);
  }
  async function openLibrary() {
    MV.setView('song');
    MV.setPanel('left', true);
    const tab = document.querySelector('[data-ltab="sounds"]');
    if (tab) tab.click();
    setTimeout(() => { const s = $('#libSearch'); if (s) s.focus(); }, 50);
    return true;
  }

  let bootRestored = false;
  let showAllRecent = false;
  // 1.16: the lobby and the studio are two places. Going to the lobby silences the studio (the song,
  // held and sustained notes, pads, note repeat, the metronome with the song, previews, and
  // previews still loading); a recording is finished and kept. The song itself is not touched.
  MV.leaveStudio = () => {
    try { if (S.rec && S.rec.armed && MV.live) MV.live.setArmed(false); } catch (e) { /* ok */ }
    try { if (S.player && S.player.playing) S.player.stop(); } catch (e) { /* ok */ }
    try { if (MV.live) MV.live.allOff(); } catch (e) { /* ok */ }
    try { if (MV.samplerStopAll) MV.samplerStopAll(); } catch (e) { /* ok */ }
    try { if (MV.stopLibPreview) MV.stopLibPreview(); } catch (e) { /* ok */ }
    try { if (S.player) S.player.cutPreviews(); } catch (e) { /* ok */ }
  };
  MV.inLobby = () => MV.startOpen() || !!(MV.intro && MV.intro.open) || !!(MV.onboarding && MV.onboarding.isOpen);
  function show(opts = {}) {
    if (!root) return;
    MV.leaveStudio();
    $('#menuLayer').hidden = true;
    inUse = opts.boot ? false : true;
    page = opts.page || 'home';
    if (opts.boot) bootRestored = !!opts.restored;
    // leaving a lesson for the start screen: your own song comes back first
    if (MV.tutorial && MV.tutorial.running()) {
      const ts = MV.tutorial.state();
      MV.tutorial.exit(true).then(() => {
        if (MV.startOpen()) render();
        // the lesson keeps its place: say so, so it does not look lost
        if (ts && !ts.finished && ts.i > 0) MV.toast(`Lesson saved at step ${ts.i + 1}. Continue it any time under Learn.`, 4000);
      });
    }
    root.hidden = false;
    root.classList.remove('in');
    void root.offsetWidth;
    root.classList.add('in');
    render();
  }
  function hide() {
    if (!root) return;
    // back to the studio: the community's beats and the library's lobby preview stop
    if (MV.community && MV.community.stopAudio) MV.community.stopAudio();
    if (MV.lobbyLibrary) MV.lobbyLibrary.stop();
    root.hidden = true;
    closeDialog();
    MV.renderAll();
    if (MV.drawOverview) MV.drawOverview();
  }
  MV.startPage = (p) => { if (MV.startOpen()) { page = p; render(); } else show({ page: p }); };
  MV.startScreen = { show, hide, render };

  document.addEventListener('keydown', (e) => {
    if (!MV.startOpen()) return;
    if (e.key === 'Escape') {
      if (dlg) { closeDialog(); return; }
      if (inUse || bootRestored) hide();
    }
  });
  // 1.16: a new window size does not build the page again (that cut off typing and clicks): the
  // layout follows by itself, only the small song pictures are drawn again at their new size
  window.addEventListener('resize', () => {
    if (!MV.startOpen()) return;
    clearTimeout(window.__stR);
    window.__stR = setTimeout(() => root.querySelectorAll('canvas').forEach((cv) => { if (cv.__lanes) drawLanes(cv, cv.__lanes); }), 120);
  });

  // ---------- Dialogs (settings, backups) ----------
  let dlg = null;
  function closeDialog() {
    if (dlg) { dlg.remove(); dlg = null; }
  }
  function dialog(title, width) {
    closeDialog();
    const layer = el('div', 'dlg-layer');
    const box = el('div', 'dlg');
    if (width) box.style.width = `min(${width}px, calc(100vw - 32px))`;
    const head = el('div', 'dlg-head');
    head.append(el('h3', null, title));
    const x = el('button', 'icon-btn');
    x.innerHTML = MV.icon('x', 18);
    x.title = 'Close (Esc)';
    x.addEventListener('click', closeDialog);
    head.append(x);
    const body = el('div', 'dlg-body');
    box.append(head, body);
    layer.append(box);
    layer.addEventListener('pointerdown', (e) => { if (e.target === layer) closeDialog(); });
    document.body.append(layer);
    dlg = layer;
    return body;
  }
  // close dialogs with Esc also in the studio
  document.addEventListener('keydown', (e) => { if (dlg && e.key === 'Escape' && !MV.startOpen()) { e.stopPropagation(); closeDialog(); } }, true);

  function segmented(options, value, onPick) {
    const seg = el('div', 'dlg-seg');
    for (const [v, label] of options) {
      const b = el('button', v === value ? 'on' : '', label);
      b.addEventListener('click', () => {
        seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        onPick(v);
      });
      seg.append(b);
    }
    return seg;
  }
  function row(label, help, control) {
    const r = el('div', 'dlg-row');
    const t = el('div', 'dlg-label');
    t.append(el('b', null, label));
    if (help) t.append(el('span', null, help));
    r.append(t, control);
    return r;
  }

  function openSettings() {
    const body = dialog('Settings', 560);
    if (MV.artist) {
      // the name the start page greets you with: only on this computer, any name you like
      const nm = el('input', 'inp st-artist');
      nm.id = 'artistName';
      nm.type = 'text';
      nm.maxLength = MV.artist.MAX;
      nm.placeholder = 'No name';
      nm.value = MV.artist.name;
      nm.setAttribute('aria-label', 'Artist name');
      const save = () => { MV.artist.name = nm.value; nm.value = MV.artist.name; if (MV.startOpen()) render(); };
      nm.addEventListener('change', save);
      nm.addEventListener('keydown', (e) => { if (e.key === 'Enter') { save(); nm.blur(); } e.stopPropagation(); });
      body.append(row('Artist name', 'Shown on the start page. It stays on this computer; leave it empty for no name.', nm));
    }
    if (MV.community && MV.community.ready) for (const r of MV.community.settingsRows(row)) body.append(r);
    if (MV.MODES) {
      body.append(row('Work mode', 'Beginner: bigger and simpler. Studio: every tool, balanced. Professional: compact, more room for the timeline. Each keeps its own layout; your song never changes.',
        segmented(MV.MODES.map((m) => [m, MV.MODE_INFO[m].name]), S.mode, (v) => MV.setMode(v))));
    }
    body.append(row('When the app starts', 'Show this start screen, or go straight back to the song you worked on last.',
      segmented([['start', 'Start screen'], ['last', 'Last project']], MV.settings.startup, (v) => { MV.settings.startup = v; })));
    body.append(row('Theme', null,
      segmented([['light', 'Light'], ['dark', 'Dark'], ['graphite', 'Graphite']], MV.theme(), (v) => { MV.setTheme(v); if (MV.startOpen()) render(); })));
    if (MV.uiSound) {
      body.append(row('Interface sounds', 'A short, soft click when you open a menu and pick something in it. They never go into your song or your exports.',
        segmented([[1, 'On'], [0, 'Off']], MV.uiSound.on ? 1 : 0, (v) => { MV.uiSound.set(!!Number(v)); if (Number(v)) MV.uiSound.play('on'); })));
    }
    body.append(row('Count-in before recording', 'Clicks before the song starts when you press Record, so you can come in on time.',
      segmented([[0, 'Off'], [1, '1 bar'], [2, '2 bars']], MV.settings.countIn, (v) => { MV.settings.countIn = v; })));
    // the sound output: the system default, or a device of your own choice
    const outSel = el('select', 'out-select');
    outSel.id = 'outSelect';
    outSel.append(new Option('System default', ''));
    body.append(row('Sound output', 'Where the sound plays. With the system default, Beatnivo follows Windows when you switch devices.', outSel));
    if (MV.audioOut) {
      MV.audioOut.list().then((outs) => {
        const cur = MV.audioOut.current();
        outs.filter((d) => d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications').forEach((d, i) => outSel.append(new Option(d.label || `Output ${i + 1}`, d.deviceId)));
        outSel.value = [...outSel.options].some((o) => o.value === cur) ? cur : '';
      });
      outSel.addEventListener('change', async () => { if (!(await MV.audioOut.set(outSel.value))) outSel.value = MV.audioOut.current(); });
    }
    const bkb = el('button', 'btn', 'Show backups');
    bkb.addEventListener('click', openBackups);
    body.append(row('Backups', 'A copy of the song you work on is saved every five minutes. The newest 40 copies are kept.', bkb));
    if (MV.tutorial) {
      const rb = el('button', 'btn', 'Start over');
      rb.addEventListener('click', () => { MV.tutorial.resetProgress(); rb.textContent = 'Done'; rb.disabled = true; });
      body.append(row('Tutorial progress', 'Mark all lessons as not done.', rb));
    }
    const ver = el('div', 'dlg-foot', 'Beatnivo ' + (MV.appVersion || ''));
    body.append(ver);
  }
  MV.openSettings = openSettings;

  // ---------- Backups ----------
  const BACKUP_EVERY = 5 * 60 * 1000;
  let lastHash = store.get('mv:lastBackupHash') || '';
  const hash = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h.toString(36) + '.' + s.length; };
  MV.backupNow = async () => {
    const P = S.P;
    // practice songs from the tutorials are not backed up
    if (!P || P.practice || !Array.isArray(P.tracks) || !P.tracks.length || !window.api.saveBackup) return false;
    const json = JSON.stringify(P);
    const h = hash(json);
    if (h === lastHash) return false;
    let ok = false;
    try { ok = await window.api.saveBackup(json, P.name); } catch (e) { ok = false; }
    if (ok) { lastHash = h; store.set('mv:lastBackupHash', h); }
    return ok;
  };
  setInterval(() => { MV.backupNow(); }, BACKUP_EVERY);

  async function openBackups() {
    const body = dialog('Backups', 640);
    body.append(el('p', 'dlg-text', 'Beatnivo saves a copy of your song every five minutes while you work, and before another song is opened. Open one to get an earlier version back. It opens as an unsaved copy, so nothing is overwritten.'));
    const list = el('div', 'bk-list');
    body.append(list);
    let items = [];
    try { items = await window.api.listBackups(); } catch (e) { items = []; }
    if (!items.length) { list.append(el('div', 'st-empty', 'No backups yet. The first one is made five minutes after you start working.')); return; }
    for (const b of items) {
      const r = el('div', 'bk-row');
      const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d)-(\d\d)/.exec(b.file);
      const t = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])).getTime() : b.time;
      const info = el('div', 'bk-info');
      info.append(el('b', null, b.title || b.name), el('span', null, [when(t), b.tracks != null ? plural(b.tracks, 'track') : '', b.clips != null ? plural(b.clips, 'clip') : ''].filter(Boolean).join(' · ')));
      const open = el('button', 'btn', 'Open');
      open.addEventListener('click', async () => {
        if (!(await MV.confirmDiscard())) return;
        const json = await window.api.readBackup(b.file);
        let data = null;
        try { data = JSON.parse(json); } catch (e) { data = null; }
        if (!data || !Array.isArray(data.tracks)) { MV.toast('That backup could not be read.'); return; }
        await MV.loadProject(data, { dirty: true });
        closeDialog();
        if (MV.startOpen()) hide();
        MV.toast(`Opened the backup from ${when(t)}. Save it to keep it.`, 4500);
      });
      r.append(info, open);
      list.append(r);
    }
  }
  MV.openBackups = openBackups;
  MV.dialog = dialog;
  MV.segmented = segmented;
  MV.dlgRow = row;
  MV.closeDialog = closeDialog;
  MV.drawLanes = drawLanes;
  MV.lanesOf = lanesOf;
})(window.MV);
