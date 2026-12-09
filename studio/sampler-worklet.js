'use strict';
// Beatnivo sampler engine. Runs on the audio thread (AudioWorklet), so pads and patterns play
// sample-accurately and do not stutter when the screen is busy.
//
// Main thread -> worklet messages:
//   { type: 'sample', id, ch: [Float32Array...], sr }        store a sound (shared by all samplers)
//   { type: 'config', cfg }                                   pads, slices and sound settings
//   { type: 'on', t, note, vel, dur, vid }                    start a voice at context time t (seconds)
//   { type: 'off', t, vid } / { type: 'offNote', t, note }    release
//   { type: 'audition', t, from, vid } / { type: 'stopAll', t }
//   { type: 'report', on }                                    send playhead positions back
// Worklet -> main: { type: 'pos', list: [{ pad, sec }] }

const STORE = new Map(); // id -> { ch: Float32Array[], sr, len }
const MAX_VOICES = 32;

function cubic(d, i, f) {
  // 4-punkts Hermite-interpolation
  const n = d.length;
  const i0 = i - 1 < 0 ? 0 : i - 1;
  const i2 = i + 1 >= n ? n - 1 : i + 1;
  const i3 = i + 2 >= n ? n - 1 : i + 2;
  const xm1 = d[i0], x0 = d[i < 0 ? 0 : i >= n ? n - 1 : i], x1 = d[i2], x2 = d[i3];
  const c1 = 0.5 * (x1 - xm1);
  const c2 = xm1 - 2.5 * x0 + 2 * x1 - 0.5 * x2;
  const c3 = 0.5 * (x2 - xm1) + 1.5 * (x0 - x1);
  return ((c3 * f + c2) * f + c1) * f + x0;
}

// DJ-filter: -1..0 = lågpass, 0..1 = högpass. Topologiskt bevarat SVF (stabilt vid snabba ändringar).
function filterCoefs(amount, reso, sr) {
  if (Math.abs(amount) < 0.02) return null;
  const lp = amount < 0;
  const a = Math.abs(amount);
  const fc = lp ? 20000 * Math.pow(100 / 20000, a) : 20 * Math.pow(9000 / 20, a);
  const g = Math.tan(Math.PI * Math.min(fc, sr * 0.45) / sr);
  const k = 2 - 1.9 * Math.min(1, Math.max(0, reso || 0));
  const a1 = 1 / (1 + g * (g + k));
  return { lp, g, k, a1, a2: g * a1, a3: g * g * a1 };
}

class Voice {
  constructor() { this.active = false; }
}

