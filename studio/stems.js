'use strict';
// Stems: splits a sound into vocals, melody (everything else), bass and drums with an AI model
// (SCNet) that runs offline in its own process (stems/stems-worker.js), so the app stays smooth.
//   - Sampler: "Split stems", then switch Vocals / Melody / Bass / Drums on and off. The chops
//     stay where they are, so you can chop the full song and then play only the vocals.
//   - Timeline: right-click an audio clip > Split into stems: four new tracks, the original muted.
//   - Library: right-click a sound > Split into stems. Finished stems are listed under "Stems".
// Stems are saved once per sound and reused the next time.

(function (MV) {
  const S = MV.S;
  const SPB = MV.SPB;
  const pretty = (s) => MV.prettyName(s);
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };

  const ORDER = ['vocals', 'other', 'bass', 'drums'];
  const INFO = {
    vocals: { label: 'Vocals', color: '#ee7fa6', tip: 'Singing, rap and spoken words' },
    other: { label: 'Melody', color: '#9b8cf0', tip: 'Everything else: keys, guitars, synths, strings and pads' },
    bass: { label: 'Bass', color: '#5fb8e9', tip: 'Bass lines and 808s' },
    drums: { label: 'Drums', color: '#f08a6c', tip: 'Kicks, snares, hi-hats and percussion' },
  };
  const QUALITY = {
    best: { label: 'Best quality', tip: 'Cleanest stems. Takes several minutes for a whole song and needs more memory.' },
    fast: { label: 'Fast', tip: 'About 5 times faster and uses less memory, a little less clean.' },
  };

  const stems = {};
  MV.stems = stems;
  stems.ORDER = ORDER;
  stems.INFO = INFO;

  // ---------- Is the model installed? ----------
  let availPromise = null;
  let avail = null;
  stems.available = () => {
    if (!availPromise) {
      availPromise = (window.api.stemsAvailable ? window.api.stemsAvailable() : Promise.resolve({}))
        .catch(() => ({}))
        .then((a) => { avail = a || {}; return avail; });
    }
    return availPromise;
  };
  stems.enabled = () => !!(avail && (avail.best || avail.fast));
  // Best needs more memory: it is the default on computers with 12 GB or more
  const defaultQuality = () => (avail && avail.memGB && avail.memGB < 12 ? 'fast' : 'best');
  stems.quality = () => {
    const saved = store.get('mv.stemQuality', '');
    let q = saved === 'fast' || saved === 'best' ? saved : defaultQuality();
    if (avail && !avail[q]) q = q === 'best' ? 'fast' : 'best';
    return q;
  };
  stems.setQuality = (q) => store.set('mv.stemQuality', q);
  // the graphics card (Windows): on unless turned off; the splitter checks it is good and faster first
  stems.canGpu = /Windows/i.test(navigator.userAgent);
  stems.gpuOn = () => stems.canGpu && store.get('mv.stemGpu', '1') === '1';

  // ---------- A mix of some stems is a sound of its own: "stems:vocals+bass|<folder>" ----------
  stems.isMixPath = (p) => typeof p === 'string' && p.startsWith('stems:');
  stems.parse = (p) => {
    const m = /^stems:([a-z+]+)\|(.+)$/.exec(p || '');
    return m ? { on: m[1].split('+').filter((n) => INFO[n]), dir: m[2] } : null;
  };
  stems.file = (dir, name) => dir.replace(/[\\/]+$/, '') + '/' + name + '.wav';
  stems.mixPath = (dir, on) => 'stems:' + ORDER.filter((n) => on.includes(n)).join('+') + '|' + dir;

  // Called by MV.loadBuffer. The stems themselves are decoded without being kept in memory.
  stems.buildMix = async (p) => {
    const m = stems.parse(p);
    if (!m || !m.on.length) throw new Error('Unknown stem mix: ' + p);
    const bufs = await Promise.all(m.on.map((n) => MV.decodeFile(stems.file(m.dir, n))));
    const len = Math.max(...bufs.map((b) => b.length));
    const out = new AudioBuffer({ length: len, numberOfChannels: 2, sampleRate: bufs[0].sampleRate });
    for (let c = 0; c < 2; c++) {
      const o = out.getChannelData(c);
      for (const b of bufs) {
        const d = b.getChannelData(Math.min(c, b.numberOfChannels - 1));
        for (let i = 0; i < d.length; i++) o[i] += d[i];
      }
    }
    return out;
  };

  // ---------- Jobs ----------
  const jobs = new Map(); // source file (absolute) -> job
  stems.jobs = jobs;
  stems.jobFor = (stored) => (stored ? jobs.get(MV.resolvePath(stored)) || null : null);
  stems.find = async (stored) => {
    if (!stored || stems.isMixPath(stored)) return null;
    try { return await window.api.findStems(MV.resolvePath(stored)); } catch (e) { return null; }
  };

  // The sound at 44.1 kHz (what the model expects), the channels one after the other
  async function toPcm(stored) {
    const bytes = await window.api.readSound(MV.resolvePath(stored));
    const u8 = ArrayBuffer.isView(bytes) ? bytes : new Uint8Array(bytes);
    const ab = u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
    const buf = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(ab);
    const channels = Math.min(2, buf.numberOfChannels);
    const frames = buf.length;
    const pcm = new Float32Array(channels * frames);
    for (let c = 0; c < channels; c++) pcm.set(buf.getChannelData(c), c * frames);
    return { pcm, frames, channels, seconds: buf.duration };
  }

  const cleanError = (e) => String((e && e.message) || e || '').replace(/^Error invoking remote method '[^']+': /, '').replace(/^Error: /, '');

  // Splits a sound (once at a time per sound). Resolves with { dir, files: { vocals, other, bass, drums } }.
  stems.split = (stored, opts = {}) => {
    const abs = MV.resolvePath(stored);
    if (jobs.has(abs)) return jobs.get(abs).promise;
    const quality = opts.quality || stems.quality();
    const job = {
      id: 'st' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      abs, stored, quality, name: opts.name || pretty(String(stored).split(/[\\/]/).pop().replace(/\.[^.]+$/, '')),
      done: 0, total: 0, ms: 0, at: Date.now(), t0: Date.now(), phase: 'prep', cancelled: false,
    };
    jobs.set(abs, job);
    changed();
    job.promise = (async () => {
      try {
        const have = await stems.find(stored);
        if (have && (have.quality === quality || have.quality === 'best')) return have;
        const { pcm, frames, channels } = await toPcm(stored);
        if (job.cancelled) throw new Error('cancelled');
        job.phase = 'run';
        job.t0 = Date.now();
        changed();
        const res = await window.api.splitStems({ id: job.id, source: abs, name: job.name, pcm, frames, channels, quality, bpm: opts.bpm || null, gpu: stems.gpuOn() });
        if (res && !res.cached && res.ms && job.total) store.set('mv.stemRate.' + quality, String(Math.round(res.ms / job.total)));
        try { MV.setLibrary(await window.api.getLibrary()); } catch (e) { /* the stems still work */ }
        return res;
      } catch (e) {
        const msg = cleanError(e);
        if (/cancelled/i.test(msg) && job.switchFast) { /* starts again with Fast below */ }
        else if (/cancelled/i.test(msg)) MV.toast('Stem split cancelled');
        else if (/stopped unexpectedly/i.test(msg) && quality === 'best' && avail && avail.fast && !opts.retry) {
          // most likely out of memory: try again with the smaller model
          job.retry = true;
        } else MV.toast('Could not split the stems: ' + msg, 6000);
        throw new Error(msg);
      } finally {
        jobs.delete(abs);
        changed();
      }
    })();
    const first = job.promise;
    job.promise = first.catch((e) => {
      if (job.switchFast) {
        MV.toast('Splitting with Fast quality instead. Choose Best again from the arrow next to Split.', 5000);
        return stems.split(stored, { ...opts, quality: 'fast', retry: true });
      }
      if (!job.retry) throw e;
      MV.toast('Not enough memory for Best quality. Trying Fast instead…', 5000);
      return stems.split(stored, { ...opts, quality: 'fast', retry: true });
    });
    return job.promise;
  };

  stems.cancel = (job) => {
    if (!job) return;
    job.cancelled = true;
    if (job.phase === 'run') window.api.cancelStems(job.id);
    changed();
  };

  if (window.api && window.api.onStemProgress) {
    window.api.onStemProgress((m) => {
      for (const j of jobs.values()) {
        if (j.id !== m.id) continue;
        if (m.testing != null) { j.testing = m.testing; if (m.gpu) j.gpu = true; continue; }
        if (m.ep) j.gpu = m.ep !== 'cpu';
        j.done = m.done || 0;
        j.total = m.total || j.total;
        j.ms = m.ms || 0;
        j.at = Date.now();
      }
      changed();
    });
  }

  // Time per model segment: measured in this job, else remembered from the last job of the same
  // quality. A segment that is already taking longer than that raises the estimate.
  function pace(j) {
    const since = Date.now() - j.at;
    const known = j.done ? j.ms / j.done : Number(store.get('mv.stemRate.' + j.quality, 0)) || 0;
    return { since, per: known ? Math.max(known, since * 1.15) : 0 };
  }
  // Progress 0..1, moving smoothly between the model's segments
  function progress(j) {
    if (j.phase !== 'run' || !j.total) return 0;
    const { since, per } = pace(j);
    const extra = per ? Math.min(0.9, since / per) : 0;
    return Math.min(0.99, (j.done + extra) / j.total);
  }
  function timeLeft(j) {
    if (j.phase !== 'run' || !j.total) return '';
    const { since, per } = pace(j);
    if (!per) return '';
    const left = Math.max(0, (j.total - j.done) * per - since) / 1000;
    if (left < 45) return 'less than a minute left';
    return `about ${Math.max(1, Math.round(left / 60))} min left`;
  }
  function statusText(j) {
    if (j.cancelled) return 'Stopping…';
    if (j.phase !== 'run') return 'Getting ready…';
    if (j.testing) return 'Testing your graphics card…';
    if (!j.total) {
      const ahead = [...jobs.values()].filter((o) => o !== j && o.phase === 'run' && o.total && o.at <= j.at).length;
      return ahead ? 'Waiting for the song before it…' : 'Starting…';
    }
    const pct = Math.round(progress(j) * 100) + '%';
    const left = timeLeft(j);
    const gpu = j.gpu ? ' · graphics card' : ' · processor';
    return (left ? `${pct} · ${left}` : pct) + gpu;
  }
  // Best on the processor can take many minutes: offer Fast (about 5 times faster) while waiting
  const FAST_RATIO = 5;
  function fastOffer(j) {
    if (j.quality !== 'best' || !avail || !avail.fast || j.phase !== 'run' || !j.total || j.cancelled || j.done < 1) return null;
    const { since, per } = pace(j);
    if (!per) return null;
    const left = Math.max(0, (j.total - j.done) * per - since) / 1000;
    const fastPer = Number(store.get('mv.stemRate.fast', 0)) || per / FAST_RATIO;
    const fast = (j.total * fastPer) / 1000;
    if (left < 120 || fast > left * 0.6) return null;
    return { left, fast };
  }
  const minutes = (s) => (s < 60 ? 'under a minute' : `about ${Math.round(s / 60)} min`);
  stems.useFast = (j) => {
    if (!j || j.quality !== 'best') return;
    j.switchFast = true;
    stems.setQuality('fast');
    stems.cancel(j);
  };

  // ---------- The progress panel (bottom right) ----------
  let ticker = null;
  function panel() {
    let p = document.getElementById('stemJobs');
    if (!p) {
      p = el('div', 'stem-jobs');
      p.id = 'stemJobs';
      document.body.append(p);
    }
    return p;
  }
  function renderPanel() {
    const p = panel();
    p.innerHTML = '';
    p.hidden = !jobs.size;
    for (const j of jobs.values()) {
      const item = el('div', 'sj-item');
      const top = el('div', 'sj-top');
      top.insertAdjacentHTML('beforeend', MV.icon('stems', 16));
      const title = el('b', null, `Splitting “${j.name}” into stems`);
      title.title = j.name;
      top.append(title);
      const x = el('button', 'tb-btn icon small sj-x');
      x.innerHTML = MV.icon('x', 14);
      x.title = 'Cancel';
      x.addEventListener('click', () => stems.cancel(j));
      top.append(x);
      const bar = el('div', 'sj-bar' + (j.phase !== 'run' ? ' busy' : ''));
      const fill = el('i');
      fill.style.width = (progress(j) * 100).toFixed(1) + '%';
      bar.append(fill);
      const sub = el('div', 'sj-sub', statusText(j));
      item.append(top, bar, sub);
      const fast = el('button', 'sj-fast');
      fast.addEventListener('click', () => stems.useFast(j));
      fast.title = 'Stops this split and starts again with the Fast model: about 5 times faster, a little less clean';
      item.append(fast);
      showFastOffer(item, j);
      item.dataset.id = j.id;
      p.append(item);
    }
    if (jobs.size && !ticker) ticker = setInterval(tick, 500);
    if (!jobs.size && ticker) { clearInterval(ticker); ticker = null; }
  }
  // updates the bars and texts without rebuilding anything
  function tick() {
    for (const j of jobs.values()) {
      document.querySelectorAll(`[data-id="${j.id}"]`).forEach((item) => {
        const fill = item.querySelector('.sj-bar i');
        if (fill) fill.style.width = (progress(j) * 100).toFixed(1) + '%';
        const sub = item.querySelector('.sj-sub');
        if (sub) sub.textContent = statusText(j);
        showFastOffer(item, j);
      });
    }
  }
  function showFastOffer(item, j) {
    const b = item.querySelector('.sj-fast');
    if (!b) return;
    const o = fastOffer(j);
    b.hidden = !o;
    if (o) b.textContent = `Too slow? Use Fast quality: done in ${minutes(o.fast)}`;
  }
  function changed() {
    renderPanel();
    updateSamplerBar();
  }

  // ---------- Sampler ----------
  const allOn = (st) => !st || !st.on || ORDER.every((n) => st.on.includes(n));

  // A sound loaded into the sampler gets its stems back if it was split before
  stems.attachExisting = async (t, stored) => {
    await stems.available();
    const res = await stems.find(stored);
    const s = t && t.sampler;
    if (!res || !s || s.path !== stored || s.stems) return;
    s.stems = { src: stored, dir: res.dir, on: [...ORDER] };
    updateSamplerBar();
  };

  async function setMix(t, on) {
    const s = t.sampler;
    const st = s.stems;
    if (!st) return;
    const all = ORDER.every((n) => on.includes(n));
    const path = all ? st.src : stems.mixPath(st.dir, on);
    const old = s.path;
    try {
      await MV.loadBuffer(path);
    } catch (e) {
      MV.toast('The stem files are missing. Split the sound again.', 4000);
      return;
    }
    MV.change(() => { st.on = ORDER.filter((n) => on.includes(n)); s.path = path; }, false);
    MV.pinBuffer(path);
    if (old !== path && stems.isMixPath(old) && MV.unpinBuffer) MV.unpinBuffer(old);
    if (S.player.G) S.player.G.sync();
    MV.prepareStretches(S.P);
    MV.renderAll();
  }

  function stopUsing(t) {
    const s = t.sampler;
    if (!s.stems) return;
    const src = s.stems.src;
    const old = s.path;
    MV.change(() => { s.path = src; s.stems = null; }, false);
    if (stems.isMixPath(old) && MV.unpinBuffer) MV.unpinBuffer(old);
    if (S.player.G) S.player.G.sync();
    MV.renderAll();
  }

  async function splitSampler(t) {
    const s = t.sampler;
    const src = s.stems ? s.stems.src : s.path;
    if (!src || stems.isMixPath(src)) return;
    let res;
    try { res = await stems.split(src, { name: pretty(s.name || t.name), bpm: s.bpm || null }); } catch (e) { return; }
    // the sampler may have got another sound in the meantime
    if (t.sampler !== s || s.path !== src) { MV.toast(`Stems of “${pretty(s.name || t.name)}” are ready in the library (Stems)`, 4000); return; }
    s.stems = { src, dir: res.dir, on: [...ORDER] };
    MV.markDirty && MV.markDirty();
    if (S.view === 'sampler') MV.renderSampler();
    MV.toast('Stems ready! Click Vocals, Melody, Bass or Drums to turn them on and off.', 5000);
  }

  function qualityMenu(anchor) {
    const q = stems.quality();
    MV.menu(anchor, [
      { header: true, label: 'Stem quality' },
      ...Object.entries(QUALITY).filter(([k]) => !avail || avail[k]).map(([k, v]) => ({
        label: (q === k ? '✓ ' : '    ') + v.label, title: v.tip, run: () => { stems.setQuality(k); updateSamplerBar(); },
      })),
      ...(stems.canGpu ? ['-', {
        label: (stems.gpuOn() ? '✓ ' : '    ') + 'Use the graphics card',
        title: 'Faster on many computers. It is tested on the first split and only used when it gives the same stems and is faster.',
        run: () => { store.set('mv.stemGpu', stems.gpuOn() ? '0' : '1'); },
      }] : []),
    ]);
  }

  stems.samplerBar = (t) => {
    const bar = el('div', 'sv-stems');
    bar.id = 'svStems';
    const s = t && t.sampler;
    if (!s || !s.path) { bar.hidden = true; return bar; }
    if (!avail) { bar.hidden = true; stems.available().then(updateSamplerBar); return bar; }
    if (!stems.enabled() && !s.stems) { bar.hidden = true; return bar; }
    const lbl = el('span', 'sv-lbl', 'Stems');
    bar.append(lbl);
    const src = s.stems ? s.stems.src : s.path;
    const job = stems.jobFor(src);
    if (job) {
      const box = el('div', 'sv-stem-job');
      box.dataset.id = job.id;
      box.append(el('span', 'sv-stem-txt', 'Splitting into vocals, melody, bass and drums…'));
      const pb = el('div', 'sj-bar' + (job.phase !== 'run' ? ' busy' : ''));
      const fill = el('i');
      fill.style.width = (progress(job) * 100).toFixed(1) + '%';
      pb.append(fill);
      box.append(pb, el('span', 'sj-sub', statusText(job)));
      const cancel = el('button', 'btn small-btn', 'Cancel');
      cancel.addEventListener('click', () => stems.cancel(job));
      box.append(cancel);
      bar.append(box);
      return bar;
    }
    if (s.stems) {
      const st = s.stems;
      const on = st.on && st.on.length ? st.on : ORDER;
      for (const n of ORDER) {
        const c = el('button', 'stem-chip' + (on.includes(n) ? ' on' : ''));
        c.style.setProperty('--sc', INFO[n].color);
        c.append(el('i'), el('span', null, INFO[n].label));
        c.title = `${INFO[n].tip}\nClick: on/off · Right-click: hear only ${INFO[n].label.toLowerCase()}`;
        c.addEventListener('click', () => {
          const next = on.includes(n) ? on.filter((x) => x !== n) : [...on, n];
          if (!next.length) { MV.toast('Keep at least one stem on'); return; }
          setMix(t, next);
        });
        c.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          setMix(t, on.length === 1 && on[0] === n ? [...ORDER] : [n]);
        });
        bar.append(c);
      }
      const all = el('button', 'btn small-btn' + (allOn(st) ? ' dim' : ''), 'All');
      all.title = 'Hear the original sound';
      all.addEventListener('click', () => setMix(t, [...ORDER]));
      bar.append(all);
      const more = el('button', 'tb-btn icon small');
      more.innerHTML = MV.icon('more', 16);
      more.title = 'More';
      more.addEventListener('click', () => MV.menu(more, [
        { label: 'Add the stems to the song as tracks', run: async () => {
          const res = await stems.find(st.src);
          if (res) stems.addTracks(res, { name: pretty(s.name || t.name), bpm: s.bpm, type: s.bpm ? 'loop' : 'oneshot' });
          else MV.toast('The stem files are missing. Split the sound again.');
        } },
        { label: 'Show the stem files', run: () => window.api.showStems(st.dir) },
        '-',
        { label: 'Stop using stems', run: () => stopUsing(t) },
      ]));
      bar.append(more);
      if (!allOn(st)) bar.append(el('span', 'sv-stem-hint', 'Your chops stay in place when you switch stems'));
      return bar;
    }
    const split = el('button', 'btn stem-split');
    split.insertAdjacentHTML('beforeend', MV.icon('stems', 16));
    split.append(el('span', null, 'Split stems'));
    split.insertAdjacentHTML('beforeend', MV.icon('chevDown', 14));
    split.title = 'AI splits the sound into vocals, melody, bass and drums, so you can sample just one of them. Works offline. Click the arrow for quality.';
    split.addEventListener('click', (e) => {
      const r = split.getBoundingClientRect();
      if (e.clientX > r.right - 22) qualityMenu(split);
      else splitSampler(t);
    });
    bar.append(split);
    const hint = el('span', 'sv-stem-hint');
    ORDER.forEach((n, i) => {
      const d = el('span', 'stem-dot');
      d.style.setProperty('--sc', INFO[n].color);
      hint.append(d, el('span', null, INFO[n].label + (i < ORDER.length - 1 ? '  ' : '')));
    });
    hint.append(el('span', 'sv-stem-q', '· ' + QUALITY[stems.quality()].label.toLowerCase()));
    bar.append(hint);
    return bar;
  };

  function updateSamplerBar() {
    if (S.view !== 'sampler' || !MV.samplerTrack) return;
    const old = document.getElementById('svStems');
    if (!old) return;
    const t = MV.samplerTrack();
    if (!t) return;
    old.replaceWith(stems.samplerBar(t));
  }

  // ---------- Song: four tracks from the stems ----------
  // scrolls the timeline so the new tracks can be seen
  function showTracks(made) {
    if (S.view !== 'song') return;
    requestAnimationFrame(() => {
      const first = document.querySelector(`.tl-row[data-tid="${made[0].id}"]`);
      const last = document.querySelector(`.tl-row[data-tid="${made[made.length - 1].id}"]`);
      if (last) last.scrollIntoView({ block: 'nearest' });
      if (first) first.scrollIntoView({ block: 'nearest' });
    });
  }

  function stemTrack(n, name, like) {
    const short = name.length > 16 ? name.slice(0, 15).trim() + '…' : name;
    const nt = MV.newTrack('audio', { name: `${INFO[n].label} · ${short}`, color: INFO[n].color });
    if (like) ['vol', 'pan', 'reverb', 'delay', 'pump'].forEach((k) => { if (like[k] != null) nt[k] = like[k]; });
    return nt;
  }

  stems.addTracks = async (res, opts = {}) => {
    const name = opts.name || 'Stems';
    const step = opts.step != null ? opts.step : Math.floor(S.player.currentStep() / SPB) * SPB;
    await Promise.all(ORDER.map((n) => MV.loadBuffer(res.files[n])));
    const before = MV.snapshot();
    const made = [];
    for (const n of ORDER) {
      const nt = stemTrack(n, name);
      const c = await MV.makeAudioClip(nt, { path: res.files[n], name: `${INFO[n].label} · ${name}`, type: opts.type || 'oneshot', bpm: opts.bpm || null }, step);
      nt.clips.push(c);
      made.push(nt);
    }
    // the four stems are one group in the timeline (it can be folded into one row)
    const group = { id: MV.uid(), name: 'Stems · ' + name };
    made.forEach((nt) => { nt.group = group; });
    S.P.tracks.push(...made);
    made.forEach((nt) => MV.pinBuffer(nt.clips[0].path));
    MV.commit(before);
    S.trackId = made[0].id;
    if (S.player.G) S.player.G.sync();
    MV.prepareStretches(S.P);
    MV.renderAll();
    showTracks(made);
    MV.toast(`Added 4 stem tracks: ${ORDER.map((n) => INFO[n].label).join(', ')}`, 4000);
  };

  // Right-click an audio clip > Split into stems
  stems.splitClip = async (t, c) => {
    if (!c || !c.path) return;
    const name = pretty(c.name || 'Audio');
    let res;
    try { res = await stems.split(c.path, { name, bpm: c.loop ? c.origBpm : null }); } catch (e) { return; }
    await Promise.all(ORDER.map((n) => MV.loadBuffer(res.files[n]).catch(() => null)));
    const before = MV.snapshot();
    let idx = S.P.tracks.indexOf(t);
    if (idx < 0) idx = S.P.tracks.length - 1;
    const made = ORDER.map((n, k) => {
      const nt = stemTrack(n, name, t);
      const nc = JSON.parse(JSON.stringify(c));
      nc.id = MV.uid();
      nc.path = res.files[n];
      nc.name = `${INFO[n].label} · ${name}`;
      nt.clips.push(nc);
      S.P.tracks.splice(idx + 1 + k, 0, nt);
      return nt;
    });
    if (S.P.tracks.includes(t)) t.mute = true;
    // the original and its stems are one group in the timeline
    const group = { id: MV.uid(), name: 'Stems · ' + name };
    if (S.P.tracks.includes(t)) t.group = group;
    made.forEach((nt) => { nt.group = group; });
    made.forEach((nt) => MV.pinBuffer(nt.clips[0].path));
    MV.commit(before);
    S.trackId = made[0].id;
    if (S.player.G) S.player.G.sync();
    MV.prepareStretches(S.P);
    MV.renderAll();
    showTracks(made);
    MV.toast('Stems ready: 4 new tracks under the original, which is muted. Ctrl+Z undoes it.', 5000);
  };

  // Right-click a sound in the library > Split into stems
  stems.splitItem = async (item) => {
    const name = pretty(item.name);
    let bpm = item.bpm || null;
    const loop = item.type === 'loop';
    if (loop && !bpm) {
      try { const d = await MV.analysis.tempoFor(item, await MV.loadBuffer(item.path)); if (d && d.confidence >= 0.3) bpm = d.bpm; } catch (e) { /* plays at its own speed */ }
    }
    let res;
    try { res = await stems.split(item.path, { name, bpm }); } catch (e) { return; }
    await stems.addTracks(res, { name, bpm, type: loop && bpm ? 'loop' : 'oneshot' });
  };

  stems.available();
})(window.MV);
