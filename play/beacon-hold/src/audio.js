// Beacon Hold – all sound is synthesised with Web Audio (no sound files)
let ctx = null, out = null, sfxBus = null, musBus = null, comp = null, noiseBuf = null;
let muted = false;
const last = {};

export function audioInit() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 4;
  out = ctx.createGain(); out.gain.value = muted ? 0 : 0.8;
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.7;
  musBus = ctx.createGain(); musBus.gain.value = 0.32;
  sfxBus.connect(comp); musBus.connect(comp); comp.connect(out); out.connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
export function setMuted(m) { muted = m; if (out) out.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.05); }
export function isMuted() { return muted; }

function throttle(k, ms) { const n = performance.now(); if (last[k] && n - last[k] < ms) return true; last[k] = n; return false; }
function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function tone(freq, dur, type = 'sine', vol = 0.3, slideTo, delay = 0, bus) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  env(g, t, 0.005, vol, dur);
  o.connect(g); g.connect(bus || sfxBus); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur, vol, fType, f0, f1, q = 1, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
  const f = ctx.createBiquadFilter(); f.type = fType; f.Q.value = q; f.frequency.setValueAtTime(f0, t);
  if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain(); env(g, t, 0.004, vol, dur);
  s.connect(f); f.connect(g); g.connect(sfxBus);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}

export const SFX = {
  shot(kind) {
    if (throttle('shot' + kind, 45)) return;
    if (kind === 'shotgun') { noise(0.22, 0.5, 'lowpass', 3000, 300); tone(120, 0.15, 'square', 0.18, 50); }
    else if (kind === 'rifle') { noise(0.12, 0.35, 'highpass', 2000, 6000); tone(900, 0.25, 'sawtooth', 0.12, 120); }
    else if (kind === 'launcher') { noise(0.3, 0.35, 'lowpass', 900, 200); tone(200, 0.3, 'triangle', 0.2, 80); }
    else if (kind === 'smg') { noise(0.05, 0.22, 'bandpass', 2500, 1200, 1.5); tone(260, 0.04, 'square', 0.06, 150); }
    else { noise(0.07, 0.3, 'bandpass', 2200, 900, 1.2); tone(320, 0.06, 'square', 0.08, 140); }
  },
  turret(kind) {
    if (throttle('t' + kind, 60)) return;
    if (kind === 'bolt') { noise(0.06, 0.18, 'highpass', 3500, 1500); tone(600, 0.06, 'triangle', 0.08, 300); }
    else if (kind === 'mortar') { tone(110, 0.25, 'sine', 0.4, 45); noise(0.18, 0.25, 'lowpass', 700, 150); }
    else if (kind === 'tesla') { noise(0.25, 0.22, 'bandpass', 5000, 1500, 3); tone(1400, 0.2, 'sawtooth', 0.06, 300); }
  },
  hit() { if (throttle('hit', 40)) return; noise(0.05, 0.16, 'bandpass', 900 + Math.random() * 600, 0, 2); },
  squish() { if (throttle('squish', 50)) return; noise(0.16, 0.3, 'lowpass', 1200, 200, 2); tone(140 + Math.random() * 60, 0.12, 'sine', 0.2, 50); },
  boom(big = 1) {
    if (throttle('boom', 70)) return;
    noise(0.6 * big, 0.6, 'lowpass', 1400, 60); tone(90, 0.5 * big, 'sine', 0.55, 30);
  },
  thud() { tone(160, 0.18, 'sine', 0.45, 60); noise(0.12, 0.25, 'lowpass', 900, 200); },
  wood() { if (throttle('wood', 70)) return; noise(0.1, 0.25, 'bandpass', 500, 300, 3); tone(180, 0.08, 'square', 0.06, 120); },
  scrap(combo = 0) {
    if (throttle('scrap', 35)) return;
    const f = 880 * Math.pow(2, Math.min(combo, 18) / 12);
    tone(f, 0.08, 'square', 0.07); tone(f * 1.5, 0.12, 'triangle', 0.08, null, 0.04);
  },
  buy() { tone(660, 0.08, 'square', 0.12); tone(990, 0.14, 'square', 0.12, null, 0.07); },
  upgrade() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.18, 'triangle', 0.18, null, i * 0.06)); noise(0.5, 0.08, 'highpass', 6000, 9000, 1, 0.1); },
  deny() { tone(180, 0.12, 'square', 0.12, 140); tone(150, 0.16, 'square', 0.1, 120, 0.08); },
  click() { tone(1200, 0.03, 'square', 0.06); },
  groan() {
    if (!ctx || muted || throttle('groan', 900)) return;
    const t = ctx.currentTime, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth'; const b = 70 + Math.random() * 50; o.frequency.setValueAtTime(b, t); o.frequency.linearRampToValueAtTime(b * 0.7, t + 0.9);
    f.type = 'bandpass'; f.Q.value = 6; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(300, t + 0.9);
    env(g, t, 0.15, 0.12, 0.8); o.connect(f); f.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + 1.1);
  },
  hurt() { if (throttle('hurt', 150)) return; tone(300, 0.15, 'square', 0.15, 120); },
  beaconHit() { if (throttle('bh', 200)) return; tone(220, 0.3, 'sine', 0.3, 110); tone(330, 0.3, 'triangle', 0.1, 160); },
  horn() {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    [110, 164.8, 220].forEach((fr, i) => {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(fr * 0.97, t); o.frequency.linearRampToValueAtTime(fr, t + 0.3);
      f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(1400, t + 0.5); f.frequency.linearRampToValueAtTime(400, t + 1.8);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.25); g.gain.linearRampToValueAtTime(0.0001, t + 1.9);
      o.connect(f); f.connect(g); g.connect(sfxBus); o.start(t + i * 0.02); o.stop(t + 2);
    });
  },
  fanfare() { [392, 523, 659, 784, 1046].forEach((f, i) => { tone(f, 0.25, 'triangle', 0.2, null, i * 0.09); tone(f / 2, 0.25, 'square', 0.05, null, i * 0.09); }); },
  card(r) { [784, 988, 1175, 1568].slice(0, 2 + r).forEach((f, i) => tone(f, 0.2, 'triangle', 0.15, null, i * 0.07)); },
  levelUp() { [523, 784, 1046, 1568].forEach((f, i) => tone(f, 0.22, 'square', 0.08, null, i * 0.05)); },
  bossRoar() { if (!ctx || muted) return; tone(60, 1.4, 'sawtooth', 0.35, 35); noise(1.2, 0.35, 'lowpass', 600, 80); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.5, 'triangle', 0.25, f * 0.9, i * 0.25)); },
  freeze() { if (throttle('fr', 200)) return; tone(2400, 0.2, 'sine', 0.06, 1800); },
  zap() { if (throttle('zap', 100)) return; noise(0.15, 0.15, 'bandpass', 4000, 2000, 4); },
  slam() { tone(55, 0.7, 'sine', 0.6, 30); noise(0.5, 0.45, 'lowpass', 500, 60); },
};