class MVSampler extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const o = (options && options.processorOptions) || {};
    this.cfg = null;
    this.voices = [];
    for (let i = 0; i < MAX_VOICES; i++) this.voices.push(new Voice());
    this.events = [];
    this.sorted = true;
    this.report = false;
    this.lastReport = 0;
    this.lofiHold = [0, 0];
    this.lofiCount = 0;
    if (o.samples) for (const s of o.samples) this.store(s);
    if (o.cfg) this.cfg = o.cfg;
    if (o.events) { for (const e of o.events) this.events.push(e); this.sorted = false; }
    this.port.onmessage = (e) => this.onMsg(e.data);
  }

  store(m) {
    const len = m.ch[0].length;
    STORE.set(m.id, { ch: m.ch, sr: m.sr, len });
  }

  onMsg(m) {
    switch (m.type) {
      case 'sample': this.store(m); break;
      case 'config': this.cfg = m.cfg; break;
      case 'report': this.report = !!m.on; break;
      case 'drop': STORE.delete(m.id); break;
      case 'dispose': this.dead = true; break;
      case 'stopAll':
        // notes already queued for after this moment belong to the old playback: drop them, so a
        // jump or stop never leaves ghost notes. Notes sent after this message are kept.
        this.events = this.events.filter((e) => e.t < m.t);
        this.events.push(m);
        this.sorted = false;
        break;
      default:
        this.events.push(m);
        this.sorted = false;
    }
  }

  // ---------- Röster ----------
  findVoice() {
    let free = null, oldest = null;
    for (const v of this.voices) {
      if (!v.active) { free = v; break; }
      if (!oldest || v.age > oldest.age) oldest = v;
    }
    if (free) return free;
    this.kill(oldest);
    // en röst som tystnar får ett kort fade; ta en ny plats ändå (ersätter den)
    oldest.active = false;
    return oldest;
  }

  kill(v) {
    if (!v.active) return;
    v.killing = true;
    v.killStep = 1 / Math.max(1, Math.round(sampleRate * 0.004));
  }

  release(v) {
    if (!v.active || v.releasing) return;
    v.releasing = true;
    v.relDec = Math.exp(-1 / Math.max(1, v.relTime * sampleRate / 5));
  }

  start(ev) {
    const cfg = this.cfg;
    if (!cfg) return;
    const smp = STORE.get(cfg.sample);
    if (!smp) return;
    let p; // parametrar för rösten
    let pad = -1;
    if (ev.type === 'audition') {
      p = { start: ev.from || 0, end: smp.len / smp.sr, gain: 1, pan: 0, pitch: 0, rev: false, mode: 'oneshot', attack: 0.002, release: 0.02, filter: 0, reso: 0, choke: 0, thru: true };
    } else if (cfg.mode === 'chop') {
      pad = ev.note - cfg.base;
      p = cfg.pads[pad];
      if (!p) return;
    } else {
      p = cfg.keys;
      if (!p) return;
      p = Object.assign({}, p, { pitch: p.pitch + (ev.note - cfg.root) });
    }
    // mono / samma pad / chokegrupp: stoppa tidigare röster
    for (const v of this.voices) {
      if (!v.active || v.killing) continue;
      if (ev.type === 'audition' ? v.audition : (cfg.mono || (pad >= 0 && v.pad === pad) || (p.choke && v.choke === p.choke))) this.kill(v);
    }
    const v = this.findVoice();
    const sr = smp.sr;
    const startF = Math.max(0, Math.min(smp.len - 1, Math.round(p.start * sr)));
    let endF = Math.max(startF + 2, Math.min(smp.len, Math.round(p.end * sr)));
    if (p.thru) endF = smp.len;
    v.active = true;
    v.killing = false;
    v.releasing = false;
    v.audition = ev.type === 'audition';
    v.vid = ev.vid;
    v.note = ev.note;
    v.pad = pad;
    v.choke = p.choke || 0;
    v.smp = smp;
    v.startF = startF;
    v.endF = endF;
    v.rev = !!p.rev;
    v.mode = p.mode || 'oneshot';
    const rate = Math.pow(2, (p.pitch || 0) / 12) * (sr / sampleRate);
    v.inc = v.rev ? -rate : rate;
    v.pos = v.rev ? endF - 1 : startF;
    v.loopLen = endF - startF;
    v.xf = Math.min(Math.round(sr * 0.012), Math.floor(v.loopLen / 3));
    // envelope
    v.env = 0;
    v.atkInc = 1 / Math.max(1, (Math.max(0.0015, p.attack || 0)) * sampleRate);
    v.relTime = Math.max(0.004, p.release || 0.03);
    // decay and sustain: after the attack the level falls to the sustain level (1 = no fall)
    v.sus = p.sustain == null ? 1 : Math.max(0, Math.min(1, p.sustain));
    v.decCoef = Math.exp(-1 / Math.max(1, Math.max(0.003, p.decay == null ? 0.3 : p.decay) * sampleRate / 5));
    v.atkDone = false;
    v.edge = Math.max(1, Math.round(sr * 0.003));
    const vs = cfg.velSens == null ? 0.6 : cfg.velSens;
    const vel = ev.vel == null ? 0.8 : ev.vel;
    const g = (p.gain == null ? 1 : p.gain) * (cfg.gain == null ? 1 : cfg.gain) * (1 - vs + vs * vel * 1.15);
    const pan = Math.max(-1, Math.min(1, p.pan || 0));
    v.gl = g * Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2;
    v.gr = g * Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2;
    v.f = filterCoefs(p.filter || 0, p.reso || 0, sampleRate);
    v.s1 = [0, 0];
    v.s2 = [0, 0];
    v.age = 0;
    if (ev.dur != null && (v.mode === 'hold' || v.mode === 'loop')) v.relAt = Math.round((ev.t + ev.dur) * sampleRate);
    else v.relAt = -1;
  }

  fire(ev) {
    switch (ev.type) {
      case 'on': case 'audition': this.start(ev); break;
      case 'off':
        for (const v of this.voices) if (v.active && v.vid === ev.vid && (v.mode === 'hold' || v.mode === 'loop' || v.audition)) this.release(v);
        break;
      case 'offNote':
        for (const v of this.voices) if (v.active && v.note === ev.note && (v.mode === 'hold' || v.mode === 'loop')) this.release(v);
        break;
      case 'stopAll':
        for (const v of this.voices) this.kill(v);
        break;
      default: break;
    }
  }

  render(L, R, from, to, frame0) {
    for (const v of this.voices) {
      if (!v.active) continue;
      const ch = v.smp.ch;
      const dL = ch[0], dR = ch[1] || ch[0];
      const f = v.f;
      for (let i = from; i < to; i++) {
        if (v.relAt >= 0 && frame0 + i >= v.relAt) { this.release(v); v.relAt = -1; }
        // läsposition
        let pos = v.pos;
        const looping = v.mode === 'loop' && !v.releasing;
        if (!looping) {
          if (v.inc > 0 ? pos >= v.endF - 1 : pos < v.startF) { v.active = false; break; }
        } else if (v.inc > 0 && pos >= v.endF) {
          pos -= v.loopLen; v.pos = pos;
        } else if (v.inc < 0 && pos < v.startF) {
          pos += v.loopLen; v.pos = pos;
        }
        const ip = Math.floor(pos);
        const fr = pos - ip;
        let a = cubic(dL, ip, fr);
        let b = dR === dL ? a : cubic(dR, ip, fr);
        // mjuk övergång i loopen
        if (looping && v.xf > 8 && v.inc > 0 && pos > v.endF - v.xf) {
          const x = (pos - (v.endF - v.xf)) / v.xf;
          const q = pos - v.loopLen;
          if (q >= 0) {
            const iq = Math.floor(q), fq = q - iq;
            a = a * (1 - x) + cubic(dL, iq, fq) * x;
            b = b * (1 - x) + (dR === dL ? cubic(dL, iq, fq) : cubic(dR, iq, fq)) * x;
          }
        }
        // envelope
        if (v.killing) {
          v.env -= v.killStep;
          if (v.env <= 0) { v.active = false; break; }
        } else if (v.releasing) {
          v.env *= v.relDec;
          if (v.env < 0.0005) { v.active = false; break; }
        } else if (!v.atkDone) {
          v.env = Math.min(1, v.env + v.atkInc);
          if (v.env >= 1) v.atkDone = true;
        } else if (v.sus < 1) {
          v.env = v.sus + (v.env - v.sus) * v.decCoef;
          if (v.sus === 0 && v.env < 0.0005) { v.active = false; break; }
        }
        // kort fade vid bitens slut (inga klick)
        let edge = 1;
        if (!looping) {
          const left = v.inc > 0 ? (v.endF - 1 - pos) / v.inc : (pos - v.startF) / -v.inc;
          const edgeFrames = v.edge * sampleRate / v.smp.sr;
          if (left < edgeFrames) edge = Math.max(0, left / edgeFrames);
        }
        const e = v.env * edge;
        a *= e;
        b *= e;
        if (f) {
          // SVF per kanal
          for (let c = 0; c < 2; c++) {
            const x0 = c === 0 ? a : b;
            const v3 = x0 - v.s2[c];
            const v1 = f.a1 * v.s1[c] + f.a2 * v3;
            const v2 = v.s2[c] + f.a2 * v.s1[c] + f.a3 * v3;
            v.s1[c] = 2 * v1 - v.s1[c];
            v.s2[c] = 2 * v2 - v.s2[c];
            const y = f.lp ? v2 : x0 - f.k * v1 - v2;
            if (c === 0) a = y; else b = y;
          }
        }
        L[i] += a * v.gl;
        R[i] += b * v.gr;
        v.pos += v.inc;
      }
      v.age++;
    }
  }

  process(inputs, outputs) {
    if (this.dead) return false;
    const out = outputs[0];
    const L = out[0];
    const R = out[1] || out[0];
    const n = L.length;
    const f0 = currentFrame;
    if (!this.sorted) { this.events.sort((a, b) => a.t - b.t); this.sorted = true; }
    let i = 0;
    while (i < n) {
      while (this.events.length && Math.round(this.events[0].t * sampleRate) <= f0 + i) this.fire(this.events.shift());
      let next = n;
      if (this.events.length) next = Math.min(n, Math.max(i + 1, Math.round(this.events[0].t * sampleRate) - f0));
      this.render(L, R, i, next, f0);
      i = next;
    }
    // lo-fi: färre bitar, lägre samplingsfrekvens och lite drive
    const lf = this.cfg && this.cfg.lofi;
    if (lf > 0.01) {
      const steps = Math.pow(2, 16 - lf * 12) / 2;
      const hold = 1 + Math.floor(lf * 9);
      const drive = 1 + lf * 2.5;
      for (let k = 0; k < n; k++) {
        if (this.lofiCount++ % hold === 0) {
          this.lofiHold[0] = Math.round(Math.tanh(L[k] * drive) * steps) / steps;
          this.lofiHold[1] = Math.round(Math.tanh(R[k] * drive) * steps) / steps;
        }
        L[k] = this.lofiHold[0] / Math.sqrt(drive);
        R[k] = this.lofiHold[1] / Math.sqrt(drive);
      }
    }
    if (out.length > 1 && R === L) out[1].set(L);
    // spelhuvuden till skärmen ungefär 30 gånger i sekunden
    if (this.report && f0 - this.lastReport > sampleRate / 30) {
      this.lastReport = f0;
      const list = [];
      for (const v of this.voices) if (v.active && !v.killing) list.push({ pad: v.pad, sec: v.pos / v.smp.sr, au: v.audition });
      this.port.postMessage({ type: 'pos', list, t: f0 / sampleRate });
    }
    return true;
  }
}
registerProcessor('mv-sampler', MVSampler);

