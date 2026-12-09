// Loudness of the master (EBU R128 / ITU-R BS.1770-4), measured on the audio thread.
//  - K-weighting: a high shelf (+4 dB above ~1.7 kHz) and a high-pass (~38 Hz), computed for the
//    context's sample rate (the same formulas as libebur128 / pyloudnorm)
//  - 100 ms blocks of mean square per channel; Momentary = last 400 ms, Short-term = last 3 s
//  - Integrated: 400 ms blocks every 100 ms, absolute gate −70 LUFS, relative gate −10 LU
//  - sample peak (dBFS) since the last reset
// Every 100 ms it posts { m, s, i, peak, lra: null } (−Infinity when there is nothing yet).
// A 'reset' message starts the integrated measurement again.
/* global sampleRate, registerProcessor, AudioWorkletProcessor */
function biquadShelf(fs) {
  const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  const K = Math.tan(Math.PI * f0 / fs);
  const Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
  const a0 = 1 + K / Q + K * K;
  return {
    b0: (Vh + Vb * K / Q + K * K) / a0, b1: 2 * (K * K - Vh) / a0, b2: (Vh - Vb * K / Q + K * K) / a0,
    a1: 2 * (K * K - 1) / a0, a2: (1 - K / Q + K * K) / a0,
  };
}
function biquadHighpass(fs) {
  const f0 = 38.13547087602444, Q = 0.5003270373238773;
  const K = Math.tan(Math.PI * f0 / fs);
  const a0 = 1 + K / Q + K * K;
  return { b0: 1, b1: -2, b2: 1, a1: 2 * (K * K - 1) / a0, a2: (1 - K / Q + K * K) / a0 };
}
const toLufs = (ms) => (ms > 0 ? -0.691 + 10 * Math.log10(ms) : -Infinity);

class Lufs extends AudioWorkletProcessor {
  constructor() {
    super();
    this.f1 = biquadShelf(sampleRate);
    this.f2 = biquadHighpass(sampleRate);
    this.st = [0, 1].map(() => ({ x1: 0, x2: 0, y1: 0, y2: 0, z1: 0, z2: 0, w1: 0, w2: 0 }));
    this.blockLen = Math.round(sampleRate * 0.1);
    this.reset();
    this.port.onmessage = (e) => { if (e.data === 'reset') this.reset(); };
  }
  reset() {
    this.acc = 0; this.n = 0;
    this.sub = []; // mean square of each 100 ms block (both channels summed)
    this.gated = []; // mean square of each 400 ms block (overlapping 75 %)
    this.peak = 0;
  }
  filter(st, x) {
    const a = this.f1, b = this.f2;
    const y = a.b0 * x + a.b1 * st.x1 + a.b2 * st.x2 - a.a1 * st.y1 - a.a2 * st.y2;
    st.x2 = st.x1; st.x1 = x; st.y2 = st.y1; st.y1 = y;
    const z = b.b0 * y + b.b1 * st.z1 + b.b2 * st.z2 - b.a1 * st.w1 - b.a2 * st.w2;
    st.z2 = st.z1; st.z1 = y; st.w2 = st.w1; st.w1 = z;
    return z;
  }
  process(inputs) {
    const inp = inputs[0];
    if (!inp || !inp.length) return true;
    const L = inp[0], R = inp[1] || inp[0];
    for (let i = 0; i < L.length; i++) {
      const l = L[i], r = R[i];
      const al = l < 0 ? -l : l, ar = r < 0 ? -r : r;
      if (al > this.peak) this.peak = al;
      if (ar > this.peak) this.peak = ar;
      const kl = this.filter(this.st[0], l), kr = this.filter(this.st[1], r);
      this.acc += kl * kl + kr * kr;
      if (++this.n >= this.blockLen) {
        this.sub.push(this.acc / this.n);
        this.acc = 0; this.n = 0;
        if (this.sub.length > 30) this.sub.shift();
        if (this.sub.length >= 4) {
          const last4 = this.sub.slice(-4);
          this.gated.push((last4[0] + last4[1] + last4[2] + last4[3]) / 4);
          if (this.gated.length > 36000) this.gated.shift(); // an hour
        }
        this.post();
      }
    }
    return true;
  }
  post() {
    const k = this.sub.length;
    const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
    const m = k >= 4 ? toLufs(avg(this.sub.slice(-4))) : -Infinity;
    const s = k >= 30 ? toLufs(avg(this.sub.slice(-30))) : (k >= 4 ? toLufs(avg(this.sub)) : -Infinity);
    // integrated, with the two gates
    let i = -Infinity;
    const abs = this.gated.filter((v) => toLufs(v) > -70);
    if (abs.length) {
      const rel = toLufs(avg(abs)) - 10;
      const keep = abs.filter((v) => toLufs(v) > rel);
      if (keep.length) i = toLufs(avg(keep));
    }
    this.port.postMessage({ m, s, i, peak: this.peak > 0 ? 20 * Math.log10(this.peak) : -Infinity, shortReady: k >= 30 });
  }
}
registerProcessor('mv-lufs', Lufs);