// ---------------- Music: soft pad at dusk, driving pulse at night ----------------
let mus = null;
const CH = [[0, 3, 7, 10], [-4, 0, 3, 7], [-2, 2, 5, 9], [-5, -1, 2, 5]];
export function musicMode(mode) { // 'dusk' | 'night' | 'boss' | 'off'
  if (!ctx) return;
  if (!mus) { mus = { mode: 'off', step: 0, next: 0 }; setInterval(musicTick, 50); }
  mus.mode = mode;
}
function musicTick() {
  if (!ctx || !mus || mus.mode === 'off' || muted) return;
  const now = ctx.currentTime;
  if (mus.next < now) mus.next = now + 0.05;
  const night = mus.mode !== 'dusk', boss = mus.mode === 'boss';
  const bpm = boss ? 132 : night ? 112 : 76;
  const sd = 60 / bpm / 2;
  while (mus.next < now + 0.2) {
    const t = mus.next, s = mus.step;
    const bar = Math.floor(s / 8) % 4, chord = CH[bar], root = boss ? 41.2 : 49; // E1 / G1
    if (s % 8 === 0) {
      for (const iv of chord) {
        const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
        o.type = night ? 'sawtooth' : 'triangle'; o.frequency.value = root * 4 * Math.pow(2, iv / 12);
        f.type = 'lowpass'; f.frequency.value = night ? 900 : 1400;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(night ? 0.03 : 0.05, t + sd * 2); g.gain.linearRampToValueAtTime(0.0001, t + sd * 8);
        o.connect(f); f.connect(g); g.connect(musBus); o.start(t); o.stop(t + sd * 8 + 0.1);
      }
    }
    if (night) {
      // bass pulse
      if (s % 2 === 0) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'square'; o.frequency.value = root * Math.pow(2, chord[0] / 12) * (s % 4 === 0 ? 1 : 2);
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
        env(g, t, 0.005, 0.12, sd * 1.5); o.connect(f); f.connect(g); g.connect(musBus); o.start(t); o.stop(t + sd * 2);
      }
      // kick + hat
      if (s % 4 === 0 || (boss && s % 4 === 3)) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15); env(g, t, 0.003, 0.5, 0.2); o.connect(g); g.connect(musBus); o.start(t); o.stop(t + 0.3); }
      if (s % 8 === 4) { const n = ctx.createBufferSource(); n.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; const g = ctx.createGain(); env(g, t, 0.003, 0.25, 0.15); n.connect(f); f.connect(g); g.connect(musBus); n.start(t, Math.random()); n.stop(t + 0.2); }
      if (s % 2 === 1) { const n = ctx.createBufferSource(); n.buffer = noiseBuf; const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = ctx.createGain(); env(g, t, 0.002, 0.06, 0.04); n.connect(f); f.connect(g); g.connect(musBus); n.start(t, Math.random()); n.stop(t + 0.06); }
    } else if (s % 4 === 2) {
      // plucked arp at dusk
      const iv = chord[(s / 2) % 4 | 0];
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = root * 8 * Math.pow(2, iv / 12);
      env(g, t, 0.005, 0.05, sd * 3); o.connect(g); g.connect(musBus); o.start(t); o.stop(t + sd * 3.2);
    }
    mus.step++; mus.next += sd;
  }
}
