'use strict';
// Ljudmotorn: mixer-graf, synth-röster, schemaläggning och export.
// Samma kod används för uppspelning (AudioContext) och export (OfflineAudioContext).

(function (MV) {
  const SPB = MV.SPB;
  const buffers = new Map(); // lagrad sökväg -> AudioBuffer
  const loading = new Map();

  let decodeCtx = null;
  function getDecodeCtx() {
    if (!decodeCtx) decodeCtx = new (window.AudioContext || window.webkitAudioContext)();
    return decodeCtx;
  }

  // Avkodade ljud sparas i minnet. Ljud som låten använder behålls alltid; övriga (t.ex. förhandslyssning
  // i ett stort bibliotek) rensas när minnet blir fullt.
  const pinned = new Set();
  const projectPinned = new Set(); // everything the song uses: never evicted
  let cacheBytes = 0;
  const CACHE_LIMIT = 450 * 1024 * 1024;
  const sizeOf = (b) => b.length * b.numberOfChannels * 4;
  function remember(stored, buf) {
    if (buffers.has(stored)) cacheBytes -= sizeOf(buffers.get(stored));
    buffers.set(stored, buf);
    cacheBytes += sizeOf(buf);
    if (cacheBytes > CACHE_LIMIT) {
      for (const [k, b] of buffers) {
        if (cacheBytes <= CACHE_LIMIT * 0.8) break;
        if (pinned.has(k) || projectPinned.has(k)) continue;
        buffers.delete(k);
        cacheBytes -= sizeOf(b);
      }
    }
  }
  MV.audioCtx = () => getDecodeCtx();

  // ---------- Samplermotorn (AudioWorklet) ----------
  // Samplerspåren spelas på ljudtråden: sampelexakt, utan klick och utan att skärmen påverkar timingen.
  // Om något går fel används den gamla motorn som reserv.
  const workletLoads = new WeakMap();
  MV.initWorklet = (ctx) => {
    if (!ctx.audioWorklet || MV.useWorklet === false) return Promise.resolve(false);
    if (!workletLoads.has(ctx)) {
      workletLoads.set(ctx, ctx.audioWorklet.addModule('sampler-worklet.js').then(() => { ctx.__mvWorklet = true; return true; }, (e) => { console.warn('worklet', e); return false; }));
    }
    return workletLoads.get(ctx);
  };
  const NAMES12 = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#', Cb: 'B', Fb: 'E' };
  const keyRoot = (k) => {
    const m = /^([A-G])([#b])?/.exec(String(k || ''));
    if (!m) return -1;
    const n = m[2] === 'b' ? FLAT[m[1] + 'b'] || m[1] : m[1] + (m[2] || '');
    return NAMES12.indexOf(n);
  };
  const isMinor = (k) => {
    const x = String(k || '').trim();
    return /minor|moll/i.test(x) || /^[A-G]#?m$/.test(x) || /^[A-G]#?\s?min$/i.test(x);
  };
  // Hur många halvtoner ljudet ska flyttas för att passa låtens tonart (−6…+5)
  MV.keyShift = (from, to) => {
    const a = keyRoot(from), b = keyRoot(to);
    if (a < 0 || b < 0) return 0;
    // jämför via parallelltonart när den ena är dur och den andra moll
    let ra = a, rb = b;
    if (isMinor(from) && !isMinor(to)) ra = (a + 3) % 12;
    if (!isMinor(from) && isMinor(to)) rb = (b + 3) % 12;
    let d = (rb - ra + 12) % 12;
    if (d > 5) d -= 12;
    return d;
  };
  // Ljudets tempo-faktor och tonhöjdsändring när samplern följer låten
  MV.samplerSync = (s, P) => {
    const out = { speed: 1, stretch: 1, pitch: 0 };
    if (s.sync && s.sync !== 'off' && s.bpm && Math.abs(P.bpm / s.bpm - 1) > 0.002) {
      out.speed = P.bpm / s.bpm;
      if (s.sync === 'repitch') out.pitch += 12 * Math.log2(out.speed);
      else out.stretch = Math.round((s.bpm / P.bpm) * 10000) / 10000;
    }
    if (s.matchKey && s.key && P.key) out.pitch += MV.keyShift(s.key, P.key);
    return out;
  };
  // Bygger allt rösterna behöver: bitarna i sekunder och varje pads inställningar
  MV.samplerCfg = (t, P) => {
    const s = t.sampler;
    const base = MV.getBuffer(s.path);
    if (!base) return null;
    const sy = MV.samplerSync(s, P);
    let buf = base, id = s.path, scale = 1, pitchAdd = (s.pitch || 0) + sy.pitch;
    if (sy.stretch !== 1) {
      const sb = MV.getStretched(s.path, sy.stretch);
      if (sb) { buf = sb; id = s.path + '|' + sy.stretch.toFixed(4); scale = sy.stretch; }
      else { queueStretch(s.path, sy.stretch); pitchAdd += 12 * Math.log2(sy.speed); }
    }
    const sl = s.slices && s.slices.length ? s.slices : [0];
    const pads = sl.map((st, i) => {
      const pd = (s.pads && s.pads[i]) || {};
      const a = st * scale;
      let b = (i + 1 < sl.length ? sl[i + 1] : base.duration) * scale;
      if (pd.len != null && pd.len < 1) b = a + (b - a) * Math.max(0.03, pd.len);
      const mode = pd.mode || (s.gate ? 'hold' : 'oneshot');
      return {
        start: a, end: b, gain: pd.gain == null ? 1 : pd.gain, pan: pd.pan || 0,
        pitch: pitchAdd + (pd.pitch || 0) + (pd.fine || 0) / 100, rev: !!s.reverse !== !!pd.rev,
        mode, thru: mode === 'thru', attack: pd.attack == null ? 0.0015 : pd.attack,
        release: pd.release == null ? (mode === 'hold' || mode === 'loop' ? 0.08 : 0.03) : pd.release,
        decay: pd.decay == null ? 0.3 : pd.decay, sustain: pd.sustain == null ? 1 : pd.sustain,
        filter: pd.filter || 0, reso: pd.reso || 0, choke: pd.choke || 0,
      };
    });
    const keys = {
      start: 0, end: buf.duration, gain: 1, pan: 0, pitch: pitchAdd, rev: !!s.reverse,
      mode: s.keyLoop ? 'loop' : 'hold', attack: s.attack == null ? 0.003 : s.attack, release: s.release == null ? 0.15 : s.release,
      decay: s.decay == null ? 0.3 : s.decay, sustain: s.sustain == null ? 1 : s.sustain,
      filter: s.filter || 0, reso: s.reso || 0, choke: 0,
    };
    return {
      cfg: { mode: s.mode, base: MV.SLICE_BASE, root: s.root || 60, pads, keys, mono: !!s.mono, velSens: s.velSens == null ? 0.6 : s.velSens, gain: s.gain == null ? 1 : s.gain, lofi: s.lofi || 0, sample: id },
      sample: { id, buf },
    };
  };
  const chans = (buf) => { const out = []; for (let c = 0; c < Math.min(2, buf.numberOfChannels); c++) out.push(buf.getChannelData(c).slice()); return out; };
  let voiceId = 0;
  MV.pinBuffers = (paths) => { pinned.clear(); paths.forEach((p) => pinned.add(p)); };

  // Avkodar en fil utan att spara den (för analys av hela ljudpaket)
  MV.decodeFile = async function (stored) {
    const bytes = await window.api.readSound(MV.resolvePath(stored));
    const u8 = ArrayBuffer.isView(bytes) ? bytes : new Uint8Array(bytes);
    return getDecodeCtx().decodeAudioData(u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength));
  };

  MV.loadBuffer = async function (stored) {
    if (!stored) return null;
    if (buffers.has(stored)) {
      const b = buffers.get(stored);
      buffers.delete(stored);
      buffers.set(stored, b);
      return b;
    }
    if (loading.has(stored)) return loading.get(stored);
    const pr = (async () => {
      // a mix of stems (sampler) is built from the stem files
      if (MV.stems && MV.stems.isMixPath(stored)) {
        const mix = await MV.stems.buildMix(stored);
        remember(stored, mix);
        return mix;
      }
      const bytes = await window.api.readSound(MV.resolvePath(stored));
      const u8 = ArrayBuffer.isView(bytes) ? bytes : new Uint8Array(bytes);
      const ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
      const buf = await getDecodeCtx().decodeAudioData(ab);
      remember(stored, buf);
      return buf;
    })();
    pr.then(() => { if (MV.onSoundReady) MV.onSoundReady(stored); }, () => {});
    loading.set(stored, pr);
    try {
      return await pr;
    } finally {
      // klart (eller fel): nästa gång läses filen från cachen, eller på nytt om den har rensats
      loading.delete(stored);
    }
  };
  MV.pinBuffer = (p) => { if (p) pinned.add(p); };
  // The sounds the song uses stay in memory (called after every change)
  MV.projectPaths = (P) => {
    const out = new Set();
    for (const t of (P && P.tracks) || []) {
      if (t.kit) t.kit.forEach((k) => k.path && out.add(k.path));
      if (t.type === 'audio') t.clips.forEach((c) => c.path && out.add(c.path));
      if (t.type === 'sampler' && t.sampler && t.sampler.mode !== 'multi' && t.sampler.path) out.add(t.sampler.path);
    }
    return out;
  };
  MV.pinProject = (P) => {
    projectPinned.clear();
    for (const p of MV.projectPaths(P)) projectPinned.add(p);
    // stretched copies of sounds the song no longer uses can go
    for (const k of [...stretched.keys()]) if (!projectPinned.has(k.slice(0, k.lastIndexOf('|')))) { stretchedBytes -= sizeOf(stretched.get(k)); stretched.delete(k); }
    for (const k of [...reversedCache.keys()]) if (!projectPinned.has(k)) reversedCache.delete(k);
  };
  MV.unpinBuffer = (p) => { pinned.delete(p); };
  MV.getBuffer = (stored) => buffers.get(stored) || null;
  // a sound that was copied (Collect All and Save): the new path plays the same, already loaded sound
  MV.aliasBuffer = (from, to) => { const b = buffers.get(from); if (b && !buffers.has(to)) buffers.set(to, b); };

  MV.preloadProject = async function (P) {
    const paths = new Set();
    const insts = new Set();
    for (const t of P.tracks) {
      if (t.kit) t.kit.forEach((k) => paths.add(k.path));
      if (t.type === 'audio') t.clips.forEach((c) => paths.add(c.path));
      if (t.type === 'sampler' && t.sampler) {
        if (t.sampler.mode === 'multi' && t.sampler.inst) insts.add(t.sampler.inst);
        else if (t.sampler.path) paths.add(t.sampler.path);
      }
    }
    const missing = [];
    MV.pinBuffers([...paths]);
    await Promise.all([...paths].map(async (p) => {
      try { await MV.loadBuffer(p); } catch (e) { missing.push(p); }
    }));
    for (const i of insts) {
      try { await MV.loadInstrument(i); } catch (e) { missing.push(i); }
    }
    MV.prepareStretches(P);
    return missing;
  };

  // ---------- Instrument med flera samplingar (.mvinst.json) ----------
  const instruments = new Map();
  const instLoading = new Map();
  MV.getInstrument = (stored) => instruments.get(stored) || null;
  MV.loadInstrument = async function (stored) {
    if (instruments.has(stored)) return instruments.get(stored);
    if (instLoading.has(stored)) return instLoading.get(stored);
    const pr = (async () => {
      const bytes = await window.api.readSound(MV.resolvePath(stored));
      const u8 = ArrayBuffer.isView(bytes) ? bytes : new Uint8Array(bytes);
      const def = JSON.parse(new TextDecoder().decode(u8));
      const dir = stored.slice(0, stored.lastIndexOf('/') + 1);
      const zones = [];
      await Promise.all((def.zones || []).map(async (z) => {
        try {
          const buf = await MV.loadBuffer(dir + z.file);
          pinned.add(dir + z.file);
          zones.push({ ...z, buf });
        } catch (e) { /* saknad sampling hoppas över */ }
      }));
      zones.sort((a, b) => a.key - b.key);
      const inst = { def, zones };
      instruments.set(stored, inst);
      return inst;
    })();
    instLoading.set(stored, pr);
    try { return await pr; } finally { instLoading.delete(stored); }
  };
  function pickZone(inst, midi, vel) {
    const v = Math.round((vel == null ? 0.8 : vel) * 127);
    let cands = inst.zones.filter((z) => midi >= (z.lo ?? z.key) && midi <= (z.hi ?? z.key));
    if (!cands.length) {
      let best = null, bd = 1e9;
      for (const z of inst.zones) { const d = Math.abs(z.key - midi); if (d < bd) { bd = d; best = z; } }
      cands = best ? inst.zones.filter((z) => z.key === best.key) : [];
    }
    const inVel = cands.filter((z) => v >= (z.vlo ?? 0) && v <= (z.vhi ?? 127));
    const pool = inVel.length ? inVel : cands;
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
  }

  // ---------- Bakvända buffrar och tidsstretch ----------
  const reversedCache = new Map();
  MV.getReversed = (stored) => {
    if (reversedCache.has(stored)) return reversedCache.get(stored);
    const b = MV.getBuffer(stored);
    if (!b) return null;
    const r = MV.analysis.reversed(getDecodeCtx(), b);
    reversedCache.set(stored, r);
    return r;
  };

  const stretched = new Map();
  let stretchedBytes = 0;
  const STRETCH_LIMIT = 700 * 1024 * 1024;
  function putStretched(k, b) {
    if (stretched.has(k)) stretchedBytes -= sizeOf(stretched.get(k));
    stretched.set(k, b);
    stretchedBytes += sizeOf(b);
    for (const [key, v] of stretched) {
      if (stretchedBytes <= STRETCH_LIMIT || stretched.size <= 1) break;
      if (key === k) continue;
      stretched.delete(key);
      stretchedBytes -= sizeOf(v);
    }
  }
  const stretchQueue = [];
  let stretching = false;
  const skey = (stored, ratio) => stored + '|' + ratio.toFixed(4);
  MV.getStretched = (stored, ratio) => stretched.get(skey(stored, ratio)) || null;
  function queueStretch(stored, ratio) {
    const k = skey(stored, ratio);
    if (stretched.has(k) || stretchQueue.some((q) => q.k === k)) return;
    stretchQueue.push({ k, stored, ratio });
    runStretchQueue();
  }
  async function runStretchQueue() {
    if (stretching) return;
    stretching = true;
    while (stretchQueue.length) {
      const job = stretchQueue.shift();
      const buf = MV.getBuffer(job.stored);
      if (!buf) continue;
      try {
        const out = await MV.analysis.timeStretchAsync(getDecodeCtx(), buf, job.ratio);
        putStretched(job.k, out);
        if (MV.onSoundReady) MV.onSoundReady(job.stored);
      } catch (e) { console.warn('stretch', e); }
    }
    stretching = false;
  }
  MV.stretchRatio = (c, bpm) => (c.origBpm || bpm) / bpm;
  MV.prepareStretches = (P) => {
    for (const t of P.tracks) {
      if (t.type === 'sampler' && t.sampler && t.sampler.mode !== 'multi' && t.sampler.path) {
        const ratio = MV.samplerSync(t.sampler, P).stretch;
        if (ratio !== 1) queueStretch(t.sampler.path, ratio);
      }
    }
    for (const t of P.tracks) {
      if (t.type !== 'audio') continue;
      for (const c of t.clips) {
        if (c.stretch && c.keepPitch !== false && Math.abs((c.origBpm || P.bpm) - P.bpm) > 0.01) queueStretch(c.path, MV.stretchRatio(c, P.bpm));
      }
    }
  };
  MV.stretchSync = (P) => {
    // samplerspår som följer låtens tempo med bibehållen tonhöjd
    for (const t of P.tracks) {
      if (t.type !== 'sampler' || !t.sampler || t.sampler.mode === 'multi' || !t.sampler.path) continue;
      const ratio = MV.samplerSync(t.sampler, P).stretch;
      if (ratio === 1) continue;
      const k = skey(t.sampler.path, ratio);
      const b = MV.getBuffer(t.sampler.path);
      if (b && !stretched.has(k)) putStretched(k, MV.analysis.timeStretch(getDecodeCtx(), b, ratio));
    }
    for (const t of P.tracks) {
      if (t.type !== 'audio') continue;
      for (const c of t.clips) {
        if (!c.stretch || c.keepPitch === false || Math.abs((c.origBpm || P.bpm) - P.bpm) <= 0.01) continue;
        const ratio = MV.stretchRatio(c, P.bpm);
        const k = skey(c.path, ratio);
        const b = MV.getBuffer(c.path);
        if (b && !stretched.has(k)) putStretched(k, MV.analysis.timeStretch(getDecodeCtx(), b, ratio));
      }
    }
  };

  function makeImpulse(ctx, seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let seed = ch ? 7919 : 104729;
      for (let i = 0; i < len; i++) {
        seed = (seed * 16807) % 2147483647;
        const n = (seed / 2147483647) * 2 - 1;
        d[i] = n * Math.pow(1 - i / len, decay);
      }
    }
    return ir;
  }

  // The soft ceiling: unchanged up to -1 dBFS, then bending smoothly towards 0.995 so that the
  // output never reaches full scale. Input beyond +-1 holds at the ends of the curve.
  let ceilingCache = null;
  MV.ceilingCurve = () => {
    if (ceilingCache) return ceilingCache;
    const n = 4097, knee = 0.89, top = 0.995;
    const c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      const ax = Math.abs(x);
      const y = ax <= knee ? ax : knee + (top - knee) * Math.tanh((ax - knee) / (top - knee));
      c[i] = Math.sign(x) * y;
    }
    ceilingCache = c;
    return c;
  };

  // ---------- Channel effects: defaults (old songs have none of these and sound as before) ----------
  MV.INSERTS = ['eq', 'comp', 'drive'];
  MV.eqOf = (t) => {
    const e = Object.assign({ lo: 0, mid: 0, hi: 0, hmid: 0, loF: 180, midF: 1000, midQ: 0.8, hmidF: 3000, hmidQ: 1, hiF: 6000, hp: 0 }, t && t.eq);
    return e;
  };
  MV.compOf = (t) => Object.assign({ on: false, thr: -18, ratio: 3, att: 0.01, rel: 0.15, makeup: 0 }, t && t.comp);
  MV.driveOf = (t) => Object.assign({ on: false, amt: 0.35, mix: 1 }, t && t.drive);
  MV.fxOrderOf = (t) => {
    const o = Array.isArray(t && t.fxOrder) ? t.fxOrder.filter((k) => MV.INSERTS.includes(k)) : [];
    for (const k of MV.INSERTS) if (!o.includes(k)) o.push(k);
    return o;
  };
  // drive: a soft tanh curve; amt 0 … 1 is from a light warmth to a strong saturation (the level is
  // kept about the same, so turning it up does not just make it louder)
  const driveCurves = new Map();
  MV.driveCurve = (amt) => {
    const k = Math.round(Math.max(0, Math.min(1, amt)) * 100) / 100;
    if (driveCurves.has(k)) return driveCurves.get(k);
    const n = 2049, c = new Float32Array(n), g = 1 + k * 14, norm = Math.tanh(g);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(g * x) / norm; }
    driveCurves.set(k, c);
    return c;
  };
  const lufsLoads = new WeakMap();
  MV.initLufs = (ctx) => {
    if (!ctx.audioWorklet) return Promise.resolve(false);
    if (!lufsLoads.has(ctx)) lufsLoads.set(ctx, ctx.audioWorklet.addModule('lufs-worklet.js').then(() => true, (e) => { console.warn('lufs', e); return false; }));
    return lufsLoads.get(ctx);
  };

  // ---------- Graf ----------
  class Graph {
    constructor(ctx, P, opts = {}) {
      this.autoLast = new Map();
      this.ctx = ctx;
      this.P = P;
      this.strips = new Map();
      this.sources = new Set();
      this.offline = !!opts.offline;
      this.smp = new Map(); // spår-id -> samplermotor
      this.useWorklet = !!ctx.__mvWorklet && MV.useWorklet !== false;

      this.masterIn = ctx.createGain();
      this.busStrips = new Map(); // bus id -> channel strip
      this.comp = ctx.createDynamicsCompressor();
      this.comp.threshold.value = -8;
      this.comp.knee.value = 6;
      this.comp.ratio.value = 8;
      this.comp.attack.value = 0.004;
      this.comp.release.value = 0.15;
      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = P.master;
      // the glue compressor can be switched off on the master (Master → Analyzer)
      this.glueOn = null;
      this.setGlue(!(P.masterFx && P.masterFx.glue === false));
      // Last in the chain, after the master volume: a limiter that holds peaks under -0.5 dBFS
      // (Chromium's compressor looks 6 ms ahead), then a soft ceiling that no sample can pass,
      // so neither playback nor an export ever clips.
      this.limiter = ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -1.5;
      this.limiter.knee.value = 0;
      this.limiter.ratio.value = 20;
      this.limiter.attack.value = 0.001;
      this.limiter.release.value = 0.08;
      this.ceiling = ctx.createWaveShaper();
      this.ceiling.curve = MV.ceilingCurve();
      this.ceiling.oversample = 'none';
      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.ceiling);
      this.out = this.ceiling;
      this.out.connect(ctx.destination);
      if (ctx.createAnalyser) {
        this.masterAn = ctx.createAnalyser();
        this.masterAn.fftSize = 1024;
        this.out.connect(this.masterAn);
        // left and right for the mixer's stereo meters
        if (!(typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext)) {
          const sp = ctx.createChannelSplitter(2);
          this.out.connect(sp);
          this.masterAnL = ctx.createAnalyser(); this.masterAnL.fftSize = 512;
          this.masterAnR = ctx.createAnalyser(); this.masterAnR.fftSize = 512;
          sp.connect(this.masterAnL, 0); sp.connect(this.masterAnR, 1);
        }
      }

      // Reverb-buss
      this.revIn = ctx.createGain();
      const conv = ctx.createConvolver();
      conv.buffer = makeImpulse(ctx, 2.6, 3.2);
      const revHp = ctx.createBiquadFilter();
      revHp.type = 'highpass';
      revHp.frequency.value = 280;
      this.revIn.connect(revHp);
      revHp.connect(conv);
      const revOut = ctx.createGain();
      revOut.gain.value = 0.9;
      conv.connect(revOut);
      revOut.connect(this.masterIn);

      // Delay-buss (punkterad åttondel)
      this.delIn = ctx.createGain();
      this.delay = ctx.createDelay(4);
      this.delFb = ctx.createGain();
      this.delFb.gain.value = 0.38;
      const delLp = ctx.createBiquadFilter();
      delLp.type = 'lowpass';
      delLp.frequency.value = 3200;
      this.delIn.connect(this.delay);
      this.delay.connect(delLp);
      delLp.connect(this.delFb);
      this.delFb.connect(this.delay);
      delLp.connect(this.masterIn);
      this.setTempo(P.bpm);

      // Metronom
      this.clickGain = ctx.createGain();
      this.clickGain.gain.value = 0.35;
      this.clickGain.connect(ctx.destination);

      this.sync();
    }

    setGlue(on) {
      if (this.glueOn === on) return;
      this.glueOn = on;
      try { this.masterIn.disconnect(); } catch (e) { /* first time */ }
      try { this.comp.disconnect(); } catch (e) { /* first time */ }
      if (on) { this.masterIn.connect(this.comp); this.comp.connect(this.masterGain); }
      else this.masterIn.connect(this.masterGain);
    }

    // loudness (EBU R128 / ITU BS.1770): an AudioWorklet measures the master output exactly
    startLoudness(onUpdate) {
      if (this.offline || !this.ctx.audioWorklet) return false;
      if (this.lufsNode) { this.lufsCb = onUpdate; return true; }
      this.lufsCb = onUpdate;
      MV.initLufs(this.ctx).then((ok) => {
        if (!ok || this.lufsNode) return;
        this.lufsNode = new AudioWorkletNode(this.ctx, 'mv-lufs', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' });
        this.lufsNode.port.onmessage = (e) => { this.lufs = e.data; if (this.lufsCb) this.lufsCb(e.data); };
        this.out.connect(this.lufsNode);
      });
      return true;
    }
    resetLoudness() { if (this.lufsNode) this.lufsNode.port.postMessage('reset'); this.lufs = null; }

    // a finer analyser for one channel's spectrum (the EQ window), made when first asked for
    spectrumOf(id) {
      const s = this.strips.get(id) || this.busStrips.get(id) || (id === 'master' ? { fader: this.out, master: true } : null);
      if (!s) return null;
      if (!s.spec) {
        s.spec = this.ctx.createAnalyser();
        s.spec.fftSize = 4096;
        s.spec.smoothingTimeConstant = 0.78;
        (s.master ? this.out : s.input).connect(s.spec);
        if (s.master) this.masterSpec = s.spec;
      }
      return s.spec;
    }
    // after a channel's EQ and inserts (what you hear from it)
    postSpectrumOf(id) {
      const s = this.strips.get(id) || this.busStrips.get(id);
      if (!s) return null;
      if (!s.post) { s.post = this.ctx.createAnalyser(); s.post.fftSize = 4096; s.post.smoothingTimeConstant = 0.78; s.flt.connect(s.post); s.sig = ''; this.applyMix(); } // the filter joins the chain, so the picture is after the EQ
      return s.post;
    }

    setTempo(bpm) {
      // glide to the new echo time (a jump makes the echoes click and warble)
      const v = (60 / bpm) * 0.75;
      const p = this.delay.delayTime;
      if (this.offline) { p.value = v; return; }
      p.cancelScheduledValues(this.ctx.currentTime);
      p.setTargetAtTime(v, this.ctx.currentTime, 0.06);
    }

    // Skapar/uppdaterar kanalremsor så de matchar projektets spår.
    sync() {
      const ids = new Set(this.P.tracks.map((t) => t.id));
      for (const [id, s] of this.strips) {
        if (!ids.has(id)) {
          s.fader.disconnect();
          this.strips.delete(id);
        }
      }
      for (const [id, r] of this.smp) {
        if (!ids.has(id)) { if (r.node) { try { r.node.disconnect(); } catch (e) { /* ok */ } } this.smp.delete(id); }
      }
      for (const t of this.P.tracks) {
        if (!this.strips.has(t.id)) this.strips.set(t.id, this.makeStrip());
      }
      // buses (groups): a channel strip each, out to the master
      const busIds = new Set((this.P.buses || []).map((b) => b.id));
      for (const [id, s] of this.busStrips) {
        if (!busIds.has(id)) { try { s.fader.disconnect(); s.input.disconnect(); } catch (e) { /* ok */ } this.busStrips.delete(id); }
      }
      for (const b of this.P.buses || []) if (!this.busStrips.has(b.id)) this.busStrips.set(b.id, this.makeStrip());
      this.applyMix();
    }

    makeStrip() {
      const ctx = this.ctx;
      const s = {
        input: ctx.createGain(),
        pump: ctx.createGain(),
        pan: ctx.createStereoPanner(),
        // parametric EQ: low cut, low shelf, two bells, high shelf (lo / mid / hi keep their old names)
        hp: ctx.createBiquadFilter(),
        lo: ctx.createBiquadFilter(),
        mid: ctx.createBiquadFilter(),
        hmid: ctx.createBiquadFilter(),
        hi: ctx.createBiquadFilter(),
        // compressor with make-up gain
        cmp: ctx.createDynamicsCompressor(),
        cmpOut: ctx.createGain(),
        // drive (warm saturation), mixed with the clean sound
        drvIn: ctx.createGain(),
        drvShape: ctx.createWaveShaper(),
        drvWet: ctx.createGain(),
        drvDry: ctx.createGain(),
        drvOut: ctx.createGain(),
        fader: ctx.createGain(),
        rev: ctx.createGain(),
        del: ctx.createGain(),
        // for automation: a filter that is wide open until a lane closes it, and a volume that
        // multiplies the fader (100% = the fader's level)
        flt: ctx.createBiquadFilter(),
        autoG: ctx.createGain(),
        sends: new Map(), // bus id -> gain (after the fader)
        dest: null,
        sig: '',
      };
      // a new channel starts silent and glides to its settings: a gain node starts at 1, so a new bus
      // or track sent its sound to the reverb and the echo at full level for a moment (a burst you
      // could hear when you added a bus while the song played), and a muted one was heard briefly
      s.fader.gain.value = 0; s.rev.gain.value = 0; s.del.gain.value = 0;
      s.flt.type = 'lowpass'; s.flt.frequency.value = MV.AUTO_FILTER_OPEN; s.flt.Q.value = 0.85;
      s.hp.type = 'highpass'; s.hp.frequency.value = 10; s.hp.Q.value = 0.707;
      s.lo.type = 'lowshelf'; s.lo.frequency.value = 180;
      s.mid.type = 'peaking'; s.mid.frequency.value = 1000; s.mid.Q.value = 0.8;
      s.hmid.type = 'peaking'; s.hmid.frequency.value = 3000; s.hmid.Q.value = 1;
      s.hi.type = 'highshelf'; s.hi.frequency.value = 6000;
      // the EQ bands are linked in wireInserts: a flat band is left out of the chain
      s.cmp.connect(s.cmpOut);
      s.drvIn.connect(s.drvDry); s.drvIn.connect(s.drvShape); s.drvShape.connect(s.drvWet);
      s.drvDry.connect(s.drvOut); s.drvWet.connect(s.drvOut);
      s.drvShape.oversample = '2x';
      s.flt.connect(s.pump);
      s.eqIn = ctx.createGain(); s.eqOut = ctx.createGain();
      s.pump.connect(s.pan);
      s.pan.connect(s.autoG);
      s.autoG.connect(s.fader);
      s.fader.connect(s.rev);
      s.fader.connect(s.del);
      s.rev.connect(this.revIn);
      s.del.connect(this.delIn);
      if (ctx.createAnalyser && !(typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext)) {
        s.an = ctx.createAnalyser();
        s.an.fftSize = 512;
        s.fader.connect(s.an);
        // left and right for the mixer's stereo meters
        const sp = ctx.createChannelSplitter(2);
        s.fader.connect(sp);
        s.anL = ctx.createAnalyser(); s.anL.fftSize = 512;
        s.anR = ctx.createAnalyser(); s.anR.fftSize = 512;
        sp.connect(s.anL, 0); sp.connect(s.anR, 1);
      }
      return s;
    }

    // the inserts in the channel's order: input → [EQ, Compressor, Drive in any order] → filter → …
    wireInserts(s, t) {
      const order = MV.fxOrderOf(t);
      const comp = MV.compOf(t), drive = MV.driveOf(t);
      // Only what does something is in the chain: an EQ band at 0 dB, a low cut that is off and the
      // automation filter of a track with no filter lane sound the same left out, and with many
      // tracks the filters were a large part of the work of the audio thread. The sound is the same.
      const eq = MV.eqOf(t);
      const bands = [eq.hp > 0 && s.hp, eq.lo && s.lo, eq.mid && s.mid, eq.hmid && s.hmid, eq.hi && s.hi].filter(Boolean);
      const fltOn = !!(MV.isAutomated && MV.isAutomated(t, 'filter')) || !!s.post || !!s.fltForce;
      const sig = order.join(',') + '|' + (comp.on ? 1 : 0) + (drive.on ? 1 : 0) + '|' + bands.map((b) => b === s.hp ? 'p' : b === s.lo ? 'l' : b === s.mid ? 'm' : b === s.hmid ? 'h' : 'i').join('') + '|' + (fltOn ? 1 : 0);
      if (s.sig === sig) return;
      s.sig = sig;
      for (const n of [s.input, s.eqIn, s.hp, s.lo, s.mid, s.hmid, s.hi, s.eqOut, s.cmpOut, s.drvOut]) { try { n.disconnect(); } catch (er) { /* not connected */ } }
      let e = s.eqIn;
      for (const b of bands) { e.connect(b); e = b; }
      e.connect(s.eqOut);
      const block = { eq: [s.eqIn, s.eqOut], comp: comp.on ? [s.cmp, s.cmpOut] : null, drive: drive.on ? [s.drvIn, s.drvOut] : null };
      let from = s.input;
      for (const k of order) { const b = block[k]; if (!b) continue; from.connect(b[0]); from = b[1]; }
      from.connect(fltOn ? s.flt : s.pump);
    }

    // where the channel goes: the master or a bus (a bus always goes to the master)
    route(s, destNode) {
      if (s.dest === destNode) return;
      if (s.dest) { try { s.fader.disconnect(s.dest); } catch (e) { /* ok */ } }
      s.fader.connect(destNode);
      s.dest = destNode;
    }

    // one channel's settings: EQ, inserts, sends, routing
    applyStrip(s, t, now) {
      this.wireInserts(s, t);
      const eq = MV.eqOf(t);
      const set = (p, v) => this.tgt(p, v, now);
      set(s.hp.frequency, eq.hp > 0 ? eq.hp : 10);
      set(s.lo.frequency, eq.loF); set(s.lo.gain, eq.lo);
      set(s.mid.frequency, eq.midF); set(s.mid.gain, eq.mid); set(s.mid.Q, eq.midQ);
      set(s.hmid.frequency, eq.hmidF); set(s.hmid.gain, eq.hmid); set(s.hmid.Q, eq.hmidQ);
      set(s.hi.frequency, eq.hiF); set(s.hi.gain, eq.hi);
      const c = MV.compOf(t);
      set(s.cmp.threshold, c.thr); set(s.cmp.ratio, c.ratio); set(s.cmp.knee, 0);
      set(s.cmp.attack, c.att); set(s.cmp.release, c.rel);
      // Chromium's compressor adds its own make-up gain: (1 / gain at 0 dBFS) ^ 0.6. With a hard knee
      // that is 0.6 × −threshold × (1 − 1/ratio) dB; it is taken off again, so only the make-up you
      // set is added
      const auto = 0.6 * -c.thr * (1 - 1 / c.ratio);
      set(s.cmpOut.gain, Math.pow(10, (c.makeup - auto) / 20));
      const d = MV.driveOf(t);
      if (s.drvAmt !== d.amt) { s.drvAmt = d.amt; s.drvShape.curve = MV.driveCurve(d.amt); }
      set(s.drvWet.gain, d.mix); set(s.drvDry.gain, 1 - d.mix);
      // sends to buses (after the fader)
      const want = t.sends || {};
      for (const [bid, g] of s.sends) {
        if (!(want[bid] > 0) || !this.busStrips.has(bid)) { try { g.disconnect(); } catch (e) { /* ok */ } s.sends.delete(bid); }
      }
      for (const bid of Object.keys(want)) {
        const bs = this.busStrips.get(bid);
        if (!bs || !(want[bid] > 0)) continue;
        let g = s.sends.get(bid);
        if (!g) { g = this.ctx.createGain(); g.gain.value = 0; s.fader.connect(g); g.connect(bs.input); s.sends.set(bid, g); }
        set(g.gain, Math.min(1, want[bid]));
      }
    }

    // a smooth change while playing; in an export every value holds from the first sample (a glide
    // from the defaults let muted tracks be heard for the first ~50 ms of a file)
    tgt(param, v, now) {
      if (this.offline) { param.cancelScheduledValues(0); param.setValueAtTime(v, 0); }
      else param.setTargetAtTime(v, now, 0.01);
    }

    applyMix() {
      const anySolo = this.P.tracks.some((t) => t.solo);
      const now = this.ctx.currentTime;
      for (const t of this.P.tracks) {
        const s = this.strips.get(t.id);
        if (!s) continue;
        const audible = !t.mute && (!anySolo || t.solo);
        this.tgt(s.fader.gain, audible ? t.vol : 0, now);
        // a parameter with an automation lane follows the lane; one without goes back to its setting
        const free = (k, param, v) => {
          if (MV.isAutomated(t, k)) return;
          const key = t.id + ':' + k;
          if (this.autoLast.has(key)) { param.cancelScheduledValues(now); this.autoLast.delete(key); }
          this.tgt(param, v, now);
        };
        free('pan', s.pan.pan, t.pan);
        free('reverb', s.rev.gain, t.reverb);
        free('delay', s.del.gain, t.delay * 0.8);
        free('vol', s.autoG.gain, 1);
        free('filter', s.flt.frequency, MV.AUTO_FILTER_OPEN);
        this.applyStrip(s, t, now);
        const bus = t.out && this.busStrips.get(t.out);
        this.route(s, bus ? bus.input : this.masterIn);
      }
      // buses: their own fader, pan, EQ and inserts; muted with M (a solo on a track never silences them)
      for (const b of this.P.buses || []) {
        const s = this.busStrips.get(b.id);
        if (!s) continue;
        this.tgt(s.fader.gain, b.mute ? 0 : b.vol, now);
        this.tgt(s.pan.pan, b.pan || 0, now);
        this.tgt(s.rev.gain, b.reverb || 0, now);
        this.tgt(s.del.gain, (b.delay || 0) * 0.8, now);
        this.applyStrip(s, b, now);
        this.route(s, this.masterIn);
      }
      const mf = this.P.masterFx || {};
      this.setGlue(mf.glue !== false);
      // the limiter's ceiling (−0.1 … −6 dBFS; the soft ceiling after it stays just under 0 dBFS)
      const ceil = Number.isFinite(mf.ceiling) ? Math.max(-6, Math.min(-0.1, mf.ceiling)) : -1;
      this.tgt(this.limiter.threshold, ceil - 0.5, now);
      this.tgt(this.masterGain.gain, this.P.master, now);
    }

    track(t) { return this.strips.get(t.id); }

    // stopped: every automated parameter takes its value at the playhead (so a preview or a played
    // note sounds the way the song does there), and the next start glides on from it
    holdAuto(step) {
      const now = this.ctx.currentTime;
      for (const t of this.P.tracks) {
        if (!t.auto) continue;
        const strip = this.strips.get(t.id);
        if (!strip) continue;
        for (const k in MV.AUTO_PARAMS) {
          if (!MV.isAutomated(t, k)) continue;
          const [param, map] = MV.autoTargetOf(strip, k);
          param.cancelScheduledValues(now);
          param.setTargetAtTime(map(MV.autoValue(t.auto[k], step, MV.isSmooth(t, k))), now, 0.01);
          this.autoLast.delete(t.id + ':' + k);
        }
      }
    }

    playSample(buffer, dest, when, gain = 1, rate = 1) {
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(dest);
      src.start(Math.max(when, 0));
      this.track_(src, g);
      return src;
    }

    track_(src, ...nodes) {
      this.sources.add(src);
      src.__g = nodes[0] || null;
      src.onended = () => {
        this.sources.delete(src);
        try { src.disconnect(); nodes.forEach((n) => n.disconnect()); } catch (e) { /* ok */ }
      };
    }

    // En synth-röst. Returnerar slutet på releasen.
    playNote(synth, midi, vel, when, dur, dest) {
      const ctx = this.ctx;
      const s = synth;
      const freq = MV.mtof(midi + (s.octave || 0) * 12);
      const amp = ctx.createGain();
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.Q.value = s.reso;
      filt.connect(amp);
      amp.connect(dest);

      const oscs = [];
      const n = Math.max(1, s.voices || 1);
      for (let i = 0; i < n; i++) {
        const o = ctx.createOscillator();
        o.type = s.wave;
        o.frequency.value = freq;
        o.detune.value = n === 1 ? 0 : (i / (n - 1) - 0.5) * 2 * (s.detune || 0);
        const og = ctx.createGain();
        og.gain.value = 1 / n;
        o.connect(og);
        og.connect(filt);
        oscs.push(o, og);
      }
      if (s.sub > 0) {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = freq / 2;
        const og = ctx.createGain();
        og.gain.value = s.sub;
        o.connect(og);
        og.connect(filt);
        oscs.push(o, og);
      }

      const peak = 0.32 * vel;
      const a = Math.max(0.001, s.attack);
      const d = Math.max(0.01, s.decay);
      const r = Math.max(0.01, s.release);
      const sus = Math.max(0.0001, peak * s.sustain);

      // the envelope. A note that is shorter than the attack ends its rise where it is released,
      // so it is heard (it used to be silent) and fades from that level without a click.
      const relAt = dur == null ? null : when + Math.max(0.02, dur);
      amp.gain.setValueAtTime(0, when);
      if (relAt != null && relAt < when + a) {
        amp.gain.linearRampToValueAtTime(peak * ((relAt - when) / a), relAt);
      } else {
        amp.gain.linearRampToValueAtTime(peak, when + a);
        amp.gain.setTargetAtTime(sus, when + a, d / 3);
      }
      // level of the envelope at time t, for a release that comes later (a held key)
      const levelAt = (t) => (t <= when ? 0 : t < when + a ? peak * ((t - when) / a) : sus + (peak - sus) * Math.exp(-(t - when - a) / (d / 3)));

      const cut = Math.min(18000, s.cutoff);
      filt.frequency.setValueAtTime(Math.min(18000, cut + (s.envAmt || 0)), when);
      filt.frequency.setTargetAtTime(cut, when + 0.001, d / 2.5);

      for (const node of oscs) if (node.start) node.start(when);
      const first = oscs[0];
      this.sources.add(first);
      first.onended = () => {
        this.sources.delete(first);
        try {
          oscs.forEach((x) => x.disconnect());
          filt.disconnect();
          amp.disconnect();
        } catch (e) { /* ok */ }
      };
      let released = false;
      const stopAt = (t0) => {
        const end = t0 + r * 1.6 + 0.05;
        for (const node of oscs) if (node.stop) { try { node.stop(end); } catch (e) { /* ok */ } }
        return end;
      };
      // a held key let go: keep the level the envelope has reached (also in the middle of the
      // attack) and fade from there. Cancelling the rise outright made the level jump to zero.
      const release = (at) => {
        if (released) return null;
        released = true;
        const t0 = Math.max(at, when + 0.002);
        const g = amp.gain;
        if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t0);
        else { g.cancelScheduledValues(t0); g.setValueAtTime(levelAt(t0), t0); }
        g.setTargetAtTime(0, t0, r / 4);
        return stopAt(t0);
      };
      // dur = null betyder att tonen hålls tills release() anropas (MIDI-keyboard)
      let end = null;
      if (relAt != null) {
        released = true;
        amp.gain.setTargetAtTime(0, relAt, r / 4);
        end = stopAt(relAt);
      }
      // a voice taken for a new note when too many sound at once: out in a few milliseconds
      const kill = (at) => {
        const t0 = Math.max(at, when + 0.002);
        const g = amp.gain;
        if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t0); else { g.cancelScheduledValues(t0); g.setValueAtTime(levelAt(t0), t0); }
        g.setTargetAtTime(0, t0, 0.006);
        for (const node of oscs) if (node.stop) { try { node.stop(t0 + 0.05); } catch (e) { /* ok */ } }
        released = true;
      };
      const voice = { end, release, kill, when };
      this.limitVoices(voice);
      return voice;
    }

    // ---- Samplern på ljudtråden ----
    samplerRec(t) {
      let r = this.smp.get(t.id);
      if (!r) {
        r = { node: null, sent: new Set(), key: '', cfg: null, events: [], samples: new Map(), report: false };
        this.smp.set(t.id, r);
        if (!this.offline) {
          const node = new AudioWorkletNode(this.ctx, 'mv-sampler', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
          node.connect(this.track(t).input);
          node.port.onmessage = (e) => { if (e.data && e.data.type === 'pos' && MV.onSamplerPos) MV.onSamplerPos(t.id, e.data); };
          r.node = node;
        }
      }
      return r;
    }
    // Skickar inställningar och ljud till motorn om något har ändrats
    samplerPrepare(t) {
      const r = this.samplerRec(t);
      const sy = MV.samplerSync(t.sampler, this.P);
      const key = JSON.stringify(t.sampler) + '|' + this.P.bpm + '|' + this.P.key + '|' + (sy.stretch !== 1 && MV.getStretched(t.sampler.path, sy.stretch) ? 's' : '');
      if (key === r.key && r.cfg) return r;
      const built = MV.samplerCfg(t, this.P);
      if (!built) return null;
      r.key = key;
      r.cfg = built.cfg;
      if (!r.sent.has(built.sample.id)) {
        r.sent.add(built.sample.id);
        const msg = { type: 'sample', id: built.sample.id, ch: chans(built.sample.buf), sr: built.sample.buf.sampleRate };
        if (r.node) r.node.port.postMessage(msg);
        else r.samples.set(msg.id, msg);
      }
      if (r.node) r.node.port.postMessage({ type: 'config', cfg: r.cfg });
      return r;
    }
    // Gamla motorer stängs av när en ny graf skapas (t.ex. efter ångra)
    dispose() {
      for (const r of this.smp.values()) {
        if (!r.node) continue;
        try { r.node.port.postMessage({ type: 'dispose' }); r.node.disconnect(); } catch (e) { /* ok */ }
      }
      this.smp.clear();
    }
    samplerSend(r, ev) {
      if (r.node) r.node.port.postMessage(ev);
      else r.events.push(ev);
    }
    samplerReport(t, on) {
      if (!this.useWorklet) return;
      const r = this.samplerRec(t);
      if (r.report === on) return;
      r.report = on;
      if (r.node) r.node.port.postMessage({ type: 'report', on });
    }
    // Spelar hela ljudet från en position (för att tappa in bitar)
    samplerAudition(t, from, when) {
      if (!this.useWorklet) { MV.toast('The sampler engine is still starting. Try again in a second.'); return null; }
      const r = this.samplerPrepare(t);
      if (!r) return null;
      const vid = ++voiceId;
      this.samplerSend(r, { type: 'audition', t: when, from, vid });
      return { stop: (at) => this.samplerSend(r, { type: 'off', t: at, vid }) };
    }
    // Offline-export: motorerna skapas med alla ljud och noter på en gång
    finalize() {
      if (!this.offline) return;
      for (const [id, r] of this.smp) {
        const t = this.P.tracks.find((x) => x.id === id);
        if (!t || !r.cfg) continue;
        const node = new AudioWorkletNode(this.ctx, 'mv-sampler', {
          numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2],
          processorOptions: { samples: [...r.samples.values()], cfg: r.cfg, events: r.events },
        });
        node.connect(this.track(t).input);
        r.node = node;
      }
    }

    // En samplerröst. chop: varje tangent spelar en bit. keys: hela ljudet transponeras. multi: instrument.
    playSampler(t, midi, vel, when, dur, dest) {
      const ctx = this.ctx;
      const s = t.sampler;
      if (!s) return null;
      if (this.useWorklet && s.mode !== 'multi' && s.path) {
        const r = this.samplerPrepare(t);
        if (!r) return null;
        const vid = ++voiceId;
        this.samplerSend(r, { type: 'on', t: when, note: midi, vel: vel == null ? 0.8 : vel, dur: dur == null ? null : Math.max(0.02, dur), vid });
        if (MV.onSliceHit && s.mode === 'chop') MV.onSliceHit(t, midi - MV.SLICE_BASE, when, ctx);
        let done = false;
        return {
          end: dur == null ? null : when + dur,
          release: (at) => { if (done) return at; done = true; this.samplerSend(r, { type: 'off', t: Math.max(at, when + 0.005), vid }); return at; },
        };
      }
      let buf, start = 0, stop = null, rate = 1, padGain = 1, padHold = false;
      if (s.mode === 'multi') {
        const inst = MV.getInstrument(s.inst);
        if (!inst || !inst.zones.length) return null;
        const z = pickZone(inst, midi, vel);
        if (!z) return null;
        buf = z.buf;
        rate = Math.pow(2, (midi - z.key + (z.tune || 0) / 100 + (s.pitch || 0)) / 12);
      } else {
        const base = MV.getBuffer(s.path);
        if (!base) return null;
        buf = s.reverse ? MV.getReversed(s.path) : base;
        if (s.mode === 'chop') {
          const i = midi - MV.SLICE_BASE;
          const sl = s.slices && s.slices.length ? s.slices : [0];
          if (i < 0 || i >= sl.length) return null;
          // inställningar per pad: volym, tonhöjd, baklänges och "håll" (tystnar när tangenten släpps)
          const pd = (s.pads && s.pads[i]) || {};
          const rev = !!s.reverse !== !!pd.rev;
          buf = rev ? MV.getReversed(s.path) : base;
          if (!buf) return null;
          let a = sl[i], b = i + 1 < sl.length ? sl[i + 1] : base.duration;
          if (rev) { const d = base.duration; [a, b] = [d - b, d - a]; }
          start = a;
          stop = b;
          rate = Math.pow(2, ((s.pitch || 0) + (pd.pitch || 0)) / 12);
          padGain = pd.gain == null ? 1 : pd.gain;
          padHold = !!pd.hold;
        } else {
          rate = Math.pow(2, (midi - (s.root || 60) + (s.pitch || 0)) / 12);
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;
      const g = ctx.createGain();
      const peak = (vel == null ? 0.8 : vel) * (s.gain == null ? 1 : s.gain) * padGain * (s.mode === 'multi' ? 1.1 : 1);
      const a = Math.max(0.001, s.attack || 0.003);
      const r = Math.max(0.01, s.release || 0.06);
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(peak, when + a);
      // decay to the sustain level (100% = stays at the top, like before)
      const sus = s.sustain == null ? 1 : Math.max(0, Math.min(1, s.sustain));
      if (sus < 0.999 && s.mode !== 'chop') g.gain.setTargetAtTime(peak * sus, when + a, Math.max(0.005, s.decay == null ? 0.3 : s.decay) / 4);
      src.connect(g);
      g.connect(dest);
      src.start(when, start);
      const natural = stop != null ? (stop - start) / rate : (buf.duration - start) / rate;
      const naturalEnd = when + natural;
      // ett kort fade i slutet av biten mot klick
      if (stop != null) {
        const fe = Math.max(when + a, naturalEnd - 0.006);
        g.gain.setValueAtTime(peak, fe);
        g.gain.linearRampToValueAtTime(0, naturalEnd);
      }
      try { src.stop(naturalEnd + 0.01); } catch (e) { /* ok */ }
      this.track_(src, g);
      let released = false;
      const release = (at) => {
        if (released) return;
        released = true;
        if (!(s.gate || padHold || s.mode !== 'chop')) return naturalEnd;
        const t0 = Math.max(at, when + 0.005);
        if (t0 >= naturalEnd) return naturalEnd;
        // hold the level reached so far (also during the attack), then fade
        if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(t0);
        else { g.gain.cancelScheduledValues(t0); g.gain.setValueAtTime(t0 < when + a ? peak * (t0 - when) / a : peak, t0); }
        g.gain.setTargetAtTime(0, t0, r / 4);
        const end = Math.min(naturalEnd + 0.01, t0 + r * 1.6 + 0.05);
        try { src.stop(end); } catch (e) { /* ok */ }
        return end;
      };
      const end = dur == null ? null : release(when + Math.max(0.02, dur));
      if (MV.onSliceHit && s.mode === 'chop') MV.onSliceHit(t, midi - MV.SLICE_BASE, when, ctx);
      return { end, release };
    }

    // At most MAX_VOICES synth notes sound at the same time. A dense song or a long pad with a
    // long release can otherwise pile up hundreds of oscillators and make the sound stutter. The
    // oldest note that is already fading goes first, else the oldest note.
    limitVoices(v) {
      const MAX = MV.MAX_VOICES || 64;
      const list = this.voices || (this.voices = []);
      const now = this.offline ? v.when : this.ctx.currentTime;
      for (let i = list.length - 1; i >= 0; i--) if (list[i].end != null && list[i].end < Math.min(now, v.when)) list.splice(i, 1);
      list.push(v);
      while (list.length > MAX) {
        // a scheduled note (it ends by itself) before a key that is held down
        let k = list.findIndex((x) => x !== v && x.end != null);
        if (k < 0) k = list.findIndex((x) => x !== v);
        if (k < 0) break;
        list.splice(k, 1)[0].kill(v.when);
        this.stolen = (this.stolen || 0) + 1;
      }
    }

    // Startar en ton på ett instrument- eller samplerspår (MIDI-keyboard, förhandslyssning)
    startVoice(t, midi, vel, when, dur) {
      const st = this.track(t);
      if (!st) return null;
      if (t.type === 'synth') return this.playNote(t.synth, midi, vel, when, dur, st.input);
      if (t.type === 'sampler') return this.playSampler(t, midi, vel, when, dur, st.input);
      return null;
    }

    pumpBeat(t, when, beatDur) {
      if (!t.pump) return;
      const g = this.track(t).pump.gain;
      const depth = Math.min(0.95, t.pump);
      // duck in 4 ms (an instant drop clicks on held sounds), then swell back. The previous swell
      // has ended by now, so the level here is 1. (cancelAndHoldAtTime is not used: with the
      // hundreds of beats an export schedules at once it makes Chromium very slow.)
      g.cancelScheduledValues(when);
      g.setValueAtTime(1, when);
      g.linearRampToValueAtTime(1 - depth, when + 0.004);
      g.linearRampToValueAtTime(1, when + beatDur * 0.55);
    }

    click(when, strong) {
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      o.frequency.value = strong ? 1600 : 1000;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(1, when + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
      o.connect(g);
      g.connect(this.clickGain);
      o.start(when);
      o.stop(when + 0.06);
      this.track_(o, g);
    }

    // Starts an audio clip `local` steps into it (offset included) at `when`. Returns the source or null.
    startClip(t, c, local, when) {
      const P = this.P;
      const strip = this.track(t);
      if (!strip) return null;
      const stepDur = 60 / P.bpm / 4;
      let buf = MV.getBuffer(c.path);
      if (!buf) {
        // not in memory (yet): load it, the player starts the clip as soon as it is there
        MV.loadBuffer(c.path).catch(() => {});
        return null;
      }
      let rate = c.stretch ? P.bpm / (c.origBpm || P.bpm) : 1;
      let stretchedUsed = false;
      // keep the pitch: use a time-stretched copy when it is ready
      if (c.stretch && c.keepPitch !== false && Math.abs(rate - 1) > 0.0005) {
        const sb = MV.getStretched(c.path, MV.stretchRatio(c, P.bpm));
        if (sb) { buf = sb; rate = 1; stretchedUsed = true; } else queueStretch(c.path, MV.stretchRatio(c, P.bpm));
      }
      let offsetSec = local * stepDur * rate;
      if (c.loop) offsetSec = ((offsetSec % buf.duration) + buf.duration) % buf.duration;
      else if (offsetSec >= buf.duration) return null;
      else offsetSec = Math.max(0, offsetSec);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = !!c.loop;
      src.playbackRate.value = rate;
      const g = this.ctx.createGain();
      const vol = c.gain == null ? 1 : c.gain;
      // fade in / fade out (in steps), also when starting in the middle of the clip
      const into = local - (c.offset || 0);
      const fi = Math.min(Math.max(0, c.fadeIn || 0), c.length), fo = Math.min(Math.max(0, c.fadeOut || 0), c.length);
      const gainAt = (p) => {
        let v = vol;
        if (fi > 0 && p < fi) v *= Math.max(0, p) / fi;
        if (fo > 0 && c.length - p < fo) v *= Math.max(0, c.length - p) / fo;
        return v;
      };
      g.gain.setValueAtTime(gainAt(into), when);
      if (fi > 0 && into < fi) g.gain.linearRampToValueAtTime(gainAt(fi), when + (fi - into) * stepDur);
      if (fo > 0 && into < c.length) {
        const foStart = c.length - fo;
        if (into < foStart) g.gain.setValueAtTime(gainAt(foStart), when + (foStart - into) * stepDur);
        g.gain.linearRampToValueAtTime(0, when + (c.length - into) * stepDur);
      }
      src.connect(g);
      g.connect(strip.input);
      src.start(when, offsetSec);
      const remain = c.start + c.length - (c.start + local - (c.offset || 0));
      src.stop(when + Math.max(0, remain) * stepDur);
      src.__clip = c;
      src.__clipId = c.id;
      src.__sig = MV.clipSig(c, P);
      src.__str = stretchedUsed;
      src.__end = when + Math.max(0, remain) * stepDur;
      this.track_(src, g);
      return src;
    }

    // Stop a sound early without a click: a 4 ms fade, then stop
    fadeStop(s, when) {
      const g = s.__g;
      if (g && g.gain) {
        try {
          g.gain.cancelScheduledValues(when);
          g.gain.setTargetAtTime(0, when, 0.004);
        } catch (e) { /* ok */ }
        try { s.stop(when + 0.03); } catch (e) { /* already stopped */ }
      } else {
        try { s.stop(when); } catch (e) { /* already stopped */ }
      }
    }

    stopAll(when) {
      for (const s of this.sources) {
        this.fadeStop(s, when);
        if (s.__clipId) { s.__end = Math.min(s.__end || Infinity, when); s.__clipId = null; }
      }
      for (const r of this.smp.values()) if (r.node) r.node.port.postMessage({ type: 'stopAll', t: when });
      // the pump returns to full level in a few milliseconds (a jump would click on the tail)
      const at = Math.max(when || 0, this.ctx.currentTime);
      for (const st of this.strips.values()) {
        const g = st.pump.gain;
        if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(at); else g.cancelScheduledValues(at);
        g.setTargetAtTime(1, at, 0.01);
      }
    }
  }
  MV.Graph = Graph;

  // ---------- Schemaläggning ----------
  // Spelar upp allt som börjar på steget `step` vid tiden `time`.
  // `entered` = true när uppspelningen hoppar in mitt i ljudklipp (start eller loop-hopp).
  MV.scheduleStep = function (G, step, time, entered, opts = {}) {
    const P = G.P;
    const stepDur = 60 / P.bpm / 4;
    const beatDur = stepDur * 4;
    const swing = step % 2 === 1 ? P.swing * stepDur * 0.5 : 0;

    if (step % 4 === 0 && !opts.noPump) {
      for (const t of P.tracks) G.pumpBeat(t, time, beatDur);
      if (opts.metronome) G.click(time, step % SPB === 0);
    }

    for (const t of P.tracks) {
      if (opts.tracks && !opts.tracks(t)) continue;
      const strip = G.track(t);
      if (!strip) continue;
      if (t.auto) MV.scheduleAuto(G, t, strip, step, time, stepDur);
      for (const c of t.clips) {
        if (step < c.start || step >= c.start + c.length) continue;
        const local = step - c.start + (c.offset || 0);

        if (t.type === 'drums') {
          const ps = ((local % c.patLen) + c.patLen) % c.patLen;
          t.kit.forEach((k, i) => {
            const row = c.pattern[i];
            if (!row || !row[ps]) return;
            const buf = MV.getBuffer(k.path);
            if (buf) G.playSample(buf, strip.input, time + swing, k.vol * (row[ps] > 1 ? 1.25 : 1));
          });
        } else if (t.type === 'synth' || t.type === 'sampler') {
          const L = c.loopLen || c.length;
          const ps = ((local % L) + L) % L;
          const clipEnd = c.start + c.length;
          for (const n of c.notes) {
            if (Math.floor(n.s) !== ps) continue;
            const frac = n.s - ps;
            const lenSteps = Math.min(n.l, clipEnd - step - frac);
            if (lenSteps <= 0) continue;
            const at = time + swing + frac * stepDur;
            const v = n.v == null ? 0.8 : n.v;
            if (t.type === 'synth') G.playNote(t.synth, n.p, v, at, lenSteps * stepDur, strip.input);
            else G.playSampler(t, n.p, v, at, lenSteps * stepDur, strip.input);
          }
        } else if (t.type === 'audio') {
          const startsHere = step === c.start;
          if (!startsHere && !entered) continue;
          G.startClip(t, c, local, time);
        }
      }
    }
  };

  // ---------- Automation ----------
  // A lane is a list of points { s: step, v: value } per parameter in t.auto. Between points the
  // value moves in a straight line; before the first and after the last it stays put.
  MV.AUTO_FILTER_OPEN = 22000;
  const filterHz = (v) => Math.min(MV.AUTO_FILTER_OPEN, 40 * Math.pow(2, v * 9.1));
  MV.AUTO_PARAMS = {
    vol: { label: 'Volume', min: 0, max: 1.5, def: 1, fmt: (v) => (v <= 0.001 ? '−∞ dB' : (20 * Math.log10(v) >= 0 ? '+' : '') + (20 * Math.log10(v)).toFixed(1) + ' dB'), tip: 'Volume over time (0 dB = where the fader is)' },
    pan: { label: 'Pan', min: -1, max: 1, def: 0, fmt: (v) => (Math.abs(v) < 0.02 ? 'Center' : (v < 0 ? 'L ' : 'R ') + Math.round(Math.abs(v) * 100)), tip: 'Left and right over time' },
    filter: { label: 'Filter', min: 0, max: 1, def: 1, fmt: (v) => (v >= 0.999 ? 'Open' : (filterHz(v) >= 1000 ? (filterHz(v) / 1000).toFixed(1) + ' kHz' : Math.round(filterHz(v)) + ' Hz')), tip: 'A low-pass filter over time: down = darker, muffled; top = open' },
    reverb: { label: 'Reverb', min: 0, max: 1, def: 0, fmt: (v) => Math.round(v * 100) + '%', tip: 'How much reverb over time' },
    delay: { label: 'Echo', min: 0, max: 1, def: 0, fmt: (v) => Math.round(v * 100) + '%', tip: 'How much echo over time' },
  };
  MV.isAutomated = (t, k) => !!(t.auto && t.auto[k] && t.auto[k].length);
  // smooth: an S-shaped curve between points instead of a straight line
  MV.autoValue = (pts, step, smooth) => {
    if (!pts || !pts.length) return null;
    if (step <= pts[0].s) return pts[0].v;
    const last = pts[pts.length - 1];
    if (step >= last.s) return last.v;
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m].s <= step) lo = m; else hi = m; }
    const a = pts[lo], b = pts[hi];
    if (b.s === a.s) return b.v;
    let f = (step - a.s) / (b.s - a.s);
    if (smooth) f = (1 - Math.cos(Math.PI * f)) / 2;
    return a.v + (b.v - a.v) * f;
  };
  MV.isSmooth = (t, k) => !!(t.autoSmooth && t.autoSmooth[k]);
  const autoTarget = (strip, k) => (k === 'vol' ? [strip.autoG.gain, (v) => v] : k === 'pan' ? [strip.pan.pan, (v) => v]
    : k === 'filter' ? [strip.flt.frequency, filterHz] : k === 'reverb' ? [strip.rev.gain, (v) => v] : [strip.del.gain, (v) => v * 0.8]);
  MV.autoTargetOf = autoTarget;
  MV.scheduleAuto = (G, t, strip, step, time, stepDur) => {
    for (const k in MV.AUTO_PARAMS) {
      const pts = t.auto[k];
      if (!pts || !pts.length) continue;
      const [param, map] = autoTarget(strip, k);
      const key = t.id + ':' + k;
      const last = G.autoLast.get(key);
      // a jump (start, seek, the loop going round): set the value outright, otherwise glide on
      if (!last || last.step !== step - 1 || Math.abs(last.time + stepDur - time) > 1e-4) {
        param.cancelScheduledValues(time);
        param.setValueAtTime(map(MV.autoValue(pts, step, MV.isSmooth(t, k))), time);
      }
      param.linearRampToValueAtTime(map(MV.autoValue(pts, step + 1, MV.isSmooth(t, k))), time + stepDur);
      G.autoLast.set(key, { step, time });
    }
  };

  // What makes an audio clip sound the way it does (a change means it is restarted while playing)
  MV.clipSig = (c, P) => [c.path, c.start, c.length, c.offset || 0, c.loop ? 1 : 0, c.stretch ? 1 : 0, c.keepPitch === false ? 0 : 1, c.origBpm || 0, P.bpm, c.gain == null ? 1 : c.gain, c.fadeIn || 0, c.fadeOut || 0].join('|');

  // ---------- Realtidsuppspelning ----------
  class Player {
    constructor() {
      this.ctx = null;
      this.G = null;
      this.playing = false;
      this.pos = 0; // steg (flyttal) när stoppad
      this.metronome = false;
      this.listeners = [];
      try {
        this.clock = new Worker('clock-worker.js');
        this.clock.onmessage = () => { if (this.playing) this.tick(); };
      } catch (e) { this.clock = null; }
    }

    ensure(P) {
      if (!this.ctx) {
        this.ctx = getDecodeCtx();
      }
      if (!this.ctx.__mvWorklet && !this.workletAsked) {
        this.workletAsked = true;
        MV.initWorklet(this.ctx).then((ok) => {
          if (ok && this.G) { this.G.useWorklet = MV.useWorklet !== false; this.attachRecorder(); }
        });
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (!this.G || this.G.P !== P) {
        if (this.G) {
          this.G.stopAll(0);
          this.G.dispose();
          try { this.G.out.disconnect(); } catch (e) { /* ok */ }
        }
        this.G = new Graph(this.ctx, P);
        this.attachRecorder();
      }
      return this.G;
    }

    // Skip-back: allt man hör spelas hela tiden in (de senaste 30 sekunderna)
    attachRecorder() {
      if (!this.ctx || !this.ctx.__mvWorklet || !this.G) return;
      if (!this.rec) {
        try {
          this.rec = new AudioWorkletNode(this.ctx, 'mv-recorder', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
          const mute = this.ctx.createGain();
          mute.gain.value = 0;
          this.rec.connect(mute);
          mute.connect(this.ctx.destination);
          this.recWait = new Map();
          this.rec.port.onmessage = (e) => {
            const m = e.data;
            const fn = this.recWait.get(m.id);
            if (fn) { this.recWait.delete(m.id); fn(m); }
          };
        } catch (e) { console.warn('recorder', e); this.rec = null; return; }
      }
      if (this.recFrom === this.G) return;
      this.recFrom = this.G;
      this.G.out.connect(this.rec);
    }
    grab(seconds) {
      if (!this.rec) return Promise.resolve(null);
      const id = Math.random().toString(36).slice(2);
      return new Promise((resolve) => {
        this.recWait.set(id, (m) => {
          if (!m.ch[0].length) { resolve(null); return; }
          const b = new AudioBuffer({ length: m.ch[0].length, numberOfChannels: 2, sampleRate: m.sr });
          b.copyToChannel(m.ch[0], 0);
          b.copyToChannel(m.ch[1], 1);
          resolve(b);
        });
        this.rec.port.postMessage({ type: 'grab', seconds, id });
        setTimeout(() => { if (this.recWait.has(id)) { this.recWait.delete(id); resolve(null); } }, 3000);
      });
    }

    play(P, opts = {}) {
      if (this.playing) return;
      const G = this.ensure(P);
      G.sync();
      this.P = P;
      this.playing = true;
      // starts exactly where the playhead is (also in the middle of a step)
      const stepDur = 60 / P.bpm / 4;
      let t0 = this.ctx.currentTime + 0.06;
      // count-in before a recording: one or two bars of clicks, then the song starts
      this.countingUntil = 0;
      const bars = Math.max(0, Math.min(2, opts.countIn || 0));
      if (bars) {
        const beat = stepDur * 4;
        for (let i = 0; i < bars * 4; i++) G.click(t0 + i * beat, i % 4 === 0);
        t0 += bars * 4 * beat;
        this.countingUntil = t0;
      }
      const start = Math.max(0, this.pos);
      this.nextStep = Math.ceil(start - 1e-6);
      this.nextTime = t0 + (this.nextStep - start) * stepDur;
      this.entered = false;
      this.queue = [{ step: start, time: t0 }];
      this.hist = [];
      this._last = null;
      this.tick();
      this.refreshAudio(t0);
      if (this.clock) this.clock.postMessage('start');
      else this.timer = setInterval(() => this.tick(), 20);
    }

    tick() {
      const P = this.P;
      // how far ahead the audio is planned: 0.16 s, more (up to 0.6 s) when the computer was too busy
      // to keep up (a late step), slowly back after 10 s without trouble. Mute, solo, faders and
      // effects still change at once (they are not planned ahead).
      const now = this.ctx.currentTime;
      if (!this.ahead) this.ahead = 0.16;
      if (this.aheadCalm && now - this.aheadCalm > 10 && this.ahead > 0.16) { this.ahead = Math.max(0.16, this.ahead - 0.04); this.aheadCalm = now - 8; }
      const ahead = now + this.ahead;
      while (this.nextTime < ahead) {
        const stepDur = 60 / P.bpm / 4;
        const L = P.loop;
        if (L.on && L.end > L.start && this.nextStep >= L.end) {
          // audio clips that would play past the loop's end stop there (with a short fade)
          for (const s of this.G.sources) if (s.__clip && (s.__end || Infinity) > this.nextTime) { this.G.fadeStop(s, this.nextTime); s.__end = this.nextTime; }
          this.nextStep = L.start;
          this.entered = true;
        }
        // a step scheduled after its time has come: the computer was too busy to keep up
        if (this.nextTime < this.ctx.currentTime) {
          this.lateSteps = (this.lateSteps || 0) + 1;
          this.ahead = Math.min(0.6, (this.ahead || 0.16) + 0.12);
          this.aheadCalm = this.ctx.currentTime;
        } else if (!this.aheadCalm) this.aheadCalm = this.ctx.currentTime;
        MV.scheduleStep(this.G, this.nextStep, this.nextTime, this.entered, { metronome: this.metronome });
        this.queue.push({ step: this.nextStep, time: this.nextTime });
        this.entered = false;
        this.nextTime += stepDur;
        this.nextStep++;
        const end = MV.songEnd(P);
        if (!P.loop.on && this.nextStep > end + SPB * 2 && end > 0) {
          this.autoStop = true;
          break;
        }
      }
    }

    // Song position (in steps) at audio time t, from the steps already scheduled
    stepAt(t) {
      const stepDur = 60 / this.P.bpm / 4;
      let ref = this._last || null;
      for (const q of this.queue) { if (q.time <= t) ref = q; else break; }
      if (!ref) return null;
      return ref.step + (t - ref.time) / stepDur;
    }

    // Called after every change, after a sound has loaded and after a stretch is ready: audio clips
    // that should be sounding now (new, moved, edited, just loaded) start where the song is, and
    // clips that were removed or changed stop. Like a DAW, editing while playing just works.
    refreshAudio(at) {
      if (!this.playing || !this.G || !this.P) return;
      const G = this.G, P = this.P;
      const stepDur = 60 / P.bpm / 4;
      const t0 = at || this.ctx.currentTime + 0.03;
      const pos = this.stepAt(t0);
      if (pos == null) return;
      // the steps up to the scheduler's front are already scheduled: clips starting there need us too
      const front = pos + Math.max(0, this.nextTime - t0) / stepDur;
      const wrapped = this.P.loop.on && this.nextStep < pos;
      const want = new Map();
      for (const t of P.tracks) {
        if (t.type !== 'audio') continue;
        for (const c of t.clips) want.set(c.id, { t, c, sig: MV.clipSig(c, P) });
      }
      const active = new Map();
      for (const src of [...G.sources]) {
        if (!src.__clipId) continue;
        const w = want.get(src.__clipId);
        const sig = w ? MV.clipSig(w.c, P) : null;
        const usable = w && src.__sig === sig && src.__end > t0;
        // a repitched stand-in is swapped for the stretched copy once that is ready
        const better = usable && w.c.stretch && w.c.keepPitch !== false && !src.__str && Math.abs(P.bpm / (w.c.origBpm || P.bpm) - 1) > 0.0005 && MV.getStretched(w.c.path, MV.stretchRatio(w.c, P.bpm));
        if (!usable || better) {
          G.fadeStop(src, t0);
          src.__clipId = null;
          continue;
        }
        active.set(src.__clipId, src);
      }
      for (const { t, c } of want.values()) {
        if (active.has(c.id)) continue;
        const end = c.start + c.length;
        if (pos >= c.start && pos < end) {
          G.startClip(t, c, pos - c.start + (c.offset || 0), t0);
        } else if (!wrapped && c.start > pos && c.start < front) {
          G.startClip(t, c, c.offset || 0, t0 + (c.start - pos) * stepDur);
        }
      }
    }

    currentStep() {
      if (!this.playing) return this.pos;
      const now = this.ctx.currentTime;
      let cur = null;
      while (this.queue.length && this.queue[0].time <= now) {
        cur = this.queue.shift();
        // the steps that have just played are kept a little longer for audibleStep()
        (this.hist || (this.hist = [])).push(cur);
        if (this.hist.length > 96) this.hist.shift();
      }
      if (cur) {
        this._last = cur;
      }
      if (!this._last) return this.pos;
      const stepDur = 60 / this.P.bpm / 4;
      return this._last.step + Math.min(0.999, (now - this._last.time) / stepDur);
    }

    // Is playback keeping up? Called every second or so while playing. Signs of trouble: the audio
    // clock running slower than real time (the audio thread misses its deadlines, which you hear as
    // crackles), Chromium's own count of filled-in gaps, or notes scheduled too late.
    health() {
      if (!this.playing || !this.ctx) { this._h = null; return false; }
      const now = performance.now(), at = this.ctx.currentTime;
      const ps = this.ctx.playoutStats;
      const fb = ps && typeof ps.fallbackFramesEvents === 'number' ? ps.fallbackFramesEvents : 0;
      let bad = false;
      if (this._h) {
        const wall = (now - this._h.now) / 1000;
        const aud = at - this._h.at;
        if (wall > 0.5 && aud / wall < 0.95) bad = true;
        if (fb > this._h.fb + 2) bad = true;
        if ((this.lateSteps || 0) > this._h.late + 1) bad = true;
      }
      this._h = { now, at, fb, late: this.lateSteps || 0 };
      return bad;
    }

    // How long it takes from the audio clock to the speakers (larger with Bluetooth headphones),
    // plus the master chain's own delay: Chromium's compressor looks 6 ms ahead, and the master
    // has two of them (the glue compressor and the limiter).
    outLatency() {
      const c = this.ctx;
      if (!c) return 0;
      const v = c.outputLatency || c.baseLatency || 0;
      return (v > 0 && v < 1 ? v : 0) + 0.012;
    }

    // Where the song is in what you hear right now: the audio clock minus the output latency. The
    // playhead shows this and recordings use it, so what you play lands where you heard it.
    audibleStep() {
      if (!this.playing) return this.pos;
      const now = this.currentStep();
      const lat = this.outLatency();
      if (!lat) return now;
      const t = this.ctx.currentTime - lat;
      let ref = null;
      for (const q of this.hist || []) { if (q.time <= t) ref = q; else break; }
      if (!ref) {
        // the first moments after Play: nothing has reached the speakers yet
        const first = (this.hist && this.hist[0]) || this._last || this.queue[0];
        return first ? first.step : this.pos;
      }
      const stepDur = 60 / this.P.bpm / 4;
      return ref.step + Math.min(0.999, (t - ref.time) / stepDur);
    }

    stop(resetTo) {
      if (this.playing) {
        // where the song is right now (what you hear), read before playback stops
        const here = this.audibleStep();
        clearInterval(this.timer);
        if (this.clock) this.clock.postMessage('stop');
        this.playing = false;
        this.pos = resetTo != null ? resetTo : Math.max(0, here);
        this.G.stopAll(this.ctx.currentTime);
        this.G.holdAuto(this.pos);
        this._last = null;
        this.queue = [];
        this.hist = [];
        this.autoStop = false;
      } else if (resetTo != null) {
        this.pos = resetTo;
      }
    }

    // Jump to a song position (steps, can be between steps). While playing, the song continues
    // from there at once: what was scheduled for the old position stops at the same moment the new
    // position starts (audio clips mid-way), so nothing is lost or doubled.
    seek(step) {
      step = Math.max(0, step);
      // with the loop on, a position past its end goes round to the loop's start
      const L = this.P && this.P.loop;
      if (this.playing && L && L.on && L.end > L.start && step >= L.end) step = L.start;
      MV.emit('seek', step);
      if (!this.playing) { this.pos = step; if (this.G) this.G.holdAuto(step); return; }
      const P = this.P;
      const stepDur = 60 / P.bpm / 4;
      const t0 = this.ctx.currentTime + 0.03;
      this.G.stopAll(t0);
      this.pos = step;
      this.nextStep = Math.ceil(step - 1e-6);
      this.nextTime = t0 + (this.nextStep - step) * stepDur;
      this.queue = [{ step, time: t0 }];
      this._last = null;
      this.entered = false;
      this.autoStop = false;
      this.tick();
      this.refreshAudio(t0);
    }

    // Förhandslyssning (bibliotek, trumrader, pianotangenter)
    previewBuffer(P, buffer) {
      const G = this.ensure(P);
      this.stopPreview();
      const src = G.ctx.createBufferSource();
      src.buffer = buffer;
      // the library has its own preview volume
      if (!G.previewGain || G.previewGain.context !== G.ctx) {
        G.previewGain = G.ctx.createGain();
        G.previewGain.connect(G.masterIn);
      }
      G.previewGain.gain.value = this.previewVol == null ? 0.8 : this.previewVol;
      src.connect(G.previewGain);
      src.start();
      src.startedAt = G.ctx.currentTime;
      this.preview = src;
      return src;
    }

    setPreviewVolume(v) {
      this.previewVol = Math.max(0, Math.min(1.5, v));
      const G = this.G || null;
      if (G && G.previewGain) G.previewGain.gain.setTargetAtTime(this.previewVol, G.ctx.currentTime, 0.02);
    }

    stopPreview() {
      if (this.preview) {
        try { this.preview.stop(); } catch (e) { /* ok */ }
        this.preview = null;
      }
    }

    // 1.16: a bus for previews made of many scheduled notes (a MIDI file, an instrument's chord).
    // Cutting it silences notes that are already scheduled for later, which stop() cannot reach.
    previewBus(P) {
      const G = this.ensure(P);
      if (!G.pvBus || G.pvBus.context !== G.ctx) { G.pvBus = G.ctx.createGain(); G.pvBus.connect(G.masterIn); }
      return G.pvBus;
    }
    cutPreviews() {
      this.stopPreview();
      const G = this.G;
      if (G && G.pvBus) { try { G.pvBus.disconnect(); } catch (e) { /* ok */ } G.pvBus = null; }
    }

    previewNote(P, t, midi, dur = 0.35, vel = 0.85) {
      const G = this.ensure(P);
      G.sync();
      return G.startVoice(t, midi, vel, G.ctx.currentTime + 0.005, dur);
    }

    previewKit(P, t, k) {
      const G = this.ensure(P);
      G.sync();
      const buf = MV.getBuffer(k.path);
      if (buf) G.playSample(buf, G.track(t).input, G.ctx.currentTime + 0.005, k.vol);
    }
  }
  MV.Player = Player;

  // ---------- Export ----------
  // range: { from, to, tail } i steg/sekunder renderar bara en del av låten (används av Resample)
  MV.renderSong = async function (P, onProgress, range) {
    MV.stretchSync(P);
    const end = MV.songEnd(P);
    if (!end) throw new Error('The song is empty');
    const sr = 44100;
    const stepDur = 60 / P.bpm / 4;
    const from = range ? Math.max(0, range.from) : 0;
    const to = range ? Math.min(range.to, Math.max(end, range.to)) : end;
    const tail = range && range.tail != null ? range.tail : 3;
    const len = Math.ceil(((to - from) * stepDur + tail + 0.05) * sr);
    const ctx = new OfflineAudioContext(2, len, sr);
    await MV.initWorklet(ctx);
    const G = new Graph(ctx, P, { offline: true });
    const timeOf = (s) => 0.05 + (s - from) * stepDur;
    // Sampler tracks play on the audio thread from a list of events: those are all handed over
    // at once. Everything else (synth notes, drum hits, audio clips) is scheduled a few seconds
    // ahead while the render runs. Scheduling a whole song up front left thousands of waiting
    // nodes in the graph, which made long exports slow.
    const upfront = (t) => t.type === 'sampler' && G.useWorklet;
    for (let s = from; s < to; s++) MV.scheduleStep(G, s, timeOf(s), s === from, { tracks: upfront, noPump: true });
    G.finalize();
    const rest = (t) => !upfront(t);
    let next = from;
    const scheduleUntil = (tEnd) => {
      while (next < to && timeOf(next) < tEnd) { MV.scheduleStep(G, next, timeOf(next), next === from, { tracks: rest }); next++; }
    };
    const total = len / sr;
    const CHUNK = 2;
    scheduleUntil(CHUNK * 1.5);
    for (let t = CHUNK; t < total - 0.01; t += CHUNK) {
      ctx.suspend(t).then(() => {
        scheduleUntil(t + CHUNK * 1.5);
        if (onProgress) onProgress(0.02 + 0.93 * (t / total));
        ctx.resume();
      });
    }
    const out = await ctx.startRendering();
    if (onProgress) onProgress(0.95);
    return out;
  };

  // WAV file from an AudioBuffer. 16 bit (with TPDF dither, so quiet parts fade out smoothly
  // instead of in steps) or 24 bit.
  MV.encodeWav = function (buf, opts = {}) {
    const bits = opts.bits === 24 ? 24 : 16;
    const dither = bits === 16 && opts.dither !== false;
    const bps = bits / 8;
    const ch = buf.numberOfChannels;
    const n = buf.length;
    const bytes = 44 + n * ch * bps;
    const ab = new ArrayBuffer(bytes);
    const v = new DataView(ab);
    const wr = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
    wr(0, 'RIFF'); v.setUint32(4, bytes - 8, true); wr(8, 'WAVE');
    wr(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * ch * bps, true);
    v.setUint16(32, ch * bps, true); v.setUint16(34, bits, true);
    wr(36, 'data'); v.setUint32(40, n * ch * bps, true);
    const chans = [];
    for (let c = 0; c < ch; c++) chans.push(buf.getChannelData(c));
    const u8 = new Uint8Array(ab);
    let o = 44;
    if (bits === 16) {
      const lsb = 1 / 32768;
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < ch; c++) {
          let x = chans[c][i];
          if (dither) x += (Math.random() - Math.random()) * lsb;
          let q = Math.round(x * 32767);
          q = q > 32767 ? 32767 : q < -32768 ? -32768 : q;
          v.setInt16(o, q, true);
          o += 2;
        }
      }
    } else {
      for (let i = 0; i < n; i++) {
        for (let c = 0; c < ch; c++) {
          let q = Math.round(chans[c][i] * 8388607);
          q = q > 8388607 ? 8388607 : q < -8388608 ? -8388608 : q;
          u8[o] = q & 255; u8[o + 1] = (q >> 8) & 255; u8[o + 2] = (q >> 16) & 255;
          o += 3;
        }
      }
    }
    return ab;
  };
})(window.MV);
