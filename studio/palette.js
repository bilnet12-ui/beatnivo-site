'use strict';
// Search (Ctrl+K): type a few letters to find any command, track, sound or lesson, and press Enter.
// Also the Help menu and the keyboard shortcut sheet.

(function (MV) {
  const S = MV.S;
  const $ = (s) => document.querySelector(s);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const click = (sel) => () => { const b = $(sel); if (b) b.click(); };
  const store = {
    get() { try { return JSON.parse(localStorage.getItem('mv:palRecent') || '[]'); } catch (e) { return []; } },
    set(v) { try { localStorage.setItem('mv:palRecent', JSON.stringify(v.slice(0, 6))); } catch (e) { /* ok */ } },
  };

  // ---------- what can be found ----------
  // keys: extra words that find the command, also a few Swedish ones
  function commands() {
    const P = S.P;
    const L = MV.layout || {};
    const list = [];
    const add = (group, label, run, o = {}) => list.push({ id: o.id || group + ':' + label, group, label, run, kbd: o.kbd || '', keys: o.keys || '', icon: o.icon || '', sub: o.sub || '' });
    // playback
    add('Play', S.player.playing ? 'Pause' : 'Play', () => MV.togglePlay(), { id: 'play', kbd: 'Space', keys: 'start spela', icon: 'play' });
    add('Play', 'Stop', click('#stopBtn'), { keys: 'stoppa', icon: 'stop' });
    add('Play', 'Go to the start', () => { S.player.seek(0); $('#tlScroll').scrollLeft = 0; }, { kbd: 'Home', keys: 'beginning början', icon: 'toStart' });
    add('Play', 'Record', () => MV.live.setArmed(!S.rec.armed), { kbd: 'R', keys: 'spela in recording', icon: 'record' });
    add('Play', (S.player.metronome ? 'Turn off' : 'Turn on') + ' the metronome', click('#metroBtn'), { id: 'metronome', keys: 'click metronom', icon: 'metro' });
    add('Play', (P && P.loop.on ? 'Turn off' : 'Turn on') + ' the loop', () => MV.change(() => { P.loop.on = !P.loop.on; }), { id: 'loop', kbd: 'Ctrl+L', keys: 'repeat cycle loopa', icon: 'loop' });
    add('Play', 'Silence all notes', () => { MV.live.allOff(); if (S.player.G) S.player.G.stopAll(S.player.ctx.currentTime); }, { kbd: 'Esc', keys: 'panic stuck hanging tyst', icon: 'volume' });
    // add things
    add('Add', 'Add a drum track', () => MV.addTrack('drums', { color: '#f08a6c' }), { keys: 'beat drums trummor trumspår', icon: 'drums' });
    add('Add', 'Add a sampler track', () => MV.newSamplerTrack(), { keys: 'chop pads sampla', icon: 'sampler' });
    add('Add', 'Add an audio track', () => MV.addTrack('audio', { color: '#5fb8e9' }), { keys: 'loops vocals ljudspår', icon: 'audio' });
    Object.keys(MV.SYNTH_PRESETS || {}).forEach((p, i) => add('Add', 'Add a synth: ' + p, () => MV.addTrack('synth', { preset: p, color: MV.COLORS[(i + 1) % MV.COLORS.length] }), { keys: 'instrument synth melody piano roll ' + p, icon: 'synth' }));
    add('Add', 'Import sounds…', click('#importBtn'), { keys: 'audio files wav mp3 importera', icon: 'upload' });
    // views
    add('View', 'Editor: piano roll or drum grid', () => MV.showEditor(), { kbd: 'F1', keys: 'notes edit', icon: 'pianoRoll' });
    add('View', 'Sampler', () => MV.setView('sampler'), { kbd: 'F2', keys: 'pads chop', icon: 'sampler' });
    add('View', 'Mixer', () => MV.showMixer(), { kbd: 'F3', keys: 'volume eq effects mix mixa', icon: 'mixer' });
    add('View', (L.leftOpen ? 'Hide' : 'Show') + ' the library', () => MV.setPanel('left'), { id: 'panel-left', kbd: 'Ctrl+B', keys: 'sounds bibliotek', icon: 'library' });
    add('View', (L.rightOpen ? 'Hide' : 'Show') + ' the inspector', () => MV.setPanel('right'), { id: 'panel-right', kbd: 'I', keys: 'details properties', icon: 'panelRight' });
    add('View', (L.bottomOpen ? 'Hide' : 'Show') + ' the bottom panel', () => MV.setPanel('bottom'), { id: 'panel-bottom', kbd: 'Ctrl+J', keys: 'editor mixer panel', icon: 'panelBottom' });
    add('View', 'Show the whole song', () => MV.fitSong(), { keys: 'zoom fit overview', icon: 'fit' });
    add('View', 'Zoom in', () => MV.zoomBy(1.4), { kbd: '+', icon: 'zoomIn' });
    add('View', 'Zoom out', () => MV.zoomBy(1 / 1.4), { kbd: '−', icon: 'zoomOut' });
    (MV.THEMES || ['light', 'dark']).forEach((th) => add('View', (MV.THEME_NAME ? MV.THEME_NAME[th] : th) + ' theme', () => MV.setTheme(th), { keys: 'theme colour color dark light graphite grey mörkt ljust', icon: 'sun' }));
    // tools
    add('Tools', 'Select tool', () => { S.tool = 'select'; MV.renderTop(); }, { kbd: 'V or 1', keys: 'pointer move', icon: 'cursor' });
    add('Tools', 'Draw tool', () => { S.tool = 'pencil'; MV.renderTop(); }, { kbd: 'B or 2', keys: 'pencil create', icon: 'pencil' });
    add('Tools', 'Erase tool', () => { S.tool = 'erase'; MV.renderTop(); }, { kbd: 'E or 3', keys: 'delete remove sudda', icon: 'eraser' });
    add('Tools', 'Split tool', () => { S.tool = 'split'; MV.renderTop(); }, { kbd: 'C or 4', keys: 'cut scissors klipp', icon: 'scissors' });
    add('Tools', 'Computer keyboard ' + (S.kbdPlay ? 'off' : 'on') + ' (play notes with A to L)', () => MV.setKbdPlay(!S.kbdPlay), { id: 'kbd-play', kbd: 'M', keys: 'typing piano qwerty tangentbord', icon: 'keyboard' });
    add('Tools', 'Split a clip into stems…', click('#stemsBtn'), { keys: 'vocals drums bass separate stems', icon: 'stems' });
    // edit
    add('Edit', 'Undo', () => MV.undo(), { kbd: 'Ctrl+Z', keys: 'ångra', icon: 'undo' });
    add('Edit', 'Redo', () => MV.redo(), { kbd: 'Ctrl+Y', icon: 'redo' });
    add('Edit', 'Duplicate the selected clips', () => MV.duplicateSelectedClips(), { kbd: 'Ctrl+D', keys: 'copy kopiera', icon: 'copy' });
    add('Edit', 'Delete the selected clips', () => MV.deleteSelectedClips(), { kbd: 'Del', keys: 'remove ta bort', icon: 'trash' });
    // song and files
    add('Song', 'Save', () => MV.saveProject(false), { kbd: 'Ctrl+S', keys: 'spara', icon: 'save' });
    add('Song', 'Save as…', () => MV.saveProject(true), { kbd: 'Ctrl+Shift+S', icon: 'save' });
    add('Song', 'Open…', () => MV.openProject(), { kbd: 'Ctrl+O', keys: 'öppna', icon: 'folder' });
    add('Song', 'New project', () => MV.newSong(false), { kbd: 'Ctrl+N', keys: 'nytt', icon: 'newFile' });
    add('Song', 'Rename the song…', click('#projName'), { keys: 'name title döp', icon: 'pencil' });
    add('Song', 'Export…', () => MV.exportSong(), { kbd: 'Ctrl+E', keys: 'exportera bounce render', icon: 'export' });
    add('Song', 'Export as WAV', () => MV.exportSong({ format: 'wav', bits: 16 }), { keys: 'wave exportera', icon: 'export' });
    add('Song', 'Export as MP3', () => MV.exportSong({ format: 'mp3', kbps: 320 }), { keys: 'exportera share', icon: 'export' });
    add('Song', 'Export stems (one WAV per track)', () => MV.exportSong({ format: 'stems', bits: 24 }), { keys: 'tracks multitrack exportera', icon: 'export' });
    add('Song', 'Export MIDI', () => MV.exportSong({ format: 'midi' }), { keys: 'notes exportera', icon: 'export' });
    add('Song', 'Backups…', () => MV.openBackups(), { keys: 'history restore säkerhetskopia', icon: 'backups' });
    add('Song', 'Home: the start screen', () => MV.startScreen.show(), { keys: 'home start screen templates mallar hem', icon: 'house' });
    add('View', 'Library: Browse mode (wider, to find sounds)', () => MV.setLibMode('browse'), { keys: 'library browse wide bibliotek bredare leta ljud', icon: 'maxi' });
    add('View', 'Library: Compact mode (narrow, to make music)', () => MV.setLibMode('compact'), { keys: 'library compact narrow bibliotek smal kompakt', icon: 'mini' });
    add('View', 'Library: pin or unpin', () => document.querySelector('#pinLeft').click(), { keys: 'library pin unpin float overlay bibliotek nål lås', icon: 'pin' });
    add('View', 'Full screen for the bottom panel', () => MV.setBottomFull(), { keys: 'editor sampler mixer maximize helskärm', icon: 'expand' });
    add('View', 'Track height…', () => MV.menu(document.querySelector('#rowHBtn') || document.querySelector('#tbMore'), MV.rowHItems()), { keys: 'rows small large spårhöjd', icon: 'rows' });
    add('Song', 'Settings…', () => MV.openSettings(), { keys: 'preferences options inställningar count-in output', icon: 'settings' });
    // mixing and the master
    if (MV.openAnalyzer) add('Mix', 'Loudness and spectrum of the master (LUFS)', () => MV.openAnalyzer(), { id: 'analyzer', keys: 'lufs loudness meter limiter spectrum analyser analyzer', icon: 'mixer' });
    if (MV.addBus) add('Mix', 'Add a bus', () => { MV.addBus(); MV.showMixer(); }, { id: 'add-bus', keys: 'group aux send buss', icon: 'mixer' });
    if (MV.openEq) add('Mix', 'EQ of the selected track', () => { const t = P && P.tracks.find((x) => x.id === S.trackId); if (t) MV.openEq(t); else MV.toast('Choose a track first', 1600); }, { id: 'eq-track', keys: 'equalizer equaliser frequency', icon: 'mixer' });
    if (MV.saveProject) add('Song', 'Collect all and save', () => MV.saveProject(false, { collectAll: true }), { id: 'collect-all', keys: 'collect copy sounds portable samla', icon: 'save' });
    // workspaces (Studio and Professional)
    if (MV.workspaceItems) {
      for (const it of MV.workspaceItems()) {
        if (it.header || !it.run) continue;
        const label = it.label.replace(/^[✓\u2003]\s*/, '').trim();
        add('Workspaces', /…$/.test(label) ? label : 'Workspace: ' + label, it.run, { keys: 'workspace layout arbetsyta panels', icon: 'panelBottom' });
      }
      if (S.mode !== 'essential') add('Help', 'Your own keyboard shortcuts…', () => MV.openShortcutEditor(), { id: 'shortcut-editor', keys: 'keys hotkeys remap customize kortkommandon', icon: 'keyboard' });
    }
    // help
    add('Help', 'Keyboard shortcuts', () => MV.showShortcuts(), { kbd: '?', keys: 'keys hotkeys kortkommandon', icon: 'keyboard' });
    for (const l of (MV.tutorial && MV.tutorial.LESSONS) || []) add('Lessons', 'Lesson: ' + l.title, () => MV.tutorial.startLesson(l.id), { keys: 'tutorial learn guide ' + (l.blurb || ''), icon: 'learn', sub: l.blurb });
    // tracks of the song
    for (const t of (P && P.tracks) || []) {
      add('Tracks', t.name, () => goToTrack(t), { id: 'track:' + t.id, keys: t.type + ' track spår ' + (t.preset || ''), icon: t.type === 'drums' ? 'drums' : t.type === 'audio' ? 'audio' : t.type === 'sampler' ? 'sampler' : 'synth', sub: { drums: 'Drum track', synth: 'Synth: ' + (t.preset || ''), sampler: 'Sampler track', audio: 'Audio track' }[t.type] });
    }
    return list;
  }
  MV.paletteCommands = commands;

  function goToTrack(t) {
    S.trackId = t.id;
    const c = t.clips[0];
    if (c) { S.sel = new Set([c.id]); S.edit = { trackId: t.id, clipId: c.id }; }
    if (t.type === 'sampler') MV.setView('sampler');
    else if (c) MV.showEditor();
    MV.renderAll();
    const head = document.querySelector(`.tl-head[data-tid="${t.id}"]`);
    if (head) head.scrollIntoView({ block: 'nearest' });
  }

  // ---------- matching ----------
  function score(q, c) {
    const label = c.label.toLowerCase();
    const hay = label + ' ' + c.keys.toLowerCase() + ' ' + c.group.toLowerCase();
    let total = 0;
    for (const w of q.split(/\s+/).filter(Boolean)) {
      let s = 0;
      if (label.startsWith(w)) s = 100;
      else if (new RegExp('(^|[\\s:(/-])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(label)) s = 70;
      else if (label.includes(w)) s = 50;
      else if (hay.includes(w)) s = 35;
      else {
        // the letters in order, close together, from the start of a word (for typos like "exprt")
        s = 0;
        if (w.length > 2) {
          for (let st = label.indexOf(w[0]); st >= 0 && !s; st = label.indexOf(w[0], st + 1)) {
            if (st > 0 && /[a-z0-9]/.test(label[st - 1])) continue;
            let i = 0, j = st;
            for (; j < label.length && j - st <= w.length + 3 && i < w.length; j++) if (label[j] === w[i]) i++;
            if (i === w.length) s = 12;
          }
        }
      }
      if (!s) return 0;
      total += s;
    }
    return total - label.length * 0.05;
  }
  function sounds(q) {
    if (q.length < 2) return [];
    const items = S.libItems || [];
    const words = q.split(/\s+/).filter(Boolean);
    const out = [];
    for (const it of items) {
      const hay = (it.name + ' ' + (it.cat || '') + ' ' + (it.type || '') + ' ' + (it.pack || '')).toLowerCase();
      if (words.every((w) => hay.includes(w))) out.push(it);
      if (out.length >= 6) break;
    }
    return out.map((it) => ({
      id: 'sound:' + it.path, group: 'Sounds', label: it.name, icon: it.type === 'loop' ? 'loop' : 'audio',
      sub: [it.type === 'loop' ? 'Loop' : 'One-shot', it.cat, it.bpm ? it.bpm + ' BPM' : ''].filter(Boolean).join(' · ') + ' — Enter adds it to the song',
      kbd: '', keys: '', run: () => MV.addSoundToSong(it),
    }));
  }
  const SUGGEST = ['Add:Add a drum track', 'Add:Add a synth: Keys', 'View:Mixer', 'Song:Export…', 'Help:Keyboard shortcuts', 'Song:Settings…'];

  // ---------- the window ----------
  let open = null;
  function openPalette(initial) {
    if (open) { open.input.focus(); return; }
    if (MV.startOpen && MV.startOpen()) return;
    if (MV.closeDialog) MV.closeDialog();
    $('#menuLayer').hidden = true;
    const layer = el('div', 'pal-layer');
    const box = el('div', 'pal');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Search');
    const row = el('div', 'pal-input');
    const ic = el('span');
    ic.dataset.icon = 'search';
    const input = el('input');
    input.placeholder = 'Search for a command, track, sound or lesson…';
    input.setAttribute('aria-label', 'Search');
    input.autocomplete = 'off';
    input.spellcheck = false;
    const esc = el('span', 'kbd', 'Esc');
    row.append(ic, input, esc);
    const list = el('div', 'pal-list');
    list.setAttribute('role', 'listbox');
    const foot = el('div', 'pal-foot');
    foot.innerHTML = '<span><span class="kbd">↑</span><span class="kbd">↓</span> choose</span><span><span class="kbd">Enter</span> run</span><span><span class="kbd">Esc</span> close</span>';
    box.append(row, list, foot);
    layer.append(box);
    document.body.append(layer);
    MV.fillIcons(box);
    const all = commands();
    let shown = [];
    let at = 0;
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      if (!q) {
        const recent = store.get().map((id) => all.find((c) => c.id === id)).filter(Boolean);
        const sug = SUGGEST.map((id) => all.find((c) => c.id === id)).filter((c) => c && !recent.includes(c));
        shown = [...recent.map((c) => ({ ...c, section: 'Recent' })), ...sug.map((c) => ({ ...c, section: 'Suggestions' }))];
      } else {
        shown = all.map((c) => ({ c, s: score(q, c) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 40).map((x) => ({ ...x.c, section: x.c.group }));
        // group the results, best group first, keep each group's order
        const order = [];
        for (const c of shown) if (!order.includes(c.section)) order.push(c.section);
        shown = order.flatMap((g) => shown.filter((c) => c.section === g));
        shown = shown.concat(sounds(q).map((c) => ({ ...c, section: 'Sounds' })));
      }
      at = Math.min(at, Math.max(0, shown.length - 1));
      list.replaceChildren();
      let last = null;
      shown.forEach((c, i) => {
        if (c.section !== last) { list.append(el('div', 'pal-head', c.section)); last = c.section; }
        const b = el('button', 'pal-item' + (i === at ? ' on' : ''));
        b.setAttribute('role', 'option');
        const icon = el('span', 'pal-ic');
        if (c.icon) icon.dataset.icon = c.icon;
        const txt = el('span', 'pal-txt');
        txt.append(el('span', 'pal-label', c.label));
        if (c.sub) txt.append(el('span', 'pal-sub', c.sub));
        b.append(icon, txt);
        if (c.kbd) b.append(keysEl(c.kbd.replace(/\+(?=\S)/g, ' + ')));
        b.addEventListener('mousemove', () => { if (at !== i) { at = i; mark(); } });
        b.addEventListener('click', () => runIt(c));
        list.append(b);
      });
      if (!shown.length) list.append(el('div', 'pal-empty', 'Nothing found. Try another word, like "export", "drums" or "mixer".'));
      MV.fillIcons(list);
    };
    const mark = () => {
      list.querySelectorAll('.pal-item').forEach((b, i) => b.classList.toggle('on', i === at));
      const on = list.querySelector('.pal-item.on');
      if (on) on.scrollIntoView({ block: 'nearest' });
    };
    const close = () => { layer.remove(); open = null; };
    const runIt = (c) => {
      close();
      if (!c.id.startsWith('sound:')) store.set([c.id, ...store.get().filter((x) => x !== c.id)]);
      try { c.run(); } catch (e) { console.error(e); MV.toast('That did not work: ' + e.message); }
    };
    input.addEventListener('input', () => { at = 0; draw(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); at = Math.min(shown.length - 1, at + 1); mark(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); at = Math.max(0, at - 1); mark(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (shown[at]) runIt(shown[at]); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    });
    layer.addEventListener('pointerdown', (e) => { if (e.target === layer) close(); });
    open = { input, close };
    if (initial) input.value = initial;
    draw();
    input.focus();
  }
  MV.openPalette = openPalette;
  MV.paletteCommands = commands;

  // ---------- keyboard shortcuts ----------
  // keys: " or " between choices, " + " between keys pressed together, " to " for a range;
  // a part with a space in it, or a lowercase word, is written as text
  const SHORTCUTS = [
    ['Play', [['Space', 'Play or pause'], ['Home', 'Go to the start'], ['End', 'Go to the end of the song'], ['← or →', 'One bar back or forward'], ['Shift + ← or →', 'Four bars back or forward'], ['R', 'Record'], ['Ctrl + L', 'Loop on or off'], ['Esc', 'Silence every note that still rings']]],
    ['Tools', [['V or 1', 'Select'], ['B or 2', 'Draw'], ['E or 3', 'Erase'], ['C or 4', 'Split'], ['M', 'Computer keyboard on or off'], ['A to L', 'Play notes (with the computer keyboard on)'], ['Z or X', 'Octave down or up']]],
    ['Edit', [['Ctrl + Z', 'Undo'], ['Ctrl + Y', 'Redo'], ['Ctrl + C', 'Copy clips (or selected notes)'], ['Ctrl + X', 'Cut'], ['Ctrl + V', 'Paste at the playhead'], ['Ctrl + A', 'Select all'], ['Ctrl + D', 'Duplicate the selected clips'], ['Delete', 'Delete the selection'], ['Double-click a clip', 'Open it in the editor'], ['Alt + drag', 'Copy a clip'], ['Ctrl + click', 'Add a clip to the selection (or take it out)'], ['Drag on an empty spot', 'Select clips in a box'], ['Ctrl + drag', 'Select notes in a box (piano roll)'], ['Shift + click', 'Add to the selection']]],
    ['View', [['F1', 'Editor'], ['F2', 'Sampler'], ['F3', 'Mixer'], ['Ctrl + B', 'Library'], ['I', 'Inspector'], ['Ctrl + J', 'Bottom panel'], ['+ or −', 'Zoom the timeline in or out'], ['F', 'Fit the whole song'], ['G', 'Show all tracks'], ['Shift + F, G or K', 'The same while the letters play notes'], ['↑ or ↓', 'Track above or below'], ['K', 'Follow the playhead on or off'], ['Ctrl + wheel', 'Zoom where the mouse is'], ['Shift + wheel', 'Scroll sideways'], ['Middle mouse + drag', 'Move around'], ['Ctrl + + or Ctrl + −', 'Bigger or smaller interface']]],
    ['Song', [['Ctrl + K', 'Search for anything'], ['Ctrl + S', 'Save'], ['Ctrl + Shift + S', 'Save as'], ['Ctrl + O', 'Open'], ['Ctrl + N', 'New project'], ['Ctrl + E', 'Export'], ['?', 'This list']]],
    ['Sampler (F2)', [['1 to 4', 'Pads 1–4'], ['Q to R', 'Pads 5–8'], ['A to F', 'Pads 9–12'], ['Z to V', 'Pads 13–16'], ['R', 'Record']]],
  ];
  MV.SHORTCUTS = SHORTCUTS;
  const isText = (t) => /\s/.test(t) || /^[a-z][a-z-]+$/.test(t);
  function keysEl(spec) {
    const kk = el('span', 'keys-k');
    spec.split(' or ').forEach((alt, ai) => {
      if (ai) kk.append(el('span', 'keys-sep', 'or'));
      alt.split(' to ').forEach((range, ri) => {
        if (ri) kk.append(el('span', 'keys-sep', 'to'));
        range.split(' + ').forEach((key, ki) => {
          if (ki) kk.append(el('span', 'keys-sep', '+'));
          kk.append(el('span', isText(key) ? 'keys-text' : 'kbd', key));
        });
      });
    });
    return kk;
  }
  MV.showShortcuts = () => {
    const body = MV.dialog('Keyboard shortcuts', 780);
    body.classList.add('keys-dlg');
    const grid = el('div', 'keys-grid');
    for (const [group, rows] of SHORTCUTS) {
      const sec = el('section', 'keys-sec');
      sec.append(el('h4', null, group));
      for (const [k, what] of rows) {
        const r = el('div', 'keys-row');
        r.append(el('span', 'keys-what', what), keysEl(k));
        sec.append(r);
      }
      grid.append(sec);
    }
    body.append(grid);
    // your own, in this mode
    const mine = MV.userShortcuts ? Object.entries(MV.userShortcuts()) : [];
    if (mine.length || S.mode !== 'essential') {
      const sec = el('section', 'keys-sec keys-mine');
      sec.append(el('h4', null, 'Your shortcuts'));
      const all = commands();
      for (const [combo, id] of mine) {
        const c = id.startsWith('cmd:') ? all.find((x) => 'cmd:' + x.id === id) : null;
        const what = c ? c.label : id.startsWith('ws:') ? 'Workspace: ' + (id.startsWith('ws:b:') ? id.slice(5).replace(/^./, (x) => x.toUpperCase()) : id.slice(5)) : id;
        const r = el('div', 'keys-row');
        r.append(el('span', 'keys-what', what), keysEl(combo.split('+').join(' + ')));
        sec.append(r);
      }
      const edit = el('button', 'btn small-btn', mine.length ? 'Change your shortcuts…' : 'Make your own shortcuts…');
      edit.addEventListener('click', () => MV.openShortcutEditor());
      sec.append(edit);
      body.append(sec);
    }
    const tip = el('p', 'keys-tip');
    tip.append('Tip: press ', el('span', 'kbd', 'Ctrl'), ' ', el('span', 'kbd', 'K'), ' and type what you want to do. Every command, track, sound and lesson can be found that way.');
    body.append(tip);
  };

  // ---------- the Help menu ----------
  MV.helpMenu = (anchor) => {
    const lessons = (MV.tutorial && MV.tutorial.LESSONS) || [];
    const prog = MV.tutorial ? MV.tutorial.progress() : { done: {} };
    MV.menu(anchor, [
      { label: 'Search for anything…', kbd: 'Ctrl+K', run: () => openPalette() },
      { label: 'Keyboard shortcuts', kbd: '?', run: () => MV.showShortcuts() },
      '-',
      { label: 'Lessons', header: true },
      ...lessons.map((l, i) => ({ label: (prog.done && prog.done[l.id] ? '✓ ' : '  ') + (i + 1) + '. ' + l.title, title: l.blurb, run: () => MV.tutorial.startLesson(l.id) })),
      '-',
      { label: 'I can\'t hear anything', title: 'Check the sound step by step and play a test tone', run: () => noSound() },
      { label: 'Play the intro again', title: 'The 16-second welcome with sound (Esc skips it)', run: () => MV.intro && MV.intro.play() },
      { label: 'About Beatnivo', run: about },
    ]);
  };
  // 1.18: help when you get no sound. It looks at what in Beatnivo can make a song silent, fixes
  // what it can with one click, and plays a test tone through the chosen output.
  async function noSound() {
    const S = MV.S;
    const body = MV.dialog('I can\'t hear anything', 520);
    body.append(el('p', 'dlg-text', 'Beatnivo checked what could make your song silent. Fix what is marked, then press Play a test tone.'));
    const list = el('div', 'ns-list');
    body.append(list);
    const row = (okay, title, text, fixLabel, fix) => {
      const r = el('div', 'ns-row' + (okay ? ' ok' : ' bad'));
      const ic = el('span', 'ns-ic');
      ic.innerHTML = MV.icon(okay ? 'check' : 'x', 14);
      const tx = el('div', 'ns-tx');
      tx.append(el('b', null, title), el('span', null, text));
      r.append(ic, tx);
      if (!okay && fix) {
        const b = el('button', 'btn', fixLabel);
        b.addEventListener('click', async () => { await fix(); draw(); });
        r.append(b);
      }
      list.append(r);
    };
    async function draw() {
      list.innerHTML = '';
      const P = S.P || { tracks: [] };
      const ctx = S.player && S.player.ctx;
      row(!ctx || ctx.state !== 'suspended', 'Sound engine', ctx && ctx.state === 'suspended' ? 'The sound engine is asleep.' : 'Running.', 'Wake it up', () => ctx.resume());
      row(P.master == null || P.master > 0.02, 'Master volume', P.master != null && P.master <= 0.02 ? 'The master fader is all the way down.' : 'Up.', 'Turn it up', () => { MV.change(() => { P.master = 1; }); if (S.player.G) S.player.G.applyMix(); MV.renderAll(); });
      const solo = P.tracks.filter((t) => t.solo), muted = P.tracks.filter((t) => t.mute), quiet = P.tracks.filter((t) => t.vol <= 0.02);
      const allMuted = P.tracks.length && P.tracks.every((t) => t.mute);
      row(!allMuted, 'Muted tracks', allMuted ? 'Every track is muted (M).' : muted.length ? `${muted.length} muted, the rest play.` : 'None muted.', 'Unmute all', () => { MV.change(() => P.tracks.forEach((t) => { t.mute = false; })); if (S.player.G) S.player.G.applyMix(); MV.renderAll(); });
      row(!solo.length, 'Solo', solo.length ? `Only ${solo.map((t) => t.name).join(', ')} can be heard (S is on).` : 'No track is soloed.', 'Turn solo off', () => { MV.change(() => P.tracks.forEach((t) => { t.solo = false; })); if (S.player.G) S.player.G.applyMix(); MV.renderAll(); });
      row(!(P.tracks.length && quiet.length === P.tracks.length), 'Track volume', quiet.length ? `${quiet.length} track${quiet.length > 1 ? 's are' : ' is'} turned all the way down.` : 'All tracks have volume.', 'Turn them up', () => { MV.change(() => quiet.forEach((t) => { t.vol = 0.8; })); if (S.player.G) S.player.G.applyMix(); MV.renderAll(); });
      const hasClips = P.tracks.some((t) => t.clips.length);
      row(hasClips, 'Something to play', hasClips ? 'The song has clips.' : 'The song is empty: add a track and a clip first.');
      let outName = 'The system default';
      try { const id = MV.audioOut.current(); const outs = await MV.audioOut.list(); const o = outs.find((d) => d.deviceId === (id || 'default')); if (o && o.label) outName = o.label; } catch (e) { /* ok */ }
      row(true, 'Sound output', outName + '. You can choose another in Settings.');
    }
    await draw();
    const acts = el('div', 'dlg-buttons');
    const test = el('button', 'btn primary', 'Play a test tone');
    test.addEventListener('click', async () => {
      const ctx = (S.player && S.player.ctx) || (MV.audioCtx && MV.audioCtx());
      if (!ctx) return;
      try { await ctx.resume(); } catch (e) { /* ok */ }
      const t = ctx.currentTime + 0.02;
      [440, 554.37, 659.25].forEach((f, k) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f; o.type = 'triangle';
        g.gain.setValueAtTime(0.0001, t + k * 0.18); g.gain.exponentialRampToValueAtTime(0.25, t + k * 0.18 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + k * 0.18 + 0.4);
        o.connect(g); g.connect(ctx.destination); o.start(t + k * 0.18); o.stop(t + k * 0.18 + 0.45);
      });
      MV.toast('Did you hear three notes? If not, check your computer\'s volume and which speakers or headphones Windows uses.', 6000);
    });
    acts.append(test);
    body.append(acts);
  }
  async function about() {
    const body = MV.dialog('About Beatnivo', 440);
    let v = '';
    try { v = await window.api.appVersion(); } catch (e) { v = ''; }
    body.append(el('p', 'dlg-text', `Beatnivo ${v}. Make beats, play instruments, sample and mix, and export your songs.`));
    body.append(el('p', 'dlg-text', 'Open-source parts and their licenses are listed in THIRD-PARTY-NOTICES.txt in the app folder.'));
  }
})(window.MV);