// Skip-back: spelar hela tiden in de senaste 30 sekunderna av det man hör.
class MVRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.len = Math.round(sampleRate * 30);
    this.buf = [new Float32Array(this.len), new Float32Array(this.len)];
    this.w = 0;
    this.filled = 0;
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m.type !== 'grab') return;
      const n = Math.min(this.filled, Math.round(m.seconds * sampleRate));
      const out = [new Float32Array(n), new Float32Array(n)];
      for (let c = 0; c < 2; c++) {
        const start = (this.w - n + this.len) % this.len;
        const first = Math.min(n, this.len - start);
        out[c].set(this.buf[c].subarray(start, start + first), 0);
        if (first < n) out[c].set(this.buf[c].subarray(0, n - first), first);
      }
      this.port.postMessage({ type: 'grabbed', ch: out, sr: sampleRate, id: m.id }, [out[0].buffer, out[1].buffer]);
    };
  }
  process(inputs) {
    const inp = inputs[0];
    if (!inp || !inp.length) return true;
    const n = inp[0].length;
    for (let c = 0; c < 2; c++) {
      const src = inp[c] || inp[0];
      const dst = this.buf[c];
      let w = this.w;
      for (let i = 0; i < n; i++) { dst[w] = src[i]; w = w + 1 === this.len ? 0 : w + 1; }
    }
    this.w = (this.w + n) % this.len;
    this.filled = Math.min(this.len, this.filled + n);
    return true;
  }
}
registerProcessor('mv-recorder', MVRecorder);

