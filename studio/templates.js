'use strict';
// Project templates for the start screen: House, Hip-hop, Techno, Pop, Sampling and Empty.
// Every template is a playable start (a few bars) built from the built-in instruments and sounds.
(function (MV) {
  const SPB = MV.SPB;
  const bars = (n) => n * SPB;
  // drum kit rows: 0 Kick, 1 Clap, 2 Closed hat, 3 Open hat, 4 Shaker, 5 Rim, 6 Tom
  function pat(t, rows) {
    const p = t.kit.map(() => new Array(SPB).fill(0));
    rows.forEach(([row, steps, v]) => steps.forEach((s) => { p[row][s] = v || 1; }));
    return p;
  }
  const ALL = [...Array(16).keys()];
  const EIGHTHS = [0, 2, 4, 6, 8, 10, 12, 14];
  const copyNotes = (ns) => ns.map((n) => ({ ...n }));
  function drumClips(t, list) {
    for (const [from, len, p, name] of list) t.clips.push(MV.newClip(t, bars(from), bars(len), { pattern: p.map((r) => r.slice()), name }));
  }
  function noteClips(t, list, notes, loopLen, name) {
    for (const [from, len] of list) t.clips.push(MV.newClip(t, bars(from), bars(len), { notes: copyNotes(notes), loopLen, name }));
  }
  // chords: one chord per bar, played with the given rhythm [[step, length], ...]
  function chordNotes(chords, rhythm, v = 0.75) {
    const out = [];
    chords.forEach((ch, bar) => rhythm.forEach(([s, l]) => ch.forEach((p) => out.push({ p, s: bar * SPB + s, l, v }))));
    return out;
  }

  // 1.15: every template is a start to build on, not a finished song: a few bars of drums, a simple
  // bass and (for some) an empty clip that waits for your notes. No drops, no long arrangement.
  const emptyClip = (t, from, len, name) => t.clips.push(MV.newClip(t, bars(from), bars(len), { loopLen: bars(len), name }));

  function house() {
    const P = MV.newProject();
    Object.assign(P, { name: 'House start', bpm: 124, key: 'A minor' });
    const d = MV.newTrack('drums', { name: 'Drums', color: '#f08a6c', vol: 0.9, reverb: 0.05 });
    drumClips(d, [[0, 4, pat(d, [[0, [0, 4, 8, 12]], [1, [4, 12], 0.8], [3, [2, 6, 10, 14], 0.6]]), 'Groove']]);
    const bass = MV.newTrack('synth', { name: 'Bass', preset: 'Deep Bass', color: '#9b8cf0', vol: 0.75, pump: 0.5 });
    const bn = [];
    for (let bar = 0; bar < 4; bar++) [2, 6, 10, 14].forEach((s) => bn.push({ p: 45, s: bar * SPB + s, l: 2, v: 0.85 })); // A1 on the off-beats
    noteClips(bass, [[0, 4]], bn, bars(4), 'Bass');
    const keys = MV.newTrack('synth', { name: 'Chords', preset: 'Keys', color: '#e9a25f', vol: 0.55, reverb: 0.25 });
    emptyClip(keys, 0, 4, 'Your chords');
    P.tracks = [d, bass, keys];
    return P;
  }

  function hipHop() {
    const P = MV.newProject();
    Object.assign(P, { name: 'Hip-hop start', bpm: 90, key: 'D minor', swing: 0.28 });
    const d = MV.newTrack('drums', { name: 'Drums', color: '#f08a6c', vol: 0.9, reverb: 0.04 });
    drumClips(d, [[0, 4, pat(d, [[0, [0, 7, 10]], [1, [4, 12]], [2, EIGHTHS, 0.7]]), 'Boom bap']]);
    const bass = MV.newTrack('synth', { name: 'Sub bass', preset: 'Sub Bass', color: '#9b8cf0', vol: 0.8 });
    const bn = [];
    for (let bar = 0; bar < 4; bar++) [[0, 6], [10, 4]].forEach(([s, l]) => bn.push({ p: 38, s: bar * SPB + s, l, v: 0.9 })); // D2
    noteClips(bass, [[0, 4]], bn, bars(4), 'Sub');
    const keys = MV.newTrack('synth', { name: 'Keys', preset: 'Keys', color: '#e9a25f', vol: 0.55, reverb: 0.25 });
    emptyClip(keys, 0, 4, 'Your chords');
    P.tracks = [d, bass, keys];
    return P;
  }

  function techno() {
    const P = MV.newProject();
    Object.assign(P, { name: 'Techno start', bpm: 135, key: 'F minor' });
    const d = MV.newTrack('drums', { name: 'Drums', color: '#f08a6c', vol: 0.9, reverb: 0.06 });
    // a plain kick, and closed hats between the kicks
    drumClips(d, [[0, 8, pat(d, [[0, [0, 4, 8, 12]], [2, [2, 6, 10, 14], 0.6]]), 'Kick and hats']]);
    const bass = MV.newTrack('synth', { name: 'Bass', preset: 'Deep Bass', color: '#9b8cf0', vol: 0.75, pump: 0.6 });
    const bn = [];
    for (let bar = 0; bar < 4; bar++) [2, 6, 10, 14].forEach((s) => bn.push({ p: 41, s: bar * SPB + s, l: 1, v: 0.85 })); // F2
    noteClips(bass, [[4, 4]], bn, bars(4), 'Bass');
    P.tracks = [d, bass];
    return P;
  }

  function pop() {
    const P = MV.newProject();
    Object.assign(P, { name: 'Pop start', bpm: 110, key: 'C major' });
    const d = MV.newTrack('drums', { name: 'Drums', color: '#f08a6c', vol: 0.85, reverb: 0.08 });
    drumClips(d, [[0, 4, pat(d, [[0, [0, 8]], [1, [4, 12], 0.8], [2, EIGHTHS, 0.55]]), 'Beat']]);
    // I - V - vi - IV in C major, one chord a bar: the start of a verse
    const chords = [[60, 64, 67], [59, 62, 67], [60, 64, 69], [60, 65, 69]];
    const keys = MV.newTrack('synth', { name: 'Piano', preset: 'Keys', color: '#e9a25f', vol: 0.55, reverb: 0.2 });
    noteClips(keys, [[0, 4]], chordNotes(chords, [[0, 8], [8, 8]], 0.7), bars(4), 'Chords');
    const bass = MV.newTrack('synth', { name: 'Bass', preset: 'Deep Bass', color: '#9b8cf0', vol: 0.75 });
    emptyClip(bass, 0, 4, 'Your bassline');
    P.tracks = [d, keys, bass];
    return P;
  }

  function sampling() {
    const P = MV.newProject();
    Object.assign(P, { name: 'Sampling start', bpm: 120, key: 'A minor' });
    const d = MV.newTrack('drums', { name: 'Drums', color: '#f08a6c', vol: 0.85 });
    drumClips(d, [[0, 4, pat(d, [[0, [0, 6, 10]], [1, [4, 12]], [2, EIGHTHS, 0.6]]), 'Beat']]);
    const s = MV.newTrack('sampler', { name: 'Sampler', color: '#ee7fa6' });
    // four chops to start with; the sound is loaded and chopped when the template opens
    const notes = [[0, 0, 4], [1, 8, 4], [2, 16, 4], [3, 24, 4]].map(([pad, st, l]) => ({ p: MV.SLICE_BASE + pad, s: st, l, v: 0.85 }));
    s.clips.push(MV.newClip(s, 0, bars(4), { notes, loopLen: bars(2), name: 'Chops' }));
    P.tracks = [d, s];
    return P;
  }

  function empty() {
    const P = MV.newProject();
    Object.assign(P, { name: 'New song', bpm: 120 });
    return P;
  }

  // The song "New project" starts with: a beat and an empty bassline to draw in
  function starter() {
    const P = MV.newProject();
    const d = MV.newTrack('drums', { name: 'Drums', color: '#f08a6c' });
    const p = d.kit.map(() => new Array(SPB).fill(0));
    [0, 4, 8, 12].forEach((s) => { p[0][s] = 1; });
    [2, 6, 10, 14].forEach((s) => { p[2][s] = 1; });
    d.clips.push(MV.newClip(d, 0, SPB * 4, { pattern: p, name: 'Beat' }));
    const b = MV.newTrack('synth', { name: 'Bass', preset: 'Deep Bass', color: '#9b8cf0', pump: 0.5 });
    b.clips.push(MV.newClip(b, 0, SPB * 4, { loopLen: SPB * 4, name: 'Bassline' }));
    P.tracks = [d, b];
    return P;
  }

  // the built-in chord loop (CC0) that the Sampling template and the tutorials chop
  MV.builtinLoop = (kind) => (MV.S.libItems || []).find((i) => i.packId === 'builtin' && new RegExp('^' + kind, 'i').test(i.name));

  MV.TEMPLATES = [
    { id: 'house', name: 'House', bpm: 124, blurb: 'A four-on-the-floor groove and a bass. Add the chords', build: house },
    { id: 'hiphop', name: 'Hip-hop', bpm: 90, blurb: 'A swung boom-bap and a sub. Add the keys', build: hipHop },
    { id: 'techno', name: 'Techno', bpm: 135, blurb: 'A kick, hats and a simple bass to build on', build: techno },
    { id: 'pop', name: 'Pop', bpm: 110, blurb: 'A beat and four chords. Add the bass and a melody', build: pop },
    {
      id: 'sampling', name: 'Sampling', bpm: 120, blurb: 'A beat and four chops of a loop on the pads', build: sampling,
      // after it is loaded: chop the built-in chord loop into the sampler and show the pads
      after: async (P) => {
        const it = MV.builtinLoop('chords');
        const t = P.tracks.find((x) => x.type === 'sampler');
        if (it && t) await MV.loadIntoSampler(t, it);
        MV.S.dirty = false;
        if (MV.renderSaveState) MV.renderSaveState();
      },
    },
    { id: 'empty', name: 'Empty', bpm: 120, blurb: 'A blank song', build: empty },
  ];
  MV.starterProject = starter;
})(window.MV);
