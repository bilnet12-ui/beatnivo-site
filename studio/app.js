'use strict';
// Start, toppfält, kortkommandon, filhantering och uppspelningsloop.

(function (MV) {
  const S = MV.S;
  const SPB = MV.SPB;
  const $ = (s) => document.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* fullt eller blockerat */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ok */ } },
  };

  // ---------- Tema ----------
  async function initTheme() {
    let theme = store.get('mv:theme');
    // 1.17: a new installation starts in Graphite, the calm studio theme (a saved choice is kept)
    if (!theme) theme = 'graphite';
    setTheme(theme);
  }
  // three colour themes: Light, Dark and Graphite (calm grey). Dark and Graphite are both dark
  // (data-tone="dark"), so everything made for dark applies to Graphite too. Themes are separate from
  // the work modes (Essential, Studio, Professional).
  const THEMES = ['light', 'dark', 'graphite'];
  const THEME_NAME = { light: 'Light', dark: 'Dark', graphite: 'Graphite' };
  MV.THEMES = THEMES;
  MV.THEME_NAME = THEME_NAME;
  MV.theme = () => document.documentElement.dataset.theme || 'light';
  MV.darkTheme = () => document.documentElement.dataset.tone === 'dark';
  MV.nextTheme = () => THEMES[(THEMES.indexOf(MV.theme()) + 1) % THEMES.length];
  MV.setTheme = (t) => setTheme(t);
  const THEME_ICON = { light: 'sun', dark: 'moon', graphite: 'blend' };
  MV.THEME_ICON = THEME_ICON;
  const THEME_TIP = { light: 'Bright and clear', dark: 'Dark blue, easy on the eyes', graphite: 'Calm neutral grey, for long sessions' };
  // the list of themes, with a tick at the one that is on (the studio's top bar and the start page)
  MV.themeMenu = (anchor, after) => MV.menu(anchor, [
    { label: 'Colour theme', header: true },
    ...THEMES.map((th) => ({ label: (MV.theme() === th ? '✓ ' : '\u2003 ') + THEME_NAME[th], title: THEME_TIP[th], run: () => { setTheme(th); if (after) after(th); } })),
  ]);
  function setTheme(theme) {
    if (!THEMES.includes(theme)) theme = 'light';
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.tone = theme === 'light' ? 'light' : 'dark';
    // 1.15: the button shows the theme that is on (it used to show the next one) and opens a list
    const tb = $('#themeBtn');
    tb.innerHTML = MV.icon(THEME_ICON[theme], 16) + `<span class="bt-t">${THEME_NAME[theme]}</span>` + MV.icon('chevDown', 13);
    tb.title = `Colour theme: ${THEME_NAME[theme]}. Click to choose Light, Dark or Graphite.`;
    tb.setAttribute('aria-label', `Colour theme: ${THEME_NAME[theme]}`);
    tb.setAttribute('aria-haspopup', 'menu');
    MV.fillIcons();
    store.set('mv:theme', theme);
    // every canvas picks up the new colours: timeline, overview, editor, piano roll, sampler, meters
    if (S.P) {
      MV.renderAll();
      if (MV.drawOverview) MV.drawOverview();
      if (S.view === 'sampler' && MV.renderSampler) MV.renderSampler();
    }
    MV.emit('theme', theme);
  }

  // ---------- Autosave ----------
  // The song you work on is kept in two places: a real file (Autosave/current.mvk, in the app's own
  // folder) and the window's storage. If both fail, the top bar says so and a message says why.
  // writing goes through these two (so a test can make them fail the way a full disk does)
  MV.io = {
    saveProject: (o) => window.api.saveProject(o),
    autosaveWrite: (json) => (window.api.autosaveWrite ? window.api.autosaveWrite(json) : Promise.resolve({ ok: true })),
  };
  MV.FORMAT = 3; // the project file format; a newer one than this app knows is opened with a warning
  let autosaveTimer = null;
  let autosaveFailedSaid = -Infinity;
  S.autosaveOk = true;
  const SAVE_WHY = {
    'disk-full': 'The disk is full. Free some space (empty the recycle bin or delete large files), then save again.',
    'no-permission': 'Beatnivo is not allowed to write there. Save to another folder, for example Documents.',
    busy: 'The file is open in another program. Close it there and save again.',
    error: 'Something went wrong while writing the file. Try again, or save to another folder.',
  };
  MV.saveWhy = (why) => SAVE_WHY[why] || SAVE_WHY.error;
  const autosaveNow = async () => {
    clearTimeout(autosaveTimer);
    autosaveTimer = null;
    if (!S.P) return;
    const json = JSON.stringify({ project: Object.assign({}, S.P, { format: MV.FORMAT }), filePath: S.filePath, dirty: S.dirty, time: Date.now() });
    let okStore = true;
    try { localStorage.setItem('mv:autosave', json); } catch (e) { okStore = false; }
    let res = { ok: false, why: 'error' };
    try { res = await MV.io.autosaveWrite(json); } catch (e) { res = { ok: false, why: 'error' }; }
    const ok = res.ok || okStore;
    if (S.autosaveOk !== ok) { S.autosaveOk = ok; MV.renderSaveState(); }
    if (!res.ok && performance.now() - autosaveFailedSaid > 120000) {
      autosaveFailedSaid = performance.now();
      MV.toast('Your work could not be kept safe automatically. ' + MV.saveWhy(res.why) + (okStore ? ' (A copy is kept inside the app for now.)' : ' Save the song with Ctrl+S.'), 9000);
    }
  };
  MV.autosaveNow = autosaveNow;
  MV.autosave = () => {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(autosaveNow, 600);
  };
  // the last change is never lost when the window closes
  window.addEventListener('beforeunload', () => { if (autosaveTimer) autosaveNow(); });

  // ---------- Filer ----------
  // One save at a time; a save asked for while another runs waits for it. "Saved" means the
  // version that was written is the one you see: an edit made during the save keeps it "Unsaved".
  let saving = null;
  MV.saveProject = async (saveAs, opts) => {
    while (saving) { try { await saving; } catch (e) { /* the next one tries again */ } }
    let done;
    saving = new Promise((r) => { done = r; });
    try { return await saveOnce(saveAs, opts || {}); } finally { saving = null; done(); }
  };
  async function saveOnce(saveAs, opts) {
    // a practice song that you save becomes your own song
    if (S.P.practice) delete S.P.practice;
    const P0 = S.P, rev0 = S.rev || 0;
    S.saving = true;
    MV.renderSaveState();
    let res;
    try {
      res = await MV.io.saveProject({ json: JSON.stringify(Object.assign({}, S.P, { format: MV.FORMAT }), null, 1), filePath: S.filePath, saveAs, name: S.P.name, collectAll: !!(opts && opts.collectAll) });
    } catch (e) {
      res = { error: 'error', detail: String(e && e.message || e) };
    }
    S.saving = false;
    if (!res) { MV.renderSaveState(); return false; }
    if (res.error) {
      S.saveFailed = true;
      MV.renderSaveState();
      MV.toast('The song could not be saved. ' + MV.saveWhy(res.error), 9000);
      return false;
    }
    S.saveFailed = false;
    // another song was opened while this one was being written: leave the new one alone
    if (S.P !== P0) return true;
    const path = typeof res === 'string' ? res : res.path;
    const audio = (res && res.audio) || {};
    // copied sounds: the song now uses the copies next to it (the loaded sound plays on unchanged)
    const moved = audio.moved || {};
    if (Object.keys(moved).length) {
      for (const [a, b] of Object.entries(moved)) MV.aliasBuffer(a, b);
      const walk = (o) => { if (Array.isArray(o)) { o.forEach(walk); return; } if (!o || typeof o !== 'object') return; for (const k of Object.keys(o)) { const v = o[k]; if ((k === 'path' || k === 'src') && typeof v === 'string' && moved[v]) o[k] = moved[v]; else if (v && typeof v === 'object') walk(v); } };
      walk(S.P);
    }
    S.filePath = path;
    if ((S.rev || 0) === rev0) S.dirty = false;
    MV.updateTitle();
    MV.autosave();
    const file = path.split(/[\\/]/).pop();
    if (opts && opts.collectAll) MV.toast(audio.files ? `Saved ${file} with all its sounds: ${audio.files} ${audio.files === 1 ? 'sound is' : 'sounds are'} in the folder "${file.replace(/\.mvk$/i, '')} Audio"${audio.copied ? ` (${audio.copied} copied now)` : ''}. Move the song and that folder together to use it on another computer.` : `Saved ${file}. It only uses sounds that come with Beatnivo, so it opens on any computer as it is.`, 7000);
    else if (audio.copied) MV.toast(`Saved ${file}. ${audio.copied} of your own ${audio.copied === 1 ? 'sound was' : 'sounds were'} copied to the folder "${file.replace(/\.mvk$/i, '')} Audio" next to it, so the song can be moved.`, 5500);
    else MV.toast('Saved ' + file);
    if (S.rtab === 'project') MV.renderInspector();
    MV.renderSaveState();
    return true;
  }

  // ---------- Projektnamn och sparstatus i toppfältet ----------
  MV.renderSaveState = () => {
    const nm = $('#projName');
    if (!nm || !S.P) return;
    nm.textContent = S.P.name || 'Untitled';
    nm.title = (S.P.name || 'Untitled') + ' — click to rename';
    if (MV.fitBars) MV.fitBars();
    const st = $('#saveState');
    const state = S.saving ? 'saving' : S.saveFailed ? 'failed' : S.dirty ? 'dirty' : S.filePath ? 'saved' : 'new';
    st.className = 'save-state ' + state;
    st.textContent = { saving: 'Saving…', failed: 'Save failed', dirty: 'Unsaved', saved: 'Saved', new: 'Not saved yet' }[state];
    st.title = state === 'failed' ? 'The last save did not work. Press Ctrl+S to try again, or Save as… to choose another folder.'
      : (S.filePath ? S.filePath : 'This song has not been saved to a file yet') + (S.autosaveOk === false ? '\nAutomatic safe-keeping is not working right now: save with Ctrl+S.' : '\nYour work is also kept automatically while you work.');
    if (S.autosaveOk === false && state !== 'failed' && state !== 'saving') st.classList.add('warn');
    $('#saveBtn').classList.toggle('primary', !!S.dirty || !S.filePath);
  };
  async function renameProject() {
    const nm = $('#projName');
    const input = document.createElement('input');
    input.className = 'proj-input';
    input.value = S.P.name || '';
    input.maxLength = 60;
    nm.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      const v = input.value.trim();
      input.replaceWith(nm);
      if (ok && v && v !== S.P.name) MV.change(() => { S.P.name = v; });
      MV.renderSaveState();
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', () => finish(true));
  }

  function validProject(data) {
    // the numbers inside are checked and repaired by MV.sanitizeProject when it loads
    return data && typeof data === 'object' && Array.isArray(data.tracks);
  }

  async function loadProject(data, opts) {
    // saved by a newer Beatnivo: it opens, but some parts may not work here
    if (data && Number.isFinite(data.format) && data.format > MV.FORMAT) MV.toast('This song was saved with a newer version of Beatnivo. It opens, but parts made with the newer version may be missing. Update Beatnivo to get everything.', 8000);
    // keep a backup of the song that is about to be replaced
    if (S.P && MV.backupNow) { try { await MV.backupNow(); } catch (e) { /* ok */ } }
    const P = MV.migrateProject(Object.assign(MV.newProject(), data));
    P.loop = Object.assign({ on: false, start: 0, end: SPB * 8 }, data.loop || {});
    const fixed = MV.sanitizeProject(P);
    // sounds outside the app's folders may be read (the project points to them)
    try { if (window.api.allowProject) await window.api.allowProject(JSON.stringify(P)); } catch (e) { /* ok */ }
    MV.setProject(P, opts);
    // what is open now is what comes back after a restart
    MV.autosave();
    const missing = await MV.preloadProject(P);
    MV.renderAll();
    MV.emit('project', P);
    if (fixed.length) MV.toast('Some values in the project were repaired: ' + fixed.join(', ') + '.', 6000);
    if (missing.length) MV.missingFiles(missing);
  }

  MV.loadProject = (data, opts) => loadProject(data, opts);

  // Sounds the song uses that are not where the project says: show which, and offer to look for
  // them in a folder the user picks (by file name).
  const baseName = (p) => String(p).replace(/^(builtin|pack|proj):/, '').split(/[\\/]/).pop();
  MV.missingFiles = (missing) => {
    const own = missing.filter((p) => typeof p === 'string' && !/^(builtin|stems):/.test(p));
    if (!own.length) { MV.toast(`${missing.length} sound(s) could not be loaded and will not play.`, 4500); return; }
    const body = MV.dialog('Some sounds are missing', 520);
    const p = document.createElement('p');
    p.className = 'dlg-text';
    body.append(p);
    p.textContent = `${own.length} ${own.length === 1 ? 'sound' : 'sounds'} that the song uses could not be found. Maybe the project was moved, or the files were. Point to the folder they are in and Beatnivo looks for them by name (also in the folders inside it).`;
    const list = document.createElement('ul');
    list.className = 'miss-list';
    for (const m of own.slice(0, 8)) { const li = document.createElement('li'); li.textContent = baseName(m); li.title = m; list.append(li); }
    if (own.length > 8) { const li = document.createElement('li'); li.textContent = `and ${own.length - 8} more`; list.append(li); }
    body.append(list);
    const foot = document.createElement('div');
    foot.className = 'dlg-buttons';
    const later = document.createElement('button');
    later.className = 'btn';
    later.textContent = 'Not now';
    later.addEventListener('click', () => MV.closeDialog());
    const find = document.createElement('button');
    find.className = 'btn primary';
    find.textContent = 'Find the sounds…';
    find.addEventListener('click', async () => {
      const names = [...new Set(own.map(baseName))];
      const found = await window.api.findFiles(names);
      if (!found) return;
      let n = 0;
      const swap = (v) => { const b = baseName(v); return own.includes(v) && found[b] ? (n++, found[b]) : v; };
      MV.change(() => {
        for (const t of S.P.tracks) {
          for (const c of t.clips) if (c.path) c.path = swap(c.path);
          for (const k of t.kit || []) if (k.path) k.path = swap(k.path);
          if (t.sampler) { if (t.sampler.path) t.sampler.path = swap(t.sampler.path); if (t.sampler.stems && t.sampler.stems.src) t.sampler.stems.src = swap(t.sampler.stems.src); }
        }
      });
      MV.closeDialog();
      const still = await MV.preloadProject(S.P);
      MV.renderAll();
      const left = still.filter((v) => own.includes(v) || !/^(builtin|stems):/.test(v)).length;
      MV.toast(n ? `Found ${Object.keys(found).length} of ${names.length} sounds.` + (left ? ` ${left} still missing.` : ' Save the song to keep the new places.') : 'None of the sounds were in that folder.', 5000);
    });
    foot.append(later, find);
    body.append(foot);
  };
  MV.confirmDiscard = () => confirmDiscard();
  async function confirmDiscard() {
    if (!S.dirty) return true;
    return window.confirm('You have unsaved changes. Continue anyway? (Press Cancel and then Save to keep them.)');
  }

  MV.openProject = async () => {
    if (!(await confirmDiscard())) return;
    const r = await window.api.openProject();
    if (!r) return;
    let data;
    try { data = JSON.parse(r.json); } catch (e) { data = null; }
    if (!validProject(data)) {
      MV.toast('The file is not a Beatnivo project.');
      return;
    }
    await loadProject(data, { filePath: r.filePath });
    MV.setView('song');
    MV.toast('Opened ' + r.filePath.split(/[\\/]/).pop());
    return true;
  };
  async function openRecent(p) {
    if (!(await confirmDiscard())) return false;
    const r = await window.api.openRecent(p);
    if (!r) { MV.toast('That project could not be found.'); return false; }
    let data;
    try { data = JSON.parse(r.json); } catch (e) { data = null; }
    if (!validProject(data)) { MV.toast('The file is not a Beatnivo project.'); return false; }
    await loadProject(data, { filePath: r.filePath });
    MV.setView('song');
    MV.toast('Opened ' + r.filePath.split(/[\\/]/).pop());
    return true;
  }
  MV.openRecent = openRecent;

  MV.newSong = async (demo) => {
    if (!(await confirmDiscard())) return false;
    const P = demo ? MV.demoProject() : MV.starterProject();
    await loadProject(JSON.parse(JSON.stringify(P)), { dirty: false });
    MV.setView('song');
    return true;
  };

  MV.importFiles = async (fileList) => {
    const paths = [];
    for (const f of Array.from(fileList)) {
      try { const p = window.api.pathForFile(f); if (p) paths.push(p); } catch (e) { /* hoppa över */ }
    }
    if (!paths.length) return [];
    const res = await window.api.importPaths(paths);
    MV.setLibrary(res.library);
    if (res.imported.length) MV.toast(`Imported ${res.imported.length} sounds to My sounds`);
    return res.imported.map((p) => ({ path: p, name: p.split(/[\\/]/).pop().replace(/\.[^.]+$/, ''), loop: false }));
  };

  // the export (WAV, MP3, stems, MIDI) lives in export.js

  // ---------- Uppspelning ----------
  function togglePlay() {
    if (S.player.playing) S.player.stop();
    // a recording starts after the count-in (Settings: Count-in)
    else S.player.play(S.P, { countIn: S.rec && S.rec.armed ? MV.settings.countIn || 0 : 0 });
    syncPlayBtn();
  }
  MV.togglePlay = togglePlay;
  function syncPlayBtn() {
    const b = $('#playBtn');
    b.classList.toggle('on', S.player.playing);
    document.body.classList.toggle('playing', !!S.player.playing);
    b.dataset.icon = S.player.playing ? 'pause' : 'play';
    MV.fillIcons();
  }

  function frame() {
    const p = S.player;
    if (p.playing && p.autoStop) {
      p.stop(0);
      syncPlayBtn();
    }
    // while the playhead is dragged it shows where it will go
    // the playhead shows what you hear: the audio clock minus the output latency
    const step = S.phDrag != null ? S.phDrag : p.audibleStep();
    $('#posBars').textContent = MV.fmtPos(step);
    const secs = step * 60 / S.P.bpm / 4;
    $('#posTime').textContent = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${(secs % 60).toFixed(1).padStart(4, '0')}`;
    const x = MV.updatePlayhead(step);
    // Follow: the timeline glides along and keeps the playhead a third of the way in
    if (p.playing && S.follow && S.phDrag == null && performance.now() > (S.followHold || 0) && S.view !== 'sampler') {
      const sc = $('#tlScroll');
      const head = MV.HEAD_W;
      const view = sc.clientWidth - head;
      const rel = x - head - sc.scrollLeft;
      const target = Math.max(0, x - head - view * 0.33);
      if (rel < 0 || rel > view) sc.scrollLeft = target; // far away (a jump): go there at once
      else if (rel > view * 0.33) sc.scrollLeft += (target - sc.scrollLeft) * 0.25;
    }
    if (p.playing || frame.wasPlaying) MV.drawOverview();
    frame.wasPlaying = p.playing;
    MV.updateEditorPlayhead(step);
    MV.updateMeters();
    if ($('#playBtn').classList.contains('on') !== p.playing) syncPlayBtn();
    requestAnimationFrame(frame);
  }

  // ---------- Toppfält och paneler ----------
  function wire() {
    MV.fillIcons();
    $('#playBtn').addEventListener('click', togglePlay);
    // Stopp: första klicket stannar, andra går till början
    MV.setKbdPlay = (on) => {
      S.kbdPlay = !!on;
      try { localStorage.setItem('mv:kbdPlay', on ? '1' : '0'); } catch (e) { /* ok */ }
      if (!on) { MV.live.allOff('kbd'); kbdHeld.clear(); }
      MV.syncBottom();
      MV.toast(on ? 'Computer keyboard on: A to L play notes (M switches it off)' : 'Computer keyboard off: letters are shortcuts again (M switches it on)', 2600);
    };
    $('#kbdPlayBtn').addEventListener('click', () => MV.setKbdPlay(!S.kbdPlay));
    $('#pinRight').addEventListener('click', () => { L.rightDock = !L.rightDock; applyLayout(); saveLayout(); relayout(); });
    floatMover($('#leftPanel'), $('#leftPanel .lp-head'), 'leftFloat');
    floatMover($('#rightPanel'), $('#rightPanel .panel-body > .tabs'), 'rightFloat');
    $('#stopBtn').addEventListener('click', () => {
      if (S.player.playing) S.player.stop();
      else {
        // pressed again while stopped: back to the start, and silence every note that still rings
        S.player.stop(S.P.loop.on ? S.P.loop.start : 0);
        MV.live.allOff();
        if (S.player.G) S.player.G.stopAll(S.player.ctx.currentTime);
      }
      syncPlayBtn();
    });
    $('#toStartBtn').addEventListener('click', () => { S.player.seek(S.P.loop.on ? S.P.loop.start : 0); $('#tlScroll').scrollLeft = 0; });
    $('#loopBtn').addEventListener('click', () => MV.change(() => { S.P.loop.on = !S.P.loop.on; }));
    $('#metroBtn').addEventListener('click', () => { S.player.metronome = !S.player.metronome; MV.renderTop(); });
    $('#undoBtn').addEventListener('click', MV.undo);
    $('#redoBtn').addEventListener('click', MV.redo);
    $('#themeBtn').addEventListener('click', () => MV.themeMenu($('#themeBtn')));

    const bpm = $('#bpmInput');
    bpm.addEventListener('change', () => {
      const v = Number(bpm.value);
      if (Number.isFinite(v) && v > 0) MV.setBpm(v);
      else bpm.value = S.P.bpm;
    });
    bpm.addEventListener('keydown', (e) => { if (e.key === 'Enter') bpm.blur(); e.stopPropagation(); });
    bpm.addEventListener('wheel', (e) => { e.preventDefault(); MV.setBpm(clamp(S.P.bpm + (e.deltaY < 0 ? 1 : -1), 40, 240)); bpm.value = S.P.bpm; }, { passive: false });
    $('#keySelect').addEventListener('change', (e) => MV.change(() => { S.P.key = e.target.value; }));
    MV.bindRange($('#masterVol'), (v) => { S.P.master = v / 100; if (S.player.G) S.player.G.applyMix(); }, 'top');

    document.querySelectorAll('#tools [data-tool]').forEach((b) => b.addEventListener('click', () => { S.tool = b.dataset.tool; MV.renderTop(); }));
    // Snap: a menu with the grid sizes
    $('#snapBtn').addEventListener('click', (e) => {
      const cur = S.snapOff ? 0 : S.snap;
      const opt = (v, label, tip) => ({ label: (cur === v ? '✓ ' : '\u2003 ') + label, title: tip, run: () => { S.snapOff = v === 0; S.snap = v || 1; MV.renderTop(); } });
      MV.menu(e.currentTarget, [
        { label: 'Snap clips to', header: true },
        opt(16, 'Bar'), opt(4, '1/4 (beat)'), opt(2, '1/8'), opt(1, '1/16'), opt(0, 'Off', 'No grid to stick to: clips move in 1/16 notes, the finest steps Beatnivo plays'),
        '-',
        { label: 'Playhead snap…', title: 'Where the playhead lands on the ruler', run: () => MV.phSnapMenu($('#snapBtn')) },
      ]);
    });
    $('#settingsBtn').addEventListener('click', () => MV.openSettings());
    // Stems: split the selected audio clip
    $('#stemsBtn').addEventListener('click', () => {
      const f = MV.selectedAudioClip();
      if (!f) { MV.toast('Select an audio clip in the timeline first, then click Stems.', 3500); return; }
      if (!MV.stems || !MV.stems.enabled()) { MV.toast(window.BEATNIVO_WEB ? 'Splitting a song into stems needs the Beatnivo app for Windows (free at beatnivo.com).' : 'Stem separation is not installed in this copy of the app.', 4000); return; }
      MV.stems.splitClip(f.t, f.c);
    });
    $('#followBtn').addEventListener('click', () => { S.follow = !S.follow; MV.renderTop(); });
    // More: whatever the toolbar had to put away for room comes first, then the panels
    const shown = (sel) => { const el = $(sel); return !!(el && el.offsetParent && getComputedStyle(el).display !== 'none'); };
    const chk = (on, t) => (on ? '✓ ' : '\u2003 ') + t;
    MV.toolbarMoreItems = () => {
      const away = [];
      if (!shown('#zoomIn')) away.push({ label: '\u2003 Zoom in', kbd: '+', run: () => MV.zoomBy(1.4) }, { label: '\u2003 Zoom out', kbd: '−', run: () => MV.zoomBy(1 / 1.4) });
      if (!shown('#fitBtn')) away.push({ label: '\u2003 Fit Song', title: 'Show the whole song', run: fitSong });
      if (!shown('#loopBtn')) away.push({ label: chk(S.P && S.P.loop && S.P.loop.on, 'Loop'), kbd: 'Ctrl+L', run: () => $('#loopBtn').click() });
      if (!shown('#followBtn')) away.push({ label: chk(S.follow, 'Follow the playhead'), title: 'The timeline scrolls with the playhead while playing', run: () => { S.follow = !S.follow; MV.renderTop(); } });
      if (!shown('#rowHBtn')) away.push({ label: '\u2003 Track height…', run: () => MV.menu($('#tbMore'), rowHItems()) });
      if (!shown('#stemsBtn')) away.push({ label: '\u2003 Stems…', title: 'Split the selected audio clip into vocals, melody, bass and drums', run: () => $('#stemsBtn').click() });
      const rest = [
        { label: chk(L.leftOpen, 'Library'), kbd: 'Ctrl+B', run: () => setPanel('left') },
        { label: chk(L.rightOpen, 'Inspector'), kbd: 'I', run: () => setPanel('right') },
      ];
      return away.length ? [...away, '-', ...rest] : rest;
    };
    $('#tbMore').addEventListener('click', (e) => MV.menu(e.currentTarget, MV.toolbarMoreItems()));
    // Arrange: the timeline on its own; the panel below closes (Editor, Sampler and Mixer open it)
    $('[data-ws="arrange"]').addEventListener('click', () => {
      if (L.bottomFull) L.bottomFull = false;
      if (L.bottomOpen) setPanel('bottom', false); else { applyLayout(); relayout(); }
    });

    const zoom = $('#zoom');
    // the zoom slider is logarithmic: from a whole long song on screen to single sixteenths wide
    const ZMIN = 4, ZMAX = 640;
    const toSlider = (w) => Math.round((1000 * Math.log(w / ZMIN)) / Math.log(ZMAX / ZMIN));
    const fromSlider = (v) => ZMIN * Math.pow(ZMAX / ZMIN, v / 1000);
    zoom.value = toSlider(S.barW);
    // zoom around the playhead when it is on screen, else around the middle
    const playheadX = () => {
      const sc = $('#tlScroll');
      const x = MV.HEAD_W + (S.player.currentStep() * S.barW) / SPB - sc.scrollLeft;
      return x > MV.HEAD_W + 10 && x < sc.clientWidth - 10 ? x : null;
    };
    let zoomSaveT = null;
    const setZoom = (w, anchorX) => {
      const sc = $('#tlScroll');
      const H = MV.HEAD_W;
      const ax = anchorX != null ? anchorX : (sc.clientWidth + H) / 2;
      const anchorStep = (sc.scrollLeft + ax - H) / (S.barW / SPB);
      S.barW = clamp(Math.round(w * 10) / 10, ZMIN, ZMAX);
      zoom.value = toSlider(S.barW);
      MV.rescaleTimeline();
      sc.scrollLeft = Math.max(0, anchorStep * (S.barW / SPB) + H - ax);
      MV.drawOverview();
      clearTimeout(zoomSaveT);
      zoomSaveT = setTimeout(saveLayout, 400);
    };
    MV.setZoom = setZoom;
    zoom.addEventListener('input', () => setZoom(fromSlider(Number(zoom.value)), playheadX()));
    MV.zoomBy = (f) => setZoom(S.barW * f, playheadX());
    $('#zoomIn').addEventListener('click', () => MV.zoomBy(1.4));
    $('#zoomOut').addEventListener('click', () => MV.zoomBy(1 / 1.4));
    // the mouse wheel over the ruler zooms around the pointer
    $('#ruler').addEventListener('wheel', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const r = $('#tlScroll').getBoundingClientRect();
      const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      setZoom(S.barW * MV.wheelZoom(d, e, 1.18), e.clientX - r.left);
    }, { passive: false });
    $('#fitBtn').addEventListener('click', fitSong);

    // Mushjul i tidslinjen: Ctrl = zoom, Alt = spårhöjd, annars scrolla.
    // Om alla spår syns på höjden scrollar hjulet i sidled genom låten.
    // A drag that is cut off (the window loses focus, Alt+Tab, a system dialog, the pointer is taken
    // away) ends like a normal release, so nothing is left half-dragged or stuck to the mouse
    const endDrags = () => window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: -1, clientY: -1 }));
    window.addEventListener('blur', endDrags);
    window.addEventListener('pointercancel', endDrags);
    MV.middlePan($('#tlScroll'));
    $('#tlScroll').addEventListener('wheel', (e) => {
      const sc = e.currentTarget;
      if (e.ctrlKey) {
        e.preventDefault();
        const r = sc.getBoundingClientRect();
        setZoom(S.barW * MV.wheelZoom(e.deltaY, e, 1.15), e.clientX - r.left);
        return;
      }
      if (e.altKey) {
        e.preventDefault();
        setRowH(MV.currentRowH() + (e.deltaY < 0 ? 8 : -8));
        return;
      }
      const noVertical = sc.scrollHeight <= sc.clientHeight + 2;
      if ((noVertical || e.shiftKey) && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        MV.glide(sc, e.deltaY * 1.2, 0, e);
      }
    }, { passive: false });


    $('#viewMenuBtn').addEventListener('click', (e) => MV.menu(e.currentTarget, viewMenuItems()));

    $('#fileMenuBtn').addEventListener('click', async (e) => {
      const anchor = e.currentTarget;
      let recent = [];
      try { recent = await window.api.recentProjects(); } catch (er) { recent = []; }
      MV.menu(anchor, [
        { label: 'Home', icon: 'house', title: 'The start screen: templates, recent projects and lessons (also the app icon)', run: () => MV.startScreen.show() },
        '-',
        { label: 'New project', icon: 'filePlus', kbd: 'Ctrl+N', run: () => MV.newSong(false) },
        { label: 'Open…', icon: 'folderOpen', kbd: 'Ctrl+O', run: MV.openProject },
        ...(recent.length ? ['-', { label: 'Recent projects', header: true }, ...recent.slice(0, 6).map((r) => ({ label: r.name, icon: 'music', title: r.path, run: () => openRecent(r.path) }))] : []),
        '-',
        { label: 'Save', icon: 'save', kbd: 'Ctrl+S', run: () => MV.saveProject(false) },
        { label: 'Save as…', icon: 'save', kbd: 'Ctrl+Shift+S', run: () => MV.saveProject(true) },
        { label: 'Collect All and Save', icon: 'folderOpen', title: 'Copy every sound the song uses (also from downloaded sound packs) into a folder next to it, so the song opens on another computer', run: () => MV.saveProject(false, { collectAll: true }) },
        { label: 'Rename song…', icon: 'pencil', run: renameProject },
        '-',
        { label: 'Export…', icon: 'export', kbd: 'Ctrl+E', title: 'WAV, MP3, stems or MIDI', run: () => MV.exportSong() },
        { label: 'Open the My sounds folder', icon: 'folder', run: () => window.api.openUserFolder() },
        '-',
        { label: 'Backups…', icon: 'history', title: 'Earlier versions of your songs, saved automatically', run: () => MV.openBackups() },
        { label: 'Settings…', icon: 'settings', run: () => MV.openSettings() },
      ]);
    });
    $('#modeBtn').addEventListener('click', (e) => MV.modeMenu(e.currentTarget));
    // mixer channel width: Compact, Normal or Wide (kept per work mode)
    $('#mxWidth').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mxw]');
      if (!b) return;
      L.mxw = b.dataset.mxw;
      saveLayout();
      MV.syncMixerWidth();
    });
    $('#searchBtn').addEventListener('click', () => MV.openPalette());
    $('#helpBtn').addEventListener('click', (e) => MV.helpMenu(e.currentTarget));
    $('#saveBtn').addEventListener('click', () => MV.saveProject(false));
    $('#brandBtn').addEventListener('click', () => MV.startScreen.show());
    $('#phSnapBtn').addEventListener('click', (e) => MV.phSnapMenu(e.currentTarget));
    $('#projName').addEventListener('click', renameProject);
    document.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => MV.setView(b.dataset.view)));

    MV.addTrackMenu = (anchor, pos) => MV.menu(anchor, [
      { label: 'Beats and sounds', header: true },
      { label: 'Drum track', title: 'A drum grid with kick, clap, hats and more', run: () => MV.addTrack('drums', { color: '#f08a6c' }) },
      { label: 'Sampler', title: 'Chop a sound and play it on pads (F2)', run: () => MV.newSamplerTrack() },
      { label: 'Audio track', title: 'For loops, vocals and recordings', run: () => MV.addTrack('audio', { color: '#5fb8e9' }) },
      '-',
      { label: 'Synths (piano roll)', header: true },
      ...Object.keys(MV.SYNTH_PRESETS).map((p, i) => ({ label: p, run: () => MV.addTrack('synth', { preset: p, color: MV.COLORS[(i + 1) % MV.COLORS.length] }) })),
    ], pos);
    $('#addTrackBtn').addEventListener('click', (e) => MV.addTrackMenu(e.currentTarget));

    const LT_TITLE = { sounds: 'Sounds', instruments: 'Instruments', packs: 'Packs' };
    $('#pinLeft').addEventListener('click', () => { L.leftDock = L.leftDock === false; applyLayout(); saveLayout(); relayout(); });
    MV.setLibMode = (mode) => {
      L.libMode = mode || (L.libMode === 'browse' ? 'compact' : 'browse');
      if (!L.leftOpen) setPanel('left', true);
      applyLayout(); saveLayout(); relayout();
      if (S.ltab === 'packs') MV.renderPacks();
      if (S.ltab === 'instruments' && MV.renderInstruments) MV.renderInstruments();
    };
    $('#libModeBtn').addEventListener('click', () => MV.setLibMode());
    // unpinned: while a sound is dragged out, the library lets the timeline under it take the drop,
    // and it closes once the sound has been dropped
    const lpEl = $('#leftPanel');
    lpEl.addEventListener('dragstart', () => {
      if (L.leftDock !== false || !L.leftOpen) return;
      setTimeout(() => lpEl.classList.add('drag-out'), 0);
    });
    // a library sound dropped anywhere outside the library (the timeline, a track, the sampler)
    document.addEventListener('drop', (e) => {
      if (L.leftDock !== false || !L.leftOpen || e.target.closest('#leftPanel')) return;
      const types = e.dataTransfer ? [...e.dataTransfer.types] : [];
      if (types.includes('application/x-mv-sound')) setTimeout(() => { lpEl.classList.remove('drag-out'); setPanel('left', false); }, 0);
    }, true);
    lpEl.addEventListener('dragend', (e) => {
      lpEl.classList.remove('drag-out');
      if (L.leftDock !== false || !L.leftOpen) return;
      if (e.dataTransfer && e.dataTransfer.dropEffect !== 'none') setPanel('left', false);
    });
    // a click outside the floating library closes it
    document.addEventListener('pointerdown', (e) => {
      if (L.leftDock !== false || !L.leftOpen) return;
      if (e.target.closest('#leftPanel, #libRail, #menuLayer, .dlg-layer, .pal-layer, .resizer')) return;
      setPanel('left', false);
    }, true);
    const CAT_TITLE = { All: 'All sounds', 'My sounds': 'My Sounds', Instrument: 'Real instruments', Recent: 'Recently used' };
    // show a section of the library (sounds of a kind, instruments or packs)
    MV.showLib = (tab, cat) => {
      if (!L.leftOpen) setPanel('left', true);
      S.ltab = tab;
      if (tab === 'sounds' && cat && cat !== S.libCat) { S.libCat = cat; S.libSub = ''; }
      $('#lpTitle').textContent = tab === 'sounds' ? (CAT_TITLE[S.libCat] || S.libCat) : LT_TITLE[tab] || '';
      document.querySelectorAll('.ltab').forEach((x) => { x.hidden = x.id !== 'ltab-' + S.ltab; });
      if (tab === 'packs') MV.renderPacks();
      if (tab === 'sounds') { MV.renderLibrary(); MV.renderLibRows(true); }
      applyLayout();
    };
    // a rail button: shows its section; the one already showing closes the library
    document.querySelectorAll('#libRail [data-lcat], #libRail [data-ltab]').forEach((b) => b.addEventListener('click', (ev) => {
      const tab = b.dataset.lcat ? 'sounds' : b.dataset.ltab;
      const cat = b.dataset.lcat || null;
      const showing = L.leftOpen && S.ltab === tab && (!cat || (S.libCat || 'All') === cat);
      if (ev.isTrusted && showing) { setPanel('left', false); return; }
      MV.showLib(tab, cat);
    }));
    $('#railMore').addEventListener('click', (e) => {
      const counts = {};
      for (const it of S.libItems || []) counts[it.cat] = (counts[it.cat] || 0) + 1;
      const more = ['Guitar', 'Orchestral', 'Instrument', 'MIDI', 'Stems', 'Other'].filter((c) => counts[c]);
      MV.menu(e.currentTarget, more.length ? more.map((c) => ({ label: (S.libCat === c ? '✓ ' : '\u2003 ') + (CAT_TITLE[c] || c), kbd: String(counts[c]), run: () => MV.showLib('sounds', c) })) : [{ label: 'No other kinds yet', run: () => {} }], (() => { const r = e.currentTarget.getBoundingClientRect(); return { x: r.right + 6, y: r.top }; })());
    });
    // Editor / Sampler / Mixer in the toolbar show the panel below the timeline; clicking the one that
    // is showing hides the panel
    document.querySelectorAll('[data-btab]').forEach((b) => b.addEventListener('click', () => {
      const name = b.dataset.btab;
      const showing = L.bottomOpen && (name === 'sampler' ? S.view === 'sampler' : S.view !== 'sampler' && S.btab === name);
      if (showing) { setPanel('bottom', false); return; }
      if (!L.bottomOpen) { L.bottomOpen = true; L.autoFolded = false; }
      MV.setBtab(name);
      applyLayout();
      relayout();
    }));
    document.querySelectorAll('[data-rtab]').forEach((b) => b.addEventListener('click', () => { S.rtab = b.dataset.rtab; MV.renderInspector(); }));

    $('#libSearch').addEventListener('input', MV.renderLibrary);
    // Down in the search box goes on into the list (Up/Down play, Enter adds); Escape clears the search
    $('#libSearch').addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'ArrowDown') { e.preventDefault(); const l = $('#libList'); l.focus(); l.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); }
      else if (e.key === 'Escape' && e.target.value) { e.preventDefault(); e.target.value = ''; MV.renderLibrary(); }
    });
    $('#importBtn').addEventListener('click', async () => {
      const r = await window.api.importDialog();
      if (!r) return;
      S.libCat = 'My sounds';
      MV.setLibrary(r.library);
      MV.toast(r.imported.length ? `Imported ${r.imported.length} sounds` : 'No audio files were chosen');
    });
    // Filer släppta på biblioteket importeras
    const left = document.querySelector('.left');
    left.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
    left.addEventListener('drop', async (e) => {
      if (!e.dataTransfer.files.length) return;
      e.preventDefault();
      // ZIP-filer och mappar blir ljudpaket, enstaka ljudfiler hamnar i Mina ljud
      const files = [...e.dataTransfer.files];
      const paths = files.map((f) => { try { return window.api.pathForFile(f); } catch (er) { return ''; } });
      const packs = paths.filter((p) => p && (/\.zip$/i.test(p) || !/\.[a-z0-9]{2,4}$/i.test(p)));
      if (packs.length) { await MV.importPackPaths(packs); return; }
      await MV.importFiles(files);
      S.libCat = 'My sounds';
      MV.renderLibrary();
    });
    document.addEventListener('dragover', (e) => e.preventDefault());
    document.addEventListener('drop', (e) => e.preventDefault());

    setupLayout();

    window.api.onCloseRequested(async () => {
      const r = await window.api.confirmClose(S.dirty, S.P && S.P.name);
      if (r === 'save') {
        if (await MV.saveProject(false)) await window.api.confirmClose(false);
      }
    });
    window.addEventListener('resize', relayout);
    window.addEventListener('resize', () => MV.updateMoreHint && MV.updateMoreHint());
  }

  // ---------- The bars fit the window: less important controls step aside when space runs out ----------
  function natural(el) {
    const cs = getComputedStyle(el);
    const gap = parseFloat(cs.columnGap) || 0;
    let w = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
    let n = 0;
    for (const k of el.children) {
      const kcs = getComputedStyle(k);
      if (kcs.display === 'none' || kcs.position === 'absolute' || kcs.position === 'fixed') continue;
      n++;
      if (k.classList.contains('spacer')) continue;
      const nested = /\btb-(left|center|right|group)\b/.test(k.className);
      w += (nested ? natural(k) : Math.max(k.offsetWidth, k.scrollWidth)) + parseFloat(kcs.marginLeft) + parseFloat(kcs.marginRight);
    }
    return w + gap * Math.max(0, n - 1);
  }
  function fitBar(el, max) {
    if (!el || !el.offsetParent) return;
    for (let i = 1; i <= max; i++) el.classList.remove('c' + i);
    let lvl = 0;
    while (lvl < max && natural(el) > el.clientWidth - 2) { lvl++; el.classList.add('c' + lvl); }
  }
  let fitQueued = false;
  MV.fitBars = () => {
    if (fitQueued) return;
    fitQueued = true;
    requestAnimationFrame(() => { fitQueued = false; fitBar($('.topbar'), 13); fitBar($('.tl-toolbar'), 12); });
  };

  // ---------- Layout: minimera, ändra storlek, gränssnittsstorlek ----------
  const L = {
    leftW: 320, leftWB: 380, libMode: 'compact', rightW: 290, bottomH: 280, leftDock: true,
    leftOpen: true, rightOpen: true, bottomOpen: true, bottomMax: false,
    uiZoom: 1,
  };
  // library: Compact is about 232 px in all (a 40 px icon rail and a 192 px panel), Browse is wider
  // with names in the rail; each mode keeps its own width
  const RAIL_W = { compact: 40, browse: 144 };
  const LIB_LIM = { compact: [176, 300], browse: [300, 620] };
  const LIB_W = { compact: 192, browse: 380 };
  const libLim = () => LIB_LIM[L.libMode === 'browse' ? 'browse' : 'compact'];
  const libW = () => (L.libMode === 'browse' ? L.leftWB : L.leftW);
  // ---------- Work modes: Essential, Studio, Professional ----------
  // A mode changes how the studio looks and how much it shows, never the song or its sound. Each mode
  // keeps its own panel layout and track height (mv:layout:<mode>, mv:view:<mode>).
  const MODES = ['essential', 'studio', 'professional'];
  const MODE_INFO = {
    essential: { name: 'Beginner', short: 'Beginner', blurb: 'For getting started: bigger buttons and tracks, labels on everything, clear next steps and a simple mixer.' },
    studio: { name: 'Studio', short: 'Studio', blurb: 'Every tool with a balanced layout: the full sampler, mixer and panels you can arrange.' },
    professional: { name: 'Professional', short: 'Pro', blurb: 'Compact: more room for the timeline, exact numbers, automation and advanced tools at hand.' },
  };
  // what a mode starts with the first time it is used (after that, your own layout is kept)
  const MODE_START = {
    essential: { view: { rowH: 84, rowAuto: false }, layout: { rightOpen: false, leftOpen: true, bottomOpen: true }, mxw: 'normal' },
    studio: { view: {}, layout: {}, mxw: 'normal' },
    professional: { view: { rowH: 54, rowAuto: false }, layout: { leftOpen: true, rightOpen: false }, mxw: 'compact' },
  };
  MV.MODES = MODES;
  MV.MODE_INFO = MODE_INFO;
  const L_DEFAULT = JSON.parse(JSON.stringify(L));
  // the view settings every mode starts from (then the mode's own start values, then what you chose
  // in that mode): nothing from one mode leaks into another
  const VIEW_KEYS = ['barW', 'rowH', 'rowAuto', 'hideEmpty', 'phSnap'];
  const VIEW_DEFAULT = {};
  // before 1.11 there was one layout for everything: it is used once, for the mode you were in
  const hadModes = () => MODES.some((m) => store.get('mv:layout:' + m) != null);
  function applyView(mode) {
    let own = {};
    try { own = JSON.parse(store.get('mv:view:' + mode) || (!hadModes() ? store.get('mv:view') : null) || '{}'); } catch (e) { own = {}; }
    const v = Object.assign({}, VIEW_DEFAULT, MODE_START[mode].view, own);
    for (const k of VIEW_KEYS) if (v[k] !== undefined) S[k] = v[k];
  }
  function readMode() {
    const m = store.get('mv:mode');
    if (MODES.includes(m)) return m;
    // before 1.11: Essential mode on or off
    const ess = store.get('mv:essential');
    if (ess != null) return ess === '1' ? 'essential' : 'studio';
    return store.get('mv:layout') == null ? 'essential' : 'studio';
  }
  function markMode() {
    document.body.classList.toggle('essential', S.mode === 'essential');
    document.body.classList.toggle('mode-essential', S.mode === 'essential');
    document.body.classList.toggle('mode-studio', S.mode === 'studio');
    document.body.classList.toggle('mode-pro', S.mode === 'professional');
    document.body.dataset.mode = S.mode;
    const mn = $('#modeName');
    if (mn) {
      mn.textContent = MODE_INFO[S.mode].name;
      $('#modeBtn').dataset.short = MODE_INFO[S.mode].short;
      $('#modeBtn').setAttribute('aria-label', 'Work mode: ' + MODE_INFO[S.mode].name);
    }
  }
  function loadLayout() {
    S.mode = readMode();
    S.essential = S.mode === 'essential';
    markMode();
    for (const k of VIEW_KEYS) VIEW_DEFAULT[k] = S[k];
    const saved = store.get('mv:layout:' + S.mode) || (!hadModes() ? store.get('mv:layout') : null);
    try { Object.assign(L, JSON.parse(saved || '{}')); } catch (e) { /* ok */ }
    if (!store.get('mv:layout:' + S.mode)) Object.assign(L, MODE_START[S.mode].layout);
    L.mxw = ['compact', 'normal', 'wide'].includes(L.mxw) ? L.mxw : MODE_START[S.mode].mxw;
    L.bottomFull = false; // full screen is for now, not for the next start
    // 1.4.1: the library is never narrower than 280 px (older versions saved narrower widths)
    // 1.7: a compact library (about 232 px with its icon rail)
    if (!(L.lv >= 3)) { L.leftW = LIB_W.compact; L.leftWB = LIB_W.browse; L.libMode = 'compact'; L.lv = 3; }
    L.leftW = clamp(Number(L.leftW) || LIB_W.compact, ...LIB_LIM.compact);
    L.leftWB = clamp(Number(L.leftWB) || LIB_W.browse, ...LIB_LIM.browse);
    if (L.libMode !== 'browse') L.libMode = 'compact';
    // every saved value is checked: a number where a number belongs, inside its range
    const okNum = (v) => typeof v === 'number' && Number.isFinite(v);
    L.rightW = clamp(okNum(L.rightW) ? L.rightW : 290, 240, 520);
    L.bottomH = clamp(okNum(L.bottomH) ? L.bottomH : 280, 120, 2000);
    for (const k of ['samplerH', 'mixerH']) if (!okNum(L[k]) || L[k] < 0 || L[k] > 3000) L[k] = 0;
    for (const k of ['leftOpen', 'rightOpen', 'bottomOpen', 'bottomMax', 'rightDock']) if (k in L && typeof L[k] !== 'boolean') L[k] = !!L[k];
    for (const k of ['leftFloat', 'rightFloat']) {
      const f = L[k];
      if (f && !(okNum(f.x) && okNum(f.y) && okNum(f.h) && f.x >= 0 && f.y >= 0 && f.h > 0 && f.x < 10000 && f.y < 10000 && f.h < 10000)) delete L[k];
    }
    // unpinned, the library only opens when it is asked for
    if (L.leftDock === false) L.leftOpen = false;
    applyView(S.mode);
  }
  function saveLayout() {
    const lay = JSON.stringify(L);
    const view = JSON.stringify({ barW: S.barW, rowH: S.rowH, rowAuto: S.rowAuto, hideEmpty: S.hideEmpty, phSnap: S.phSnap });
    store.set('mv:layout', lay);
    store.set('mv:view', view);
    if (S.mode) { store.set('mv:layout:' + S.mode, lay); store.set('mv:view:' + S.mode, view); }
  }
  // switch work mode: the current layout is kept for this mode, the other mode's layout comes back
  MV.setMode = (mode, quiet) => {
    if (!MODES.includes(mode) || mode === S.mode) { if (MODES.includes(mode)) markMode(); return; }
    saveLayout();
    S.mode = mode;
    S.essential = mode === 'essential';
    store.set('mv:mode', mode);
    store.set('mv:essential', S.essential ? '1' : '0');
    markMode();
    const lay = store.get('mv:layout:' + mode);
    const keep = { lv: L.lv };
    for (const k of Object.keys(L)) delete L[k];
    Object.assign(L, JSON.parse(JSON.stringify(L_DEFAULT)), keep);
    if (lay) { try { Object.assign(L, JSON.parse(lay)); } catch (e) { /* defaults */ } } else Object.assign(L, MODE_START[mode].layout, { leftW: LIB_W.compact, leftWB: LIB_W.browse, libMode: 'compact', lv: 3 });
    if (!['compact', 'normal', 'wide'].includes(L.mxw)) L.mxw = MODE_START[mode].mxw;
    L.bottomFull = false;
    applyView(mode);
    applyLayout();
    saveLayout();
    MV.renderAll();
    if (MV.renderLibrary) MV.renderLibrary();
    relayout();
    if (MV.fitBars) MV.fitBars();
    MV.emit('mode', mode);
    if (MV.startOpen && MV.startOpen() && MV.startScreen) MV.startScreen.render();
    if (!quiet) MV.toast(`${MODE_INFO[mode].name}: ${MODE_INFO[mode].blurb} Your song and its sound do not change.`, 4800);
  };
  MV.modeMenu = (anchor) => {
    const ws = MV.workspaceItems ? MV.workspaceItems() : [];
    MV.menu(anchor, [
      { label: 'Work mode', header: true },
      ...MODES.map((m) => ({ label: (S.mode === m ? '✓ ' : '\u2003 ') + MODE_INFO[m].name, title: MODE_INFO[m].blurb, run: () => MV.setMode(m) })),
      ...(ws.length ? ['-', ...ws, { label: '\u2003 Keyboard shortcuts…', title: 'Give any command your own shortcut', run: () => MV.openShortcutEditor() }] : []),
      '-',
      { label: 'Each mode keeps its own layout. Your song never changes.', header: true },
    ]);
  };
  // a workspace: the panels and the view, as they are now (not the bottom panel's full screen)
  MV.workspaceCapture = () => {
    const lay = JSON.parse(JSON.stringify(L));
    delete lay.bottomFull;
    const view = {};
    for (const k of VIEW_KEYS) view[k] = S[k];
    return { lay, view };
  };
  MV.workspaceApply = (w) => {
    const keep = { lv: L.lv, uiZoom: L.uiZoom };
    for (const k of Object.keys(L)) delete L[k];
    Object.assign(L, JSON.parse(JSON.stringify(L_DEFAULT)), JSON.parse(JSON.stringify(w.lay || {})), keep);
    L.bottomFull = false;
    if (!['compact', 'normal', 'wide'].includes(L.mxw)) L.mxw = MODE_START[S.mode].mxw;
    if (w.view) for (const k of VIEW_KEYS) if (w.view[k] !== undefined) S[k] = w.view[k];
    applyLayout();
    saveLayout();
    MV.renderAll();
    if (MV.renderLibrary) MV.renderLibrary();
    relayout();
    if (MV.fitBars) MV.fitBars();
  };
  MV.saveLayout = saveLayout;

  // ---------- Floating panels you can move ----------
  // Unpinned, the library and the inspector float over the timeline. Drag one by its top bar to
  // put it anywhere, drag its bottom edge to make it taller or shorter; double-click the top bar to
  // send it back to its usual place. Where you put it is remembered.
  const FLOAT_MIN_H = 220;
  // the box the floating panel moves in (the part of the window under the top bar)
  const floatBox = (panel) => panel.offsetParent || $('.workspace');
  function clampFloat(pos, panel) {
    const ws = floatBox(panel);
    const W = ws.clientWidth, H = ws.clientHeight;
    const w = panel.offsetWidth || 300;
    const h = clamp(pos.h || H, Math.min(FLOAT_MIN_H, H), H);
    return { x: Math.round(clamp(pos.x, 0, Math.max(0, W - w))), y: Math.round(clamp(pos.y, 0, Math.max(0, H - h))), h: Math.round(h) };
  }
  function placeFloat(panel, pos) {
    if (!pos) { panel.classList.remove('moved'); return; }
    const p = clampFloat(pos, panel);
    panel.classList.add('moved');
    panel.style.setProperty('--fx', p.x + 'px');
    panel.style.setProperty('--fy', p.y + 'px');
    panel.style.setProperty('--fh', p.h + 'px');
  }
  function floatMover(panel, handle, key) {
    const swallowClick = () => {
      const stop = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener('click', stop, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0);
    };
    const drag = (e, mode) => {
      const box = floatBox(panel);
      const ws = box.getBoundingClientRect();
      const r = panel.getBoundingClientRect();
      // a panel as tall as the window gets shorter when it is first moved, so it can go up and down
      const fullH = r.height >= box.clientHeight - 2;
      const startH = mode === 'move' && fullH && !panel.classList.contains('moved') ? Math.round(box.clientHeight * 0.72) : r.height;
      const x0 = e.clientX, y0 = e.clientY;
      let on = false;
      const mv = (ev) => {
        const dx = ev.clientX - x0, dy = ev.clientY - y0;
        if (!on) {
          if (Math.hypot(dx, dy) < 5) return;
          on = true;
          panel.classList.add('moving');
          document.body.classList.add(mode === 'move' ? 'panning' : 'v-resizing');
        }
        const pos = mode === 'move'
          ? { x: r.left - ws.left - box.clientLeft + dx, y: r.top - ws.top - box.clientTop + dy, h: startH }
          : { x: r.left - ws.left - box.clientLeft, y: r.top - ws.top - box.clientTop, h: r.height + dy };
        L[key] = clampFloat(pos, panel);
        placeFloat(panel, L[key]);
      };
      const up = () => {
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (!on) return;
        panel.classList.remove('moving');
        document.body.classList.remove('panning', 'v-resizing');
        swallowClick();
        saveLayout();
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    };
    handle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !panel.classList.contains('floating')) return;
      if (e.target.closest('input, select, textarea, .resizer')) return;
      drag(e, 'move');
    });
    handle.addEventListener('dblclick', (e) => {
      if (!panel.classList.contains('floating') || e.target.closest('button, input')) return;
      delete L[key];
      applyLayout();
      saveLayout();
    });
    // the bottom edge sets the height
    const grip = document.createElement('div');
    grip.className = 'float-grip';
    grip.title = 'Drag to make the panel taller or shorter';
    panel.append(grip);
    grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !panel.classList.contains('floating')) return;
      e.preventDefault();
      e.stopPropagation();
      if (!L[key]) { const ws = floatBox(panel).getBoundingClientRect(), r = panel.getBoundingClientRect(); L[key] = { x: r.left - ws.left, y: r.top - ws.top, h: r.height }; placeFloat(panel, L[key]); }
      drag(e, 'height');
    });
  }

  MV.syncMixerWidth = () => {
    const w = ['compact', 'normal', 'wide'].includes(L.mxw) ? L.mxw : 'normal';
    document.body.dataset.mxw = w;
    const g = $('#mxWidth');
    if (!g) return;
    g.hidden = !(S.btab === 'mixer' && S.view !== 'sampler' && L.bottomOpen);
    g.querySelectorAll('[data-mxw]').forEach((b) => { const on = b.dataset.mxw === w; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  };
  function applyLayout() {
    MV.syncMixerWidth();
    const ws = $('#workspace');
    const RAIL = 0; // a hidden panel takes no room: the toolbar buttons bring it back
    // on a small window the side panels give the timeline room: neither takes more than about a
    // fifth of the width (the saved width comes back when the window is bigger)
    const side = Math.max(240, Math.round(window.innerWidth * 0.21));
    // the library is 300 px by default (drag its edge to change it); pinned it sits beside the
    // timeline, unpinned it floats over it while open
    // never narrower than 280 px; on a small window it gives the timeline room by taking at most
    // 40 % of the width (the saved width comes back when the window is bigger)
    const browse = L.libMode === 'browse';
    const [lmin, lmax] = libLim();
    const lw = clamp(libW(), lmin, Math.max(lmin, Math.min(lmax, Math.round(window.innerWidth * 0.4))));
    const lfloat = L.leftDock === false;
    ws.classList.toggle('lib-wide', browse);
    ws.style.setProperty('--rail-w', RAIL_W[browse ? 'browse' : 'compact'] + 'px');
    ws.style.setProperty('--left-w', (L.leftOpen && !lfloat ? lw : RAIL) + 'px');
    const lp = $('#leftPanel');
    lp.classList.toggle('floating', lfloat && L.leftOpen);
    lp.classList.toggle('browse', browse);
    lp.style.setProperty('--lfloat-w', lw + 'px');
    placeFloat(lp, lfloat && L.leftOpen ? L.leftFloat : null);
    // pinned: the library has its own room and the timeline gets narrower; unpinned: it opens
    // over the timeline for a moment
    const pl = $('#pinLeft');
    if (pl.dataset.icon !== (lfloat ? 'pinOff' : 'pin')) { pl.dataset.icon = lfloat ? 'pinOff' : 'pin'; pl.__iconed = null; }
    pl.classList.toggle('on', !lfloat);
    pl.setAttribute('aria-pressed', String(!lfloat));
    // the state and what a click does
    pl.title = lfloat ? 'Unpinned: the library opens over the timeline for a moment. Click to pin it' : 'Pinned: the library has its own place beside the timeline. Click to unpin it';
    pl.setAttribute('aria-label', lfloat ? 'Pin library' : 'Unpin library');
    lp.dataset.state = !L.leftOpen ? 'closed' : lfloat ? 'floating' : 'pinned';
    const mb2 = $('#libModeBtn');
    if (mb2.dataset.icon !== (browse ? 'mini' : 'maxi')) { mb2.dataset.icon = browse ? 'mini' : 'maxi'; mb2.__iconed = null; }
    mb2.classList.toggle('on', browse);
    mb2.setAttribute('aria-pressed', String(browse));
    mb2.title = browse ? 'Compact mode: a narrow library while you make music' : 'Browse mode: a wider library for finding sounds';
    mb2.setAttribute('aria-label', mb2.title);
    document.querySelectorAll('#libRail .lr-btn').forEach((b) => { if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', b.querySelector('.lr-t').textContent); });
    MV.fillIcons(pl.parentElement);
    const RAIL_CATS = ['All', 'Drums', 'Bass', 'Keys', 'Synths', 'Vocals', 'FX', 'Favorites', 'Recent', 'My sounds'];
    document.querySelectorAll('#libRail .lr-btn').forEach((b) => {
      let on;
      if (b.dataset.lcat) on = S.ltab === 'sounds' && (S.libCat || 'All') === b.dataset.lcat;
      else if (b.id === 'railMore') on = S.ltab === 'sounds' && !RAIL_CATS.includes(S.libCat || 'All');
      else on = b.dataset.ltab === S.ltab;
      b.classList.toggle('on', L.leftOpen && on);
      b.classList.toggle('current', !L.leftOpen && on);
    });
    $('#libRail').dataset.state = lp.dataset.state;
    // In a window under 1600 px the inspector floats over the timeline when it is open, instead of
    // taking room from it (the pin docks it beside the timeline again).
    const narrow = window.innerWidth < 1600;
    const floating = narrow && !L.rightDock;
    ws.style.setProperty('--right-w', (L.rightOpen && !floating ? Math.min(L.rightW, side) : RAIL) + 'px');
    $('#leftPanel').classList.toggle('collapsed', !L.leftOpen);
    const rp = $('#rightPanel');
    rp.classList.toggle('collapsed', !L.rightOpen);
    rp.classList.toggle('floating', floating && L.rightOpen);
    rp.style.setProperty('--float-w', Math.min(Math.max(L.rightW, 280), 340) + 'px');
    placeFloat(rp, floating && L.rightOpen ? L.rightFloat : null);
    const pin = $('#pinRight');
    pin.hidden = !narrow;
    pin.dataset.icon = floating ? 'pin' : 'pinOff';
    pin.classList.toggle('on', !floating);
    pin.title = floating ? 'Keep the inspector beside the timeline (it then takes room from the timeline)' : 'Let the inspector float over the timeline when it is open, so the music keeps its room';
    const center = $('#center');
    center.classList.toggle('bottom-collapsed', !L.bottomOpen);
    center.classList.toggle('bottom-full', !!(L.bottomFull && L.bottomOpen));
    const fb = $('#fullBottomBtn');
    fb.classList.toggle('on', !!L.bottomFull);
    const arr = $('[data-ws="arrange"]');
    if (arr) arr.classList.toggle('on', !L.bottomOpen);
    if (MV.updateMoreHint) requestAnimationFrame(MV.updateMoreHint);
    // a closed panel leaves no workspace below the timeline lit
    if (!L.bottomOpen) document.querySelectorAll('[data-btab]').forEach((b) => b.classList.remove('on'));
    fb.querySelector('.bt-t').textContent = L.bottomFull ? 'Exit full screen' : 'Full screen';
    fb.querySelector('[data-icon]').dataset.icon = L.bottomFull ? 'shrink' : 'expand';
    fb.hidden = !L.bottomOpen;
    const maxH = Math.round(center.clientHeight * 0.68);
    // the sampler gets more room (its own height); the editor never takes more than half the height
    // on a low screen, so the tracks stay visible
    const ch = center.clientHeight;
    const smp = S.view === 'sampler';
    // the mixer keeps its own height too: its channel strips need room for the knobs and the fader
    const mix = !smp && S.btab === 'mixer';
    const want = smp ? (L.samplerH || Math.round(ch * 0.6)) : mix ? (L.mixerH || 560) : L.bottomH;
    const cap = smp ? Math.round(ch * 0.78) : mix ? Math.max(200, Math.round(ch * 0.66)) : Math.max(180, Math.round(ch * 0.5));
    const emptySmp = smp && MV.samplerHasSound && !MV.samplerHasSound() && !L.bottomMax;
    const h = emptySmp ? 236 : L.bottomMax ? Math.max(maxH, 300) : Math.max(smp ? 320 : 150, Math.min(want, cap));
    const changed = center.style.getPropertyValue('--bottom-h') !== h + 'px';
    center.style.setProperty('--bottom-h', h + 'px');
    $('#toggleLeftBtn').classList.toggle('on', L.leftOpen);
    // the Library button is there to bring the library back; while it shows, its own Hide button closes it
    // the rail of library icons replaces the toolbar's Library button
    $('#toggleLeftBtn').hidden = true;
    $('#toggleLeftBtn').nextElementSibling.hidden = true;
    $('#toggleRightBtn').classList.toggle('on', L.rightOpen);
    const cb = $('#collapseBottomBtn');
    cb.dataset.icon = L.bottomOpen ? 'chevDown' : 'chevUp';
    cb.title = L.bottomOpen ? 'Hide the panel (Ctrl+J)' : 'Show the panel (Ctrl+J)';
    const mb = $('#maxBottomBtn');
    mb.dataset.icon = L.bottomMax ? 'restore' : 'maximize';
    mb.hidden = !L.bottomOpen;
    MV.fillIcons();
    MV.fitBars();
    return changed;
  }

  function relayout() {
    clearTimeout(relayout._t);
    relayout._t = setTimeout(() => {
      applyLayout();
      MV.renderTimeline();
      MV.renderEditor();
      MV.drawOverview();
    }, 60);
  }

  // Se till att nedre panelen är öppen och minst så här hög (t.ex. för samplern)
  MV.ensureBottom = (h) => {
    let changed = false;
    if (!L.bottomOpen) { L.bottomOpen = true; changed = true; }
    if (!L.bottomMax && L.bottomH < h && $('#center').clientHeight > h + 260) { L.bottomH = h; changed = true; }
    if (changed) { applyLayout(); saveLayout(); relayout(); }
  };

  // The edit panel folds away by itself when there is nothing to edit (a clip is deselected or
  // deleted), and opens again when you pick a clip. Opening or closing it yourself always wins.
  let lastHas = null;
  MV.autoBottom = (has) => {
    const prev = lastHas;
    lastHas = has;
    if (S.view !== 'song' || S.btab !== 'editor' || L.bottomMax) return;
    if (!has && prev !== false && L.bottomOpen) {
      L.bottomOpen = false;
      L.autoFolded = true;
      applyLayout();
      setTimeout(relayout, 0);
    } else if (has && !L.bottomOpen && L.autoFolded) {
      L.bottomOpen = true;
      L.autoFolded = false;
      applyLayout();
      setTimeout(relayout, 0);
    }
  };

  MV.inspectorFloating = () => window.innerWidth < 1600 && !L.rightDock;
  function setPanel(which, open) {
    if (which === 'left') L.leftOpen = open == null ? !L.leftOpen : open;
    if (which === 'right') L.rightOpen = open == null ? !L.rightOpen : open;
    if (which === 'bottom') { L.bottomOpen = open == null ? !L.bottomOpen : open; L.autoFolded = false; }
    applyLayout();
    saveLayout();
    relayout();
  }
  MV.setPanel = setPanel;
  MV.applyLayout = () => applyLayout();
  // after a switch between editor, sampler and mixer: resize the panel when its height changed
  MV.fitBottom = () => { if (applyLayout()) relayout(); };

  function setRowH(h) {
    S.rowAuto = false;
    S.rowH = clamp(Math.round(h), 32, 180);
    syncRowBtns();
    MV.renderTimeline();
    saveLayout();
  }
  function syncRowBtns() { /* the track height is set in the View menu and the toolbar */ }
  const ROW_SIZES = [['Small', 52], ['Medium', 68], ['Large', 96]];
  function rowHItems() {
    const chk = (on, label) => (on ? '✓ ' : '\u2003 ') + label;
    return [
      { label: 'Track height', header: true },
      ...ROW_SIZES.map(([n, h]) => ({ label: chk(!S.rowAuto && Math.abs(S.rowH - h) < 6, n), run: () => setRowH(h) })),
      { label: chk(S.rowAuto, 'Fit to the window'), title: 'All tracks share the height of the timeline', run: () => { S.rowAuto = true; MV.renderTimeline(); saveLayout(); } },
      { label: '\u2003 Show all tracks', kbd: 'G', title: 'Make the tracks slim enough that every one is in view', run: () => MV.fitTracks() },
      '-',
      { label: '\u2003 Taller', title: 'Also Alt + mouse wheel over the timeline', run: () => setRowH(MV.currentRowH() + 12) },
      { label: '\u2003 Shorter', run: () => setRowH(MV.currentRowH() - 12) },
    ];
  }
  MV.rowHItems = rowHItems;
  // every track in view at once: as tall as the timeline allows (down to slim one-line tracks)
  MV.fitTracks = () => {
    const sc = $('#tlScroll');
    const n = Math.max(1, document.querySelectorAll('#tlRows .tl-row[data-tid]').length);
    // not enough room even for slim tracks: the panel below closes (Arrange), like a bigger view
    if (L.bottomOpen && !L.bottomFull && (sc.clientHeight - 88) / n < 32) {
      setPanel('bottom', false);
      applyLayout();
    }
    const avail = sc.clientHeight - 32 - 56;
    setRowH(Math.floor(clamp(avail / n, 32, 150)));
    sc.scrollTop = 0;
    MV.toast(avail / n < 32 ? 'Tracks are as slim as they go. Scroll for the rest, or fold groups.' : 'All tracks fit in the window (G)', 2200);
  };

  function fitSong() {
    MV.emit('fit');
    const sc = $('#tlScroll');
    const end = Math.max(MV.songEnd(S.P), SPB * 8);
    const w = (sc.clientWidth - MV.HEAD_W - 24) / (end / SPB);
    MV.setZoom(w);
    sc.scrollLeft = 0;
    MV.drawOverview();
  }
  MV.fitSong = fitSong;
  function zoomToSelection() {
    const sel = S.P.tracks.flatMap((t) => t.clips).filter((c) => S.sel.has(c.id));
    if (!sel.length) { fitSong(); return; }
    const a = Math.min(...sel.map((c) => c.start)), b = Math.max(...sel.map((c) => c.start + c.length));
    const sc = $('#tlScroll');
    const w = (sc.clientWidth - MV.HEAD_W - 60) / Math.max(1, (b - a) / SPB);
    MV.setZoom(w);
    sc.scrollLeft = Math.max(0, (a * S.barW) / SPB - 30);
    MV.drawOverview();
  }

  function setUiZoom(f) {
    L.uiZoom = clamp(Math.round(f * 100) / 100, 0.7, 1.6);
    window.api.setZoom(L.uiZoom);
    saveLayout();
    relayout();
    MV.toast('Interface size: ' + Math.round(L.uiZoom * 100) + '%');
  }

  // F1 / F3: the editor or the mixer below the timeline
  function showMixer() {
    if (!L.bottomOpen) { L.bottomOpen = true; L.autoFolded = false; }
    MV.setBtab('mixer');
    applyLayout();
    relayout();
  }
  function showEditor() {
    if (!L.bottomOpen) { L.bottomOpen = true; L.autoFolded = false; }
    MV.setBtab('editor');
    applyLayout();
    relayout();
  }
  MV.showMixer = showMixer;
  MV.showEditor = showEditor;

  // Essential mode: the buttons a beginner needs, the rest out of the way (nothing in the song changes;
  // switch it off to see everything again). New installs start with it on.
  // before 1.11 there was only Essential on/off: on is Essential, off is Studio
  MV.setEssential = (on, quiet) => MV.setMode(on ? 'essential' : 'studio', quiet);
  function viewMenuItems() {
    const chk = (on, label) => (on ? '✓ ' : '\u2003 ') + label;
    return [
      { label: chk(S.fullscreen, 'Full screen'), kbd: 'F11', title: 'Beatnivo fills the whole screen. F11 again to go back.', run: () => window.api.toggleFullscreen && window.api.toggleFullscreen() },
      { label: 'Work mode', header: true },
      ...MODES.map((m) => ({ label: chk(S.mode === m, MODE_INFO[m].name + (m === 'essential' ? ' mode (fewer buttons)' : ' mode')), title: MODE_INFO[m].blurb, run: () => MV.setMode(m) })),
      '-',
      { label: 'Panels', header: true },
      { label: chk(L.leftOpen, 'Library'), kbd: 'Ctrl+B', title: 'Sounds, packs and your own sounds, on the left', run: () => setPanel('left') },
      { label: chk(L.rightOpen, 'Inspector'), kbd: 'I', title: 'Details of the selected clip, track or project, on the right', run: () => setPanel('right') },
      { label: chk(L.bottomOpen, 'Bottom panel'), kbd: 'Ctrl+J', title: 'The editor, sampler or mixer under the timeline', run: () => setPanel('bottom') },
      { label: chk(L.bottomMax, 'Bigger bottom panel'), title: 'Give the bottom panel most of the window', run: () => { L.bottomMax = !L.bottomMax; L.bottomOpen = true; applyLayout(); saveLayout(); relayout(); } },
      { label: chk(L.bottomOpen && S.view !== 'sampler' && S.btab === 'editor', '\u2003Editor'), kbd: 'F1', title: 'Piano roll or drum grid in the bottom panel', run: showEditor },
      { label: chk(L.bottomOpen && S.view === 'sampler', '\u2003Sampler'), kbd: 'F2', title: 'Chop a sound and play it on pads', run: () => MV.setView('sampler') },
      { label: chk(L.bottomOpen && S.view !== 'sampler' && S.btab === 'mixer', '\u2003Mixer'), kbd: 'F3', title: 'Volume, pan, EQ and effects for every track', run: showMixer },
      { label: 'Reset the panels', title: 'Put every panel back to its normal size and place', run: () => { Object.assign(L, { leftW: LIB_W.compact, leftWB: LIB_W.browse, libMode: 'compact', rightW: 290, bottomH: 280, samplerH: 0, mixerH: 0, leftOpen: true, leftDock: true, rightOpen: window.innerWidth >= 1600, rightDock: false, bottomOpen: true, bottomMax: false, bottomFull: false }); delete L.leftFloat; delete L.rightFloat; applyLayout(); saveLayout(); relayout(); } },
      '-',
      { label: 'Timeline', header: true },
      { label: 'Show the whole song', run: fitSong },
      { label: 'Zoom to the selected clips', title: 'Select clips first; without a selection the whole song is shown', run: zoomToSelection },
      { label: 'Zoom in', kbd: '+', run: () => MV.zoomBy(1.4) },
      { label: 'Zoom out', kbd: '−', run: () => MV.zoomBy(1 / 1.4) },
      { label: chk(S.rowAuto, 'Fit track height automatically'), run: () => { S.rowAuto = !S.rowAuto; syncRowBtns(); MV.renderTimeline(); saveLayout(); } },
      { label: 'Taller tracks', title: 'Also Alt + mouse wheel over the timeline', run: () => setRowH(MV.currentRowH() + 12) },
      { label: 'Shorter tracks', run: () => setRowH(MV.currentRowH() - 12) },
      { label: chk(S.hideEmpty, 'Hide empty tracks'), title: 'Tracks without clips are hidden from the timeline (they stay in the song)', run: () => { S.hideEmpty = !S.hideEmpty; MV.renderTimeline(); saveLayout(); } },
      ...((S.P.tracks.some((t) => t.group)) ? [
        { label: 'Fold all groups', run: () => { S.P.folded = [...new Set(S.P.tracks.filter((t) => t.group).map((t) => t.group.id))]; MV.renderTimeline(); } },
        { label: 'Unfold all groups', run: () => { S.P.folded = []; MV.renderTimeline(); } },
      ] : []),
      { label: 'Playhead snap…', title: 'Where the playhead lands when you click or drag on the ruler', run: () => MV.phSnapMenu($('#phSnapBtn')) },
      '-',
      { label: 'Interface', header: true },
      { label: 'Bigger interface', kbd: 'Ctrl +', run: () => setUiZoom(L.uiZoom + 0.1) },
      { label: 'Smaller interface', kbd: 'Ctrl −', run: () => setUiZoom(L.uiZoom - 0.1) },
      { label: 'Normal size', kbd: 'Ctrl 0', run: () => setUiZoom(1) },
      ...THEMES.map((th) => ({ label: chk(MV.theme() === th, THEME_NAME[th] + ' theme'), title: { light: 'Bright and clear', dark: 'Dark blue, easy on the eyes', graphite: 'Calm neutral grey, for long sessions' }[th], run: () => setTheme(th) })),
    ];
  }

  function setupLayout() {
    // Minimera / visa
    $('#collapseLeft').addEventListener('click', () => setPanel('left', false));
    $('#collapseRight').addEventListener('click', () => setPanel('right', false));
    $('#toggleLeftBtn').addEventListener('click', () => setPanel('left'));
    $('#toggleRightBtn').addEventListener('click', () => setPanel('right'));
    $('#collapseBottomBtn').addEventListener('click', () => setPanel('bottom'));
    $('#maxBottomBtn').addEventListener('click', () => { L.bottomMax = !L.bottomMax; L.bottomFull = false; applyLayout(); saveLayout(); relayout(); });
    // full screen: the editor, sampler or mixer takes the whole window below the toolbar
    MV.setBottomFull = (on) => { L.bottomFull = on == null ? !L.bottomFull : !!on; if (L.bottomFull) L.bottomOpen = true; applyLayout(); saveLayout(); relayout(); };
    $('#fullBottomBtn').addEventListener('click', () => MV.setBottomFull());
    $('#exportBtn').addEventListener('click', () => MV.exportSong());
    $('#rowHBtn').addEventListener('click', (e) => MV.menu(e.currentTarget, rowHItems()));
    document.querySelectorAll('[data-open-left]').forEach((b) => b.addEventListener('click', () => {
      setPanel('left', true);
      const tab = document.querySelector(`[data-ltab="${b.dataset.openLeft}"]`);
      if (tab) tab.click();
    }));
    document.querySelectorAll('[data-open-right]').forEach((b) => b.addEventListener('click', () => {
      setPanel('right', true);
      S.rtab = b.dataset.openRight;
      MV.renderInspector();
    }));
    // a click on the header of a hidden panel opens it; a double-click on it hides or shows it
    document.querySelector('.bottom-head').addEventListener('click', (e) => { if (!L.bottomOpen && !e.target.closest('button')) setPanel('bottom', true); });
    document.querySelector('.bottom-head').addEventListener('dblclick', (e) => { if (L.bottomOpen && !e.target.closest('button')) setPanel('bottom'); });

    // Dra i kanterna för att ändra bredd
    document.querySelectorAll('.resizer').forEach((rz) => {
      rz.addEventListener('pointerdown', (e) => {
        const which = rz.dataset.resize;
        const x0 = e.clientX;
        const w0 = which === 'left' ? clamp(libW(), libLim()[0], Math.max(libLim()[0], Math.min(libLim()[1], Math.round(window.innerWidth * 0.4)))) : L.rightW;
        rz.classList.add('drag');
        rz.setPointerCapture(e.pointerId);
        const onMove = (ev) => {
          const d = ev.clientX - x0;
          const w = which === 'left' ? clamp(w0 + d, ...libLim()) : clamp(w0 - d, 200, 520);
          if (which === 'left') { if (L.libMode === 'browse') L.leftWB = w; else L.leftW = w; } else L.rightW = w;
          applyLayout();
        };
        const onUp = () => {
          rz.classList.remove('drag');
          rz.removeEventListener('pointermove', onMove);
          rz.removeEventListener('pointerup', onUp);
          saveLayout();
          relayout();
        };
        rz.addEventListener('pointermove', onMove);
        rz.addEventListener('pointerup', onUp);
      });
      rz.addEventListener('dblclick', () => { if (rz.dataset.resize === 'left') { if (L.libMode === 'browse') L.leftWB = LIB_W.browse; else L.leftW = LIB_W.compact; } else L.rightW = 290; applyLayout(); saveLayout(); relayout(); });
    });

    // Nedre panelens höjd
    $('#splitter').addEventListener('pointerdown', (e) => {
      const y0 = e.clientY;
      const h0 = $('#bottom').getBoundingClientRect().height;
      const sp = e.currentTarget;
      sp.setPointerCapture(e.pointerId);
      const onMove = (ev) => {
        L.bottomMax = false;
        const h = Math.round(clamp(h0 - (ev.clientY - y0), 150, $('#center').clientHeight * 0.8));
        if (S.view === 'sampler') L.samplerH = h; else if (S.btab === 'mixer') L.mixerH = h; else L.bottomH = h;
        applyLayout();
      };
      const onUp = () => {
        sp.removeEventListener('pointermove', onMove);
        sp.removeEventListener('pointerup', onUp);
        saveLayout();
        relayout();
      };
      sp.addEventListener('pointermove', onMove);
      sp.addEventListener('pointerup', onUp);
    });

    applyLayout();
    syncRowBtns();
    if (L.uiZoom && L.uiZoom !== 1) window.api.setZoom(L.uiZoom);
  }
  MV.layout = L;

  // ---------- Tangentbord ----------
  const KEYMAP = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15 };
  function typingInto(t) {
    return t && (t.tagName === 'INPUT' && !['range', 'checkbox', 'button'].includes(t.type) || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  }

  function onKey(e) {
    if (MV.startOpen && MV.startOpen()) { if (e.key === 'F12') window.api.toggleDevTools(); return; }
    // Ctrl+K: search for anything, also from a text field
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') { e.preventDefault(); MV.openPalette(); return; }
    if (document.querySelector('.pal-layer')) return;
    if (typingInto(e.target)) return;
    if (e.target && e.target.closest && e.target.closest('#libList') && ['ArrowUp', 'ArrowDown', 'Enter'].includes(e.key)) return;
    // your own shortcuts (Studio and Professional) come before the built-in ones
    if (MV.userKey && !document.querySelector('.dlg-layer') && MV.userKey(e)) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();

    if (e.key === 'F12') { window.api.toggleDevTools(); return; }
    if (e.key === 'F1') { e.preventDefault(); showEditor(); return; }
    if (e.key === 'F2') { e.preventDefault(); MV.setView('sampler'); return; }
    if (e.key === 'F3') { e.preventDefault(); showMixer(); return; }
    if (e.key === '?' && !ctrl) { e.preventDefault(); MV.showShortcuts(); return; }
    if (e.key === 'Escape' && L.bottomFull) { MV.setBottomFull(false); return; }
    // I samplern spelar tangenterna 1–4, Q–R, A–F och Z–V de 16 padsen
    if (S.view === 'sampler' && !ctrl && MV.samplerKey && MV.samplerKey(e, true)) return;
    if (ctrl) {
      if (k === 'b') { e.preventDefault(); setPanel('left'); return; }
      if (k === 'i') { e.preventDefault(); setPanel('right'); return; }
      if (k === 'j') { e.preventDefault(); setPanel('bottom'); return; }
      if (k === 'l') { e.preventDefault(); MV.change(() => { S.P.loop.on = !S.P.loop.on; }); return; }
      if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') { e.preventDefault(); setUiZoom(L.uiZoom + 0.1); return; }
      if (e.key === '-' || e.code === 'NumpadSubtract') { e.preventDefault(); setUiZoom(L.uiZoom - 0.1); return; }
      if (e.key === '0' || e.code === 'Numpad0') { e.preventDefault(); setUiZoom(1); return; }
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); MV.undo(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); MV.redo(); }
      else if (k === 's') { e.preventDefault(); MV.saveProject(e.shiftKey); }
      else if (k === 'o') { e.preventDefault(); MV.openProject(); }
      else if (k === 'n') { e.preventDefault(); MV.newSong(false); }
      else if (k === 'e') { e.preventDefault(); MV.exportSong(); }
      else if (k === 'd') { e.preventDefault(); MV.duplicateSelectedClips(); }
      else if (k === 'c' && !e.shiftKey) { e.preventDefault(); MV.copySelection(false); }
      else if (k === 'x') { e.preventDefault(); MV.copySelection(true); }
      else if (k === 'v') { e.preventDefault(); MV.pasteSelection(); }
      else if (k === 'a') { e.preventDefault(); MV.selectAll(); }
      return;
    }
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) togglePlay(); return; }
    if (e.key === 'Home') { S.player.seek(0); $('#tlScroll').scrollLeft = 0; return; }
    if (S.view === 'sampler') {
      if (k === 'r' && !e.repeat) MV.live.setArmed(!S.rec.armed);
      return;
    }
    if (e.key === 'End') { MV.jumpTo(MV.songEnd(S.P)); return; }
    // + and - zoom the timeline in and out
    if (e.key === '+' || (e.key === '=' && !e.shiftKey) || e.code === 'NumpadAdd') { e.preventDefault(); MV.zoomBy(1.4); return; }
    if (e.key === '-' || e.code === 'NumpadSubtract') { e.preventDefault(); MV.zoomBy(1 / 1.4); return; }
    // Piltangenter flyttar uppspelningsmarkören en takt (Shift: fyra takter)
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(e.target && e.target.tagName === 'INPUT')) {
      e.preventDefault();
      const bars = e.shiftKey ? 4 : 1;
      const cur = Math.round(S.player.currentStep() / SPB) * SPB;
      const to = Math.max(0, cur + (e.key === 'ArrowRight' ? bars : -bars) * SPB);
      MV.jumpTo(to);
      const sc = $('#tlScroll');
      const x = MV.HEAD_W + to * S.barW / SPB;
      if (x < sc.scrollLeft + MV.HEAD_W + 20 || x > sc.scrollLeft + sc.clientWidth - 40) sc.scrollLeft = Math.max(0, x - MV.HEAD_W - sc.clientWidth / 3);
      MV.drawOverview();
      return;
    }
    // Up and Down choose the track above or below and scroll it into view
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && !(e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) && S.view !== 'sampler' && !(S.btab === 'editor' && S.noteSel.size)) {
      const rows = [...document.querySelectorAll('#tlRows .tl-row[data-tid]')];
      if (rows.length) {
        e.preventDefault();
        let i = rows.findIndex((r) => r.dataset.tid === S.trackId);
        i = i < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
        S.trackId = rows[i].dataset.tid;
        S.rtab = 'track';
        MV.renderAll();
        const r = document.querySelector(`#tlRows .tl-row[data-tid="${S.trackId}"]`);
        if (r) r.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return;
      }
    }
    if (e.key === 'Escape') {
      // Esc first closes or clears what is open; when there is nothing left to close it leaves full screen
      const busy = (L.rightOpen && MV.inspectorFloating()) || !$('#menuLayer').hidden || S.sel.size || S.noteSel.size;
      if (!busy && MV.win && MV.win.state().fullscreen) { window.api.toggleFullscreen(false); return; }
      if (L.rightOpen && MV.inspectorFloating()) setPanel('right', false); MV.live.allOff(); kbdHeld.clear(); $('#menuLayer').hidden = true; S.sel.clear(); S.noteSel.clear(); MV.renderAll(); return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      // an automation point you just clicked
      if (S.workArea === 'auto' && S.autoSel) { const r = S.autoSel; S.autoSel = null; r.remove(); return; }
      if (S.noteSel.size && S.edit && MV.inNoteEditor()) {
        const f = MV.findClip(S.edit.clipId);
        if (f && (f.t.type === 'synth' || f.t.type === 'sampler')) {
          MV.change(() => { f.c.notes = f.c.notes.filter((n) => !S.noteSel.has(n)); S.noteSel.clear(); });
          return;
        }
      }
      MV.deleteSelectedClips();
      return;
    }

    // Spela med datorns tangentbord på valt instrument-, sampler- eller trumspår
    // (when the Computer keyboard switch is on; off, the letters are shortcuts)
    // Shift + F, G or K: the view shortcuts, also while the letters play notes
    if (e.shiftKey && !ctrl && !e.altKey && (k === 'f' || k === 'g' || k === 'k')) {
      e.preventDefault();
      if (k === 'f') fitSong();
      else if (k === 'g') MV.fitTracks();
      else { S.follow = !S.follow; MV.renderTop(); MV.toast(S.follow ? 'Follow on: the timeline scrolls with the playhead' : 'Follow off', 1800); }
      return;
    }
    const t = MV.live.targetTrack();
    if (t && S.btab === 'editor' && S.kbdPlay) {
      if (k in KEYMAP) {
        if (!e.repeat) {
          // remember which note this key started: changing the octave before letting go must
          // still stop that note
          const note = 12 * (S.kbdOct + 1) + KEYMAP[k];
          if (kbdHeld.has(k)) MV.live.noteOff(kbdHeld.get(k), 'kbd');
          kbdHeld.set(k, note);
          MV.live.noteOn(note, 0.8, 'kbd');
        }
        return;
      }
      if (k === 'z') { S.kbdOct = Math.max(1, S.kbdOct - 1); MV.toast('Octave ' + S.kbdOct); return; }
      if (k === 'x') { S.kbdOct = Math.min(7, S.kbdOct + 1); MV.toast('Octave ' + S.kbdOct); return; }
    }

    const tools = { v: 'select', b: 'pencil', e: 'erase', c: 'split', 1: 'select', 2: 'pencil', 3: 'erase', 4: 'split' };
    if (k in tools) { S.tool = tools[k]; MV.renderTop(); return; }
    if (k === 'l') { MV.change(() => { S.P.loop.on = !S.P.loop.on; }); return; }
    if (k === 'f') { fitSong(); return; }
    if (k === 'g') { MV.fitTracks(); return; }
    if (k === 'k' && !S.kbdPlay) { S.follow = !S.follow; MV.renderTop(); MV.toast(S.follow ? 'Follow on: the timeline scrolls with the playhead' : 'Follow off', 1800); return; }
    if (k === 'm') { MV.setKbdPlay(!S.kbdPlay); return; }
    if (k === 'i') { setPanel('right'); return; }
    if (k === 'r') { MV.live.setArmed(!S.rec.armed); }
  }

  function onKeyUp(e) {
    const k = (e.key || '').toLowerCase();
    // a key that started a note stops exactly that note, whatever happened since (octave change,
    // the sampler opened, the start screen came up)
    if (kbdHeld.has(k)) { MV.live.noteOff(kbdHeld.get(k), 'kbd'); kbdHeld.delete(k); return; }
    if (MV.startOpen && MV.startOpen()) return;
    if (S.view === 'sampler' && MV.samplerKey && MV.samplerKey(e, false)) return;
  }
  const kbdHeld = new Map();

  // ---------- Sound output ----------
  // The output device can be chosen in Settings. When it is unplugged the system default takes
  // over, with a message; with the system default chosen, a change of device is announced.
  const OUT_KEY = 'mv:sinkId';
  MV.audioOut = {
    async list() {
      try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audiooutput'); } catch (e) { return []; }
    },
    current() { return store.get(OUT_KEY) || ''; },
    async set(id, quiet) {
      const ctx = S.player.ctx || MV.audioCtx();
      if (!ctx.setSinkId) { if (!quiet) MV.toast('Choosing a sound output is not supported here.'); return false; }
      try {
        await ctx.setSinkId(id || '');
        store.set(OUT_KEY, id || '');
        return true;
      } catch (e) {
        if (!quiet) MV.toast('That sound output could not be used: ' + e.message, 5000);
        return false;
      }
    },
  };
  async function initAudioOut() {
    if (!navigator.mediaDevices) return;
    const want = MV.audioOut.current();
    const outs = await MV.audioOut.list();
    if (want) {
      if (outs.some((o) => o.deviceId === want)) await MV.audioOut.set(want, true);
      else { store.set(OUT_KEY, ''); MV.toast('The sound output chosen in Settings is not connected, so the system default is used.', 5000); }
    }
    let lastDefault = (outs.find((o) => o.deviceId === 'default') || {}).label || '';
    navigator.mediaDevices.addEventListener('devicechange', async () => {
      const list = await MV.audioOut.list();
      const chosen = MV.audioOut.current();
      if (chosen && !list.some((o) => o.deviceId === chosen)) {
        await MV.audioOut.set('', true);
        MV.toast('Your sound output was disconnected. Beatnivo now plays through the system default.', 6000);
      }
      const def = (list.find((o) => o.deviceId === 'default') || {}).label || '';
      if (!MV.audioOut.current() && def && lastDefault && def !== lastDefault) MV.toast('Sound now plays through ' + def.replace(/^Default\s*-\s*/i, ''), 4000);
      lastDefault = def;
    });
    const ctx = S.player.ctx || MV.audioCtx();
    ctx.addEventListener('statechange', () => {
      if (S.player.playing && ctx.state !== 'running' && ctx.state !== 'closed') {
        ctx.resume().catch(() => {});
        MV.toast('The sound stopped for a moment, because the sound device changed or was busy. It continues by itself; if not, press Stop and Play.', 6000);
      }
    });
  }

  // ---------- Start ----------
  async function init() {
    await initTheme();
    loadLayout();
    // a small window starts with the floating inspector closed, so the timeline has the room
    if (window.innerWidth < 1600 && !L.rightDock) L.rightOpen = false;
    wire();
    MV.setupTimelineEvents();
    MV.setupOverview();
    if (document.fonts) document.fonts.ready.then(() => MV.fitBars());
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', () => { MV.live.allOff(); kbdHeld.clear(); });
    $('#recBtn').addEventListener('click', () => MV.live.setArmed(!S.rec.armed));

    // full screen (F11 or View → Full screen): the menu shows a tick while it is on
    if (window.api.onFullscreen) {
      window.api.onFullscreen((v) => { S.fullscreen = v; MV.fitBars && MV.fitBars(); });
      window.api.isFullscreen().then((v) => { S.fullscreen = v; }).catch(() => {});
    }
    MV.setupLibraryKeys();
    MV.setLibrary(await window.api.getLibrary());
    MV.initPacks();
    MV.initMidi();

    try { MV.appVersion = await window.api.appVersion(); } catch (e) { MV.appVersion = ''; }
    let started = false;
    // what you worked on last: the newest of the window's copy and the autosave file
    let saved = store.get('mv:autosave');
    try {
      const f = window.api.autosaveRead ? await window.api.autosaveRead() : null;
      if (f && f.json) {
        let tStore = 0;
        try { tStore = saved ? JSON.parse(saved).time || 0 : 0; } catch (e) { tStore = 0; }
        let tFile = 0;
        try { tFile = JSON.parse(f.json).time || f.time || 0; } catch (e) { tFile = -1; }
        if (tFile >= 0 && (!saved || tFile > tStore)) saved = f.json;
      }
    } catch (e) { /* the window's copy is used */ }
    if (saved) {
      try {
        const d = JSON.parse(saved);
        if (validProject(d.project) && d.project.tracks.length) {
          await loadProject(d.project, { filePath: d.filePath, dirty: d.dirty });
          started = true;
          if (d.dirty && MV.settings.startup === 'last') MV.toast('Your latest work was restored.');
        }
      } catch (e) { /* ignorera trasig autosparning */ }
    }
    if (!started) await loadProject(JSON.parse(JSON.stringify(MV.starterProject())), { dirty: false });
    // the app was closed in the middle of a lesson: your own song comes back
    if (MV.tutorial && await MV.tutorial.recover()) started = true;
    // the song as it was when the app started is kept as a backup
    MV.backupNow();
    if (MV.settings.startup !== 'last') MV.startScreen.show({ boot: true, restored: started });
    // the first setup was left half way (the app was closed): it comes back, after the intro if that plays
    if (MV.onboarding && MV.onboarding.pending && !(MV.intro && MV.intro.open) && !MV.onboarding.isOpen) MV.onboarding.open({ restored: started });
    requestAnimationFrame(frame);
    initAudioOut();
    // playback that cannot keep up (crackles): say so, at most once a minute
    let strain = 0, warned = 0;
    setInterval(() => {
      if (S.player.health()) strain++; else strain = 0;
      if (strain >= 2 && performance.now() - warned > 60000) {
        warned = performance.now();
        strain = 0;
        MV.toast('The computer cannot keep up with this song, so the sound may crackle. Mute or delete a few tracks, or close other programs.', 7000);
      }
    }, 1200);
    // starta samplermotorn och skip-back-inspelningen direkt
    try {
      await MV.initWorklet(MV.audioCtx());
      S.player.ensure(S.P);
    } catch (e) { console.warn('engine', e); }
  }

  window.addEventListener('error', (e) => MV.toast && MV.toast('Error: ' + e.message, 5000));
  init().catch((e) => {
    console.error(e);
    MV.toast('Something went wrong at start: ' + e.message, 6000);
  });
})(window.MV);