// Microphone recording without any compression: the samples are passed on as they come, in
// blocks of about 0.1 s, until the recording is stopped.
class MVCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = false;
    this.block = 4096;
    this.fill = 0;
    this.cur = null;
    this.port.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'start') { this.on = true; this.fill = 0; this.cur = [new Float32Array(this.block), new Float32Array(this.block)]; }
      else if (m.type === 'stop') { this.flush(); this.on = false; this.port.postMessage({ type: 'done' }); }
    };
  }
  flush() {
    if (!this.cur || !this.fill) return;
    const out = [this.cur[0].slice(0, this.fill), this.cur[1].slice(0, this.fill)];
    this.port.postMessage({ type: 'data', ch: out }, [out[0].buffer, out[1].buffer]);
    this.fill = 0;
  }
  process(inputs) {
    if (!this.on) return true;
    const inp = inputs[0];
    if (!inp || !inp.length) return true;
    const n = inp[0].length;
    for (let i = 0; i < n; i++) {
      this.cur[0][this.fill] = inp[0][i];
      this.cur[1][this.fill] = (inp[1] || inp[0])[i];
      if (++this.fill === this.block) {
        this.port.postMessage({ type: 'data', ch: this.cur }, [this.cur[0].buffer, this.cur[1].buffer]);
        this.cur = [new Float32Array(this.block), new Float32Array(this.block)];
        this.fill = 0;
      }
    }
    return true;
  }
}
registerProcessor('mv-capture', MVCapture);
