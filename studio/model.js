'use strict';
// Projektmodell, instrumentförval, demolåt och ångra/gör om.
// Tid räknas i steg: 16 steg per takt (1/16-noter).
window.MV = window.MV || {};

(function (MV) {
  const SPB = 16; // steg per takt
  MV.SPB = SPB;

  // Snygga till filnamn: "bass_8bars_124bpm_Am" blir "Bass, 8 takter". Tempo och tonart
  // visas redan som etiketter, så de tas bort ur namnet.
  MV.prettyName = function (raw) {
    // titles written by a pack (musikverkstan.json) are already clean: shown as they are
    if (MV.titledNames && MV.titledNames.has(raw)) return raw;
    let s = String(raw || '').replace(/\.[a-z0-9]{2,5}$/i, '');
    s = s.replace(/^\d{4,}__[^_]+__(?=.)/, '').replace(/^\d{4,}[-_ ]+(?=[a-zA-Z])/, ''); // freesound-style ids: "104217__minorr__crash"
    s = s.replace(/^(\d{2,3})[-_ ](?=[a-zA-Z])/, (m, n) => (n >= 60 && n <= 200 ? '' : m));
    s = s.replace(/[_]+/g, ' ').replace(/(\d)-(\d)/g, '$1/$2').replace(/\s*-\s*/g, ' ').replace(/([a-zåäö])([A-Z][a-z])/g, '$1 $2');
    let bars = '';
    s = s.replace(/\b(\d+)\s*(bars?|takter|takt)\b/i, (m, n) => { bars = n === '1' ? '1 takt' : n + ' takter'; return ' '; });
    s = s.replace(/\b\d{2,3}\s*-?\s*bpm\b/ig, ' ').replace(/\bbpm\s*\d{2,3}\b/ig, ' ');
    s = s.replace(/\s\d{2,3}\s*bp?$/i, ' '); // namn som har kapats mitt i "128 BPM"
    s = s.replace(/(^|\s)[A-G](#|b|s)?\s?(m|min|minor|moll|maj|major|dur)?(?=\s|$)/g, (m, a) => (/[A-G](#|b|s)?(m|min|minor|moll|maj|major|dur)/.test(m.trim()) ? a : m));
    s = s.replace(/\s+-\s*$|^\s*-\s+/g, '').replace(/\s{2,}/g, ' ').trim();
    if (!s) s = String(raw || '').replace(/_/g, ' ');
    s = s.charAt(0).toUpperCase() + s.slice(1);
    return s;
  };

  // the kinds of section marker the ruler can show, with their colours
  MV.MARKER_KINDS = ['Intro', 'Verse', 'Build up', 'Drop', 'Break', 'Outro'];
  MV.MARKER_COLORS = { Intro: '#5fb8e9', Verse: '#6cc59a', 'Build up': '#e9a25f', Drop: '#ee7fa6', Break: '#9b8cf0', Outro: '#8c97aa' };
  MV.COLORS = ['#f08a6c', '#9b8cf0', '#e9a25f', '#6cc59a', '#b48cf0', '#ee7fa6', '#5fb8e9', '#d6c35a'];

  MV.SYNTH_PRESETS = {
    'Deep Bass': { wave: 'sawtooth', sub: 0.8, cutoff: 420, reso: 3, envAmt: 600, attack: 0.004, decay: 0.22, sustain: 0.55, release: 0.08, detune: 0, voices: 1, octave: 0 },
    'Sub Bass':  { wave: 'sine', sub: 0, cutoff: 900, reso: 0, envAmt: 0, attack: 0.005, decay: 0.1, sustain: 1, release: 0.06, detune: 0, voices: 1, octave: 0 },
    'Stab':      { wave: 'sawtooth', sub: 0, cutoff: 1500, reso: 4, envAmt: 2800, attack: 0.002, decay: 0.16, sustain: 0.05, release: 0.12, detune: 9, voices: 2, octave: 0 },
    'Warm Pad':  { wave: 'sawtooth', sub: 0, cutoff: 1100, reso: 1, envAmt: 300, attack: 0.7, decay: 0.8, sustain: 0.8, release: 1.4, detune: 14, voices: 2, octave: 0 },
    'Pluck':     { wave: 'sawtooth', sub: 0, cutoff: 900, reso: 6, envAmt: 4200, attack: 0.002, decay: 0.24, sustain: 0, release: 0.18, detune: 6, voices: 2, octave: 0 },
    'Keys':      { wave: 'triangle', sub: 0.3, cutoff: 3200, reso: 0, envAmt: 1500, attack: 0.003, decay: 1.1, sustain: 0.25, release: 0.35, detune: 3, voices: 2, octave: 0 },
    'Lead':      { wave: 'square', sub: 0, cutoff: 2600, reso: 2, envAmt: 1200, attack: 0.01, decay: 0.25, sustain: 0.7, release: 0.2, detune: 7, voices: 2, octave: 0 },
    'Organ':     { wave: 'sine', sub: 0.5, cutoff: 5000, reso: 0, envAmt: 0, attack: 0.01, decay: 0.1, sustain: 1, release: 0.08, detune: 0, voices: 1, octave: 0 },
  };
  MV.PRESET_INFO = {
    'Deep Bass': 'Warm, round bass',
    'Sub Bass': 'Clean, deep sine bass',
    'Stab': 'Short chord hits, classic house',
    'Warm Pad': 'Soft background chords',
    'Pluck': 'Plucky melody sound',
    'Keys': 'Electric piano style',
    'Lead': 'Clear melody voice',
    'Organ': 'Organ, great for 90s house',
  };

  // Bilder (renderer/img/instrument). Organ och ljudspår saknar bild än och visar en ikon.
  MV.INSTR_IMG = {
    drums: 'trumset',
    'Deep Bass': 'deep-bas',
    'Sub Bass': 'sub-bas',
    'Stab': 'stab',
    'Warm Pad': 'varm-pad',
    'Pluck': 'pluck',
    'Keys': 'keys',
    'Lead': 'lead',
  };
  MV.imgFor = (kind, preset) => {
    const n = kind === 'drums' ? MV.INSTR_IMG.drums : kind === 'synth' ? MV.INSTR_IMG[preset] : null;
    return n ? 'img/instrument/' + n + '.webp' : null;
  };
  MV.trackImg = (t) => MV.imgFor(t.type, t.preset);

  // all 24 major and minor keys, named the way musicians usually write them
  MV.KEYS = [
    'C major', 'Db major', 'D major', 'Eb major', 'E major', 'F major', 'F# major', 'G major', 'Ab major', 'A major', 'Bb major', 'B major',
    'C minor', 'C# minor', 'D minor', 'Eb minor', 'E minor', 'F minor', 'F# minor', 'G minor', 'G# minor', 'A minor', 'Bb minor', 'B minor',
  ];

  // Projekt sparade med svenska namn (version 0.1–0.4) får de engelska namnen när de öppnas
  const OLD = {
    preset: { 'Deep Bas': 'Deep Bass', 'Sub Bas': 'Sub Bass', 'Varm Pad': 'Warm Pad' },
    track: { 'Trummor': 'Drums', 'Bas': 'Bass', 'Ackord': 'Chords', 'Ljud': 'Audio', 'Deep Bas': 'Deep Bass', 'Sub Bas': 'Sub Bass', 'Varm Pad': 'Warm Pad' },
    clip: { 'Basgång': 'Bassline', 'Ackord': 'Chords', 'Melodi': 'Melody', 'Chop-mönster': 'Chop pattern', 'Ljud': 'Audio' },
    kit: { 'Hihat stängd': 'Closed hat', 'Hihat öppen': 'Open hat' },
  };
  MV.migrateProject = (P) => {
    const km = /^([A-H]#?)-(dur|moll)$/.exec(P.key || '');
    if (km) P.key = `${km[1] === 'H' ? 'B' : km[1]} ${km[2] === 'dur' ? 'major' : 'minor'}`;
    if (P.name === 'Ny låt') P.name = 'New song';
    if (P.name === 'Midnattshouse') P.name = 'Midnight House';
    for (const t of Array.isArray(P.tracks) ? P.tracks : []) {
      if (!t || typeof t !== 'object') continue;
      if (t.preset && OLD.preset[t.preset]) t.preset = OLD.preset[t.preset];
      if (OLD.track[t.name]) t.name = OLD.track[t.name];
      for (const k of Array.isArray(t.kit) ? t.kit : []) if (k && OLD.kit[k.name]) k.name = OLD.kit[k.name];
      for (const c of Array.isArray(t.clips) ? t.clips : []) if (c && OLD.clip[c.name]) c.name = OLD.clip[c.name];
    }
    return P;
  };

  // A project file can be old, edited by hand or damaged. Every number is brought inside the range
  // the app works with, so a bad value never stops playback or the export. Returns what was fixed.
  MV.sanitizeProject = (P) => {
    const fixed = [];
    const num = (v) => typeof v === 'number' && Number.isFinite(v);
    const fit = (obj, key, lo, hi, dflt, label) => {
      const v = obj[key];
      if (!num(v)) { if (v !== undefined && label) fixed.push(label); obj[key] = dflt; return; }
      const c = Math.min(hi, Math.max(lo, v));
      if (c !== v) { if (label) fixed.push(label); obj[key] = c; }
    };
    const bpm0 = P.bpm;
    fit(P, 'bpm', 40, 240, 120);
    if (P.bpm !== bpm0) fixed.push(`tempo ${num(bpm0) ? bpm0 : 'missing'} BPM changed to ${P.bpm} BPM`);
    fit(P, 'master', 0, 1.2, 0.85, 'master volume');
    fit(P, 'swing', 0, 0.6, 0, 'swing');
    if (!Array.isArray(P.tracks)) { if (P.tracks !== undefined) fixed.push('track list'); P.tracks = []; }
    if (typeof P.name !== 'string' || !P.name.trim()) P.name = 'Untitled';
    if (typeof P.key !== 'string' || !P.key.trim()) P.key = 'A minor';
    // tracks: something that is not a track, or a kind the app does not know, is left out
    const TYPES = ['drums', 'synth', 'sampler', 'audio'];
    const t0 = P.tracks.length;
    P.tracks = P.tracks.filter((t) => t && typeof t === 'object' && !Array.isArray(t) && TYPES.includes(t.type));
    if (P.tracks.length !== t0) fixed.push(`${t0 - P.tracks.length} broken track(s) removed`);
    const seenT = new Set(), seenC = new Set();
    for (const t of P.tracks) {
      if (typeof t.id !== 'string' || !t.id || seenT.has(t.id)) t.id = MV.uid();
      seenT.add(t.id);
      if (typeof t.name !== 'string' || !t.name.trim()) t.name = t.type === 'drums' ? 'Drums' : t.type === 'audio' ? 'Audio' : t.type === 'sampler' ? 'Sampler' : 'Synth';
      if (typeof t.color !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(t.color)) t.color = MV.COLORS[0];
      t.mute = !!t.mute; t.solo = !!t.solo;
      if (t.type === 'drums' && (!Array.isArray(t.kit) || !t.kit.length)) { t.kit = MV.defaultKit(); fixed.push('drum kit'); }
      if (t.type === 'drums') t.kit = t.kit.filter((k) => k && typeof k === 'object');
      if (t.type === 'synth' && (!t.synth || typeof t.synth !== 'object')) { t.preset = MV.SYNTH_PRESETS[t.preset] ? t.preset : 'Pluck'; t.synth = { ...MV.SYNTH_PRESETS[t.preset] }; fixed.push('synth sound'); }
      if (t.type === 'sampler' && (!t.sampler || typeof t.sampler !== 'object')) { t.sampler = MV.newSampler({}); fixed.push('sampler'); }
      if (t.type === 'sampler') {
        const sm = t.sampler;
        if (!['chop', 'keys', 'multi'].includes(sm.mode)) sm.mode = 'chop';
        if (sm.slices != null && !Array.isArray(sm.slices)) { sm.slices = [0]; fixed.push('sampler slices'); }
        if (Array.isArray(sm.slices)) sm.slices = sm.slices.filter((v) => num(v) && v >= 0).sort((a, b) => a - b);
        // pads are an object keyed by pad number ({ 0: {...}, 3: {...} }); an empty list left by 1.9–1.10
        // becomes an empty object again without a message, anything else is repaired
        if (Array.isArray(sm.pads)) { const o = {}; sm.pads.forEach((v, i) => { if (v && typeof v === 'object') o[i] = v; }); sm.pads = o; }
        else if (sm.pads != null && typeof sm.pads !== 'object') { sm.pads = {}; fixed.push('sampler pads'); }
        for (const k of ['attack', 'decay', 'release']) if (sm[k] != null && !(num(sm[k]) && sm[k] >= 0 && sm[k] <= 10)) { delete sm[k]; fixed.push('sampler envelope'); }
        if (sm.sustain != null && !(num(sm.sustain) && sm.sustain >= 0 && sm.sustain <= 1)) { delete sm.sustain; fixed.push('sampler envelope'); }
      }
      if (Array.isArray(t.clips)) {
        const c0 = t.clips.length;
        t.clips = t.clips.filter((c) => c && typeof c === 'object');
        if (t.clips.length !== c0) fixed.push('broken clip');
        for (const c of t.clips) {
          if (typeof c.id !== 'string' || !c.id || seenC.has(c.id)) c.id = MV.uid();
          seenC.add(c.id);
          // a note clip without its note list, or a drum clip without its pattern, gets an empty one
          if ((t.type === 'synth' || t.type === 'sampler') && !Array.isArray(c.notes)) { c.notes = []; fixed.push('missing notes (an empty clip)'); }
          if (t.type === 'drums' && !Array.isArray(c.pattern)) { c.pattern = (t.kit || []).map(() => []); fixed.push('missing drum pattern (an empty clip)'); }
        }
      }
    }
    // section markers on the ruler (Intro, Verse, Build up, Drop, Break, Outro): only valid ones stay
    if (P.markers != null) {
      if (!Array.isArray(P.markers)) { delete P.markers; fixed.push('section markers'); }
      else P.markers = P.markers.filter((m) => m && num(m.s) && m.s >= 0 && MV.MARKER_KINDS.includes(m.k)).sort((a, b) => a.s - b.s);
    }
    const L = P.loop && typeof P.loop === 'object' ? P.loop : (P.loop = { on: false, start: 0, end: SPB * 8 });
    L.on = !!L.on;
    if (!num(L.start) || L.start < 0) L.start = 0;
    if (!num(L.end) || L.end <= L.start) { L.end = L.start + SPB * 8; if (P.loop.on) fixed.push('loop'); }
    let dropped = 0;
    for (const t of P.tracks) {
      fit(t, 'vol', 0, 1.2, 0.8, 'track volume');
      fit(t, 'pan', -1, 1, 0, 'pan');
      fit(t, 'reverb', 0, 1, 0);
      fit(t, 'delay', 0, 1, 0);
      fit(t, 'pump', 0, 1, 0);
      // automation lanes: points sorted, inside their range; empty or unknown lanes go
      if (t.auto != null) {
        const RANGE = { vol: [0, 1.5], pan: [-1, 1], filter: [0, 1], reverb: [0, 1], delay: [0, 1] };
        if (typeof t.auto !== 'object' || Array.isArray(t.auto)) { delete t.auto; fixed.push('automation'); }
        else {
          for (const k of Object.keys(t.auto)) {
            const pts = t.auto[k];
            if (!RANGE[k] || !Array.isArray(pts)) { delete t.auto[k]; continue; }
            const ok = pts.filter((q) => q && num(q.s) && num(q.v) && q.s >= 0 && q.s < 1e6);
            if (ok.length !== pts.length) fixed.push('automation');
            for (const q of ok) q.v = Math.min(RANGE[k][1], Math.max(RANGE[k][0], q.v));
            ok.sort((a, b) => a.s - b.s);
            if (ok.length) t.auto[k] = ok; else delete t.auto[k];
          }
          if (!Object.keys(t.auto).length) delete t.auto;
        }
      }
      if (t.autoShow != null && !['vol', 'pan', 'filter', 'reverb', 'delay'].includes(t.autoShow)) delete t.autoShow;
      if (t.autoSmooth != null && (typeof t.autoSmooth !== 'object' || Array.isArray(t.autoSmooth))) delete t.autoSmooth;
      if (!Array.isArray(t.clips)) t.clips = [];
      const before = t.clips.length;
      t.clips = t.clips.filter((c) => c && num(c.start) && num(c.length) && c.length > 0 && c.start >= 0 && c.start < 1e6);
      dropped += before - t.clips.length;
      for (const c of t.clips) {
        if (!num(c.offset) || c.offset < 0) c.offset = 0;
        if (Array.isArray(c.notes)) {
          const n0 = c.notes.length;
          c.notes = c.notes.filter((n) => n && num(n.p) && num(n.s) && num(n.l) && n.l > 0 && n.s >= 0);
          for (const n of c.notes) { n.p = Math.min(127, Math.max(0, Math.round(n.p))); if (!num(n.v)) n.v = 0.8; n.v = Math.min(1, Math.max(0, n.v)); }
          if (c.notes.length !== n0) fixed.push('notes');
          if (!num(c.loopLen) || c.loopLen <= 0) c.loopLen = Math.min(c.length, SPB * 4);
        }
        if (Array.isArray(c.pattern)) {
          if (!num(c.patLen) || c.patLen < 1) c.patLen = SPB;
          c.pattern = c.pattern.map((r) => (Array.isArray(r) ? r : []).slice(0, c.patLen).concat(new Array(Math.max(0, c.patLen - (Array.isArray(r) ? r.length : 0))).fill(0)));
        }
        if ('gain' in c) fit(c, 'gain', 0, 4, 1);
      }
    }
    if (dropped) fixed.push(dropped + ' broken clip(s) removed');
    // ---------- 1.12: mixer (buses, sends, EQ bands, compressor, drive, effect order, master) ----------
    const fxFix = (o, label) => {
      if (o.eq != null) {
        if (typeof o.eq !== 'object' || Array.isArray(o.eq)) { delete o.eq; fixed.push(label + ' EQ'); }
        else {
          const e = o.eq;
          for (const [k, lo, hi] of [['lo', -24, 24], ['mid', -24, 24], ['hmid', -24, 24], ['hi', -24, 24]]) if (e[k] != null) fit(e, k, lo, hi, 0, label + ' EQ');
          for (const [k, lo, hi, d] of [['loF', 20, 1000, 180], ['midF', 40, 16000, 1000], ['hmidF', 40, 18000, 3000], ['hiF', 1000, 20000, 6000], ['midQ', 0.1, 18, 0.8], ['hmidQ', 0.1, 18, 1]]) if (e[k] != null) fit(e, k, lo, hi, d, label + ' EQ');
          if (e.hp != null && !(num(e.hp) && (e.hp === 0 || (e.hp >= 20 && e.hp <= 2000)))) { e.hp = 0; fixed.push(label + ' EQ'); }
        }
      }
      if (o.comp != null) {
        if (typeof o.comp !== 'object' || Array.isArray(o.comp)) { delete o.comp; fixed.push(label + ' compressor'); }
        else { const c = o.comp; c.on = !!c.on; for (const [k, lo, hi, d] of [['thr', -60, 0, -18], ['ratio', 1, 20, 3], ['att', 0, 1, 0.01], ['rel', 0.01, 1, 0.15], ['makeup', 0, 24, 0]]) if (c[k] != null) fit(c, k, lo, hi, d, label + ' compressor'); }
      }
      if (o.drive != null) {
        if (typeof o.drive !== 'object' || Array.isArray(o.drive)) { delete o.drive; fixed.push(label + ' drive'); }
        else { const d = o.drive; d.on = !!d.on; if (d.amt != null) fit(d, 'amt', 0, 1, 0.35, label + ' drive'); if (d.mix != null) fit(d, 'mix', 0, 1, 1, label + ' drive'); }
      }
      if (o.fxOrder != null) {
        if (!Array.isArray(o.fxOrder)) { delete o.fxOrder; fixed.push(label + ' effect order'); }
        else o.fxOrder = [...new Set(o.fxOrder.filter((k) => ['eq', 'comp', 'drive'].includes(k)))];
      }
    };
    // 1.14: a song made for a weekly challenge knows which one
    if (P.challenge != null) {
      const c = P.challenge;
      if (!c || typeof c !== 'object' || !Number.isFinite(Number(c.id)) || typeof c.title !== 'string') { delete P.challenge; fixed.push('challenge'); }
      else P.challenge = { id: Number(c.id), title: c.title.slice(0, 60) };
    }
    if (P.buses != null && !Array.isArray(P.buses)) { delete P.buses; fixed.push('buses'); }
    const busIds = new Set();
    if (Array.isArray(P.buses)) {
      P.buses = P.buses.filter((b) => b && typeof b === 'object');
      for (const b of P.buses) {
        if (typeof b.id !== 'string' || !b.id || busIds.has(b.id)) b.id = MV.uid();
        busIds.add(b.id);
        if (typeof b.name !== 'string' || !b.name.trim()) b.name = 'Bus';
        if (typeof b.color !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(b.color)) b.color = '#8c97aa';
        fit(b, 'vol', 0, 1.2, 0.8); fit(b, 'pan', -1, 1, 0);
        if (b.reverb != null) fit(b, 'reverb', 0, 1, 0);
        if (b.delay != null) fit(b, 'delay', 0, 1, 0);
        b.mute = !!b.mute;
        fxFix(b, 'bus');
      }
    }
    for (const t of P.tracks) {
      fxFix(t, 'track');
      // a route or send to a bus that is not there any more goes back to the master
      if (t.out != null && !busIds.has(t.out)) { delete t.out; fixed.push('track output'); }
      if (t.sends != null) {
        if (typeof t.sends !== 'object' || Array.isArray(t.sends)) { delete t.sends; fixed.push('sends'); }
        else for (const k of Object.keys(t.sends)) { if (!busIds.has(k) || !(num(t.sends[k]) && t.sends[k] >= 0 && t.sends[k] <= 1)) { delete t.sends[k]; fixed.push('sends'); } }
      }
    }
    if (P.masterFx != null) {
      if (typeof P.masterFx !== 'object' || Array.isArray(P.masterFx)) { delete P.masterFx; fixed.push('master'); }
      else { if (P.masterFx.ceiling != null) fit(P.masterFx, 'ceiling', -6, -0.1, -1, 'master'); if (P.masterFx.glue != null) P.masterFx.glue = !!P.masterFx.glue; }
    }
    return [...new Set(fixed)];
  };

  // tiny event hub (the tutorials listen to what you do)
  const listeners = {};
  MV.on = (name, f) => { (listeners[name] = listeners[name] || []).push(f); return () => { listeners[name] = listeners[name].filter((x) => x !== f); }; };
  MV.emit = (name, data) => { for (const f of listeners[name] || []) { try { f(data); } catch (e) { console.warn(e); } } };
  // the sampler's step guide notes that a pad was played
  MV.on('note', (d) => { if (d && d.src === 'pad' && MV.S && !MV.S.smpTouched) { MV.S.smpTouched = true; if (MV.S.view === 'sampler' && MV.renderSampler) setTimeout(() => MV.renderSampler(), 0); } });

  let uid = 1;
  MV.uid = () => 'i' + Date.now().toString(36) + (uid++).toString(36);

  MV.defaultKit = () => {
    const base = 'sounds/Trummor/';
    return [
      ['Kick', 'kick', 1],
      ['Clap', 'clap', 0.7],
      ['Closed hat', 'hat_closed', 0.5],
      ['Open hat', 'hat_open', 0.45],
      ['Shaker', 'shaker', 0.35],
      ['Rim', 'perc_rim', 0.4],
      ['Tom', 'tom', 0.5],
    ].map(([name, file, vol]) => ({ id: MV.uid(), name, path: MV.builtinPath(base + file + '.wav'), vol }));
  };

  // Inbyggda ljud sparas som "builtin:Trummor/kick.wav" så projekt fungerar även om appen flyttas.
  // soundsRoot sätts av app.js när biblioteket laddats (absolut sökväg till sounds-mappen).
  MV.soundsRoot = '';
  MV.libRoot = '';
  MV.builtinPath = (rel) => 'builtin:' + rel.replace(/^sounds\//, '');
  MV.resolvePath = (p) => {
    if (typeof p !== 'string') return p;
    if (p.startsWith('builtin:')) return MV.soundsRoot + '/' + p.slice(8);
    const m = /^pack:([^/]+)\/(.+)$/.exec(p);
    if (m) return MV.libRoot + '/' + m[1] + '/files/' + m[2];
    return p;
  };
  MV.toStored = (abs) => {
    if (!MV.soundsRoot || typeof abs !== 'string') return abs;
    const norm = (s) => s.replace(/\\/g, '/').toLowerCase();
    const root = norm(MV.soundsRoot) + '/';
    if (norm(abs).startsWith(root)) return 'builtin:' + abs.replace(/\\/g, '/').slice(root.length);
    return abs;
  };

  MV.newTrack = (type, opts = {}) => {
    const t = {
      id: MV.uid(),
      type, // 'drums' | 'synth' | 'audio'
      name: opts.name || (type === 'drums' ? 'Drums' : type === 'synth' ? (opts.preset || 'Synth') : 'Audio'),
      color: opts.color || MV.COLORS[Math.floor(Math.random() * MV.COLORS.length)],
      vol: opts.vol != null ? opts.vol : 0.8,
      pan: 0,
      mute: false,
      solo: false,
      reverb: opts.reverb || 0,
      delay: opts.delay || 0,
      pump: opts.pump || 0,
      clips: [],
    };
    if (type === 'drums') t.kit = MV.defaultKit();
    if (type === 'synth') {
      t.preset = opts.preset || 'Pluck';
      t.synth = { ...MV.SYNTH_PRESETS[t.preset] };
    }
    if (type === 'sampler') {
      t.name = opts.name || 'Sampler';
      t.sampler = MV.newSampler(opts.sample || {});
    }
    return t;
  };

  // Sampler: ett ljud som delas upp i bitar (chop) eller spelas tonalt över tangenterna (keys),
  // eller ett instrument med flera samplingar (multi, t.ex. piano).
  MV.newSampler = (o = {}) => ({
    mode: o.mode || 'chop',
    path: o.path || null,
    name: o.name || '',
    inst: o.inst || null,
    slices: o.slices || [0],
    root: o.root || 60,
    pitch: 0,
    gain: 1,
    reverse: false,
    attack: 0.003,
    release: o.mode === 'multi' ? 0.35 : 0.06,
    gate: (o.mode || 'chop') !== 'chop',
    bpm: o.bpm || null,
    sens: 0.5,
  });
  MV.SLICE_BASE = 60; // första biten ligger på C4

  MV.newClip = (track, start, length, extra = {}) => {
    const c = { id: MV.uid(), start, length, offset: 0, name: extra.name || '' };
    if (track.type === 'drums') {
      c.pattern = extra.pattern || track.kit.map(() => new Array(SPB).fill(0));
      c.patLen = SPB;
    } else if (track.type === 'synth' || track.type === 'sampler') {
      c.notes = extra.notes || [];
      c.loopLen = extra.loopLen || Math.min(length, SPB * 4);
    } else {
      c.path = extra.path;
      c.name = extra.name || 'Audio';
      c.loop = !!extra.loop;
      c.stretch = !!extra.loop;
      c.keepPitch = true;
      c.origBpm = extra.origBpm || 124;
      c.gain = 1;
    }
    return c;
  };

  MV.newProject = () => ({
    version: 2,
    name: 'New song',
    bpm: 124,
    key: 'A minor',
    swing: 0,
    master: 0.85,
    loop: { on: false, start: 0, end: SPB * 8 },
    tracks: [],
  });

  // ---------- Demolåt ----------
  function pat(kitLen, rows) {
    const p = Array.from({ length: kitLen }, () => new Array(SPB).fill(0));
    rows.forEach(([row, steps]) => steps.forEach((s) => { p[row][s] = 1; }));
    return p;
  }

  MV.demoProject = () => {
    const P = MV.newProject();
    P.name = 'Midnight House';
    const b = (n) => n * SPB; // takter till steg

    const drums = MV.newTrack('drums', { name: 'Drums', color: '#f08a6c', vol: 0.85, reverb: 0.05 });
    const K = drums.kit.length;
    const all = [...Array(16).keys()];
    const intro = pat(K, [[0, [0, 4, 8, 12]], [2, [2, 6, 10, 14]], [4, all]]);
    const full = pat(K, [[0, [0, 4, 8, 12]], [1, [4, 12]], [3, [2, 6, 10, 14]], [2, [1, 5, 9, 13]], [4, all], [5, [3, 10]]]);
    const fill = pat(K, [[0, [0, 4, 8, 12]], [1, [4, 12, 14, 15]], [3, [2, 6, 10]], [4, all], [6, [9, 11, 13]]]);
    const brk = pat(K, [[2, [2, 6, 10, 14]], [4, all]]);
    const dc = (s, l, p, name) => drums.clips.push(MV.newClip(drums, s, l, { pattern: p.map((r) => r.slice()), name }));
    dc(b(0), b(8), intro, 'Intro');
    dc(b(8), b(7), full, 'Groove');
    dc(b(15), b(1), fill, 'Fill');
    dc(b(16), b(8), full, 'Groove');
    dc(b(24), b(8), brk, 'Breakdown');
    dc(b(32), b(15), full, 'Groove');
    dc(b(47), b(1), fill, 'Fill');
    dc(b(48), b(8), intro, 'Outro');

    const chords = [
      [57, 60, 64, 67, 71], // Am9
      [53, 57, 60, 64, 67], // Fmaj9
      [50, 53, 57, 60, 64], // Dm9
      [52, 55, 59, 62, 64], // Em7(add11)
    ];
    const roots = [33, 29, 26, 28];

    const bass = MV.newTrack('synth', { name: 'Bass', preset: 'Deep Bass', color: '#9b8cf0', vol: 0.8, pump: 0.6 });
    const bn = [];
    for (let bar = 0; bar < 8; bar++) {
      const r = roots[Math.floor(bar / 2)] + 12;
      [2, 6, 10].forEach((s) => bn.push({ p: r, s: bar * SPB + s, l: 2, v: 0.9 }));
      bn.push({ p: bar % 2 ? r + 12 : r + 7, s: bar * SPB + 14, l: 2, v: 0.85 });
    }
    [[8, 16], [32, 16]].forEach(([s, l]) => bass.clips.push(MV.newClip(bass, b(s), b(l), { notes: bn.map((n) => ({ ...n })), loopLen: b(8), name: 'Bassline' })));

    const stab = MV.newTrack('synth', { name: 'Chords', preset: 'Stab', color: '#e9a25f', vol: 0.55, pump: 0.7, reverb: 0.2, delay: 0.18 });
    const sn = [];
    for (let bar = 0; bar < 8; bar++) {
      const ch = chords[Math.floor(bar / 2)];
      [0, 3, 6, 10].forEach((s) => ch.forEach((p) => sn.push({ p, s: bar * SPB + s, l: 2, v: 0.8 })));
    }
    [[8, 16], [32, 16]].forEach(([s, l]) => stab.clips.push(MV.newClip(stab, b(s), b(l), { notes: sn.map((n) => ({ ...n })), loopLen: b(8), name: 'Chords' })));

    const pad = MV.newTrack('synth', { name: 'Pad', preset: 'Warm Pad', color: '#b48cf0', vol: 0.45, pump: 0.5, reverb: 0.45 });
    const pn = [];
    for (let i = 0; i < 4; i++) chords[i].slice(0, 4).forEach((p) => pn.push({ p, s: i * 32, l: 32, v: 0.7 }));
    [[0, 8], [24, 8], [48, 8]].forEach(([s, l]) => pad.clips.push(MV.newClip(pad, b(s), b(l), { notes: pn.map((n) => ({ ...n })), loopLen: b(8), name: 'Pad' })));

    const lead = MV.newTrack('synth', { name: 'Lead', preset: 'Pluck', color: '#6cc59a', vol: 0.5, reverb: 0.3, delay: 0.35 });
    const mel = [
      [76, 0, 2], [72, 3, 2], [69, 6, 2], [72, 10, 2], [76, 12, 3],
      [74, 16, 2], [72, 19, 2], [69, 22, 4], [67, 28, 2],
      [72, 32, 2], [69, 35, 2], [65, 38, 2], [69, 42, 2], [72, 44, 3],
      [74, 48, 2], [72, 51, 2], [74, 54, 2], [76, 57, 5],
      [76, 64, 2], [72, 67, 2], [69, 70, 2], [72, 74, 2], [76, 76, 3],
      [79, 80, 2], [76, 83, 2], [74, 86, 4], [72, 92, 2],
      [71, 96, 2], [67, 99, 2], [64, 102, 2], [67, 106, 2], [71, 108, 3],
      [72, 112, 2], [71, 115, 2], [67, 118, 2], [69, 121, 6],
    ].map(([p, s, l]) => ({ p, s, l, v: 0.85 }));
    [[16, 8], [32, 16]].forEach(([s, l]) => lead.clips.push(MV.newClip(lead, b(s), b(l), { notes: mel.map((n) => ({ ...n })), loopLen: b(8), name: 'Melody' })));
    // Melodin svävar fritt i breakdown, med bara pad under
    lead.clips.push(MV.newClip(lead, b(28), b(4), { notes: mel.filter((n) => n.s < 64).map((n) => ({ ...n })), loopLen: b(4), name: 'Teaser' }));

    P.tracks = [drums, bass, stab, pad, lead];
    P.loop = { on: false, start: b(8), end: b(16) };
    return P;
  };

  MV.songEnd = (P) => {
    let end = 0;
    for (const t of P.tracks) for (const c of t.clips) end = Math.max(end, c.start + c.length);
    return end;
  };

  MV.fmtPos = (step) => {
    const s = Math.max(0, Math.floor(step));
    return `${Math.floor(s / SPB) + 1}.${Math.floor((s % SPB) / 4) + 1}.${(s % 4) + 1}`;
  };

  MV.noteName = (m) => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][m % 12] + (Math.floor(m / 12) - 1);
  MV.mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // ---------- Ångra ----------
  MV.History = class {
    constructor() { this.undo = []; this.redo = []; }
    push(snapshot) {
      this.undo.push(snapshot);
      if (this.undo.length > 120) this.undo.shift();
      this.redo = [];
    }
    canUndo() { return this.undo.length > 0; }
    canRedo() { return this.redo.length > 0; }
  };
})(window.MV);
