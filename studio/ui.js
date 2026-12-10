'use strict';
// Gränssnittet: bibliotek, tidslinje, redigerare (trummor/piano roll/ljud), mixer och inspektör.

(function (MV) {
  const SPB = MV.SPB;
  const HEAD_W = 196; // 1.7: 170–200 px leaves more room for the music
  MV.HEAD_W = HEAD_W;
  const PR_LO = 24;
  const PR_HI = 96;
  const NH = 14;

  const $ = (s, r = document) => r.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // Smooth wheel scrolling for the places where the app turns the wheel into sideways scrolling.
  // A mouse wheel notch glides there over a few frames; a trackpad's small steps go straight through.
  // Middle mouse button: hold and drag to move around (timeline, piano roll, mixer)
  MV.middlePan = (box) => {
    if (box.__pan) return;
    box.__pan = true;
    box.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
    box.addEventListener('pointerdown', (e) => {
      if (e.button !== 1) return;
      e.preventDefault();
      const x0 = e.clientX, y0 = e.clientY, l0 = box.scrollLeft, t0 = box.scrollTop;
      box.setPointerCapture(e.pointerId);
      document.body.classList.add('panning');
      S.followHold = performance.now() + 4000;
      const mv = (ev) => { box.scrollLeft = l0 - (ev.clientX - x0); box.scrollTop = t0 - (ev.clientY - y0); };
      const up = () => { box.removeEventListener('pointermove', mv); box.removeEventListener('pointerup', up); box.removeEventListener('pointercancel', up); document.body.classList.remove('panning'); };
      box.addEventListener('pointermove', mv);
      box.addEventListener('pointerup', up);
      box.addEventListener('pointercancel', up);
    });
  };
  // How much one wheel event zooms: a mouse wheel notch one step, a trackpad pinch (many small
  // events) in proportion to how far the fingers move, so it does not race
  MV.wheelZoom = (d, e, notch) => {
    if (e && e.deltaMode === 0 && Math.abs(d) < 50) return Math.exp(-d * Math.log(notch) / 50);
    return d < 0 ? notch : 1 / notch;
  };
  let prZoomRaf = 0;
  const glides = new WeakMap();
  MV.glide = (box, dx, dy, e) => {
    const small = e && e.deltaMode === 0 && Math.abs(dx) < 40 && Math.abs(dy) < 40;
    let g = glides.get(box);
    if (small) { if (g && g.raf) { cancelAnimationFrame(g.raf); g.raf = 0; } box.scrollLeft += dx; box.scrollTop += dy; return; }
    if (!g) { g = { raf: 0 }; glides.set(box, g); }
    if (!g.raf) { g.x = box.scrollLeft; g.y = box.scrollTop; }
    g.x = clamp(g.x + dx, 0, Math.max(0, box.scrollWidth - box.clientWidth));
    g.y = clamp(g.y + dy, 0, Math.max(0, box.scrollHeight - box.clientHeight));
    const step = () => {
      const ex = g.x - box.scrollLeft, ey = g.y - box.scrollTop;
      if (Math.abs(ex) < 1 && Math.abs(ey) < 1) { box.scrollLeft = g.x; box.scrollTop = g.y; g.raf = 0; return; }
      const mv = (d) => (Math.abs(d) < 4 ? d : Math.sign(d) * Math.max(1, Math.abs(d) * 0.28));
      box.scrollLeft += mv(ex);
      box.scrollTop += mv(ey);
      // the edge (or a drag on the scrollbar) stopped it
      if (Math.abs((g.x - box.scrollLeft) - ex) < 0.1 && Math.abs((g.y - box.scrollTop) - ey) < 0.1) { g.raf = 0; return; }
      g.raf = requestAnimationFrame(step);
    };
    if (!g.raf) g.raf = requestAnimationFrame(step);
  };
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const pretty = (s) => MV.prettyName(s);
  // Liten frågetecken-knapp som visar en förklaring när man håller musen över den
  MV.helpTip = function (text) {
    const b = el('button', 'help-tip', '?');
    b.type = 'button';
    b.title = text;
    b.setAttribute('aria-label', text);
    b.addEventListener('click', () => MV.toast(text));
    return b;
  };

  const S = (MV.S = {
    P: null,
    hist: new MV.History(),
    player: new MV.Player(),
    tool: 'select',
    snap: 4,
    barW: 64,
    rowH: 68,
    rowAuto: false,
    hideEmpty: false,
    phSnap: 'beat', // where the playhead lands on the ruler: 'clips' (like Snap), 'bar', 'beat', 'step' or 'free'
    prZoom: 1,
    follow: true,
    sel: new Set(), // markerade klipp-id
    trackId: null,
    edit: null, // { trackId, clipId }
    noteSel: new Set(),
    ltab: 'sounds',
    btab: 'editor',
    rtab: 'clip',
    libCat: 'All',
    lib: null,
    libItems: [],
    libType: 'all',
    libPack: '',
    libSync: true,
    dirty: false,
    filePath: null,
    noteLen: 2,
    noteSnap: 1,
    kbdOct: 4,
    // the computer keyboard plays notes on the selected track (like a little piano); saved
    kbdPlay: (() => { try { return localStorage.getItem('mv:kbdPlay') !== '0'; } catch (e) { return true; } })(),
  });

  // ---------- Hjälpare ----------
  MV.toast = (msg, ms = 2600) => {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(MV.toast._t);
    MV.toast._t = setTimeout(() => t.classList.remove('show'), ms);
  };

  const findTrack = (id) => S.P.tracks.find((t) => t.id === id) || null;
  function findClip(id) {
    for (const t of S.P.tracks) {
      const c = t.clips.find((x) => x.id === id);
      if (c) return { t, c };
    }
    return null;
  }
  MV.findClip = findClip;
  MV.findTrack = findTrack;
  const stepW = () => S.barW / SPB;
  // Ikon och färg för riktiga instrument efter vad de är (piano, mallets, klockor, strängar, blås)
  MV.instLook = (name) => {
    const n = String(name || '').toLowerCase();
    if (/vibra|marimba|xylo|glocken|kalimba|mbira|balafon|mallet/.test(n)) return { icon: 'mallet', color: '#e9a25f', kind: 'Mallets' };
    if (/bell|chime|glass|celesta|mark tree/.test(n)) return { icon: 'bell', color: '#5fb8e9', kind: 'Bells' };
    if (/harp|zither|tranh|guitar|banjo|sitar|string/.test(n)) return { icon: 'strings', color: '#6cc59a', kind: 'Strings' };
    if (/sax|recorder|ocarina|harmonica|flute|clarinet|trumpet|horn|oboe|wind/.test(n)) return { icon: 'wind', color: '#b48cf0', kind: 'Wind' };
    if (/organ/.test(n)) return { icon: 'organ', color: '#ee7fa6', kind: 'Organ' };
    return { icon: 'piano', color: '#d6c35a', kind: 'Piano & keys' };
  };
  const typeIcon = (t) => (t.type === 'drums' ? 'drums' : t.type === 'synth' ? 'synth' : t.type === 'sampler' ? (t.sampler && t.sampler.mode === 'multi' ? MV.instLook(t.sampler.name || t.name).icon : 'scissors') : 'audio');
  const typeName = (t) => (t.type === 'drums' ? 'Drum track' : t.type === 'synth' ? 'Synth track · ' + t.preset
    : t.type === 'sampler' ? (t.sampler.mode === 'multi' ? 'Instrument · ' + pretty(t.sampler.name || '') : 'Sampler' + (t.sampler.name ? ' · ' + pretty(t.sampler.name) : '')) : 'Audio track');
  MV.typeIcon = typeIcon;

  // ---------- Ändringar och ångra ----------
  const snapshot = () => JSON.stringify(S.P);
  MV.snapshot = snapshot;
  function commit(before) {
    if (before == null) return false;
    if (before === snapshot()) return false;
    S.hist.push(before);
    markDirty();
    MV.afterChange();
    return true;
  }
  // after every change: keep the song's sounds in memory and let playback follow the edit
  MV.afterChange = () => {
    if (MV.pinProject) MV.pinProject(S.P);
    if (S.player && S.player.playing) S.player.refreshAudio();
    // automation lanes added, moved or removed: the sound follows at once
    const G = S.player && S.player.G;
    if (G && G.P === S.P) {
      G.applyMix();
      if (!S.player.playing) G.holdAuto(S.player.pos || 0);
    }
  };
  MV.commit = commit;
  function change(fn, refresh = true) {
    const before = snapshot();
    fn();
    commit(before);
    if (refresh) MV.renderAll();
  }
  MV.change = change;

  MV.markDirty = () => markDirty();
  function markDirty() {
    S.dirty = true;
    S.rev = (S.rev || 0) + 1; // every edit counts: a save only clears "unsaved" for the version it wrote
    updateTitle();
    if (MV.autosave) MV.autosave();
  }
  function updateTitle() {
    document.title = (S.P.name === 'New song' && !S.dirty) ? 'DJ Mixa – make beats in your browser · Beatnivo'
      : `${S.P.name}${S.dirty ? ' •' : ''} – DJ Mixa`;
    $('#undoBtn').disabled = !S.hist.canUndo();
    $('#redoBtn').disabled = !S.hist.canRedo();
  }
  MV.updateTitle = updateTitle;

  function restore(json) {
    // the selected notes are objects that undo replaces: remember them by clip and place, and pick
    // up the same notes again afterwards (notes that are gone drop out of the selection)
    const noteKeys = [];
    if (S.noteSel && S.noteSel.size) {
      for (const t of S.P.tracks) for (const c of t.clips) (c.notes || []).forEach((n, i) => { if (S.noteSel.has(n)) noteKeys.push([c.id, n.p, n.s, n.l, i, c.notes.length]); });
    }
    const data = JSON.parse(json);
    for (const k of Object.keys(S.P)) delete S.P[k];
    Object.assign(S.P, data);
    S.noteSel = new Set();
    if (noteKeys.length) {
      const byId = new Map();
      for (const t of S.P.tracks) for (const c of t.clips) byId.set(c.id, c);
      for (const [cid, p, st, l, i, count] of noteKeys) {
        const c = byId.get(cid);
        if (!c || !c.notes) continue;
        // same number of notes: the same place in the list is the same note (it may have moved);
        // otherwise the note with the same pitch, start and length
        const n = c.notes.length === count ? c.notes[i] : c.notes.find((q) => q.p === p && q.s === st && q.l === l && !S.noteSel.has(q));
        if (n) S.noteSel.add(n);
      }
    }
    // clips that undo took away leave the selection, and the editor lets go of a clip that is gone
    const ids = new Set(S.P.tracks.flatMap((t) => t.clips.map((c) => c.id)));
    if (S.sel) S.sel = new Set([...S.sel].filter((id) => ids.has(id)));
    if (S.edit && !ids.has(S.edit.clipId)) S.edit = null;
    if (S.player.G) S.player.G.sync();
    MV.afterChange();
  }
  MV.undo = () => {
    if (!S.hist.canUndo()) return;
    S.hist.redo.push(snapshot());
    restore(S.hist.undo.pop());
    markDirty();
    MV.renderAll();
  };
  MV.redo = () => {
    if (!S.hist.canRedo()) return;
    S.hist.undo.push(snapshot());
    restore(S.hist.redo.pop());
    markDirty();
    MV.renderAll();
  };

  MV.setProject = (P, opts = {}) => {
    if (S.player.playing) S.player.stop(0);
    S.player.pos = 0;
    S.P = P;
    S.hist = new MV.History();
    S.sel.clear();
    S.noteSel.clear();
    S.edit = null;
    S.trackId = P.tracks[0] ? P.tracks[0].id : null;
    S.dirty = !!opts.dirty;
    S.filePath = opts.filePath || null;
    const firstSynth = P.tracks.find((t) => t.type === 'synth' && t.clips.length);
    if (firstSynth) S.edit = { trackId: firstSynth.id, clipId: firstSynth.clips[0].id };
    // a new song starts at its beginning: the timeline is not left scrolled to where the last
    // song was (a 16-bar song showed bars 53-64 with the playhead at 1.1.1)
    const sc = $('#tlScroll');
    if (sc) { sc.scrollLeft = 0; sc.scrollTop = 0; }
    MV.renderAll();
    if (sc) { sc.scrollLeft = 0; sc.scrollTop = 0; }
    updateTitle();
    if (MV.pinProject) MV.pinProject(P);
  };
  // a sound finished loading (or stretching): if it belongs in what is playing, it starts now
  MV.onSoundReady = () => {
    if (!S.player.playing) return;
    clearTimeout(MV.onSoundReady._t);
    MV.onSoundReady._t = setTimeout(() => S.player.refreshAudio(), 20);
  };

  // ---------- Allmän meny ----------
  MV.menu = (anchor, items, pos) => {
    const layer = $('#menuLayer');
    layer.innerHTML = '';
    layer.hidden = false;
    const m = el('div', 'menu');
    for (const it of items) {
      if (it === '-') { m.append(el('hr')); continue; }
      if (it.header) { m.append(el('div', 'menu-head', it.label)); continue; }
      const b = el('button', it.danger ? 'danger' : '');
      const lab = el('span', null);
      if (it.icon) { const ic = el('i', 'mi-ic'); ic.innerHTML = MV.icon(it.icon, 16); lab.append(ic); }
      lab.append(it.label);
      b.append(lab);
      if (it.title) b.title = it.title;
      if (it.kbd) b.append(el('span', 'kbd', it.kbd));
      if (it.disabled) b.disabled = true;
      b.addEventListener('click', () => { layer.hidden = true; it.run(); });
      // an item with its own menu (right-click): Update, Rename, Delete…
      if (it.menu) b.addEventListener('contextmenu', (e) => { e.preventDefault(); it.menu({ x: e.clientX, y: e.clientY }); });
      m.append(b);
    }
    layer.append(m);
    let x, y;
    if (pos) { x = pos.x; y = pos.y; } else {
      const r = anchor.getBoundingClientRect();
      x = r.left; y = r.bottom + 4;
    }
    m.style.left = Math.max(8, Math.min(x, innerWidth - Math.max(240, m.offsetWidth) - 8)) + 'px';
    m.style.top = Math.min(y, innerHeight - m.offsetHeight - 8) + 'px';
    layer.onpointerdown = (e) => { if (e.target === layer) layer.hidden = true; };
  };

  // ---------- Rendera allt ----------
  MV.renderAll = () => {
    if (!S.P) return; // before the first song has loaded (the intro can be skipped that early)
    const T = MV.__renderTimes;
    const run = (k, f) => { if (!T) { f(); return; } const t0 = performance.now(); f(); T[k] = (T[k] || 0) + performance.now() - t0; };
    run('top', renderTop);
    run('timeline', renderTimeline);
    run('editor', renderEditor);
    run('mixer', renderMixer);
    if (MV.renderSampler && S.view === 'sampler') run('sampler', MV.renderSampler);
    if (MV.renderSaveState) MV.renderSaveState();
    run('inspector', renderInspector);
    updateTitle();
  };

  function renderTop() {
    const P = S.P;
    const bpm = $('#bpmInput');
    if (document.activeElement !== bpm) bpm.value = P.bpm;
    const ks = $('#keySelect');
    if (!ks.options.length) MV.KEYS.forEach((k) => ks.append(new Option(k.replace(' major', ' maj').replace(' minor', ' min'), k)));
    // a song in a key that is not on the list (written another way) still shows its key
    if (P.key && ![...ks.options].some((o) => o.value === P.key)) ks.append(new Option(P.key, P.key));
    ks.value = P.key;
    $('#masterVol').value = Math.round(P.master * 100);
    $('#loopBtn').classList.toggle('on', P.loop.on);
    $('#metroBtn').classList.toggle('on', S.player.metronome);
    document.querySelectorAll('#tools [data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === S.tool));
    // only the tool class changes (the work mode, intro and other classes on the page stay)
    [...document.body.classList].filter((c) => c.startsWith('tool-')).forEach((c) => document.body.classList.remove(c));
    document.body.classList.add('tool-' + S.tool);
    $('#snapVal').textContent = S.snapOff ? 'Off' : ({ 16: 'Bar', 4: '1/4', 2: '1/8', 1: '1/16' }[S.snap] || '1/' + Math.round(16 / S.snap));
    $('#snapBtn').classList.toggle('on', !S.snapOff);
    $('#followBtn').classList.toggle('on', S.follow);
    // Stems is ready when an audio clip is selected
    const sb = $('#stemsBtn');
    if (sb) sb.classList.toggle('dim', !MV.selectedAudioClip());
    MV.syncBottom();
  }
  // the selected audio clip (for Stems)
  MV.selectedAudioClip = () => {
    const id = S.edit && S.edit.clipId;
    const f = id && findClip(id);
    if (f && f.t.type === 'audio' && S.sel.has(f.c.id)) return f;
    for (const t of S.P.tracks) if (t.type === 'audio') for (const c of t.clips) if (S.sel.has(c.id)) return { t, c };
    return null;
  };
  // which panel shows below the timeline, and which toolbar button is lit
  MV.syncBottom = () => {
    const smp = S.view === 'sampler';
    const open = MV.layout ? MV.layout.bottomOpen : true;
    document.querySelectorAll('[data-btab]').forEach((b) => {
      const n = b.dataset.btab;
      b.classList.toggle('on', open && (n === 'sampler' ? smp : !smp && S.btab === n));
    });
    // the Editor button shows what it edits: a drum grid, an audio clip or a piano roll
    const ek = editorKind();
    const eic = document.querySelector('[data-btab="editor"] [data-icon]');
    const want = ek === 'Drum grid' ? 'drumGrid' : ek === 'Audio clip' ? 'waveform' : 'pianoRoll';
    if (eic && eic.dataset.icon !== want) { eic.dataset.icon = want; eic.innerHTML = MV.icon(want, 17); }
    const arr = document.querySelector('[data-ws="arrange"]');
    if (arr) arr.classList.toggle('on', !open);
    $('#btab-editor').hidden = smp || S.btab !== 'editor';
    $('#btab-mixer').hidden = smp || S.btab !== 'mixer';
    $('#samplerView').hidden = !smp;
    const bt = $('#bottomTitle');
    if (bt) bt.textContent = smp ? 'Sampler' : S.btab === 'mixer' ? 'Mixer' : editorKind();
    const et = $('#editorTitle');
    if (et) et.hidden = smp || S.btab !== 'editor';
    // the computer keyboard switch, where it matters: the editor of an instrument, sampler or drum track
    const kb = $('#kbdPlayBtn');
    if (kb) {
      kb.hidden = smp || S.btab !== 'editor' || !S.P || !(MV.live && MV.live.targetTrack());
      kb.classList.toggle('on', !!S.kbdPlay);
    }
    $('#bottom').classList.toggle('is-sampler', smp);
  };
  function editorKind() {
    const f = S.edit && findClip(S.edit.clipId);
    if (!f) return 'Editor';
    return f.t.type === 'drums' ? 'Drum grid' : f.t.type === 'audio' ? 'Audio clip' : 'Piano roll';
  }
  MV.renderTop = renderTop;

  // =====================================================================
  // BIBLIOTEK
  // =====================================================================
  const LIB_CATS = ['Drums', 'Vocals', 'Bass', 'Keys', 'Synths', 'Guitar', 'Orchestral', 'FX', 'Instrument', 'MIDI', 'Other', 'My sounds', 'Stems'];
  // the library list: 48 px rows, or a dense 38 px list in the Professional work mode
  const libRowH = () => (S.mode === 'professional' ? 38 : 48);
  let libFiltered = [];
  let libIndex = -1;
  let previewPath = null;

  // Tar emot biblioteket från huvudprocessen och gör det sökbart
  MV.setLibrary = (lib) => {
    S.lib = lib;
    if (lib.soundsRoot) MV.soundsRoot = lib.soundsRoot;
    if (lib.libRoot) MV.libRoot = lib.libRoot;
    MV.titledNames = new Set((lib.items || []).filter((it) => it.titled).map((it) => it.name));
    S.libItems = (lib.items || []).map((it) => {
      const stored = MV.toStored(it.path);
      const cat = it.type === 'instrument' ? 'Instrument' : it.cat;
      const q = [it.name, it.pack, it.folder, cat, it.key, it.bpm ? it.bpm + 'bpm' : '', it.type === 'loop' ? 'loop' : '', it.kind, it.voice, it.voice ? it.voice + ' vocal' : '', it.genre, it.author, (it.tags || []).join(' '), it.dur >= 10 ? 'long' : ''].join(' ').toLowerCase();
      return { ...it, path: stored, cat, _q: q };
    });
    renderLibrary();
    if (MV.renderPacks) MV.renderPacks();
  };

  // Search matches the start of words ("trum" no longer finds "Instruments"), with a few Swedish
  // words for the kinds of sound. Only when nothing starts that way does it look inside words.
  const SV = { trum: 'drum', trumm: 'drum', trummor: 'drums', bas: 'bass', basgång: 'bass', sång: 'vocal', röst: 'vocal', gitarr: 'guitar', synt: 'synth', stråk: 'string', stråkar: 'strings', blås: 'brass', virvel: 'snare', bastrumma: 'kick', handklapp: 'clap', klapp: 'clap', slinga: 'loop', loopar: 'loop', effekt: 'fx', ljudeffekt: 'fx', orgel: 'organ', harpa: 'harp', flöjt: 'flute', fiol: 'violin', mina: 'my' };
  const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const FAV_KEY = 'mv:favs';
  let favs = new Set();
  try { favs = new Set(JSON.parse(localStorage.getItem(FAV_KEY) || '[]')); } catch (e) { favs = new Set(); }
  const saveFavs = () => { try { localStorage.setItem(FAV_KEY, JSON.stringify([...favs])); } catch (e) { /* ok */ } };
  MV.isFav = (path) => favs.has(path);
  // the sounds you put in a song lately, newest first (kept for the "Recently used" list)
  const RECENT_KEY = 'mv:recentSounds';
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').filter((p) => typeof p === 'string'); } catch (e) { recent = []; }
  MV.noteRecent = (path) => {
    if (typeof path !== 'string' || !path) return;
    recent = [path, ...recent.filter((p) => p !== path)].slice(0, 40);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(recent)); } catch (e) { /* ok */ }
  };
  function libItems() {
    const q = $('#libSearch').value.trim().toLowerCase();
    const words = q.split(/\s+/).filter(Boolean);
    const type = S.libType || 'all';
    const pack = S.libPack || '';
    const base = (S.libItems || []).filter((it) => {
      if (S.libCat === 'Favorites') { if (!favs.has(it.path)) return false; }
      else if (S.libCat === 'Recent') { if (!recent.includes(it.path)) return false; }
      else if (S.libCat !== 'All' && it.cat !== S.libCat) return false;
      if (S.libSub && S.libCat !== 'All' && S.libCat !== 'Favorites' && S.libCat !== 'Recent' && subOf(it) !== S.libSub) return false;
      if (type === 'loop' && it.type !== 'loop') return false;
      if (type === 'oneshot' && it.type !== 'oneshot') return false;
      if (pack && it.packId !== pack) return false;
      return true;
    });
    // Recent is always newest first (that is what it is for), whatever the list is sorted by elsewhere
    if (S.libCat === 'Recent') base.sort((a, b) => recent.indexOf(a.path) - recent.indexOf(b.path));
    if (!words.length) return base;
    const starts = words.map((w) => {
      const alts = [w];
      for (const [sv, en] of Object.entries(SV)) if (sv.startsWith(w) && w.length >= 3) alts.push(en);
      return new RegExp('(^|[\\s_\\-/().,])(' + alts.map(esc).join('|') + ')');
    });
    const hit = base.filter((it) => starts.every((re) => re.test(it._q)));
    if (hit.length) return hit;
    return base.filter((it) => words.every((w) => it._q.includes(w)));
  }
  function sortItems(list) {
    const by = S.libSort;
    if (!by || S.libCat === 'Recent') return list;
    const name = (it) => pretty(it.name).toLowerCase();
    const cmp = by === 'name' ? (a, b) => name(a).localeCompare(name(b))
      : by === 'bpm' ? (a, b) => (a.bpm || 999) - (b.bpm || 999) || name(a).localeCompare(name(b))
        : (a, b) => soundKind(a).label.localeCompare(soundKind(b).label) || name(a).localeCompare(name(b));
    return list.slice().sort(cmp);
  }

  const typeLabel = (it) => (it.type === 'loop' ? 'Loop' : it.type === 'midi' ? 'MIDI' : it.type === 'instrument' ? 'Instrument' : 'One-shot');

  let libCatsNow = [];
  const packName = (id) => (id === 'builtin' ? 'Basics' : id === 'user' ? 'My sounds' : ((S.lib && S.lib.packs) || []).find((p) => p.id === id)?.name || id);
  function libCatMenu(anchor) {
    MV.menu(anchor, libCatsNow.map((c) => ({ label: (S.libCat === c.name ? '✓ ' : '\u2003 ') + (c.name === 'All' ? 'All sounds' : c.name), kbd: String(c.n || 0), run: () => { S.libCat = c.name; libIndex = -1; renderLibrary(); $('#libList').scrollTop = 0; } })));
  }
  function libFilterMenu(anchor) {
    const packs = (S.lib && S.lib.packs) || [];
    const pk = (id, label) => ({ label: (String(S.libPack || '') === id ? '✓ ' : '\u2003 ') + label, run: () => { S.libPack = id; libIndex = -1; renderLibrary(); } });
    MV.menu(anchor, [
      { label: 'Sound pack', header: true },
      pk('', 'All packs'), pk('builtin', 'Basics'), pk('user', 'My sounds'),
      ...packs.map((p) => pk(p.id, p.name)),
      '-',
      { label: 'Preview', header: true },
      { label: (S.libSync !== false ? '✓ ' : '\u2003 ') + 'Loops play in the song tempo', title: 'When you listen to a loop in the library it plays at the tempo of your song', run: () => { S.libSync = S.libSync === false; renderLibrary(); MV.toast(S.libSync !== false ? 'Loops preview in the song tempo' : 'Loops preview in their original tempo'); } },
    ]);
  }
  // ---------- the library's home: the kinds of sound ----------
  const CAT_LOOK = {
    Drums: ['drum', '#f08a6c', 'Kicks, snares, hats and loops'], Bass: ['guitar', '#9b8cf0', 'Bass lines and 808s'], Keys: ['pianoKeys', '#5fb8e9', 'Piano, organ and keys'],
    Synths: ['synth', '#7fd0c4', 'Leads, pads and plucks'], Vocals: ['mic', '#ee7fa6', 'Singing, chops and phrases'], Guitar: ['guitar', '#e9a25f', 'Guitars and strums'],
    Orchestral: ['strings', '#c9a46a', 'Strings, brass and woodwinds'], FX: ['sparkles', '#b98cf0', 'Risers, sweeps and impacts'], Instrument: ['organ', '#6fc38f', 'Real instruments to play'],
    MIDI: ['music', '#8fa3c9', 'Note patterns for your instruments'], Other: ['folder', '#8c95a5', 'Everything else'], 'My sounds': ['folderOpen', '#397bfa', 'Your imports and recordings'],
    Stems: ['stems', '#e66f8f', 'Songs you split into parts'],
  };
  // the kinds of sound as chips above the list; the rarer kinds sit under More
  const CHIP_MAIN = ['Drums', 'Bass', 'Keys', 'Synths', 'Vocals', 'FX'];
  const TYPE_NAMES = { all: 'All sounds', loop: 'Loops', oneshot: 'One-shots' };
  const catLabel = (c) => (c === 'Instrument' ? 'Instruments' : c);
  let chipCounts = {};
  function renderLibChips(counts) {
    chipCounts = counts;
    const box = $('#libChips');
    box.replaceChildren();
    const chip = (name, label, icon, color, n) => {
      const b = el('button', 'lib-chip' + (S.libCat === name ? ' on' : ''));
      b.dataset.cat = name;
      b.style.setProperty('--tc', color);
      b.innerHTML = MV.icon(icon, 14);
      b.append(el('span', null, label));
      b.title = `${label}: ${n} ${n === 1 ? 'sound' : 'sounds'}`;
      b.addEventListener('click', () => { S.libCat = S.libCat === name && name !== 'All' ? 'All' : name; S.libSub = ''; libIndex = -1; renderLibrary(); $('#libList').scrollTop = 0; });
      box.append(b);
    };
    chip('All', 'All', 'grid4', '#427bf3', (S.libItems || []).length);
    for (const c of CHIP_MAIN) if (counts[c]) { const look = CAT_LOOK[c]; chip(c, c, look[0], look[1], counts[c]); }
    const more = el('button', 'lib-chip more');
    more.dataset.more = '1';
    more.title = 'More kinds of sound';
    more.addEventListener('click', () => {
      const hidden = [...box.querySelectorAll('.lib-chip.over')].map((c) => c.dataset.cat);
      const rest = Object.keys(chipCounts).filter((c) => !CHIP_MAIN.includes(c) && chipCounts[c]);
      const item = (c) => ({ label: (S.libCat === c ? '✓ ' : '  ') + catLabel(c), icon: (CAT_LOOK[c] || ['folder'])[0], kbd: String(chipCounts[c] || 0), run: () => { S.libCat = c; S.libSub = ''; libIndex = -1; renderLibrary(); $('#libList').scrollTop = 0; } });
      MV.menu(more, [
        ...hidden.map(item),
        ...(hidden.length && rest.length ? ['-'] : []),
        ...rest.map(item),
        '-',
        { label: (S.libCat === 'Favorites' ? '✓ ' : '  ') + 'Favorites', icon: 'heart', kbd: String([...favs].length), run: () => { S.libCat = 'Favorites'; libIndex = -1; renderLibrary(); } },
      ]);
    });
    box.append(more);
    fitLibChips();
  }
  // Compact mode: the chips stay on one row and the ones that do not fit go under More;
  // Browse mode: every chip shows
  function fitLibChips() {
    const box = $('#libChips');
    if (!box) return;
    const chips = [...box.querySelectorAll('.lib-chip:not(.more)')];
    const more = box.querySelector('.lib-chip.more');
    if (!more) return;
    chips.forEach((c) => c.classList.remove('over'));
    const browse = !!document.querySelector('#leftPanel.browse');
    const W = box.clientWidth - parseFloat(getComputedStyle(box).paddingLeft || 0) - parseFloat(getComputedStyle(box).paddingRight || 0);
    if (!browse && W > 0) {
      const gap = parseFloat(getComputedStyle(box).columnGap) || 6;
      const setMore = (txt) => { more.innerHTML = MV.icon('chevDown', 13); more.prepend(el('span', null, String(txt))); };
      setMore('More');
      const moreW = more.offsetWidth;
      let used = 0, full = false;
      for (const c of chips) {
        const w = c.offsetWidth;
        if (!full && used + w + gap + moreW <= W) used += w + gap;
        else { full = true; c.classList.add('over'); }
      }
    }
    const hidden = chips.filter((c) => c.classList.contains('over')).map((c) => c.dataset.cat);
    const rest = Object.keys(chipCounts).filter((c) => !CHIP_MAIN.includes(c) && chipCounts[c]);
    const inMore = S.libCat === 'Favorites' || hidden.includes(S.libCat) || rest.includes(S.libCat);
    more.classList.toggle('on', inMore);
    // kind names can come from a sound pack's own file: text, never HTML
    more.innerHTML = MV.icon('chevDown', 13);
    more.prepend(el('span', null, String(inMore ? catLabel(S.libCat) : 'More')));
  }
  MV.fitLibChips = fitLibChips;

  // sub-kinds inside a kind of sound (Drums: Kick, Snare, Clap...), so the list is quick to narrow
  const SUB_NORM = { 'Open hat': 'Hi-hat', 'Vocal hit': 'Phrases', 'Vocal phrase': 'Phrases', Adlib: 'Adlibs', Shout: 'Shouts', 'Piano chord': 'Chords', Chord: 'Chords', 'Piano note': 'Notes',
    'Sub bass': 'Sub bass', 'Synth bass': 'Synth bass', Key: 'Keys', Bell: 'Bells', Lead: 'Leads', Pluck: 'Plucks', Pad: 'Pads', Kick: 'Kicks', Snare: 'Snares', Clap: 'Claps', Cymbal: 'Cymbals',
    Riser: 'Risers', Downlifter: 'Downlifters', Impact: 'Impacts', 'Sub drop': 'Sub drops', Sweep: 'Sweeps', Reverse: 'Reverse', 'Noise hit': 'Noise hits', Laser: 'Lasers', Glitch: 'Glitches', 'Tape stop': 'Tape stops', Texture: 'Textures' };
  let subOf = function subOfBase(it) {
    if (it.type === 'instrument') return 'Instruments';
    if (it.type === 'midi') return 'MIDI';
    const k = it.kind ? it.kind.replace(/ \d+ bars$/, '') : '';
    if (/^Acapella/.test(k)) return 'Acapellas';
    if (it.type === 'loop' && !/^(Riser|Texture)$/.test(k)) return 'Loops';
    if (k) return SUB_NORM[k] || k;
    const lab = soundKind(it).label;
    return SUB_NORM[lab] || (/^(Drums|Bass|Keys|Synths|Vocals|FX|Other|Guitar|Orchestral)$/.test(lab) ? 'Other' : lab);
  };
  // each kind keeps a short, fixed set of sub-kinds; anything else is Other
  const SUB_SETS = {
    Drums: { Kicks: 'Kicks', Snares: 'Snares', Claps: 'Claps', 'Hi-hat': 'Hi-hats', 'Hi-hats': 'Hi-hats', Percussion: 'Percussion', Tom: 'Percussion', Shaker: 'Percussion', Rim: 'Percussion', Cymbals: 'Cymbals', Ride: 'Cymbals', Cymbal: 'Cymbals', Loops: 'Loops', Beat: 'Loops' },
    Bass: { 808: '808', 'Sub bass': 'Sub bass', 'Synth bass': 'Synth bass', Bass: 'Synth bass', Loops: 'Loops' },
    Keys: { Chords: 'Chords', Notes: 'Notes', Keys: 'Keys', Bells: 'Keys', Instruments: 'Instruments', Loops: 'Loops' },
    Synths: { Leads: 'Leads', Lead: 'Leads', Plucks: 'Plucks', Pluck: 'Plucks', Pads: 'Pads', Pad: 'Pads', Chords: 'Chords', Keys: 'Keys', Bells: 'Keys', Loops: 'Loops' },
    Vocals: { Acapellas: 'Acapellas', Phrases: 'Phrases', Adlibs: 'Adlibs', Shouts: 'Shouts', Vocal: 'Phrases', Loops: 'Loops' },
    FX: { Risers: 'Risers', Downlifters: 'Downlifters', Impacts: 'Impacts', 'Sub drops': 'Impacts', 'Noise hits': 'Impacts', Sweeps: 'Sweeps', Reverse: 'Reverse', Lasers: 'Lasers', Glitches: 'Glitches', 'Tape stops': 'Glitches', Textures: 'Textures', Loops: 'Loops' },
  };
  const subOfRaw = subOf;
  subOf = (it) => { const k = subOfRaw(it); const set = SUB_SETS[it.cat]; return set ? (set[k] || 'Other') : k; };
  MV.subOf = (it) => subOf(it);
  function renderLibSubs() {
    const box = $('#libSubs');
    const cat = S.libCat;
    if (cat === 'All' || cat === 'Favorites' || cat === 'Recent') { box.hidden = true; S.libSub = ''; return; }
    const counts = new Map();
    for (const it of S.libItems || []) if (it.cat === cat) { const k = subOf(it); counts.set(k, (counts.get(k) || 0) + 1); }
    const canon = SUB_SETS[cat] ? [...new Set(Object.values(SUB_SETS[cat]))] : [];
    const rank = (k) => (k === 'Other' ? 1e4 : k === 'Loops' ? 9e3 : canon.includes(k) ? canon.indexOf(k) : 100);
    const order = [...counts.entries()].sort((a, b) => rank(a[0]) - rank(b[0]) || b[1] - a[1]);
    if (order.length < 2) { box.hidden = true; S.libSub = ''; return; }
    if (S.libSub && !counts.has(S.libSub)) S.libSub = '';
    box.hidden = false;
    box.replaceChildren();
    if (!box.__wheel) { box.__wheel = true; box.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && box.scrollWidth > box.clientWidth) { MV.glide(box, e.deltaY, 0, e); e.preventDefault(); } }, { passive: false }); }
    const mk = (k, label, n) => {
      const b = el('button', 'lib-sub' + ((S.libSub || '') === k ? ' on' : ''), label);
      b.dataset.sub = k;
      b.title = `${label}: ${n} ${n === 1 ? 'sound' : 'sounds'}`;
      b.addEventListener('click', () => { S.libSub = S.libSub === k ? '' : k; libIndex = -1; renderLibrary(); $('#libList').scrollTop = 0; });
      box.append(b);
    };
    mk('', 'All', [...counts.values()].reduce((a, b) => a + b, 0));
    for (const [k, n] of order) mk(k, k, n);
    const on = box.querySelector('.lib-sub.on');
    if (on && on.dataset.sub) { const r = on.offsetLeft + on.offsetWidth - box.clientWidth + 28; if (r > box.scrollLeft) box.scrollLeft = r; else if (on.offsetLeft < box.scrollLeft) box.scrollLeft = on.offsetLeft - 12; }
  }

  // what a sound is, from its name: "Kick · One-shot", "Loop · 124 BPM · Am"
  const KINDS = [
    [/kick|\bbd\b|\bkik|bassdrum/i, 'Kick', 'drum'], [/snare|\bsd\b|\bsn\b|\bsnr/i, 'Snare', 'drum'], [/clap|\bcp\b/i, 'Clap', 'drum'],
    [/hi.?hat|\bhh\b|\bhat|hats\b|openhat|closedhat|\b[co]h\b/i, 'Hi-hat', 'drum'], [/ride|\brd\b/i, 'Ride', 'drum'], [/crash|cymbal|splash|china|\bcr\b|\bcy\b/i, 'Cymbal', 'drum'],
    [/\btom/i, 'Tom', 'drum'], [/rim/i, 'Rim', 'drum'], [/shak/i, 'Shaker', 'drum'],
    [/perc|conga|bongo|tamb|cowbell|clave|wood|block|guiro|cabasa|timbal/i, 'Percussion', 'drum'],
    [/808|sub\b|sub[_ -]|bass/i, 'Bass', 'guitar'], [/pad/i, 'Pad', 'waves'], [/lead/i, 'Lead', 'synth'], [/pluck/i, 'Pluck', 'synth'],
    [/chord|stab/i, 'Chords', 'pianoKeys'], [/piano|keys|rhodes|organ|epiano/i, 'Keys', 'pianoKeys'], [/vox|vocal|voice|sing|choir/i, 'Vocal', 'mic'],
    [/riser|sweep|impact|noise|fx|whoosh|uplift|downlift/i, 'FX', 'sparkles'], [/guitar|strum/i, 'Guitar', 'guitar'],
    [/string|violin|viola|cello|harp/i, 'Strings', 'strings'], [/brass|horn|trumpet|trombone|sax|flute|wind/i, 'Winds', 'music'],
    [/break|groove|beat|drum|top/i, 'Beat', 'drum'],
  ];
  function soundKind(it) {
    const n = String(it.name || '');
    for (const [re, label, icon] of KINDS) if (re.test(n)) return { label, icon };
    const look = CAT_LOOK[it.cat];
    return { label: it.cat || 'Sound', icon: look ? look[0] : 'audio' };
  }
  MV.soundSub = (it) => soundSub(it);
  const fmtLen = (t) => (t >= 60 ? Math.floor(t / 60) + ':' + String(Math.round(t % 60)).padStart(2, '0') : Math.round(t) + ' s');
  // the line under a sound's name: what it is, then tempo, key and length when they are known
  // (nothing is guessed: a value that is not in the sound's data is left out)
  const lenText = (d) => (!(d > 0) ? '' : d >= 10 ? fmtLen(d) : (d < 1 ? d.toFixed(2) : d.toFixed(1)) + ' s');
  function soundSub(it) {
    const tail = [it.bpm ? Math.round(it.bpm) + ' BPM' : '', it.key || '', lenText(it.dur)];
    if (it.kind) return [it.kind, ...tail].filter(Boolean).join(' · ');
    if (it.type === 'loop') return ['Loop', ...tail].filter(Boolean).join(' · ');
    if (it.type === 'instrument') return 'Instrument · ' + (it.cat === 'Instrument' ? 'play it on keys' : it.cat);
    if (it.type === 'midi') return 'MIDI · notes';
    return [soundKind(it).label + ' one-shot', it.key || '', lenText(it.dur)].filter(Boolean).join(' · ');
  }

  // ---------- the preview player at the bottom of the library ----------
  let lastPreview = null;
  let pvStart = 0, pvDur = 0, pvRaf = 0;
  const fmtT = (t) => { t = Math.max(0, t || 0); const m = Math.floor(t / 60); const s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2); };
  const prefNum = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : Number(v); } catch (e) { return d; } };
  const prefSet = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) { /* ok */ } };
  S.libAuto = prefNum('mv:libAuto', 1) !== 0;
  S.previewVol = prefNum('mv:pvol', 0.8);
  function lookOf(it) {
    const look = CAT_LOOK[it.cat] || CAT_LOOK.Other;
    const k = soundKind(it);
    return { icon: it.type === 'loop' ? 'audioLines' : it.type === 'midi' ? 'music' : it.type === 'instrument' ? 'pianoKeys' : k.icon, color: look[1] };
  }
  function pvTick() {
    cancelAnimationFrame(pvRaf);
    const box = $('#libPlayer');
    const cur = box && box.querySelector('.lp-cur');
    const prog = box && box.querySelector('.lp-prog');
    if (!cur) return;
    const src = S.player.preview;
    const playing = previewPath && lastPreview && previewPath === lastPreview.path && src && src.startedAt != null;
    let t = 0;
    if (playing) {
      const ctx = src.context;
      t = Math.min(pvDur, (ctx.currentTime - src.startedAt) * (src.playbackRate ? src.playbackRate.value : 1));
    }
    cur.textContent = fmtT(t);
    const over = box.querySelector('.lp-time-over');
    if (over) over.textContent = fmtT(t) + ' / ' + (pvDur ? fmtT(pvDur) : '–');
    if (prog) prog.style.width = (pvDur ? (t / pvDur) * 100 : 0) + '%';
    if (playing) pvRaf = requestAnimationFrame(pvTick);
  }
  function renderLibPlayer() {
    const box = $('#libPlayer');
    if (!box) return;
    box.replaceChildren();
    const it = lastPreview;
    box.classList.toggle('empty', !it);
    if (!it) {
      const hint = el('div', 'lp-hint');
      hint.innerHTML = MV.icon('headphones', 16);
      hint.append(el('span', null, 'Click a sound to hear it. Drag it to the timeline to use it.'));
      box.append(hint);
      return;
    }
    const playing = previewPath === it.path;
    const look = lookOf(it);
    // row 1: what is playing
    const top = el('div', 'lp-top');
    const tile = el('div', 'lp-tile');
    tile.style.setProperty('--tc', look.color);
    tile.innerHTML = MV.icon(look.icon, 16);
    const tx = el('div', 'lp-tx');
    tx.append(el('b', null, pretty(it.name)), el('span', null, soundSub(it)));
    tx.title = pretty(it.name);
    const heart = favButton(it);
    const add = el('button', 'ibtn lp-add');
    add.innerHTML = MV.icon('plus', 17);
    add.title = 'Add to the song at the playhead';
    add.addEventListener('click', () => MV.addSoundToSong(it));
    const more = el('button', 'ibtn');
    more.innerHTML = MV.icon('dots', 17);
    more.title = 'More';
    more.addEventListener('click', () => { const r = more.getBoundingClientRect(); libMenu(it, { x: r.left, y: r.bottom + 4 }); });
    top.append(tile, tx, heart, add, more);
    // row 2: the waveform with the position over it
    const wave = el('div', 'lp-wavebox');
    const cv = el('canvas', 'lp-wave');
    cv.width = 560; cv.height = 64;
    const prog = el('div', 'lp-prog');
    const over = el('span', 'lp-time-over', '0:00.00');
    wave.append(cv, prog, over);
    wave.title = playing ? 'Stop' : 'Listen';
    wave.addEventListener('click', () => togglePreview(it));
    wave.draggable = true;
    wave.addEventListener('dragstart', (e) => { e.dataTransfer.setData('application/x-mv-sound', JSON.stringify(dragData(it))); e.dataTransfer.effectAllowed = 'copy'; });
    // row 3: play, time, auto-play, volume
    const bar = el('div', 'lp-bar');
    const pv = el('button', 'lp-play' + (playing ? ' on' : ''));
    pv.innerHTML = MV.icon(playing ? 'pause2' : 'play', 15);
    pv.title = playing ? 'Stop listening (Space in the list)' : 'Listen';
    pv.addEventListener('click', () => togglePreview(it));
    const time = el('div', 'lp-time');
    time.append(el('span', 'lp-cur', '0:00.00'), el('span', 'lp-sep', ' / '), el('span', 'lp-tot', it.dur ? fmtT(it.dur) : '–'));
    const auto = el('button', 'lp-auto' + (S.libAuto ? ' on' : ''));
    auto.innerHTML = MV.icon('repeat2', 14);
    auto.append(el('span', null, 'Auto'));
    auto.title = S.libAuto ? 'Auto-play is on: a sound plays when you click it or move to it with the arrow keys' : 'Auto-play is off: click the play button to listen';
    auto.addEventListener('click', () => { S.libAuto = !S.libAuto; prefSet('mv:libAuto', S.libAuto ? 1 : 0); renderLibPlayer(); });
    const vol = el('div', 'lp-vol');
    const vi = el('span', 'lp-vi');
    vi.innerHTML = MV.icon(S.previewVol > 0 ? 'volume2' : 'volumeX', 15);
    const range = el('input');
    range.type = 'range'; range.min = '0'; range.max = '1'; range.step = '0.01';
    range.value = String(Math.min(1, S.previewVol));
    range.title = 'Preview volume (only for listening in the library)';
    range.setAttribute('aria-label', 'Preview volume');
    const paint = () => range.style.setProperty('--v', (range.value * 100) + '%');
    paint();
    range.addEventListener('input', () => { S.previewVol = Number(range.value); S.player.setPreviewVolume(S.previewVol); prefSet('mv:pvol', S.previewVol); paint(); vi.innerHTML = MV.icon(S.previewVol > 0 ? 'volume2' : 'volumeX', 15); });
    vi.addEventListener('click', () => { range.value = S.previewVol > 0 ? '0' : '0.8'; range.dispatchEvent(new Event('input')); });
    vol.append(vi, range);
    bar.append(pv, time, auto, vol);
    box.append(top, wave, bar);
    // loops play at the song's tempo: their time runs at that speed too
    const rate = S.libSync !== false && it.type === 'loop' && it.bpm ? S.P.bpm / it.bpm : 1;
    pvDur = (it.dur || 0) / rate;
    if (it.dur) box.querySelector('.lp-tot').textContent = fmtT(pvDur);
    MV.loadBuffer(it.path).then((buf) => {
      if (lastPreview !== it || !cv.isConnected) return; // another sound was chosen meanwhile
      drawPeaks(cv, buf);
      if (buf && buf.duration) {
        pvDur = buf.duration / rate;
        const tot = box.querySelector('.lp-tot');
        if (tot) tot.textContent = fmtT(pvDur);
        pvTick();
      }
    }).catch(() => { /* no picture */ });
    pvTick();
  }
  function drawPeaks(cv, buf) {
    if (!buf || !buf.getChannelData) return;
    const g = cv.getContext('2d');
    const d = buf.getChannelData(0);
    const W = cv.width, H = cv.height, bars = Math.floor(W / 3), step = Math.max(1, Math.floor(d.length / bars));
    g.clearRect(0, 0, W, H);
    g.fillStyle = cssColor('--faint');
    let peak = 0.001;
    const ms = [];
    for (let x = 0; x < bars; x++) {
      let m = 0;
      for (let i = x * step, e = Math.min(d.length, i + step); i < e; i += 4) { const v = Math.abs(d[i]); if (v > m) m = v; }
      ms.push(m); if (m > peak) peak = m;
    }
    for (let x = 0; x < bars; x++) {
      const h = Math.max(2, (ms[x] / peak) * H * 0.92);
      g.fillRect(x * 3, (H - h) / 2, 2, h);
    }
  }
  function favButton(it) {
    const on = favs.has(it.path);
    const b = el('button', 'fav' + (on ? ' on' : ''));
    b.innerHTML = MV.icon('heart', 15);
    b.title = on ? 'Remove from favorites' : 'Add to favorites';
    b.tabIndex = -1;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (favs.has(it.path)) favs.delete(it.path); else favs.add(it.path);
      saveFavs();
      const list = $('#libList');
      const top = list.scrollTop;
      renderLibrary();
      list.scrollTop = top;
      renderLibRows(true);
    });
    return b;
  }

  function renderLibrary() {
    // the kinds of sound there are, for the category menu
    const counts = {};
    for (const it of S.libItems || []) counts[it.cat] = (counts[it.cat] || 0) + 1;
    const cats = ['All', ...LIB_CATS.filter((c) => counts[c]), ...Object.keys(counts).filter((c) => !LIB_CATS.includes(c))];
    if (!cats.includes(S.libCat) && S.libCat !== 'Favorites' && S.libCat !== 'Recent') S.libCat = 'All';
    libCatsNow = cats.map((c) => ({ name: c, n: c === 'All' ? (S.libItems || []).length : counts[c] }));
    const q = $('#libSearch').value.trim();
    renderLibChips(counts);
    renderLibSubs();
    document.querySelectorAll('#libType [data-type]').forEach((b) => b.classList.toggle('on', (S.libType || 'all') === b.dataset.type));
    $('#libTypeText').textContent = TYPE_NAMES[S.libType || 'all'];
    $('#libTypeBtn').classList.toggle('on', (S.libType || 'all') !== 'all');
    // filters that are on show as small labels you can clear
    const active = $('#libActive');
    active.replaceChildren();
    const chipX = (label, clear) => {
      const b = el('button', 'act-chip', label);
      b.title = 'Remove this filter';
      b.append(el('span', 'x', '×'));
      b.addEventListener('click', () => { clear(); libIndex = -1; renderLibrary(); });
      active.append(b);
    };
    if (S.libCat === 'Favorites') chipX('Favorites', () => { S.libCat = 'All'; });
    if (S.libCat === 'Recent') chipX('Recently used', () => { S.libCat = 'All'; });
    if (S.libPack) chipX('Pack: ' + packName(S.libPack), () => { S.libPack = ''; });
    $('#libFilterBtn').classList.toggle('on', !!S.libPack || S.libSync === false);

    libFiltered = sortItems(libItems());
    $('#libCount').textContent = String(libFiltered.length);
    $('#libSortText').textContent = S.libCat === 'Recent' ? 'Newest' : { name: 'Name', bpm: 'Tempo', kind: 'Kind' }[S.libSort] || 'Best match';
    renderLibPlayer();
    const list = $('#libList');
    let inner = list.querySelector('.lib-inner');
    if (!inner) {
      inner = el('div', 'lib-inner');
      list.innerHTML = '';
      list.append(inner);
    }
    inner.style.height = libFiltered.length * libRowH() + 'px';
    list.querySelectorAll('.empty-msg').forEach((n) => n.remove());
    if (!libFiltered.length) {
      const why = [];
      if (q) why.push(`the search "${q}"`);
      if (S.libCat !== 'All' && S.libCat !== 'Favorites' && S.libCat !== 'Recent' && S.libCat !== 'My sounds') why.push('the kind ' + (catLabel ? catLabel(S.libCat) : S.libCat));
      if (S.libSub) why.push('“' + S.libSub + '”');
      if ((S.libType || 'all') !== 'all') why.push(S.libType === 'loop' ? 'loops only' : 'one-shots only');
      if (S.libPack) why.push('the pack ' + packName(S.libPack));
      const msg = !why.length && S.libCat === 'Favorites' ? 'No favorites yet. Click the heart on a sound to keep it here.'
        : !why.length && S.libCat === 'Recent' ? 'Nothing used yet. Sounds you put in a song show up here, newest first.'
        : !why.length && S.libCat === 'My sounds' ? 'No sounds of your own yet. Press Import or drag files here.'
        : !why.length ? ((S.libItems || []).length < 20 ? 'Nothing found. Import sound packs in the Packs tab.' : 'Nothing found.')
        : `No sounds match ${why.join(' and ')}.`;
      const box = el('div', 'empty-msg', msg);
      if (why.length) {
        box.append(el('br'));
        const b = el('button', 'btn small-btn', 'Clear the search and filters');
        b.style.marginTop = '10px';
        b.addEventListener('click', () => { $('#libSearch').value = ''; S.libSub = ''; S.libType = 'all'; S.libPack = ''; if (S.libCat !== 'Favorites' && S.libCat !== 'Recent' && S.libCat !== 'My sounds') S.libCat = 'All'; libIndex = -1; renderLibrary(); MV.applyLayout && MV.applyLayout(); });
        box.append(b);
      }
      list.append(box);
    }
    inner.__rendered = null;
    renderLibRows();

    const inst = $('#instList');
    if (!inst.childElementCount) renderInstruments();
  }
  MV.renderLibrary = renderLibrary;
  MV.rebuildInstrumentList = () => { $('#instList').innerHTML = ''; renderLibrary(); };

  // ---------- Instruments: a card for each kind, then pick a sound and make a track ----------
  const FAM_KIND = {
    'Piano & keys': ['Grand Piano', 'Pianos and keyboards', 'pianoKeys', '#d6c35a'], Mallets: ['Mallets', 'Marimba, vibraphone and more', 'mallet', '#e9a25f'],
    Bells: ['Bells', 'Bells, chimes and celesta', 'bell', '#5fb8e9'], Strings: ['Strings', 'Harps, guitars and strings', 'strings', '#6cc59a'],
    Wind: ['Wind', 'Flutes, saxes and brass', 'wind', '#b48cf0'], Organ: ['Organ', 'Real organs', 'organ', '#ee7fa6'],
  };
  // 1.16: a picture for every kind of instrument
  const FAM_IMG = { 'Piano & keys': 'img/cat/grandpiano.webp', Mallets: 'img/cat/mallets.webp', Bells: 'img/cat/bells.webp', Strings: 'img/cat/strings.webp', Wind: 'img/cat/wind.webp', Organ: 'img/cat/organ.webp' };
  MV.CAT_IMG = Object.assign({ drums: 'img/cat/drums.webp', bass: 'img/cat/bass.webp', analog: 'img/cat/analog.webp', keys: 'img/cat/ekeys.webp', pad: 'img/cat/pad.webp', sampler: 'img/cat/sampler.webp', audio: 'img/cat/audio.webp' }, FAM_IMG);
  function instFamilies() {
    const syn = (p) => ({ name: p, sub: MV.PRESET_INFO[p] || '', kind: 'synth', preset: p, img: MV.imgFor('synth', p) });
    const fams = [
      { id: 'drums', name: 'Drum Kit', sub: 'Drum machine with 7 sounds', img: 'img/cat/drums.webp', icon: 'drums', color: '#f08a6c', presets: [{ name: 'Standard kit', sub: 'Kick, snare, clap, hats and percussion', kind: 'drums' }] },
      { id: 'bass', name: 'Bass Synth', sub: 'Deep and sub basses', img: 'img/cat/bass.webp', icon: 'synth', color: '#9b8cf0', presets: ['Deep Bass', 'Sub Bass'].map(syn) },
      { id: 'analog', name: 'Analog Synth', sub: 'Leads, plucks and stabs', img: 'img/cat/analog.webp', icon: 'synth', color: '#7fd0c4', presets: ['Lead', 'Pluck', 'Stab'].map(syn) },
      { id: 'keys', name: 'Electric Keys', sub: 'Electric piano and organ', img: 'img/cat/ekeys.webp', icon: 'pianoKeys', color: '#5fb8e9', presets: ['Keys', 'Organ'].map(syn) },
      { id: 'pad', name: 'Pad Synth', sub: 'Soft background chords', img: 'img/cat/pad.webp', icon: 'waves', color: '#b48cf0', presets: ['Warm Pad'].map(syn) },
    ];
    const syns = new Set(fams.flatMap((f) => f.presets.map((p) => p.preset)).filter(Boolean));
    const rest = Object.keys(MV.SYNTH_PRESETS).filter((p) => !syns.has(p));
    if (rest.length) fams.push({ id: 'more', name: 'More Synths', sub: 'Other synth sounds', icon: 'synth', color: '#8fa3c9', presets: rest.map(syn) });
    // real (sampled) instruments from the packs, by kind
    const real = {};
    for (const it of (S.libItems || []).filter((x) => x.type === 'instrument')) {
      const look = MV.instLook(it.name);
      (real[look.kind] = real[look.kind] || []).push({ name: pretty(it.name), sub: it.pack || look.kind, kind: 'inst', item: it });
    }
    const realFams = Object.keys(FAM_KIND).filter((k) => real[k]).map((k) => {
      const [name, sub, icon, color] = FAM_KIND[k];
      return { id: 'real-' + k, name, sub, icon, color, img: FAM_IMG[k], real: true, presets: real[k].sort((a, b) => a.name.localeCompare(b.name)) };
    });
    fams.splice(1, 0, ...realFams.filter((f) => f.id === 'real-Piano & keys'));
    fams.push(...realFams.filter((f) => f.id !== 'real-Piano & keys'));
    fams.push(
      { id: 'sampler', name: 'Sampler', sub: 'Chop vocals and loops onto pads', img: 'img/cat/sampler.webp', icon: 'scissors', color: '#ee7fa6', presets: [{ name: 'Empty sampler', sub: 'Drop a sound on it to start', kind: 'sampler' }] },
      { id: 'audio', name: 'Audio Track', sub: 'For loops, recordings and your own sounds', img: 'img/cat/audio.webp', icon: 'audio', color: '#5fb8e9', presets: [{ name: 'Empty audio track', sub: 'Drag sounds from the library onto it', kind: 'audio' }] },
    );
    return fams;
  }
  let instPick = {};
  function previewPreset(pr, fam) {
    const G = S.player.ensure(S.P);
    const now = G.ctx.currentTime + 0.03;
    if (pr.kind === 'synth') {
      const bass = /bass/i.test(pr.preset);
      const notes = bass ? [[33, 0], [33, 0.25], [36, 0.5], [31, 0.75]] : [[57, 0], [60, 0], [64, 0], [67, 0.45], [64, 0.7]];
      const synth = MV.SYNTH_PRESETS[pr.preset];
      const dur = /pad/i.test(pr.preset) ? 1.6 : 0.35;
      notes.forEach(([m, t]) => G.playNote(synth, m, 0.8, now + t, dur, G.masterIn));
    } else if (pr.kind === 'drums') {
      const kit = MV.defaultKit();
      const beat = 60 / S.P.bpm / 2;
      Promise.all(kit.slice(0, 4).map((k) => MV.loadBuffer(k.path).catch(() => null))).then((bufs) => {
        const t0 = G.ctx.currentTime + 0.03;
        const hits = [[0, 0], [3, 0], [3, 1], [1, 2], [3, 2], [3, 3], [0, 3.5], [0, 4], [3, 4], [3, 5], [1, 6], [3, 6], [3, 7]];
        hits.forEach(([i, st]) => { const b = bufs[i]; if (b) G.playSample(b, G.masterIn, t0 + st * beat, kit[i].vol || 0.9); });
      });
    } else if (pr.kind === 'inst') {
      MV.loadInstrument(pr.item.path).then(() => {
        const fake = { sampler: { ...MV.newSampler({ mode: 'multi', inst: pr.item.path }) } };
        const t0 = G.ctx.currentTime + 0.02;
        [60, 64, 67].forEach((p, k) => G.playSampler(fake, p, 0.75, t0 + k * 0.12, 1.2, G.masterIn));
      }).catch(() => MV.toast('Could not play ' + pr.name));
    } else {
      MV.toast(fam.name + ' has no sound of its own yet: add a track and drop a sound on it');
    }
  }
  function createFromPreset(pr, fam) {
    if (pr.kind === 'synth') MV.addTrack('synth', { preset: pr.preset, color: fam.color });
    else if (pr.kind === 'drums') MV.addTrack('drums', { color: fam.color });
    else if (pr.kind === 'sampler') MV.newSamplerTrack();
    else if (pr.kind === 'audio') MV.addTrack('audio', { color: fam.color });
    else if (pr.kind === 'inst') MV.addSoundToSong(pr.item);
  }
  function famArt(fam, size) {
    const art = el('div', 'inst-art');
    art.style.setProperty('--tc', fam.color);
    if (fam.img) {
      if (fam.img.startsWith('img/cat/')) art.classList.add('cat');
      const im = el('img');
      im.src = fam.img; im.alt = ''; im.draggable = false;
      art.append(im);
    } else {
      art.innerHTML = MV.icon(fam.icon, size);
      art.classList.add('icon');
    }
    return art;
  }
  function renderInstruments() {
    const root = $('#instList');
    root.replaceChildren();
    const fams = instFamilies();
    const open = fams.find((f) => f.id === S.instOpen);
    if (!open) {
      root.classList.remove('detail');
      const sec = el('div', 'pack-sec');
      sec.append(el('span', null, 'Instruments'), el('span', 'pack-sec-n', fams.length + ' kinds'));
      const grid = el('div', 'inst-grid');
      for (const f of fams) {
        const c = el('button', 'inst-tile');
        c.dataset.fam = f.id;
        c.style.setProperty('--tc', f.color);
        c.append(famArt(f, 30));
        const tx = el('div', 'inst-tx');
        tx.append(el('b', null, f.name), el('span', null, f.presets.length > 1 ? `${f.presets.length} ${f.real ? 'instruments' : 'sounds'}` : f.sub));
        c.append(tx);
        c.title = `${f.name}: ${f.sub}`;
        c.addEventListener('click', () => { S.instOpen = f.id; renderInstruments(); });
        grid.append(c);
      }
      root.append(sec, grid);
      return;
    }
    // the chosen instrument: its sounds, preview and create
    root.classList.add('detail');
    const f = open;
    const pick = f.presets[Math.min(instPick[f.id] || 0, f.presets.length - 1)];
    const top = el('div', 'inst-top');
    const back = el('button', 'ibtn');
    back.innerHTML = MV.icon('arrowLeft', 18);
    back.title = 'Back to all instruments';
    back.addEventListener('click', () => { S.instOpen = null; renderInstruments(); });
    top.append(back, el('span', 'inst-crumb', 'Instruments'));
    const hero = el('div', 'inst-hero');
    hero.style.setProperty('--tc', f.color);
    hero.append(famArt(f, 40));
    const ht = el('div', 'inst-htx');
    ht.append(el('b', null, f.name), el('span', null, f.sub));
    hero.append(ht);
    const lab = el('div', 'pack-sec');
    lab.append(el('span', null, f.presets.length > 1 ? 'Choose a sound' : 'Sound'), el('span', 'pack-sec-n', f.presets.length > 1 ? `${f.presets.length}` : ''));
    const list = el('div', 'inst-presets');
    f.presets.forEach((pr, i) => {
      const r = el('div', 'inst-pr' + (pr === pick ? ' on' : ''));
      r.tabIndex = 0;
      r.setAttribute('role', 'radio');
      r.setAttribute('aria-checked', String(pr === pick));
      const pb = el('button', 'tile');
      pb.style.setProperty('--tc', f.color);
      if (pr.img) { const im = el('img'); im.src = pr.img; im.alt = ''; pb.append(im); } else pb.innerHTML = MV.icon(pr.kind === 'inst' ? MV.instLook(pr.item.name).icon : f.icon, 16);
      const tx = el('div', 'lib-text');
      tx.append(el('div', 'nm', pr.name), el('div', 'line2', pr.sub));
      const play = el('button', 'mini');
      play.innerHTML = MV.icon('play', 14);
      play.title = 'Listen';
      play.tabIndex = -1;
      r.append(pb, tx, play);
      const choose = (listen) => { instPick[f.id] = i; renderInstruments(); if (listen) previewPreset(pr, f); const n = $('#instList .inst-pr.on'); if (n) n.focus(); };
      r.addEventListener('click', (e) => choose(S.libAuto || !!e.target.closest('.mini, .tile')));
      r.addEventListener('dblclick', () => createFromPreset(pr, f));
      r.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); instPick[f.id] = clamp(i + (e.key === 'ArrowDown' ? 1 : -1), 0, f.presets.length - 1); renderInstruments(); const p2 = f.presets[instPick[f.id]]; if (S.libAuto) previewPreset(p2, f); const n = $('#instList .inst-pr.on'); if (n) n.focus(); }
        else if (e.key === 'Enter') { e.preventDefault(); createFromPreset(pr, f); }
        else if (e.key === ' ') { e.preventDefault(); previewPreset(pr, f); }
      });
      list.append(r);
    });
    const foot = el('div', 'inst-foot');
    const pv = el('button', 'btn');
    pv.innerHTML = MV.icon('play', 15) + '<span>Preview</span>';
    pv.title = 'Listen to the chosen sound';
    pv.addEventListener('click', () => previewPreset(pick, f));
    const mk = el('button', 'btn primary');
    mk.innerHTML = MV.icon('plus', 16) + '<span>Create track</span>';
    mk.title = 'Add a new track with this sound';
    mk.addEventListener('click', () => createFromPreset(pick, f));
    if (pick.kind === 'sampler' || pick.kind === 'audio') pv.disabled = true;
    foot.append(pv, mk);
    const body = el('div', 'inst-body');
    body.append(hero, lab, list);
    root.append(top, body, foot);
  }
  MV.renderInstruments = renderInstruments;

  function renderLibRows(force) {
    const list = $('#libList');
    const inner = list.querySelector('.lib-inner');
    if (!inner) return;
    if (force === true) inner.__rendered = null;
    const first = Math.max(0, Math.floor(list.scrollTop / libRowH()) - 4);
    const last = Math.min(libFiltered.length, first + Math.ceil((list.clientHeight || 600) / libRowH()) + 10);
    const look = libFiltered.length + ':' + previewPath + ':' + libIndex;
    const key = first + ':' + last + ':' + look;
    if (inner.__rendered === key) return;
    // while scrolling only the rows that come into view are made; the others stay as they are
    const keep = inner.__look === look && inner.__rendered != null;
    inner.__rendered = key;
    inner.__look = look;
    if (!keep) inner.textContent = '';
    const have = new Map();
    for (const r of [...inner.children]) {
      const i = Number(r.dataset.i);
      if (i < first || i >= last || libFiltered[i] !== r.__it) r.remove(); else have.set(i, r);
    }
    // rows stay in list order (keyboard and screen readers go by it)
    let prev = null;
    for (let i = first; i < last; i++) {
      let r = have.get(i);
      if (!r) { r = libRow(libFiltered[i], i); r.dataset.i = i; r.__it = libFiltered[i]; }
      const want = prev ? prev.nextSibling : inner.firstChild;
      if (r !== want) inner.insertBefore(r, want);
      prev = r;
    }
  }
  MV.renderLibRows = renderLibRows;

  function libRow(it, i) {
    const playing = previewPath === it.path;
    const row = el('div', 'lib-item' + (playing ? ' playing' : '') + (i === libIndex ? ' cur' : ''));
    row.style.top = i * libRowH() + 'px';
    row.draggable = true;
    const look = lookOf(it);
    const tile = el('button', 'tile');
    tile.style.setProperty('--tc', look.color);
    tile.innerHTML = `<span class="t-ico">${MV.icon(look.icon, 16)}</span><span class="t-play">${MV.icon(playing ? 'pause2' : 'play', 14)}</span>`;
    tile.tabIndex = -1;
    tile.title = playing ? 'Stop' : 'Listen';
    tile.setAttribute('aria-label', tile.title + ': ' + pretty(it.name));
    const nm = el('div', 'lib-text');
    nm.append(el('div', 'nm', pretty(it.name)), el('div', 'line2', soundSub(it)));
    const add = el('button', 'mini');
    add.innerHTML = MV.icon('plus', 16);
    add.title = 'Add to the song at the playhead';
    add.tabIndex = -1;
    row.append(tile, nm, favButton(it), add);
    const who = [it.voice ? (it.voice === 'female' ? 'Female vocal' : it.voice === 'male' ? 'Male vocal' : it.voice) : '', it.genre || ''].filter(Boolean).join(' · ');
    const credit = it.author ? `\nBy ${it.author}${it.lic ? ' · ' + it.lic : ''}${it.src ? '\n' + it.src : ''}` : '';
    row.title = `${pretty(it.name)}${who ? '\n' + who : ''}\n${it.pack || ''}${it.folder ? ' · ' + it.folder : ''}${it.license ? ' · license: ' + it.license : ''}${it.dur ? ' · ' + (it.dur >= 60 ? fmtLen(it.dur) : it.dur.toFixed(1) + ' s') : ''}${credit}\nDrag it to the timeline, or double-click to add it`;
    row.addEventListener('click', (e) => {
      if (e.target.closest('.mini, .fav')) return;
      libIndex = i;
      if (S.libAuto || e.target.closest('.tile')) togglePreview(it);
      else { lastPreview = it; renderLibRows(true); renderLibPlayer(); }
    });
    row.addEventListener('dblclick', (e) => { if (!e.target.closest('.mini, .fav, .tile')) MV.addSoundToSong(it); });
    add.addEventListener('click', () => MV.addSoundToSong(it));
    row.addEventListener('contextmenu', (e) => { e.preventDefault(); libMenu(it, { x: e.clientX, y: e.clientY }); });
    row.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('application/x-mv-sound', JSON.stringify(dragData(it)));
      e.dataTransfer.effectAllowed = 'copy';
    });
    return row;
  }

  const dragData = (it) => ({ path: it.path, name: it.name, loop: it.type === 'loop', type: it.type, bpm: it.bpm, key: it.key, cat: it.cat, packId: it.packId });

  function libMenu(it, pos) {
    const items = [{ label: 'Add to the song', run: () => MV.addSoundToSong(it) }];
    if (it.type === 'loop' || it.type === 'oneshot') {
      items.push({ label: 'Open in a new sampler', run: () => MV.openInSampler(it) });
      const sel = S.trackId && findTrack(S.trackId);
      if (sel && sel.type === 'sampler') items.push({ label: 'Load into the selected sampler (' + sel.name + ')', run: () => MV.loadIntoSampler(sel, it) });
      const drum = (sel && sel.type === 'drums') ? sel : S.P.tracks.find((t) => t.type === 'drums');
      if (drum && it.type === 'oneshot') items.push({ label: 'Add to the drum kit (' + drum.name + ')', run: () => MV.addSoundToSong(it, { trackId: drum.id }) });
      if (it.cat !== 'Stems' && MV.stems && MV.stems.enabled()) items.push('-', { label: 'Split into stems (vocals, melody, bass, drums)', run: () => MV.stems.splitItem(it) });
    }
    if (it.type === 'midi') {
      const sel = S.trackId && findTrack(S.trackId);
      if (sel && (sel.type === 'synth' || sel.type === 'sampler')) items.push({ label: 'Put the notes on ' + sel.name, run: () => MV.addSoundToSong(it, { trackId: sel.id }) });
    }
    if (it.packId && it.packId !== 'builtin' && it.packId !== 'user') {
      items.push('-', { label: 'Show only the pack "' + it.pack + '"', run: () => { S.libPack = it.packId; renderLibrary(); } });
    }
    MV.menu(null, items, pos);
  }

  // every preview request gets a number; a newer request (or a stop) makes older ones void, so a
  // sound that is still loading can never start after another one was chosen
  let pvToken = 0;
  function stopLibPreview() {
    pvToken++;
    S.player.cutPreviews();
    previewPath = null;
  }
  // leaving the studio: no preview may go on, and none that is still loading may start
  MV.stopLibPreview = () => { const was = previewPath; stopLibPreview(); if (was) { renderLibRows(); renderLibPlayer(); } };

  async function togglePreview(item) {
    if (previewPath === item.path) {
      stopLibPreview();
      renderLibRows();
      renderLibPlayer();
      return;
    }
    stopLibPreview();
    const tok = pvToken;
    const live = () => tok === pvToken && previewPath === item.path;
    previewPath = item.path;
    lastPreview = item;
    renderLibRows();
    renderLibPlayer();
    try {
      if (item.type === 'midi') {
        await MV.previewMidi(item);
        setTimeout(() => { if (live()) { previewPath = null; renderLibRows(); } }, 2500);
        return;
      }
      if (item.type === 'instrument') {
        await MV.loadInstrument(item.path);
        if (!live()) return;
        const fake = { sampler: { ...MV.newSampler({ mode: 'multi', inst: item.path }) } };
        const G = S.player.ensure(S.P);
        const now = G.ctx.currentTime + 0.02;
        const bus = S.player.previewBus(S.P);
        [60, 64, 67].forEach((p, k) => G.playSampler(fake, p, 0.75, now + k * 0.12, 1.2, bus));
        setTimeout(() => { if (live()) { previewPath = null; renderLibRows(); } }, 1800);
        return;
      }
      const buf = await MV.loadBuffer(item.path);
      if (!live()) return;
      S.player.previewVol = S.previewVol;
      const src = S.player.previewBuffer(S.P, buf);
      if (S.libSync !== false && item.type === 'loop' && item.bpm) src.playbackRate.value = S.P.bpm / item.bpm;
      pvDur = buf.duration / src.playbackRate.value;
      pvTick();
      src.onended = () => { if (live()) { previewPath = null; renderLibRows(); renderLibPlayer(); } };
    } catch (e) {
      if (!live()) return;
      previewPath = null;
      renderLibRows();
      MV.toast('Could not play ' + pretty(item.name));
    }
  }

  // Tangentbord i biblioteket: pil upp/ner lyssnar, Enter lägger till
  function setupLibraryKeys() {
    const list = $('#libList');
    list.tabIndex = 0;
    list.addEventListener('scroll', () => renderLibRows());
    list.addEventListener('keydown', (e) => {
      if (!libFiltered.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        libIndex = clamp(libIndex + (e.key === 'ArrowDown' ? 1 : -1), 0, libFiltered.length - 1);
        const top = libIndex * libRowH();
        if (top < list.scrollTop) list.scrollTop = top;
        if (top + libRowH() > list.scrollTop + list.clientHeight) list.scrollTop = top + libRowH() - list.clientHeight;
        const it = libFiltered[libIndex];
        if (S.libAuto) { previewPath = null; togglePreview(it); } else { lastPreview = it; renderLibRows(true); renderLibPlayer(); }
      } else if (e.key === ' ' && libIndex >= 0) {
        e.preventDefault();
        e.stopPropagation();
        togglePreview(libFiltered[libIndex]);
      } else if (e.key === 'Enter' && libIndex >= 0) {
        e.preventDefault();
        e.stopPropagation();
        MV.addSoundToSong(libFiltered[libIndex]);
      }
    });
    document.querySelectorAll('#libType [data-type]').forEach((b) => b.addEventListener('click', () => { S.libType = b.dataset.type; libIndex = -1; renderLibrary(); }));
    $('#libTypeBtn').addEventListener('click', (e) => MV.menu(e.currentTarget, Object.entries(TYPE_NAMES).map(([k, l]) => ({ label: ((S.libType || 'all') === k ? '✓ ' : '\u2003 ') + l, run: () => { S.libType = k; libIndex = -1; renderLibrary(); } }))));
    window.addEventListener('resize', () => fitLibChips());
    $('#libSort').addEventListener('click', (e) => MV.menu(e.currentTarget, [
      { label: 'Sort by', header: true },
      ...[['', 'Best match'], ['name', 'Name, A to Z'], ['kind', 'Kind'], ['bpm', 'Tempo']].map(([k, l]) => ({ label: ((S.libSort || '') === k ? '✓ ' : '\u2003 ') + l, run: () => { S.libSort = k; try { localStorage.setItem('mv:libSort', k); } catch (er) { /* ok */ } libIndex = -1; renderLibrary(); } })),
    ]));
    try { S.libSort = localStorage.getItem('mv:libSort') ?? 'name'; } catch (er) { S.libSort = 'name'; }
    $('#libFilterBtn').addEventListener('click', (e) => libFilterMenu(e.currentTarget));
    new ResizeObserver(() => renderLibRows()).observe(list);
  }
  MV.setupLibraryKeys = setupLibraryKeys;

  // Lägg till spår (från instrumentlistan eller +-menyn)
  MV.addTrack = (kind, opts = {}) => {
    const t = MV.newTrack(kind, opts);
    const bar = Math.floor(S.player.currentStep() / SPB) * SPB;
    change(() => {
      const idx = S.trackId ? S.P.tracks.findIndex((x) => x.id === S.trackId) + 1 : S.P.tracks.length;
      S.P.tracks.splice(idx > 0 ? idx : S.P.tracks.length, 0, t);
      if (kind === 'drums') {
        const p = t.kit.map(() => new Array(SPB).fill(0));
        [0, 4, 8, 12].forEach((s) => { p[0][s] = 1; });
        const c = MV.newClip(t, bar, SPB * 4, { pattern: p, name: 'Pattern' });
        t.clips.push(c);
        S.edit = { trackId: t.id, clipId: c.id };
      } else if (kind === 'synth' || (kind === 'sampler' && t.sampler.mode === 'multi')) {
        const c = MV.newClip(t, bar, SPB * 4, { loopLen: SPB * 4, name: 'Melody' });
        t.clips.push(c);
        S.edit = { trackId: t.id, clipId: c.id };
      }
      S.trackId = t.id;
      S.sel.clear();
      if (S.edit && S.edit.trackId === t.id) S.sel.add(S.edit.clipId);
    });
    if (S.player.G) S.player.G.sync();
    if (kind === 'drums') MV.preloadProject(S.P);
    if (kind === 'sampler') {
      if (t.sampler.mode === 'multi') { MV.loadInstrument(t.sampler.inst).then(() => MV.toast(t.name + ' is loaded')).catch(() => MV.toast('Could not load the instrument')); setBtab('editor'); }
      else if (MV.setView) { S.smpTrackId = t.id; MV.setView('sampler'); }
    } else setBtab('editor');
    if (!opts.silent) MV.toast(kind === 'audio' ? 'Audio track added. Drag a sound in from the library.' : kind === 'sampler' && !t.sampler.path && t.sampler.mode !== 'multi' ? 'Sampler added. Drop a sound on it or record one.' : 'Track added: ' + t.name);
    return t;
  };

  // Skapar ett ljudklipp av ett biblioteksljud på ett visst spår och steg.
  async function makeAudioClip(t, item, step) {
    const buf = await MV.loadBuffer(item.path);
    const named = MV.analysis.parseName(item.name).bpm;
    let origBpm = item.bpm || named || null;
    let loop = item.type === 'loop' || !!item.loop || !!origBpm;
    if (!origBpm && loop && buf.duration > 1.2) {
      const d = await MV.analysis.tempoFor(item, buf);
      if (d && d.confidence >= 0.3) origBpm = d.bpm;
    }
    if (!origBpm) { origBpm = S.P.bpm; loop = loop && buf.duration > 1.2; }
    let length;
    if (loop) length = Math.max(4, Math.round((buf.duration * origBpm / 60 * 4) / 4) * 4);
    else length = Math.max(4, Math.ceil(buf.duration * S.P.bpm / 60 * 4));
    const c = MV.newClip(t, step, length, { path: item.path, name: pretty(item.name), loop, origBpm });
    c.stretch = loop;
    c.keepPitch = true;
    return c;
  }

  MV.makeAudioClip = makeAudioClip;

  // Bounce: a drum, synth or sampler clip becomes an audio clip on a new track (the original is muted)
  MV.bounceClip = async (t, c) => {
    MV.toast('Bouncing to audio…');
    const P = S.P;
    const solo = JSON.parse(JSON.stringify({ ...P, loop: { ...P.loop, on: false }, tracks: [{ ...t, clips: [c], mute: false, solo: false }] }));
    let buf;
    try {
      // the sounds are normally in memory already; load any that are not
      const st = solo.tracks[0];
      const paths = [...MV.projectPaths(solo)];
      await Promise.all(paths.map((x) => MV.loadBuffer(x).catch(() => null)));
      if (st.type === 'sampler' && st.sampler && st.sampler.mode === 'multi' && st.sampler.inst) await MV.loadInstrument(st.sampler.inst);
      buf = await MV.renderSong(solo, null, { from: c.start, to: c.start + c.length, tail: 0 });
    } catch (e) { MV.toast('Could not bounce the clip'); return; }
    // the render starts 0.05 s in
    const off = Math.round(0.05 * buf.sampleRate);
    const out = new AudioBuffer({ length: Math.max(1, buf.length - off), numberOfChannels: 2, sampleRate: buf.sampleRate });
    for (let ch = 0; ch < 2; ch++) out.copyToChannel(buf.getChannelData(ch).subarray(off), ch);
    const name = `${t.name} (audio)`.slice(0, 40);
    const p = await window.api.saveRecording(new Uint8Array(MV.encodeWav(out)), name);
    MV.setLibrary(await window.api.getLibrary());
    const stored = MV.toStored(p);
    await MV.loadBuffer(stored);
    const before = snapshot();
    const nt = MV.newTrack('audio', { name, color: t.color });
    ['vol', 'pan'].forEach((k) => { nt[k] = t[k]; });
    const nc = MV.newClip(nt, c.start, c.length, { path: stored, name, loop: false, origBpm: P.bpm });
    nc.stretch = false;
    nt.clips.push(nc);
    S.P.tracks.splice(S.P.tracks.indexOf(t) + 1, 0, nt);
    t.mute = true;
    commit(before);
    if (S.player.G) S.player.G.sync();
    MV.renderAll();
    MV.toast(`Bounced to "${name}". The original track is muted. Ctrl+Z undoes it.`, 4500);
  };

  MV.addSoundToSong = async (item, target = {}) => {
    if (item && item.path && item.type !== 'instrument') MV.noteRecent(item.path);
    try {
      if (item.type === 'midi') return MV.addMidiToSong(item, target);
      if (item.type === 'instrument') {
        const t = MV.addTrack('sampler', { name: pretty(item.name).slice(0, 28), color: MV.instLook(item.name).color, sample: { mode: 'multi', inst: item.path, name: item.name }, silent: true });
        MV.toast('Loading ' + pretty(item.name) + '…');
        return t;
      }
      const step = target.step != null ? target.step : Math.floor(S.player.currentStep() / S.snap) * S.snap;
      let t = target.trackId ? findTrack(target.trackId) : (S.trackId ? findTrack(S.trackId) : null);
      if (t && t.type === 'sampler' && !target.forceAudio && t.sampler.mode !== 'multi') return MV.loadIntoSampler(t, item);
      const before = snapshot();
      if (t && t.type === 'drums' && item.type !== 'loop' && !item.loop && !target.forceAudio) {
        await MV.loadBuffer(item.path);
        t.kit.push({ id: MV.uid(), name: pretty(item.name).slice(0, 30), path: item.path, vol: 0.8 });
        t.clips.forEach((c) => c.pattern.push(new Array(c.patLen).fill(0)));
        commit(before);
        S.edit = S.edit && S.edit.trackId === t.id ? S.edit : (t.clips[0] ? { trackId: t.id, clipId: t.clips[0].id } : S.edit);
        MV.renderAll();
        MV.toast(pretty(item.name) + ' was added to the drum kit');
        return;
      }
      if (!t || t.type !== 'audio') {
        t = MV.newTrack('audio', { name: pretty(item.name).slice(0, 24), color: MV.COLORS[S.P.tracks.length % MV.COLORS.length] });
        const ref = target.trackId || S.trackId;
        const idx = ref ? S.P.tracks.findIndex((x) => x.id === ref) + 1 : S.P.tracks.length;
        S.P.tracks.splice(idx > 0 ? idx : S.P.tracks.length, 0, t);
      }
      const c = await makeAudioClip(t, item, step);
      t.clips.push(c);
      S.trackId = t.id;
      S.sel = new Set([c.id]);
      S.edit = { trackId: t.id, clipId: c.id };
      commit(before);
      if (S.player.G) S.player.G.sync();
      MV.prepareStretches(S.P);
      MV.renderAll();
    } catch (e) {
      console.error(e);
      MV.toast('Could not add the sound');
    }
  };

  // MIDI-filer från biblioteket blir noter i ett klipp
  async function readMidi(item) {
    const bytes = await window.api.readSound(MV.resolvePath(item.path));
    const u8 = ArrayBuffer.isView(bytes) ? bytes : new Uint8Array(bytes);
    return MV.analysis.parseMidi(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength));
  }

  MV.addMidiToSong = async (item, target = {}) => {
    let notes;
    try { notes = await readMidi(item); } catch (e) { MV.toast('Could not read the MIDI file'); return; }
    if (!notes.length) { MV.toast('The MIDI file has no notes'); return; }
    const step = target.step != null ? target.step : Math.floor(S.player.currentStep() / SPB) * SPB;
    let t = target.trackId ? findTrack(target.trackId) : (S.trackId ? findTrack(S.trackId) : null);
    const before = snapshot();
    if (!t || (t.type !== 'synth' && t.type !== 'sampler')) {
      const lo = Math.min(...notes.map((n) => n.p));
      const preset = lo < 48 ? 'Deep Bass' : /pad|chord/i.test(item.name) ? 'Warm Pad' : 'Keys';
      t = MV.newTrack('synth', { preset, name: pretty(item.name).slice(0, 24), color: MV.COLORS[S.P.tracks.length % MV.COLORS.length] });
      const idx = S.trackId ? S.P.tracks.findIndex((x) => x.id === S.trackId) + 1 : S.P.tracks.length;
      S.P.tracks.splice(idx > 0 ? idx : S.P.tracks.length, 0, t);
    }
    const end = Math.max(...notes.map((n) => n.s + n.l));
    const len = Math.max(SPB, Math.ceil(end / SPB) * SPB);
    const c = MV.newClip(t, step, len, { notes: notes.map((n) => ({ p: n.p, s: Math.round(n.s * 4) / 4, l: Math.max(0.25, Math.round(n.l * 4) / 4), v: n.v })), loopLen: len, name: pretty(item.name).slice(0, 30) });
    t.clips.push(c);
    S.trackId = t.id;
    S.sel = new Set([c.id]);
    S.edit = { trackId: t.id, clipId: c.id };
    commit(before);
    if (S.player.G) S.player.G.sync();
    setBtab('editor');
    MV.renderAll();
    MV.toast(`${notes.length} notes from ${pretty(item.name)}`);
  };

  MV.previewMidi = async (item) => {
    const notes = await readMidi(item);
    const G = S.player.ensure(S.P);
    const stepDur = 60 / S.P.bpm / 4;
    const now = G.ctx.currentTime + 0.05;
    const syn = { ...MV.SYNTH_PRESETS.Keys };
    const bus = S.player.previewBus(S.P);
    for (const n of notes) {
      if (n.s > 32) break;
      G.playNote(syn, n.p, (n.v || 0.8) * 0.8, now + n.s * stepDur, Math.min(n.l, 32 - n.s) * stepDur, bus);
    }
  };

  // =====================================================================
  // TIDSLINJE
  // =====================================================================
  // Waveform peaks: the loudest sample of every 256 (both channels), and the loudest of all,
  // so clips can be drawn sharply at any zoom and quiet sounds (stems) still show their shape.
  const peaksCache = new Map();
  const peaksLoading = new Set();
  function peaks(stored) {
    if (!stored) return null;
    if (peaksCache.has(stored)) return peaksCache.get(stored);
    const buf = MV.getBuffer(stored);
    if (!buf) {
      if (!peaksLoading.has(stored)) {
        peaksLoading.add(stored);
        MV.loadBuffer(stored).then(redrawWaves, () => {}).finally(() => peaksLoading.delete(stored));
      }
      return null;
    }
    const B = 256;
    const n = Math.max(1, Math.ceil(buf.length / B));
    const out = new Float32Array(n);
    const chs = [];
    for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++) chs.push(buf.getChannelData(c));
    let top = 0;
    for (let i = 0; i < n; i++) {
      let m = 0;
      const o = i * B, e = Math.min(buf.length, o + B);
      for (const d of chs) for (let j = o; j < e; j += 2) { const v = d[j]; const a = v < 0 ? -v : v; if (a > m) m = a; }
      out[i] = m;
      if (m > top) top = m;
    }
    const res = { p: out, dur: buf.duration, block: B / buf.sampleRate, top };
    peaksCache.set(stored, res);
    return res;
  }
  MV.peaks = peaks;
  // the loudest point between two times (seconds) of a sound
  function peakIn(pk, s0, s1) {
    const n = pk.p.length;
    let b0 = Math.floor(s0 / pk.block), b1 = Math.max(b0, Math.ceil(s1 / pk.block) - 1);
    if (b0 >= n) return -1;
    b1 = Math.min(n - 1, b1);
    let m = 0;
    for (let b = b0; b <= b1; b++) if (pk.p[b] > m) m = pk.p[b];
    return m;
  }
  MV.peakIn = peakIn;
  // display gain: quiet sounds are drawn bigger (up to 8x), silence stays flat
  const showGain = (pk) => (pk.top > 0.002 ? Math.min(8, 0.92 / pk.top) : 1);
  let redrawT = null;
  function redrawWaves() {
    clearTimeout(redrawT);
    redrawT = setTimeout(() => {
      repaintClips();
      if (S.btab === 'editor' && S.edit) {
        const f = findClip(S.edit.clipId);
        if (f && f.t.type === 'audio') renderEditor();
      }
    }, 60);
  }
  MV.redrawWaves = redrawWaves;

  function cssColor(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  // A clip wider than this (zoomed far in on a long clip) gets a picture of only the part around
  // the view, drawn again as you scroll, so it stays sharp instead of being stretched.
  const MAX_CANVAS = 8192;
  function drawClip(canvas, t, c) {
    const ce = canvas.parentElement;
    const w = (ce && ce.classList.contains('clip') ? ce.clientWidth : 0) || canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    let x0 = 0, cw = w;
    if (w * dpr > MAX_CANVAS && ce) {
      const sc = $('#tlScroll');
      const left = parseFloat(ce.style.left) || 0;
      cw = Math.min(w, Math.floor(MAX_CANVAS / dpr));
      const view0 = sc.scrollLeft - left;
      x0 = Math.round(clamp(view0 + sc.clientWidth / 2 - cw / 2, 0, w - cw));
      canvas.style.marginLeft = x0 + 'px';
      canvas.style.width = cw + 'px';
      canvas._win = [x0, x0 + cw];
    } else if (canvas._win) {
      canvas.style.marginLeft = '';
      canvas.style.width = '';
      canvas._win = null;
    }
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(h * dpr);
    const g = canvas.getContext('2d');
    g.scale(canvas.width / cw, canvas.height / h);
    g.translate(-x0, 0);
    const ink = MV.darkTheme() ? 'rgba(255,255,255,0.86)' : 'rgba(0,0,0,0.78)';
    g.fillStyle = ink;
    g.strokeStyle = ink;
    const sw = w / c.length;
    if (t.type === 'drums') {
      const rows = t.kit.length || 1;
      const rh = (h - 6) / rows;
      for (let s = 0; s < c.length; s++) {
        const ps = (((s + c.offset) % c.patLen) + c.patLen) % c.patLen;
        for (let r = 0; r < rows; r++) {
          if (c.pattern[r] && c.pattern[r][ps]) g.fillRect(s * sw + 1, 3 + r * rh, Math.max(1.5, sw - 2), Math.max(1.5, rh - 1.5));
        }
      }
    } else if (t.type === 'synth' || t.type === 'sampler') {
      if (!c.notes.length) return;
      let lo = 127, hi = 0;
      c.notes.forEach((n) => { lo = Math.min(lo, n.p); hi = Math.max(hi, n.p); });
      const span = Math.max(12, hi - lo + 1);
      const mid = (lo + hi) / 2;
      lo = Math.floor(mid - span / 2);
      const nh = Math.max(1.5, (h - 6) / span);
      const L = c.loopLen || c.length;
      for (let rep = -1; rep * L < c.length + c.offset; rep++) {
        for (const n of c.notes) {
          const x = (rep * L + n.s - c.offset) * sw;
          const ww = n.l * sw;
          if (x + ww < 0 || x > w) continue;
          const y = h - 3 - (n.p - lo + 1) * nh;
          g.fillRect(Math.max(0, x), y, Math.max(1.5, ww - 1), Math.max(1.5, nh - 0.5));
        }
      }
      if (L < c.length) {
        g.globalAlpha = 0.35;
        for (let x = L - (c.offset % L); x < c.length; x += L) g.fillRect(x * sw, 0, 1, h);
        g.globalAlpha = 1;
      }
    } else {
      const pk = peaks(c.path);
      if (!pk) {
        g.globalAlpha = 0.6;
        g.font = '600 11px ' + (cssColor('--font') || 'sans-serif');
        g.fillText('Loading…', 6, Math.min(h - 4, 14));
        g.globalAlpha = 1;
        return;
      }
      const stepDur = 60 / S.P.bpm / 4;
      const rate = c.stretch ? S.P.bpm / (c.origBpm || S.P.bpm) : 1;
      const mid = h / 2;
      const amp = (h / 2 - 2) * showGain(pk) * clamp(c.gain == null ? 1 : c.gain, 0.15, 1.6);
      const secPerPx = (c.length / w) * stepDur * rate;
      if (pk.top <= 0.002) {
        g.globalAlpha = 0.5;
        g.fillRect(0, mid - 0.5, w, 1);
        g.font = '600 10.5px ' + (cssColor('--font') || 'sans-serif');
        if (w > 60 && h > 22) g.fillText('silent', 6, Math.min(h - 4, 13));
        g.globalAlpha = 1;
      } else {
        g.beginPath();
        for (let x = x0; x < x0 + cw; x++) {
          let s0 = (((x / w) * c.length) + (c.offset || 0)) * stepDur * rate;
          if (c.loop) s0 %= pk.dur;
          else if (s0 >= pk.dur) break;
          const v = Math.min(h / 2 - 1, Math.max(0.5, peakIn(pk, s0, s0 + secPerPx) * amp));
          g.moveTo(x + 0.5, mid - v);
          g.lineTo(x + 0.5, mid + v);
        }
        g.lineWidth = 1;
        g.stroke();
      }
      // fades: the part of the sound that is faded is shaded
      const fi = Math.min(c.fadeIn || 0, c.length), fo = Math.min(c.fadeOut || 0, c.length);
      if (fi > 0 || fo > 0) {
        const dark = MV.darkTheme();
        g.fillStyle = dark ? 'rgba(0,0,0,0.38)' : 'rgba(255,255,255,0.5)';
        g.strokeStyle = ink;
        g.lineWidth = 1.2;
        if (fi > 0) {
          const xw = fi * sw;
          g.beginPath(); g.moveTo(0, 0); g.lineTo(xw, 0); g.lineTo(0, h); g.closePath(); g.fill();
          g.beginPath(); g.moveTo(0, h); g.lineTo(xw, 0); g.stroke();
        }
        if (fo > 0) {
          const xw = fo * sw;
          g.beginPath(); g.moveTo(w, 0); g.lineTo(w - xw, 0); g.lineTo(w, h); g.closePath(); g.fill();
          g.beginPath(); g.moveTo(w - xw, 0); g.lineTo(w, h); g.stroke();
        }
      }
    }
  }

  // Spårhöjd: i Auto-läge fyller spåren tidslinjens höjd (inom rimliga gränser).
  function currentRowH() {
    if (!S.rowAuto) return S.rowH;
    const sc = $('#tlScroll');
    const avail = (sc ? sc.clientHeight : 500) - 30 - 60;
    const n = Math.max(1, shownTracks().length);
    return Math.round(clamp(avail / n, 44, 150));
  }
  MV.currentRowH = currentRowH;

  // the tracks the timeline shows: folded groups and (if chosen) empty tracks are left out
  function shownTracks() {
    const folded = new Set(S.P.folded || []);
    return S.P.tracks.filter((t) => !(t.group && folded.has(t.group.id)) && !(S.hideEmpty && !t.clips.length && t.id !== S.trackId));
  }
  MV.shownTracks = shownTracks;
  function toggleFold(gid) {
    const f = new Set(S.P.folded || []);
    if (f.has(gid)) f.delete(gid); else f.add(gid);
    S.P.folded = [...f];
    markDirty();
    renderTimeline();
  }
  function groupRow(g, members, folded, rowH) {
    const row = el('div', 'tl-row tl-group' + (folded ? ' folded' : ''));
    row.dataset.gid = g.id;
    const head = el('div', 'tl-head');
    const chev = el('button', 'mini g-fold');
    chev.innerHTML = MV.icon(folded ? 'chevRight' : 'chevDown', 15);
    chev.title = folded ? 'Show the tracks in this group' : 'Fold the group into one row';
    const name = el('div', 'g-name', g.name || 'Group');
    name.title = `${g.name || 'Group'}: ${members.map((m) => m.name).join(', ')}`;
    const count = el('span', 'g-count', `${members.length} tracks`);
    const more = el('button', 'mini');
    more.innerHTML = MV.icon('more', 15);
    more.title = 'More';
    head.append(chev, name, count, more);
    head.addEventListener('click', (e) => { if (e.target.closest('button') && !e.target.closest('.g-fold')) return; toggleFold(g.id); });
    more.addEventListener('click', (e) => { e.stopPropagation(); MV.menu(more, [
      { label: folded ? 'Unfold the group' : 'Fold the group', run: () => toggleFold(g.id) },
      { label: 'Mute all in the group', run: () => { change(() => { members.forEach((m) => { m.mute = true; }); }, false); afterMix(); } },
      { label: 'Unmute all in the group', run: () => { change(() => { members.forEach((m) => { m.mute = false; }); }, false); afterMix(); } },
      '-',
      { label: 'Ungroup', run: () => change(() => { members.forEach((m) => { delete m.group; }); S.P.folded = (S.P.folded || []).filter((x) => x !== g.id); }) },
    ]); });
    const lane = el('div', 'tl-lane g-lane');
    if (folded) {
      // a small picture of what is in the group
      const sw = stepW();
      const n = Math.min(members.length, 6);
      members.slice(0, 6).forEach((m, i) => m.clips.forEach((c) => {
        const b = el('div', 'gclip');
        b.style.left = c.start * sw + 'px';
        b.style.width = Math.max(3, c.length * sw - 1) + 'px';
        b.style.top = 6 + i * Math.max(3, Math.floor((rowH * 0.55 - 6) / n)) + 'px';
        b.style.height = Math.max(2, Math.floor((rowH * 0.55 - 6) / n) - 2) + 'px';
        b.style.background = m.mute ? 'var(--line-2)' : m.color;
        lane.append(b);
      }));
    }
    row.append(head, lane);
    return row;
  }
  function totalBars() {
    // always at least as wide as the view: zoomed far out, the grid still reaches the right edge
    const sc = $('#tlScroll');
    const fill = sc ? Math.ceil((sc.clientWidth - HEAD_W) / Math.max(1, S.barW)) + 1 : 0;
    return Math.max(64, Math.ceil(MV.songEnd(S.P) / SPB) + 16, fill);
  }

  // the ruler: a loop strip on top, the bar numbers below it (click or drag there: move the playhead)
  function buildRuler(bars, sw) {
    const ruler = $('#ruler');
    ruler.innerHTML = '';
    const strip = el('div', 'loop-strip');
    strip.title = 'Loop area: drag here to set it, drag its ends to change it, click it to turn the loop on or off';
    ruler.append(strip);
    const every = S.barW < 12 ? 16 : S.barW < 22 ? 8 : S.barW < 36 ? 4 : S.barW < 56 ? 2 : 1;
    for (let b = 0; b < bars; b++) {
      if (S.barW < 16 && b % 4) continue; // zoomed far out: a tick every 4 bars
      const tick = el('div', 'bar-tick' + (b % 4 === 0 ? ' major' : ''));
      tick.style.left = b * S.barW + 'px';
      ruler.append(tick);
      if (b % every === 0) {
        const n = el('div', 'bar-num' + (b % 4 === 0 ? ' major' : ''), String(b + 1));
        n.style.left = b * S.barW + 'px';
        ruler.append(n);
      }
    }
    const L = S.P.loop;
    if (L.end > L.start) {
      const lr = el('div', 'loop-bar' + (L.on ? ' on' : ''));
      lr.style.left = L.start * sw + 'px';
      lr.style.width = (L.end - L.start) * sw + 'px';
      lr.append(el('i', 'lb-l'), el('i', 'lb-r'));
      strip.append(lr);
    }
    // section markers (Intro, Verse, Drop…): click one to go there, right-click to change or remove it
    for (const m of S.P.markers || []) {
      const mk = el('button', 'arr-mark');
      mk.style.left = m.s * sw + 'px';
      mk.style.setProperty('--mc', MV.MARKER_COLORS[m.k] || 'var(--accent)');
      mk.textContent = m.k;
      mk.title = `${m.k}: bar ${Math.floor(m.s / SPB) + 1}. Click to go there, right-click to change or remove.`;
      mk.addEventListener('pointerdown', (e) => e.stopPropagation());
      mk.addEventListener('click', (e) => { e.stopPropagation(); S.player.seek(m.s); });
      mk.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); markerMenu(m, { x: e.clientX, y: e.clientY }); });
      ruler.append(mk);
    }
    const ph = el('div', 'ph-handle');
    ph.id = 'phHandle';
    ph.title = 'Playhead: drag it, or click anywhere on the ruler (also while playing). Hold Alt to place it between grid lines.';
    ruler.append(ph);

  }

  // ---------- Section markers ----------
  function addMarker(step, kind) {
    MV.change(() => {
      const P = S.P;
      P.markers = (P.markers || []).filter((m) => m.s !== step);
      P.markers.push({ s: step, k: kind });
      P.markers.sort((a, b) => a.s - b.s);
    });
  }
  function markerMenu(m, at) {
    MV.menu(null, [
      { label: 'Change to', header: true },
      ...MV.MARKER_KINDS.filter((k) => k !== m.k).map((k) => ({ label: k, run: () => MV.change(() => { const x = (S.P.markers || []).find((q) => q.s === m.s); if (x) x.k = k; }) })),
      '-',
      { label: 'Remove this marker', icon: 'trash', run: () => MV.change(() => { S.P.markers = (S.P.markers || []).filter((q) => q.s !== m.s); }) },
    ], at);
  }
  MV.addMarker = addMarker;
  // right-click the ruler: put a section marker at the start of that bar
  MV.rulerMenu = (e) => {
    const r = $('#ruler').getBoundingClientRect();
    const step = Math.max(0, Math.floor((e.clientX - r.left) / stepW() / SPB) * SPB);
    const has = (S.P.markers || []).find((m) => m.s === step);
    MV.menu(null, [
      { label: `Section marker at bar ${step / SPB + 1}`, header: true },
      ...MV.MARKER_KINDS.map((k) => ({ label: (has && has.k === k ? '✓ ' : '') + k, run: () => addMarker(step, k) })),
      ...(has ? ['-', { label: 'Remove the marker', icon: 'trash', run: () => MV.change(() => { S.P.markers = S.P.markers.filter((q) => q.s !== step); }) }] : []),
    ], { x: e.clientX, y: e.clientY });
  };

  function renderTimeline() {
    if (!S.P) return; // before the first song has loaded
    const inner = $('#tlInner');
    const bars = totalBars();
    const sw = stepW();
    inner.style.setProperty('--bar-w', S.barW + 'px');
    inner.style.setProperty('--head-w', HEAD_W + 'px');
    const rowH = currentRowH();
    inner.style.setProperty('--row-h', rowH + 'px');
    // zoomed out: only bar lines (every 4th stronger), no beat lines
    inner.classList.toggle('grid-coarse', S.barW < 48);
    inner.classList.toggle('grid-sparse', S.barW < 16);
    inner.style.width = HEAD_W + bars * S.barW + 'px';

    const end = MV.songEnd(S.P);
    const secs = end * (60 / S.P.bpm / 4);
    $('#songLen').textContent = `${Math.ceil(end / SPB)} bars · ${Math.floor(secs / 60)}:${String(Math.round(secs % 60)).padStart(2, '0')}`;
    const psb = $('#phSnapBtn');
    if (psb) psb.innerHTML = MV.icon('magnet', 15) + '<span>' + (MV.PH_SNAP_OPTIONS.find(([k]) => k === S.phSnap) || [0, 'Beat'])[1].replace(' (free)', '') + '</span>';

    buildRuler(bars, sw);

    // Spår. A row whose track has not changed is kept as it is (with 100 tracks, building every
    // row again took most of the time of a full redraw). A track that changes, or comes back from
    // undo as a new object, gets a new row.
    const rows = $('#tlRows');
    // a row the mouse has worked on (a drag, a rename) may differ from what it shows: it is built again
    if (!rows._touchWatch) { rows._touchWatch = true; rows.addEventListener('pointerdown', (e) => { const r = e.target.closest && e.target.closest('.tl-row'); if (r) r._touched = true; }, true); }
    const keep = rowCache;
    rowCache = new WeakMap();
    const glob = [rowH, S.barW, sw, MV.darkTheme() ? 1 : 0, S.mode || ''].join(',');
    rows.textContent = '';
    const folded = new Set(S.P.folded || []);
    let hidden = 0;
    let lastGroup = null;
    for (const t of S.P.tracks) {
      const g = t.group;
      if (g && g.id !== lastGroup) rows.append(groupRow(g, S.P.tracks.filter((x) => x.group && x.group.id === g.id), folded.has(g.id), rowH));
      lastGroup = g ? g.id : null;
      if (g && folded.has(g.id)) continue;
      if (S.hideEmpty && !t.clips.length && t.id !== S.trackId) { hidden++; continue; }
      const sig = glob + '|' + (S.trackId === t.id ? 1 : 0) + '|' + t.clips.filter((c) => S.sel.has(c.id)).map((c) => c.id).join(',') + '|' + JSON.stringify(t);
      const old = keep.get(t);
      let r;
      if (old && old.sig === sig && !t.autoShow && !old.row._touched) r = old.row;
      else {
        r = trackRow(t);
        if (rowH < 66) r.classList.add('compact');
        if (rowH < 46) r.classList.add('slim');
        if (g) r.classList.add('in-group');
      }
      rowCache.set(t, { sig, row: r });
      rows.append(r);
      if (t.autoShow) rows.append(autoRow(t));
    }
    if (hidden) {
      const note = el('div', 'tl-row tl-hidden-note');
      const h = el('div', 'tl-head');
      const b = el('button', 'st-link', `${hidden} empty track${hidden === 1 ? '' : 's'} hidden · Show`);
      b.title = 'Tracks without clips are hidden. View > Hide empty tracks turns this off.';
      b.addEventListener('click', () => { S.hideEmpty = false; if (MV.saveLayout) MV.saveLayout(); renderTimeline(); });
      h.append(b);
      note.append(h, el('div', 'tl-lane'));
      rows.append(note);
    }

    // the last row: add a track, or drop a sound in its lane for a new one
    const empty = el('div', 'tl-row tl-empty');
    empty.dataset.empty = '1';
    const eh = el('div', 'tl-head');
    const add = el('button', 'add-track-row');
    add.innerHTML = MV.icon('plus', 16) + '<span>Add track</span>';
    add.title = 'Add a drum track, sampler, audio track or synth';
    add.addEventListener('click', (e) => { e.stopPropagation(); MV.addTrackMenu(add); });
    eh.append(add);
    const el2 = el('div', 'tl-lane');
    el2.dataset.empty = '1';
    el2.append(el('span', 'tl-empty-hint', 'or drop a sound from the library here'));
    empty.append(eh, el2);
    rows.append(empty);
    // 1.15: the grid goes on to the bottom of the window, also where there are no tracks; a sound
    // dropped anywhere there makes a new track. A song with no clips yet shows the ways to start on it.
    const fill = el('div', 'tl-row tl-fill');
    fill.dataset.empty = '1';
    const fl = el('div', 'tl-lane');
    fl.dataset.empty = '1';
    // during a lesson the coach is the only guide: no other ways to start compete with it
    if (!S.P.tracks.some((t) => t.clips.length) && !(MV.tutorial && MV.tutorial.running())) fl.append(welcomeCard());
    fill.append(el('div', 'tl-head tl-fill-head'), fl);
    rows.append(fill);


    // clips are painted when they come into view (a long song no longer paints every clip at once)
    const io = clipObserver();
    io.disconnect();
    rows.querySelectorAll('.clip canvas').forEach((cv) => { cv._dirty = true; io.observe(cv); });
    // the clips in view are painted before the screen updates, so nothing flickers
    requestAnimationFrame(() => {
      const sc = $('#tlScroll');
      const x0 = sc.scrollLeft - 900, x1 = sc.scrollLeft + sc.clientWidth + 900;
      rows.querySelectorAll('.clip').forEach((ce) => {
        const cv = ce.querySelector('canvas');
        const l = parseFloat(ce.style.left) || 0, w = parseFloat(ce.style.width) || 0;
        if (cv && cv._dirty && l + w > x0 && l < x1) paintClip(cv);
      });
    });
    // the playhead needs the size of the scroll area; reading it right after the rows changed forced
    // the whole page to be laid out at once (40 ms with 100 tracks), so it waits for the next frame
    // (the overview strip too)
    if (!phPending) { phPending = true; requestAnimationFrame(() => { phPending = false; updatePlayhead(S.player.audibleStep()); MV.drawOverview(); }); }
    requestAnimationFrame(updateMoreHint);
    updateSelBar();
  }
  MV.renderTimeline = renderTimeline;
  let rowCache = new WeakMap();
  let phPending = false;
  // a change the row cannot see in the track itself (a loaded sound, a new picture): build all rows again
  MV.forgetRows = () => { rowCache = new WeakMap(); };

  let clipIO = null;
  function clipObserver() {
    if (!clipIO) {
      clipIO = new IntersectionObserver((ents) => {
        for (const e of ents) {
          const cv = e.target;
          cv._vis = e.isIntersecting;
          if (cv._vis && cv._dirty) paintClip(cv);
        }
      }, { root: $('#tlScroll'), rootMargin: '200px 900px 200px 900px' });
    }
    return clipIO;
  }
  function paintClip(cv) {
    cv._dirty = false;
    const f = findClip(cv.dataset.cid);
    if (f) drawClip(cv, f.t, f.c);
  }
  // every clip needs a new picture: the ones in view now, the others when they scroll into view
  function repaintClips() {
    document.querySelectorAll('#tlRows .clip canvas').forEach((cv) => { cv._dirty = true; if (cv._vis) paintClip(cv); });
  }
  MV.repaintClips = repaintClips;

  // Zoom without building the timeline again: clips, ruler and grid move to the new scale at once,
  // and the clip pictures are drawn again when the zooming stops (until then they stretch)
  let rescaleT = null;
  function rescaleTimeline() {
    if (!S.P) return;
    const inner = $('#tlInner');
    const sw = stepW();
    const bars = totalBars();
    inner.style.setProperty('--bar-w', S.barW + 'px');
    inner.classList.toggle('grid-coarse', S.barW < 48);
    inner.classList.toggle('grid-sparse', S.barW < 16);
    inner.style.width = HEAD_W + bars * S.barW + 'px';
    buildRuler(bars, sw);
    for (const ce of document.querySelectorAll('#tlRows .clip')) {
      const f = findClip(ce.dataset.cid);
      if (!f) continue;
      const c = f.c;
      ce.style.left = c.start * sw + 'px';
      ce.style.width = Math.max(4, c.length * sw - 1) + 'px';
      ce.classList.toggle('narrow', c.length * sw < 34);
      const fl = ce.querySelector('.fdl'), fr = ce.querySelector('.fdr');
      if (fl) fl.style.left = (Math.min(c.fadeIn || 0, c.length) * sw) + 'px';
      if (fr) fr.style.right = (Math.min(c.fadeOut || 0, c.length) * sw) + 'px';
    }
    MV.redrawAutoLanes();
    updatePlayhead(S.player.audibleStep());
    clearTimeout(rescaleT);
    rescaleT = setTimeout(repaintClips, 90);
  }
  MV.rescaleTimeline = rescaleTimeline;

  // "3 more tracks below": shown when tracks are out of view under the timeline; click to see them all
  let moreBtn = null;
  function updateMoreHint() {
    const sc = $('#tlScroll');
    if (!moreBtn) {
      moreBtn = el('button', 'tl-more');
      moreBtn.title = 'Some tracks are below. Click to make every track fit (G), or scroll down.';
      moreBtn.addEventListener('click', () => MV.fitTracks());
      document.body.append(moreBtn);
    }
    const r = sc.getBoundingClientRect();
    let below = 0;
    if (sc.offsetParent && r.height > 60 && !(MV.startOpen && MV.startOpen())) {
      const bottom = sc.scrollTop + sc.clientHeight - 14;
      for (const row of sc.querySelectorAll('#tlRows .tl-row[data-tid]')) if (row.offsetTop + row.offsetHeight / 2 > bottom) below++;
    }
    moreBtn.hidden = !below;
    if (below) {
      moreBtn.innerHTML = MV.icon('chevDown', 14) + `<span>${below} more track${below === 1 ? '' : 's'} below</span>`;
      moreBtn.style.left = (r.right - 24) + 'px';
      moreBtn.style.top = (r.bottom - 46) + 'px';
    }
  }
  MV.updateMoreHint = updateMoreHint;

  function welcomeCard() {
    const w = el('div', 'tl-welcome');
    const sc = $('#tlScroll');
    w.style.width = Math.max(320, (sc ? sc.clientWidth : 800) - (HEAD_W || 0) - 2) + 'px';
    const card = el('div', 'tlw-card');
    card.append(el('b', null, S.P.tracks.length ? 'No clips yet' : 'Your song is empty'), el('span', 'tlw-sub', 'Three ways to start:'));
    const ways = el('div', 'tlw-ways');
    const way = (icon, title, text, run) => {
      const b = el('button', 'tlw-way');
      b.innerHTML = MV.icon(icon, 20);
      const tx = el('span', 'tlw-tx');
      tx.append(el('b', null, title), el('span', null, text));
      b.append(tx);
      b.addEventListener('click', run);
      return b;
    };
    ways.append(
      way('drums', 'Make a beat', 'A drum track with a clip to click in', () => { MV.addTrack('drums', { color: '#f08a6c' }); MV.showEditor(); }),
      way('synth', 'Play an instrument', 'A Keys synth with an empty clip for notes', () => { MV.addTrack('synth', { preset: 'Keys', color: MV.COLORS[1 % MV.COLORS.length] }); MV.showEditor(); }),
      way('library', 'Use a sound', 'Drag a loop from the library onto the timeline', () => { MV.setPanel('left', true); const q = $('#libSearch'); if (q) q.focus(); }),
    );
    card.append(ways);
    const foot = el('span', 'tlw-foot');
    foot.append('Or press ', el('span', 'kbd', 'Ctrl'), ' ', el('span', 'kbd', 'K'), ' and type what you want to do.');
    card.append(foot);
    w.append(card);
    return w;
  }

  function trackRow(t) {
    const row = el('div', 'tl-row');
    row.dataset.tid = t.id;
    row.style.setProperty('--tc', t.color);
    const head = el('div', 'tl-head' + (S.trackId === t.id ? ' sel' : ''));
    const ico = el('div', 'tl-ico');
    setIco(ico, MV.trackImg(t), typeIcon(t), 18);
    const name = el('div', 'tl-name', /_|\d\s*bpm|\d\s*bp?$|\bbars?\b/i.test(t.name) ? MV.prettyName(t.name) : t.name);
    name.title = t.name + ' (double-click to rename)';
    const btns = el('div', 'tl-btns');
    const m = el('button', 'ms m' + (t.mute ? ' on' : ''), 'M');
    m.title = 'Mute';
    m.setAttribute('aria-label', 'Mute ' + t.name);
    m.setAttribute('aria-pressed', String(!!t.mute));
    const s = el('button', 'ms s' + (t.solo ? ' on' : ''), 'S');
    s.title = 'Solo';
    s.setAttribute('aria-label', 'Solo ' + t.name);
    s.setAttribute('aria-pressed', String(!!t.solo));
    const more = el('button', 'mini');
    more.innerHTML = MV.icon('more', 15);
    more.title = 'More';
    more.setAttribute('aria-label', 'More for ' + t.name);
    more.setAttribute('aria-haspopup', 'menu');
    const vol = el('input', 'tl-vol');
    vol.type = 'range'; vol.min = 0; vol.max = 120; vol.value = Math.round(t.vol * 100);
    const dbTxt = (v) => (v <= 0.001 ? '−∞' : (20 * Math.log10(v)).toFixed(1).replace('-', '−')) + ' dB';
    vol.title = 'Volume ' + dbTxt(t.vol);
    vol.setAttribute('aria-label', 'Volume ' + t.name);
    vol.setAttribute('aria-valuetext', dbTxt(t.vol));
    // the exact value beside the slider (shown in the Professional work mode)
    const db = el('span', 'tl-db num', dbTxt(t.vol));
    vol.addEventListener('input', () => { const v = Number(vol.value) / 100; db.textContent = dbTxt(v); vol.setAttribute('aria-valuetext', dbTxt(v)); vol.title = 'Volume ' + dbTxt(v); });
    const au = el('button', 'ms a' + (t.autoShow ? ' on' : '') + (t.auto ? ' has' : ''));
    au.innerHTML = MV.icon('automation', 15);
    au.title = t.autoShow ? 'Hide the automation lane' : 'Automation: change volume, pan, filter, reverb or echo over time' + (t.auto ? ' (this track has some)' : '');
    au.setAttribute('aria-pressed', t.autoShow ? 'true' : 'false');
    au.setAttribute('aria-label', 'Automation lane for ' + t.name);
    au.addEventListener('click', () => toggleAuto(t));
    btns.append(m, s, vol, db);
    // the name line holds the ⋯ menu, so the volume slider gets the whole second line
    const top = el('div', 'tl-top');
    top.append(name, au, more);
    head.append(ico, top, btns);

    // drag a track's head up or down to move the track
    head.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button, input')) return;
      const y0 = e.clientY;
      let line = null, target = null;
      const rowsBox = $('#tlRows');
      const mv = (ev) => {
        if (!line && Math.abs(ev.clientY - y0) < 6) return;
        if (!line) { line = el('div', 'tl-drop-line'); document.body.append(line); document.body.classList.add('track-dragging'); row.classList.add('dragging'); }
        const rows = [...rowsBox.querySelectorAll('.tl-row[data-tid]')];
        let at = rows.length;
        for (let i = 0; i < rows.length; i++) { const q = rows[i].getBoundingClientRect(); if (ev.clientY < q.top + q.height / 2) { at = i; break; } }
        target = at;
        const ref = rows[Math.min(at, rows.length - 1)].getBoundingClientRect();
        const y = at < rows.length ? ref.top : ref.bottom;
        const hb = head.getBoundingClientRect();
        Object.assign(line.style, { left: hb.left + 'px', top: y - 1 + 'px', width: rowsBox.getBoundingClientRect().width + 'px' });
        // near the top or bottom the timeline scrolls
        const sc = $('#tlScroll').getBoundingClientRect();
        if (ev.clientY > sc.bottom - 24) $('#tlScroll').scrollTop += 12; else if (ev.clientY < sc.top + 40) $('#tlScroll').scrollTop -= 12;
      };
      const up = () => {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        if (!line) return;
        line.remove();
        document.body.classList.remove('track-dragging');
        row.classList.remove('dragging');
        head.__dragged = performance.now();
        const shown = [...rowsBox.querySelectorAll('.tl-row[data-tid]')].map((r) => r.dataset.tid);
        const from = shown.indexOf(t.id);
        if (target == null || target === from || target === from + 1) return;
        const beforeId = shown[target];
        change(() => {
          const list = S.P.tracks;
          list.splice(list.indexOf(t), 1);
          const bi = beforeId ? list.findIndex((x) => x.id === beforeId) : list.length;
          list.splice(bi < 0 ? list.length : bi, 0, t);
          // groups stay together: a track takes the group of the tracks it lands between
          const i = list.indexOf(t);
          const a = list[i - 1], b = list[i + 1];
          const ga = a && a.group && a.group.id, gb = b && b.group && b.group.id;
          if (ga && ga === gb) t.group = a.group;
          else if (t.group && t.group.id !== ga && t.group.id !== gb) delete t.group;
          S.trackId = t.id;
        });
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
    });
    head.addEventListener('click', (e) => {
      if (e.target.closest('button, input')) return;
      if (head.__dragged && performance.now() - head.__dragged < 300) return;
      S.trackId = t.id;
      S.rtab = 'track';
      renderTimelineHeadsOnly();
      renderInspector();
      renderMixer();
    });
    name.addEventListener('dblclick', () => renameTrack(t, name));
    m.addEventListener('click', () => change(() => { t.mute = !t.mute; }, false) || afterMix());
    s.addEventListener('click', () => change(() => { t.solo = !t.solo; }, false) || afterMix());
    more.addEventListener('click', () => trackMenu(t, more));
    head.addEventListener('contextmenu', (e) => { e.preventDefault(); trackMenu(t, null, { x: e.clientX, y: e.clientY }); });
    vol.dataset.reset = '100';
    bindRange(vol, (v) => { t.vol = v / 100; liveMix(); }, 'timeline');

    const lane = el('div', 'tl-lane');
    lane.dataset.tid = t.id;
    const sw = stepW();
    for (const c of t.clips) {
      const ce = el('div', 'clip' + (S.sel.has(c.id) ? ' sel' : '') + (c.length * sw < 34 ? ' narrow' : ''));
      ce.dataset.cid = c.id;
      ce.style.left = c.start * sw + 'px';
      ce.style.width = Math.max(4, c.length * sw - 1) + 'px';
      const label = c.name || (t.type === 'audio' ? 'Audio' : t.name);
      ce.append(el('div', 'ch', label));
      const cv = el('canvas');
      cv.dataset.cid = c.id;
      const rzr = el('div', 'rz'), rzl = el('div', 'rz rzl');
      rzr.title = 'Drag to make the clip longer or shorter';
      rzl.title = t.type === 'audio' ? 'Drag to trim the start' : 'Drag to move the start';
      ce.append(cv, rzr, rzl);
      if (t.type === 'audio') {
        const fl = el('div', 'fd fdl'), fr = el('div', 'fd fdr');
        fl.title = 'Drag to fade in';
        fr.title = 'Drag to fade out';
        fl.style.left = (Math.min(c.fadeIn || 0, c.length) * sw) + 'px';
        fr.style.right = (Math.min(c.fadeOut || 0, c.length) * sw) + 'px';
        ce.append(fl, fr);
      }
      ce.title = `${label} · bar ${MV.fmtPos(c.start)} · ${(c.length / SPB).toFixed(2).replace(/\.00$/, '')} bars`;
      lane.append(ce);
    }
    row.append(head, lane);
    return row;
  }

  // Visar instrumentets bild om den finns, annars en ikon
  function setIco(box, img, icon, size) {
    box.innerHTML = '';
    if (img) {
      const im = el('img');
      im.src = img;
      im.alt = '';
      im.draggable = false;
      box.append(im);
      box.classList.add('has-img');
    } else {
      box.innerHTML = MV.icon(icon, size);
      box.classList.remove('has-img');
    }
  }
  MV.setIco = setIco;

  // the selection changed, nothing else: only the marks are updated (no rebuilding)
  // clips selected (or copied): Copy, Cut, Paste, Duplicate and Delete appear in the toolbar, next
  // to the tools, so they never cover the music
  let selWired = false;
  function updateSelBar() {
    const g = document.querySelector('.tl-toolbar [data-group="selection"]');
    if (!g) return;
    if (!selWired) {
      selWired = true;
      $('#selCopy').addEventListener('click', () => MV.copySelection(false, 'clips'));
      $('#selCut').addEventListener('click', () => MV.copySelection(true, 'clips'));
      $('#selPaste').addEventListener('click', () => MV.pasteSelection());
      $('#selDup').addEventListener('click', () => MV.duplicateSelectedClips());
      $('#selDel').addEventListener('click', () => MV.deleteSelectedClips());
      $('#selNone').addEventListener('click', () => { S.sel.clear(); MV.renderAll(); });
    }
    const n = S.sel ? [...S.sel].filter((id) => findClip(id)).length : 0;
    const paste = MV.hasClipBoard('clips');
    const show = n > 0 || paste;
    const changed = g.hidden === show;
    g.hidden = !show;
    $('#selCount').textContent = n ? (n === 1 ? '1 clip' : n + ' clips') : 'Copied';
    for (const id of ['selCopy', 'selCut', 'selDup', 'selDel', 'selNone']) $('#' + id).disabled = !n;
    $('#selPaste').disabled = !paste;
    if (changed && MV.fitBars) MV.fitBars();
  }
  MV.updateSelBar = updateSelBar;
  function syncSelection() {
    updateSelBar();
    document.querySelectorAll('#tlRows .clip').forEach((ce) => ce.classList.toggle('sel', S.sel.has(ce.dataset.cid)));
    document.querySelectorAll('#tlRows .tl-row[data-tid]').forEach((r) => { const h = r.querySelector('.tl-head'); if (h) h.classList.toggle('sel', r.dataset.tid === S.trackId); });
  }
  MV.syncSelection = syncSelection;

  function renderTimelineHeadsOnly() {
    document.querySelectorAll('.tl-row[data-tid]').forEach((r) => {
      r.querySelector('.tl-head').classList.toggle('sel', r.dataset.tid === S.trackId);
    });
  }

  // mute, solo, level, pan, sends, routing: the open note or drum editor shows none of it, so it is
  // left alone (with a big song that was the slowest part of a click on M)
  function afterMix() {
    if (!S.P) return;
    if (S.player.G) S.player.G.applyMix();
    renderTop();
    renderTimeline();
    renderMixer();
    if (MV.renderSampler && S.view === 'sampler') MV.renderSampler();
    if (MV.renderSaveState) MV.renderSaveState();
    renderInspector();
    updateTitle();
  }
  function liveMix() {
    if (S.player.G) S.player.G.applyMix();
  }

  function renameTrack(t, nameEl) {
    const inp = el('input');
    inp.type = 'text';
    inp.value = t.name;
    nameEl.textContent = '';
    nameEl.append(inp);
    inp.focus();
    inp.select();
    const done = (ok) => {
      if (ok && inp.value.trim()) change(() => { t.name = inp.value.trim().slice(0, 40); });
      else renderTimeline();
    };
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') done(true);
      if (e.key === 'Escape') done(false);
      e.stopPropagation();
    });
    inp.addEventListener('blur', () => done(true), { once: true });
  }

  function trackMenu(t, anchor, pos) {
    const idx = S.P.tracks.indexOf(t);
    MV.menu(anchor, [
      { label: 'Rename', run: () => { const n = document.querySelector(`.tl-row[data-tid="${t.id}"] .tl-name`); if (n) renameTrack(t, n); } },
      { label: 'Duplicate track', run: () => change(() => {
        const copy = JSON.parse(JSON.stringify(t));
        copy.id = MV.uid();
        copy.name = t.name + ' 2';
        copy.clips.forEach((c) => { c.id = MV.uid(); });
        if (copy.kit) copy.kit.forEach((k) => { k.id = MV.uid(); });
        S.P.tracks.splice(idx + 1, 0, copy);
        if (S.player.G) S.player.G.sync();
      }) },
      { label: 'Move up', run: () => idx > 0 && change(() => { S.P.tracks.splice(idx, 1); S.P.tracks.splice(idx - 1, 0, t); }) },
      { label: 'Move down', run: () => idx < S.P.tracks.length - 1 && change(() => { S.P.tracks.splice(idx, 1); S.P.tracks.splice(idx + 1, 0, t); }) },
      ...(t.group ? [{ label: 'Remove from the group', run: () => change(() => { delete t.group; }) }]
        : idx > 0 ? [{ label: 'Group with the track above', run: () => change(() => { const up = S.P.tracks[idx - 1]; up.group = up.group || { id: MV.uid(), name: up.name }; t.group = up.group; }) }] : []),
      '-',
      { label: t.autoShow ? 'Hide automation' : 'Show automation', icon: 'automation', run: () => toggleAuto(t) },
      ...(t.auto ? [{ label: 'Clear all automation', run: () => change(() => { delete t.auto; }) }] : []),
      '-',
      { label: 'Delete track', danger: true, run: () => deleteTrack(t) },
    ], pos);
  }

  // ---------- Automation lanes ----------
  // One lane under a track shows how one setting (volume, pan, filter, reverb or echo) changes over
  // the song. Click to add a point, drag to move it, double-click or right-click to remove it.
  const AUTO_ORDER = ['vol', 'pan', 'filter', 'reverb', 'delay'];
  const AUTO_H = 58;
  let autoDown = { t: 0 }; // the last press on a point (for double-clicks across redraws)
  function toggleAuto(t, k) {
    t.autoShow = k || (t.autoShow ? null : (t.autoLast || (t.auto && AUTO_ORDER.find((x) => MV.isAutomated(t, x))) || 'vol'));
    if (t.autoShow) t.autoLast = t.autoShow; else delete t.autoShow;
    markDirty();
    renderTimeline();
  }
  MV.toggleAuto = toggleAuto;
  // the value a lane shows when it has no points: the track's own setting
  const autoBase = (t, k) => (k === 'pan' ? t.pan || 0 : k === 'reverb' ? t.reverb || 0 : k === 'delay' ? t.delay || 0 : MV.AUTO_PARAMS[k].def);
  function autoRow(t) {
    const k = t.autoShow;
    const P = MV.AUTO_PARAMS[k];
    const row = el('div', 'tl-row auto-row');
    row.dataset.autoTid = t.id;
    row.style.setProperty('--tc', t.color);
    row.style.height = AUTO_H + 'px';
    const head = el('div', 'tl-head auto-head');
    const pick = el('button', 'auto-pick');
    pick.innerHTML = MV.icon('automation', 14) + `<span>${P.label}</span>` + MV.icon('chevDown', 12);
    pick.title = 'Choose what this lane changes';
    pick.addEventListener('click', () => MV.menu(pick, AUTO_ORDER.map((x) => ({
      label: (x === k ? '✓ ' : '  ') + MV.AUTO_PARAMS[x].label + (MV.isAutomated(t, x) ? '  •' : ''),
      title: MV.AUTO_PARAMS[x].tip,
      run: () => toggleAuto(t, x),
    }))));
    const val = el('span', 'auto-val');
    const clear = el('button', 'mini');
    clear.innerHTML = MV.icon('trash', 14);
    clear.title = 'Remove every point in this lane';
    clear.disabled = !MV.isAutomated(t, k);
    clear.addEventListener('click', () => change(() => { delete t.auto[k]; if (!Object.keys(t.auto).length) delete t.auto; }));
    const close = el('button', 'mini');
    close.innerHTML = MV.icon('x', 14);
    close.title = 'Hide the lane (the automation keeps working)';
    close.addEventListener('click', () => toggleAuto(t));
    const line2 = el('div', 'auto-tools');
    line2.append(val, clear, close);
    head.append(pick, line2);
    const lane = el('div', 'auto-lane');
    row.append(head, lane);
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.classList.add('auto-svg');
    lane.append(svg);
    const pad = 7;
    const norm = (v) => (v - P.min) / (P.max - P.min);
    const yOf = (v) => pad + (1 - norm(v)) * (AUTO_H - 1 - 2 * pad);
    const vOf = (y) => clamp(P.min + (1 - (y - pad) / (AUTO_H - 1 - 2 * pad)) * (P.max - P.min), P.min, P.max);
    let selIdx = -1;
    const pts = () => (t.auto && t.auto[k]) || [];
    const draw = () => {
      const sw = stepW();
      const W = totalBars() * S.barW;
      svg.setAttribute('width', W);
      svg.setAttribute('height', AUTO_H - 1);
      const p = pts();
      let html = '';
      // after the last clip the song is over: points there change nothing you hear (the export
      // stops with the music and lets reverb and echo ring out), so that part is shaded
      const endX = MV.songEnd(S.P) * sw;
      if (endX > 0 && endX < W) html += `<rect class="auto-after" x="${endX}" y="0" width="${W - endX}" height="${AUTO_H}"/><text class="auto-after-t" x="${endX + 8}" y="${AUTO_H - 8}">Song ends here: nothing plays after this</text>`;
      // guides: 0 dB for volume, the middle for pan
      if (k === 'vol' || k === 'pan') html += `<line class="auto-guide" x1="0" x2="${W}" y1="${yOf(k === 'vol' ? 1 : 0)}" y2="${yOf(k === 'vol' ? 1 : 0)}"/>`;
      if (!p.length) {
        const y = yOf(autoBase(t, k));
        html += `<line class="auto-line empty" x1="0" x2="${W}" y1="${y}" y2="${y}"/>`;
      } else {
        const xy = p.map((q) => [q.s * sw, yOf(q.v)]);
        let d = `M0 ${xy[0][1]} `;
        if (MV.isSmooth(t, k)) {
          // a smooth lane: the curve drawn the way it sounds, a few pixels at a time
          for (let i = 0; i < p.length; i++) {
            if (i) { const x0 = xy[i - 1][0], x1 = xy[i][0]; for (let x = x0 + 3; x < x1; x += 3) d += `L${x.toFixed(1)} ${yOf(MV.autoValue(p, x / sw, true)).toFixed(1)} `; }
            d += `L${xy[i][0].toFixed(1)} ${xy[i][1].toFixed(1)} `;
          }
        } else d += xy.map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
        d += ` L${W} ${xy[xy.length - 1][1]}`;
        html += `<path class="auto-fill" d="${d} L${W} ${AUTO_H} L0 ${AUTO_H} Z"/><path class="auto-line" d="${d}"/>`;
        html += xy.map(([x, y], i) => `<circle class="auto-pt${i === selIdx ? ' sel' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${i === selIdx ? 6 : 5}"/>`).join('');
      }
      svg.innerHTML = html;
      const here = MV.autoValue(p, S.player.currentStep(), MV.isSmooth(t, k));
      val.textContent = P.fmt(here == null ? autoBase(t, k) : here);
      val.title = p.length ? 'The value at the playhead' : 'No points yet: the track uses its own setting';
      lane.classList.toggle('empty', !p.length);
    };
    lane.__draw = draw;
    draw();
    if (!pts().length) {
      const hint = el('div', 'auto-hint', 'Click to add a point · drag to move it · double-click it to type a value · right-click it to remove it');
      lane.append(hint);
    }
    const local = (e) => { const r = lane.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const hitPoint = (x, y) => {
      const sw = stepW();
      let best = -1, bd = 12; // a generous grip around each point
      pts().forEach((q, i) => { const d = Math.hypot(q.s * sw - x, yOf(q.v) - y); if (d < bd) { bd = d; best = i; } });
      return best;
    };
    const stepOf = (x, free) => { const raw = Math.max(0, x / stepW()); return free ? Math.round(raw * 4) / 4 : Math.round(raw / (S.snap || 1)) * (S.snap || 1); };
    const removeAt = (i) => change(() => { t.auto[k].splice(i, 1); if (!t.auto[k].length) delete t.auto[k]; if (!Object.keys(t.auto).length) delete t.auto; selIdx = -1; });
    lane.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const { x, y } = local(e);
      const before = snapshot();
      let i = hitPoint(x, y);
      const now = performance.now();
      const same = autoDown.tid === t.id && autoDown.k === k && autoDown.i === i;
      if (i >= 0 && same && now - autoDown.t < 400) { autoDown = { t: 0 }; typeValue(i); return; }
      S.workArea = 'auto';
      if (i < 0) {
        // a new point on the line where you clicked
        t.auto = t.auto || {};
        const list = t.auto[k] = t.auto[k] || [];
        const st = stepOf(x, e.altKey);
        const at = list.findIndex((q) => q.s === st);
        if (at >= 0) { list[at].v = vOf(y); i = at; }
        else { list.push({ s: st, v: vOf(y) }); list.sort((a, b) => a.s - b.s); i = list.findIndex((q) => q.s === st); }
        const hint = lane.querySelector('.auto-hint');
        if (hint) hint.remove();
      }
      autoDown = { t: now, i, tid: t.id, k };
      selIdx = i;
      S.autoSel = { remove: () => { const j = selIdx; if (j >= 0 && pts()[j]) removeAt(j); } };
      draw();
      lane.setPointerCapture(e.pointerId);
      const list = t.auto[k];
      const q = list[i];
      const x0 = e.clientX, y0 = e.clientY;
      let moved = false;
      const mv = (ev) => {
        if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return;
        moved = true;
        const p = local(ev);
        const lo = i > 0 ? list[i - 1].s : 0, hi = i < list.length - 1 ? list[i + 1].s : Infinity;
        q.s = clamp(stepOf(p.x, ev.altKey), lo, hi);
        q.v = vOf(p.y);
        draw();
        val.textContent = P.fmt(q.v);
        showTip(i);
      };
      const up = () => {
        lane.removeEventListener('pointermove', mv);
        lane.removeEventListener('pointerup', up);
        lane.removeEventListener('pointercancel', up);
        tip.hidden = true;
        // nothing changed (a click on a point): no rebuilding, so a second click still counts
        if (commit(before)) MV.renderAll(); else draw();
      };
      lane.addEventListener('pointermove', mv);
      lane.addEventListener('pointerup', up);
      lane.addEventListener('pointercancel', up);
    });
    lane.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const { x, y } = local(e);
      const i = hitPoint(x, y);
      if (i >= 0) {
        MV.menu(null, [
          { header: true, label: `${P.label} ${P.fmt(pts()[i].v)} · ${MV.fmtPos(pts()[i].s)}` },
          { label: 'Type a value…', run: () => typeValue(i) },
          { label: 'Remove this point', kbd: 'Del', danger: true, run: () => removeAt(i) },
        ], { x: e.clientX, y: e.clientY });
        return;
      }
      MV.menu(null, [
        { label: (MV.isSmooth(t, k) ? '✓ ' : '\u2003 ') + 'Smooth curves', title: 'Glide between the points in a soft S-shape instead of a straight line', run: () => change(() => { t.autoSmooth = Object.assign({}, t.autoSmooth, { [k]: !MV.isSmooth(t, k) }); if (!t.autoSmooth[k]) delete t.autoSmooth[k]; if (!Object.keys(t.autoSmooth).length) delete t.autoSmooth; }) },
        { label: 'Remove every point', disabled: !pts().length, run: () => change(() => { delete t.auto[k]; if (!Object.keys(t.auto).length) delete t.auto; }) },
        { label: 'Hide the lane', run: () => toggleAuto(t) },
      ], { x: e.clientX, y: e.clientY });
    });
    lane.addEventListener('pointermove', (e) => {
      if (e.buttons) return;
      const { x, y } = local(e);
      const i = hitPoint(x, y);
      lane.classList.toggle('on-point', i >= 0);
      if (i >= 0) showTip(i); else tip.hidden = true;
    });
    lane.addEventListener('pointerleave', () => { tip.hidden = true; });
    // the value of a point, next to it: while you drag it and when the mouse is on it
    const tip = el('div', 'auto-tip');
    tip.hidden = true;
    lane.append(tip);
    function showTip(i) {
      const q = pts()[i];
      if (!q) return;
      tip.textContent = `${P.fmt(q.v)} · ${MV.fmtPos(q.s)}`;
      tip.hidden = false;
      const x = q.s * stepW(), y = yOf(q.v);
      tip.style.left = x + 'px';
      tip.style.top = (y < AUTO_H / 2 ? y + 10 : y - 30) + 'px';
    }
    // type the value of a point (dB for volume, -100..100 for pan, Hz for the filter, % otherwise)
    function typeValue(i) {
      const q = pts()[i];
      if (!q) return;
      const inp = el('input', 'auto-input');
      const unit = k === 'vol' ? 'dB' : k === 'pan' ? 'L−100…R100' : k === 'filter' ? 'Hz' : '%';
      const shown = k === 'vol' ? (q.v <= 0.001 ? '-60' : (20 * Math.log10(q.v)).toFixed(1)) : k === 'pan' ? String(Math.round(q.v * 100)) : k === 'filter' ? String(Math.round(Math.min(22000, 40 * Math.pow(2, q.v * 9.1)))) : String(Math.round(q.v * 100));
      inp.value = shown;
      inp.title = `${P.label} in ${unit}. Enter to set, Esc to cancel.`;
      inp.style.left = q.s * stepW() + 'px';
      inp.style.top = Math.max(2, Math.min(AUTO_H - 26, yOf(q.v) - 12)) + 'px';
      lane.append(inp);
      inp.focus();
      inp.select();
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        inp.remove();
        if (!ok) return;
        const n = parseFloat(String(inp.value).replace(',', '.').replace(/[^0-9.+-]/g, ''));
        if (!Number.isFinite(n)) return;
        const v = k === 'vol' ? (n <= -59.9 ? 0 : Math.pow(10, n / 20)) : k === 'pan' ? n / 100 : k === 'filter' ? Math.log2(Math.max(40, n) / 40) / 9.1 : n / 100;
        change(() => { const r = pts()[i]; if (r) r.v = clamp(v, P.min, P.max); });
      };
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
      inp.addEventListener('blur', () => finish(true));
      inp.addEventListener('pointerdown', (e) => e.stopPropagation());
    }
    return row;
  }
  MV.redrawAutoLanes = () => document.querySelectorAll('#tlRows .auto-lane').forEach((l) => l.__draw && l.__draw());

  function deleteTrack(t) {
    change(() => {
      S.P.tracks = S.P.tracks.filter((x) => x !== t);
      if (S.edit && S.edit.trackId === t.id) S.edit = null;
      if (S.trackId === t.id) S.trackId = S.P.tracks[0] ? S.P.tracks[0].id : null;
      t.clips.forEach((c) => S.sel.delete(c.id));
      if (S.player.G) S.player.G.sync();
    });
    MV.toast('Track deleted. Ctrl+Z undoes it.');
  }
  MV.deleteTrack = deleteTrack;

  // Klippoperationer
  function cloneClip(c) {
    const n = JSON.parse(JSON.stringify(c));
    n.id = MV.uid();
    return n;
  }

  // ---------- Copy, cut, paste and select all ----------
  // Notes when notes are selected in the piano roll, otherwise clips. Paste goes to the playhead.
  let clipBoard = null;
  // Which part you are working in decides what Ctrl+A, C, X, V and Delete act on: the piano roll
  // (notes) only after you last clicked in it, otherwise the timeline (clips)
  S.workArea = 'timeline';
  document.addEventListener('pointerdown', (e) => {
    if (!(e.target instanceof Element)) return;
    if (e.target.closest('#btab-editor')) S.workArea = 'editor';
    else if (e.target.closest('#tlScroll, .tl-toolbar, .sel-bar, .overview-wrap')) S.workArea = 'timeline';
  }, true);
  const editClip = () => { const f = S.edit && findClip(S.edit.clipId); return f && (f.t.type === 'synth' || f.t.type === 'sampler') && S.btab === 'editor' && MV.layout && MV.layout.bottomOpen ? f : null; };
  const inEditor = () => S.workArea === 'editor' && !!editClip() && !!document.querySelector('#btab-editor .pr-body');
  MV.inNoteEditor = inEditor;
  // kind 'clips' (the timeline's menus and bar) never copies notes
  MV.copySelection = (cut, kind) => {
    const f = kind !== 'clips' && inEditor() ? editClip() : null;
    if (f && !S.noteSel.size) { MV.toast('Select notes first (click one, or Ctrl + drag a box), then Ctrl+C.', 2400); return false; }
    if (f && S.noteSel.size) {
      const notes = f.c.notes.filter((n) => S.noteSel.has(n));
      const lo = Math.min(...notes.map((n) => n.s));
      clipBoard = { kind: 'notes', notes: notes.map((n) => ({ ...n, s: n.s - lo })), span: Math.max(...notes.map((n) => n.s + n.l)) - lo };
      if (cut) change(() => { f.c.notes = f.c.notes.filter((n) => !S.noteSel.has(n)); S.noteSel.clear(); });
      MV.toast(`${notes.length} note${notes.length === 1 ? '' : 's'} ${cut ? 'cut' : 'copied'}. Ctrl+V pastes them at the playhead.`, 2200);
      return true;
    }
    const items = [];
    for (const t of S.P.tracks) for (const c of t.clips) if (S.sel.has(c.id)) items.push({ tid: t.id, type: t.type, c: JSON.parse(JSON.stringify(c)) });
    if (!items.length) { MV.toast('Select a clip (or notes in the piano roll) first.', 2000); return false; }
    const lo = Math.min(...items.map((i) => i.c.start));
    items.forEach((i) => { i.c.start -= lo; });
    clipBoard = { kind: 'clips', items, span: Math.max(...items.map((i) => i.c.start + i.c.length)) };
    if (cut) MV.deleteSelectedClips();
    MV.toast(`${items.length} clip${items.length === 1 ? '' : 's'} ${cut ? 'cut' : 'copied'}. Ctrl+V pastes at the playhead, or right-click a spot and choose Paste here.`, 2600);
    updateSelBar();
    return true;
  };
  MV.hasClipBoard = (kind) => !!clipBoard && (!kind || clipBoard.kind === kind);
  // where: { step, trackId } to paste at a spot (right-click "Paste here"); otherwise at the playhead
  MV.pasteSelection = (where) => {
    if (!clipBoard) { MV.toast('Nothing copied yet: select clips or notes and press Ctrl+C.', 2200); return false; }
    const at = where && where.step != null ? Math.max(0, where.step) : Math.max(0, Math.round(S.player.currentStep() / (S.snap || 1)) * (S.snap || 1));
    if (clipBoard.kind === 'notes') {
      const f = editClip();
      if (!f || (S.workArea !== 'editor' && !(where && where.notes))) { MV.toast('Notes are copied: click in the piano roll of a clip, then Ctrl+V to paste them there.', 2600); return false; }
      const L = f.c.loopLen || f.c.length;
      let base = at - f.c.start + (f.c.offset || 0);
      if (base < 0 || base >= L) base = Math.max(0, Math.min(L - 1, Math.max(...[...S.noteSel].map((n) => n.s + n.l), 0)));
      change(() => {
        S.noteSel.clear();
        for (const n of clipBoard.notes) {
          if (base + n.s >= L) continue;
          const m = { ...n, s: base + n.s, l: Math.min(n.l, L - base - n.s) };
          f.c.notes.push(m);
          S.noteSel.add(m);
        }
      });
      return true;
    }
    const fresh = new Set();
    let wrongKind = 0;
    // pasted on another track: every clip moves down (or up) by the same number of tracks, when the
    // track there is of the same kind; otherwise it goes back to its own track
    const list = S.P.tracks;
    const top = Math.min(...clipBoard.items.map((i) => { const k = list.findIndex((x) => x.id === i.tid); return k < 0 ? 1e9 : k; }));
    const shift = where && where.trackId && top < 1e9 ? list.findIndex((x) => x.id === where.trackId) - top : 0;
    change(() => {
      for (const it of clipBoard.items) {
        const own = list.findIndex((x) => x.id === it.tid);
        const there = own >= 0 ? list[own + shift] : null;
        let t = there && there.type === it.type ? there : findTrack(it.tid);
        if (clipBoard.items.length === 1 && where && where.trackId) { const w = findTrack(where.trackId); if (w && w.type === it.type) t = w; }
        if (!t || t.type !== it.type) t = S.P.tracks.find((x) => x.id === S.trackId && x.type === it.type) || S.P.tracks.find((x) => x.type === it.type);
        if (!t) continue;
        if (shift && t.id === it.tid && there && there.type !== it.type) wrongKind++;
        const n = JSON.parse(JSON.stringify(it.c));
        n.id = MV.uid();
        n.start = at + it.c.start;
        t.clips.push(n);
        fresh.add(n.id);
      }
      S.sel = fresh;
    });
    if (fresh.size) MV.emit('paste');
    if (!fresh.size) MV.toast('Nothing was pasted: the song has no track of the same kind (a drum clip needs a drum track, notes need an instrument track). Add one with Add track.', 5000);
    else if (fresh.size < clipBoard.items.length) MV.toast(`${clipBoard.items.length - fresh.size} of the clips could not be pasted: there is no track of their kind.`, 4500);
    else if (wrongKind) MV.toast(`${wrongKind} clip${wrongKind === 1 ? '' : 's'} went to ${wrongKind === 1 ? 'its' : 'their'} own track: the track there is a different kind.`, 4500);
    return fresh.size > 0;
  };
  MV.selectAll = () => {
    const f = inEditor() ? editClip() : null;
    if (f) { S.noteSel = new Set(f.c.notes); renderEditor(); return; }
    S.sel = new Set(S.P.tracks.flatMap((t) => t.clips.map((c) => c.id)));
    MV.renderAll();
  };

  MV.deleteSelectedClips = () => {
    if (!S.sel.size) return;
    change(() => {
      for (const t of S.P.tracks) t.clips = t.clips.filter((c) => !S.sel.has(c.id));
      if (S.edit && S.sel.has(S.edit.clipId)) S.edit = null;
      S.sel.clear();
    });
  };

  MV.duplicateSelectedClips = () => {
    if (!S.sel.size) return;
    MV.emit('duplicate');
    change(() => {
      const fresh = new Set();
      // the whole selection moves as one block: from its earliest start to its latest end, on every
      // track alike, so clips on different tracks stay in time with each other
      const all = S.P.tracks.flatMap((t) => t.clips.filter((c) => S.sel.has(c.id)));
      if (!all.length) return;
      const lo = Math.min(...all.map((c) => c.start));
      const hi = Math.max(...all.map((c) => c.start + c.length));
      for (const t of S.P.tracks) {
        const chosen = t.clips.filter((c) => S.sel.has(c.id));
        if (!chosen.length) continue;
        for (const c of chosen) {
          const n = cloneClip(c);
          n.start = c.start + (hi - lo);
          t.clips.push(n);
          fresh.add(n.id);
        }
      }
      S.sel = fresh;
    });
  };

  MV.splitClip = (t, c, at) => splitClip(t, c, at);
  function splitClip(t, c, at) {
    if (at <= c.start || at >= c.start + c.length) return;
    MV.emit('split', { t, c });
    change(() => {
      const right = cloneClip(c);
      right.start = at;
      right.length = c.start + c.length - at;
      right.offset = (c.offset || 0) + (at - c.start);
      c.length = at - c.start;
      t.clips.push(right);
      S.sel = new Set([right.id]);
    });
  }

  function createClipAt(t, step) {
    if (t.type === 'audio') {
      MV.toast('Drag a sound from the library onto the audio track.');
      return;
    }
    const start = Math.floor(step / SPB) * SPB;
    if (t.clips.some((c) => start >= c.start && start < c.start + c.length)) return;
    change(() => {
      let c;
      if (t.type === 'drums') {
        const prev = t.clips.filter((x) => x.start < start).sort((a, b) => b.start - a.start)[0] || t.clips[0];
        const pattern = prev ? prev.pattern.map((r) => r.slice()) : t.kit.map(() => new Array(SPB).fill(0));
        if (!prev) [0, 4, 8, 12].forEach((s) => { pattern[0][s] = 1; });
        c = MV.newClip(t, start, SPB * 4, { pattern, name: prev ? prev.name : 'Pattern' });
      } else {
        c = MV.newClip(t, start, SPB * 4, { loopLen: SPB * 4, name: 'Melody' });
      }
      t.clips.push(c);
      S.sel = new Set([c.id]);
      S.edit = { trackId: t.id, clipId: c.id };
      S.trackId = t.id;
    });
    setBtab('editor');
  }

  // Pekarhändelser på tidslinjen
  function laneStep(lane, clientX) {
    const r = lane.getBoundingClientRect();
    return (clientX - r.left) / stepW();
  }

  function setupTimelineEvents() {
    const rows = $('#tlRows');

    let lastClipDown = null;
    rows.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const lane = e.target.closest('.tl-lane');
      if (!lane || lane.dataset.empty) return;
      const t = findTrack(lane.dataset.tid);
      if (!t) return;
      const clipEl = e.target.closest('.clip');
      const step = laneStep(lane, e.clientX);

      if (!clipEl) {
        if (S.tool === 'pencil') { createClipAt(t, step); return; }
        // Select tool on an empty spot: drag a box to select clips (Shift adds to the selection);
        // a plain click clears the selection and chooses the track
        const x0 = e.clientX, y0 = e.clientY;
        const keep = e.shiftKey ? new Set(S.sel) : new Set();
        let box = null;
        const mv = (ev) => {
          if (!box && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
          if (!box) { box = el('div', 'sel-box'); document.body.append(box); }
          const l = Math.min(x0, ev.clientX), r = Math.max(x0, ev.clientX), tp = Math.min(y0, ev.clientY), b = Math.max(y0, ev.clientY);
          Object.assign(box.style, { left: l + 'px', top: tp + 'px', width: r - l + 'px', height: b - tp + 'px' });
          const sel = new Set(keep);
          for (const ce of rows.querySelectorAll('.clip')) {
            const q = ce.getBoundingClientRect();
            if (q.right > l && q.left < r && q.bottom > tp && q.top < b) sel.add(ce.dataset.cid);
          }
          S.sel = sel;
          syncSelection();
        };
        const up = () => {
          window.removeEventListener('pointermove', mv);
          window.removeEventListener('pointerup', up);
          if (box) {
            box.remove();
            const first = [...S.sel][0];
            const f0 = first && findClip(first);
            if (f0) { S.trackId = f0.t.id; S.edit = { trackId: f0.t.id, clipId: f0.c.id }; }
            MV.renderAll();
            return;
          }
          if (!e.shiftKey) S.sel.clear();
          S.trackId = t.id;
          syncSelection();
          renderInspector();
        };
        window.addEventListener('pointermove', mv);
        window.addEventListener('pointerup', up);
        return;
      }

      const f = findClip(clipEl.dataset.cid);
      if (!f) return;
      // A second press on the same clip within 400 ms is a double-click: open the editor and the
      // details. (The clip is drawn anew on the first press, so the browser's dblclick never comes.)
      const now = performance.now();
      const addKey = e.shiftKey || e.ctrlKey || e.metaKey;
      if (S.tool === 'select' && !addKey && lastClipDown && lastClipDown.id === f.c.id && now - lastClipDown.t < 400 && Math.abs(e.clientX - lastClipDown.x) < 6) {
        lastClipDown = null;
        S.sel = new Set([f.c.id]);
        S.trackId = f.t.id;
        S.edit = { trackId: f.t.id, clipId: f.c.id };
        setBtab('editor');
        S.rtab = 'clip';
        if (MV.layout && !MV.layout.rightOpen) MV.setPanel('right', true);
        MV.renderAll();
        return;
      }
      lastClipDown = { id: f.c.id, t: now, x: e.clientX };
      if (S.tool === 'erase') {
        change(() => {
          f.t.clips = f.t.clips.filter((x) => x !== f.c);
          S.sel.delete(f.c.id);
          if (S.edit && S.edit.clipId === f.c.id) S.edit = null;
        });
        return;
      }
      if (S.tool === 'split') {
        splitClip(f.t, f.c, Math.round(step / S.snap) * S.snap);
        return;
      }

      // select: Ctrl or Shift + click adds the clip to the selection (or takes it out)
      if (addKey) {
        if (S.sel.has(f.c.id)) S.sel.delete(f.c.id);
        else S.sel.add(f.c.id);
      } else if (!S.sel.has(f.c.id)) {
        S.sel = new Set([f.c.id]);
      }
      S.trackId = f.t.id;
      S.edit = { trackId: f.t.id, clipId: f.c.id };
      S.noteSel.clear();

      const resize = !!e.target.closest('.rz') && !e.target.closest('.rzl');
      const trimL = !!e.target.closest('.rzl');
      const fade = e.target.closest('.fd');
      const before = snapshot();

      // fade handle: drag sideways to set the fade in or out of this clip
      if (fade) {
        const sw0 = stepW();
        const isIn = fade.classList.contains('fdl');
        const x0f = e.clientX;
        const start = isIn ? (f.c.fadeIn || 0) : (f.c.fadeOut || 0);
        const ce = clipEl;
        const cv0 = ce.querySelector('canvas');
        const onMoveF = (ev) => {
          const d = (ev.clientX - x0f) / sw0 * (isIn ? 1 : -1);
          const v = clamp(Math.round((start + d) * 4) / 4, 0, f.c.length / 2);
          if (isIn) { f.c.fadeIn = v; fade.style.left = v * sw0 + 'px'; } else { f.c.fadeOut = v; fade.style.right = v * sw0 + 'px'; }
          if (cv0) drawClip(cv0, f.t, f.c);
        };
        const onUpF = () => {
          window.removeEventListener('pointermove', onMoveF);
          window.removeEventListener('pointerup', onUpF);
          commit(before);
          MV.renderAll();
        };
        window.addEventListener('pointermove', onMoveF);
        window.addEventListener('pointerup', onUpF);
        return;
      }
      let dragged = [...S.sel].map((id) => findClip(id)).filter(Boolean);

      if (e.altKey && !resize) {
        // Alt+dra: kopiera
        dragged = dragged.map(({ t: tt, c }) => {
          const n = cloneClip(c);
          tt.clips.push(n);
          return { t: tt, c: n };
        });
        S.sel = new Set(dragged.map((d) => d.c.id));
        S.edit = { trackId: dragged[0].t.id, clipId: dragged[0].c.id };
        renderTimeline();
      }
      const origs = dragged.map((d) => ({ ...d, start: d.c.start, length: d.c.length, offset: d.c.offset || 0 }));
      const x0 = e.clientX;
      let moved = false;
      const sw = stepW();
      const single = origs.length === 1 ? origs[0] : null;

      // near the edge of the timeline it scrolls by itself, and the clip goes along
      const scB = $('#tlScroll');
      const sl0 = scB.scrollLeft;
      let lastEv = null, edgeRaf = 0;
      const edgeTick = () => {
        edgeRaf = 0;
        if (!lastEv) return;
        const r = scB.getBoundingClientRect();
        const x = lastEv.clientX, y = lastEv.clientY;
        let vx = 0, vy = 0;
        if (x > r.right - 40) vx = Math.min(24, (x - (r.right - 40)) / 2 + 4);
        else if (x < r.left + HEAD_W + 30 && scB.scrollLeft > 0) vx = -Math.min(24, ((r.left + HEAD_W + 30) - x) / 2 + 4);
        if (y > r.bottom - 28) vy = 10; else if (y < r.top + 40 && scB.scrollTop > 0) vy = -10;
        if (!vx && !vy) return;
        scB.scrollLeft += vx;
        scB.scrollTop += vy;
        onMove(lastEv, true);
        edgeRaf = requestAnimationFrame(edgeTick);
      };
      const onMove = (ev, fromEdge) => {
        lastEv = ev;
        if (!fromEdge && !edgeRaf && moved) edgeRaf = requestAnimationFrame(edgeTick);
        const dx = (ev.clientX - x0 + (scB.scrollLeft - sl0)) / sw;
        if (!moved && Math.abs(ev.clientX - x0) < 3) return;
        moved = true;
        if (resize) {
          for (const o of origs) {
            const endS = Math.round((o.start + o.length + dx) / S.snap) * S.snap;
            const len = Math.max(Math.min(S.snap, o.length), endS - o.start);
            if (len === o.c.length) continue;
            o.c.length = len;
            const ce = document.querySelector(`.clip[data-cid="${o.c.id}"]`);
            if (ce) {
              ce.style.width = Math.max(4, o.c.length * sw - 1) + 'px';
              // the notes or the sound are drawn again, so they do not stretch while you drag
              const cvx = ce.querySelector('canvas');
              if (cvx) drawClip(cvx, o.t, o.c);
            }
          }
        } else if (trimL) {
          // left edge: the clip starts later or earlier, the music stays where it is
          for (const o of origs) {
            let ns = Math.round((o.start + dx) / S.snap) * S.snap;
            ns = Math.max(0, Math.min(o.start + o.length - Math.min(S.snap, o.length), ns));
            let d = ns - o.start;
            if (o.offset + d < 0 && !(o.c.loop || o.t.type !== 'audio')) d = -o.offset;
            o.c.start = o.start + d;
            o.c.length = o.length - d;
            o.c.offset = o.offset + d;
            const ce = document.querySelector(`.clip[data-cid="${o.c.id}"]`);
            if (ce) {
              ce.style.left = o.c.start * sw + 'px';
              ce.style.width = Math.max(4, o.c.length * sw - 1) + 'px';
              const cvx = ce.querySelector('canvas');
              if (cvx) drawClip(cvx, o.t, o.c);
            }
          }
        } else {
          const minStart = Math.min(...origs.map((o) => o.start));
          let d = Math.round(dx / S.snap) * S.snap;
          if (minStart + d < 0) d = -minStart;
          for (const o of origs) {
            o.c.start = o.start + d;
            const ce = document.querySelector(`.clip[data-cid="${o.c.id}"]`);
            if (ce) ce.style.left = o.c.start * sw + 'px';
          }
          if (single) {
            const under = document.elementFromPoint(ev.clientX, ev.clientY);
            const tl = under && under.closest('.tl-lane[data-tid]');
            const tt = tl && findTrack(tl.dataset.tid);
            if (tt && tt !== single.t && tt.type === single.t.type && (tt.type !== 'drums' || tt.kit.length === single.t.kit.length)) {
              single.t.clips = single.t.clips.filter((x) => x !== single.c);
              tt.clips.push(single.c);
              single.t = tt;
              S.trackId = tt.id;
              S.edit = { trackId: tt.id, clipId: single.c.id };
              const ce = document.querySelector(`.clip[data-cid="${single.c.id}"]`);
              if (ce) { tl.append(ce); ce.closest('.tl-row').style.setProperty('--tc', tt.color); }
            }
          }
        }
      };
      const onUp = () => {
        lastEv = null;
        if (edgeRaf) cancelAnimationFrame(edgeRaf);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        // a click without moving only selects: no rebuilding (fast, and a quick second click
        // still counts as a double-click)
        if (!moved && !(e.altKey && !resize)) {
          syncSelection();
          renderEditor();
          renderInspector();
          renderMixer();
          return;
        }
        commit(before);
        MV.renderAll();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    rows.addEventListener('dblclick', (e) => {
      const lane = e.target.closest('.tl-lane');
      if (!lane || lane.dataset.empty) return;
      const t = findTrack(lane.dataset.tid);
      if (!t) return;
      if (e.target.closest('.clip')) {
        // the notes below, the details beside
        setBtab('editor');
        S.rtab = 'clip';
        if (MV.layout && !MV.layout.rightOpen) MV.setPanel('right', true);
        renderInspector();
        return;
      }
      if (S.tool === 'select') createClipAt(t, laneStep(lane, e.clientX));
    });

    rows.addEventListener('contextmenu', (e) => {
      const clipEl = e.target.closest('.clip');
      if (!clipEl) {
        // an empty spot: paste here, select everything
        const lane = e.target.closest('.tl-lane[data-tid]');
        if (!lane) return;
        e.preventDefault();
        const at = Math.max(0, Math.round(laneStep(lane, e.clientX) / S.snap) * S.snap);
        const n = MV.hasClipBoard('clips') ? clipBoard.items.length : 0;
        MV.menu(null, [
          { label: n ? `Paste ${n > 1 ? n + ' clips' : 'clip'} here` : 'Paste here', kbd: 'Ctrl+V', disabled: !n, run: () => MV.pasteSelection({ step: at, trackId: lane.dataset.tid }) },
          { label: 'Select all clips', kbd: 'Ctrl+A', run: () => { S.sel = new Set(S.P.tracks.flatMap((t) => t.clips.map((c) => c.id))); MV.renderAll(); } },
          ...(S.sel.size ? [{ label: 'Select none', kbd: 'Esc', run: () => { S.sel.clear(); MV.renderAll(); } }] : []),
        ], { x: e.clientX, y: e.clientY });
        return;
      }
      e.preventDefault();
      const f = findClip(clipEl.dataset.cid);
      if (!f) return;
      if (!S.sel.has(f.c.id)) S.sel = new Set([f.c.id]);
      S.edit = { trackId: f.t.id, clipId: f.c.id };
      syncSelection();
      const lane = clipEl.closest('.tl-lane');
      const at = Math.round(laneStep(lane, e.clientX) / S.snap) * S.snap;
      const many = S.sel.size > 1 ? ` ${S.sel.size} clips` : '';
      const n = MV.hasClipBoard('clips') ? clipBoard.items.length : 0;
      MV.menu(null, [
        { label: 'Edit', run: () => { setBtab('editor'); MV.renderAll(); } },
        { label: 'Copy' + many, kbd: 'Ctrl+C', run: () => MV.copySelection(false, 'clips') },
        { label: 'Cut' + many, kbd: 'Ctrl+X', run: () => MV.copySelection(true, 'clips') },
        { label: n ? `Paste ${n > 1 ? n + ' clips' : 'clip'} here` : 'Paste here', kbd: 'Ctrl+V', disabled: !n, run: () => MV.pasteSelection({ step: at, trackId: f.t.id }) },
        { label: 'Duplicate' + many, kbd: 'Ctrl+D', run: MV.duplicateSelectedClips },
        { label: 'Split here', run: () => splitClip(f.t, f.c, at) },
        ...(f.t.type === 'sampler' && f.t.sampler.mode !== 'multi' ? [{ label: 'Open in the sampler', run: () => { S.trackId = f.t.id; MV.setView('sampler'); } }] : []),
        ...(f.t.type !== 'audio' ? [{ label: 'Bounce to audio', run: () => MV.bounceClip(f.t, f.c) }] : []),
        ...(f.t.type === 'audio' && f.c.path ? [{ label: 'Open in the sampler', run: () => MV.openInSampler({ path: f.c.path, name: f.c.name || f.t.name, type: f.c.loop ? 'loop' : 'oneshot', bpm: f.c.stretch ? f.c.origBpm : null }) }] : []),
        ...(f.t.type === 'audio' && f.c.path && MV.stems && MV.stems.enabled() ? [{ label: 'Split into stems (vocals, melody, bass, drums)', run: () => MV.stems.splitClip(f.t, f.c) }] : []),
        '-',
        { label: 'Delete' + many, kbd: 'Del', danger: true, run: MV.deleteSelectedClips },
      ], { x: e.clientX, y: e.clientY });
    });

    // Släpp ljud från biblioteket eller Utforskaren
    rows.addEventListener('dragover', (e) => {
      const lane = e.target.closest('.tl-lane');
      if (!lane) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      document.querySelectorAll('.tl-lane.drop').forEach((x) => x !== lane && x.classList.remove('drop'));
      lane.classList.add('drop');
      // a line shows exactly where the sound will start, with the bar and beat
      const step = Math.max(0, Math.floor(laneStep(lane, e.clientX) / S.snap) * S.snap);
      let mk = lane.querySelector('.drop-mark');
      if (!mk) { document.querySelectorAll('.drop-mark').forEach((x) => x.remove()); mk = el('div', 'drop-mark'); mk.append(el('span')); lane.append(mk); }
      mk.style.left = step * stepW() + 'px';
      mk.firstChild.textContent = MV.fmtPos(step);
    });
    const clearDrop = () => { document.querySelectorAll('.tl-lane.drop').forEach((x) => x.classList.remove('drop')); document.querySelectorAll('.drop-mark').forEach((x) => x.remove()); };
    rows.addEventListener('dragleave', (e) => {
      const lane = e.target.closest('.tl-lane');
      if (lane && !lane.contains(e.relatedTarget)) { lane.classList.remove('drop'); const m = lane.querySelector('.drop-mark'); if (m) m.remove(); }
    });
    document.addEventListener('dragend', clearDrop);
    rows.addEventListener('drop', async (e) => {
      const lane = e.target.closest('.tl-lane');
      clearDrop();
      if (!lane) return;
      e.preventDefault();
      e.stopPropagation();
      const step = Math.max(0, Math.floor(laneStep(lane, e.clientX) / S.snap) * S.snap);
      const target = lane.dataset.empty ? { step, forceAudio: true, trackId: null } : { step, trackId: lane.dataset.tid };
      if (lane.dataset.empty) S.trackId = S.P.tracks.length ? S.P.tracks[S.P.tracks.length - 1].id : null;
      const json = e.dataTransfer.getData('application/x-mv-sound');
      if (json) {
        const item = JSON.parse(json);
        const tt = target.trackId && findTrack(target.trackId);
        if (tt && tt.type === 'synth') { target.trackId = tt.id; target.forceAudio = true; }
        await MV.addSoundToSong(item, target);
        return;
      }
      if (e.dataTransfer.files && e.dataTransfer.files.length) {
        const items = await MV.importFiles(e.dataTransfer.files);
        let st = step;
        for (const it of items) {
          await MV.addSoundToSong(it, { ...target, step: st, forceAudio: true });
          const f = [...S.sel][0] && findClip([...S.sel][0]);
          if (f) { target.trackId = f.t.id; st = f.c.start + f.c.length; }
        }
      }
    });

    // Ruler: click or drag moves the playhead (also while playing); the loop strip on top sets the loop
    const ruler = $('#ruler');
    ruler.addEventListener('contextmenu', (e) => { if (e.target.closest('.arr-mark')) return; e.preventDefault(); MV.rulerMenu(e); });
    const rawStep = (clientX) => Math.max(0, (clientX - ruler.getBoundingClientRect().left) / stepW());
    // the playhead has its own snap (Playhead snap in the ruler corner), separate from the clips' Snap
    const snapped = (s, free) => {
      const unit = MV.phSnapUnit();
      return free || !unit ? s : Math.round(s / unit) * unit;
    };
    // a thin line follows the mouse over the ruler and shows where a click puts the playhead
    let ghost = null;
    ruler.addEventListener('pointermove', (e) => {
      if (e.buttons || e.target.closest('.loop-strip')) { if (ghost) ghost.hidden = true; return; }
      if (!ghost || !ghost.isConnected) { ghost = el('div', 'ruler-ghost'); ghost.append(el('span')); ruler.append(ghost); }
      const s = snapped(rawStep(e.clientX), e.altKey);
      ghost.hidden = false;
      ghost.style.transform = `translateX(${s * stepW()}px)`;
      ghost.firstChild.textContent = MV.fmtPos(s);
    });
    ruler.addEventListener('pointerleave', () => { if (ghost) ghost.hidden = true; });
    // while dragging near the edges, the timeline scrolls
    const edgeScroll = (clientX) => {
      const sc = $('#tlScroll');
      const r = sc.getBoundingClientRect();
      if (clientX > r.right - 36) sc.scrollLeft += 18;
      else if (clientX < r.left + HEAD_W + 24) sc.scrollLeft = Math.max(0, sc.scrollLeft - 18);
    };
    ruler.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      if (e.target.closest('.loop-strip')) { loopDrag(e); return; }
      ruler.setPointerCapture(e.pointerId);
      if (ghost) ghost.hidden = true;
      let target = snapped(rawStep(e.clientX), e.altKey);
      // While playing, the music follows the drag at once (scrubbing). A jump is only made when the
      // position really changed and at most every 90 ms, so the sound does not stutter or restart
      // for nothing; each jump fades the old sound out in a few ms, so there are no clicks.
      const GAP = 90;
      let lastSeek = null, lastAt = 0, pending = null;
      const seekNow = () => {
        pending = null;
        if (lastSeek != null && Math.abs(target - lastSeek) < 0.5) return;
        lastSeek = target;
        lastAt = performance.now();
        MV.jumpTo(target);
      };
      const place = () => {
        S.phDrag = target;
        if (!S.player.playing) MV.jumpTo(target);
        else if (performance.now() - lastAt >= GAP) seekNow();
        else if (!pending) pending = setTimeout(seekNow, GAP - (performance.now() - lastAt));
        updatePlayhead(target);
        MV.drawOverview();
      };
      place();
      document.body.classList.add('ph-dragging');
      const move = (ev) => { edgeScroll(ev.clientX); target = snapped(rawStep(ev.clientX), ev.altKey); place(); };
      const up = () => {
        ruler.removeEventListener('pointermove', move);
        ruler.removeEventListener('pointerup', up);
        ruler.removeEventListener('pointercancel', up);
        document.body.classList.remove('ph-dragging');
        clearTimeout(pending);
        pending = null;
        S.phDrag = null;
        // the last position, if the music is not there yet
        if (lastSeek == null || Math.abs(target - lastSeek) >= 0.01) MV.jumpTo(target);
        updatePlayhead(S.player.audibleStep());
        MV.drawOverview();
      };
      ruler.addEventListener('pointermove', move);
      ruler.addEventListener('pointerup', up);
      ruler.addEventListener('pointercancel', up);
    });

    // Loop strip: drag to make a loop area, drag the bar to move it, its ends to resize, click to turn on/off
    function loopDrag(e) {
      const L = S.P.loop;
      const before = snapshot();
      const unit = e.altKey ? 4 : SPB;
      const s0 = rawStep(e.clientX);
      const mode = e.target.closest('.lb-l') ? 'l' : e.target.closest('.lb-r') ? 'r' : e.target.closest('.loop-bar') ? 'move' : 'new';
      const o = { start: L.start, end: L.end };
      let moved = false;
      ruler.setPointerCapture(e.pointerId);
      const move = (ev) => {
        if (!moved && Math.abs(ev.clientX - e.clientX) < 4) return;
        moved = true;
        edgeScroll(ev.clientX);
        const s = rawStep(ev.clientX);
        const round = (x) => Math.max(0, Math.round(x / unit) * unit);
        if (mode === 'new') {
          const a = round(Math.min(s0, s)), b = round(Math.max(s0, s));
          L.start = a; L.end = Math.max(a + unit, b); L.on = true;
        } else if (mode === 'move') {
          const d = Math.round((s - s0) / unit) * unit;
          L.start = Math.max(0, o.start + d); L.end = L.start + (o.end - o.start);
        } else if (mode === 'l') {
          L.start = Math.min(o.end - unit, round(s));
        } else {
          L.end = Math.max(o.start + unit, round(s));
        }
        renderTimeline();
        renderTop();
      };
      const up = () => {
        ruler.removeEventListener('pointermove', move);
        ruler.removeEventListener('pointerup', up);
        ruler.removeEventListener('pointercancel', up);
        if (!moved && mode !== 'new') L.on = !L.on;
        commit(before);
        renderTimeline();
        renderTop();
        MV.toast(L.on ? `Loop on: bars ${L.start / SPB + 1}–${L.end / SPB}` : 'Loop off');
      };
      ruler.addEventListener('pointermove', move);
      ruler.addEventListener('pointerup', up);
      ruler.addEventListener('pointercancel', up);
    }
  }
  MV.setupTimelineEvents = setupTimelineEvents;

  // ---------- Moving the playhead ----------
  // With the loop on, the music stays in the loop: playing from before the loop runs into it, and
  // a jump past the loop's end turns the loop off, so you hear the part you jumped to.
  MV.jumpTo = (step) => {
    step = Math.max(0, step);
    const L = S.P.loop;
    if (L.on && L.end > L.start && step >= L.end) {
      L.on = false;
      markDirty();
      renderTop();
      renderTimeline();
      MV.toast('Loop turned off: you jumped past its end. Press L to loop again.', 3500);
    }
    S.player.seek(step);
  };
  const PH_SNAP = { bar: SPB, beat: 4, step: 1, free: 0 };
  MV.phSnapUnit = () => (S.phSnap === 'clips' ? (S.snapOff ? 0 : S.snap) : PH_SNAP[S.phSnap] != null ? PH_SNAP[S.phSnap] : 4);
  MV.PH_SNAP_OPTIONS = [['bar', 'Bar'], ['beat', 'Beat'], ['step', '1/16'], ['clips', 'Same as Snap'], ['free', 'Off (free)']];
  MV.phSnapMenu = (anchor) => MV.menu(anchor, [
    { label: 'Playhead snaps to', header: true },
    ...MV.PH_SNAP_OPTIONS.map(([k, l]) => ({ label: (S.phSnap === k ? '✓ ' : '\u2003 ') + l, run: () => { S.phSnap = k; if (MV.saveLayout) MV.saveLayout(); renderTimeline(); } })),
  ]);

  // ---------- Overview of the whole song: a navigator ----------
  // The whole song in miniature with a window around the part that is on screen. Drag the window
  // to scroll, drag one of its edges to zoom, click outside it to jump there.
  let ovDrag = null;
  let ovHover = null; // 'in', 'l', 'r' or null
  const rrect = (g, x, y, w, h, r) => {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  };
  // the visible part of the song, in steps and in overview pixels
  const ovView = () => {
    const cv = $('#overview');
    const sc = $('#tlScroll');
    const sw = stepW();
    const total = totalBars() * SPB;
    const k = cv.clientWidth / total;
    const v0 = sc.scrollLeft / sw;
    const len = Math.max(1, (sc.clientWidth - HEAD_W) / sw);
    const vw = Math.min(cv.clientWidth, Math.max(14, len * k));
    const vx = Math.max(0, Math.min(v0 * k, cv.clientWidth - vw));
    return { v0, len, vx, vw, k, total };
  };
  MV.drawOverview = () => {
    const cv = $('#overview');
    if (!cv || !S.P) return;
    const w = cv.clientWidth;
    const h = cv.clientHeight;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
    }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.fillStyle = cssColor('--sunken');
    g.fillRect(0, 0, w, h);
    const { vx, vw, k, total } = ovView();
    // every fourth bar
    g.fillStyle = cssColor('--grid-beat');
    for (let b = 4; b < total / SPB; b += 4) g.fillRect(Math.round(b * SPB * k), 0, 1, h);
    // the clips, one thin lane per track
    const n = Math.max(1, S.P.tracks.length);
    const top = 4, rh = (h - top * 2) / n;
    const bh = Math.max(1.5, Math.min(4, rh - 1));
    S.P.tracks.forEach((t, i) => {
      g.fillStyle = t.color;
      g.globalAlpha = t.mute ? 0.3 : 0.9;
      const y = top + i * rh + (rh - bh) / 2;
      for (const c of t.clips) {
        const x = c.start * k;
        const cw = Math.max(2, c.length * k - 1);
        rrect(g, x, y, cw, bh, bh / 2);
        g.fill();
      }
    });
    g.globalAlpha = 1;
    // the loop: a line along the top edge
    const L = S.P.loop;
    if (L.end > L.start) {
      g.fillStyle = L.on ? cssColor('--accent') : cssColor('--line-2');
      rrect(g, L.start * k, 0, Math.max(3, (L.end - L.start) * k), 2, 1);
      g.fill();
    }
    // dim what is off screen, so the window stands out
    g.fillStyle = cssColor('--panel');
    g.globalAlpha = 0.5;
    g.fillRect(0, 0, vx, h);
    g.fillRect(vx + vw, 0, w - vx - vw, h);
    g.globalAlpha = 1;
    // the window
    const active = ovDrag || ovHover;
    const edge = cssColor(active ? '--accent' : '--dim');
    g.fillStyle = cssColor('--accent');
    g.globalAlpha = active ? 0.14 : 0.07;
    rrect(g, vx + 0.75, 0.75, vw - 1.5, h - 1.5, 5);
    g.fill();
    g.globalAlpha = 1;
    g.strokeStyle = edge;
    g.lineWidth = 1.5;
    rrect(g, vx + 0.75, 0.75, vw - 1.5, h - 1.5, 5);
    g.stroke();
    // grips on both edges: drag them to zoom
    if (vw >= 22) {
      const gh = Math.min(12, h - 12);
      for (const [side, gx] of [['l', vx + 4], ['r', vx + vw - 6]]) {
        g.fillStyle = edge;
        g.globalAlpha = ovHover === side || (ovDrag && ovDrag.mode === side) ? 1 : active ? 0.8 : 0.55;
        rrect(g, gx, (h - gh) / 2, 2, gh, 1);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    // playhead
    g.fillStyle = cssColor('--playhead');
    const pos = S.phDrag != null ? S.phDrag : S.player.audibleStep();
    g.fillRect(Math.round(pos * k) - 0.75, 0, 1.5, h);
  };

  function setupOverview() {
    const cv = $('#overview');
    const sc = $('#tlScroll');
    const EDGE = 7;
    const xOf = (e) => e.clientX - cv.getBoundingClientRect().left;
    const toStep = (x) => (x / cv.clientWidth) * totalBars() * SPB;
    const part = (x) => {
      const { vx, vw } = ovView();
      if (Math.abs(x - vx) <= EDGE && vw >= 22) return 'l';
      if (Math.abs(x - (vx + vw)) <= EDGE && vw >= 22) return 'r';
      return x > vx && x < vx + vw ? 'in' : null;
    };
    const setHover = (p) => {
      if (p === ovHover) return;
      ovHover = p;
      cv.classList.toggle('in', p === 'in');
      cv.classList.toggle('edge', p === 'l' || p === 'r');
      cv.title = p === 'l' || p === 'r' ? 'Drag the edge to zoom in or out' : p === 'in' ? 'Drag to scroll through the song' : 'Click to jump here. Double-click to move the playhead here.';
      MV.drawOverview();
    };
    // zooming from an edge: the other edge stays where it is
    let raf = 0, want = null;
    const applyEdge = () => {
      raf = 0;
      if (!want) return;
      const { mode, fixed, s } = want;
      const len = mode === 'l' ? fixed - s : s - fixed;
      const view = sc.clientWidth - HEAD_W;
      if (view <= 0) return;
      MV.setZoom((view / Math.max(SPB / 4, len)) * SPB);
      const real = view / stepW();
      sc.scrollLeft = Math.max(0, (mode === 'l' ? fixed - real : fixed) * stepW());
      MV.drawOverview();
    };
    cv.addEventListener('pointerdown', (e) => {
      const x = xOf(e);
      const p = part(x);
      const { v0, len } = ovView();
      if (p === 'l' || p === 'r') {
        ovDrag = { mode: p, fixed: p === 'l' ? v0 + len : v0 };
      } else {
        const s = toStep(x);
        let grab = s - v0;
        if (p !== 'in') {
          grab = len / 2;
          sc.scrollLeft = Math.max(0, (s - grab) * stepW());
        }
        ovDrag = { mode: 'move', grab };
        cv.classList.add('in');
      }
      cv.classList.add('drag');
      cv.setPointerCapture(e.pointerId);
      MV.drawOverview();
    });
    cv.addEventListener('pointermove', (e) => {
      const x = xOf(e);
      if (!ovDrag) { setHover(part(x)); return; }
      const s = toStep(x);
      if (ovDrag.mode === 'move') {
        sc.scrollLeft = Math.max(0, (s - ovDrag.grab) * stepW());
        return;
      }
      want = { mode: ovDrag.mode, fixed: ovDrag.fixed, s: Math.max(0, Math.min(totalBars() * SPB, s)) };
      if (!raf) raf = requestAnimationFrame(applyEdge);
    });
    const end = (e) => {
      if (!ovDrag) return;
      if (raf) { cancelAnimationFrame(raf); applyEdge(); }
      want = null;
      ovDrag = null;
      cv.classList.remove('drag');
      ovHover = null;
      setHover(e && e.clientX != null ? part(xOf(e)) : null);
      MV.drawOverview();
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', () => { if (!ovDrag) setHover(null); });
    cv.addEventListener('dblclick', (e) => {
      S.player.seek(Math.max(0, Math.floor(toStep(xOf(e)) / SPB) * SPB));
    });
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      // Ctrl + wheel zooms around the pointer, the wheel alone scrolls
      if (e.ctrlKey) {
        const f = MV.wheelZoom(e.deltaY, e, 1.15);
        const s = toStep(xOf(e));
        const ax = HEAD_W + s * stepW() - sc.scrollLeft;
        MV.setZoom(S.barW * f, Math.max(HEAD_W, Math.min(sc.clientWidth, ax)));
        return;
      }
      MV.glide(sc, (e.deltaY || e.deltaX) * 1.5, 0, e);
    }, { passive: false });
    let lastTop = -1, winRaf = 0;
    const checkWindows = () => {
      winRaf = 0;
      for (const cv of document.querySelectorAll('#tlRows .clip canvas')) {
        if (!cv._win || !cv._vis) continue;
        const left = parseFloat(cv.parentElement.style.left) || 0;
        const a = sc.scrollLeft - left, b = a + sc.clientWidth;
        if (a < cv._win[0] + 40 && cv._win[0] > 0 || b > cv._win[1] - 40 && cv._win[1] < cv.parentElement.clientWidth) paintClip(cv);
      }
    };
    sc.addEventListener('scroll', () => {
      MV.drawOverview();
      if (sc.scrollTop !== lastTop) { lastTop = sc.scrollTop; updateMoreHint(); }
      if (!winRaf) winRaf = requestAnimationFrame(checkWindows);
    });
    // scrolling by hand pauses Follow for a moment, so the view does not jump back
    sc.addEventListener('wheel', () => { S.followHold = performance.now() + 2500; }, { passive: true });
    cv.addEventListener('pointerdown', () => { S.followHold = performance.now() + 2500; });
  }
  MV.setupOverview = setupOverview;

  // The playhead is drawn in its own layer above the timeline (moving it inside the scrolling
  // timeline made the browser repaint every track on every frame: 50 ms a frame with 100 tracks).
  // The layer covers the ruler and the lanes right of the track heads; only its line moves.
  let phBox = '';
  let phLast = '';
  function updatePlayhead(step) {
    const x = HEAD_W + step * stepW();
    const sc = $('#tlScroll');
    const cv = $('#phLayer');
    if (sc && cv) {
      const r = sc.getBoundingClientRect();
      const w = Math.max(0, sc.clientWidth - HEAD_W), h = sc.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      const box = `${Math.round(r.left + HEAD_W)},${Math.round(r.top)},${w},${h},${dpr}`;
      if (box !== phBox) {
        phBox = box; phLast = '';
        Object.assign(cv.style, { left: Math.round(r.left + HEAD_W) + 'px', top: Math.round(r.top) + 'px', width: w + 'px', height: h + 'px' });
        cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr));
      }
      const lx = Math.round((x - HEAD_W - sc.scrollLeft) * dpr) / dpr;
      const hidden = sc.offsetParent === null;
      const key = lx + '|' + hidden + '|' + cssColor('--playhead');
      if (key !== phLast) {
        phLast = key;
        const g = cv.getContext('2d');
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.clearRect(0, 0, w, h);
        if (!hidden && lx > -10 && lx < w + 10) {
          g.fillStyle = cssColor('--playhead');
          g.beginPath(); g.moveTo(lx - 8, 13); g.lineTo(lx + 8, 13); g.lineTo(lx, 23); g.closePath(); g.fill();
          g.fillRect(lx - 1, 21, 2, h - 21);
        }
      }
    }
    // the handle in the ruler (what you grab) moves every frame only when the mouse is over the
    // ruler, or the song is stopped: moving it all the time made the whole page lay out again
    const h = $('#phHandle');
    if (h && (!S.player.playing || S.phDrag != null || rulerHover)) h.style.transform = `translateX(${step * stepW()}px)`;
    return x;
  }
  MV.updatePlayhead = updatePlayhead;
  let rulerHover = false;
  {
    const r = document.getElementById('ruler');
    if (r) {
      r.addEventListener('pointerenter', () => { rulerHover = true; if (S.player.playing) updatePlayhead(S.player.audibleStep()); });
      r.addEventListener('pointerleave', () => { rulerHover = false; });
    }
  }

  // =====================================================================
  // NEDRE PANEL
  // =====================================================================
  function setBtab(name) {
    if (name === 'sampler') { if (MV.setView) MV.setView('sampler'); return; }
    const prev = S.btab;
    S.btab = name;
    // leaving the sampler for the editor or the mixer
    if (S.view === 'sampler' && MV.setView) { MV.setView('song'); return; }
    MV.syncBottom();
    if (name === 'editor') renderEditor();
    else if (name === 'mixer') renderMixer();
    if (prev !== name && MV.fitBottom && S.P) MV.fitBottom();
  }
  MV.setBtab = setBtab;

  let seqCells = null;
  let prState = null;
  // Delat tillstånd för att "måla" slag i trummaskinen; en enda global pointerup-lyssnare.
  const seqPaint = { v: null };
  window.addEventListener('pointerup', () => {
    if (seqPaint.painting != null) {
      seqPaint.painting = null;
      commit(seqPaint.v);
      renderTimeline();
    }
  });

  function renderEditor() {
    const root = $('#btab-editor');
    seqCells = null;
    prState = null;
    if (S.btab !== 'editor') return;
    root.innerHTML = '';
    const f = S.edit && findClip(S.edit.clipId);
    if (MV.autoBottom) MV.autoBottom(!!f);
    // a folded panel is not drawn (it is drawn when it opens): with a big song this saved a full
    // page layout on every change
    if (MV.layout && !MV.layout.bottomOpen && S.view === 'song') return;
    if (!f) {
      $('#editorTitle').textContent = 'Click a clip to edit it';
      root.innerHTML = '<div class="empty-msg"><b>No clip selected</b>Click a clip in the timeline to edit it. Choose the pencil and click in a track to draw a new one.</div>';
      return;
    }
    const { t, c } = f;
    root.style.setProperty('--tc', t.color);
    $('#editorTitle').textContent = `${t.name} · ${c.name || ''} · bars ${Math.floor(c.start / SPB) + 1}–${Math.ceil((c.start + c.length) / SPB)}`;
    if (t.type === 'drums') renderSeq(root, t, c);
    else if (t.type === 'synth' || t.type === 'sampler') renderPianoRoll(root, t, c);
    else renderAudioEditor(root, t, c);
  }
  MV.renderEditor = renderEditor;

  // ---------- Trummaskin ----------
  function renderSeq(root, t, c) {
    const wrap = el('div', 'seq');
    const tools = el('div', 'seq-tools');
    const clear = el('button', 'btn', 'Clear pattern');
    clear.title = 'Empty every step of this pattern (Ctrl+Z brings it back)';
    clear.addEventListener('click', () => change(() => { c.pattern = c.pattern.map((r) => r.map(() => 0)); }));
    const copyAll = el('button', 'btn', 'Use on all clips with this name');
    copyAll.title = 'Copies this pattern to the track\'s other clips with the same name';
    copyAll.addEventListener('click', () => change(() => {
      t.clips.forEach((x) => { if (x !== c && x.name === c.name) x.pattern = c.pattern.map((r) => r.slice()); });
    }));
    tools.append(clear, copyAll, MV.helpTip('Click or drag to add hits. Shift-click for an accent. Drag a sound here for a new row.'));
    wrap.append(tools);
    if (!c.pattern.some((r) => r && r.some((v) => v))) {
      const hint = el('div', 'seq-empty');
      hint.innerHTML = MV.icon('pencil', 15);
      hint.append(el('span', null, 'This pattern is empty. Click the squares to add hits, or drag across them to paint.'));
      const start = el('button', 'btn primary small-btn', 'Start with a basic beat');
      start.title = 'Kick on every beat, clap on 2 and 4, and hi-hats in eighths. Change it from there.';
      start.addEventListener('click', () => change(() => basicBeat(t, c)));
      hint.append(start);
      wrap.append(hint);
    }

    const grid = el('div', 'seq-grid');
    grid.style.gridTemplateColumns = 'minmax(96px, 150px) minmax(44px, 70px) repeat(16, minmax(20px, 1fr)) 24px';
    grid.append(el('div'), el('div'));
    for (let i = 0; i < c.patLen; i++) grid.append(el('div', 'seq-num', i % 4 === 0 ? String(i / 4 + 1) : '·'));
    grid.append(el('div'));

    seqCells = [];
    const before = seqPaint;
    before.v = null;
    before.on = null;
    let painting = null;
    Object.defineProperty(before, 'painting', { configurable: true, get: () => painting, set: (v) => { painting = v; } });
    t.kit.forEach((k, r) => {
      const nm = el('button', 'seq-name');
      nm.innerHTML = MV.icon('play', 10);
      nm.append(document.createTextNode(k.name));
      nm.title = 'Listen';
      nm.addEventListener('click', () => S.player.previewKit(S.P, t, k));
      const vol = el('input', 'seq-vol');
      vol.type = 'range'; vol.min = 0; vol.max = 150; vol.value = Math.round(k.vol * 100);
      vol.title = 'Volume for ' + k.name;
      vol.dataset.reset = '100';
      bindRange(vol, (v) => { k.vol = v / 100; }, 'editor');
      grid.append(nm, vol);
      if (!c.pattern[r]) c.pattern[r] = new Array(c.patLen).fill(0);
      for (let i = 0; i < c.patLen; i++) {
        const v = c.pattern[r][i];
        const cell = el('button', 'cell' + (Math.floor(i / 4) % 2 === 0 ? ' beat' : '') + (v ? ' on' : '') + (v > 1 ? ' acc' : ''));
        cell.setAttribute('aria-label', `${k.name} step ${i + 1}`);
        cell.dataset.row = r;
        cell.dataset.step = i;
        cell.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          before.v = snapshot();
          const nv = e.shiftKey ? (c.pattern[r][i] === 2 ? 1 : 2) : (c.pattern[r][i] ? 0 : 1);
          painting = nv;
          setCell(r, i, nv);
          if (nv) S.player.previewKit(S.P, t, k);
        });
        cell.addEventListener('pointerenter', (e) => {
          if (painting == null || !(e.buttons & 1)) return;
          setCell(r, i, painting);
        });
        seqCells.push({ i, cell });
        grid.append(cell);
      }
      const del = el('button', 'mini');
      del.innerHTML = MV.icon('x', 13);
      del.title = 'Delete the row ' + k.name;
      del.addEventListener('click', () => change(() => {
        t.kit.splice(r, 1);
        t.clips.forEach((x) => x.pattern.splice(r, 1));
      }));
      grid.append(del);
    });
    function setCell(r, i, v) {
      c.pattern[r][i] = v;
      const idx = r * c.patLen + i;
      const cell = seqCells[idx].cell;
      cell.classList.toggle('on', !!v);
      cell.classList.toggle('acc', v > 1);
    }
    wrap.append(grid);
    wrap.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('application/x-mv-sound')) e.preventDefault(); });
    wrap.addEventListener('drop', (e) => {
      const json = e.dataTransfer.getData('application/x-mv-sound');
      if (!json) return;
      e.preventDefault();
      const item = JSON.parse(json);
      MV.addSoundToSong({ ...item, loop: false }, { trackId: t.id });
    });
    root.append(wrap);
  }

  // a quiet card over an empty editor: what you can do here. Clicks go through it.
  function emptyHint(ways, title) {
    const h = el('div', 'ed-empty');
    const card = el('div', 'ed-empty-card');
    card.append(el('b', null, title));
    const row = el('div', 'ed-empty-ways');
    ways.forEach(([icon, text], i) => {
      if (i) row.append(el('span', 'ed-dot', '·'));
      const w = el('span', 'ed-way');
      w.innerHTML = MV.icon(icon, 15);
      w.append(el('span', null, text));
      row.append(w);
    });
    card.append(row);
    h.append(card);
    return h;
  }

  // a simple starting beat for an empty drum clip: kick on every beat, clap on 2 and 4, eighth hats
  function basicBeat(t, c) {
    const find = (re) => t.kit.findIndex((k) => re.test(k.name));
    const kick = find(/kick|bd/i), clap = find(/clap|snare|sd/i), hat = find(/hat closed|closed|hh|hat/i);
    c.pattern = t.kit.map((k, r) => new Array(c.patLen).fill(0).map((_, i) => {
      const s = i % 16;
      if (r === kick) return s % 4 === 0 ? 1 : 0;
      if (r === clap) return s === 4 || s === 12 ? 1 : 0;
      if (r === hat) return s % 2 === 0 ? 1 : 0;
      return 0;
    }));
  }

  // ---------- Piano roll ----------
  function renderPianoRoll(root, t, c) {
    // I en uppklippt sampler motsvarar varje tangent från C4 en bit; visa bitens nummer
    const chop = t.type === 'sampler' && t.sampler && t.sampler.mode === 'chop';
    const nSl = chop ? (t.sampler.slices || []).length : 0;
    const isSlice = (p) => chop && p >= MV.SLICE_BASE && p < MV.SLICE_BASE + nSl;
    const lab = (p) => (isSlice(p) ? 'Pad ' + (p - MV.SLICE_BASE + 1) : MV.noteName(p));
    const pr = el('div', 'pr');
    const tools = el('div', 'pr-tools');
    const lenSel = selectEl([[16, '1 bar'], [32, '2 bars'], [64, '4 bars'], [128, '8 bars'], [256, '16 bars']], c.loopLen);
    lenSel.title = 'How long the pattern is before it repeats';
    lenSel.addEventListener('change', () => change(() => { c.loopLen = Number(lenSel.value); }));
    const nlSel = selectEl([[1, '1/16'], [2, '1/8'], [4, '1/4'], [8, '1/2'], [16, '1 bar']], S.noteLen);
    nlSel.addEventListener('change', () => { S.noteLen = Number(nlSel.value); });
    nlSel.title = 'How long new notes are when you click to draw them';
    const snSel = selectEl([[1, '1/16'], [2, '1/8'], [4, '1/4']], S.noteSnap);
    snSel.title = 'Notes land on this grid when you draw or move them';
    snSel.addEventListener('change', () => { S.noteSnap = Number(snSel.value); });
    const down = el('button', 'btn', '−12');
    down.title = 'Transpose down one octave';
    const up = el('button', 'btn', '+12');
    up.title = 'Transpose up one octave';
    const tr = (d) => change(() => { c.notes.forEach((n) => { n.p = clamp(n.p + d, PR_LO, PR_HI); }); });
    down.addEventListener('click', () => tr(-12));
    up.addEventListener('click', () => tr(12));
    const clear = el('button', 'btn', 'Clear');
    clear.title = 'Remove every note in this clip (Ctrl+Z brings them back)';
    clear.addEventListener('click', () => change(() => { c.notes = []; }));
    const zo = el('button', 'tb-btn icon small');
    zo.dataset.icon = 'zoomOut';
    zo.title = 'Zoom out (Ctrl + mouse wheel)';
    const zi = el('button', 'tb-btn icon small');
    zi.dataset.icon = 'zoomIn';
    zi.title = 'Zoom in (Ctrl + mouse wheel)';
    zo.addEventListener('click', () => { S.prZoom = clamp(S.prZoom / 1.25, 0.3, 4); renderEditor(); });
    zi.addEventListener('click', () => { S.prZoom = clamp(S.prZoom * 1.25, 0.3, 4); renderEditor(); });
    const zoomWrap = el('div', 'zoom');
    zoomWrap.append(zo, zi);
    tools.append(
      labeled('Pattern', lenSel), labeled('Note length', nlSel), labeled('Snap', snSel), down, up, clear, zoomWrap,
      MV.helpTip('Click to draw, drag to move, right-click to delete. With the computer keyboard on (M), play notes with A–L.')
    );
    MV.fillIcons(tools);

    const body = el('div', 'pr-body');
    body.style.setProperty('--nh', NH + 'px');
    const keys = el('div', 'pr-keys');
    const grid = el('div', 'pr-grid');
    for (let p = PR_HI; p >= PR_LO; p--) {
      const black = [1, 3, 6, 8, 10].includes(p % 12);
      const k = el('div', 'pr-key' + (black ? ' black' : '') + (isSlice(p) ? ' slice' : ''), isSlice(p) ? String(p - MV.SLICE_BASE + 1) : p % 12 === 0 ? MV.noteName(p) : '');
      k.addEventListener('pointerdown', () => S.player.previewNote(S.P, t, p));
      keys.append(k);
      grid.append(el('div', 'pr-row' + (black ? ' black' : '') + (p % 12 === 0 ? ' c' : '') + (isSlice(p) ? ' slice' : '')));
    }
    const vl = el('div', 'pr-vlines');
    grid.append(vl);
    const ph = el('div', 'pr-ph');
    ph.hidden = true;
    grid.append(ph);
    body.append(keys, grid);
    pr.append(tools, body);
    root.append(pr);
    if (!c.notes.length) {
      const hint = emptyHint(chop
        ? [['pencil', 'Click a numbered row to place a slice'], ['sampler', 'Play the pads in the Sampler (F2)'], ['record', 'Press Record (R) to play them in']]
        : [['pencil', 'Click to draw a note'], ['keyboard', S.kbdPlay ? 'Play A–L on the computer keyboard' : 'Press M, then play A–L'], ['record', 'Press Record (R) to play them in']],
      'This clip has no notes yet');
      hint.style.top = tools.offsetHeight + 'px';
      pr.append(hint);
      // the first note drawn takes the card away
      grid.addEventListener('pointerdown', () => hint.remove(), { capture: true, once: true });
    }

    const L = c.loopLen || c.length;
    const avail = Math.max(200, body.clientWidth - 60);
    const sw = clamp(Math.max(12, Math.min(40, avail / L)) * S.prZoom, 6, 120);
    grid.style.width = L * sw + 'px';
    grid.style.setProperty('--sw', sw + 'px');

    prState = { t, c, sw, ph, L };

    function noteEl(n) {
      const ne = el('div', 'pr-note' + (S.noteSel.has(n) ? ' sel' : ''), lab(n.p));
      ne.style.left = n.s * sw + 'px';
      ne.style.top = (PR_HI - n.p) * NH + 'px';
      ne.style.width = Math.max(4, n.l * sw - 1) + 'px';
      ne.append(el('div', 'rz'));
      ne.__n = n;
      return ne;
    }
    for (const n of c.notes) grid.append(noteEl(n));

    MV.middlePan(body);
    body.addEventListener('wheel', () => { S.followHold = performance.now() + 2500; }, { passive: true });
    body.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      S.prZoom = clamp(S.prZoom * MV.wheelZoom(e.deltaY, e, 1.15), 0.3, 4);
      // many wheel events in a frame (a trackpad pinch) make one new picture
      if (prZoomRaf) return;
      const keep = body.scrollLeft / Math.max(1, body.scrollWidth);
      const top = body.scrollTop;
      prZoomRaf = requestAnimationFrame(() => {
        prZoomRaf = 0;
        renderEditor();
        const nb = document.querySelector('.pr-body');
        if (nb) { nb.scrollTop = top; nb.scrollLeft = keep * nb.scrollWidth; }
      });
    }, { passive: false });

    // Scrolla till noterna första gången
    let center = chop ? MV.SLICE_BASE + Math.min(nSl, 16) / 2 : 64;
    if (c.notes.length) center = c.notes.reduce((a, n) => a + n.p, 0) / c.notes.length;
    body.scrollTop = (PR_HI - center) * NH - body.clientHeight / 2;

    grid.addEventListener('contextmenu', (e) => e.preventDefault());
    grid.addEventListener('pointerdown', (e) => {
      const r = grid.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      const before = snapshot();
      const target = e.target.closest('.pr-note');
      if (e.button === 2) {
        if (target) {
          change(() => { c.notes = c.notes.filter((n) => n !== target.__n); S.noteSel.delete(target.__n); });
        }
        return;
      }
      if (e.button !== 0) return;
      // Ctrl or Shift + drag on an empty spot: a box that selects notes (Shift keeps the others)
      if (!target && (e.ctrlKey || e.shiftKey)) {
        const keep = e.shiftKey ? new Set(S.noteSel) : new Set();
        const bx0 = e.clientX, by0 = e.clientY;
        const box = el('div', 'sel-box');
        document.body.append(box);
        const mvb = (ev) => {
          const l = Math.min(bx0, ev.clientX), rr = Math.max(bx0, ev.clientX), tp = Math.min(by0, ev.clientY), b = Math.max(by0, ev.clientY);
          Object.assign(box.style, { left: l + 'px', top: tp + 'px', width: rr - l + 'px', height: b - tp + 'px' });
          S.noteSel = new Set(keep);
          grid.querySelectorAll('.pr-note').forEach((ne) => {
            const q = ne.getBoundingClientRect();
            const hit = q.right > l && q.left < rr && q.bottom > tp && q.top < b;
            if (hit) S.noteSel.add(ne.__n);
            ne.classList.toggle('sel', S.noteSel.has(ne.__n));
          });
        };
        const upb = () => { window.removeEventListener('pointermove', mvb); window.removeEventListener('pointerup', upb); box.remove(); renderInspector(); };
        window.addEventListener('pointermove', mvb);
        window.addEventListener('pointerup', upb);
        return;
      }
      let n;
      let mode = 'move';
      if (target) {
        n = target.__n;
        if (!e.shiftKey && !S.noteSel.has(n)) S.noteSel.clear();
        S.noteSel.add(n);
        if (e.target.classList.contains('rz')) mode = 'resize';
      } else {
        const p = clamp(PR_HI - Math.floor(y / NH), PR_LO, PR_HI);
        const s = clamp(Math.floor(x / sw / S.noteSnap) * S.noteSnap, 0, L - 1);
        n = { p, s, l: Math.min(S.noteLen, L - s), v: 0.8 };
        c.notes.push(n);
        S.noteSel = new Set([n]);
        S.player.previewNote(S.P, t, p, 0.25);
      }
      const group = [...S.noteSel].map((m) => ({ n: m, s: m.s, p: m.p, l: m.l }));
      const x0 = e.clientX, y0 = e.clientY;
      let lastP = n.p;
      const els = () => grid.querySelectorAll('.pr-note');
      if (!target) grid.append(noteEl(n));
      els().forEach((ne) => ne.classList.toggle('sel', S.noteSel.has(ne.__n)));
      const onMove = (ev) => {
        const dxs = (ev.clientX - x0) / sw;
        if (mode === 'resize') {
          for (const g of group) {
            g.n.l = clamp(Math.round((g.l + dxs) / S.noteSnap) * S.noteSnap, S.noteSnap, L - g.n.s);
          }
        } else {
          let ds = Math.round(dxs / S.noteSnap) * S.noteSnap;
          let dp = Math.round(-(ev.clientY - y0) / NH);
          const minS = Math.min(...group.map((g) => g.s));
          const maxE = Math.max(...group.map((g) => g.s + g.l));
          ds = clamp(ds, -minS, L - maxE);
          const minP = Math.min(...group.map((g) => g.p));
          const maxP = Math.max(...group.map((g) => g.p));
          dp = clamp(dp, PR_LO - minP, PR_HI - maxP);
          for (const g of group) { g.n.s = g.s + ds; g.n.p = g.p + dp; }
          if (n.p !== lastP) { lastP = n.p; S.player.previewNote(S.P, t, n.p, 0.2); }
        }
        els().forEach((ne) => {
          const m = ne.__n;
          ne.style.left = m.s * sw + 'px';
          ne.style.top = (PR_HI - m.p) * NH + 'px';
          ne.style.width = Math.max(4, m.l * sw - 1) + 'px';
          ne.firstChild.textContent = lab(m.p);
        });
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (mode === 'resize') S.noteLen = n.l;
        commit(before);
        renderTimeline();
        renderInspector();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }

  function selectEl(opts, val) {
    const s = el('select');
    opts.forEach(([v, l]) => s.append(new Option(l, v)));
    s.value = String(val);
    return s;
  }
  function labeled(text, ctrl) {
    const l = el('label', 'field-inline', text);
    l.append(ctrl);
    return l;
  }

  // ---------- Ljudklipp ----------
  // The audio clip editor: the whole sound with the part the clip plays, and its settings.
  const FADES = [[0, 'Off'], [0.5, '1/32'], [1, '1/16'], [2, '1/8'], [4, '1 beat'], [8, '2 beats'], [16, '1 bar'], [32, '2 bars']];
  function renderAudioEditor(root, t, c) {
    const wrap = el('div', 'au');
    const bar = el('div', 'au-bar');
    const field = (label, ...kids) => { const f = el('label', 'au-field'); f.append(el('span', 'au-lbl', label), ...kids); return f; };
    const dbTxt = (v) => (v > 0 ? '+' : '') + v + ' dB';
    const vi = el('input');
    vi.type = 'range'; vi.min = -24; vi.max = 12; vi.step = 1;
    vi.value = Math.round(20 * Math.log10(c.gain || 1));
    const vv = el('span', 'au-val', dbTxt(Number(vi.value)));
    bindRange(vi, (x) => { c.gain = Math.pow(10, x / 20); vv.textContent = dbTxt(x); redrawWaves(); if (S.player.playing) S.player.refreshAudio(); }, 'editor');
    bar.append(field('Volume', vi, vv));
    const fadeSel = (key) => {
      const sel = el('select');
      const cur = c[key] || 0;
      const opts = FADES.some(([v]) => v === cur) ? FADES : [...FADES, [cur, (cur / 4).toFixed(2) + ' beats']];
      for (const [v, l] of opts) sel.append(new Option(l, v));
      sel.value = String(cur);
      sel.addEventListener('change', () => change(() => { c[key] = Math.min(Number(sel.value), c.length / 2); }));
      return sel;
    };
    bar.append(field('Fade in', fadeSel('fadeIn')), field('Fade out', fadeSel('fadeOut')));
    const tog = (label, on, set, tip) => {
      const b = el('button', 'btn toggle small-btn' + (on ? ' on' : ''), label);
      b.title = tip;
      b.addEventListener('click', () => change(() => set(!on)));
      return b;
    };
    bar.append(tog('Loop', c.loop, (v) => { c.loop = v; }, 'Repeat the sound through the whole clip'));
    bar.append(tog('Follow tempo', c.stretch, (v) => { c.stretch = v; MV.prepareStretches(S.P); }, `Fit the sound to the song tempo (its own tempo: ${Math.round(c.origBpm || S.P.bpm)} BPM)`));
    bar.append(el('div', 'spacer'));
    const toSampler = el('button', 'btn small-btn');
    toSampler.insertAdjacentHTML('beforeend', MV.icon('scissors', 15));
    toSampler.append(el('span', null, 'Open in sampler'));
    toSampler.title = 'Chop this sound on pads in a new sampler';
    toSampler.addEventListener('click', () => MV.openInSampler({ path: c.path, name: c.name || t.name, type: c.loop ? 'loop' : 'oneshot', bpm: c.stretch ? c.origBpm : null }));
    bar.append(toSampler);
    if (MV.stems && MV.stems.enabled() && !/^(Vocals|Melody|Bass|Drums) ·/.test(c.name || '')) {
      const st = el('button', 'btn small-btn');
      st.insertAdjacentHTML('beforeend', MV.icon('stems', 15));
      st.append(el('span', null, 'Split into stems'));
      st.title = 'AI splits the clip into vocals, melody, bass and drums on four tracks';
      st.addEventListener('click', () => MV.stems.splitClip(t, c));
      bar.append(st);
    }
    const cv = el('canvas');
    wrap.append(bar, cv);
    root.append(wrap);
    requestAnimationFrame(() => {
      const pk = peaks(c.path);
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      cv.width = Math.round(w * devicePixelRatio);
      cv.height = Math.round(h * devicePixelRatio);
      const g = cv.getContext('2d');
      g.scale(devicePixelRatio, devicePixelRatio);
      const font = cssColor('--font') || 'sans-serif';
      if (!pk) {
        g.fillStyle = cssColor('--faint');
        g.font = '600 13px ' + font;
        g.fillText('Loading the sound…', 12, 22);
        return;
      }
      const rulerH = 18;
      const wh = h - rulerH;
      const mid = wh / 2;
      const secPerPx = pk.dur / w;
      const amp = (wh / 2 - 4) * showGain(pk);
      // the part of the sound the clip plays (once, from its offset)
      const stepDur = 60 / S.P.bpm / 4;
      const rate = c.stretch ? S.P.bpm / (c.origBpm || S.P.bpm) : 1;
      const a = Math.max(0, (c.offset || 0) * stepDur * rate);
      const b = c.loop ? pk.dur : Math.min(pk.dur, a + c.length * stepDur * rate);
      const xa = (a / pk.dur) * w, xb = c.loop ? w : (b / pk.dur) * w;
      g.fillStyle = cssColor('--sunken');
      g.fillRect(0, 0, w, h);
      g.fillStyle = t.color;
      g.globalAlpha = 0.14;
      g.fillRect(xa, 0, Math.max(1, xb - xa), wh);
      g.globalAlpha = 1;
      g.strokeStyle = t.color;
      g.beginPath();
      for (let x = 0; x < w; x++) {
        const v = Math.max(0.5, Math.min(wh / 2 - 1, peakIn(pk, x * secPerPx, (x + 1) * secPerPx) * amp));
        g.moveTo(x + 0.5, mid - v);
        g.lineTo(x + 0.5, mid + v);
      }
      g.lineWidth = 1;
      g.stroke();
      // outside the clip is dimmed
      g.fillStyle = cssColor('--sunken');
      g.globalAlpha = 0.6;
      g.fillRect(0, 0, xa, wh);
      if (!c.loop) g.fillRect(xb, 0, w - xb, wh);
      g.globalAlpha = 1;
      // time ruler
      g.fillStyle = cssColor('--faint');
      g.strokeStyle = cssColor('--line');
      g.font = '11px ' + font;
      const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60];
      const every = steps.find((x) => (x / pk.dur) * w >= 70) || 60;
      g.beginPath();
      for (let sec = 0; sec <= pk.dur + 1e-6; sec += every) {
        const x = Math.round((sec / pk.dur) * w) + 0.5;
        g.moveTo(x, wh);
        g.lineTo(x, wh + 5);
        const label = pk.dur >= 60 ? `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}` : (every < 1 ? sec.toFixed(2) : sec.toFixed(0)) + ' s';
        if (x < w - 30) g.fillText(label, x + 3, wh + 14);
      }
      g.stroke();
      g.fillStyle = cssColor('--dim');
      g.font = '600 11px ' + font;
      g.fillText(`${c.name || t.name} · ${pk.dur.toFixed(2)} s${pk.top <= 0.002 ? ' · silent' : ''}`, 8, 15);
    });
  }

  // ---------- Mixer ----------
  let meterEls = [];
  function renderMixer() {
    const root = $('#btab-mixer');
    meterEls = [];
    if (MV.syncMixerWidth) MV.syncMixerWidth();
    if (S.btab !== 'mixer') { stripCache = new WeakMap(); return; }
    // A strip whose track has not changed is kept as it is: with 100 tracks, building every strip
    // again took about 40 ms on every change. The mixer itself stays, so its scroll position does too.
    let mx = root.querySelector(':scope > .mixer');
    if (!mx) {
      root.textContent = '';
      mx = el('div', 'mixer');
      MV.middlePan(mx);
      mx.addEventListener('wheel', (e) => {
        if (e.target.closest('input[type="range"]')) return;
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { MV.glide(mx, e.deltaY, 0, e); e.preventDefault(); }
      }, { passive: false });
      // a strip the mouse has worked on is built again next time
      mx.addEventListener('pointerdown', (e) => { const st = e.target.closest && e.target.closest('.strip'); if (st) st._touched = true; }, true);
      root.append(mx);
    }
    const keep = stripCache;
    stripCache = new WeakMap();
    const glob = [S.mode || '', document.body.dataset.mxw || '', MV.darkTheme() ? 1 : 0, JSON.stringify(S.P.buses || [])].join('|');
    const nodes = [];
    for (const t of S.P.tracks) {
      const sig = glob + '|' + (S.trackId === t.id ? 1 : 0) + '|' + JSON.stringify(t);
      const old = keep.get(t);
      if (old && old.sig === sig && !old.node._touched) {
        meterEls.push(...old.meters);
        stripCache.set(t, old);
        nodes.push(old.node);
        continue;
      }
      const m0 = meterEls.length;
      const node = strip(t);
      const rec = { sig, node, meters: meterEls.slice(m0) };
      stripCache.set(t, rec);
      nodes.push(node);
    }
    for (const b of S.P.buses || []) nodes.push(busStrip(b));
    // a new bus, at the end of the channels
    const add = el('button', 'mx-addbus');
    add.innerHTML = MV.icon('plus', 16) + '<span>Bus</span>';
    add.title = 'Add a bus: group tracks under one fader, or send them to shared effects';
    add.addEventListener('click', () => { MV.addBus(); renderMixer(); });
    nodes.push(add, masterStrip());
    // only what changed moves: a kept strip already in its place is left alone
    let i = 0;
    for (; i < nodes.length; i++) {
      const cur = mx.children[i];
      if (cur === nodes[i]) continue;
      if (cur) mx.insertBefore(nodes[i], cur); else mx.append(nodes[i]);
    }
    while (mx.children.length > nodes.length) mx.lastElementChild.remove();
  }
  let stripCache = new WeakMap();
  MV.renderMixer = renderMixer;

  function knob(label, val, min, max, set, title) {
    const r = el('div', 'knob-row');
    r.append(el('span', null, label));
    const i = el('input');
    i.type = 'range'; i.min = min; i.max = max; i.value = val;
    i.dataset.k = label;
    if (title) i.title = title;
    bindRange(i, set, 'mixer');
    r.append(i);
    return r;
  }

  // a small round knob: drag up/down (Shift = fine), mouse wheel, double-click resets
  function rotary(label, val, min, max, set, fmt, title, size = 26) {
    const w = el('div', 'rot');
    w.dataset.k = label;
    const k = el('div', 'rot-knob');
    k.tabIndex = 0;
    const lab = el('span', 'rot-lbl', label);
    w.append(k, lab);
    const draw = () => {
      const f = (val - min) / (max - min);
      const a0 = -135, a = a0 + f * 270;
      const z = (0 - min) / (max - min) * 270 + a0;
      const p = (deg) => { const r = (deg - 90) * Math.PI / 180; return `${(12 + 9 * Math.cos(r)).toFixed(2)} ${(12 + 9 * Math.sin(r)).toFixed(2)}`; };
      const arc = (from, to) => (Math.abs(to - from) < 0.5 ? '' : `<path d="M${p(Math.min(from, to))} A9 9 0 ${Math.abs(to - from) > 180 ? 1 : 0} 1 ${p(Math.max(from, to))}" class="rot-val"/>`);
      k.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}"><path d="M${p(-135)} A9 9 0 1 1 ${p(135)}" class="rot-track"/>${arc(z, a)}<line x1="12" y1="12" x2="${p(a).split(' ')[0]}" y2="${p(a).split(' ')[1]}" class="rot-ptr"/></svg>`;
      const tip = `${title || label}: ${fmt(val)}. Drag up or down, double-click to reset.`;
      w.title = tip;
      k.setAttribute('aria-label', tip);
    };
    const put = (v, commit) => {
      v = Math.max(min, Math.min(max, Math.round(v * 2) / 2));
      if (v === val && !commit) return;
      val = v;
      set(v);
      draw();
    };
    let before = null;
    k.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      k.setPointerCapture(e.pointerId);
      before = snapshot();
      const y0 = e.clientY, v0 = val;
      const mv = (ev) => put(v0 + ((y0 - ev.clientY) / (ev.shiftKey ? 400 : 120)) * (max - min));
      const up = () => { k.removeEventListener('pointermove', mv); k.removeEventListener('pointerup', up); commit(before); };
      k.addEventListener('pointermove', mv);
      k.addEventListener('pointerup', up);
    });
    k.addEventListener('dblclick', () => { const b = snapshot(); put(0, true); commit(b); });
    k.addEventListener('wheel', (e) => { e.preventDefault(); const b = snapshot(); put(val + (e.deltaY < 0 ? 1 : -1)); commit(b); }, { passive: false });
    draw();
    return w;
  }

  function strip(t) {
    const s = el('div', 'strip' + (S.trackId === t.id ? ' sel' : ''));
    s.style.setProperty('--tc', t.color);
    s.dataset.tid = t.id;
    const nm = el('div', 'strip-name');
    const ico = el('span', 'strip-ico');
    setIco(ico, MV.trackImg(t), typeIcon(t), 15);
    nm.append(ico, el('span', 'strip-nm', t.name));
    nm.title = t.name;
    // automation drives some settings of this track: say which, and open the lane on a click
    const autoKs = ['vol', 'pan', 'filter', 'reverb', 'delay'].filter((k) => MV.isAutomated(t, k));
    if (autoKs.length) {
      const ab = el('button', 'strip-auto');
      ab.innerHTML = MV.icon('automation', 12);
      ab.title = 'Automated: ' + autoKs.map((k) => MV.AUTO_PARAMS[k].label).join(', ') + '. These follow the lane in the timeline while the song plays (click to show it).';
      ab.addEventListener('click', (e) => { e.stopPropagation(); toggleAuto(t, autoKs[0]); });
      nm.append(ab);
    }
    s.append(nm);
    // mute and solo sit right under the name, so they stay in view in a low panel
    const btns = el('div', 'strip-ms');
    const mb = el('button', 'ms m' + (t.mute ? ' on' : ''), 'M');
    const sb = el('button', 'ms s' + (t.solo ? ' on' : ''), 'S');
    mb.title = 'Mute: silence this track';
    sb.title = 'Solo: hear only this track (and other soloed tracks)';
    mb.addEventListener('click', () => { change(() => { t.mute = !t.mute; }, false); afterMix(); });
    sb.addEventListener('click', () => { change(() => { t.solo = !t.solo; }, false); afterMix(); });
    btns.append(mb, sb);
    s.append(btns);
    s.addEventListener('pointerdown', (e) => {
      if (e.target.closest('input,button,.rot')) return;
      S.trackId = t.id;
      S.rtab = 'track';
      renderMixer();
      renderInspector();
      renderTimelineHeadsOnly();
    });
    // where the track goes: the master or a bus
    const outB = el('button', 'strip-out');
    const bus = t.out && (S.P.buses || []).find((x) => x.id === t.out);
    outB.innerHTML = `<span class="so-l">Out</span><span class="so-v">${bus ? bus.name.replace(/[<>&]/g, '') : 'Master'}</span>` + MV.icon('chevDown', 12);
    outB.title = 'Where this track goes: straight to the master, or into a bus (a group with its own fader and effects)';
    outB.setAttribute('aria-haspopup', 'menu');
    outB.addEventListener('click', (e) => { e.stopPropagation(); outMenu(t, outB); });
    s.append(outB);
    // the effect chain: EQ, compressor, drive, reverb, delay, pump, sends. A click opens the effect
    s.append(fxChain(t, 'popover'));
    const panTxt = (v) => (Math.abs(v) < 1 ? 'C' : v < 0 ? 'L ' + Math.round(-v) : 'R ' + Math.round(v));
    const panRow = el('div', 'strip-pan');
    const panVal = el('span', 'pan-val num', panTxt(Math.round(t.pan * 100)));
    panRow.append(rotary('Pan', Math.round(t.pan * 100), -100, 100, (v) => { t.pan = v / 100; panVal.textContent = panTxt(v); liveMix(); }, (v) => (Math.abs(v) < 1 ? 'centre' : v < 0 ? Math.round(-v) + ' % left' : Math.round(v) + ' % right'), 'Pan: left or right', 30), panVal);
    s.append(panRow);
    s.append(faderBlock(t.vol, (v) => { t.vol = v; liveMix(); }, 'Volume of ' + t.name, t.id));
    return s;
  }

  // a big fader beside a stereo meter with a dB scale, and the level as text below
  function faderBlock(vol, set, label, meterId) {
    const box = el('div', 'fader-block');
    const fw = el('div', 'fader-wrap');
    const f = el('input', 'fader');
    f.title = label + '. Double-click for 0 dB.';
    f.setAttribute('aria-label', label);
    f.type = 'range'; f.min = 0; f.max = 120; f.value = Math.round(vol * 100);
    const db = el('div', 'db num', toDb(vol));
    bindRange(f, (v) => { set(v / 100); db.textContent = toDb(v / 100); }, 'mixer');
    f.addEventListener('dblclick', () => { f.value = 100; f.dispatchEvent(new Event('input')); f.dispatchEvent(new Event('change')); });
    const m = el('canvas', 'meter-v st');
    m.width = 14; m.height = 200;
    m.title = 'Level, left and right';
    const scale = el('div', 'db-scale');
    // the meter shows -48 to +2 dB from bottom to top
    for (const d of [0, -6, -12, -24, -36]) { const sp = el('span', null, String(d)); sp.style.top = ((2 - d) / 50 * 100).toFixed(1) + '%'; scale.append(sp); }
    fw.append(f, m, scale);
    box.append(fw, db);
    meterEls.push({ id: meterId, cv: m, st: true });
    return box;
  }

  // ---------- Effects: one list for the mixer and the inspector ----------
  // ---------- The effect chain of a channel ----------
  // Inserts (in the channel's own order, changeable): EQ, Compressor, Drive. Then the sends to the
  // shared Reverb and Delay, the Pump (tracks), and a send to each bus (tracks).
  const FX = [
    { k: 'eq', name: 'EQ', icon: 'slidersH', ins: true, tip: 'Equalizer: shape the sound by frequency. Opens a graph with points you can drag.' },
    { k: 'comp', name: 'Comp', full: 'Compressor', icon: 'gauge', ins: true, tip: 'Compressor: evens out the loud and soft parts, for a tighter sound' },
    { k: 'drive', name: 'Drive', icon: 'zap', ins: true, tip: 'Drive: warm saturation, from a little colour to a gritty sound' },
    { k: 'reverb', name: 'Reverb', icon: 'waves', max: 100, tip: 'Reverb: room and space around the sound' },
    { k: 'delay', name: 'Delay', icon: 'history', max: 100, tip: 'Delay: an echo in time with the song' },
    { k: 'pump', name: 'Pump', icon: 'activity', max: 95, tip: 'Pump: ducks the sound on every beat, like sidechain to the kick drum' },
  ];
  const FXK = Object.fromEntries(FX.map((f) => [f.k, f]));
  const isBus = (t) => !!(S.P.buses || []).find((b) => b === t);
  const eqOf = (t) => MV.eqOf(t);
  const sgn = (v) => (v > 0 ? '+' : '') + Math.round(v);
  const eqFlat = (e) => !(e.lo || e.mid || e.hmid || e.hi || e.hp);
  // the rows of a channel, in the order the sound goes through them
  function fxRowsOf(t) {
    const rows = MV.fxOrderOf(t).map((k) => FXK[k]);
    rows.push(FXK.reverb, FXK.delay);
    if (!isBus(t)) {
      rows.push(FXK.pump);
      for (const b of S.P.buses || []) rows.push({ k: 'send:' + b.id, bus: b, name: '→ ' + b.name, icon: 'sendUp', max: 100, tip: `Send to the bus "${b.name}": a copy of this track's sound goes there (after its fader)` });
    }
    return rows;
  }
  // short: the value in a mixer strip, where the effect's name must stay readable (the full value is
  // in the row's tooltip and in the effect's own window)
  function fxValue(t, fx, short) {
    if (fx.k === 'eq') {
      const e = eqOf(t);
      if (eqFlat(e)) return 'Flat';
      if (short) { const n = [e.hp > 0, e.lo, e.mid, e.hmid, e.hi].filter(Boolean).length; return n + (n === 1 ? ' band' : ' bands'); }
      return (e.hp > 0 ? 'cut ' + Math.round(e.hp) + ' · ' : '') + [e.lo, e.mid, e.hmid, e.hi].map(sgn).join(' ');
    }
    if (fx.k === 'comp') {
      const c = MV.compOf(t);
      if (!c.on) return 'Off';
      if (short && document.body.dataset.mxw === 'compact') return 'On'; // the narrowest strips: the name first
      return `${Math.round(c.thr)} dB` + (short ? '' : ` ${c.ratio % 1 ? c.ratio.toFixed(1) : c.ratio}:1`);
    }
    if (fx.k === 'drive') { const d = MV.driveOf(t); return d.on ? Math.round(d.amt * 100) + ' %' : 'Off'; }
    if (fx.bus) { const v = Math.round(((t.sends || {})[fx.bus.id] || 0) * 100); return v ? v + ' %' : 'Off'; }
    const v = Math.round((t[fx.k] || 0) * 100);
    return v ? v + ' %' : 'Off';
  }
  const fxActive = (t, fx) => (fx.k === 'eq' ? !eqFlat(eqOf(t)) : fx.k === 'comp' ? MV.compOf(t).on : fx.k === 'drive' ? MV.driveOf(t).on : fx.bus ? ((t.sends || {})[fx.bus.id] || 0) > 0 : (t[fx.k] || 0) > 0);
  function fxChain(t, mode) {
    const box = el('div', 'fx-chain' + (mode === 'inline' ? ' wide' : ''));
    if (mode !== 'inline') box.append(el('div', 'strip-lbl', 'Effects'));
    for (const fx of fxRowsOf(t)) {
      const row = el('button', 'fx-row' + (fxActive(t, fx) ? ' on' : '') + (fx.ins ? ' ins' : ''));
      row.dataset.fx = fx.bus ? 'send' : fx.k;
      if (fx.bus) row.dataset.bus = fx.bus.id;
      const short = mode !== 'inline';
      row.title = fx.name + ': ' + fxValue(t, fx) + '. ' + fx.tip + (fx.ins ? '. Right-click: change the order, presets.' : '');
      row.insertAdjacentHTML('beforeend', `<i class="fx-dot"></i>${MV.icon(fx.icon, 15)}`);
      row.append(el('span', 'fx-name', fx.name), el('span', 'fx-val num', fxValue(t, fx, short)));
      if (mode === 'inline') row.insertAdjacentHTML('beforeend', MV.icon(fx.k === 'eq' ? 'expand' : 'chevDown', 14));
      row.addEventListener('click', (e) => {
        e.stopPropagation();
        if (fx.k === 'eq') { MV.openEq(t); return; }
        if (fx.k === 'comp' || fx.k === 'drive') { insertPopover(row, t, fx.k); return; }
        if (mode === 'inline') { toggleInlineFx(box, row, t, fx); return; }
        fxPopover(row, t, fx);
      });
      if (fx.ins) row.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); insertMenu(t, fx.k, { x: e.clientX, y: e.clientY }); });
      box.append(row);
    }
    return box;
  }
  // the value a send/effect slider writes (sends to buses live in t.sends)
  const fxGet = (t, fx) => (fx.bus ? ((t.sends || {})[fx.bus.id] || 0) : (t[fx.k] || 0));
  const fxSet = (t, fx, v) => { if (fx.bus) { t.sends = Object.assign({}, t.sends, { [fx.bus.id]: v }); if (!v) delete t.sends[fx.bus.id]; } else t[fx.k] = v; };
  function fxSlider(t, fx, row, onDone) {
    const wrap = el('div', 'fx-slider');
    const i = el('input');
    i.type = 'range'; i.min = 0; i.max = fx.max; i.step = 1; i.value = Math.round(fxGet(t, fx) * 100);
    i.setAttribute('aria-label', fx.name);
    i.dataset.fx = fx.k;
    i.dataset.reset = '0';
    const v = el('span', 'num', fxValue(t, fx));
    bindRange(i, (x) => {
      fxSet(t, fx, x / 100);
      if (fx.k !== 'pump') liveMix();
      v.textContent = fxValue(t, fx);
      if (row) { row.querySelector('.fx-val').textContent = fxValue(t, fx, !row.closest('.fx-chain.wide')); row.classList.toggle('on', fxActive(t, fx)); }
    }, onDone || 'mixer');
    wrap.append(i, v);
    return wrap;
  }
  function toggleInlineFx(box, row, t, fx) {
    const open = row.nextElementSibling && row.nextElementSibling.classList.contains('fx-inline');
    box.querySelectorAll('.fx-inline').forEach((x) => x.remove());
    box.querySelectorAll('.fx-row.open').forEach((x) => x.classList.remove('open'));
    if (open) return;
    const pane = el('div', 'fx-inline');
    pane.append(el('div', 'fx-tip', fx.tip), fxSlider(t, fx, row, 'inspector'));
    row.after(pane);
    row.classList.add('open');
  }
  function popLayer(anchor, t, cls) {
    const layer = $('#menuLayer');
    layer.innerHTML = '';
    layer.hidden = false;
    const p = el('div', 'menu fx-pop' + (cls ? ' ' + cls : ''));
    p.style.setProperty('--tc', t.color);
    layer.append(p);
    layer.onpointerdown = (e) => { if (e.target === layer) { layer.hidden = true; stopGr(); renderMixer(); renderInspector(); } };
    const place = () => {
      const r = anchor.getBoundingClientRect();
      p.style.left = Math.max(8, Math.min(r.left, innerWidth - p.offsetWidth - 8)) + 'px';
      p.style.top = Math.max(8, Math.min(r.bottom + 4, innerHeight - p.offsetHeight - 8)) + 'px';
    };
    return { p, place };
  }
  function fxPopover(anchor, t, fx) {
    const { p, place } = popLayer(anchor, t);
    const h = el('div', 'fx-pop-head');
    h.insertAdjacentHTML('beforeend', MV.icon(fx.icon, 16));
    h.append(el('b', null, `${fx.name} · ${t.name}`));
    p.append(h, el('div', 'fx-tip', fx.tip), fxSlider(t, fx, anchor));
    place();
    const inp = p.querySelector('input');
    if (inp) inp.focus();
  }
  MV.fxPopover = fxPopover;

  // a labelled slider with its exact value (for the compressor and drive)
  function paramRow(label, val, min, max, step, fmt, set, tip) {
    const r = el('label', 'prm');
    const i = el('input');
    i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = val;
    i.setAttribute('aria-label', label);
    const v = el('span', 'prm-v num', fmt(val));
    r.title = tip || label;
    r.append(el('span', 'prm-l', label), i, v);
    bindRange(i, (x) => { set(Number(x)); v.textContent = fmt(Number(x)); i.setAttribute('aria-valuetext', fmt(Number(x))); liveMix(); }, 'mixer');
    return r;
  }
  let grTimer = 0;
  function stopGr() { if (grTimer) { cancelAnimationFrame(grTimer); grTimer = 0; } }
  // the compressor or drive of a channel: on/off, its settings, its place in the chain, presets
  function insertPopover(anchor, t, k) {
    stopGr();
    const { p, place } = popLayer(anchor, t, 'ins-pop');
    const fx = FXK[k];
    const get = () => (k === 'comp' ? MV.compOf(t) : MV.driveOf(t));
    const put = (patch) => { t[k] = Object.assign(get(), patch); };
    const h = el('div', 'fx-pop-head');
    h.insertAdjacentHTML('beforeend', MV.icon(fx.icon, 16));
    h.append(el('b', null, `${fx.full || fx.name} · ${t.name}`));
    const on = el('button', 'btn sm toggle' + (get().on ? ' on' : ''), get().on ? 'On' : 'Off');
    on.setAttribute('aria-pressed', String(get().on));
    on.title = get().on ? 'Switch it off (bypass)' : 'Switch it on';
    on.addEventListener('click', () => { change(() => put({ on: !get().on }), false); liveMix(); insertPopover(anchor, t, k); });
    h.append(on);
    p.append(h, el('div', 'fx-tip', fx.tip));
    const c = get();
    const ms = (v) => (v < 1 ? (v * 1000).toFixed(v < 0.01 ? 1 : 0) + ' ms' : v.toFixed(2) + ' s');
    if (k === 'comp') {
      p.append(
        paramRow('Threshold', c.thr, -60, 0, 0.5, (v) => v.toFixed(1) + ' dB', (v) => put({ thr: v }), 'Above this level the sound is turned down'),
        paramRow('Ratio', c.ratio, 1, 20, 0.1, (v) => v.toFixed(1) + ' : 1', (v) => put({ ratio: v }), 'How much: 2:1 is gentle, 8:1 and more is strong'),
        paramRow('Attack', Math.round(c.att * 1000 * 10) / 10, 0, 200, 0.5, (v) => ms(v / 1000), (v) => put({ att: v / 1000 }), 'How fast it reacts (short = catches the start of each hit)'),
        paramRow('Release', Math.round(c.rel * 1000), 10, 1000, 5, (v) => ms(v / 1000), (v) => put({ rel: v / 1000 }), 'How fast it lets go'),
        paramRow('Make-up', c.makeup, 0, 24, 0.5, (v) => '+' + v.toFixed(1) + ' dB', (v) => put({ makeup: v }), 'Turns the result up again'),
      );
      const gr = el('div', 'gr-row');
      const bar = el('i', 'gr-bar');
      const txt = el('span', 'num', '0.0 dB');
      gr.append(el('span', 'prm-l', 'Reduction'), el('span', 'gr-track', null), txt);
      gr.querySelector('.gr-track').append(bar);
      gr.title = 'How much the compressor turns the sound down right now';
      p.append(gr);
      const tick = () => {
        const G = S.player.G;
        const st = G && (G.strips.get(t.id) || G.busStrips.get(t.id));
        const red = st && MV.compOf(t).on ? st.cmp.reduction || 0 : 0;
        bar.style.width = Math.min(100, (-red / 24) * 100) + '%';
        txt.textContent = red.toFixed(1) + ' dB';
        if (!p.isConnected) { grTimer = 0; return; }
        grTimer = requestAnimationFrame(tick);
      };
      grTimer = requestAnimationFrame(tick);
    } else {
      p.append(
        paramRow('Amount', Math.round(c.amt * 100), 0, 100, 1, (v) => v + ' %', (v) => put({ amt: v / 100 }), 'From a little warmth to a gritty sound'),
        paramRow('Mix', Math.round(c.mix * 100), 0, 100, 1, (v) => v + ' %', (v) => put({ mix: v / 100 }), 'How much of the driven sound is heard (the rest stays clean)'),
      );
    }
    const foot = el('div', 'ins-foot');
    const pre = el('button', 'btn sm');
    pre.innerHTML = '<span>Presets</span>' + MV.icon('chevDown', 13);
    pre.setAttribute('aria-haspopup', 'menu');
    pre.addEventListener('click', (e) => { e.stopPropagation(); insertMenu(t, k, pre, true); });
    const up = el('button', 'btn sm', 'Earlier');
    up.title = 'Move it earlier in the chain (the sound goes through it before the next effect)';
    const dn = el('button', 'btn sm', 'Later');
    dn.title = 'Move it later in the chain';
    const order = MV.fxOrderOf(t);
    up.disabled = order.indexOf(k) === 0;
    dn.disabled = order.indexOf(k) === order.length - 1;
    up.addEventListener('click', () => { moveInsert(t, k, -1); insertPopover(anchor, t, k); });
    dn.addEventListener('click', () => { moveInsert(t, k, 1); insertPopover(anchor, t, k); });
    foot.append(pre, el('span', 'spacer'), up, dn);
    p.append(foot);
    place();
  }
  MV.insertPopover = insertPopover;
  function moveInsert(t, k, dir) {
    change(() => {
      const o = MV.fxOrderOf(t);
      const i = o.indexOf(k), j = i + dir;
      if (j < 0 || j >= o.length) return;
      [o[i], o[j]] = [o[j], o[i]];
      t.fxOrder = o;
    }, false);
    liveMix();
    renderMixer(); renderInspector();
  }
  // ---------- Effect presets (saved on this computer, for every song) ----------
  const presetsAll = () => { try { const o = JSON.parse(localStorage.getItem('mv:fxPresets') || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
  const presetsOf = (k) => Object.assign({}, presetsAll()[k]);
  function savePresets(k, list) { const all = presetsAll(); all[k] = list; try { localStorage.setItem('mv:fxPresets', JSON.stringify(all)); } catch (e) { MV.toast('The preset could not be saved on this computer.'); } }
  const fxSettings = (t, k) => (k === 'eq' ? MV.eqOf(t) : k === 'comp' ? MV.compOf(t) : MV.driveOf(t));
  MV.fxPresets = { list: presetsOf, save: (k, name, val) => { const l = presetsOf(k); l[name] = val; savePresets(k, l); } };
  function applyPreset(t, k, val) {
    change(() => { t[k] = JSON.parse(JSON.stringify(val)); if (k !== 'eq') t[k].on = true; }, false);
    liveMix();
    renderMixer(); renderInspector();
  }
  function askPresetName(k, t) {
    const body = MV.dialog('Save as preset', 420);
    body.append(el('p', 'dlg-text', `Keep these ${FXK[k].full || FXK[k].name} settings under a name, to use on any track in any song.`));
    const inp = el('input', 'inp');
    inp.type = 'text'; inp.maxLength = 40; inp.placeholder = 'For example: Punchy drums';
    inp.setAttribute('aria-label', 'Preset name');
    body.append(inp);
    const foot = el('div', 'dlg-buttons');
    const cancel = el('button', 'btn', 'Cancel');
    cancel.addEventListener('click', () => MV.closeDialog());
    const ok = el('button', 'btn primary', 'Save');
    const go = () => {
      const name = inp.value.trim();
      if (!name) { inp.focus(); return; }
      MV.fxPresets.save(k, name, JSON.parse(JSON.stringify(fxSettings(t, k))));
      MV.closeDialog();
      MV.toast(`Saved the preset "${name}".`);
    };
    ok.addEventListener('click', go);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); e.stopPropagation(); });
    foot.append(cancel, ok);
    body.append(foot);
    setTimeout(() => inp.focus(), 30);
  }
  MV.askPresetName = askPresetName;
  // right-click on an insert (or Presets in its window): order and presets
  function insertMenu(t, k, at, presetsOnly) {
    const order = MV.fxOrderOf(t);
    const i = order.indexOf(k);
    const list = presetsOf(k);
    const names = Object.keys(list);
    const items = [];
    if (!presetsOnly) {
      items.push({ label: FXK[k].full || FXK[k].name, header: true });
      items.push({ label: 'Move earlier', disabled: i === 0, run: () => moveInsert(t, k, -1) });
      items.push({ label: 'Move later', disabled: i === order.length - 1, run: () => moveInsert(t, k, 1) });
      items.push('-');
    }
    items.push({ label: 'Presets', header: true });
    if (!names.length) items.push({ label: 'No presets yet', disabled: true });
    for (const n of names) items.push({ label: n, run: () => applyPreset(t, k, list[n]) });
    items.push('-');
    items.push({ label: 'Save these settings as a preset…', icon: 'save', run: () => askPresetName(k, t) });
    if (names.length) items.push({ label: 'Delete a preset', header: true }, ...names.map((n) => ({ label: 'Delete "' + n + '"', icon: 'trash', run: () => { const l = presetsOf(k); delete l[n]; savePresets(k, l); } })));
    if (at && at.getBoundingClientRect) MV.menu(at, items);
    else MV.menu(null, items, at);
  }
  MV.insertMenu = insertMenu;

  // ---------- The EQ window: a parametric EQ with a graph ----------
  // Low cut, a low shelf, two bells and a high shelf. The curve is the real response of the filters
  // (Web Audio's own), the shaded area the live spectrum of the channel after the EQ. Drag a point
  // for frequency and gain, use the mouse wheel on a bell for its width (Q), double-click to reset.
  const fmtHz = (f) => (f >= 1000 ? (f / 1000).toFixed(f >= 10000 ? 1 : 2).replace(/\.?0+$/, '') + ' kHz' : Math.round(f) + ' Hz');
  MV.openEq = (t) => {
    const body = MV.dialog('EQ · ' + t.name, 760);
    body.classList.add('eq-win');
    body.style.setProperty('--tc', t.color);
    body.append(el('p', 'dlg-text', 'Drag a point to change its frequency and level. Mouse wheel on a round point: narrower or wider. Double-click a point to reset it. The shaded area is the sound right now.'));
    const cv = el('canvas', 'eq-curve');
    cv.width = 1400; cv.height = 520;
    cv.tabIndex = 0;
    cv.setAttribute('aria-label', 'EQ curve with five bands');
    body.append(cv);
    const G = S.player.G || (S.player.ensure && S.player.ensure(S.P));
    const ctx = (G && G.ctx) || null;
    const mk = (type) => { const f = ctx.createBiquadFilter(); f.type = type; return f; };
    const tmp = ctx ? { hp: mk('highpass'), lo: mk('lowshelf'), mid: mk('peaking'), hmid: mk('peaking'), hi: mk('highshelf') } : null;
    const N = 400;
    const freqs = new Float32Array(N);
    for (let i = 0; i < N; i++) freqs[i] = 20 * Math.pow(1000, i / (N - 1));
    const mag = new Float32Array(N), ph = new Float32Array(N);
    const W = cv.width, H = cv.height, PADB = 30;
    const RANGE = 18;
    const xOf = (f) => (Math.log10(f / 20) / 3) * W;
    const fOf = (x) => 20 * Math.pow(1000, Math.max(0, Math.min(1, x / W)));
    const yOf = (db) => (H - PADB) / 2 - (db / RANGE) * ((H - PADB) / 2 - 14);
    const dbOf = (y) => (((H - PADB) / 2 - y) / ((H - PADB) / 2 - 14)) * RANGE;
    const BANDS = [
      { k: 'hp', name: 'Low cut', f: 'hp', type: 'cut' },
      { k: 'lo', name: 'Low', f: 'loF', g: 'lo', type: 'shelf' },
      { k: 'mid', name: 'Mid', f: 'midF', g: 'mid', q: 'midQ', type: 'bell' },
      { k: 'hmid', name: 'High mid', f: 'hmidF', g: 'hmid', q: 'hmidQ', type: 'bell' },
      { k: 'hi', name: 'High', f: 'hiF', g: 'hi', type: 'shelf' },
    ];
    let e = eqOf(t);
    const response = () => {
      const tot = new Float32Array(N).fill(0);
      if (!tmp) return tot;
      tmp.hp.frequency.value = e.hp > 0 ? e.hp : 10; tmp.hp.Q.value = 0.707;
      tmp.lo.frequency.value = e.loF; tmp.lo.gain.value = e.lo;
      tmp.mid.frequency.value = e.midF; tmp.mid.gain.value = e.mid; tmp.mid.Q.value = e.midQ;
      tmp.hmid.frequency.value = e.hmidF; tmp.hmid.gain.value = e.hmid; tmp.hmid.Q.value = e.hmidQ;
      tmp.hi.frequency.value = e.hiF; tmp.hi.gain.value = e.hi;
      for (const f of Object.values(tmp)) { f.getFrequencyResponse(freqs, mag, ph); for (let i = 0; i < N; i++) tot[i] += 20 * Math.log10(Math.max(1e-6, mag[i])); }
      return tot;
    };
    const pts = () => BANDS.map((b) => ({ b, x: xOf(b.k === 'hp' ? (e.hp > 0 ? e.hp : 20) : e[b.f]), y: yOf(b.g ? e[b.g] : 0) }));
    const spec = G && G.postSpectrumOf ? G.postSpectrumOf(t.id) : null;
    const sbuf = spec ? new Float32Array(spec.frequencyBinCount) : null;
    let active = -1;
    const draw = () => {
      const g = cv.getContext('2d');
      g.clearRect(0, 0, W, H);
      g.lineWidth = 1;
      g.strokeStyle = cssColor('--line'); g.fillStyle = cssColor('--faint'); g.font = '22px Inter, sans-serif';
      for (const f of [30, 50, 100, 200, 500, 1000, 2000, 5000, 10000]) { const x = xOf(f); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H - PADB); g.stroke(); g.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), x + 5, H - 8); }
      for (const d of [-12, -6, 0, 6, 12]) { g.beginPath(); g.moveTo(0, yOf(d)); g.lineTo(W, yOf(d)); g.stroke(); g.fillText((d > 0 ? '+' : '') + d + ' dB', 8, yOf(d) - 6); }
      // live spectrum
      if (spec && S.player.playing) {
        spec.getFloatFrequencyData(sbuf);
        const nyq = ctx.sampleRate / 2;
        g.beginPath(); g.moveTo(0, H - PADB);
        for (let x = 0; x <= W; x += 4) {
          const f = fOf(x), bin = Math.min(sbuf.length - 1, Math.round((f / nyq) * sbuf.length));
          const db = Math.max(-96, sbuf[bin]);
          const y = (H - PADB) - ((db + 96) / 84) * (H - PADB);
          g.lineTo(x, y);
        }
        g.lineTo(W, H - PADB); g.closePath();
        g.fillStyle = cssColor('--faint') + '33'; g.fill();
      }
      // the curve
      const tot = response();
      g.beginPath();
      for (let i = 0; i < N; i++) { const x = xOf(freqs[i]), y = yOf(Math.max(-RANGE - 6, Math.min(RANGE + 6, tot[i]))); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.strokeStyle = t.color; g.lineWidth = 4; g.stroke();
      g.lineTo(W, yOf(0)); g.lineTo(0, yOf(0)); g.closePath(); g.fillStyle = t.color + '2e'; g.fill();
      // points
      pts().forEach((p, i) => {
        const offCut = p.b.k === 'hp' && !(e.hp > 0);
        g.beginPath(); g.arc(p.x, p.y, i === active ? 15 : 12, 0, Math.PI * 2);
        g.fillStyle = offCut ? cssColor('--panel') : t.color; g.fill();
        g.lineWidth = 3; g.strokeStyle = cssColor('--text'); g.stroke();
        g.fillStyle = offCut ? cssColor('--text') : '#fff'; g.font = '700 18px Inter, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(i + 1), p.x, p.y + 1); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      });
    };
    let raf = 0;
    const loop = () => { if (!cv.isConnected) return; draw(); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    const toCanvas = (ev) => { const r = cv.getBoundingClientRect(); return { x: ((ev.clientX - r.left) / r.width) * W, y: ((ev.clientY - r.top) / r.height) * H }; };
    const hit = (q) => { let best = -1, bd = 40; pts().forEach((p, i) => { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < bd) { bd = d; best = i; } }); return best; };
    const write = (patch) => { e = Object.assign(eqOf(t), patch); t.eq = e; liveMix(); refreshTable(); };
    cv.addEventListener('pointerdown', (ev) => {
      const q = toCanvas(ev);
      const i = hit(q);
      if (i < 0) return;
      ev.preventDefault();
      cv.setPointerCapture(ev.pointerId);
      active = i;
      const before = snapshot();
      const b = BANDS[i];
      const mv = (m) => {
        const r = toCanvas(m);
        const f = Math.round(fOf(r.x));
        if (b.k === 'hp') { write({ hp: f < 22 ? 0 : Math.min(2000, f) }); return; }
        const lim = { loF: [20, 1000], midF: [40, 16000], hmidF: [40, 18000], hiF: [1000, 20000] }[b.f];
        write({ [b.f]: Math.max(lim[0], Math.min(lim[1], f)), [b.g]: Math.round(Math.max(-RANGE, Math.min(RANGE, dbOf(r.y))) * 2) / 2 });
      };
      const up = () => { cv.removeEventListener('pointermove', mv); cv.removeEventListener('pointerup', up); active = -1; commit(before); };
      cv.addEventListener('pointermove', mv);
      cv.addEventListener('pointerup', up);
    });
    cv.addEventListener('wheel', (ev) => {
      const i = hit(toCanvas(ev));
      if (i < 0 || !BANDS[i].q) return;
      ev.preventDefault();
      const b = BANDS[i], before = snapshot();
      write({ [b.q]: Math.round(Math.max(0.1, Math.min(18, e[b.q] * (ev.deltaY < 0 ? 1.12 : 1 / 1.12))) * 100) / 100 });
      commit(before);
    }, { passive: false });
    cv.addEventListener('dblclick', (ev) => {
      const i = hit(toCanvas(ev));
      if (i < 0) return;
      const b = BANDS[i], before = snapshot();
      const d = MV.eqOf({});
      write(b.k === 'hp' ? { hp: 0 } : { [b.g]: 0, [b.f]: d[b.f], ...(b.q ? { [b.q]: d[b.q] } : {}) });
      commit(before);
    });
    // exact values for every band
    const table = el('div', 'eq-table');
    const num = (val, min, max, step, onSet, label) => {
      const i = el('input', 'inp num');
      i.type = 'number'; i.min = min; i.max = max; i.step = step; i.value = val;
      i.setAttribute('aria-label', label);
      i.addEventListener('change', () => { const v = Number(i.value); if (!Number.isFinite(v)) return; const before = snapshot(); onSet(Math.max(min, Math.min(max, v))); commit(before); });
      i.addEventListener('keydown', (ev) => ev.stopPropagation());
      return i;
    };
    const refreshTable = () => {
      if (table.contains(document.activeElement)) return;
      table.innerHTML = '';
      table.append(el('span', 'eq-th', 'Band'), el('span', 'eq-th', 'Frequency (Hz)'), el('span', 'eq-th', 'Gain (dB)'), el('span', 'eq-th', 'Q'));
      BANDS.forEach((b, i) => {
        table.append(el('span', 'eq-bn', `${i + 1} · ${b.name}`));
        if (b.k === 'hp') {
          table.append(num(e.hp || 0, 0, 2000, 1, (v) => write({ hp: v < 20 ? 0 : v }), 'Low cut frequency (0 = off)'), el('span', 'eq-na', e.hp > 0 ? '12 dB/oct' : 'off'), el('span', 'eq-na', ''));
          return;
        }
        table.append(num(Math.round(e[b.f]), 20, 20000, 1, (v) => write({ [b.f]: v }), b.name + ' frequency'), num(e[b.g], -RANGE, RANGE, 0.5, (v) => write({ [b.g]: v }), b.name + ' gain'), b.q ? num(e[b.q], 0.1, 18, 0.1, (v) => write({ [b.q]: v }), b.name + ' Q (width)') : el('span', 'eq-na', 'shelf'));
      });
    };
    refreshTable();
    body.append(table);
    const foot = el('div', 'dlg-buttons');
    const flat = el('button', 'btn', 'Make it flat');
    flat.title = 'Every band back to 0 dB and the low cut off';
    flat.addEventListener('click', () => { const before = snapshot(); write({ lo: 0, mid: 0, hmid: 0, hi: 0, hp: 0 }); commit(before); });
    const pre = el('button', 'btn');
    pre.innerHTML = '<span>Presets</span>' + MV.icon('chevDown', 13);
    pre.addEventListener('click', (ev) => { ev.stopPropagation(); insertMenu(t, 'eq', pre, true); });
    const done = el('button', 'btn primary', 'Done');
    done.addEventListener('click', () => { cancelAnimationFrame(raf); MV.closeDialog(); renderMixer(); renderInspector(); });
    foot.append(flat, pre, el('span', 'spacer'), done);
    body.append(foot);
  };

  // ---------- Buses ----------
  const BUS_COLORS = ['#8c97aa', '#5fb8e9', '#e9a25f', '#9b8cf0', '#6cc59a', '#ee7fa6'];
  MV.addBus = (name) => {
    let id = null;
    change(() => {
      S.P.buses = S.P.buses || [];
      const n = S.P.buses.length;
      const b = { id: MV.uid(), name: name || ('Bus ' + (n + 1)), color: BUS_COLORS[n % BUS_COLORS.length], vol: 0.8, pan: 0, mute: false };
      S.P.buses.push(b);
      id = b.id;
    });
    if (S.player.G) S.player.G.sync();
    return id;
  };
  MV.deleteBus = (id) => {
    change(() => {
      S.P.buses = (S.P.buses || []).filter((b) => b.id !== id);
      for (const t of S.P.tracks) { if (t.out === id) delete t.out; if (t.sends) delete t.sends[id]; }
      if (!S.P.buses.length) delete S.P.buses;
    });
    if (S.player.G) S.player.G.sync();
  };
  MV.routeTrack = (t, id) => { change(() => { if (id) t.out = id; else delete t.out; }, false); afterMix(); };
  function outMenu(t, at) {
    const items = [{ label: 'Out to', header: true }, { label: (t.out ? '' : '✓ ') + 'Master', run: () => MV.routeTrack(t, null) }];
    for (const b of S.P.buses || []) items.push({ label: (t.out === b.id ? '✓ ' : '') + b.name, run: () => MV.routeTrack(t, b.id) });
    items.push('-', { label: 'A new bus for this track', icon: 'plus', run: () => { const id = MV.addBus(); MV.routeTrack(t, id); } });
    MV.menu(at, items);
  }
  function busMenu(b, at) {
    MV.menu(null, [
      { label: b.name, header: true },
      { label: 'Rename…', run: () => { const body = MV.dialog('Rename bus', 380); const i = el('input', 'inp'); i.value = b.name; i.maxLength = 30; i.setAttribute('aria-label', 'Bus name'); body.append(i); const f = el('div', 'dlg-buttons'); const ok = el('button', 'btn primary', 'Rename'); const go = () => { const v = i.value.trim(); if (v) { change(() => { b.name = v; }); } MV.closeDialog(); }; ok.addEventListener('click', go); i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); }); f.append(ok); body.append(f); setTimeout(() => i.select(), 30); } },
      { label: 'Delete this bus', icon: 'trash', title: 'Its tracks go straight to the master again', run: () => MV.deleteBus(b.id) },
    ], at);
  }
  function busStrip(b) {
    const s = el('div', 'strip bus');
    s.style.setProperty('--tc', b.color);
    s.dataset.bus = b.id;
    const nm = el('div', 'strip-name');
    const ico = el('span', 'strip-ico');
    ico.innerHTML = MV.icon('group', 15);
    nm.append(ico, el('span', 'strip-nm', b.name));
    const n = S.P.tracks.filter((t) => t.out === b.id).length, sn = S.P.tracks.filter((t) => (t.sends || {})[b.id] > 0).length;
    nm.title = `Bus "${b.name}": ${n} track${n === 1 ? '' : 's'} routed here, ${sn} sending to it. Right-click to rename or delete.`;
    nm.addEventListener('contextmenu', (e) => { e.preventDefault(); busMenu(b, { x: e.clientX, y: e.clientY }); });
    const more = el('button', 'mini');
    more.innerHTML = MV.icon('more', 14);
    more.title = 'Rename or delete the bus';
    more.addEventListener('click', (e) => { e.stopPropagation(); const r = more.getBoundingClientRect(); busMenu(b, { x: r.left, y: r.bottom + 4 }); });
    nm.append(more);
    s.append(nm);
    const btns = el('div', 'strip-ms');
    const tag = el('span', 'bus-tag', 'BUS');
    tag.title = 'A bus: a group of tracks with one fader and shared effects';
    const mb = el('button', 'ms m' + (b.mute ? ' on' : ''), 'M');
    mb.title = 'Mute the bus';
    mb.addEventListener('click', () => { change(() => { b.mute = !b.mute; }, false); afterMix(); });
    btns.append(tag, mb);
    s.append(btns);
    s.append(fxChain(b, 'popover'));
    const panRow = el('div', 'strip-pan');
    const panTxt = (v) => (Math.abs(v) < 1 ? 'C' : v < 0 ? 'L ' + Math.round(-v) : 'R ' + Math.round(v));
    const panVal = el('span', 'pan-val num', panTxt(Math.round((b.pan || 0) * 100)));
    panRow.append(rotary('Pan', Math.round((b.pan || 0) * 100), -100, 100, (v) => { b.pan = v / 100; panVal.textContent = panTxt(v); liveMix(); }, (v) => (Math.abs(v) < 1 ? 'centre' : v < 0 ? Math.round(-v) + ' % left' : Math.round(v) + ' % right'), 'Pan: left or right', 30), panVal);
    s.append(panRow);
    s.append(faderBlock(b.vol, (v) => { b.vol = v; liveMix(); }, 'Volume of the bus ' + b.name, 'bus:' + b.id));
    return s;
  }

  function masterStrip() {
    const s = el('div', 'strip master');
    s.style.setProperty('--tc', 'var(--accent)');
    const nm = el('div', 'strip-name');
    const ico = el('span', 'strip-ico');
    ico.innerHTML = MV.icon('volume2', 15);
    nm.append(ico, el('span', 'strip-nm', 'Master'));
    nm.title = 'Master: the whole song, as it is exported';
    s.append(nm);
    const lim = el('div', 'strip-note', 'Limiter');
    lim.id = 'limNote';
    lim.title = 'The limiter keeps the mix under 0 dB so it never clips. When it works hard it shows how many dB it takes off: turn some tracks down for a cleaner sound.';
    s.append(lim);
    // loudness of the song as it plays (EBU R128): momentary and integrated
    const lu = el('button', 'strip-lufs num');
    lu.id = 'lufsNote';
    lu.title = 'Loudness (LUFS, EBU R128): M is the last 0.4 s, I the whole time since you started or reset it. Click for the analyzer.';
    lu.innerHTML = '<span>LUFS</span><b class="lufs-m">–</b><span class="lufs-i">I –</span>';
    lu.addEventListener('click', () => MV.openAnalyzer());
    s.append(lu);
    const G = S.player.G;
    if (G && G.startLoudness) G.startLoudness(MV.showLoudness);
    const fb = faderBlock(S.P.master, (v) => { S.P.master = v; liveMix(); $('#masterVol').value = Math.round(v * 100); }, 'Master volume: the whole song', 'master');
    s.append(fb);
    return s;
  }

  const fmtLu = (v) => (Number.isFinite(v) && v > -70 ? v.toFixed(1) : '–');
  MV.showLoudness = (d) => {
    const n = document.getElementById('lufsNote');
    if (n) { n.querySelector('.lufs-m').textContent = fmtLu(d.m); n.querySelector('.lufs-i').textContent = 'I ' + fmtLu(d.i); }
    const a = document.getElementById('anLufs');
    if (a) {
      a.querySelector('[data-k="m"]').textContent = fmtLu(d.m);
      a.querySelector('[data-k="s"]').textContent = fmtLu(d.s);
      a.querySelector('[data-k="i"]').textContent = fmtLu(d.i);
      a.querySelector('[data-k="p"]').textContent = Number.isFinite(d.peak) ? d.peak.toFixed(1) : '–';
    }
  };
  // ---------- Master analyzer: spectrum, loudness, peak, limiter and glue ----------
  MV.openAnalyzer = () => {
    const body = MV.dialog('Master analyzer', 760);
    body.classList.add('an-win');
    const G = S.player.G || (S.player.ensure && S.player.ensure(S.P));
    if (G && G.startLoudness) G.startLoudness(MV.showLoudness);
    const vals = el('div', 'an-vals');
    vals.id = 'anLufs';
    const cell = (k, label, unit, tip) => { const c = el('div', 'an-cell'); c.title = tip; c.append(el('span', 'an-l', label), el('b', 'num', '–'), el('span', 'an-u', unit)); c.querySelector('b').dataset.k = k; return c; };
    vals.append(
      cell('m', 'Momentary', 'LUFS', 'Loudness of the last 0.4 seconds'),
      cell('s', 'Short-term', 'LUFS', 'Loudness of the last 3 seconds'),
      cell('i', 'Integrated', 'LUFS', 'Loudness of everything since you pressed Play or Reset (gated as in EBU R128). Streaming services aim at about −14 LUFS.'),
      cell('p', 'Peak', 'dBFS', 'The highest sample since the last reset'),
    );
    const reset = el('button', 'btn sm', 'Reset');
    reset.title = 'Start measuring the integrated loudness and the peak again';
    reset.addEventListener('click', () => { if (G) G.resetLoudness(); });
    vals.append(reset);
    body.append(vals);
    const cv = el('canvas', 'an-spec');
    cv.width = 1400; cv.height = 420;
    cv.setAttribute('aria-label', 'Spectrum of the master');
    body.append(cv);
    const spec = G && G.spectrumOf ? G.spectrumOf('master') : null;
    const buf = spec ? new Float32Array(spec.frequencyBinCount) : null;
    const W = cv.width, H = cv.height, PADB = 30;
    const xOf = (f) => (Math.log10(f / 20) / 3) * W;
    let raf = 0;
    const draw = () => {
      if (!cv.isConnected) return;
      const g = cv.getContext('2d');
      g.clearRect(0, 0, W, H);
      g.strokeStyle = cssColor('--line'); g.fillStyle = cssColor('--faint'); g.font = '22px Inter, sans-serif'; g.lineWidth = 1;
      for (const f of [30, 50, 100, 200, 500, 1000, 2000, 5000, 10000]) { const x = xOf(f); g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H - PADB); g.stroke(); g.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), x + 5, H - 8); }
      for (const d of [-12, -24, -36, -48, -60, -72]) { const y = (-d / 84) * (H - PADB); g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.fillText(d + ' dB', 8, y - 6); }
      if (spec) {
        spec.getFloatFrequencyData(buf);
        const nyq = G.ctx.sampleRate / 2;
        g.beginPath(); g.moveTo(0, H - PADB);
        for (let x = 0; x <= W; x += 3) {
          const f = 20 * Math.pow(1000, x / W);
          const b0 = Math.floor((f / nyq) * buf.length), b1 = Math.max(b0 + 1, Math.floor((20 * Math.pow(1000, (x + 3) / W) / nyq) * buf.length));
          let m = -200; for (let b = b0; b < Math.min(buf.length, b1); b++) if (buf[b] > m) m = buf[b];
          const y = (H - PADB) * (Math.min(84, Math.max(0, -m)) / 84);
          g.lineTo(x, y);
        }
        g.lineTo(W, H - PADB); g.closePath();
        const accent = cssColor('--accent');
        g.fillStyle = accent + '55'; g.fill();
        g.strokeStyle = accent; g.lineWidth = 2; g.stroke();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    // the master's own processing
    const mf = () => Object.assign({ glue: true, ceiling: -1 }, S.P.masterFx);
    const row = el('div', 'an-row');
    const glue = el('button', 'btn sm toggle' + (mf().glue ? ' on' : ''), mf().glue ? 'Glue compressor: on' : 'Glue compressor: off');
    glue.setAttribute('aria-pressed', String(mf().glue));
    glue.title = 'A gentle compressor on the whole mix that holds it together (it also makes it a little louder). Off: the mix goes to the limiter as it is.';
    glue.addEventListener('click', () => { change(() => { S.P.masterFx = Object.assign(mf(), { glue: !mf().glue }); }, false); liveMix(); glue.classList.toggle('on', mf().glue); glue.textContent = mf().glue ? 'Glue compressor: on' : 'Glue compressor: off'; glue.setAttribute('aria-pressed', String(mf().glue)); });
    const ceil = el('label', 'prm');
    const ci = el('input');
    ci.type = 'range'; ci.min = -6; ci.max = -0.1; ci.step = 0.1; ci.value = mf().ceiling;
    ci.setAttribute('aria-label', 'Limiter ceiling');
    const cv2 = el('span', 'prm-v num', mf().ceiling.toFixed(1) + ' dBFS');
    ceil.title = 'Limiter ceiling: the loudest the song may get. −1 dBFS is a safe choice for streaming.';
    ceil.append(el('span', 'prm-l', 'Limiter ceiling'), ci, cv2);
    bindRange(ci, (v) => { S.P.masterFx = Object.assign(mf(), { ceiling: Math.round(Number(v) * 10) / 10 }); cv2.textContent = S.P.masterFx.ceiling.toFixed(1) + ' dBFS'; liveMix(); }, 'mixer');
    const gr = el('span', 'an-gr num', '');
    gr.title = 'How much the limiter takes off right now';
    const tick = () => { if (!gr.isConnected) return; const red = G && G.limiter ? G.limiter.reduction || 0 : 0; gr.textContent = 'Limiter −' + Math.abs(red).toFixed(1) + ' dB'; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    row.append(glue, ceil, gr);
    body.append(row);
    body.append(el('p', 'dlg-text an-note', 'Loudness is measured live while the song plays, from what you hear (after the master volume and limiter). An export of the same part sounds the same.'));
    const foot = el('div', 'dlg-buttons');
    const done = el('button', 'btn primary', 'Done');
    done.addEventListener('click', () => { cancelAnimationFrame(raf); MV.closeDialog(); });
    foot.append(done);
    body.append(foot);
  };

  const toDb = (g) => (g <= 0.0001 ? '−∞ dB' : (20 * Math.log10(g)).toFixed(1) + ' dB');

  const meterBuf = new Float32Array(1024);
  function level(an) {
    if (!an) return 0;
    an.getFloatTimeDomainData(meterBuf);
    let m = 0;
    for (let i = 0; i < an.fftSize; i++) { const v = Math.abs(meterBuf[i]); if (v > m) m = v; }
    return m;
  }
  const smooth = new Map();
  function drawMeter(cv, v, horizontal, key) {
    const prev = smooth.get(key) || 0;
    const val = Math.max(v, prev * 0.9);
    smooth.set(key, val);
    const g = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    g.clearRect(0, 0, w, h);
    const db = 20 * Math.log10(Math.max(val, 1e-5));
    const frac = clamp((db + 48) / 50, 0, 1);
    const grad = horizontal ? g.createLinearGradient(0, 0, w, 0) : g.createLinearGradient(0, h, 0, 0);
    grad.addColorStop(0, '#5fd39a');
    grad.addColorStop(0.75, '#d6c35a');
    grad.addColorStop(1, '#ff6b5e');
    g.fillStyle = grad;
    if (horizontal) g.fillRect(0, 0, w * frac, h);
    else g.fillRect(0, h * (1 - frac), w, h * frac);
  }
  // two bars, left and right, with a peak line that falls slowly
  const meterPeaks = new Map();
  function drawMeterSt(cv, l, r, key) {
    const g = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    g.clearRect(0, 0, w, h);
    const bw = Math.floor((w - 2) / 2);
    [l, r].forEach((v, i) => {
      const k = key + ':' + i;
      const prev = smooth.get(k) || 0;
      const val = Math.max(v, prev * 0.88);
      smooth.set(k, val);
      const frac = (x) => clamp((20 * Math.log10(Math.max(x, 1e-5)) + 48) / 50, 0, 1);
      const pk = Math.max(frac(val), (meterPeaks.get(k) || 0) - 0.006);
      meterPeaks.set(k, pk);
      const x = i * (bw + 2);
      const grad = g.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, '#3fb27f');
      grad.addColorStop(0.72, '#d6c35a');
      grad.addColorStop(0.96, '#ff6b5e');
      g.fillStyle = 'rgba(127,127,127,0.12)';
      g.fillRect(x, 0, bw, h);
      g.fillStyle = grad;
      g.fillRect(x, h * (1 - frac(val)), bw, h * frac(val));
      g.fillRect(x, Math.round(h * (1 - pk)), bw, 2);
      // clipping (0 dBFS or more): a red light at the top stays on for 2.5 s
      const now = performance.now();
      if (v >= 0.999) clipUntil.set(k, now + 2500);
      if ((clipUntil.get(k) || 0) > now) { g.fillStyle = '#ff3b30'; g.fillRect(x, 0, bw, Math.max(4, Math.round(h * 0.04))); }
    });
  }
  const clipUntil = new Map();
  MV.meterClipped = (key) => [0, 1].some((i) => (clipUntil.get(key + ':' + i) || 0) > performance.now());
  MV.updateMeters = () => {
    const G = S.player.G;
    if (!G) return;
    drawMeter($('#masterMeter'), level(G.masterAn), true, 'mh');
    // how hard the limiter works, in the master strip
    const ln = document.getElementById('limNote');
    if (ln && G.limiter) {
      const red = G.limiter.reduction || 0;
      const txt = red < -0.5 ? 'Limiting ' + red.toFixed(1) + ' dB' : 'Limiter';
      if (ln.textContent !== txt) { ln.textContent = txt; ln.classList.toggle('hot', red < -3); }
    }
    for (const m of meterEls) {
      const st = m.id === 'master' ? { an: G.masterAn, anL: G.masterAnL, anR: G.masterAnR } : String(m.id).startsWith('bus:') ? (G.busStrips.get(m.id.slice(4)) || {}) : G.strips.get(m.id) || {};
      if (m.st && st.anL) drawMeterSt(m.cv, level(st.anL), level(st.anR), m.id);
      else drawMeter(m.cv, level(st.an), false, m.id);
    }
  };

  // Uppdatera stegmarkering i trummaskin/piano roll under uppspelning
  MV.updateEditorPlayhead = (step) => {
    const f = S.edit && findClip(S.edit.clipId);
    if (!f) return;
    const { c } = f;
    const inside = S.player.playing && step >= c.start && step < c.start + c.length;
    if (seqCells) {
      const ps = inside ? Math.floor((((step - c.start + c.offset) % c.patLen) + c.patLen) % c.patLen) : -1;
      if (seqCells.__ps !== ps) {
        seqCells.forEach(({ i, cell }) => cell.classList.toggle('now', i === ps));
        seqCells.__ps = ps;
      }
    }
    if (prState && prState.c === c) {
      prState.ph.hidden = !inside;
      if (inside) {
        const L = prState.L;
        const local = (((step - c.start + c.offset) % L) + L) % L;
        prState.ph.style.left = local * prState.sw + 'px';
        // Follow: the piano roll keeps the playhead in view too (a page at a time, so the notes stay still)
        if (S.follow && performance.now() > (S.followHold || 0)) {
          const body = prState.body || (prState.body = document.querySelector('.pr-body'));
          if (body && body.isConnected) {
            const x = local * prState.sw;
            const keys = 56;
            const viewW = body.clientWidth - keys;
            if (viewW > 80 && (x < body.scrollLeft || x > body.scrollLeft + viewW - 24)) body.scrollLeft = Math.max(0, x - 24);
          }
        }
      }
    }
  };

  // =====================================================================
  // INSPEKTÖR
  // =====================================================================
  function bindRange(input, set, source) {
    let before = null;
    const start = () => { if (before == null) before = snapshot(); };
    // 1.18: a double-click puts a slider back to its normal value (data-reset), as one undo step
    if (input.dataset.reset != null) {
      input.addEventListener('dblclick', () => {
        start();
        input.value = input.dataset.reset;
        input.dispatchEvent(new Event('input'));
        input.dispatchEvent(new Event('change'));
      });
      if (!/double-click/i.test(input.title || '')) input.title = (input.title ? input.title + ' · ' : '') + 'Double-click to reset';
    }
    input.addEventListener('pointerdown', start);
    input.addEventListener('keydown', start);
    input.addEventListener('input', () => { start(); set(Number(input.value)); });
    input.addEventListener('change', () => {
      commit(before);
      before = null;
      if (source !== 'mixer') renderMixer();
      if (source !== 'inspector') renderInspector();
      if (source !== 'timeline') renderTimeline();
      if (source === 'editor') renderTimeline();
    });
  }
  MV.bindRange = bindRange;

  // what each inspector setting does, shown when the pointer rests on it
  const ROW_TIPS = {
    Volume: 'How loud this is', Pan: 'Left or right in the stereo picture', Name: 'The name shown on the track and in the mixer',
    Sound: 'The instrument preset. Picking one replaces the settings below.', Waveform: 'The basic tone: Saw is bright, Square is hollow, Triangle is soft, Sine is pure',
    Voices: 'More voices, slightly detuned, make a wider and thicker sound', Detune: 'How far the voices are pulled apart, in cents',
    Octave: 'Plays every note this many octaves higher or lower', Sub: 'Adds a sine one octave below, for weight in the low end',
    Cutoff: 'Filter brightness: lower is darker and softer', Resonance: 'A peak at the cutoff that makes the filter sing',
    'Filter-env': 'How much the filter opens at the start of each note', Attack: 'How quickly each note fades in', Decay: 'How quickly a note falls to the sustain level',
    Sustain: 'The level a held note stays at', Release: 'How long a note rings after it ends', Reverb: 'How much room sound is added',
    Delay: 'How much echo is added', Pump: 'Ducks the sound on every beat, like sidechain to the kick', Swing: 'Delays every second sixteenth for a looser groove',
    Pitch: 'Tune the sound up or down in semitones', Color: 'The colour of the track and its clips', Key: 'The song key; the sampler can match sounds to it',
    Mode: 'How the pads play the slices', Reverse: 'Plays the sound backwards', Loop: 'Repeats the sound while the clip lasts',
  };
  const rowTip = (label) => ROW_TIPS[label] || ROW_TIPS[String(label).split(' ')[0]] || label;
  function rangeRow(label, value, min, max, step, fmt, set) {
    const r = el('div', 'row');
    r.title = rowTip(label);
    r.append(el('label', null, label));
    const i = el('input');
    i.setAttribute('aria-label', label);
    i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = value;
    const v = el('span', 'val', fmt(value));
    bindRange(i, (x) => { set(x); v.textContent = fmt(x); }, 'inspector');
    r.append(i, v);
    return r;
  }
  function fieldRow(label, ctrl) {
    const r = el('div', 'row two');
    if (!ctrl.title) r.title = rowTip(label);
    if (ctrl.matches && ctrl.matches('input, select, button') && !ctrl.getAttribute('aria-label')) ctrl.setAttribute('aria-label', label);
    r.append(el('label', null, label), ctrl);
    return r;
  }
  function switchEl(on, set) {
    const b = el('button', 'switch' + (on ? ' on' : ''));
    b.setAttribute('role', 'switch');
    b.setAttribute('aria-checked', String(!!on));
    b.addEventListener('click', () => change(() => set(!on)));
    return b;
  }
  function textInput(value, set) {
    const i = el('input');
    i.type = 'text';
    i.value = value;
    i.addEventListener('change', () => change(() => set(i.value.trim())));
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); e.stopPropagation(); });
    return i;
  }
  function numInput(value, min, max, step, set) {
    const i = el('input');
    i.type = 'number'; i.min = min; i.max = max; i.step = step; i.value = value;
    i.addEventListener('change', () => {
      const v = Number(i.value);
      if (!Number.isFinite(v)) return renderInspector();
      const c = clamp(v, min, max);
      if (c !== v) MV.toast(`This goes from ${min} to ${max}, so it is set to ${c}.`, 3500);
      change(() => set(c));
    });
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') i.blur(); e.stopPropagation(); });
    return i;
  }
  let closedSecs = new Set();
  try { closedSecs = new Set(JSON.parse(localStorage.getItem('mv:closedSecs') || '[]')); } catch (e) { /* ok */ }
  function sec(title, ...kids) {
    const s = el('div', 'sec' + (title && closedSecs.has(title) ? ' closed' : ''));
    if (title) {
      const h = el('h3', null, title);
      h.insertAdjacentHTML('beforeend', MV.icon('chevDown', 15));
      h.title = 'Click to collapse or expand';
      h.addEventListener('click', () => {
        s.classList.toggle('closed');
        if (s.classList.contains('closed')) closedSecs.add(title);
        else closedSecs.delete(title);
        try { localStorage.setItem('mv:closedSecs', JSON.stringify([...closedSecs])); } catch (e) { /* ok */ }
      });
      s.append(h);
    }
    kids.forEach((k) => k && s.append(k));
    return s;
  }
  function head(color, icon, title, sub, img) {
    const h = el('div', 'ins-head');
    h.style.setProperty('--tc', color);
    const i = el('div', 'ins-ico');
    setIco(i, img || null, icon, 18);
    const tx = el('div');
    tx.style.minWidth = '0';
    tx.append(el('div', 'ins-title', title), el('div', 'ins-sub', sub));
    h.append(i, tx);
    return h;
  }

  function renderInspector() {
    document.querySelectorAll('[data-rtab]').forEach((b) => b.classList.toggle('on', b.dataset.rtab === S.rtab));
    const root = $('#inspector');
    root.innerHTML = '';
    if (S.rtab === 'clip') inspClip(root);
    else if (S.rtab === 'track') inspTrack(root);
    else inspProject(root);
  }
  MV.renderInspector = renderInspector;

  function inspClip(root) {
    const id = S.sel.size === 1 ? [...S.sel][0] : S.edit && S.edit.clipId;
    const f = id && findClip(id);
    if (!f) {
      root.append(el('div', 'empty-msg', S.sel.size > 1 ? `${S.sel.size} clips selected. Ctrl+D duplicates, Delete removes them.` : 'Select a clip in the timeline to see its settings.'));
      return;
    }
    const { t, c } = f;
    root.append(head(t.color, typeIcon(t), c.name || t.name, t.name, MV.trackImg(t)));
    root.append(sec('Clip',
      fieldRow('Name', textInput(c.name || '', (v) => { c.name = v; })),
      fieldRow('Start (bar)', numInput(+(c.start / SPB + 1).toFixed(2), 1, 999, 0.25, (v) => { c.start = Math.round((v - 1) * SPB); })),
      fieldRow('Length (bars)', numInput(+(c.length / SPB).toFixed(2), 0.25, 256, 0.25, (v) => { c.length = Math.max(1, Math.round(v * SPB)); })),
    ));
    if (t.type === 'synth' || t.type === 'sampler') {
      const s = selectEl([[16, '1 bar'], [32, '2 bars'], [64, '4 bars'], [128, '8 bars'], [256, '16 bars']], c.loopLen);
      s.addEventListener('change', () => change(() => { c.loopLen = Number(s.value); }));
      root.append(sec('Pattern', fieldRow('Repeat every', s), el('div', 'note', `${c.notes.length} notes. Edit them in the piano roll below.`)));
    }
    if (t.type === 'drums') {
      const hits = c.pattern.reduce((a, r) => a + r.filter(Boolean).length, 0);
      root.append(sec('Pattern', el('div', 'note', `${hits} hits in a 16-step pattern that repeats through the clip.`)));
    }
    if (t.type === 'audio') {
      root.append(sec('Playback',
        rangeRow('Volume', Math.round(20 * Math.log10(c.gain || 1)), -24, 12, 1, (v) => (v > 0 ? '+' : '') + v + ' dB', (v) => { c.gain = Math.pow(10, v / 20); }),
        fieldRow('Follow tempo', switchEl(c.stretch, (v) => { c.stretch = v; MV.prepareStretches(S.P); })),
        fieldRow('Keep pitch', switchEl(c.keepPitch !== false, (v) => { c.keepPitch = v; MV.prepareStretches(S.P); })),
        fieldRow('Original BPM', numInput(c.origBpm, 40, 240, 1, (v) => { c.origBpm = v; })),
        fieldRow('Loop', switchEl(c.loop, (v) => { c.loop = v; })),
        el('div', 'note', 'Follow tempo fits the loop to the song tempo. With Keep pitch it sounds the same in pitch; otherwise it gets higher when it plays faster, like a turntable.'),
      ));
    }
    const br = el('div', 'btn-row');
    const dup = el('button', 'btn', 'Duplicate');
    dup.addEventListener('click', () => { S.sel = new Set([c.id]); MV.duplicateSelectedClips(); });
    const del = el('button', 'btn danger', 'Delete');
    del.addEventListener('click', () => { S.sel = new Set([c.id]); MV.deleteSelectedClips(); });
    br.append(dup, del);
    root.append(br);
  }

  function inspTrack(root) {
    const t = (S.trackId && findTrack(S.trackId)) || (S.edit && findTrack(S.edit.trackId));
    if (!t) {
      root.append(el('div', 'empty-msg', 'Select a track.'));
      return;
    }
    root.append(head(t.color, typeIcon(t), t.name, typeName(t)));
    const heroImg = MV.trackImg(t);
    if (heroImg) {
      const hero = el('div', 'ins-hero');
      hero.style.setProperty('--tc', t.color);
      const im = el('img');
      im.src = heroImg;
      im.alt = t.type === 'drums' ? 'Drum machine' : t.preset;
      im.draggable = false;
      hero.append(im);
      if (t.type === 'synth') {
        hero.title = 'Preview';
        hero.addEventListener('click', () => [57, 60, 64].forEach((p) => S.player.previewNote(S.P, t, p, 0.6)));
      } else if (t.kit && t.kit[0]) {
        hero.title = 'Preview';
        hero.addEventListener('click', () => S.player.previewKit(S.P, t, t.kit[0]));
      }
      root.append(hero);
    }
    const sw = el('div', 'swatches');
    MV.COLORS.forEach((col) => {
      const b = el('button', 'sw' + (t.color === col ? ' on' : ''));
      b.style.background = col;
      b.title = 'Color';
      b.addEventListener('click', () => change(() => { t.color = col; }));
      sw.append(b);
    });
    root.append(sec('General', fieldRow('Name', textInput(t.name, (v) => { if (v) t.name = v.slice(0, 40); })), fieldRow('Color', sw)));
    const msRow = el('div', 'ins-ms');
    const mBtn = el('button', 'btn sm' + (t.mute ? ' on warn' : ''));
    mBtn.innerHTML = '<span class="ms m' + (t.mute ? ' on' : '') + '">M</span><span>Mute</span>';
    mBtn.title = 'Mute: silence this track';
    mBtn.addEventListener('click', () => { change(() => { t.mute = !t.mute; }, false); afterMix(); });
    const sBtn = el('button', 'btn sm' + (t.solo ? ' on' : ''));
    sBtn.innerHTML = '<span class="ms s' + (t.solo ? ' on' : '') + '">S</span><span>Solo</span>';
    sBtn.title = 'Solo: hear only this track (and other soloed tracks)';
    sBtn.addEventListener('click', () => { change(() => { t.solo = !t.solo; }, false); afterMix(); });
    msRow.append(mBtn, sBtn);
    root.append(sec('Playback',
      rangeRow('Volume', Math.round(t.vol * 100), 0, 120, 1, (v) => toDb(v / 100), (v) => { t.vol = v / 100; liveMix(); }),
      rangeRow('Pan', Math.round(t.pan * 100), -100, 100, 1, (v) => (v === 0 ? 'C' : v < 0 ? 'L ' + -v : 'R ' + v), (v) => { t.pan = v / 100; liveMix(); }),
      msRow,
    ));
    const fxs = sec('Effects', fxChain(t, 'inline'));
    root.append(fxs);
    if (t.type === 'synth') {
      const s = t.synth;
      const pre = selectEl(Object.keys(MV.SYNTH_PRESETS).map((k) => [k, k]), t.preset);
      pre.addEventListener('change', () => change(() => { t.preset = pre.value; t.synth = { ...MV.SYNTH_PRESETS[pre.value] }; }));
      const wave = selectEl([['sawtooth', 'Saw'], ['square', 'Square'], ['triangle', 'Triangle'], ['sine', 'Sine']], s.wave);
      wave.addEventListener('change', () => change(() => { s.wave = wave.value; }));
      const tryBtn = el('button', 'btn', 'Preview');
      tryBtn.title = 'Play a chord with this sound';
      tryBtn.addEventListener('click', () => {
        [57, 60, 64].forEach((p) => S.player.previewNote(S.P, t, p, 0.6));
      });
      root.append(sec('Instrument',
        fieldRow('Sound', pre),
        fieldRow('Waveform', wave),
        rangeRow('Voices', s.voices, 1, 4, 1, (v) => String(v), (v) => { s.voices = v; }),
        rangeRow('Detune', s.detune, 0, 40, 1, (v) => v + ' c', (v) => { s.detune = v; }),
        rangeRow('Sub', Math.round(s.sub * 100), 0, 100, 1, (v) => v + ' %', (v) => { s.sub = v / 100; }),
        rangeRow('Octave', s.octave || 0, -2, 2, 1, (v) => (v > 0 ? '+' : '') + v, (v) => { s.octave = v; }),
        el('div', 'btn-row', null),
      ));
      root.lastChild.lastChild.append(tryBtn);
      const logF = (v) => Math.round(40 * Math.pow(400, v / 1000));
      const invF = (f) => Math.round(1000 * Math.log(f / 40) / Math.log(400));
      root.append(sec('Filter',
        rangeRow('Cutoff', invF(s.cutoff), 0, 1000, 1, (v) => logF(v) + ' Hz', (v) => { s.cutoff = logF(v); }),
        rangeRow('Resonance', s.reso, 0, 18, 0.5, (v) => String(v), (v) => { s.reso = v; }),
        rangeRow('Filter-env', s.envAmt, 0, 6000, 50, (v) => v + ' Hz', (v) => { s.envAmt = v; }),
      ));
      const ms = (v) => (v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(2) + ' s');
      root.append(sec('Envelope',
        rangeRow('Attack', s.attack, 0.001, 2, 0.001, ms, (v) => { s.attack = v; }),
        rangeRow('Decay', s.decay, 0.01, 3, 0.01, ms, (v) => { s.decay = v; }),
        rangeRow('Sustain', Math.round(s.sustain * 100), 0, 100, 1, (v) => v + ' %', (v) => { s.sustain = v / 100; }),
        rangeRow('Release', s.release, 0.01, 4, 0.01, ms, (v) => { s.release = v; }),
      ));
    }
    if (t.type === 'sampler') {
      const s = t.sampler;
      const openBtn = el('button', 'btn primary', 'Open in the sampler');
      openBtn.addEventListener('click', () => { S.trackId = t.id; MV.setView('sampler'); });
      const modeSel = selectEl([['chop', 'Chop'], ['keys', 'Melodic'], ...(s.mode === 'multi' ? [['multi', 'Instrument']] : [])], s.mode);
      modeSel.disabled = s.mode === 'multi';
      modeSel.addEventListener('change', () => change(() => { s.mode = modeSel.value; s.gate = s.mode !== 'chop'; }));
      root.append(sec('Sampler',
        fieldRow('Sound', el('div', 'ins-sub', pretty(s.name || 'No sound yet'))),
        fieldRow('Mode', modeSel),
        rangeRow('Pitch', s.pitch || 0, -24, 24, 1, (v) => (v > 0 ? '+' : '') + v + ' st', (v) => { s.pitch = v; }),
        rangeRow('Volume', Math.round((s.gain || 1) * 100), 0, 200, 1, (v) => v + ' %', (v) => { s.gain = v / 100; }),
        rangeRow('Attack', s.attack || 0.003, 0.001, 1, 0.001, (v) => Math.round(v * 1000) + ' ms', (v) => { s.attack = v; }),
        rangeRow('Release', s.release || 0.06, 0.01, 3, 0.01, (v) => (v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(2) + ' s'), (v) => { s.release = v; }),
        s.mode !== 'multi' ? fieldRow('Reverse', switchEl(!!s.reverse, (v) => { s.reverse = v; })) : null,
        s.mode === 'chop' ? fieldRow('Hold all pads', switchEl(!!s.gate, (v) => { s.gate = v; })) : null,
        s.mode === 'chop' ? el('div', 'note', `${(s.slices || []).length} slices on C4 and up. Hold: a slice stops when you let go of the key.`) : null,
        s.mode !== 'multi' ? el('div', 'btn-row', null) : null,
      ));
      if (s.mode !== 'multi') root.lastChild.lastChild.append(openBtn);
    }
    if (t.type === 'drums') {
      root.append(sec('Drum kit', el('div', 'note', `${t.kit.length} sounds: ${t.kit.map((k) => k.name).join(', ')}. Drag a sound from the library onto the drum editor to add more.`)));
    }
    const br = el('div', 'btn-row');
    const del = el('button', 'btn danger', 'Delete track');
    del.title = 'Remove this track and its clips from the song (Ctrl+Z brings it back)';
    del.addEventListener('click', () => deleteTrack(t));
    br.append(del);
    root.append(br);
  }

  function inspProject(root) {
    const P = S.P;
    root.append(head(cssColor('--accent'), 'note', P.name, S.filePath ? S.filePath.split(/[\\/]/).pop() : 'Not saved yet'));
    const key = selectEl(MV.KEYS.map((k) => [k, k]), P.key);
    key.addEventListener('change', () => change(() => { P.key = key.value; }));
    root.append(sec('Project',
      fieldRow('Name', textInput(P.name, (v) => { if (v) P.name = v.slice(0, 60); })),
      fieldRow('Tempo (BPM)', numInput(P.bpm, 40, 240, 1, (v) => MV.setBpm(v, true))),
      fieldRow('Key', key),
      rangeRow('Swing', Math.round(P.swing * 100), 0, 60, 1, (v) => v + ' %', (v) => { P.swing = v / 100; }),
      rangeRow('Master volume', Math.round(P.master * 100), 0, 120, 1, (v) => toDb(v / 100), (v) => { P.master = v / 100; liveMix(); $('#masterVol').value = v; }),
    ));
    const end = MV.songEnd(P);
    const secs = end * 60 / P.bpm / 4;
    root.append(sec('Song', el('div', 'note', `${P.tracks.length} tracks · ${P.tracks.reduce((a, t) => a + t.clips.length, 0)} clips · ${Math.ceil(end / SPB)} bars · ${Math.floor(secs / 60)} min ${Math.round(secs % 60)} s`)));
    const br = el('div', 'btn-row');
    const ex = el('button', 'btn primary', 'Export…');
    ex.title = 'WAV, MP3, stems or MIDI (Ctrl+E)';
    ex.addEventListener('click', () => MV.exportSong());
    const sv = el('button', 'btn', 'Save');
    sv.title = 'Save the project (Ctrl+S)';
    sv.addEventListener('click', () => MV.saveProject(false));
    br.append(ex, sv);
    root.append(br);
  }

  MV.setBpm = (v, inChange) => {
    const bpm = clamp(Math.round(Number(v) || 120), 40, 240);
    if (Math.round(Number(v)) !== bpm) MV.toast(`The tempo goes from 40 to 240 BPM, so it is set to ${bpm} BPM.`, 3500);
    const apply = () => { S.P.bpm = bpm; };
    if (inChange) apply();
    else change(apply);
    const G = S.player.G;
    MV.prepareStretches(S.P);
    if (G) {
      G.setTempo(bpm);
      for (const s of G.sources) {
        if (s.__clip && s.__clip.stretch) s.playbackRate.value = bpm / (s.__clip.origBpm || bpm);
      }
    }
  };
})(window.MV);
