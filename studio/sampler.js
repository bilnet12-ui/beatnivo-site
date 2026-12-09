'use strict';
// Sampler: en egen arbetsyta (Song | Sampler) i tre enkla steg:
//   1. Hämta ett ljud (bibliotek, fil, mikrofon, resampla låten eller skip-back)
//   2. Klipp upp det (Auto, Best 16, taktslag, lika delar eller tappa in bitar live)
//   3. Spela bitarna på 16 pads (1–4, Q–R, A–F, Z–V) och gör mönster av dem.
// Varje pad har egen volym, panorering, tonhöjd, filter, envelope, längd, uppspelningsläge och chokegrupp.
// Ljudet spelas av samplermotorn på ljudtråden (sampler-worklet.js).

(function (MV) {
  const S = MV.S;
  const SPB = MV.SPB;
  const $ = (s, r = document) => r.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const r4 = (v) => Math.round(v * 10000) / 10000;
  const pretty = (s) => MV.prettyName(s);
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function btn(label, cls, icon, title) {
    const b = el('button', 'btn' + (cls ? ' ' + cls : ''));
    if (icon) b.insertAdjacentHTML('beforeend', MV.icon(icon, 16));
    if (label) b.append(el('span', null, label));
    if (title) b.title = title;
    return b;
  }
  const NOTE = (m) => MV.noteName(m);
  const PAD_KEYS = ['1', '2', '3', '4', 'q', 'w', 'e', 'r', 'a', 's', 'd', 'f', 'z', 'x', 'c', 'v'];
  const PIANO_KEYS = { a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14, p: 15 };
  const PAD_COLORS = ['#f08a6c', '#e9a25f', '#d6c35a', '#6cc59a', '#5fb8e9', '#9b8cf0', '#b48cf0', '#ee7fa6'];
  const MAX_SLICES = 32;
  const MODES = [['oneshot', 'One-shot', 'Plays the whole slice, even if you let go'], ['hold', 'Hold', 'Plays while you hold the pad'], ['loop', 'Loop', 'Loops the slice while you hold the pad'], ['thru', 'Thru', 'Keeps playing through the rest of the sound']];
  const REPEAT_RATES = [['1/4', 1], ['1/8', 0.5], ['1/8T', 1 / 3], ['1/16', 0.25], ['1/16T', 1 / 6], ['1/32', 0.125]];

  S.view = 'song';
  S.smpPad = 0;
  S.smpBank = 0;
  S.smpTab = 'pad';
  S.smpRepeat = { on: false, rate: '1/16' };

  const padColor = (s, i) => {
    const pd = s && s.pads && s.pads[i];
    return PAD_COLORS[(pd && pd.color != null ? pd.color : i) % PAD_COLORS.length];
  };

  // ---------- Vilken sampler visas ----------
  const isChopSampler = (t) => t && t.type === 'sampler' && t.sampler && t.sampler.mode !== 'multi';
  function samplerTrack() {
    const pick = [S.trackId, S.edit && S.edit.trackId, S.smpTrackId].map((id) => id && MV.findTrack(id));
    for (const t of pick) if (isChopSampler(t)) return t;
    return (S.P.tracks || []).find(isChopSampler) || null;
  }
  MV.samplerTrack = samplerTrack;

  function useTrack(t) {
    if (!t) return;
    S.trackId = t.id;
    S.smpTrackId = t.id;
  }

  MV.newSamplerTrack = (opts = {}) => {
    const n = (S.P.tracks || []).filter(isChopSampler).length;
    const t = MV.addTrack('sampler', { name: opts.name || (n ? 'Sampler ' + (n + 1) : 'Sampler'), color: '#ee7fa6', silent: true });
    useTrack(t);
    S.smpPad = 0;
    S.smpBank = 0;
    MV.setView('sampler');
    return t;
  };

  // ---------- Byt arbetsyta ----------
  // The sampler shows in the panel below the timeline ('sampler'); 'song' shows the editor or mixer there
  MV.setView = (v) => {
    const was = S.view;
    S.view = v === 'sampler' ? 'sampler' : 'song';
    if (S.view === 'sampler') {
      if (MV.layout && !MV.layout.bottomOpen) { MV.layout.bottomOpen = true; MV.layout.autoFolded = false; }
      const t = samplerTrack();
      if (t) useTrack(t);
    } else {
      stopTap();
      setReport(null);
      view = null;
      if (S.btab !== 'mixer') S.btab = 'editor';
    }
    if (MV.syncBottom) MV.syncBottom();
    if (MV.applyLayout) MV.applyLayout();
    if (S.view === 'sampler') MV.renderSampler();
    else if (S.btab === 'mixer') MV.renderMixer();
    else MV.renderEditor();
    if (was !== S.view) { MV.renderTimeline(); MV.drawOverview(); }
    if (MV.renderInspector) MV.renderInspector();
    if (MV.fitBars) MV.fitBars();
  };

  // ---------- Klippa upp ----------
  const snapAll = (buf, list) => list.map((v, i) => (i === 0 ? 0 : r4(MV.analysis.snapZero(buf, v))));
  function autoSlices(buf, sens) {
    let sl = MV.analysis.findSlices(buf, sens == null ? 0.5 : sens, MAX_SLICES);
    if (sl.length < 2) sl = MV.analysis.equalSlices(buf.duration, buf.duration > 2 ? 8 : 4);
    return sl.map(r4);
  }
  // "Best 16": de 16 tydligaste slagen, med lite luft mellan (som Serato Find Samples)
  function bestSlices(buf, n = 16) {
    let sl = MV.analysis.findSlices(buf, 1, n, buf.duration > 6 ? 0.18 : 0.1);
    if (sl.length < 4) sl = MV.analysis.findSlices(buf, 1, n, 0.05);
    if (sl.length < 2) sl = MV.analysis.equalSlices(buf.duration, Math.min(n, 8));
    return sl.map(r4);
  }
  function beatSlices(buf, bpm, beats = 1) {
    const len = (60 / bpm) * beats;
    const n = clamp(Math.round(buf.duration / len), 1, MAX_SLICES);
    return snapAll(buf, Array.from({ length: n }, (_, i) => i * len).filter((v) => v < buf.duration - 0.02));
  }
  function equalSlices(buf, n) {
    return snapAll(buf, MV.analysis.equalSlices(buf.duration, n));
  }

  // the Basic steps strip follows what you do
  function refreshSteps() { if (S.view === 'sampler' && !S.smpAdv && MV.renderSampler) setTimeout(() => MV.renderSampler(), 0); }

  // ---------- Chop modes ----------
  const CHOP_MODES = [
    ['smart', 'Smart', 'Even slices across the whole sound, each moved onto the nearest hit. The best start for songs and loops.'],
    ['transient', 'Transient', 'A slice at every clear hit (drums, plucks, stabs). Fewer / More sets how many.'],
    ['beat', 'Beat', 'A slice per half beat, beat, 2 beats or bar. Uses the tempo.'],
    ['vocal', 'Vocal', 'A slice per word or phrase. The silence after each one is not played.'],
    ['equal', 'Equal', 'Cut into equal parts.'],
    ['manual', 'Manual', 'Place the slices yourself: tap along, double-click to add, right-click to remove.'],
  ];
  const smartCount = (buf) => (buf.duration <= 3 ? 8 : 16);
  function chopSlices(s, buf, mode) {
    const A = MV.analysis;
    if (mode === 'transient') return { slices: A.transientSlices(buf, s.sens == null ? 0.5 : s.sens, MAX_SLICES) };
    if (mode === 'equal') return { slices: equalSlices(buf, s.chopN || 16) };
    if (mode === 'beat') {
      let bpm = s.bpm;
      if (!bpm) { const d = A.detectBpm(buf); if (d && d.confidence >= 0.3) bpm = d.bpm; }
      if (!bpm) return null;
      // a long sound gets longer slices, so the whole sound fits on 32 pads
      let beats = s.chopBeats || 1;
      while (buf.duration / ((60 / bpm) * beats) > MAX_SLICES + 0.5 && beats < 64) beats *= 2;
      return { slices: beatSlices(buf, bpm, beats), bpm, beats };
    }
    if (mode === 'vocal') {
      const r = A.vocalSlices(buf, s.vocalMode || 'phrases', MAX_SLICES);
      const pads = {};
      r.slices.forEach((st, i) => {
        const next = i + 1 < r.slices.length ? r.slices[i + 1] : buf.duration;
        const len = (Math.min(next, r.ends[i]) - st) / Math.max(0.001, next - st);
        if (len < 0.98) pads[i] = { len: Math.max(0.05, r4(len)) };
      });
      return { slices: r.slices, pads };
    }
    return { slices: A.smartSlices(buf, s.chopN && s.chopMode === 'smart' ? s.chopN : smartCount(buf), s.bpm) };
  }
  // Chops the sound with a mode (and its current settings) as one undo step
  function applyChop(t, mode) {
    S.smpChopped = true;
    const s = t.sampler;
    const buf = MV.getBuffer(s.path);
    if (!buf) return;
    stopTap();
    if (mode === 'manual') { MV.change(() => { s.chopMode = 'manual'; }); return; }
    const r = chopSlices({ ...s, chopMode: mode }, buf, mode);
    if (!r) { MV.toast('Could not find the tempo of this sound. Type it in the BPM box, or try Smart or Equal.', 4500); return; }
    MV.change(() => {
      s.chopMode = mode;
      if (r.bpm && !s.bpm) s.bpm = r.bpm;
      s.slices = r.slices.map(r4);
      s.pads = r.pads || {};
    });
    S.smpPad = 0;
    S.smpBank = 0;
    const every = r.beats && r.beats !== (s.chopBeats || 1) ? (r.beats >= 4 ? `every ${r.beats / 4} bar${r.beats > 4 ? 's' : ''}` : `every ${r.beats} beats`) + ' (the sound is long)' : '';
    MV.toast(`${s.slices.length} slices${every ? ', ' + every : ''}`);
  }

  function rootFromKey(key) {
    const m = /^([A-G]#?)/.exec(key || '');
    if (!m) return 60;
    return 60 + MV.analysis.NAMES.indexOf(m[1]);
  }

  // Laddar ett ljud i en sampler, hittar tempo och tonart och klipper upp det direkt
  MV.loadIntoSampler = async (t, item, how) => {
    S.smpTouched = false; S.smpChopped = false; S.smpSelected = false; S.smpSentFor = null;
    if (item && item.path && MV.noteRecent) MV.noteRecent(item.path);
    if (!t || t.type !== 'sampler') return;
    const s = t.sampler;
    let buf;
    try {
      buf = await MV.loadBuffer(item.path);
    } catch (e) {
      MV.toast('Could not load the sound into the sampler');
      return;
    }
    // the tempo: from the name, pack or file first, otherwise by listening (only used when it is sure)
    let bpm = null, unsure = false;
    const tp = buf.duration > 1.5 || item.bpm || MV.analysis.parseName(item.name).bpm ? await MV.analysis.tempoFor(item, buf) : null;
    if (tp && tp.confidence >= 0.3) {
      bpm = Math.round(tp.bpm * 10) / 10;
      unsure = tp.source === 'analysis' && tp.confidence < 0.5;
    }
    let key = item.key || MV.analysis.parseName(item.name).key || null;
    // trummor har ingen tonart
    const drumLike = item.cat === 'Drums' || /drum|break|beat|perc|kick|snare|hat|clap|cymbal|\btom\b|shaker|groove|top loop/i.test(item.name || '');
    if (drumLike && !item.key) key = null;
    else if (!key && buf.duration > 1.2) {
      try { const k = MV.analysis.detectKey(buf); if (k && k.confidence > 0.05) key = k.name; } catch (e) { /* ok */ }
    }
    const isLoop = item.type === 'loop' || (bpm && buf.duration > 1.5);
    MV.change(() => {
      if (s.mode === 'multi') s.mode = 'chop';
      if (s.mode === 'chop') s.gate = false;
      s.inst = null;
      s.path = item.path;
      s.stems = null;
      s.name = item.name;
      s.bpm = bpm;
      s.key = key;
      s.pads = {};
      s.reverse = false;
      s.pitch = 0;
      // loopar följer låtens tempo direkt (med samma tonhöjd), om tempot inte skiljer för mycket
      s.sync = isLoop && bpm && !unsure && Math.abs(S.P.bpm / bpm - 1) < 0.35 ? 'stretch' : 'off';
      if (s.snapZero == null) s.snapZero = true;
      s.chopMode = how === 'beats' && bpm ? 'beat' : 'smart';
      s.slices = how === 'beats' && bpm ? beatSlices(buf, bpm) : how === 'whole' ? [0] : MV.analysis.smartSlices(buf, smartCount(buf), bpm).map(r4);
      s.root = rootFromKey(key);
      if (!t.name || /^Sampler( \d+)?$/.test(t.name)) t.name = pretty(item.name).slice(0, 24);
    }, false);
    useTrack(t);
    S.smpPad = 0;
    S.smpBank = 0;
    MV.pinBuffer(item.path);
    if (MV.stems) MV.stems.attachExisting(t, item.path);
    if (S.player.G) S.player.G.sync();
    MV.prepareStretches(S.P);
    if (S.view !== 'sampler') MV.setView('sampler');
    else MV.renderAll();
    const bits = [`${s.slices.length} slices`];
    if (s.sync === 'stretch') bits.push(`synced to ${Math.round(S.P.bpm)} BPM`);
    else if (unsure) bits.push(`tempo maybe ${bpm} BPM (not sure: check it, then press Sync)`);
    MV.toast(`${pretty(item.name)}: ${bits.join(', ')}`);
  };

  MV.openInSampler = async (item) => {
    const t = MV.newSamplerTrack({ name: pretty(item.name).slice(0, 24) });
    await MV.loadIntoSampler(t, item);
  };

  const ensureTrack = () => samplerTrack() || MV.newSamplerTrack();

  async function saveBuffer(buf, name, bits) {
    const p = await window.api.saveRecording(new Uint8Array(MV.encodeWav(buf, { bits: bits || 16 })), name);
    MV.setLibrary(await window.api.getLibrary());
    return p;
  }
  function cut(buf, from, to) {
    const sr = buf.sampleRate;
    const a = Math.max(0, Math.round(from * sr));
    const len = Math.max(1, Math.min(buf.length - a, Math.round((to - from) * sr)));
    const out = new AudioBuffer({ length: len, numberOfChannels: buf.numberOfChannels, sampleRate: sr });
    for (let c = 0; c < buf.numberOfChannels; c++) out.copyToChannel(buf.getChannelData(c).subarray(a, a + len), c);
    return out;
  }
  function stamp() {
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}.${p2(d.getMinutes())}.${p2(d.getSeconds())}`;
  }
  // tystnad bort och lagom nivå: används efter inspelningar
  function tidy(buf) {
    const b = MV.analysis.silenceBounds(buf, -50);
    let out = b.from > 0.01 || b.to < buf.duration - 0.05 ? cut(buf, b.from, b.to) : buf;
    const pk = MV.analysis.peakLevel(out);
    if (pk > 0.0005 && pk < 0.7) {
      const g = 0.89 / pk;
      for (let c = 0; c < out.numberOfChannels; c++) { const d = out.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= g; }
    }
    return out;
  }

  async function browse(t) {
    const r = await window.api.importDialog();
    if (!r || !r.imported.length) return;
    MV.setLibrary(r.library);
    const p = r.imported[0];
    await MV.loadIntoSampler(t || ensureTrack(), { path: p, name: p.split(/[\\/]/).pop().replace(/\.[^.]+$/, ''), type: 'oneshot' });
  }

  // ---------- Spela in från mikrofonen ----------
  let rec = null;
  // 1.16 leaving the studio: held pads let go, note repeat stops, a microphone recording is
  // finished and kept (as if Stop was pressed), a pad preview stops
  MV.samplerStopAll = () => {
    for (const i of [...padHeld.keys()]) padUp(i);
    for (const [i, r] of [...repeaters]) { clearInterval(r.timer); repeaters.delete(i); }
    if (rec) { try { rec.stop(); } catch (e) { /* ok */ } }
    if (S.player.preview && S.player.preview.__smpPreview) S.player.stopPreview();
  };
  async function toggleRecord(t) {
    if (rec) {
      rec.stop();
      return;
    }
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      MV.toast('The microphone could not start. Check that apps may use the microphone in Windows Settings (Privacy > Microphone).', 6000);
      return;
    }
    // the samples are taken straight from the audio thread: no compression on the way
    const ctx = MV.audioCtx();
    const ok = await MV.initWorklet(ctx);
    if (ctx.state === 'suspended') { try { await ctx.resume(); } catch (e) { /* ok */ } }
    if (!ok || !ctx.__mvWorklet) {
      stream.getTracks().forEach((tr) => tr.stop());
      MV.toast('Recording is not available: the audio engine could not start.', 5000);
      return;
    }
    const srcNode = ctx.createMediaStreamSource(stream);
    const cap = new AudioWorkletNode(ctx, 'mv-capture', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, channelCountMode: 'explicit' });
    const sink = ctx.createGain();
    sink.gain.value = 0;
    srcNode.connect(cap);
    cap.connect(sink);
    sink.connect(ctx.destination);
    const parts = [[], []];
    let frames = 0;
    const finish = async () => {
      try { srcNode.disconnect(); cap.disconnect(); sink.disconnect(); } catch (e) { /* ok */ }
      stream.getTracks().forEach((tr) => tr.stop());
      clearInterval(rec && rec.timer);
      rec = null;
      MV.renderSampler();
      try {
        if (!frames) throw new Error('nothing recorded');
        const raw = new AudioBuffer({ length: frames, numberOfChannels: 2, sampleRate: ctx.sampleRate });
        for (let c = 0; c < 2; c++) {
          const d = raw.getChannelData(c);
          let o = 0;
          for (const part of parts[c]) { d.set(part, o); o += part.length; }
        }
        const buf = tidy(raw);
        const name = 'Recording ' + stamp();
        const p = await saveBuffer(buf, name, 24);
        await MV.loadIntoSampler(t, { path: p, name, type: 'oneshot' });
      } catch (e) {
        console.error(e);
        MV.toast('The recording could not be saved');
      }
    };
    cap.port.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'data') { parts[0].push(m.ch[0]); parts[1].push(m.ch[1]); frames += m.ch[0].length; }
      else if (m.type === 'done') finish();
    };
    cap.port.postMessage({ type: 'start' });
    rec = { stop: () => cap.port.postMessage({ type: 'stop' }), t0: performance.now() };
    rec.timer = setInterval(() => {
      const b = document.querySelector('#smpRec span:last-child');
      if (b && rec) b.textContent = 'Stop ' + ((performance.now() - rec.t0) / 1000).toFixed(1) + ' s';
    }, 100);
    MV.renderSampler();
  }

  // ---------- Skip-back: sampla det du precis hörde ----------
  async function skipBack(t, seconds) {
    S.player.ensure(S.P);
    const wasPlaying = S.player.playing;
    const raw = await S.player.grab(seconds);
    if (!raw || MV.analysis.peakLevel(raw) < 0.001) {
      MV.toast('Nothing to grab yet. Play your song, the pads or a sound first, then press Grab.', 5000);
      return;
    }
    const buf = tidy(raw);
    const name = `Skip-back ${stamp()}`;
    const p = await saveBuffer(buf, name);
    await MV.loadIntoSampler(t || ensureTrack(), { path: p, name, type: wasPlaying ? 'loop' : 'oneshot', bpm: wasPlaying ? S.P.bpm : null });
  }

  // ---------- Resampla: spela in en bit av låten till samplern ----------
  async function resample(t) {
    if (!MV.songEnd(S.P)) { MV.toast('The song is empty. Make something in Song view first.'); return; }
    const P = S.P;
    let from, to;
    if (P.loop && P.loop.on && P.loop.end > P.loop.start) { from = P.loop.start; to = P.loop.end; }
    else {
      from = Math.floor(S.player.currentStep() / SPB) * SPB;
      if (from >= MV.songEnd(P)) from = 0;
      to = from + SPB * 4;
    }
    // samplerns eget spår ska inte vara med (annars samplar man sig själv)
    const copy = JSON.parse(JSON.stringify(P));
    for (const tr of copy.tracks) if (tr.id === t.id) tr.mute = true;
    if (S.player.playing) MV.togglePlay();
    const busy = $('#busy');
    busy.hidden = false;
    $('#busyText').textContent = `Resampling bars ${from / SPB + 1}–${to / SPB}…`;
    $('#busyBar').style.width = '5%';
    try {
      await MV.preloadProject(copy);
      // en takt före räknas med så att toner och reverb som redan klingar kommer med
      const pre = Math.min(from, SPB);
      const full = await MV.renderSong(copy, (p) => { $('#busyBar').style.width = Math.round(p * 100) + '%'; }, { from: from - pre, to, tail: 0.02 });
      await MV.preloadProject(S.P);
      const stepDur = 60 / P.bpm / 4;
      const out = cut(full, 0.05 + pre * stepDur, 0.05 + (pre + to - from) * stepDur);
      if (MV.analysis.peakLevel(out) < 0.001) throw new Error('That part of the song is silent');
      const name = `Resample ${pretty(P.name || 'song')} bar ${from / SPB + 1} ${Math.round(P.bpm)}bpm`;
      const p = await saveBuffer(out, name);
      busy.hidden = true;
      await MV.loadIntoSampler(t, { path: p, name, type: 'loop', bpm: P.bpm }, 'beats');
    } catch (e) {
      console.error(e);
      MV.toast('Resampling failed: ' + e.message, 5000);
    } finally {
      busy.hidden = true;
    }
  }

  // ---------- Redigera ljudet (gör en ny fil, originalet lämnas orört) ----------
  async function editSound(t, op) {
    const s = t.sampler;
    const base = MV.getBuffer(s.path);
    if (!base) return;
    let out = base, shift = 0, label = '';
    if (op === 'trim') {
      const b = MV.analysis.silenceBounds(base, -50);
      if (b.from < 0.005 && b.to > base.duration - 0.01) { MV.toast('There is no silence to trim'); return; }
      out = cut(base, b.from, b.to);
      shift = b.from;
      label = 'trimmed';
    } else if (op === 'normalize') {
      const pk = MV.analysis.peakLevel(base);
      if (pk < 0.0005) return;
      out = cut(base, 0, base.duration);
      const g = 0.95 / pk;
      for (let c = 0; c < out.numberOfChannels; c++) { const d = out.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= g; }
      label = 'normalized';
    } else if (op === 'fade') {
      out = cut(base, 0, base.duration);
      const n = Math.min(out.length >> 2, Math.round(out.sampleRate * 0.02));
      for (let c = 0; c < out.numberOfChannels; c++) {
        const d = out.getChannelData(c);
        for (let i = 0; i < n; i++) { const g = i / n; d[i] *= g; d[d.length - 1 - i] *= g; }
      }
      label = 'faded';
    } else if (op === 'crop') {
      const sl = s.slices || [0];
      const i = S.smpPad;
      const a = sl[i], b = i + 1 < sl.length ? sl[i + 1] : base.duration;
      out = cut(base, a, b);
      shift = a;
      label = 'pad ' + (i + 1);
    }
    const name = `${pretty(s.name || t.name)} (${label})`;
    const p = await saveBuffer(out, name);
    await MV.loadBuffer(p);
    MV.change(() => {
      s.path = p;
      s.stems = null;
      s.name = name;
      if (op === 'crop') { s.slices = [0]; s.pads = {}; }
      else if (shift) {
        const kept = [];
        const newPads = {};
        (s.slices || [0]).forEach((v, i) => {
          const nv = r4(v - shift);
          if (nv < -0.001 || nv >= out.duration - 0.01) return;
          if (s.pads && s.pads[i]) newPads[kept.length] = s.pads[i];
          kept.push(Math.max(0, nv));
        });
        kept[0] = 0;
        s.slices = [...new Set(kept)];
        s.pads = newPads;
      }
    });
    MV.pinBuffer(p);
    MV.toast(`Made a ${label} copy: "${name}" (in My sounds)`);
  }

  // ---------- Spara en bit som eget ljud ----------
  async function saveSlice(t, i) {
    const s = t.sampler;
    const base = MV.getBuffer(s.path);
    if (!base) return;
    const sl = s.slices || [0];
    const pd = (s.pads && s.pads[i]) || {};
    const a0 = sl[i];
    let b0 = i + 1 < sl.length ? sl[i + 1] : base.duration;
    if (pd.len != null && pd.len < 1) b0 = a0 + (b0 - a0) * pd.len;
    const out = cut(base, a0, b0);
    const rev = !!s.reverse !== !!pd.rev;
    const sr = out.sampleRate;
    for (let c = 0; c < out.numberOfChannels; c++) {
      const d = out.getChannelData(c);
      if (rev) d.reverse();
      const g = pd.gain == null ? 1 : pd.gain;
      const fadeN = Math.min(d.length >> 1, Math.round(sr * 0.004));
      for (let k = 0; k < d.length; k++) d[k] *= g;
      for (let k = 0; k < fadeN; k++) { d[d.length - 1 - k] *= k / fadeN; d[k] *= k / fadeN; }
    }
    const name = `${pretty(s.name || t.name)} slice ${i + 1}`;
    await saveBuffer(out, name);
    MV.toast(`Saved "${name}" to My sounds`);
  }

  // ---------- Mönster av bitarna ----------
  // Var bitarna hamnar i låten, i steg (16 per takt)
  function slicePositions(t) {
    const s = t.sampler;
    const buf = MV.getBuffer(s.path);
    if (!buf) return null;
    const synced = s.sync && s.sync !== 'off' && s.bpm;
    const sps = ((synced ? s.bpm : S.P.bpm) / 60) * 4; // steg per sekund i ljudet
    const total = Math.max(SPB, Math.ceil((buf.duration * sps) / SPB) * SPB);
    const sl = s.slices || [0];
    const notes = [];
    sl.forEach((st, i) => {
      const en = i + 1 < sl.length ? sl[i + 1] : buf.duration;
      const s0 = clamp(Math.round(st * sps * 4) / 4, 0, total - 0.25);
      if (notes.some((n) => Math.abs(n.s - s0) < 0.01)) return;
      notes.push({ p: MV.SLICE_BASE + i, s: s0, l: Math.max(0.25, Math.min(total - s0, Math.round((en - st) * sps * 4) / 4)), v: 0.85 });
    });
    return { notes, total };
  }
  const VARIANTS = [
    ['order', 'In order', 'The slices in their original order'],
    ['reverse', 'Reversed order', 'Same rhythm, slices played backwards in order'],
    ['shuffle', 'Shuffled', 'Same rhythm, slices in a random order'],
    ['stutter', 'Stutter', 'Every slice is played twice, quickly'],
    ['half', 'Half-time', 'Twice as slow, for a heavier groove'],
  ];
  // the sound now in the sampler has been sent to the song (Basic step 4 is done)
  const markSent = (t) => { if (t && t.sampler) { S.smpSentFor = t.sampler.path || true; refreshSteps(); } };
  function makePattern(t, variant = 'order') {
    const base = slicePositions(t);
    if (!base) return;
    markSent(t);
    MV.emit('pattern', t);
    let { notes, total } = base;
    const n = (t.sampler.slices || [0]).length;
    if (variant === 'reverse') notes = notes.map((x) => ({ ...x, p: MV.SLICE_BASE + (n - 1 - (x.p - MV.SLICE_BASE)) }));
    if (variant === 'shuffle') {
      const order = [...Array(n).keys()];
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      notes = notes.map((x) => ({ ...x, p: MV.SLICE_BASE + order[x.p - MV.SLICE_BASE] }));
    }
    if (variant === 'stutter') {
      notes = notes.flatMap((x) => {
        const h = Math.max(0.25, Math.round(x.l * 2) / 4);
        return [{ ...x, l: h }, { ...x, s: x.s + h, l: Math.max(0.25, x.l - h), v: 0.7 }];
      }).filter((x) => x.s < total);
    }
    if (variant === 'half') {
      notes = notes.map((x) => ({ ...x, s: x.s * 2, l: x.l * 2 }));
      total *= 2;
    }
    const start = Math.floor(S.player.currentStep() / SPB) * SPB;
    const label = VARIANTS.find((v) => v[0] === variant)[1];
    MV.change(() => {
      const c = MV.newClip(t, start, total, { notes, loopLen: total, name: variant === 'order' ? 'Chop pattern' : 'Chops: ' + label.toLowerCase() });
      t.clips.push(c);
      S.edit = { trackId: t.id, clipId: c.id };
      S.sel = new Set([c.id]);
    });
    MV.setView('song');
    MV.setBtab('editor');
    MV.toast(`Pattern added at bar ${start / SPB + 1}. Move the slices around in the piano roll to make something new.`, 4500);
  }

  function makeEmptyClip(t, melodic) {
    markSent(t);
    const start = Math.floor(S.player.currentStep() / SPB) * SPB;
    MV.change(() => {
      const c = MV.newClip(t, start, SPB * 4, { loopLen: SPB * 4, name: melodic ? 'Melody' : 'Pads' });
      t.clips.push(c);
      S.edit = { trackId: t.id, clipId: c.id };
      S.sel = new Set([c.id]);
    });
    MV.setView('song');
    MV.setBtab('editor');
  }

  // ---------- Spela pads (med note repeat) ----------
  const padHeld = new Map();
  const repeaters = new Map();
  function padDown(t, i, vel = 0.85) {
    const s = t.sampler;
    if (!s.path || i >= (s.slices || []).length) return;
    useTrack(t);
    if (padHeld.has(i)) padUp(i);
    if (S.smpRepeat.on) startRepeat(t, i, vel);
    else MV.live.noteOn(MV.SLICE_BASE + i, vel, 'pad');
    padHeld.set(i, true);
    lightPad(i);
    if (S.smpPad !== i) { S.smpPad = i; renderEdit(t); markSelected(); draw(); }
  }
  function padUp(i) {
    if (!padHeld.has(i)) return;
    padHeld.delete(i);
    const r = repeaters.get(i);
    if (r) { clearInterval(r.timer); repeaters.delete(i); return; }
    MV.live.noteOff(MV.SLICE_BASE + i, 'pad');
  }
  // Note repeat: håll en pad så spelas den om och om igen i takt (som på en MPC)
  function startRepeat(t, i, vel) {
    const G = S.player.ensure(S.P);
    G.sync();
    const ctx = G.ctx;
    const beat = 60 / S.P.bpm;
    const rate = (REPEAT_RATES.find((r) => r[0] === S.smpRepeat.rate) || REPEAT_RATES[3])[1];
    const interval = beat * rate;
    const stepDur = beat / 4;
    const hit = (at) => {
      G.playSampler(t, MV.SLICE_BASE + i, vel, at, interval * 0.85, G.track(t).input);
      if (MV.live.isRecording() && S.player.playing) {
        const step = S.player.currentStep() + (at - ctx.currentTime) / stepDur;
        MV.live.recordNote(t, MV.SLICE_BASE + i, vel, step, step + Math.max(0.25, (interval * 0.85) / stepDur));
      }
    };
    const now = ctx.currentTime + 0.005;
    hit(now);
    let next = now + interval;
    if (S.player.playing) {
      // följande slag hamnar på rutnätet
      const step = S.player.currentStep();
      const grid = interval / stepDur;
      const nextGrid = Math.ceil((step + 0.3) / grid) * grid;
      next = ctx.currentTime + (nextGrid - step) * stepDur;
    }
    const r = { next };
    r.timer = setInterval(() => {
      while (r.next < ctx.currentTime + 0.12) {
        hit(r.next);
        const k = r.next;
        r.next += interval;
        setTimeout(() => lightPad(i), Math.max(0, (k - ctx.currentTime) * 1000));
      }
    }, 20);
    repeaters.set(i, r);
  }
  function lightPad(i) {
    flash.set(i, performance.now() + 170);
    const pad = document.querySelector(`#samplerView .pad[data-i="${i}"]`);
    if (pad) { pad.classList.add('hit'); setTimeout(() => pad.classList.remove('hit'), 150); }
    draw();
    setTimeout(draw, 180);
  }
  function markSelected() {
    document.querySelectorAll('#samplerView .pad').forEach((p) => p.classList.toggle('sel', Number(p.dataset.i) === S.smpPad));
  }

  // ---------- Tappa in bitar medan ljudet spelas ----------
  let tap = null;
  function startTap(t) {
    stopTap();
    const G = S.player.ensure(S.P);
    G.sync();
    const ctx = G.ctx;
    const buf = MV.getBuffer(t.sampler.path);
    if (!buf) return;
    const when = ctx.currentTime + 0.03;
    const h = G.samplerAudition(t, 0, when);
    if (!h) return;
    const scale = playScale(t);
    tap = { t, h, when, scale, marks: [], before: MV.snapshot(), dur: buf.duration * scale };
    t.sampler.chopMode = 'manual';
    t.sampler.slices = [0];
    t.sampler.pads = {};
    setReport(t);
    tap.end = setTimeout(() => finishTap(), (tap.dur + 0.2) * 1000);
    MV.renderSampler();
    MV.toast('Tap T, Enter or the Tap button on every hit. Esc stops.', 3500);
  }
  function tapMark() {
    if (!tap) return;
    const ctx = S.player.ctx;
    const lat = (ctx.outputLatency || ctx.baseLatency || 0.02);
    const sec = (ctx.currentTime - tap.when - lat) / tap.scale;
    const s = tap.t.sampler;
    if (sec < 0.03) return;
    const buf = MV.getBuffer(s.path);
    const at = s.snapZero === false ? r4(sec) : r4(MV.analysis.snapZero(buf, sec));
    if ((s.slices || []).length >= MAX_SLICES || s.slices.some((v) => Math.abs(v - at) < 0.03)) return;
    s.slices = [...s.slices, at].sort((a, b) => a - b);
    MV.renderSampler();
    lightPad(s.slices.indexOf(at));
  }
  function finishTap() {
    if (!tap) return;
    const before = tap.before;
    stopTap();
    MV.commit(before);
    MV.updateTitle && MV.updateTitle();
    MV.renderSampler();
  }
  function stopTap() {
    if (!tap) return;
    clearTimeout(tap.end);
    try { tap.h.stop(S.player.ctx.currentTime); } catch (e) { /* ok */ }
    tap = null;
  }
  // ljudets tidsskala när samplern följer låtens tempo (stretch gör ljudet längre/kortare)
  function playScale(t) {
    const sy = MV.samplerSync(t.sampler, S.P);
    return sy.stretch !== 1 && MV.getStretched(t.sampler.path, sy.stretch) ? sy.stretch : 1;
  }

  // Tangentbordet i samplervyn (anropas från app.js)
  MV.samplerKey = (e, down) => {
    const t = samplerTrack();
    if (!t || !t.sampler.path || e.ctrlKey || e.metaKey || e.altKey) return false;
    const k = (e.key || '').toLowerCase();
    if (tap) {
      if (down && !e.repeat && (k === 't' || k === 'enter')) { tapMark(); return true; }
      if (down && k === 'escape') { finishTap(); return true; }
    }
    if (down && k === 'escape' && view && view.sel) { view.sel = null; draw(); updateSelBar(); return true; }
    if (t.sampler.mode === 'keys') {
      if (!(k in PIANO_KEYS)) return false;
      const root = t.sampler.root || 60;
      const note = root - (root % 12) + PIANO_KEYS[k];
      if (down) { if (!e.repeat) { useTrack(t); MV.live.noteOn(note, 0.85, 'kbd'); } } else MV.live.noteOff(note, 'kbd');
      return true;
    }
    const idx = PAD_KEYS.indexOf(k);
    if (idx < 0) return false;
    const i = S.smpBank * 16 + idx;
    if (down) { if (!e.repeat) padDown(t, i, e.shiftKey ? 1 : 0.85); } else padUp(i);
    return true;
  };

  // ---------- Rita vågform ----------
  let view = null;
  const flash = new Map(); // bit -> tid då den ska sluta lysa
  let heads = { list: [], at: 0, track: null };
  let reportTrack = null;
  function setReport(t) {
    const G = t ? S.player.ensure(S.P) : S.player.G;
    if (reportTrack && G && reportTrack !== t) { const old = MV.findTrack(reportTrack); if (old) G.samplerReport(old, false); }
    reportTrack = t ? t.id : null;
    if (t && G && G.useWorklet) G.samplerReport(t, true);
  }
  MV.onSamplerPos = (trackId, data) => {
    heads = { list: data.list, at: performance.now(), track: trackId };
    if (view && view.t.id === trackId) draw();
    if (data.list.length) {
      clearTimeout(heads.clear);
      heads.clear = setTimeout(() => { heads.list = []; draw(); }, 120);
    }
  };

  MV.onSliceHit = (t, i, when, ctx) => {
    if (!view || view.t !== t || !ctx || ctx instanceof OfflineAudioContext) return;
    const delay = Math.max(0, (when - ctx.currentTime + S.player.outLatency()) * 1000);
    setTimeout(() => lightPad(i), delay);
  };

  function viewRange(buf) {
    const z = view.zoom || 1;
    const span = buf.duration / z;
    view.offset = clamp(view.offset || 0, 0, Math.max(0, buf.duration - span));
    return { a: view.offset, span };
  }

  function draw() {
    if (!view) return;
    const { cv, t } = view;
    const s = t.sampler;
    const buf = MV.getBuffer(s.path);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
    const dark = MV.darkTheme();
    g.fillStyle = css('--sunken');
    g.fillRect(0, 0, w, h);
    if (!buf) return;
    const { a: va, span } = viewRange(buf);
    const X = (sec) => ((sec - va) / span) * w;
    const now = performance.now();
    const sl = s.slices || [0];
    const endOf = (i) => {
      let e = i + 1 < sl.length ? sl[i + 1] : buf.duration;
      const pd = s.pads && s.pads[i];
      if (pd && pd.len != null && pd.len < 1) e = sl[i] + (e - sl[i]) * pd.len;
      return e;
    };
    if (s.mode === 'chop') {
      sl.forEach((st, i) => {
        const full = i + 1 < sl.length ? sl[i + 1] : buf.duration;
        const x0 = X(st), x1 = X(full), xe = X(endOf(i));
        if (x1 < 0 || x0 > w) return;
        const lit = (flash.get(i) || 0) > now;
        g.fillStyle = padColor(s, i);
        g.globalAlpha = lit ? 0.55 : i === S.smpPad ? 0.34 : dark ? 0.13 : 0.2;
        g.fillRect(x0, 0, xe - x0, h);
        // del av biten som är bortklippt med Length
        if (xe < x1 - 1) {
          g.globalAlpha = 0.5;
          g.fillStyle = css('--bg');
          g.fillRect(xe, 0, x1 - xe, h);
        }
        g.globalAlpha = 1;
      });
    }
    // vågform: beräknas för det synliga området
    const key = `${Math.round(w)}|${va.toFixed(4)}|${span.toFixed(4)}`;
    if (!view.peaks || view.peakKey !== key) {
      const sr = buf.sampleRate;
      const a = Math.floor(va * sr), b = Math.min(buf.length, Math.ceil((va + span) * sr));
      const cols = Math.round(w);
      const pk = new Float32Array(cols);
      const chN = Math.min(2, buf.numberOfChannels);
      for (let c = 0; c < chN; c++) {
        const d = buf.getChannelData(c);
        for (let x = 0; x < cols; x++) {
          const i0 = a + Math.floor(((b - a) * x) / cols), i1 = Math.max(i0 + 1, a + Math.floor(((b - a) * (x + 1)) / cols));
          let m = pk[x];
          const stp = Math.max(1, Math.floor((i1 - i0) / 64));
          for (let k = i0; k < i1; k += stp) { const v = Math.abs(d[k]); if (v > m) m = v; }
          pk[x] = m;
        }
      }
      view.peaks = pk;
      view.peakKey = key;
    }
    const pk = view.peaks;
    const mid = h / 2 - 6;
    // quiet sounds (stems, soft vocals) are drawn bigger, up to 8x; silence stays flat
    const info = MV.peaks ? MV.peaks(s.path) : null;
    const norm = info && info.top > 0.002 ? Math.min(8, 0.9 / info.top) : 1;
    g.fillStyle = dark ? 'rgba(255,255,255,0.86)' : 'rgba(15,20,30,0.78)';
    for (let x = 0; x < pk.length; x++) {
      const xx = s.reverse ? pk.length - 1 - x : x;
      const v = Math.min(h / 2 - 16, Math.max(0.5, pk[xx] * (h / 2 - 16) * norm * Math.min(2, s.gain || 1)));
      g.fillRect(x, mid - v, 1, v * 2);
    }
    // ruler: bars when the tempo is known, else seconds
    {
      g.font = '600 10.5px ' + css('--font');
      g.fillStyle = css('--faint');
      const unit = s.bpm ? 240 / s.bpm : 1;
      const steps = s.bpm ? [0.25, 0.5, 1, 2, 4, 8, 16, 32, 64] : [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60];
      const every = (steps.find((k) => (k * unit / span) * w >= 56) || steps[steps.length - 1]) * unit;
      const first = Math.ceil(va / every) * every;
      // zoomed in, the scrollbar takes the bottom edge and the numbers sit just above it
      const base = (view.zoom || 1) > 1 ? h - 16 : h - 6;
      for (let tt = first; tt <= va + span + 1e-9; tt += every) {
        const x = Math.round(X(tt)) + 0.5;
        g.fillRect(x, base - 6, 1, 5);
        const label = s.bpm ? String(Math.round((tt / unit) * 100) / 100 + 1) : (every < 1 ? tt.toFixed(2) : String(Math.round(tt))) + 's';
        if (x < w - 24) g.fillText(label, x + 3, base);
      }
    }
    // the selected part
    if (view.sel) {
      const x0 = X(view.sel.a), x1 = X(view.sel.b);
      g.fillStyle = css('--accent');
      g.globalAlpha = 0.2;
      g.fillRect(x0, 0, x1 - x0, h);
      g.globalAlpha = 1;
      g.fillRect(Math.round(x0) - 1, 0, 2, h);
      g.fillRect(Math.round(x1) - 1, 0, 2, h);
    }
    const font = css('--font');
    g.font = '650 12px ' + font;
    if (s.mode === 'chop') {
      sl.forEach((st, i) => {
        const x = Math.round(X(st)) + 0.5;
        if (x < -10 || x > w + 10) return;
        g.fillStyle = padColor(s, i);
        g.fillRect(x - 1, 0, 2, h);
        if (i > 0) {
          g.beginPath();
          g.moveTo(x - 7, 0); g.lineTo(x + 7, 0); g.lineTo(x, 10); g.closePath();
          g.fill();
        }
        const en = i + 1 < sl.length ? sl[i + 1] : buf.duration;
        if (X(en) - x > 16) {
          g.fillStyle = css('--text');
          g.fillText(String(i + 1), x + 6, 24);
        }
      });
    } else {
      g.fillStyle = css('--faint');
      g.fillText(`Root note ${NOTE(s.root || 60)} · play the sound across the keyboard`, 12, 22);
    }
    // spelhuvuden från samplermotorn
    if (heads.track === t.id && heads.list.length && now - heads.at < 200) {
      const scale = playScale(t);
      g.fillStyle = dark ? '#fff' : '#111';
      for (const v of heads.list) {
        const x = X(v.sec / scale);
        if (x < 0 || x > w) continue;
        g.fillRect(Math.round(x), 0, 2, h);
      }
    }
    // zoomed in: a scrollbar along the bottom, drawn like the app's other scrollbars
    if ((view.zoom || 1) > 1) {
      const sb = scrollGeom(w, h, span, va, buf.duration);
      const pill = (x, y, pw, ph) => {
        const r = ph / 2;
        g.beginPath();
        g.moveTo(x + r, y);
        g.arcTo(x + pw, y, x + pw, y + ph, r);
        g.arcTo(x + pw, y + ph, x, y + ph, r);
        g.arcTo(x, y + ph, x, y, r);
        g.arcTo(x, y, x + pw, y, r);
        g.closePath();
        g.fill();
      };
      const big = view.sbDrag || view.sbHover;
      const th = big ? 8 : 6;
      const ty = sb.y + (8 - th) / 2;
      g.fillStyle = css('--panel');
      g.globalAlpha = 0.55;
      pill(sb.x0 - 2, sb.y - 2, sb.tw + 4, 12);
      g.globalAlpha = 1;
      g.fillStyle = view.sbDrag ? css('--accent') : css('--text');
      g.globalAlpha = view.sbDrag ? 1 : view.sbHover ? 0.6 : 0.38;
      pill(sb.bx, ty, sb.bw, th);
      g.globalAlpha = 1;
    }
  }

  // for tests: how far the waveform is zoomed and scrolled
  MV.samplerViewState = () => view && { zoom: +(view.zoom || 1).toFixed(2), offset: +(view.offset || 0).toFixed(3) };

  // where the waveform's scrollbar is: a track inset from the edges, and the thumb on it
  function scrollGeom(w, h, span, va, dur) {
    const x0 = 8, tw = Math.max(20, w - 16), y = h - 11;
    const bw = Math.max(28, tw * (span / dur));
    const bx = x0 + (tw - bw) * (dur > span ? va / (dur - span) : 0);
    return { x0, tw, y, bw, bx };
  }

  // ---------- Send a pad or the whole sound to the song as an audio clip ----------
  async function sendToSong(t, what) {
    const s = t.sampler;
    const buf = MV.getBuffer(s.path);
    if (!buf) return;
    markSent(t);
    let out = buf;
    const stemLabel = s.stems && s.stems.on && s.stems.on.length < 4 ? ' ' + s.stems.on.map((n) => MV.stems.INFO[n].label).join('+') : '';
    let name = pretty(s.name || t.name) + stemLabel;
    let type = s.bpm ? 'loop' : 'oneshot';
    if (what === 'pad') {
      const i = S.smpPad;
      const [a, b] = sliceRange(s, buf, i);
      out = cut(buf, a, b);
      const pd = (s.pads && s.pads[i]) || {};
      if (!!s.reverse !== !!pd.rev) for (let c = 0; c < out.numberOfChannels; c++) out.getChannelData(c).reverse();
      name += ` pad ${i + 1}`;
      type = 'oneshot';
    } else if (s.reverse) {
      out = cut(buf, 0, buf.duration);
      for (let c = 0; c < out.numberOfChannels; c++) out.getChannelData(c).reverse();
    }
    const p = what === 'pad' || s.reverse || MV.stems.isMixPath(s.path) ? await saveBuffer(out, name) : MV.resolvePath(s.path);
    // at the bar where the song is (or bar 1)
    const step = Math.floor(S.player.currentStep() / SPB) * SPB;
    const keep = S.trackId;
    S.trackId = null;
    await MV.addSoundToSong({ path: what === 'pad' || s.reverse || MV.stems.isMixPath(s.path) ? p : s.path, name, type, bpm: s.bpm || null }, { step, forceAudio: true });
    S.trackId = keep;
    useTrack(t);
    MV.renderSampler();
    MV.toast(`Added "${name}" to the song at bar ${step / SPB + 1}, on a new track. Press F1 to see it.`, 4500);
  }

  // ---------- Pads: a small waveform of each slice and its length ----------
  function sliceRange(s, buf, i) {
    const sl = s.slices || [0];
    const a = sl[i];
    let b = i + 1 < sl.length ? sl[i + 1] : buf.duration;
    const pd = s.pads && s.pads[i];
    if (pd && pd.len != null && pd.len < 1) b = a + (b - a) * Math.max(0.03, pd.len);
    return [a, b];
  }
  function drawPadWaves(t, grid) {
    const s = t.sampler;
    const buf = MV.getBuffer(s.path);
    const info = buf && MV.peaks ? MV.peaks(s.path) : null;
    if (!buf || !info) return;
    const norm = info.top > 0.002 ? Math.min(8, 0.9 / info.top) : 1;
    const dark = MV.darkTheme();
    grid.querySelectorAll('canvas.pad-wave').forEach((cv) => {
      const i = Number(cv.dataset.i);
      const [a, b] = sliceRange(s, buf, i);
      const len = cv.parentElement.querySelector('.pad-len');
      if (len) len.textContent = b - a >= 10 ? (b - a).toFixed(0) + ' s' : (b - a).toFixed(2) + ' s';
      const w = cv.clientWidth, h = cv.clientHeight;
      if (!w || !h) return;
      const dpr = window.devicePixelRatio || 1;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      const g = cv.getContext('2d');
      g.scale(dpr, dpr);
      g.fillStyle = dark ? 'rgba(255,255,255,0.55)' : 'rgba(10,15,25,0.45)';
      const per = (b - a) / w;
      for (let x = 0; x < w; x++) {
        const t0 = s.reverse || (s.pads && s.pads[i] && s.pads[i].rev) ? b - (x + 1) * per : a + x * per;
        const v = Math.min(h / 2, Math.max(0.4, MV.peakIn(info, t0, t0 + per) * norm * (h / 2)));
        g.fillRect(x, h / 2 - v, 1, v * 2);
      }
    });
  }

  // ---------- The selected part of the waveform ----------
  const fmtSec = (x) => (x >= 60 ? `${Math.floor(x / 60)}:${(x % 60).toFixed(1).padStart(4, '0')}` : x.toFixed(2) + ' s');
  function updateSelBar() {
    if (!view) return;
    const host = view.cv.parentElement;
    let bar = host.querySelector('.sv-selbar');
    if (!view.sel) { if (bar) bar.remove(); return; }
    const t = view.t;
    const buf = MV.getBuffer(t.sampler.path);
    if (!buf) return;
    if (!bar) {
      bar = el('div', 'sv-selbar');
      bar.addEventListener('pointerdown', (e) => e.stopPropagation());
      host.append(bar);
    }
    bar.innerHTML = '';
    const len = view.sel.b - view.sel.a;
    bar.append(el('span', 'sv-sel-txt', `${fmtSec(len)} from ${fmtSec(view.sel.a)}`));
    const take = btn('Sample this part', 'primary small-btn', 'scissors', 'Makes the selected part a sound of its own and chops it (the whole sound is kept in My sounds)');
    take.addEventListener('click', () => samplePart(t));
    const zoomB = el('button', 'btn small-btn', 'Zoom to it');
    zoomB.addEventListener('click', () => {
      const pad = len * 0.05;
      view.zoom = clamp(buf.duration / (len + 2 * pad), 1, 64);
      view.offset = view.sel.a - pad;
      draw();
      updateSelBar();
    });
    const x = el('button', 'tb-btn icon small');
    x.innerHTML = MV.icon('x', 14);
    x.title = 'Clear the selection (Esc)';
    x.addEventListener('click', () => { view.sel = null; draw(); updateSelBar(); });
    bar.append(take, zoomB, x);
    const { a: va, span } = viewRange(buf);
    const w = view.cv.clientWidth;
    const left = ((view.sel.a - va) / span) * w;
    bar.style.left = clamp(left, 6, Math.max(6, w - bar.offsetWidth - 6)) + 'px';
  }

  async function samplePart(t) {
    const s = t.sampler;
    const buf = MV.getBuffer(s.path);
    if (!buf || !view || !view.sel) return;
    const { a, b } = view.sel;
    const label = s.stems && s.stems.on && s.stems.on.length < 4 ? ' ' + s.stems.on.map((n) => MV.stems.INFO[n].label).join('+') : '';
    const name = `${pretty(s.name || t.name)}${label} part ${fmtSec(a).replace(/\s/g, '')}`;
    const p = await saveBuffer(cut(buf, a, b), name);
    view.sel = null;
    view.zoom = 1;
    view.offset = 0;
    const drumLike = s.key == null && s.bpm != null;
    await MV.loadIntoSampler(t, { path: p, name, bpm: s.bpm || null, key: s.key || null, type: s.bpm ? 'loop' : 'oneshot', cat: drumLike ? 'Drums' : undefined }); S.smpSelected = true; refreshSteps();
  }

  // ---------- Bygg samplervyn ----------
  // the bottom panel is small while the sampler is empty and grows when a sound is loaded
  MV.samplerHasSound = () => { const t = samplerTrack(); return !!(t && t.sampler && t.sampler.path); };
  MV.renderSampler = () => {
    const root = $('#samplerView');
    if (!root || S.view !== 'sampler') return;
    const hasNow = MV.samplerHasSound();
    if (MV.__smpHad !== hasNow) { MV.__smpHad = hasNow; if (MV.fitBottom) setTimeout(() => MV.fitBottom(), 0); }
    const keep = view && { zoom: view.zoom, offset: view.offset, id: view.t.id };
    root.innerHTML = '';
    view = null;
    const t = samplerTrack();
    const s = t && t.sampler;
    const has = !!(s && s.path);
    if (t) useTrack(t);
    root.style.setProperty('--tc', t ? t.color : '#ee7fa6');
    // ljudet kan ha rensats ur minnet: ladda det igen och rita om
    if (has && !MV.getBuffer(s.path)) {
      MV.loadBuffer(s.path).then(() => { MV.pinBuffer(s.path); if (S.view === 'sampler') MV.renderSampler(); }).catch(() => {});
    }
    if (has) setReport(t);

    const wrap = el('div', 'sv');
    if (S.smpAdv == null) { try { S.smpAdv = localStorage.getItem('mv:smpAdv') === '1'; } catch (e) { S.smpAdv = false; } }
    const adv = !!S.smpAdv;
    const chop = has && s.mode === 'chop';
    const curBuf = has ? MV.getBuffer(s.path) : null;
    const caret = (b) => { b.classList.add('split-btn'); b.insertAdjacentHTML('beforeend', `<i class="caret">${MV.icon('chevDown', 14)}</i>`); return b; };
    const onCaret = (b, e) => { const r = b.getBoundingClientRect(); return e.clientX > r.right - 26; };
    const group = (label, ...kids) => {
      const g = el('div', 'sv-group');
      if (label) g.append(el('span', 'sv-glbl', label));
      g.append(...kids.filter(Boolean));
      return g;
    };
    const seg = (items, cur, set, cls) => {
      const g = el('div', 'seg small' + (cls ? ' ' + cls : ''));
      for (const [v, l, tip, icon] of items) {
        const b = el('button', 'sbtn' + (cur === v ? ' on' : ''));
        if (icon) b.insertAdjacentHTML('beforeend', MV.icon(icon, 15));
        b.append(el('span', null, l));
        if (tip) b.title = tip;
        b.addEventListener('click', () => set(v));
        g.append(b);
      }
      return g;
    };

    // ---- Row 1: the sampler and its sound, then the main actions ----
    const bar = el('div', 'sv-bar');
    const samplers = (S.P.tracks || []).filter(isChopSampler);
    if (samplers.length > 1 || (samplers.length && !t)) {
      const pick = el('select', 'sv-pick');
      for (const x of samplers) pick.append(new Option(x.name, x.id));
      pick.append(new Option('+ New sampler', '__new'));
      pick.value = t ? t.id : '';
      pick.title = 'Which sampler track you are working on';
      pick.addEventListener('change', () => {
        if (pick.value === '__new') { MV.newSamplerTrack(); return; }
        useTrack(MV.findTrack(pick.value));
        S.smpPad = 0;
        S.smpBank = 0;
        MV.renderSampler();
        MV.renderTimeline();
      });
      bar.append(pick);
    }
    if (has) {
      const meta = el('div', 'sv-meta');
      meta.append(el('b', null, pretty(s.name || t.name)));
      const bits = [];
      if (curBuf) bits.push(curBuf.duration.toFixed(2) + ' s');
      if (s.bpm) bits.push(Math.round(s.bpm * 10) / 10 + ' BPM');
      if (s.key) bits.push(s.key);
      if (s.stems && s.stems.on && s.stems.on.length < 4) bits.push(s.stems.on.map((n) => MV.stems.INFO[n].label).join(' + ') + (s.stems.on.length === 1 ? ' only' : ''));
      if (s.mode === 'chop') bits.push((s.slices || [0]).length + ' slices');
      meta.append(el('span', null, bits.join(' · ')));
      meta.title = s.name || '';
      bar.append(meta);
    } else {
      bar.append(el('div', 'sv-meta empty', 'No sound yet'));
    }
    bar.append(el('div', 'spacer'));

    // Import: a file, the microphone, the song, or what you just heard. With no sound yet the
    // compact drop row below is the one place to start (no second Import button).
    const imp = rec ? btn('Stop recording', 'rec-on', 'record', 'Stop recording and chop what you recorded')
      : caret(btn('Replace sound', '', 'upload', 'Load another sound: open a file, record from the microphone, resample the song or grab what you just heard. You can also drag a sound from the library onto the sampler.'));
    imp.id = 'smpRec';
    imp.addEventListener('click', () => {
      if (rec) { toggleRecord(t || ensureTrack()); return; }
      MV.menu(imp, [
        { label: 'Open a file…', run: () => browse(t) },
        { label: 'Record from the microphone', title: 'Sing, rap, beatbox or tap a rhythm. Silence is trimmed automatically.', run: () => toggleRecord(t || ensureTrack()) },
        { label: 'Resample the song (4 bars)', title: 'Record 4 bars of your song (or the loop area) into the sampler', run: () => resample(t || ensureTrack()) },
        '-',
        { label: 'Grab what you just heard', header: true },
        ...[5, 10, 20, 30].map((n) => ({ label: ` The last ${n} seconds`, run: () => skipBack(t, n) })),
      ]);
    });
    if (has || rec) bar.append(imp);

    if (has) {
      // Preview: listen to the whole sound as it is
      const playing = !!(S.player.preview && S.player.preview.__smpPreview);
      const pv = btn(playing ? 'Stop' : 'Preview', 'toggle' + (playing ? ' on' : ''), playing ? 'stop' : 'headphones', 'Preview: listen to the whole sound (Space plays the song)');
      pv.addEventListener('click', () => {
        if (S.player.preview && S.player.preview.__smpPreview) { S.player.stopPreview(); MV.renderSampler(); return; }
        const b = MV.getBuffer(s.path);
        if (!b) return;
        const src = S.player.previewBuffer(S.P, s.reverse ? reversedCopy(b) : b);
        src.__smpPreview = true;
        src.onended = () => { if (S.player.preview === src) S.player.preview = null; if (S.view === 'sampler') MV.renderSampler(); };
        MV.renderSampler();
      });
      bar.append(pv);

      // Record pads: play the song and record what you play on the pads
      const armed = S.rec.armed;
      const recPads = btn(armed ? 'Stop recording' : 'Record pads', 'rec-btn' + (armed ? ' rec-on' : ''), 'record', 'Record pads: plays the song and records what you play on the pads (or the keyboard) into a clip');
      recPads.addEventListener('click', () => { useTrack(t); MV.live.setArmed(!S.rec.armed); MV.renderSampler(); });
      bar.append(recPads);
      if (adv && chop) {
        const rep = el('div', 'sv-repeat' + (S.smpRepeat.on ? ' on' : ''));
        const repB = el('button', 'btn toggle' + (S.smpRepeat.on ? ' on' : ''), 'Repeat');
        repB.title = 'Note repeat: hold a pad and it repeats in time (hi-hats, rolls)';
        repB.addEventListener('click', () => { S.smpRepeat.on = !S.smpRepeat.on; MV.renderSampler(); });
        const rs = el('select');
        for (const [r] of REPEAT_RATES) rs.append(new Option(r, r));
        rs.value = S.smpRepeat.rate;
        rs.title = 'Repeat speed';
        rs.addEventListener('change', () => { S.smpRepeat.rate = rs.value; S.smpRepeat.on = true; MV.renderSampler(); });
        rep.append(repB, rs);
        bar.append(rep);
      }

      // Send to song: the main way out of the sampler
      const send = caret(btn('Send to song', 'primary', 'sendUp', chop ? 'Send to song: put all the slices in order in a clip on the sampler track. The arrow has more choices.' : 'Send to song: add a clip you can fill in the piano roll. The arrow has more choices.'));
      send.addEventListener('click', (e) => {
        if (!onCaret(send, e)) { if (chop) makePattern(t, 'order'); else makeEmptyClip(t, true); return; }
        MV.menu(send, [
          ...(chop ? [{ label: 'A pattern of the slices', header: true }, ...VARIANTS.map(([v, l, tip]) => ({ label: ' ' + l, run: () => makePattern(t, v), title: tip })), '-'] : [{ label: 'An empty clip for the piano roll', run: () => makeEmptyClip(t, true) }, '-']),
          { label: 'As an audio clip', header: true },
          ...(chop ? [{ label: ` Pad ${S.smpPad + 1}`, run: () => sendToSong(t, 'pad') }] : []),
          { label: ' The whole sound', run: () => sendToSong(t, 'all') },
        ]);
      });
      bar.append(send);
    }
    // Basic shows what most sounds need; Advanced shows every setting
    const level = el('div', 'seg small sv-level');
    [[false, 'Basic', 'Basic: the settings most sounds need'], [true, 'Advanced', 'Advanced: every setting (more chop modes, repitch, tap tempo, key, note repeat, envelopes, filters…)']].forEach(([v, l, tip]) => {
      const b = el('button', 'sbtn' + (adv === v ? ' on' : ''), l);
      b.title = tip;
      b.addEventListener('click', () => { S.smpAdv = v; try { localStorage.setItem('mv:smpAdv', v ? '1' : '0'); } catch (e) { /* ok */ } MV.renderSampler(); });
      level.append(b);
    });
    bar.append(level);
    bar.append(MV.helpTip('The sampler cuts a sound into slices that you play on pads. Import a sound or drag one from the library onto the sampler. Choose how to chop it, press Sync to match the song tempo, and play the pads with the mouse or the keys 1–4, Q–R, A–F and Z–V. Send to song puts the slices in your song. Split stems lets you sample only the vocals, melody, bass or drums. Ctrl+Z undoes any change.'));
    wrap.append(bar);

    // Basic: the four steps of sampling, in order, with the one you are on marked (a click shows where)
    if (!adv && (!has || chop)) {
      // Create is done only when this very sound has been sent to the song (not any earlier one)
      const sentNow = !!(has && S.smpSentFor && (S.smpSentFor === true || S.smpSentFor === s.path));
      const steps = [
        ['Import', 'Bring in a sound: drop one from the library, or open a file', has, () => (has ? document.querySelector('.sv-head .btn') : document.querySelector('.sv-drop'))],
        ['Select', 'Pick the part you want: drag across the waveform, then press Sample this part. (Skip it to use the whole sound.)', has && !!S.smpSelected, () => document.querySelector('.sv-wave canvas, .sv-wave')],
        ['Chop', 'Cut it into slices: Smart works for most sounds, Beat for drums, Vocal for singing. Then click the pads to hear each slice.', has && !!(s && s.chopMode && S.smpChopped), () => document.querySelector('.sv-chopmodes')],
        ['Create', 'Send to song: put the slices in your song as a pattern on this track', sentNow, () => [...document.querySelectorAll('#samplerView button')].find((b) => /^Send to song/.test(b.textContent))],
      ];
      const cur = steps.findIndex((x) => !x[2]);
      const strip = el('div', 'sv-steps');
      strip.setAttribute('role', 'list');
      steps.forEach(([label, tip, done, target], i) => {
        const b = el('button', 'sv-step' + (done ? ' done' : '') + (i === cur ? ' now' : ''));
        b.setAttribute('role', 'listitem');
        b.title = tip;
        b.innerHTML = `<span class="n">${done ? MV.icon('check', 13) : i + 1}</span>`;
        b.append(el('span', 'l', label));
        b.addEventListener('click', () => { const x = target(); if (x) { x.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); x.classList.add('flash'); setTimeout(() => x.classList.remove('flash'), 1200); } MV.toast(tip, 3200); });
        strip.append(b);
        if (i < steps.length - 1) strip.append(el('span', 'sv-step-line'));
      });
      wrap.append(strip);
    }

    if (!has) {
      const drop = el('div', 'sv-drop compact');
      const lead = el('div', 'sv-drop-lead');
      lead.innerHTML = `${MV.icon('wave', 28)}<div><b>Drop a sound here</b><span>A vocal, a loop or a drum break from the library. It is matched to your song's tempo, cut into slices and put on 16 pads.</span></div>`;
      drop.append(lead);
      const row = el('div', 'sv-drop-row');
      const b1 = btn('Open a file…', 'primary', 'upload', 'Choose a WAV, MP3, FLAC or OGG file from your computer');
      b1.addEventListener('click', () => browse(t));
      const b2 = btn('Record', '', 'mic', 'Record from the microphone');
      b2.addEventListener('click', () => toggleRecord(t || ensureTrack()));
      const b3 = btn('Resample the song', '', 'resample', 'Record 4 bars of your song into the sampler');
      b3.addEventListener('click', () => resample(t || ensureTrack()));
      const b4 = btn('Grab the last 10 s', '', 'history', 'Sample what you just heard');
      b4.addEventListener('click', () => skipBack(t, 10));
      row.append(b1, b2, b3, b4);
      drop.append(row);
      // ideas: two vocals and two drum loops with different names
      const seen = new Set();
      const pickN = (fn, n) => (S.libItems || []).filter((i) => {
        const nm = pretty(i.name);
        if (!fn(i) || nm.length < 5 || /^drums?$/i.test(nm) || seen.has(nm)) return false;
        seen.add(nm);
        return true;
      }).slice(0, n);
      const ideas = [...pickN((i) => i.cat === 'Vocals' && i.type === 'loop', 2), ...pickN((i) => i.cat === 'Drums' && i.type === 'loop' && i.bpm && /break|drums|beat|groove|top/i.test(i.name), 2)];
      if (ideas.length) {
        const ir = el('div', 'sv-ideas');
        ir.append(el('span', 'sv-lbl', 'Try:'));
        for (const it of ideas) {
          const c = el('button', 'chip', pretty(it.name) + (it.bpm ? ' · ' + Math.round(it.bpm) : ''));
          c.title = (it.pack || '') + (it.bpm ? ' · ' + it.bpm + ' BPM' : '');
          c.addEventListener('click', () => MV.loadIntoSampler(t || ensureTrack(), it));
          ir.append(c);
        }
        drop.append(ir);
      }
      wrap.append(drop);
      root.append(wrap);
      setupDrop(root, t);
      return;
    }

    // ---- Row 2: how the sound is chopped and played ----
    const bar2 = el('div', 'sv-bar sv-bar2');
    bar2.append(group(null, seg([['chop', 'Chop', 'Chop: cut the sound into slices and play them on pads', 'slice'], ['keys', 'Melodic', 'Melodic: play the whole sound at different pitches on the keyboard', 'piano']], s.mode === 'keys' ? 'keys' : 'chop', (m) => { MV.change(() => { s.mode = m; s.gate = m !== 'chop'; }); })));
    if (chop) {
      const mode = s.chopMode || 'smart';
      const shown = CHOP_MODES; // 1.7: all six ways to chop, in Basic too
      const opts = el('div', 'sv-chopopts');
      const setOpt = (fn, m) => { fn(); applyChop(t, m); };
      if (mode === 'smart') {
        const n = s.chopN && s.chopMode === 'smart' ? s.chopN : (curBuf ? smartCount(curBuf) : 16);
        opts.append(seg([[8, '8'], [16, '16'], [32, '32']], n, (v) => setOpt(() => { s.chopN = v; }, 'smart')));
        opts.title = 'How many slices';
      } else if (mode === 'transient') {
        const sens = el('input', 'slim');
        sens.type = 'range'; sens.min = 0; sens.max = 100; sens.value = Math.round((s.sens == null ? 0.5 : s.sens) * 100);
        sens.title = 'Fewer or more slices';
        sens.addEventListener('change', () => setOpt(() => { s.sens = Number(sens.value) / 100; }, 'transient'));
        const box = el('label', 'sv-sens');
        box.append(el('span', null, 'Fewer'), sens, el('span', null, 'More'));
        opts.append(box);
      } else if (mode === 'beat') {
        opts.append(seg([[0.5, '1/8'], [1, 'Beat'], [2, '2 beats'], [4, 'Bar']], s.chopBeats || 1, (v) => setOpt(() => { s.chopBeats = v; }, 'beat')));
      } else if (mode === 'vocal') {
        opts.append(seg([['words', 'Words', 'Split at every short pause'], ['phrases', 'Phrases', 'Split only at longer pauses']], s.vocalMode || 'phrases', (v) => setOpt(() => { s.vocalMode = v; }, 'vocal')));
      } else if (mode === 'equal') {
        opts.append(seg([[4, '4'], [8, '8'], [16, '16'], [32, '32']], s.chopN || 16, (v) => setOpt(() => { s.chopN = v; }, 'equal')));
      } else if (mode === 'manual') {
        const tapB = btn(tap ? 'Tap!' : 'Tap along', tap ? 'rec-on' : '', 'pencil', tap ? 'Tap on every hit (or press T / Enter). Esc stops.' : 'Plays the sound so you can tap in your own chops (T or Enter)');
        tapB.addEventListener('click', () => (tap ? tapMark() : startTap(t)));
        opts.append(tapB);
        if (tap) {
          const done = el('button', 'btn primary', 'Done');
          done.addEventListener('click', finishTap);
          const cnt = el('span', 'sv-lbl', (s.slices || []).length + ' slices');
          cnt.id = 'smpTapCount';
          opts.append(done, cnt);
        }
        const one = el('button', 'btn', 'Clear');
        one.title = 'Remove all slices: one pad plays the whole sound';
        one.addEventListener('click', () => { MV.change(() => { s.slices = [0]; s.pads = {}; }); });
        opts.append(one);
      }
      // the three ways most sounds need are shown; Vocal, Equal and Manual are under More (the one in
      // use is always shown)
      const COMMON = ['smart', 'transient', 'beat'];
      const visible = shown.filter(([m]) => COMMON.includes(m) || m === mode);
      const cm = seg(visible.map(([m, l, tip]) => [m, l, tip]), mode, (m) => applyChop(t, m), 'sv-chopmodes');
      const rest = shown.filter(([m]) => !visible.some(([v]) => v === m));
      if (rest.length) {
        const more = el('button', 'sbtn sv-chopmore');
        more.innerHTML = '<span>More</span>' + MV.icon('chevDown', 13);
        more.title = 'More ways to chop: ' + rest.map(([, l]) => l).join(', ');
        more.setAttribute('aria-haspopup', 'menu');
        more.addEventListener('click', () => MV.menu(more, rest.map(([m, l, tip]) => ({ label: l, title: tip, run: () => applyChop(t, m) }))));
        cm.append(more);
      }
      bar2.append(group('Chop', cm, opts));
    }

    // Sync: follow the song tempo
    const syncSeg = seg([['off', 'Off', 'Off: plays at its original speed'], ['stretch', 'Sync', 'Sync: follows the song tempo and keeps the pitch'], ...(adv || s.sync === 'repitch' ? [['repitch', 'Repitch', 'Repitch: follows the song tempo like a record, faster is higher (MPC style)']] : [])], s.sync || 'off', (v) => {
      if (v !== 'off' && !s.bpm) {
        // find the tempo now instead of asking for it
        const buf = MV.getBuffer(s.path);
        MV.analysis.tempoFor({ name: s.name, path: s.path }, buf).then((d) => {
          if (!d || !d.bpm || d.confidence < 0.3) { MV.toast('Could not hear the tempo of this sound for sure. Type the BPM next to Sync, or use Tap (Advanced).', 5000); return; }
          MV.change(() => { s.bpm = Math.round(d.bpm * 10) / 10; s.sync = v; }, false);
          MV.toast(d.source !== 'analysis' ? `Tempo: ${s.bpm} BPM (from the sound's ${d.source === 'file' ? 'file' : 'name'}).`
            : d.confidence >= 0.5 ? `Tempo found: ${s.bpm} BPM. Use ÷2 or ×2 (Advanced) if it sounds twice too slow or fast.`
              : `Tempo maybe ${s.bpm} BPM, but not sure. Listen, and change it if it is wrong.`, 5500);
          MV.prepareStretches(S.P);
          MV.renderSampler();
        });
        return;
      }
      MV.change(() => { s.sync = v; }, false);
      MV.prepareStretches(S.P);
      MV.renderSampler();
    });
    const bpmIn = el('input', 'sv-num-in');
    bpmIn.type = 'number'; bpmIn.min = 40; bpmIn.max = 250; bpmIn.step = 0.1;
    bpmIn.value = s.bpm ? Math.round(s.bpm * 10) / 10 : '';
    bpmIn.placeholder = 'BPM';
    bpmIn.title = 'The sound\'s own tempo (BPM)';
    bpmIn.addEventListener('change', () => { const v = Number(bpmIn.value); MV.change(() => { s.bpm = v >= 40 && v <= 250 ? v : null; }, false); MV.prepareStretches(S.P); MV.renderSampler(); });
    bpmIn.addEventListener('keydown', (e) => e.stopPropagation());
    const setBpm = (v) => { MV.change(() => { s.bpm = v >= 40 && v <= 250 ? Math.round(v * 10) / 10 : s.bpm; }, false); MV.prepareStretches(S.P); MV.renderSampler(); };
    let tempoX = null;
    if (adv) {
      const half = el('button', 'sbtn', '÷2');
      half.title = 'Half the tempo';
      half.addEventListener('click', () => s.bpm && setBpm(s.bpm / 2));
      const dbl = el('button', 'sbtn', '×2');
      dbl.title = 'Double the tempo';
      dbl.addEventListener('click', () => s.bpm && setBpm(s.bpm * 2));
      const tapT = el('button', 'sbtn', 'Tap');
      tapT.title = 'Tap tempo: click in time with the sound (4 times or more)';
      tapT.addEventListener('pointerdown', () => {
        const now = performance.now();
        const taps = (MV.__bpmTaps || []).filter((x) => now - x < 2500);
        taps.push(now);
        MV.__bpmTaps = taps;
        if (taps.length >= 3) {
          const iv = [];
          for (let i = 1; i < taps.length; i++) iv.push(taps[i] - taps[i - 1]);
          iv.sort((x, y) => x - y);
          const bpm = 60000 / iv[Math.floor(iv.length / 2)];
          bpmIn.value = Math.round(bpm * 10) / 10;
          clearTimeout(MV.__bpmTapT);
          MV.__bpmTapT = setTimeout(() => { MV.__bpmTaps = []; setBpm(bpm); MV.toast(`Tempo set: ${Math.round(bpm * 10) / 10} BPM`); }, 1300);
        }
      });
      tempoX = el('div', 'seg small');
      tempoX.append(half, dbl, tapT);
    }
    bar2.append(group('Sync', syncSeg, bpmIn, tempoX));

    // Reverse: the whole sound backwards
    const revB = btn('Reverse', 'toggle' + (s.reverse ? ' on' : ''), 'reverse', 'Reverse: play the whole sound backwards');
    revB.addEventListener('click', () => { MV.change(() => { s.reverse = !s.reverse; }, false); MV.renderSampler(); });
    bar2.append(revB);

    if (adv) {
      const keySel = el('select');
      keySel.append(new Option('Key ?', ''));
      for (const n of MV.analysis.NAMES) { keySel.append(new Option(n, n)); keySel.append(new Option(n + 'm', n + 'm')); }
      keySel.value = s.key && /^[A-G]#?m?$/.test(s.key) ? s.key : '';
      keySel.title = 'The sound\'s key (found automatically when possible)';
      keySel.addEventListener('change', () => { MV.change(() => { s.key = keySel.value || null; if (s.key) s.root = rootFromKey(s.key); }, false); MV.renderSampler(); });
      const shift = s.matchKey && s.key ? MV.keyShift(s.key, S.P.key) : 0;
      const match = el('button', 'btn toggle' + (s.matchKey ? ' on' : ''), s.matchKey && s.key ? `Match key ${shift > 0 ? '+' : ''}${shift}` : 'Match key');
      match.title = `Match key: transposes the sound to the song's key (${S.P.key})`;
      match.addEventListener('click', () => {
        if (!s.key) { MV.toast('Choose the sound\'s key first'); return; }
        MV.change(() => { s.matchKey = !s.matchKey; }, false);
        MV.renderSampler();
      });
      bar2.append(group('Key', keySel, match));
    }
    if (MV.stems) bar2.append(MV.stems.samplerBar(t));
    bar2.append(el('div', 'spacer'));

    // zoom and the rest
    const zoom = el('div', 'sv-zoom');
    const zo = el('button', 'ibtn sm');
    zo.innerHTML = MV.icon('zoomOut', 16);
    zo.title = 'Zoom out (Ctrl + mouse wheel)';
    const zi = el('button', 'ibtn sm');
    zi.innerHTML = MV.icon('zoomIn', 16);
    zi.title = 'Zoom in on the selected pad (Ctrl + mouse wheel)';
    const zf = el('button', 'ibtn sm');
    zf.innerHTML = MV.icon('fit', 16);
    zf.title = 'Fit: show the whole sound';
    const setZoom = (z, center) => {
      if (!view) return;
      const buf = MV.getBuffer(s.path);
      if (!buf) return;
      const old = view.zoom || 1;
      const nz = clamp(z, 1, 64);
      const c = center != null ? center : (view.offset || 0) + buf.duration / old / 2;
      view.zoom = nz;
      view.offset = c - buf.duration / nz / 2;
      draw();
    };
    zo.addEventListener('click', () => setZoom((view.zoom || 1) / 2));
    zi.addEventListener('click', () => {
      const sl = s.slices || [0];
      const buf = MV.getBuffer(s.path);
      const c = buf ? (sl[S.smpPad] + (S.smpPad + 1 < sl.length ? sl[S.smpPad + 1] : buf.duration)) / 2 : null;
      setZoom((view.zoom || 1) * 2, c);
    });
    zf.addEventListener('click', () => setZoom(1));
    zoom.append(zo, zi, zf);
    const more = el('button', 'ibtn sm');
    more.innerHTML = MV.icon('more', 16);
    more.title = 'More: edit the sound';
    more.addEventListener('click', () => MV.menu(more, [
      { label: 'Edit the sound (makes a copy)', header: true },
      { label: ' Trim silence', run: () => editSound(t, 'trim') },
      { label: ' Normalize (make louder)', run: () => editSound(t, 'normalize') },
      { label: ' Fade the edges', run: () => editSound(t, 'fade') },
      ...(s.mode === 'chop' ? [{ label: ` Crop to pad ${S.smpPad + 1}`, run: () => editSound(t, 'crop') }] : []),
    ]));
    bar2.append(zoom, more);
    wrap.append(bar2);

    // Vågform
    const wave = el('div', 'sv-wave');
    const cv = el('canvas');
    wave.append(cv);
    wrap.append(wave);

    // Pads och inställningar (eller ett litet klaviatur i melodiskt läge)
    const main = el('div', 'sv-main');
    if (s.mode === 'chop') {
      const padBox = el('div', 'sv-padbox');
      const n = (s.slices || [0]).length;
      if (n > 16) {
        const banks = el('div', 'seg small sv-banks');
        ['A  1–16', 'B  17–32'].forEach((l, b) => {
          const x = el('button', 'tb-btn small' + (S.smpBank === b ? ' on' : ''), l);
          x.addEventListener('click', () => { S.smpBank = b; MV.renderSampler(); });
          banks.append(x);
        });
        padBox.append(banks);
      } else S.smpBank = 0;
      const grid = el('div', 'sv-pads');
      for (let k = 0; k < 16; k++) {
        const i = S.smpBank * 16 + k;
        const p = el('button', 'pad' + (i >= n ? ' empty' : '') + (i === S.smpPad ? ' sel' : ''));
        p.dataset.i = i;
        p.style.setProperty('--pc', padColor(s, i));
        p.append(el('b', null, String(i + 1)), el('kbd', null, PAD_KEYS[k].toUpperCase()));
        if (i < n) {
          const pd = (s.pads && s.pads[i]) || {};
          const tags = [];
          if (pd.mode && pd.mode !== 'oneshot') tags.push(pd.mode);
          if (pd.pitch) tags.push((pd.pitch > 0 ? '+' : '') + pd.pitch);
          if (pd.rev) tags.push('rev');
          if (pd.filter) tags.push(pd.filter < 0 ? 'LP' : 'HP');
          if (pd.choke) tags.push('choke ' + pd.choke);
          if (tags.length) p.append(el('span', 'pad-tags', tags.join(' · ')));
          const pcv = el('canvas', 'pad-wave');
          pcv.dataset.i = i;
          p.append(pcv, el('span', 'pad-len'));
          p.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            p.setPointerCapture(e.pointerId);
            const r = p.getBoundingClientRect();
            const vel = clamp(1.05 - ((e.clientY - r.top) / r.height) * 0.5, 0.5, 1);
            padDown(t, i, vel);
          });
          const up = () => padUp(i);
          p.addEventListener('pointerup', up);
          p.addEventListener('pointercancel', up);
          p.addEventListener('contextmenu', (e) => { e.preventDefault(); S.smpPad = i; markSelected(); renderEdit(t); padMenu(t, i, p); });
        } else p.disabled = true;
        grid.append(p);
      }
      padBox.append(grid);
      main.append(padBox);
      requestAnimationFrame(() => drawPadWaves(t, grid));
    } else {
      main.append(miniKeys(t));
    }
    const edBox = el('div', 'sv-edit');
    edBox.id = 'svEdit';
    main.append(edBox);
    wrap.append(main);
    root.append(wrap);
    setupDrop(root, t);
    view = { t, cv, zoom: keep && keep.id === t.id ? keep.zoom : 1, offset: keep && keep.id === t.id ? keep.offset : 0 };
    renderEdit(t);
    requestAnimationFrame(draw);
    setupWave(cv, t);
  };

  function reversedCopy(b) {
    const out = new AudioBuffer({ length: b.length, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate });
    for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c).slice().reverse(); out.copyToChannel(d, c); }
    return out;
  }

  // Litet klaviatur för melodiskt läge
  function miniKeys(t) {
    const s = t.sampler;
    const box = el('div', 'sv-keys');
    const start = (s.root || 60) - ((s.root || 60) % 12);
    const keys = el('div', 'mk');
    const whites = [0, 2, 4, 5, 7, 9, 11];
    const labels = Object.entries(PIANO_KEYS).reduce((o, [k, v]) => { o[v] = k.toUpperCase(); return o; }, {});
    for (let o = 0; o < 2; o++) {
      for (let k = 0; k < 12; k++) {
        const m = start + o * 12 + k;
        const black = !whites.includes(k);
        const b = el('button', 'mk-key' + (black ? ' black' : '') + (m === s.root ? ' root' : ''));
        b.style.setProperty('--wi', String(o * 7 + whites.filter((w) => w < k).length));
        const lab = labels[o * 12 + k];
        if (lab) b.append(el('kbd', null, lab));
        if (!black) b.append(el('span', null, NOTE(m)));
        b.addEventListener('pointerdown', (e) => { e.preventDefault(); useTrack(t); MV.live.noteOn(m, 0.85, 'pad'); });
        const up = () => MV.live.noteOff(m, 'pad');
        b.addEventListener('pointerup', up);
        b.addEventListener('pointerleave', up);
        keys.append(b);
      }
    }
    box.append(keys);
    return box;
  }

  // Högerklick på en pad
  function padMenu(t, i, anchor) {
    const s = t.sampler;
    MV.menu(anchor, [
      { label: 'Copy settings', run: () => { S.smpClipboard = { ...((s.pads && s.pads[i]) || {}) }; delete S.smpClipboard.color; MV.toast('Pad settings copied'); } },
      { label: 'Paste settings', run: () => { if (!S.smpClipboard) return; MV.change(() => { s.pads = s.pads || {}; s.pads[i] = { ...S.smpClipboard, color: (s.pads[i] || {}).color }; }); } },
      { label: 'Use these settings on all pads', run: () => applyAll(t, i) },
      { label: 'Reset this pad', run: () => MV.change(() => { if (s.pads) delete s.pads[i]; }) },
      '-',
      { label: 'Save as sound', run: () => saveSlice(t, i) },
      { label: `Crop the sound to pad ${i + 1}`, run: () => editSound(t, 'crop') },
    ]);
  }
  function applyAll(t, i) {
    const s = t.sampler;
    const src = { ...((s.pads && s.pads[i]) || {}) };
    delete src.color;
    delete src.len;
    MV.change(() => {
      s.pads = s.pads || {};
      (s.slices || [0]).forEach((_, k) => { s.pads[k] = { ...src, color: (s.pads[k] || {}).color, len: (s.pads[k] || {}).len }; });
    });
    MV.toast('Settings copied to all pads');
  }

  // Inställningar: flikarna Pad och Sound
  function renderEdit(t) {
    const box = document.getElementById('svEdit');
    if (!box) return;
    box.innerHTML = '';
    const s = t.sampler;
    const buf = MV.getBuffer(s.path);
    const liveSync = () => { if (S.player.G) S.player.G.sync(); };
    const chop = s.mode === 'chop';
    if (!chop) S.smpTab = 'sound';
    const tabs = el('div', 'sv-tabs');
    if (chop) {
      [['pad', 'Pad'], ['sound', 'Whole sound']].forEach(([k, l]) => {
        const b = el('button', 'tab' + (S.smpTab === k ? ' on' : ''), l);
        b.addEventListener('click', () => { S.smpTab = k; renderEdit(t); });
        tabs.append(b);
      });
    }
    // Basic or Advanced is chosen at the top of the sampler
    if (S.smpAdv == null) { try { S.smpAdv = localStorage.getItem('mv:smpAdv') === '1'; } catch (e) { S.smpAdv = false; } }
    if (chop) box.append(tabs);
    const adv = !!S.smpAdv;
    // in Basic: say which advanced settings are changed, so nothing is hidden by surprise
    const inUse = (names) => {
      if (adv || !names.length) return;
      const n = el('button', 'sv-adv-note', `Also changed: ${names.join(', ')} · Show`);
      n.title = 'Show the advanced settings';
      n.addEventListener('click', () => { S.smpAdv = true; try { localStorage.setItem('mv:smpAdv', '1'); } catch (e) { /* ok */ } MV.renderSampler(); });
      box.append(n);
    };

    // små byggstenar
    const slider = (label, value, min, max, fmt, set, tip, reset) => {
      const row = el('label', 'sv-row');
      const lb = el('span', 'sv-lbl', label);
      if (tip) row.title = tip;
      row.append(lb);
      const r = el('input', 'slim');
      r.type = 'range'; r.min = min; r.max = max; r.value = value;
      const out = el('span', 'sv-val', fmt(value));
      let before = null;
      r.addEventListener('pointerdown', () => { before = MV.snapshot(); });
      r.addEventListener('input', () => { set(Number(r.value)); out.textContent = fmt(Number(r.value)); liveSync(); draw(); });
      r.addEventListener('change', () => { if (before) MV.commit(before); else MV.change(() => set(Number(r.value)), false); before = null; if (MV.updateTitle) MV.updateTitle(); markPadTags(t); });
      r.addEventListener('dblclick', () => { const v = reset == null ? 0 : reset; r.value = v; MV.change(() => set(v), false); out.textContent = fmt(v); liveSync(); draw(); markPadTags(t); });
      row.append(r, out);
      return row;
    };
    const stepper = (label, value, min, max, unit, set) => {
      const row = el('div', 'sv-row');
      row.append(el('span', 'sv-lbl', label));
      const b2 = el('div', 'sv-step-ctl');
      const m = el('button', 'tb-btn small', '−');
      const v = el('span', 'sv-val', (value > 0 ? '+' : '') + value + unit);
      const p = el('button', 'tb-btn small', '+');
      const go = (d) => { MV.change(() => set(clamp(value + d, min, max)), false); MV.renderSampler(); };
      m.addEventListener('click', () => go(-1));
      p.addEventListener('click', () => go(1));
      v.title = 'Double-click to reset';
      v.addEventListener('dblclick', () => { MV.change(() => set(0), false); MV.renderSampler(); });
      b2.append(m, v, p);
      row.append(b2);
      return row;
    };
    const seg = (label, opts, cur, set) => {
      const row = el('div', 'sv-row sv-segrow');
      row.append(el('span', 'sv-lbl', label));
      const sg = el('div', 'seg small');
      for (const [v, l, tip] of opts) {
        const b = el('button', 'tb-btn small' + (cur === v ? ' on' : ''), l);
        if (tip) b.title = tip;
        b.addEventListener('click', () => { MV.change(() => set(v), false); MV.renderSampler(); });
        sg.append(b);
      }
      row.append(sg);
      return row;
    };
    const toggle = (label, on, tip, set) => {
      const b = el('button', 'btn toggle' + (on ? ' on' : ''), label);
      b.title = tip;
      b.addEventListener('click', () => { MV.change(() => set(!on), false); MV.renderSampler(); });
      return b;
    };
    const pct = (v) => Math.round(v) + '%';
    const filterFmt = (v) => (Math.abs(v) < 2 ? 'Off' : v < 0 ? 'LP ' + -v : 'HP ' + v);
    const msFmt = (v) => (v < 1000 ? Math.round(v) + ' ms' : (v / 1000).toFixed(1) + ' s');
    const panFmt = (v) => (v === 0 ? 'C' : v < 0 ? 'L ' + -v : 'R ' + v);

    // ADSR: Attack, Decay, Sustain and Release with a small picture of the shape
    const envBlock = (get, set, defs) => {
      const v = (k) => { const o = get() || {}; return o[k] == null ? defs[k] : o[k]; };
      const wrap = el('div', 'sv-env');
      const head = el('div', 'sv-env-head');
      const vals = el('span', 'sv-env-vals');
      head.append(el('span', 'sv-lbl', 'Envelope'), vals);
      const pic = el('div', 'sv-env-pic');
      wrap.append(head, pic);
      const W = 240, H = 46;
      const paint = () => {
        const a = v('attack'), d = v('decay'), su = v('sustain'), r = v('release');
        vals.textContent = `A ${msFmt(a * 1000)} · D ${msFmt(d * 1000)} · S ${Math.round(su * 100)}% · R ${msFmt(r * 1000)}`;
        const hold = Math.max(0.15, (a + d + r) * 0.35);
        const tot = a + d + r + hold;
        const x = (t) => 4 + (t / tot) * (W - 8);
        const y = (l) => 4 + (1 - l) * (H - 8);
        const pts = [[0, 0], [a, 1], [a + d, su], [a + d + hold, su], [a + d + hold + r, 0]];
        const path = pts.map(([t, l], i) => (i ? 'L' : 'M') + x(t).toFixed(1) + ' ' + y(l).toFixed(1)).join(' ');
        pic.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="sv-env-svg" aria-hidden="true"><path d="${path} Z" class="sv-env-fill"/><path d="${path}" class="sv-env-line"/>${pts.slice(1, 4).map(([t, l]) => `<circle cx="${x(t).toFixed(1)}" cy="${y(l).toFixed(1)}" r="2.6"/>`).join('')}</svg>`;
      };
      paint();
      const put = (k, n, def) => { set(k, n, def); paint(); };
      wrap.append(slider('Attack', Math.round(v('attack') * 1000), 0, 2000, msFmt, (n) => put('attack', n / 1000, defs.attack), 'Fade in: how long the sound takes to reach full level', Math.round(defs.attack * 1000)));
      wrap.append(slider('Decay', Math.round(v('decay') * 1000), 5, 4000, msFmt, (n) => put('decay', n / 1000, defs.decay), 'How long it takes to fall from full level to the sustain level', Math.round(defs.decay * 1000)));
      wrap.append(slider('Sustain', Math.round(v('sustain') * 100), 0, 100, pct, (n) => put('sustain', n / 100, defs.sustain), 'The level it stays at while it plays (100% = no fall, 0% = it dies away)', 100));
      wrap.append(slider('Release', Math.round(v('release') * 1000), 4, 4000, msFmt, (n) => put('release', n / 1000, defs.release), 'Fade out when the key or pad is let go', Math.round(defs.release * 1000)));
      return wrap;
    };

    if (chop && S.smpTab === 'pad') {
      const sl = s.slices || [0];
      const i = clamp(S.smpPad, 0, sl.length - 1);
      S.smpPad = i;
      s.pads = s.pads || {};
      const pd = s.pads[i] || {};
      const len = buf ? ((i + 1 < sl.length ? sl[i + 1] : buf.duration) - sl[i]) : 0;
      const h = el('div', 'sv-edit-head');
      const sw = el('button', 'sv-swatch');
      sw.style.background = padColor(s, i);
      sw.title = 'Change the pad colour';
      sw.addEventListener('click', () => MV.change(() => { s.pads[i] = { ...(s.pads[i] || {}), color: ((pd.color != null ? pd.color : i) + 1) % PAD_COLORS.length }; }));
      h.append(sw, el('b', null, 'Pad ' + (i + 1)), el('span', null, `${len.toFixed(2)} s · key ${PAD_KEYS[i % 16].toUpperCase()}${sl.length > 16 ? (i < 16 ? ' (bank A)' : ' (bank B)') : ''}`));
      box.append(h);

      const setPad = (k, v, def) => {
        s.pads = s.pads || {};
        const cur = { ...(s.pads[i] || {}) };
        if (v === undefined || v === def || v === false) delete cur[k]; else cur[k] = v;
        if (Object.keys(cur).length) s.pads[i] = cur; else delete s.pads[i];
      };
      box.append(seg('Play', MODES.map(([v, l, tip]) => [v, l, tip]), pd.mode || (s.gate ? 'hold' : 'oneshot'), (v) => setPad('mode', v, 'oneshot')));
      if (adv) box.append(seg('Choke', [[0, 'Off', 'Pads do not cut each other'], [1, '1'], [2, '2'], [3, '3'], [4, '4']], pd.choke || 0, (v) => setPad('choke', v, 0)));
      box.append(slider('Volume', pd.gain == null ? 100 : Math.round(pd.gain * 100), 0, 150, pct, (v) => setPad('gain', v / 100, 1), null, 100));
      if (adv) box.append(slider('Pan', Math.round((pd.pan || 0) * 100), -100, 100, panFmt, (v) => setPad('pan', v / 100, 0)));
      box.append(stepper('Pitch', pd.pitch || 0, -24, 24, ' st', (v) => setPad('pitch', v, 0)));
      if (adv) box.append(slider('Fine', pd.fine || 0, -50, 50, (v) => (v > 0 ? '+' : '') + v + ' c', (v) => setPad('fine', v, 0), 'Fine tuning in cents'));
      if (adv) box.append(slider('Filter', Math.round((pd.filter || 0) * 100), -100, 100, filterFmt, (v) => setPad('filter', v / 100, 0), 'DJ filter: left = low-pass (darker), right = high-pass (thinner)'));
      if (adv && pd.filter) box.append(slider('Reso', Math.round((pd.reso || 0) * 100), 0, 100, pct, (v) => setPad('reso', v / 100, 0), 'Filter resonance'));
      box.append(slider('Length', Math.round((pd.len == null ? 1 : pd.len) * 100), 5, 100, pct, (v) => setPad('len', v / 100, 1), 'Shortens the slice so the next hit does not bleed in', 100));
      const tg = el('div', 'sv-toggles');
      tg.append(toggle('Reverse', !!pd.rev, 'Play this slice backwards', (v) => setPad('rev', v)));
      box.append(tg);
      const relDef = (pd.mode || (s.gate ? 'hold' : 'oneshot')) === 'oneshot' ? 0.03 : 0.08;
      box.append(envBlock(() => s.pads && s.pads[i], (k, v, def) => setPad(k, v, def), { attack: 0, decay: 0.3, sustain: 1, release: relDef }));
      inUse([['choke', 'Choke'], ['pan', 'Pan'], ['fine', 'Fine'], ['filter', 'Filter']].filter(([k]) => pd[k] != null && pd[k] !== 0).map(([, l]) => l));
      const acts = el('div', 'sv-acts');
      const play = btn('Play', '', 'play');
      play.addEventListener('click', () => S.player.previewNote(S.P, t, MV.SLICE_BASE + i, 0.8));
      const save = btn('Save as sound', '', 'save', 'Saves this slice to My sounds so you can use it anywhere');
      save.addEventListener('click', () => saveSlice(t, i));
      const split = el('button', 'btn', 'Split');
      split.title = 'Cut this slice in two';
      split.disabled = !buf || sl.length >= MAX_SLICES || len < 0.04;
      split.addEventListener('click', () => {
        let mid = sl[i] + len / 2;
        if (s.snapZero !== false && buf) mid = MV.analysis.snapZero(buf, mid);
        mid = r4(mid);
        MV.change(() => { s.slices = [...s.slices, mid].sort((a, b) => a - b); s.pads = shiftPads(s.pads, i + 1, 1); });
      });
      const merge = el('button', 'btn', 'Join');
      merge.title = 'Join this slice with the one before it';
      merge.disabled = i === 0;
      merge.addEventListener('click', () => {
        MV.change(() => { s.slices.splice(i, 1); s.pads = shiftPads(s.pads, i, -1); S.smpPad = i - 1; });
      });
      const more = el('button', 'btn icon-only');
      more.innerHTML = MV.icon('more', 16);
      more.title = 'Copy, paste, use on all pads…';
      more.addEventListener('click', () => padMenu(t, i, more));
      acts.append(play, save, split, merge, more);
      box.append(acts);
      return;
    }

    // Hela ljudet
    const g = el('div', 'sv-edit-head');
    g.append(el('b', null, 'Whole sound'));
    box.append(g);
    box.append(stepper('Pitch', s.pitch || 0, -24, 24, ' st', (v) => { s.pitch = v; }));
    box.append(slider('Volume', Math.round((s.gain == null ? 1 : s.gain) * 100), 0, 150, pct, (v) => { s.gain = v / 100; }, null, 100));
    if (adv) box.append(slider('Lo-fi', Math.round((s.lofi || 0) * 100), 0, 100, (v) => (v < 2 ? 'Off' : pct(v)), (v) => { s.lofi = v / 100; }, 'Old-sampler crunch: fewer bits, lower sample rate and a little drive'));
    if (adv) box.append(slider('Velocity', Math.round((s.velSens == null ? 0.6 : s.velSens) * 100), 0, 100, pct, (v) => { s.velSens = v / 100; }, 'How much softer hits get quieter (0% = every hit is equally loud)', 60));
    if (!chop) box.append(envBlock(() => s, (k, v, def) => { if (v === def) delete s[k]; else s[k] = v; }, { attack: 0.003, decay: 0.3, sustain: 1, release: 0.15 }));
    if (chop) {
      box.append(seg('Voices', [[false, 'Poly', 'Slices can ring over each other'], [true, 'Mono', 'A new hit cuts the one playing (classic MPC chop sound)']], !!s.mono, (v) => { s.mono = v; }));
    } else if (adv) {
      box.append(slider('Filter', Math.round((s.filter || 0) * 100), -100, 100, filterFmt, (v) => { s.filter = v / 100; }, 'Left = low-pass, right = high-pass'));
      const sel = el('select');
      for (let m = 36; m <= 84; m++) sel.append(new Option('Root ' + NOTE(m), m));
      sel.value = String(s.root || 60);
      sel.title = 'The key that plays the sound at its original pitch';
      sel.addEventListener('change', () => MV.change(() => { s.root = Number(sel.value); }));
      const rr = el('div', 'sv-row');
      rr.append(el('span', 'sv-lbl', 'Root'), sel);
      box.append(rr);
    }
    const tg2 = el('div', 'sv-toggles');
    if (chop) { if (adv) tg2.append(toggle('Snap to zero', s.snapZero !== false, 'Markers snap to the nearest zero crossing so slices start without clicks', (v) => { s.snapZero = v; })); }
    else tg2.append(toggle('Loop', !!s.keyLoop, 'Loop the sound while a key is held', (v) => { s.keyLoop = v; }));
    box.append(tg2);
    inUse([[s.lofi > 0.02, 'Lo-fi'], [s.velSens != null && Math.abs(s.velSens - 0.6) > 0.01, 'Velocity'], [!chop && s.filter, 'Filter'], [chop && s.snapZero === false, 'Snap to zero']].filter(([on]) => on).map(([, l]) => l));
  }
  function markPadTags() { /* taggarna uppdateras vid nästa ritning av pads */ }

  // Flytta padinställningar när en bit läggs till eller tas bort
  function shiftPads(pads, from, d) {
    const out = {};
    for (const [k, v] of Object.entries(pads || {})) {
      const i = Number(k);
      if (i < from) out[i] = v;
      else if (d < 0 && i === from) continue;
      else out[i + d] = v;
    }
    return out;
  }

  function setupDrop(root, t) {
    root.ondragover = (e) => {
      const ok = e.dataTransfer.types.includes('application/x-mv-sound') || e.dataTransfer.types.includes('Files');
      if (ok) { e.preventDefault(); root.classList.add('drop'); }
    };
    root.ondragleave = (e) => { if (e.target === root || !root.contains(e.relatedTarget)) root.classList.remove('drop'); };
    root.ondrop = async (e) => {
      root.classList.remove('drop');
      e.preventDefault();
      const json = e.dataTransfer.getData('application/x-mv-sound');
      if (json) {
        const item = JSON.parse(json);
        if (item.type === 'midi' || item.type === 'instrument') { MV.toast('Drop a sound (not MIDI or an instrument) on the sampler'); return; }
        await MV.loadIntoSampler(t || ensureTrack(), item);
        return;
      }
      if (e.dataTransfer.files && e.dataTransfer.files.length) {
        const items = await MV.importFiles(e.dataTransfer.files);
        if (items && items.length) await MV.loadIntoSampler(t || ensureTrack(), items[0]);
      }
    };
  }

  function setupWave(cv, t) {
    const s = t.sampler;
    const timeAt = (e) => {
      const r = cv.getBoundingClientRect();
      const buf = MV.getBuffer(s.path);
      const dur = buf ? buf.duration : 1;
      const { a, span } = buf ? viewRange(buf) : { a: 0, span: 1 };
      const sec = clamp(a + ((e.clientX - r.left) / r.width) * span, 0, dur);
      return { sec, px: e.clientX - r.left, w: r.width, dur, a, span, buf };
    };
    const markerAt = (px, w, a, span) => {
      const sl = s.slices || [];
      for (let i = 1; i < sl.length; i++) if (Math.abs(((sl[i] - a) / span) * w - px) < 8) return i;
      return -1;
    };
    const sliceAt = (sec) => {
      const sl = s.slices || [0];
      let i = 0;
      while (i + 1 < sl.length && sl[i + 1] <= sec) i++;
      return i;
    };
    const snap = (buf, sec) => (s.snapZero === false || !buf ? r4(sec) : r4(MV.analysis.snapZero(buf, sec)));
    cv.addEventListener('wheel', (e) => {
      const { sec, buf } = timeAt(e);
      if (!buf) return;
      if (e.ctrlKey) {
        e.preventDefault();
        const z = clamp((view.zoom || 1) * MV.wheelZoom(e.deltaY, e, 1.25), 1, 64);
        const r = cv.getBoundingClientRect();
        const frac = (e.clientX - r.left) / r.width;
        view.zoom = z;
        view.offset = sec - (buf.duration / z) * frac;
        draw();
      } else if ((view.zoom || 1) > 1) {
        e.preventDefault();
        const span = buf.duration / view.zoom;
        const d = ((e.deltaX || e.deltaY) / 400) * span;
        // a trackpad's small steps go straight through; a wheel notch glides there over a few frames
        if (e.deltaMode === 0 && Math.abs(e.deltaX || e.deltaY) < 40) { view.offset = (view.offset || 0) + d; view.glideTo = null; draw(); return; }
        view.glideTo = clamp((view.glideTo != null ? view.glideTo : (view.offset || 0)) + d, 0, Math.max(0, buf.duration - span));
        if (!view.glideRaf) {
          const step = () => {
            if (view.glideTo == null) { view.glideRaf = 0; return; }
            const left = view.glideTo - (view.offset || 0);
            if (Math.abs(left) < span / 2000) { view.offset = view.glideTo; view.glideTo = null; view.glideRaf = 0; draw(); return; }
            view.offset = (view.offset || 0) + left * 0.3;
            draw();
            view.glideRaf = requestAnimationFrame(step);
          };
          view.glideRaf = requestAnimationFrame(step);
        }
      }
    }, { passive: false });
    cv.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (s.mode !== 'chop') return;
      const { px, w, a, span } = timeAt(e);
      const m = markerAt(px, w, a, span);
      if (m > 0) MV.change(() => { s.slices.splice(m, 1); s.pads = shiftPads(s.pads, m, -1); });
    });
    cv.addEventListener('dblclick', (e) => {
      if (s.mode !== 'chop' || onScrollbar(e)) return;
      const { sec, px, w, a, span, buf } = timeAt(e);
      const m = markerAt(px, w, a, span);
      if (m > 0) { MV.change(() => { s.slices.splice(m, 1); s.pads = shiftPads(s.pads, m, -1); }); return; }
      if (sec < 0.01 || (s.slices || []).length >= MAX_SLICES) return;
      const at = snap(buf, sec);
      const i = sliceAt(sec);
      MV.change(() => { s.slices = [...s.slices, at].sort((x, y) => x - y); s.pads = shiftPads(s.pads, i + 1, 1); });
    });
    // the scrollbar along the bottom when zoomed in: hover, drag the thumb, click the track to jump
    const onScrollbar = (e) => {
      const buf = MV.getBuffer(s.path);
      if (!buf || (view.zoom || 1) <= 1) return null;
      const r = cv.getBoundingClientRect();
      const { a, span } = viewRange(buf);
      const sb = scrollGeom(r.width, r.height, span, a, buf.duration);
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (y < sb.y - 5 || y > r.height) return null;
      return { sb, x, buf, span, onThumb: x >= sb.bx - 2 && x <= sb.bx + sb.bw + 2 };
    };
    cv.addEventListener('mousemove', (e) => {
      const hit = onScrollbar(e);
      if (!!hit !== !!view.sbHover) { view.sbHover = !!hit; draw(); }
      if (hit) { cv.style.cursor = hit.onThumb ? 'grab' : 'pointer'; return; }
      if (s.mode !== 'chop') { cv.style.cursor = ''; return; }
      const { px, w, a, span } = timeAt(e);
      cv.style.cursor = markerAt(px, w, a, span) > 0 ? 'ew-resize' : 'pointer';
    });
    // drag across the waveform (not on a marker) to select a part
    const selectDrag = (e, startSec, a, span, dur) => {
      const x0 = e.clientX;
      let selecting = false;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
      const move = (ev) => {
        if (!selecting && Math.abs(ev.clientX - x0) < 6) return;
        selecting = true;
        const r = cv.getBoundingClientRect();
        const cur = clamp(a + ((ev.clientX - r.left) / r.width) * span, 0, dur);
        view.sel = { a: Math.min(startSec, cur), b: Math.max(startSec, cur) };
        draw();
        updateSelBar();
      };
      const up = () => {
        cv.removeEventListener('pointermove', move);
        cv.removeEventListener('pointerup', up);
        if (!view) return;
        if (!selecting && view.sel) view.sel = null;
        else if (view.sel && view.sel.b - view.sel.a < 0.05) view.sel = null;
        draw();
        updateSelBar();
        // Basic step 2 (Select) is done once a part of the waveform has been picked
        if (view.sel && !S.smpSelected) { S.smpSelected = true; refreshSteps(); }
      };
      cv.addEventListener('pointermove', move);
      cv.addEventListener('pointerup', up);
    };
    cv.addEventListener('mouseleave', () => { if (view && view.sbHover && !view.sbDrag) { view.sbHover = false; draw(); } });
    cv.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const hit = onScrollbar(e);
      if (hit) {
        e.preventDefault();
        const { sb, buf, span } = hit;
        const dur = buf.duration;
        // the thumb follows the pointer; a click on the track first centres the thumb there
        const grab = hit.onThumb ? hit.x - sb.bx : sb.bw / 2;
        const to = (x) => {
          const f = clamp((x - grab - sb.x0) / Math.max(1, sb.tw - sb.bw), 0, 1);
          view.offset = f * Math.max(0, dur - span);
          draw();
        };
        view.sbDrag = true;
        cv.style.cursor = 'grabbing';
        if (!hit.onThumb) to(hit.x);
        cv.setPointerCapture(e.pointerId);
        const move = (ev) => to(ev.clientX - cv.getBoundingClientRect().left);
        const up = () => {
          cv.removeEventListener('pointermove', move);
          cv.removeEventListener('pointerup', up);
          cv.removeEventListener('pointercancel', up);
          if (!view) return;
          view.sbDrag = false;
          cv.style.cursor = 'grab';
          draw();
        };
        cv.addEventListener('pointermove', move);
        cv.addEventListener('pointerup', up);
        cv.addEventListener('pointercancel', up);
        return;
      }
      const { sec, px, w, a, span, dur, buf } = timeAt(e);
      if (s.mode !== 'chop') {
        S.player.previewNote(S.P, t, s.root || 60, 0.8);
        if (buf) selectDrag(e, sec, a, span, dur);
        return;
      }
      const m = markerAt(px, w, a, span);
      if (m > 0) {
        const before = MV.snapshot();
        cv.setPointerCapture(e.pointerId);
        const move = (ev) => {
          const r = cv.getBoundingClientRect();
          const x = clamp(a + ((ev.clientX - r.left) / r.width) * span, s.slices[m - 1] + 0.01, (m + 1 < s.slices.length ? s.slices[m + 1] : dur) - 0.01);
          s.slices[m] = ev.altKey ? r4(x) : snap(buf, x);
          draw();
        };
        const up = () => {
          cv.removeEventListener('pointermove', move);
          cv.removeEventListener('pointerup', up);
          MV.commit(before);
          if (MV.updateTitle) MV.updateTitle();
          if (S.player.G) S.player.G.sync();
          renderEdit(t);
        };
        cv.addEventListener('pointermove', move);
        cv.addEventListener('pointerup', up);
        return;
      }
      const i = sliceAt(sec);
      if (buf) selectDrag(e, sec, a, span, dur);
      if (i >= 16 && S.smpBank === 0) { S.smpBank = 1; S.smpPad = i; MV.renderSampler(); }
      else if (i < 16 && S.smpBank === 1) { S.smpBank = 0; S.smpPad = i; MV.renderSampler(); }
      S.smpPad = i;
      S.player.previewNote(S.P, t, MV.SLICE_BASE + i, 0.6);
      lightPad(i);
      markSelected();
      renderEdit(t);
    });
    new ResizeObserver(() => { if (view && view.cv === cv) { view.peaks = null; draw(); } }).observe(cv);
  }
})(window.MV);
