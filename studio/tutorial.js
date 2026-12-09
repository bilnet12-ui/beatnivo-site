'use strict';
// Interactive tutorials: nine lessons, each in its own practice song. The coach shows one short
// instruction at a time, rings the button to use, and moves on when it sees that you have done it.
// Every step can be skipped ("do it for me"), and lessons can be paused, restarted or skipped.
(function (MV) {
  const S = MV.S;
  const SPB = MV.SPB;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ok */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ok */ } },
  };
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const visible = (e) => { if (!e || !e.isConnected) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };

  // ---------- Helpers the lessons use ----------
  const tracksOf = (type) => S.P.tracks.filter((t) => t.type === type);
  const named = (re) => S.P.tracks.find((t) => re.test(t.name));
  const stem = (label) => S.P.tracks.find((t) => t.name.startsWith(label + ' ·'));
  function drumClip() {
    const e = S.edit && MV.findClip(S.edit.clipId);
    if (e && e.t.type === 'drums') return e.c;
    const d = tracksOf('drums')[0];
    return d && d.clips[0];
  }
  const cells = (row, steps) => steps.map((s) => document.querySelector(`#btab-editor .cell[data-row="${row}"][data-step="${s}"]`));
  const clipEl = (c) => c && document.querySelector(`.clip[data-cid="${c.id}"]`);
  const stripOf = (t) => t && document.querySelector(`.strip[data-tid="${t.id}"]`);
  const headBtn = (t, which) => t && document.querySelector(`.tl-row[data-tid="${t.id}"] .tl-head .ms.${which}`);
  const btnText = (re, root = document) => [...root.querySelectorAll('button')].find((b) => re.test(b.textContent.trim()) && visible(b));
  const play = () => { if (!S.player.playing) MV.togglePlay(); };
  const stop = () => { if (S.player.playing) MV.togglePlay(); };
  function showEditor() {
    MV.setView('song');
    MV.setPanel('bottom', true);
    MV.setBtab('editor');
  }

  // ---------- Practice songs ----------
  function practice(name, P) {
    P.name = name;
    P.practice = true;
    P.loop = Object.assign({ on: false, start: 0, end: SPB * 8 }, P.loop, { on: false });
    return P;
  }
  const tpl = (id) => MV.TEMPLATES.find((t) => t.id === id).build();
  function beatSong(name, bpm, bars) {
    const P = MV.newProject();
    P.bpm = bpm;
    const d = MV.newTrack('drums', { name: 'Drums', color: '#f08a6c', vol: 0.85 });
    const p = d.kit.map(() => new Array(SPB).fill(0));
    [0, 6, 8, 10].forEach((s) => { p[0][s] = 1; });
    [4, 12].forEach((s) => { p[1][s] = 1; });
    [0, 2, 4, 6, 8, 10, 12, 14].forEach((s) => { p[2][s] = 1; });
    d.clips.push(MV.newClip(d, 0, SPB * bars, { pattern: p, name: 'Beat' }));
    P.tracks = [d];
    return practice(name, P);
  }
  // A short mix of the three built-in loops (CC0), saved once to My sounds, for the remix lesson
  async function practiceMix() {
    const find = () => (S.libItems || []).find((i) => i.packId === 'user' && /^Practice mix/i.test(i.name));
    let it = find();
    if (it) return it;
    const parts = ['drums', 'bass', 'chords'].map((k) => MV.builtinLoop(k)).filter(Boolean);
    if (parts.length < 2) return null;
    const P = MV.newProject();
    P.bpm = 124;
    for (const item of parts) {
      const t = MV.newTrack('audio', { name: item.name, vol: 0.8 });
      t.clips.push(MV.newClip(t, 0, SPB * 8, { path: item.path, name: item.name, loop: true, origBpm: 124 }));
      P.tracks.push(t);
    }
    await MV.preloadProject(P);
    const buf = await MV.renderSong(P, null, { from: 0, to: SPB * 8, tail: 0 });
    const path = await window.api.saveRecording(new Uint8Array(MV.encodeWav(buf)), 'Practice mix 124 BPM');
    MV.setLibrary(await window.api.getLibrary());
    return (S.libItems || []).find((i) => MV.resolvePath(i.path) === path) || find();
  }

  // ---------- The lessons ----------
  // step: { text, tip?, target?: () => element(s), check: (ctx) => bool, auto?: async () => void,
  //         prep?: () => void, need?: () => bool, watch?: selector (marks ctx.pressed on pointerdown) }
  // 1.17: every step is ONE thing to do. What it asks for is lit up, and the lesson goes on by
  // itself when you have done it.
  const menuEl = () => { const l = $('#menuLayer'); return l && !l.hidden ? l.querySelector('.menu') : null; };
  const menuItem = (re) => { const m = menuEl(); return m ? [...m.querySelectorAll('button')].find((b) => re.test(b.textContent.trim())) : null; };
  const dlgTitle = () => { const h = document.querySelector('.dlg .dlg-head h3'); return h && visible(h) ? h.textContent.trim() : ''; };
  const addTrackStep = (again) => ({ text: again ? 'Click Add track again.' : 'Click Add track in the toolbar.', tip: again ? '' : 'A track is one instrument in your song.', target: () => $('#addTrackBtn'), prep: (x) => { x.n = S.P.tracks.length; }, check: () => !!menuItem(/^Drum track/), done: (x) => S.P.tracks.length > x.n, auto: () => MV.addTrackMenu($('#addTrackBtn')) });
  const chooseStep = (label, re, type, autoFn) => ({ text: `Choose ${label} in the list.`, target: () => menuItem(re) || $('#addTrackBtn'), check: () => tracksOf(type).length > 0, auto: () => { const l = $('#menuLayer'); if (l) l.hidden = true; autoFn(); } });
  const playStep = (text) => ({ text: text || 'Press Play (or the Space bar).', target: () => $('#playBtn'), check: () => S.player.playing, auto: play });
  const stopStep = (text) => ({ text: text || 'Press Stop (or the Space bar).', target: () => $('#stopBtn'), check: () => !S.player.playing, auto: stop });
  const cellStep = (row, rowName, step) => ({ text: `Click step ${step + 1} in the ${rowName} row.`, prep: showEditor, target: () => cells(row, [step]), check: () => { const c = drumClip(); return c && c.pattern[row][step] > 0; }, auto: () => MV.change(() => { drumClip().pattern[row][step] = 1; }) });
  const fileMenuStep = { text: 'Click File in the top bar.', target: () => $('#fileMenuBtn'), check: () => !!menuItem(/^Export/), auto: () => $('#fileMenuBtn').click() };
  const exportItemStep = { text: 'Choose Export… in the menu.', target: () => menuItem(/^Export/) || $('#fileMenuBtn'), check: () => dlgTitle() === 'Export', auto: () => { const l = $('#menuLayer'); if (l) l.hidden = true; MV.exportSong(); } };
  const exportGoStep = { text: 'Keep WAV and click Export.', tip: 'A WAV file plays on any computer or phone. MP3 is smaller, for sharing.', target: () => [...document.querySelectorAll('.dlg .btn.primary')].find((b) => /^Export/.test(b.textContent.trim()) && visible(b)), check: (x) => x.events.export };
  const saveStep = { text: 'Click Save and choose where to keep the song.', tip: 'Beatnivo also keeps copies of your song automatically.', prep: stop, target: () => $('#saveBtn'), check: () => !!S.filePath && !S.dirty };
  const LESSONS = [
    {
      // 1.18: lesson 1 is short – a beat in two minutes – and says why, not only where to click
      id: 'first', title: 'Your first beat', blurb: 'Kick, clap and hi-hat. About 2 minutes.', mins: 2,
      song: () => { const P = MV.newProject(); P.bpm = 100; P.key = 'A minor'; return practice('My first beat', P); },
      setup: () => { MV.setView('song'); S.tool = 'select'; MV.renderTop(); },
      steps: [
        Object.assign(addTrackStep(), { tip: 'A track is one instrument in your song. A beat starts with drums.' }),
        Object.assign(chooseStep('Drum track', /^Drum track/, 'drums', () => MV.addTrack('drums', { color: '#f08a6c' })), { tip: 'The new drum clip already has a kick on every beat.' }),
        playStep('Press Play and listen to the kick.'),
        Object.assign(cellStep(1, 'Clap', 4), { text: 'Add a clap on beat 2: click step 5 in the Clap row.', tip: 'Every four squares make one beat, so beat 2 starts on step 5. Count along: one, two, three, four.' }),
        Object.assign(cellStep(1, 'Clap', 12), { text: 'Add a clap on beat 4: click step 13 in the Clap row.', tip: 'Claps on beats 2 and 4 are called the backbeat. You hear it in almost every pop, hip-hop and house song.' }),
        Object.assign(cellStep(2, 'Closed hat', 2), { text: 'Add a hi-hat between beats 1 and 2: click step 3 in the Closed hat row.', tip: 'Hi-hats between the kicks make the beat move forward.' }),
        { text: 'Add hi-hats on steps 7, 11 and 15 too.', tip: 'Now the hi-hat plays on every "and": one AND two AND three AND four.', prep: showEditor, target: () => cells(2, [6, 10, 14]), check: () => { const c = drumClip(); return c && [6, 10, 14].every((s) => c.pattern[2][s]); }, auto: () => MV.change(() => { const c = drumClip(); [6, 10, 14].forEach((s) => { c.pattern[2][s] = 1; }); }) },
        stopStep('Press Stop. That is your first beat!'),
      ],
    },
    {
      id: 'melody', title: 'Make a melody', blurb: 'Notes, rhythm and the piano roll. About 4 minutes.', mins: 4,
      song: () => beatSong('Practice: Melodies', 110, 8),
      steps: [
        addTrackStep(),
        chooseStep('Keys', /^Keys$/, 'synth', () => MV.addTrack('synth', { preset: 'Keys', color: '#e9a25f' })),
        { text: 'Click in the piano roll to draw a note.', tip: 'Higher rows are higher notes. The lit rows are the notes of the song\'s key, A minor: they always sound good together.', prep: showEditor, target: () => $('#btab-editor .pr-grid'), check: () => melodyNotes().length >= 1, auto: () => MV.change(() => { melodyClip().notes.push({ p: 57, s: 0, l: 2, v: 0.8 }); }) },
        { text: 'Draw three more notes, one after the other.', tip: 'A melody that moves in small steps is easy to sing and remember.', target: () => $('#btab-editor .pr-grid'), check: () => melodyNotes().length >= 4, auto: () => MV.change(() => { const c = melodyClip(); [60, 64, 62].forEach((p, i) => c.notes.push({ p, s: 4 + i * 4, l: 2, v: 0.8 })); }) },
        { text: 'Drag the right end of a note to make it longer.', tip: 'Long and short notes together give a melody its rhythm.', target: () => $('#btab-editor .pr-note'), prep: (x) => { x.maxLen = Math.max(0, ...melodyNotes().map((n) => n.l)); }, check: (x) => melodyNotes().some((n) => n.l > x.maxLen), auto: () => MV.change(() => { melodyNotes()[0].l += 4; }) },
        { text: 'Play the instrument on your computer keyboard: press A, S and D.', tip: 'Z and X change the octave. A MIDI keyboard works too.', prep: () => { if (!S.kbdPlay && MV.setKbdPlay) MV.setKbdPlay(true); }, target: () => $('#kbdPlayBtn'), check: (x) => x.notes >= 3 },
        playStep('Press Play to hear your melody with the drums.'),
        stopStep(),
      ],
    },
    {
      id: 'bass', title: 'Add a bassline', blurb: 'Bass notes that lock in with the kick. About 4 minutes.', mins: 4,
      song: () => beatSong('Practice: Bassline', 100, 8),
      steps: [
        playStep('Press Play and listen to the kick drum.'),
        stopStep(),
        Object.assign(addTrackStep(), { tip: 'The bass plays the low notes that hold the music together.' }),
        chooseStep('Deep Bass', /^Deep Bass$/, 'synth', () => MV.addTrack('synth', { preset: 'Deep Bass', color: '#8b7cf0' })),
        { text: 'Draw a note at the very start of the piano roll.', tip: 'Choose a lit row: it is a note of the song\'s key. The first kick and the first bass note together make the song feel solid.', prep: showEditor, target: () => $('#btab-editor .pr-grid'), check: () => melodyNotes().length >= 1, auto: () => MV.change(() => { melodyClip().notes.push({ p: 45, s: 0, l: 4, v: 0.9 }); }) },
        { text: 'Draw two more notes where the kick plays: on steps 7 and 9.', tip: 'When the bass and the kick hit at the same time, the groove feels tight.', target: () => $('#btab-editor .pr-grid'), check: () => melodyNotes().length >= 3, auto: () => MV.change(() => { const c = melodyClip(); [[48, 6], [45, 8]].forEach(([p, st]) => c.notes.push({ p, s: st, l: 2, v: 0.9 })); }) },
        playStep('Press Play and hear the bass and drums together.'),
        stopStep(),
      ],
    },
    {
      id: 'arrange', title: 'Build a song', blurb: 'Copy, move and split clips into parts. About 5 minutes.', mins: 5,
      song: () => practice('Practice: Arrangement', MV.demoProject()),
      setup: () => { MV.setView('song'); S.tool = 'select'; MV.renderTop(); },
      steps: [
        { text: 'Click a clip to select it.', target: () => clipEl(S.P.tracks[0].clips[0]), check: () => S.sel.size > 0, auto: () => { const c = S.P.tracks[0].clips[0]; S.sel = new Set([c.id]); S.edit = { trackId: S.P.tracks[0].id, clipId: c.id }; MV.renderAll(); } },
        { text: 'Press Ctrl+D to copy it. The copy goes right after it.', tip: 'Songs repeat their parts. A copy is the quickest way to make a song longer.', target: () => $('.clip.sel'), check: (x) => x.events.duplicate, auto: () => MV.duplicateSelectedClips() },
        { text: 'Drag a clip to another place in its track.', target: () => $('.clip.sel'), prep: (x) => { x.pos = clipMap('start'); }, check: (x) => changed(x.pos, 'start'), auto: () => moveLast(SPB) },
        { text: 'Drag the right edge of a clip to make it longer or shorter.', target: () => $('.clip.sel'), prep: (x) => { x.len = clipMap('length'); }, check: (x) => changed(x.len, 'length'), auto: () => MV.change(() => { const c = lastClip(); c.length += SPB; }) },
        { text: 'Click the Split tool in the toolbar.', tip: 'The C key does the same.', target: () => $('[data-tool="split"]'), check: () => S.tool === 'split', done: (x) => x.events.split, auto: () => { S.tool = 'split'; MV.renderTop(); } },
        { text: 'Click inside a clip to cut it in two.', target: () => $$('#tlRows .clip').slice(0, 3), check: (x) => x.events.split, auto: () => { const t = S.P.tracks[0]; const c = t.clips.find((k) => k.length >= SPB * 2); if (c) MV.splitClip(t, c, c.start + Math.floor(c.length / SPB / 2) * SPB); } },
        { text: 'Click the Select tool in the toolbar.', tip: 'The V key does the same.', target: () => $('[data-tool="select"]'), check: () => S.tool === 'select', auto: () => { S.tool = 'select'; MV.renderTop(); } },
        { text: 'Click Fit to see the whole song.', tip: 'The F key does the same.', target: () => $('#fitBtn'), check: (x) => x.events.fit, auto: () => MV.fitSong() },
      ],
    },
    {
      id: 'mix', title: 'Mix your music', blurb: 'Volume, pan and effects. About 5 minutes.', mins: 5,
      song: () => practice('Practice: Mixing', MV.demoProject()),
      setup: () => { MV.setView('song'); },
      steps: [
        { text: 'Click Mixer in the toolbar.', tip: 'The F3 key does the same.', target: () => $('[data-btab="mixer"]'), check: () => S.btab === 'mixer' && MV.layout.bottomOpen && S.view === 'song', auto: () => MV.showMixer() },
        playStep('Press Play so you hear what you change.'),
        { text: 'Drag the Drums fader down a little.', tip: 'Mixing is mostly about volume: every instrument should be heard, none should cover the others.', target: () => stripPart(named(/^Drums$/), '.fader'), prep: (x) => { x.v = named(/^Drums$/).vol; }, check: (x) => named(/^Drums$/).vol < x.v - 0.04, auto: () => mixSet(/^Drums$/, (t) => { t.vol = Math.max(0, t.vol - 0.2); }) },
        { text: 'Drag the Pan knob on the Chords up or down.', tip: 'Pan moves a sound to the left or the right.', target: () => stripPart(named(/^Chords$/), '.rot[data-k="Pan"]'), check: () => Math.abs(named(/^Chords$/).pan) >= 0.15, auto: () => mixSet(/^Chords$/, (t) => { t.pan = -0.35; }) },
        { text: 'Click Reverb in the Lead\'s effects.', target: () => stripPart(named(/^Lead$/), '.fx-row[data-fx="reverb"]'), check: () => !!$('.fx-pop input'), auto: () => { const r = stripPart(named(/^Lead$/), '.fx-row[data-fx="reverb"]'); if (r) r.click(); } },
        { text: 'Drag the Reverb slider up.', tip: 'Reverb puts a sound in a room. A little makes it feel further away.', target: () => $('.fx-pop input'), prep: (x) => { x.v = named(/^Lead$/).reverb; }, check: (x) => named(/^Lead$/).reverb >= x.v + 0.1, auto: () => mixSet(/^Lead$/, (t) => { t.reverb = Math.min(1, t.reverb + 0.25); }) },
        { text: 'Click EQ in the Pad\'s effects.', need: () => visible(stripPart(named(/^Pad$/), '.fx-row[data-fx="eq"]')), target: () => stripPart(named(/^Pad$/), '.fx-row[data-fx="eq"]'), check: () => !!$('.eq-win .eq-curve'), done: () => ((named(/^Pad$/).eq || {}).lo || 0) <= -3, auto: () => { const r = stripPart(named(/^Pad$/), '.fx-row[data-fx="eq"]'); if (r) r.click(); } },
        { text: 'Drag point 2 (Low) down in the graph.', need: () => !!$('.eq-win .eq-curve'), tip: 'Or type −6 in its Gain box. Double-click a point to reset it.', target: () => $('.eq-win .eq-curve'), check: () => ((named(/^Pad$/).eq || {}).lo || 0) <= -3, auto: () => mixSet(/^Pad$/, (t) => { t.eq = Object.assign({ lo: 0, mid: 0, hi: 0 }, t.eq, { lo: -6 }); }) },
        { text: 'Click M on the Chords to mute them.', target: () => stripPart(named(/^Chords$/), '.ms.m'), check: () => named(/^Chords$/).mute, auto: () => mixSet(/^Chords$/, (t) => { t.mute = true; }) },
        { text: 'Click M again to hear the Chords again.', target: () => stripPart(named(/^Chords$/), '.ms.m'), check: () => !named(/^Chords$/).mute, auto: () => mixSet(/^Chords$/, (t) => { t.mute = false; }) },
        stopStep(),
      ],
    },
    {
      id: 'export', title: 'Export your song', blurb: 'Name, save and export. About 2 minutes.', mins: 2,
      song: () => practice('Practice: Export', tpl('hiphop')),
      steps: [
        { text: 'Click the song\'s name at the top.', target: () => $('#projName') || $('.proj-input'), check: () => !!$('.proj-input'), done: (x) => S.P.name !== x.name, prep: (x) => { x.name = S.P.name; }, auto: () => { const n = $('#projName'); if (n) n.click(); } },
        { text: 'Type a new name and press Enter.', target: () => $('.proj-input') || $('#projName'), prep: (x) => { x.name = S.P.name; }, check: (x) => S.P.name !== x.name && !$('.proj-input'), auto: () => { const i = $('.proj-input'); if (i) { i.value = 'My first song'; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); } if (S.P.name === 'Practice: Export') { MV.change(() => { S.P.name = 'My first song'; }); MV.renderSaveState(); } } },
        saveStep,
        fileMenuStep,
        exportItemStep,
        exportGoStep,
      ],
    },
    {
      id: 'sampling', title: 'Sampling', blurb: 'Make music from a sound you already have. About 6 minutes.', mins: 6,
      song: () => beatSong('Practice: Sampling', 124, 8),
      setup: () => { MV.setPanel('left', true); const t = document.querySelector('[data-ltab="sounds"]'); if (t) t.click(); const s = $('#libSearch'); if (s) { s.value = 'chords 8bars'; MV.renderLibrary(); } },
      steps: [
        { text: 'Click Sampler in the toolbar.', tip: 'The F2 key does the same.', target: () => $('[data-btab="sampler"]'), check: () => S.view === 'sampler', auto: () => MV.setView('sampler') },
        { text: 'Drag "chords 8bars 124bpm" from the library onto the sampler.', tip: 'Open file… works too, for a sound on your computer.', target: () => [$$('#libList .lib-item').find((r) => /chords/i.test(r.textContent)), $('.sv-drop')], check: () => !!loadedSampler(), auto: loadChords },
        { text: 'Click three of the pads to play them.', tip: 'The keys 1, 2, 3 and 4 play the first pads.', target: () => $$('.sv-pads .pad').slice(0, 4), check: (x) => x.pads >= 3 },
        { text: 'Click Transient to cut the sound another way.', target: () => btnText(/^Transient$/, $('.sv-chopmodes') || document), prep: (x) => { const t = loadedSampler(); x.mode = t && t.sampler.chopMode; }, check: (x) => { const t = loadedSampler(); return t && t.sampler.chopMode !== x.mode; }, auto: () => { const b = btnText(/^Transient$/); if (b) b.click(); } },
        { text: 'Click Send to song.', tip: 'The slices become a pattern on the sampler track.', target: () => btnText(/^Send to song/), check: (x) => x.events.pattern, auto: () => { const b = btnText(/^Send to song/); if (b) b.click(); } },
        { text: 'Click Editor in the toolbar.', tip: 'The F1 key does the same.', target: () => $('[data-btab="editor"]'), check: () => S.view === 'song', auto: () => MV.showEditor() },
        playStep('Press Play to hear it with the beat.'),
        stopStep(),
      ],
    },
    {
      id: 'remix', title: 'Remixing', blurb: 'Change the tempo and split a mix into stems. About 8 minutes.', mins: 8,
      song: async () => {
        const P = practice('Practice: Remix', MV.newProject());
        P.bpm = 124;
        return P;
      },
      setup: async () => {
        MV.toast('Preparing the practice mix…');
        const it = await practiceMix();
        if (!it) { MV.toast('The practice sounds are missing.'); return; }
        S.trackId = null;
        await MV.addSoundToSong(it, { step: 0, forceAudio: true });
        S.dirty = false;
        MV.setView('song');
        if (MV.fitSong) MV.fitSong();
      },
      steps: [
        playStep('Press Play to hear the practice mix.'),
        { text: 'Click the BPM box at the top.', target: () => $('#bpmInput'), check: () => document.activeElement === $('#bpmInput'), done: () => Math.abs(S.P.bpm - 110) <= 5, auto: () => $('#bpmInput').focus() },
        { text: 'Type 110 and press Enter. The mix follows the new tempo.', target: () => $('#bpmInput'), check: () => Math.abs(S.P.bpm - 110) <= 5, auto: () => { MV.change(() => { S.P.bpm = 110; }); MV.renderAll(); } },
        { text: 'Right-click the clip in the timeline.', need: () => MV.stems && MV.stems.enabled(), target: () => clipEl(mixClip()), check: () => !!menuItem(/^Split into stems/), done: () => !!stem('Bass') },
        { text: 'Choose Split into stems.', tip: 'It takes a little while. The music can keep playing.', need: () => MV.stems && MV.stems.enabled(), target: () => menuItem(/^Split into stems/) || clipEl(mixClip()), check: () => !!stem('Bass'), auto: async () => { const l = $('#menuLayer'); if (l) l.hidden = true; const t = S.P.tracks.find((x) => x.type === 'audio' && !/ · /.test(x.name)); if (t) await MV.stems.splitClip(t, t.clips[0]); } },
        { text: 'Click S on the Bass track to hear only the bass.', need: () => !!stem('Bass'), target: () => headBtn(stem('Bass'), 's'), check: () => { const b = stem('Bass'); return b && b.solo; }, auto: () => MV.change(() => { stem('Bass').solo = true; }) },
        { text: 'Click S on the Bass track again to turn solo off.', need: () => !!stem('Bass'), target: () => headBtn(stem('Bass'), 's'), check: () => !S.P.tracks.some((t) => t.solo), auto: () => MV.change(() => { S.P.tracks.forEach((t) => { t.solo = false; }); }) },
        { text: 'Click M on the Drums track. Now you hear the music without drums.', need: () => !!stem('Drums'), target: () => headBtn(stem('Drums'), 'm'), check: () => { const d = stem('Drums'); return d && d.mute; }, auto: () => MV.change(() => { stem('Drums').mute = true; }) },
        stopStep(),
      ],
    },
    {
      id: 'basics', title: 'Get around the studio', blurb: 'Play, jump, zoom and loop. About 3 minutes.', mins: 3,
      song: () => practice('Practice: The basics', MV.demoProject()),
      steps: [
        playStep('Press Play to hear the practice song.'),
        { text: 'Click the ruler (the bar numbers) somewhere after bar 4.', tip: 'The song jumps there and keeps playing.', target: () => $('#ruler'), check: (x) => x.seek != null && x.seek >= SPB * 3, auto: () => S.player.seek(SPB * 8) },
        { text: 'Drag the white handle on the ruler.', tip: 'Hold Alt while you drag to place it between the grid lines.', target: () => $('#phHandle'), watch: '#phHandle', check: (x) => x.byApp || (x.pressed && x.released && !S.phDrag && Math.abs(x.upX - x.downX) >= 12 && x.seek != null && Math.abs(x.seek - x.downPos) >= 2), auto: (x) => { S.player.seek(SPB * 16); x.byApp = true; } },
        { text: 'Zoom in: press the + key.', tip: 'Ctrl + the mouse wheel over the tracks, or the zoom buttons, zoom too.', target: () => (visible($('#zoomIn')) ? $('#zoomIn') : $('#tlScroll')), prep: (x) => { x.barW = S.barW; }, check: (x) => S.barW > x.barW * 1.25 || S.barW < x.barW / 1.25, auto: () => MV.setZoom(S.barW * 1.6) },
        { text: 'Click Fit to see the whole song again.', tip: 'The F key does the same.', target: () => $('#fitBtn'), check: (x) => x.events.fit, auto: () => MV.fitSong() },
        { text: 'Click Loop. The marked bars now repeat.', tip: 'The L key does the same.', target: () => $('#loopBtn'), check: () => S.P.loop.on, auto: () => MV.change(() => { S.P.loop.on = true; }) },
        stopStep(),
      ],
    },
  ];
  function melodyTrack() {
    const list = S.P.tracks.filter((t) => t.type === 'synth' || (t.type === 'sampler' && t.sampler.mode === 'multi'));
    return list[list.length - 1];
  }
  function melodyClip() {
    const t = melodyTrack();
    if (!t) return null;
    const e = S.edit && MV.findClip(S.edit.clipId);
    if (e && e.t === t) return e.c;
    if (!t.clips.length) MV.change(() => { t.clips.push(MV.newClip(t, 0, SPB * 4, { loopLen: SPB * 4, name: 'Melody' })); });
    return t.clips[0];
  }
  const melodyNotes = () => { const t = melodyTrack(); return t ? t.clips.flatMap((c) => c.notes || []) : []; };
  const loadedSampler = () => S.P.tracks.find((t) => t.type === 'sampler' && t.sampler.mode === 'chop' && t.sampler.path);
  async function loadChords() {
    const it = MV.builtinLoop('chords');
    if (!it) return;
    let t = MV.samplerTrack && MV.samplerTrack();
    if (!t || t.sampler.mode !== 'chop') t = MV.newSamplerTrack();
    await MV.loadIntoSampler(t, it);
  }
  const mixClip = () => { const t = S.P.tracks.find((x) => x.type === 'audio' && !/ · /.test(x.name)); return t && t.clips[0]; };
  const clipMap = (k) => { const m = new Map(); S.P.tracks.forEach((t) => t.clips.forEach((c) => m.set(c.id, c[k]))); return m; };
  const changed = (m, k) => S.P.tracks.some((t) => t.clips.some((c) => m.has(c.id) && m.get(c.id) !== c[k]));
  function lastClip() {
    const sel = S.P.tracks.flatMap((t) => t.clips).filter((c) => S.sel.has(c.id));
    if (sel.length) return sel[sel.length - 1];
    const t = S.P.tracks[S.P.tracks.length - 1];
    return t.clips[t.clips.length - 1];
  }
  function moveLast(by) {
    MV.change(() => { const c = lastClip(); c.start += by; });
  }
  const stripPart = (t, sel) => { const s = stripOf(t); return s && s.querySelector(sel); };
  function mixSet(re, fn) {
    const t = named(re);
    if (!t) return;
    MV.change(() => fn(t));
    if (S.player.G) S.player.G.applyMix();
    MV.renderMixer();
  }

  // ---------- Progress ----------
  function loadProg() {
    try { return Object.assign({ done: {}, step: {} }, JSON.parse(store.get('mv:tutorial') || '{}')); } catch (e) { return { done: {}, step: {} }; }
  }
  let prog = loadProg();
  const saveProg = () => store.set('mv:tutorial', JSON.stringify(prog));

  // ---------- Running a lesson ----------
  let run = null; // { L, i, ctx, paused, finished }
  const coach = el('div', 'tut-coach');
  coach.hidden = true;
  coach.setAttribute('role', 'dialog');
  coach.setAttribute('aria-label', 'Tutorial');
  document.body.append(coach);
  const ringLayer = el('div', 'tut-rings');
  document.body.append(ringLayer);
  let rings = [];

  function stepCtx() { return { events: {}, notes: 0, pads: 0, seek: null, pressed: false }; }

  async function startLesson(id, opts = {}) {
    const L = LESSONS.find((x) => x.id === id);
    if (!L) return;
    if (!stashed()) {
      // keep the song you were working on; it comes back when you leave the tutorial
      if (S.P && !S.P.practice && S.P.tracks.length) store.set('mv:tutStash', JSON.stringify({ project: S.P, filePath: S.filePath, dirty: S.dirty }));
      else store.set('mv:tutStash', JSON.stringify({ none: true }));
    }
    MV.closeDialog();
    if (MV.startOpen()) MV.startScreen.hide();
    stop();
    const P = await L.song();
    await MV.loadProject(clone(P), { dirty: false });
    MV.setView('song');
    MV.setPanel('bottom', true);
    if (L.setup) await L.setup();
    if (S.view === 'song' && MV.fitSong) MV.fitSong();
    S.dirty = false;
    MV.renderSaveState();
    run = { L, i: 0, ctx: stepCtx(), paused: false, finished: false, skipped: new Set(), failed: false, all: false };
    MV.renderAll();
    // continue where you stopped: the earlier steps are done for you
    const from = opts.restart ? 0 : Math.min(prog.step[id] || 0, L.steps.length - 1);
    for (let k = 0; k < from; k++) {
      const st = L.steps[k];
      if (st.need && !st.need()) continue;
      if (st.prep) st.prep(run.ctx);
      if (st.auto) { try { await st.auto(); } catch (e) { console.warn(e); } }
    }
    stop();
    run.i = from;
    if (opts.restart) { prog.step[id] = 0; saveProg(); }
    enterStep();
  }

  function enterStep() {
    if (!run) return;
    const { L } = run;
    // a step this song can not do (no stems on this computer…) is passed over, and shown as skipped
    while (run.i < L.steps.length && L.steps[run.i].need && !L.steps[run.i].need()) { run.skipped.add(run.i); run.i++; }
    if (run.i >= L.steps.length) { finishLesson(); return; }
    run.ctx = stepCtx();
    run.doneAt = 0;
    run.revealed = false;
    run.failed = false;
    run.trying = false;
    const st = L.steps[run.i];
    if (st.prep) { try { st.prep(run.ctx); } catch (e) { console.warn(e); } }
    drawCoach();
  }

  // 1.18: "Do it for me" checks that it worked. The lesson only goes on when the step is really done;
  // if it could not be done, the coach says so and you choose: try again, or skip the step.
  function passes(st) {
    try { if (st.check(run.ctx)) return true; } catch (e) { /* not yet */ }
    try { if (st.done && st.done(run.ctx)) return true; } catch (e) { /* not yet */ }
    return false;
  }
  async function doForMe() {
    if (!run || run.finished || run.trying) return;
    const r = run, i = run.i, st = run.L.steps[i];
    if (!st.auto) { skipOver(); return; }
    r.trying = true;
    r.failed = false;
    drawCoach();
    try { await st.auto(r.ctx); } catch (e) { console.warn(e); }
    // give the app a moment to show the change (menus, dialogs and the timeline draw a frame later)
    const t0 = performance.now();
    while (run === r && r.i === i && !r.doneAt && performance.now() - t0 < 2500) {
      if (passes(st)) { tick(); break; }
      await new Promise((res) => setTimeout(res, 100));
    }
    if (run !== r || r.i !== i) return;
    r.trying = false;
    if (!r.doneAt && !passes(st)) { r.failed = true; drawCoach(); }
  }
  // go on without doing the step: it is shown as skipped, not as done
  function skipOver() {
    if (!run || run.finished) return;
    run.skipped.add(run.i);
    if (run.both) run.both = false;
    advance();
  }
  function advance() {
    if (!run) return;
    run.i += run.both ? 2 : 1;
    run.both = false;
    prog.step[run.L.id] = run.i;
    saveProg();
    enterStep();
  }
  function finishLesson() {
    run.finished = true;
    prog.done[run.L.id] = 'done';
    delete prog.step[run.L.id];
    saveProg();
    drawCoach();
  }
  function skipLesson(id) {
    prog.done[id] = 'skipped';
    delete prog.step[id];
    saveProg();
  }
  const nextLesson = (id) => LESSONS[LESSONS.findIndex((x) => x.id === id) + 1];

  function stashed() { return store.get('mv:tutStash') != null; }
  async function exitTutorial(toSong = true) {
    run = null;
    delete document.body.dataset.coachSide;
    coach.hidden = true;
    clearRings();
    if (S.P) MV.renderAll();
    if (!toSong) return;
    const raw = store.get('mv:tutStash');
    store.del('mv:tutStash');
    if (!raw) return;
    let d = null;
    try { d = JSON.parse(raw); } catch (e) { d = null; }
    stop();
    // the practice song is not worth a backup, and it is not yours to lose
    S.dirty = false;
    if (d && d.project) {
      await MV.loadProject(d.project, { filePath: d.filePath, dirty: d.dirty });
      MV.toast('Back to ' + (d.project.name || 'your song'));
    } else {
      MV.startScreen.show();
    }
  }

  // ---------- Coach card ----------
  function btn(label, cls, onClick, title) {
    const b = el('button', 'btn ' + (cls || ''), label);
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  }
  function drawCoach() {
    if (!run) { coach.hidden = true; return; }
    const { L } = run;
    const n = LESSONS.indexOf(L) + 1;
    coach.hidden = false;
    coach.innerHTML = '';
    coach.classList.toggle('paused', run.paused);
    if (run.paused) {
      const t = el('div', 'tut-pill');
      t.append(el('span', null, `Lesson ${n} paused`));
      t.append(btn('Resume', 'primary', () => { run.paused = false; drawCoach(); }));
      const x = el('button', 'icon-btn');
      x.innerHTML = MV.icon('x', 16);
      x.title = 'Leave the tutorial';
      x.addEventListener('click', () => exitTutorial());
      t.append(x);
      coach.append(t);
      clearRings();
      place();
      return;
    }
    const head = el('div', 'tut-head');
    head.append(el('span', 'tut-kicker', `Lesson ${n} of ${LESSONS.length}`));
    if (!run.finished) head.append(el('span', 'tut-count', `Step ${Math.min(run.i + 1, L.steps.length)} of ${L.steps.length}`));
    const x = el('button', 'icon-btn');
    x.innerHTML = MV.icon('x', 16);
    x.title = 'Leave the tutorial and go back to your song';
    x.addEventListener('click', () => exitTutorial());
    head.append(x);
    coach.append(head, el('div', 'tut-title', L.title));
    const total = L.steps.length;
    if (run.finished) {
      const nx = nextLesson(L.id);
      coach.append(el('div', 'tut-text done', 'Lesson complete.'));
      coach.append(el('div', 'tut-tip', nx ? `Next: ${nx.title}. ${nx.blurb}` : 'You have done all nine lessons. Now make something of your own.'));
      const row = el('div', 'tut-btns');
      if (nx) row.append(btn('Next lesson', 'primary', () => startLesson(nx.id, { restart: true })));
      row.append(btn('All lessons', '', () => { exitTutorial(false); showLessons(); }));
      row.append(btn('Back to my song', '', () => exitTutorial()));
      coach.append(row);
      clearRings();
      place();
      return;
    }
    const st = L.steps[run.i];
    const bar = el('div', 'tut-prog');
    const fill = el('i');
    fill.style.width = Math.round(((run.i + (run.doneAt ? 1 : 0)) / total) * 100) + '%';
    bar.append(fill);
    coach.append(bar);
    // 1.17: every step on its own row: done ones get a green tick, the one to do now is blue.
    // 1.18: the list shows the step now, the one before and the next two; the rest fold away
    // ("Show all steps" opens them). A skipped step has a dash, not a tick.
    const list = el('ol', 'tut-steps' + (run.all ? ' all' : ''));
    L.steps.forEach((s, k) => {
      const skipped = run.skipped.has(k) && k < run.i;
      const state = skipped ? 'skipped' : k < run.i || (k === run.i && run.doneAt) || (k === run.i + 1 && run.doneAt && run.both) ? 'done' : k === run.i ? 'now' : 'later';
      const far = k < run.i - 1 || k > run.i + 2;
      const li = el('li', 'tut-step ' + state + (far ? ' far' : ''));
      const num = el('span', 'tut-snum');
      if (state === 'done') num.innerHTML = MV.icon('check', 13);
      else if (state === 'skipped') { num.textContent = '–'; li.title = 'Skipped'; }
      else num.textContent = String(k + 1);
      const tx = el('div', 'tut-stx');
      tx.append(el('span', 'tut-sline', s.text));
      if (state === 'now' && s.tip) tx.append(el('span', 'tut-tip', s.tip));
      li.append(num, tx);
      if (state === 'now') li.setAttribute('aria-current', 'step');
      list.append(li);
    });
    coach.append(list);
    const hidden = list.querySelectorAll('.far').length;
    if (hidden) {
      const tog = el('button', 'tut-all', run.all ? 'Show fewer steps' : `Show all ${total} steps`);
      tog.type = 'button';
      tog.addEventListener('click', () => { run.all = !run.all; drawCoach(); });
      coach.append(tog);
    }
    if (run.failed) {
      const f = el('div', 'tut-failed');
      f.setAttribute('role', 'alert');
      f.append(el('b', null, 'That did not work this time.'), el('span', null, ' Try it yourself, try again, or skip this step.'));
      coach.append(f);
    }
    requestAnimationFrame(() => { const cur = list.querySelector('.now') || list.querySelector('.done:last-of-type'); if (cur) { const lr = list.getBoundingClientRect(), cr = cur.getBoundingClientRect(); if (cr.top < lr.top || cr.bottom > lr.bottom) list.scrollTop += cr.top - lr.top - lr.height / 3; } });
    const row = el('div', 'tut-btns');
    row.append(btn('Pause', '', () => { run.paused = true; drawCoach(); }, 'Hide the instructions and use the app freely'));
    if (run.failed) {
      row.append(btn('Try again', '', doForMe, 'Let the app try this step once more'));
      row.append(btn('Skip step', '', skipOver, 'Go on without this step'));
    } else if (st.auto) {
      const d = btn(run.trying ? 'Doing it…' : 'Do it for me', '', doForMe, 'The app does this step for you');
      d.disabled = !!run.trying;
      row.append(d);
    } else row.append(btn('Skip step', '', skipOver, 'Go on to the next step'));
    row.append(el('div', 'spacer'));
    const more = el('button', 'icon-btn');
    more.innerHTML = MV.icon('more', 18);
    more.title = 'More';
    more.addEventListener('click', () => MV.menu(more, [
      { label: 'Restart this lesson', run: () => startLesson(L.id, { restart: true }) },
      { label: 'Skip this lesson', run: () => { skipLesson(L.id); const nx = nextLesson(L.id); if (nx) startLesson(nx.id); else { exitTutorial(false); showLessons(); } } },
      { label: 'All lessons', run: () => { exitTutorial(false); showLessons(); } },
      '-',
      { label: 'Leave the tutorial', run: () => exitTutorial() },
    ]));
    row.append(more);
    coach.append(row);
    place();
  }

  // ---------- Rings around what to click ----------
  function rawTargets() {
    if (!run || run.paused || run.finished || run.doneAt) return [];
    const st = run.L.steps[run.i];
    if (!st.target) return [];
    let t = null;
    try { t = st.target(); } catch (e) { t = null; }
    return (Array.isArray(t) ? t : [t]).filter(visible).slice(0, 8);
  }
  // the part of an element you can actually see (scroll areas and the timeline's sticky ruler and
  // track heads cover parts of what is inside them)
  function visibleRect(e) {
    const r = e.getBoundingClientRect();
    let L = r.left, T = r.top, R = r.right, B = r.bottom;
    const inRows = e.closest('#tlRows');
    const inLane = e.closest('.tl-lane');
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const q = p.getBoundingClientRect();
      let qt = q.top, ql = q.left;
      if (p.id === 'tlScroll') {
        if (inRows) { const rr = document.querySelector('.tl-ruler-row'); qt += rr ? rr.offsetHeight : 34; }
        if (inLane) ql += MV.HEAD_W;
      }
      L = Math.max(L, ql); T = Math.max(T, qt); R = Math.min(R, q.right); B = Math.min(B, q.bottom);
    }
    L = Math.max(L, 0); T = Math.max(T, 0); R = Math.min(R, innerWidth); B = Math.min(B, innerHeight);
    return R - L > 3 && B - T > 3 ? { left: L, top: T, right: R, bottom: B, width: R - L, height: B - T } : null;
  }
  // scroll what you should click into view, once per step
  function reveal(e) {
    const sc = e.closest('#tlScroll');
    if (sc && e.closest('#tlRows')) {
      const r = e.getBoundingClientRect(), q = sc.getBoundingClientRect();
      const rr = document.querySelector('.tl-ruler-row');
      const top = q.top + (rr ? rr.offsetHeight : 34);
      if (r.top < top) sc.scrollTop -= top - r.top + 6;
      else if (r.bottom > q.bottom - 14) sc.scrollTop += r.bottom - q.bottom + 20;
      if (e.closest('.tl-lane')) {
        const left = q.left + MV.HEAD_W;
        if (r.left < left) sc.scrollLeft -= left - r.left + 24;
        else if (r.left > q.right - 60) sc.scrollLeft += r.left - q.right + Math.min(r.width, q.width / 2) + 40;
      }
      return;
    }
    try { e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (er) { /* ok */ }
  }
  function targets() {
    const list = rawTargets();
    if (list.length && run && !run.revealed) { run.revealed = true; reveal(list[0]); }
    return list.map(visibleRect).filter(Boolean);
  }
  function clearRings() { rings.forEach((r) => r.remove()); rings = []; }
  let lastKey = '';
  function updateRings() {
    const list = targets();
    while (rings.length < list.length) { const r = el('div', 'tut-ring'); ringLayer.append(r); rings.push(r); }
    while (rings.length > list.length) rings.pop().remove();
    const rects = list;
    rects.forEach((r, k) => {
      const pad = 3;
      const s = rings[k].style;
      s.left = r.left - pad + 'px';
      s.top = r.top - pad + 'px';
      s.width = r.width + pad * 2 + 'px';
      s.height = r.height + pad * 2 + 'px';
    });
    const key = rects.map((r) => `${r.left | 0},${r.top | 0},${r.width | 0},${r.height | 0}`).join(';');
    if (key !== lastKey) { lastKey = key; place(rects); }
  }
  // put the coach in a corner where it does not cover what you should click
  function place(rects) {
    if (coach.hidden) return;
    rects = rects || targets();
    const w = coach.offsetWidth, h = coach.offsetHeight, m = 16;
    const top = 70;
    const midY = Math.max(top, (innerHeight - h) / 2);
    const spots = [
      [innerWidth - w - m, innerHeight - h - m],
      [innerWidth - w - m, top],
      [m, innerHeight - h - m],
      [m, top],
      [(innerWidth - w) / 2, top],
      [innerWidth - w - m, midY],
      [m, midY],
      [(innerWidth - w) / 2, innerHeight - h - m],
      [(innerWidth - w) / 2, midY],
    ];
    // the corner that covers the least of what you should click
    const cover = (x, y) => rects.reduce((a, r) => a + Math.max(0, Math.min(r.right + 8, x + w) - Math.max(r.left - 8, x)) * Math.max(0, Math.min(r.bottom + 8, y + h) - Math.max(r.top - 8, y)), 0);
    let best = spots[0], bestA = Infinity;
    for (const sp of spots) { const a = cover(sp[0], sp[1]); if (a < bestA - 1) { best = sp; bestA = a; } }
    const [x, y] = best;
    document.body.dataset.coachSide = x + w / 2 > innerWidth / 2 ? 'right' : 'left';
    coach.style.left = Math.max(m, x) + 'px';
    coach.style.top = Math.max(top, y) + 'px';
  }

  function tick() {
    if (!run || run.paused || run.finished) return;
    const st = run.L.steps[run.i];
    if (!run.doneAt) {
      let ok = false, both = false;
      try { ok = !!st.check(run.ctx); } catch (e) { ok = false; }
      // done this and the next step at once (opened a menu and chose in it): both get their tick
      if (st.done) { try { both = !!st.done(run.ctx); } catch (e) { both = false; } ok = ok || both; }
      if (ok) {
        run.doneAt = performance.now();
        run.both = both;
        drawCoach();
        setTimeout(() => { if (run && run.doneAt) advance(); }, 650);
      }
    }
  }
  setInterval(tick, 200);
  (function frame() {
    const away = MV.startOpen && MV.startOpen();
    coach.style.visibility = away ? 'hidden' : '';
    ringLayer.style.visibility = away ? 'hidden' : '';
    if (run && !run.paused && !coach.hidden && !away) updateRings();
    requestAnimationFrame(frame);
  })();
  window.addEventListener('resize', () => place());

  // what you do, as the lessons see it
  MV.on('seek', (s) => { if (run) run.ctx.seek = s; });
  MV.on('note', (d) => { if (!run) return; if (d.src === 'pad') run.ctx.pads++; else run.ctx.notes++; });
  ['fit', 'duplicate', 'split', 'pattern', 'export', 'paste'].forEach((n) => MV.on(n, () => { if (run) { run.ctx.events[n] = true; setTimeout(tick, 30); } }));
  // a drag counts when the pointer went down on the right thing, moved, and the position changed
  document.addEventListener('pointerdown', (e) => {
    if (!run || run.paused) return;
    const st = run.L.steps[run.i];
    if (st && st.watch && e.target.closest && e.target.closest(st.watch)) {
      Object.assign(run.ctx, { pressed: true, released: false, downX: e.clientX, downPos: S.player.currentStep(), seek: null });
    }
  }, true);
  window.addEventListener('pointerup', (e) => {
    if (!run || !run.ctx.pressed) return;
    run.ctx.released = true;
    run.ctx.upX = e.clientX;
  }, true);

  // ---------- The list of lessons ----------
  function showLessons() {
    const body = MV.dialog('Learn the studio', 640);
    body.append(el('p', 'dlg-text', 'Nine short lessons. Each one opens a practice song, so your own songs are not touched. The app shows what to click and moves on when you have done it.'));
    const list = el('div', 'tut-list');
    LESSONS.forEach((L, k) => {
      const r = el('div', 'tut-row');
      const st = prog.done[L.id];
      const at = prog.step[L.id] || 0;
      const num = el('span', 'tut-num' + (st === 'done' ? ' done' : ''));
      if (st === 'done') num.innerHTML = MV.icon('check', 15); else num.textContent = String(k + 1);
      const info = el('div', 'tut-info');
      info.append(el('b', null, L.title), el('span', null, L.blurb + (st === 'done' ? ' · Done' : st === 'skipped' ? ' · Skipped' : at ? ` · Stopped at step ${at + 1} of ${L.steps.length}` : '')));
      const go = btn(st === 'done' ? 'Again' : at ? 'Continue' : 'Start', st || at ? '' : (firstOpen() === L.id ? 'primary' : ''), () => startLesson(L.id, { restart: st === 'done' }));
      r.append(num, info);
      if (at && st !== 'done') r.append(btn('Restart', 'dim-btn', () => startLesson(L.id, { restart: true }), 'Start the lesson from the first step'));
      if (!st) r.append(btn('Skip', 'dim-btn', () => { skipLesson(L.id); showLessons(); }, 'Mark the lesson as skipped'));
      r.append(go);
      list.append(r);
    });
    body.append(list);
  }
  const firstOpen = () => (LESSONS.find((L) => !prog.done[L.id]) || {}).id;

  // after a restart in the middle of a lesson: your own song comes back
  async function recover() {
    const raw = store.get('mv:tutStash');
    if (!raw) return false;
    store.del('mv:tutStash');
    if (!(S.P && S.P.practice)) return false;
    let d = null;
    try { d = JSON.parse(raw); } catch (e) { d = null; }
    S.dirty = false;
    if (d && d.project) await MV.loadProject(d.project, { filePath: d.filePath, dirty: d.dirty });
    else await MV.loadProject(clone(MV.starterProject()), { dirty: false });
    return true;
  }

  MV.tutorial = {
    LESSONS,
    showLessons,
    startLesson,
    resetProgress: () => { prog = { done: {}, step: {} }; saveProg(); },
    progress: () => prog,
    running: () => !!run,
    state: () => (run ? { id: run.L.id, i: run.i, total: run.L.steps.length, paused: run.paused, finished: run.finished, doneAt: !!run.doneAt } : null),
    pause: (on) => { if (run) { run.paused = !!on; drawCoach(); } },
    recover,
    exit: exitTutorial,
  };
})(window.MV);
