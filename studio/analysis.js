'use strict';
// Ljudanalys: FFT, transienter (för chopping), BPM, tonart och tidsstretch som behåller tonhöjden (WSOLA).
// Allt körs lokalt i appen utan internet.

(function (MV) {
  const A = (MV.analysis = {});

  // ---------- Grundfunktioner ----------
  function mono(buffer) {
    const n = buffer.length;
    const out = new Float32Array(n);
    const ch = buffer.numberOfChannels;
    for (let c = 0; c < ch; c++) {
      const d = buffer.getChannelData(c);
      for (let i = 0; i < n; i++) out[i] += d[i] / ch;
    }
    return out;
  }
  A.mono = mono;

  // Halverar samplingsfrekvensen `times` gånger (enkel medelvärdesfiltrering räcker för analys)
  function decimate(x, times) {
    let y = x;
    for (let t = 0; t < times; t++) {
      const n = Math.floor(y.length / 2);
      const z = new Float32Array(n);
      for (let i = 0; i < n; i++) z[i] = 0.5 * (y[2 * i] + y[2 * i + 1]);
      y = z;
    }
    return y;
  }

  const fftCache = new Map();
  function fftTables(n) {
    if (fftCache.has(n)) return fftCache.get(n);
    const rev = new Uint32Array(n);
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      rev[i] = r;
    }
    const cos = new Float64Array(n / 2);
    const sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      cos[i] = Math.cos((2 * Math.PI * i) / n);
      sin[i] = -Math.sin((2 * Math.PI * i) / n);
    }
    const win = new Float64Array(n);
    for (let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    const t = { rev, cos, sin, win };
    fftCache.set(n, t);
    return t;
  }

  // Magnitudspektrum för en ruta (fönstrad). Returnerar n/2 värden.
  function magSpectrum(x, offset, n, re, im, mag) {
    const { rev, cos, sin, win } = fftTables(n);
    for (let i = 0; i < n; i++) {
      const v = offset + i < x.length ? x[offset + i] * win[i] : 0;
      re[rev[i]] = v;
      im[rev[i]] = 0;
    }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2;
      const step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = 0; j < half; j++) {
          const k = j * step;
          const a = i + j, b = a + half;
          const tr = re[b] * cos[k] - im[b] * sin[k];
          const ti = re[b] * sin[k] + im[b] * cos[k];
          re[b] = re[a] - tr; im[b] = im[a] - ti;
          re[a] += tr; im[a] += ti;
        }
      }
    }
    for (let i = 0; i < n / 2; i++) mag[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
    return mag;
  }

  // Spektralt flöde (onset-styrka) per ruta
  function onsetEnvelope(x, sr, n = 1024, hop = 256) {
    const frames = Math.max(0, Math.floor((x.length - n) / hop) + 1);
    const env = new Float32Array(frames);
    const re = new Float64Array(n), im = new Float64Array(n);
    let prev = new Float64Array(n / 2), cur = new Float64Array(n / 2);
    for (let f = 0; f < frames; f++) {
      magSpectrum(x, f * hop, n, re, im, cur);
      let flux = 0;
      for (let i = 1; i < n / 2; i++) {
        const v = Math.log1p(cur[i] * 10);
        const d = v - prev[i];
        if (d > 0) flux += d;
        prev[i] = v;
      }
      env[f] = flux;
    }
    return { env, fps: sr / hop, hop };
  }

  // ---------- Transienter (för automatisk chopping) ----------
  // sensitivity 0..1 (högre = fler klipp). Returnerar starttider i sekunder (alltid med 0).
  A.findSlices = function (buffer, sensitivity = 0.5, maxSlices = 32, minGapSec = 0.07) {
    let x = mono(buffer);
    let sr = buffer.sampleRate;
    const dec = sr > 30000 ? 1 : 0;
    const y = decimate(x, dec);
    const ysr = sr / (dec ? 2 : 1);
    const { env, fps, hop } = onsetEnvelope(y, ysr, 1024, 256);
    if (!env.length) return [0];
    // normalisera
    let mx = 0;
    for (const v of env) if (v > mx) mx = v;
    if (mx <= 0) return [0];
    const e = env.map((v) => v / mx);
    const W = 8;
    const k = 1.15 + (1 - sensitivity) * 1.6;
    const minGap = Math.round(fps * minGapSec);
    const peaks = [];
    for (let i = 1; i < e.length - 1; i++) {
      if (e[i] < e[i - 1] || e[i] < e[i + 1]) continue;
      let s = 0, c = 0;
      for (let j = Math.max(0, i - W); j <= Math.min(e.length - 1, i + W); j++) { s += e[j]; c++; }
      const mean = s / c;
      if (e[i] > mean * k + 0.04 + (1 - sensitivity) * 0.08) peaks.push({ i, v: e[i] });
    }
    // minsta avstånd: behåll starkaste
    peaks.sort((a, b) => b.v - a.v);
    const chosen = [];
    for (const p of peaks) {
      if (chosen.every((q) => Math.abs(q.i - p.i) >= minGap)) chosen.push(p);
      if (chosen.length >= maxSlices - 1) break;
    }
    chosen.sort((a, b) => a.i - b.i);
    const n = 1024;
    let times = chosen.map((p) => Math.max(0, (p.i * hop + n * 0.25) / ysr - 0.004));
    // nollgenomgång nära
    times = times.map((t) => snapZero(x, sr, t));
    times = times.filter((t) => t > 0.02 && t < buffer.duration - 0.03);
    const out = [0];
    for (const t of times) if (t - out[out.length - 1] > 0.03) out.push(t);
    return out;
  };

  function snapZero(x, sr, t) {
    const i0 = Math.round(t * sr);
    const r = Math.round(sr * 0.003);
    let best = i0, bestV = Infinity;
    for (let i = Math.max(1, i0 - r); i < Math.min(x.length - 1, i0 + r); i++) {
      if ((x[i - 1] <= 0 && x[i] >= 0) || (x[i - 1] >= 0 && x[i] <= 0)) {
        const v = Math.abs(i - i0);
        if (v < bestV) { bestV = v; best = i; }
      }
    }
    return best / sr;
  }

  // Närmaste nollgenomgång (inga klick när en bit börjar)
  const monoCache = new WeakMap();
  A.snapZero = (buffer, t) => {
    let x = monoCache.get(buffer);
    if (!x) { x = mono(buffer); monoCache.set(buffer, x); }
    return snapZero(x, buffer.sampleRate, t);
  };
  // Klipper bort tystnad i början och slutet. Returnerar { from, to } i sekunder.
  A.silenceBounds = (buffer, thresholdDb = -48) => {
    const thr = Math.pow(10, thresholdDb / 20);
    const n = buffer.length;
    let a = n, b = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const d = buffer.getChannelData(c);
      let i = 0;
      while (i < n && Math.abs(d[i]) < thr) i++;
      let j = n - 1;
      while (j > i && Math.abs(d[j]) < thr) j--;
      a = Math.min(a, i);
      b = Math.max(b, j);
    }
    if (b <= a) return { from: 0, to: buffer.duration };
    const sr = buffer.sampleRate;
    return { from: Math.max(0, a / sr - 0.005), to: Math.min(buffer.duration, b / sr + 0.03) };
  };
  A.peakLevel = (buffer) => {
    let m = 0;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const d = buffer.getChannelData(c);
      for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > m) m = v; }
    }
    return m;
  };
  A.equalSlices = (duration, n) => Array.from({ length: n }, (_, i) => (i * duration) / n);

  // ---------- Chop modes (0.8) ----------
  // All onsets of a sound with their strength (0..1), computed once per sound.
  const onsetCache = new WeakMap();
  A.onsets = function (buffer) {
    if (onsetCache.has(buffer)) return onsetCache.get(buffer);
    const x = mono(buffer);
    const sr = buffer.sampleRate;
    const dec = sr > 30000 ? 1 : 0;
    const y = decimate(x, dec);
    const ysr = sr / (dec ? 2 : 1);
    const { env, hop } = onsetEnvelope(y, ysr, 1024, 256);
    let mx = 0;
    for (const v of env) if (v > mx) mx = v;
    const out = [];
    if (mx > 0) {
      const W = 8;
      for (let i = 1; i < env.length - 1; i++) {
        const v = env[i] / mx;
        if (env[i] < env[i - 1] || env[i] < env[i + 1] || v < 0.03) continue;
        let s = 0, c = 0;
        for (let j = Math.max(0, i - W); j <= Math.min(env.length - 1, i + W); j++) { s += env[j] / mx; c++; }
        const prom = v - s / c; // how much it stands out from its surroundings
        if (prom <= 0.01) continue;
        out.push({ t: Math.max(0, (i * hop + 256) / ysr - 0.004), v, prom });
      }
    }
    onsetCache.set(buffer, out);
    return out;
  };
  const tidySlices = (buffer, times, minGap = 0.05) => {
    const dur = buffer.duration;
    const out = [0];
    for (const t of times.map((t) => A.snapZero(buffer, t)).sort((a, b) => a - b)) {
      if (t > 0.02 && t < dur - 0.03 && t - out[out.length - 1] >= minGap) out.push(t);
    }
    return out;
  };
  // the strongest onset near `target` (within `win` seconds), else null
  function onsetNear(list, target, win) {
    let best = null, bs = -1;
    for (const o of list) {
      const d = Math.abs(o.t - target);
      if (d > win) continue;
      const score = o.prom * (1 - 0.6 * (d / win));
      if (score > bs) { bs = score; best = o; }
    }
    return best;
  }

  // Smart: n slices spread evenly over the sound, each moved onto the hit closest to its place.
  // With a tempo the grid follows the beat (half beats up to bars, whatever gives about n slices).
  A.smartSlices = function (buffer, n = 16, bpm = null) {
    const dur = buffer.duration;
    const list = A.onsets(buffer);
    let unit = dur / n, start = 0;
    if (bpm) {
      const beat = 60 / bpm;
      const units = [0.5, 1, 2, 4, 8, 16, 32].map((b) => b * beat);
      unit = units.reduce((a, b) => (Math.abs(Math.log(b / (dur / n))) < Math.abs(Math.log(a / (dur / n))) ? b : a));
      // the beat grid starts at the first hit when the sound begins with near-silence
      const first = onsetNear(list, 0, Math.min(beat / 2, 0.25));
      if (first && first.t > 0.02) {
        let lead = 0, all = 0;
        const d = buffer.getChannelData(0), end = Math.floor(first.t * buffer.sampleRate);
        for (let i = 0; i < d.length; i += 16) { const a = Math.abs(d[i]); if (a > all) all = a; if (i < end && a > lead) lead = a; }
        if (lead < all * 0.08) start = first.t;
      }
    }
    const count = Math.max(1, Math.min(32, Math.round((dur - start) / unit)));
    const times = [];
    for (let k = 1; k < count; k++) {
      const target = start + k * unit;
      if (target >= dur - 0.05) break;
      const o = onsetNear(list, target, unit * (bpm ? 0.2 : 0.45));
      times.push(o ? o.t : target);
    }
    if (start > 0.03) times.unshift(start);
    return tidySlices(buffer, times, Math.min(0.05, unit / 3));
  };

  // Transient: at every clear hit (sensitivity 0..1). Long stretches without slices are filled with
  // their strongest hits, so a whole song never ends up with one minute-long slice.
  A.transientSlices = function (buffer, sens = 0.5, max = 32) {
    const dur = buffer.duration;
    const list = A.onsets(buffer);
    const thr = 0.5 - sens * 0.45;
    const minGap = 0.07 + (1 - sens) * 0.08;
    const strong = list.filter((o) => o.prom >= thr * 0.6 && o.v >= thr).sort((a, b) => b.prom - a.prom);
    let chosen = [];
    for (const o of strong) {
      if (chosen.every((q) => Math.abs(q.t - o.t) >= minGap)) chosen.push(o);
      if (chosen.length >= max - 1) break;
    }
    // fill gaps longer than an even share of the sound; when all slices are used, the most
    // crowded one gives up its place
    const maxLen = Math.max(0.4, (dur / max) * 2.5);
    let guard = 0;
    while (guard++ < 96) {
      chosen.sort((a, b) => a.t - b.t);
      const times = [0, ...chosen.map((o) => o.t), dur];
      let gi = -1, gl = 0;
      for (let i = 0; i + 1 < times.length; i++) if (times[i + 1] - times[i] > gl) { gl = times[i + 1] - times[i]; gi = i; }
      if (gl <= maxLen) break;
      if (chosen.length >= max - 1) {
        // the slice whose neighbours are closest together (weakest first on ties) goes
        let ri = -1, rs = Infinity;
        for (let i = 0; i < chosen.length; i++) {
          const prev = i ? chosen[i - 1].t : 0, next = i + 1 < chosen.length ? chosen[i + 1].t : dur;
          const sc = (next - prev) * (1 + chosen[i].prom * 0.2);
          if (sc < rs) { rs = sc; ri = i; }
        }
        if (rs >= gl) break;
        chosen.splice(ri, 1);
      }
      const a = times[gi], b = times[gi + 1];
      const inside = list.filter((o) => o.t > a + minGap && o.t < b - minGap && Math.abs(o.t - (a + b) / 2) < (b - a) * 0.35).sort((x, y) => y.prom - x.prom)[0];
      chosen.push(inside || { t: (a + b) / 2, prom: 0 });
    }
    return tidySlices(buffer, chosen.map((o) => o.t), Math.min(minGap, 0.05));
  };

  // Vocal: words or phrases, found from where the sound gets quiet. Returns { slices, ends }:
  // each slice starts at a word/phrase and `ends` says where its sound stops (the silence after it
  // is not played). mode 'words' splits at short pauses, 'phrases' only at longer ones.
  A.vocalSlices = function (buffer, mode = 'phrases', max = 32) {
    const sr = buffer.sampleRate;
    const x = mono(buffer);
    const hop = Math.round(sr * 0.01);
    const frames = Math.floor(x.length / hop);
    const rms = new Float32Array(frames);
    let top = 0;
    for (let f = 0; f < frames; f++) {
      let s = 0;
      for (let i = f * hop, e = i + hop; i < e; i++) s += x[i] * x[i];
      rms[f] = Math.sqrt(s / hop);
      if (rms[f] > top) top = rms[f];
    }
    if (top <= 1e-5) return { slices: [0], ends: [buffer.duration] };
    // noise floor: the quietest tenth
    const sorted = Array.from(rms).sort((a, b) => a - b);
    const floor = sorted[Math.floor(sorted.length * 0.1)] || 0;
    const thr = Math.max(floor * 3, top * (mode === 'words' ? 0.08 : 0.06));
    const minGap = mode === 'words' ? 0.06 : 0.28;
    let segs = [];
    let on = -1, quiet = 0;
    for (let f = 0; f < frames; f++) {
      if (rms[f] >= thr) {
        if (on < 0) on = f;
        quiet = 0;
      } else if (on >= 0) {
        quiet++;
        if (quiet * 0.01 >= minGap) { segs.push([on, f - quiet + 1]); on = -1; quiet = 0; }
      }
    }
    if (on >= 0) segs.push([on, frames]);
    segs = segs.map(([a, b]) => [Math.max(0, a * 0.01 - 0.015), Math.min(buffer.duration, b * 0.01 + 0.04)]).filter(([a, b]) => b - a >= 0.08);
    // a very long stretch without pauses (singing over a full band) is split at its quietest moments
    const maxLen = Math.max(4, buffer.duration / 16);
    for (let guard = 0; guard < 64; guard++) {
      let li = -1, ll = 0;
      segs.forEach(([a, b], i) => { if (b - a > ll) { ll = b - a; li = i; } });
      if (ll <= maxLen) break;
      const [a, b] = segs[li];
      const f0 = Math.floor((a + (b - a) * 0.15) / 0.01), f1 = Math.floor((a + (b - a) * 0.85) / 0.01);
      let mf = f0, mv = Infinity;
      for (let f = f0; f < f1; f++) { const v = (rms[f - 1] || 0) + rms[f] + (rms[f + 1] || 0); if (v < mv) { mv = v; mf = f; } }
      const cut = mf * 0.01;
      segs.splice(li, 1, [a, cut], [cut, b]);
    }
    // too many: join neighbours, the shortest pair (and shortest pause) first, so they stay even
    while (segs.length > max) {
      let gi = 0, gl = Infinity;
      for (let i = 0; i + 1 < segs.length; i++) {
        const sc = (segs[i + 1][1] - segs[i][0]) + (segs[i + 1][0] - segs[i][1]) * 2;
        if (sc < gl) { gl = sc; gi = i; }
      }
      segs.splice(gi, 2, [segs[gi][0], segs[gi + 1][1]]);
    }
    if (!segs.length) return { slices: [0], ends: [buffer.duration] };
    const slices = segs.map(([a]) => A.snapZero(buffer, a));
    slices[0] = Math.max(0, slices[0]);
    return { slices, ends: segs.map(([, b]) => b) };
  };

  // ---------- BPM ----------
  // Returns { bpm, confidence (0-1), bars, onsets, fits } or null.
  // 1. An onset curve (where sounds start) is autocorrelated: each tempo is scored by how well the
  //    curve repeats after one beat, two beats and one bar (and a half beat).
  // 2. A loop is almost always a whole number of bars (1, 2, 4, 8, 16 or 32), so its length gives
  //    the exact tempo. That tempo is used when the music agrees with it reasonably well, so a
  //    rhythm of dotted notes is not taken for the beat.
  // 3. The confidence compares the chosen tempo with the best tempo that is not the same beat
  //    (half or double), so a doubtful result is reported as doubtful.
  A.detectBpm = function (buffer) {
    const dur = buffer.duration;
    if (dur < 1.2) return null;
    const maxLen = Math.min(buffer.length, Math.round(buffer.sampleRate * 30));
    let x = mono(buffer).subarray(0, maxLen);
    let sr = buffer.sampleRate;
    const times = sr > 30000 ? 2 : 1;
    x = decimate(x, times);
    sr = sr / Math.pow(2, times);
    const { env, fps } = onsetEnvelope(x, sr, 512, 128);
    if (env.length < 32) return null;
    // remove the local mean
    const W = Math.round(fps * 0.5);
    const e = new Float32Array(env.length);
    let acc = 0;
    for (let i = 0; i < env.length; i++) {
      acc += env[i];
      if (i >= W) acc -= env[i - W];
      e[i] = Math.max(0, env[i] - acc / Math.min(i + 1, W));
    }
    const n = e.length;
    const lagFor = (bpm) => (60 * fps) / bpm;
    // autocorrelation per overlapping frame, so long lags are not punished for being long
    const acCache = new Map();
    const ac = (lag) => {
      if (lag < 1 || lag + 2 >= n * 0.75) return null;
      const key = Math.round(lag * 8);
      if (acCache.has(key)) return acCache.get(key);
      const l0 = Math.floor(lag), fr = lag - l0;
      const m = n - l0 - 1;
      let s = 0;
      for (let i = 0; i < m; i++) s += e[i] * (e[i + l0] * (1 - fr) + e[i + l0 + 1] * fr);
      const v = s / m;
      acCache.set(key, v);
      return v;
    };
    let e2 = 0;
    for (let i = 0; i < n; i++) e2 += e[i] * e[i];
    e2 /= n;
    if (e2 <= 1e-12) return null;
    const score = (bpm) => {
      const l = lagFor(bpm);
      const parts = [[l, 1], [l * 2, 0.6], [l * 4, 0.6], [l / 2, 0.3]];
      let s = 0, w = 0;
      for (const [lag, wt] of parts) { const v = ac(lag); if (v != null) { s += v * wt; w += wt; } }
      return w ? s / w / e2 : 0;
    };
    // a gentle preference for usual tempos, so a beat is not taken for a half or double beat
    const prior = (bpm) => 1 - Math.min(0.2, Math.abs(Math.log2(bpm / 118)) * 0.28);
    const curve = [];
    let best = 0, bestBpm = 0;
    for (let bpm = 60; bpm <= 200; bpm += 0.25) {
      const v = score(bpm) * prior(bpm);
      curve.push([bpm, v]);
      if (v > best) { best = v; bestBpm = bpm; }
    }
    if (!bestBpm || best <= 0) return null;
    // refine around the best value
    for (let bpm = bestBpm - 0.25; bpm <= bestBpm + 0.25; bpm += 0.05) {
      const v = score(bpm) * prior(bpm);
      if (v > best) { best = v; bestBpm = bpm; }
    }
    const fold = (b) => { while (b < 70) b *= 2; while (b > 180) b /= 2; return b; };
    let bpm = bestBpm;
    // the length of a loop: whole bars
    let fits = false;
    let fitRatio = 0;
    if (dur <= 72) {
      const cands = new Set();
      for (const bars of [1, 2, 4, 8, 16, 32, 64]) {
        const b = (240 * bars) / dur;
        if (b >= 35 && b <= 360) cands.add(Math.round(fold(b) * 1000) / 1000);
      }
      let pick = null, pickV = 0;
      for (const b of cands) {
        // the tempo the length gives, or the same beat at half or double speed
        const v = Math.max(score(b) * prior(b), b / 2 >= 60 ? score(b / 2) * prior(b / 2) : 0, b * 2 <= 200 ? score(b * 2) * prior(b * 2) : 0);
        if (v > pickV) { pickV = v; pick = b; }
      }
      fitRatio = pick ? pickV / best : 0;
      if (pick && pickV >= best * 0.45) { bpm = pick; fits = true; }
    }
    bpm = fold(bpm);
    // confidence: the chosen beat against the best different beat
    const same = (a, b) => [1, 2, 0.5, 4, 0.25].some((k) => Math.abs(a * k - b) / b < 0.035);
    const mine = Math.max(score(bpm) * prior(bpm), score(bpm / 2) * prior(bpm / 2), bpm * 2 <= 200 ? score(bpm * 2) * prior(bpm * 2) : 0);
    let rival = 0;
    for (const [b, v] of curve) if (!same(bpm, b) && v > rival) rival = v;
    const margin = mine > 0 ? (mine - rival) / mine : -1; // below 0: another beat is stronger
    let conf;
    if (fits) {
      // the loop's length agrees: sure when the music agrees well too, less sure when another beat
      // (a dotted rhythm, an odd meter) is stronger
      conf = 0.35 + 0.6 * Math.max(0, Math.min(1, (fitRatio - 0.5) / 0.45)) - 0.5 * Math.max(0, -margin);
    } else {
      conf = Math.max(0, Math.min(1, margin * 2.2));
      if (dur <= 40) conf *= 0.7;
    }
    conf = Math.max(0, Math.min(1, conf));
    // clear hits (to tell loops from single sounds)
    let onsets = 0, emax = 0;
    for (const v of e) if (v > emax) emax = v;
    for (let i = 1; i < e.length - 1; i++) if (e[i] > emax * 0.3 && e[i] >= e[i - 1] && e[i] > e[i + 1]) onsets++;
    if (onsets < 3) conf = Math.min(conf, 0.2);
    const r = Math.round(bpm);
    bpm = Math.abs(bpm - r) < 0.08 ? r : Math.round(bpm * 100) / 100;
    // how many bars the sound is at this tempo (0 when it is not a whole number of bars)
    const barsF = (dur * bpm) / 240;
    const bars = Math.abs(barsF - Math.round(barsF)) < 0.04 && Math.round(barsF) >= 1 ? Math.round(barsF) : 0;
    return { bpm, confidence: Math.round(conf * 100) / 100, bars, onsets, fits };
  };

  // The tempo of a sound. Reliable information comes first: the tempo in its name or from its pack,
  // the number of bars in its name, the tempo stored in the file. Only then is it worked out by
  // listening, with a confidence: below 0.5 it is a guess that should be checked.
  A.tempoFor = async function (item, buf) {
    const named = item ? A.parseName(item.name || '') : {};
    if (item && item.bpm) return { bpm: item.bpm, confidence: 1, source: 'pack' };
    if (named.bpm) return { bpm: named.bpm, confidence: 1, source: 'name' };
    if (named.bars && buf && buf.duration > 0.5) {
      const b = (240 * named.bars) / buf.duration;
      if (b >= 50 && b <= 220) return { bpm: Math.round(b * 100) / 100, confidence: 0.95, source: 'bars' };
    }
    if (item && item.path && window.api && window.api.audioMeta) {
      try {
        const m = await window.api.audioMeta(MV.resolvePath(item.path));
        if (m && m.bpm) return { bpm: m.bpm, confidence: 1, source: 'file' };
      } catch (e) { /* no tempo in the file */ }
    }
    const d = buf ? A.detectBpm(buf) : null;
    return d ? Object.assign(d, { source: 'analysis' }) : null;
  };

  // ---------- Tonart ----------
  const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  A.NAMES = NAMES;

  function corr(a, b) {
    const ma = a.reduce((s, v) => s + v, 0) / 12, mb = b.reduce((s, v) => s + v, 0) / 12;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < 12; i++) {
      num += (a[i] - ma) * (b[i] - mb);
      da += (a[i] - ma) ** 2;
      db += (b[i] - mb) ** 2;
    }
    return num / Math.sqrt(da * db || 1);
  }

  // Returnerar { tonic, minor, name: 'Am' | 'F#', confidence } eller null
  function chromaOf(buffer) {
    if (buffer.duration < 0.2) return null;
    const maxLen = Math.min(buffer.length, Math.round(buffer.sampleRate * 40));
    let x = mono(buffer).subarray(0, maxLen);
    let sr = buffer.sampleRate;
    const times = sr > 30000 ? 2 : 1;
    x = decimate(x, times);
    sr /= Math.pow(2, times);
    const n = 4096, hop = 2048;
    const re = new Float64Array(n), im = new Float64Array(n), mag = new Float64Array(n / 2);
    const chroma = new Float64Array(12);
    for (let off = 0; off + n <= x.length || off === 0; off += hop) {
      magSpectrum(x, off, n, re, im, mag);
      for (let i = 1; i < n / 2; i++) {
        const f = (i * sr) / n;
        if (f < 40 || f > 2000) continue;
        chroma[(((Math.round(12 * Math.log2(f / 440)) + 69) % 12) + 12) % 12] += mag[i] * mag[i];
      }
      if (off + n > x.length) break;
    }
    return chroma;
  }

  A.detectKey = function (buffer) {
    if (buffer.duration < 0.25) return null;
    const maxLen = Math.min(buffer.length, Math.round(buffer.sampleRate * 40));
    let x = mono(buffer).subarray(0, maxLen);
    let sr = buffer.sampleRate;
    const times = sr > 30000 ? 2 : 1;
    x = decimate(x, times);
    sr /= Math.pow(2, times);
    const n = 4096, hop = 2048;
    const re = new Float64Array(n), im = new Float64Array(n), mag = new Float64Array(n / 2);
    const chroma = new Float64Array(12);
    const binPc = new Int8Array(n / 2).fill(-1);
    for (let i = 1; i < n / 2; i++) {
      const f = (i * sr) / n;
      if (f < 55 || f > 2000) continue;
      binPc[i] = (((Math.round(12 * Math.log2(f / 440)) + 69) % 12) + 12) % 12;
    }
    let frames = 0;
    for (let off = 0; off + n <= x.length; off += hop) {
      magSpectrum(x, off, n, re, im, mag);
      for (let i = 1; i < n / 2; i++) if (binPc[i] >= 0) chroma[binPc[i]] += Math.log1p(mag[i]);
      frames++;
    }
    if (!frames) return null;
    let best = -2, second = -2, res = null;
    for (let t = 0; t < 12; t++) {
      for (const minor of [false, true]) {
        const prof = minor ? MINOR : MAJOR;
        const rot = Array.from({ length: 12 }, (_, i) => prof[(i - t + 12) % 12]);
        const c = corr(Array.from(chroma), rot);
        if (c > best) { second = best; best = c; res = { tonic: t, minor }; }
        else if (c > second) second = c;
      }
    }
    if (!res) return null;
    return { ...res, name: NAMES[res.tonic] + (res.minor ? 'm' : ''), confidence: Math.round(Math.max(0, best - second) * 100) / 100 + Math.round(best * 100) / 1000 };
  };

  // Starkaste tonen i ett enstaka ljud (t.ex. en basnot): returnerar { name: 'F', confidence }
  A.detectPitch = function (buffer) {
    const k = chromaOf(buffer);
    if (!k) return null;
    let best = 0, sum = 0;
    for (let i = 0; i < 12; i++) { sum += k[i]; if (k[i] > k[best]) best = i; }
    const share = k[best] / (sum || 1);
    return { name: NAMES[best], confidence: Math.round(share * 100) / 100 };
  };

  // Läs tempo och tonart ur filnamnet: "Loop_124bpm_Am", "chords 120 BPM F# minor"
  A.parseName = function (name) {
    const s = String(name || '');
    const out = {};
    const b = /(?:^|[^0-9])(\d{2,3})\s*-?_?\s*bpm/i.exec(s) || /bpm\s*-?_?\s*(\d{2,3})(?:[^0-9]|$)/i.exec(s);
    if (b) {
      const v = Number(b[1]);
      if (v >= 50 && v <= 220) out.bpm = v;
    }
    const bars = /(?:^|[^0-9])(\d{1,2})\s*-?_?\s*bars?(?:[^a-z]|$)/i.exec(s);
    if (bars && Number(bars[1]) >= 1 && Number(bars[1]) <= 64) out.bars = Number(bars[1]);
    const k = /(?:^|[\s_\-\(\[])([A-G])(#|♯|b|♭)?\s?(maj(?:or)?|min(?:or)?|m|moll|dur)?(?=$|[\s_\-\)\].])/.exec(s);
    const tail = /(?:^|[\s_\-])([A-G])(#|b)?$/.exec(s.replace(/\.[a-z0-9]+$/i, '').trim());
    const m = k && (k[2] || k[3]) ? k : tail;
    if (m) {
      let t = NAMES.indexOf(m[1]);
      if (m[2] === '#' || m[2] === '♯') t = (t + 1) % 12;
      if (m[2] === 'b' || m[2] === '♭') t = (t + 11) % 12;
      const minor = !!m[3] && /^(m|min|minor|moll)$/i.test(m[3]);
      out.key = NAMES[t] + (minor ? 'm' : '');
    }
    return out;
  };

  // ---------- Tidsstretch (WSOLA) ----------
  // ratio = ny längd / gammal längd. Behåller tonhöjden. Returnerar en AudioBuffer.
  // timeStretchAsync gör samma sak men lämnar över till appen ofta, så uppspelningen inte hackar.
  A.timeStretchAsync = async function (ctx, buffer, ratio) {
    const it = stretchIter(ctx, buffer, ratio);
    let t0 = performance.now();
    for (;;) {
      const r = it.next();
      if (r.done) return r.value;
      if (performance.now() - t0 > 6) {
        await new Promise((res) => setTimeout(res, 0));
        t0 = performance.now();
      }
    }
  };
  A.timeStretch = function (ctx, buffer, ratio) {
    const it = stretchIter(ctx, buffer, ratio);
    for (;;) { const r = it.next(); if (r.done) return r.value; }
  };
  function* stretchIter(ctx, buffer, ratio) {
    if (Math.abs(ratio - 1) < 0.002) return buffer;
    const sr = buffer.sampleRate;
    const N = Math.max(512, 2 * Math.round((0.046 * sr) / 2));
    const Hs = N / 2;
    const tol = Math.round(N / 4);
    const Ha = Hs / ratio;
    const inLen = buffer.length;
    const outLen = Math.max(1, Math.round(inLen * ratio));
    const ch = buffer.numberOfChannels;
    const src = [];
    for (let c = 0; c < ch; c++) src.push(buffer.getChannelData(c));
    const m = mono(buffer);
    const out = Array.from({ length: ch }, () => new Float32Array(outLen + N));
    const norm = new Float32Array(outLen + N);
    const win = new Float32Array(N);
    for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
    const step = 4;
    let prev = 0;
    for (let k = 0; k * Hs < outLen; k++) {
      const nominal = Math.round(k * Ha);
      let pos = nominal;
      if (k > 0) {
        const target = prev + Hs;
        let best = -Infinity, bestD = 0;
        const lo = Math.max(-tol, -nominal), hi = Math.min(tol, inLen - N - nominal);
        const scan = (d0, d1, dstep) => {
          for (let d = d0; d <= d1; d += dstep) {
            const p = nominal + d;
            let s = 0;
            for (let j = 0; j < N; j += step) {
              const a = target + j < inLen ? m[target + j] : 0;
              s += a * m[p + j];
            }
            if (s > best) { best = s; bestD = d; }
          }
        };
        if (hi >= lo) {
          scan(lo, hi, 4);
          scan(Math.max(lo, bestD - 3), Math.min(hi, bestD + 3), 1);
        }
        pos = nominal + bestD;
      }
      pos = Math.max(0, Math.min(pos, Math.max(0, inLen - 1)));
      const o = k * Hs;
      for (let c = 0; c < ch; c++) {
        const s = src[c], d = out[c];
        for (let j = 0; j < N; j++) {
          const v = pos + j < inLen ? s[pos + j] : 0;
          d[o + j] += v * win[j];
        }
      }
      for (let j = 0; j < N; j++) norm[o + j] += win[j];
      prev = pos;
      if ((k & 15) === 15) yield;
    }
    const res = ctx.createBuffer(ch, outLen, sr);
    for (let c = 0; c < ch; c++) {
      const d = out[c], r = res.getChannelData(c);
      for (let i = 0; i < outLen; i++) r[i] = d[i] / Math.max(norm[i], 0.15);
    }
    return res;
  }

  // Spegelvänd buffer (för reverse)
  A.reversed = function (ctx, buffer) {
    const r = ctx.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const s = buffer.getChannelData(c), d = r.getChannelData(c);
      for (let i = 0, n = s.length; i < n; i++) d[i] = s[n - 1 - i];
    }
    return r;
  };

  // Toppar för vågformsritning
  A.peaks = function (buffer, n) {
    const x = buffer.getChannelData(0);
    const x2 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
    const out = new Float32Array(n);
    const per = x.length / n;
    for (let i = 0; i < n; i++) {
      let mx = 0;
      const a = Math.floor(i * per), b = Math.min(x.length, Math.floor((i + 1) * per));
      for (let j = a; j < b; j += 2) {
        const v = Math.abs(x[j]) + (x2 ? Math.abs(x2[j]) : 0);
        if (v > mx) mx = v;
      }
      out[i] = x2 ? mx / 2 : mx;
    }
    return out;
  };

  // ---------- MIDI-filer ----------
  // Läser en standard-MIDI-fil och returnerar noter i steg (1/16) : [{p, s, l, v}]
  A.parseMidi = function (arrayBuffer) {
    const d = new DataView(arrayBuffer);
    let o = 0;
    const str = (n) => { let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(d.getUint8(o + i)); o += n; return s; };
    const u32 = () => { const v = d.getUint32(o); o += 4; return v; };
    const u16 = () => { const v = d.getUint16(o); o += 2; return v; };
    if (str(4) !== 'MThd') throw new Error('Not a MIDI file');
    const hl = u32();
    u16();
    const ntr = u16();
    const div = u16();
    o = 8 + hl;
    if (div & 0x8000) throw new Error('SMPTE time is not supported');
    const tps = div / 4; // ticks per 1/16
    const notes = [];
    for (let t = 0; t < ntr && o < d.byteLength; t++) {
      if (str(4) !== 'MTrk') break;
      const len = u32();
      const end = o + len;
      let tick = 0, run = 0;
      const open = new Map();
      const vlq = () => { let v = 0, b; do { b = d.getUint8(o++); v = (v << 7) | (b & 0x7f); } while (b & 0x80 && o < end); return v; };
      while (o < end) {
        tick += vlq();
        let st = d.getUint8(o);
        if (st & 0x80) o++; else st = run;
        if (st === 0xff) { o++; const l = vlq(); o += l; continue; }
        if (st === 0xf0 || st === 0xf7) { const l = vlq(); o += l; continue; }
        run = st;
        const type = st & 0xf0;
        const a = d.getUint8(o++);
        const b = type === 0xc0 || type === 0xd0 ? 0 : d.getUint8(o++);
        if (type === 0x90 && b > 0) {
          open.set(a + ':' + (st & 15), { p: a, t: tick, v: b / 127 });
        } else if (type === 0x80 || (type === 0x90 && b === 0)) {
          const key = a + ':' + (st & 15);
          const n = open.get(key);
          if (n) {
            open.delete(key);
            notes.push({ p: n.p, s: n.t / tps, l: Math.max(0.25, (tick - n.t) / tps), v: Math.round(n.v * 100) / 100 });
          }
        }
      }
      o = end;
    }
    notes.sort((a, b) => a.s - b.s || a.p - b.p);
    return notes;
  };
})(window.MV);
