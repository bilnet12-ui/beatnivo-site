/* Sideways Summit: synthesized audio. Layered engine (firing pulse + harmonics
   through a throttle-opened filter), turbo whistle and blow-off flutter, tyre
   screech driven by slip, wall scrapes, backfire pops and UI chimes. */
(function (G) {
  'use strict';
  var SS = G.SS = G.SS || {};

  function Audio() { this.ctx = null; this.on = false; this.muted = false; this.vol = 1; }

  Audio.prototype.init = function () {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    var AC = G.AudioContext || G.webkitAudioContext; if (!AC) return;
    var ctx = this.ctx = new AC();
    var master = this.master = ctx.createGain(); master.gain.value = this.muted ? 0 : 0.7;
    var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);

    // noise buffer shared by tyres, scrape, blow-off
    var len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    // engine: two detuned saws at firing frequency + a square sub, shaped
    var eg = this.engGain = ctx.createGain(); eg.gain.value = 0;
    var shaper = ctx.createWaveShaper(); shaper.curve = this.curve(2.4);
    var lp = this.engLP = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 2.5;
    this.osc = [];
    [['sawtooth', 1, 0.42], ['sawtooth', 1.005, 0.32], ['square', 0.5, 0.36], ['triangle', 2, 0.18]].forEach(function (o) {
      var osc = ctx.createOscillator(); osc.type = o[0];
      var g = ctx.createGain(); g.gain.value = o[2];
      osc.connect(g); g.connect(shaper); osc.start();
      this.osc.push({ o: osc, mul: o[1] });
    }, this);
    // a fast tremolo gives the lumpy cylinder pulse
    var trem = ctx.createGain(); trem.gain.value = 0.75;
    var lfo = this.lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 30;
    var lfoG = ctx.createGain(); lfoG.gain.value = 0.25; lfo.connect(lfoG); lfoG.connect(trem.gain); lfo.start();
    shaper.connect(lp); lp.connect(trem); trem.connect(eg); eg.connect(master);

    // turbo whistle
    var tw = this.turbo = ctx.createOscillator(); tw.type = 'sine'; tw.frequency.value = 3000;
    var tg = this.turboGain = ctx.createGain(); tg.gain.value = 0; tw.connect(tg); tg.connect(master); tw.start();

    // tyre screech: band-passed noise + a wobbling resonant tone
    var tn = ctx.createBufferSource(); tn.buffer = buf; tn.loop = true;
    var bp = this.tyreBP = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 6;
    var tyG = this.tyreGain = ctx.createGain(); tyG.gain.value = 0;
    tn.connect(bp); bp.connect(tyG); tyG.connect(master); tn.start();
    var sq = this.squeal = ctx.createOscillator(); sq.type = 'triangle'; sq.frequency.value = 900;
    var sqG = this.squealGain = ctx.createGain(); sqG.gain.value = 0;
    var vib = ctx.createOscillator(); vib.frequency.value = 7; var vibG = ctx.createGain(); vibG.gain.value = 30; vib.connect(vibG); vibG.connect(sq.frequency); vib.start();
    sq.connect(sqG); sqG.connect(master); sq.start();

    // wind
    var wn = ctx.createBufferSource(); wn.buffer = buf; wn.loop = true; wn.playbackRate.value = 0.5;
    var wl = ctx.createBiquadFilter(); wl.type = 'lowpass'; wl.frequency.value = 500;
    var wg = this.windGain = ctx.createGain(); wg.gain.value = 0;
    wn.connect(wl); wl.connect(wg); wg.connect(master); wn.start();
    this.on = true;
  };

  Audio.prototype.curve = function (k) {
    var n = 1024, c = new Float32Array(n);
    for (var i = 0; i < n; i++) { var x = i * 2 / n - 1; c[i] = (1 + k) * x / (1 + k * Math.abs(x)); }
    return c;
  };

  Audio.prototype.setMuted = function (m) {
    this.muted = m;
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.7, this.ctx.currentTime, 0.05);
  };
  Audio.prototype.suspend = function (p) { if (!this.ctx) return; if (p) this.ctx.suspend(); else this.ctx.resume(); };

  Audio.prototype.update = function (car, slip, active) {
    if (!this.on) return;
    var t = this.ctx.currentTime, rpm = car.rpm;
    var fire = rpm / 60 * 2; // 4 cylinders: two firings per revolution
    for (var k = 0; k < this.osc.length; k++) this.osc[k].o.frequency.setTargetAtTime(fire * this.osc[k].mul, t, 0.02);
    this.lfo.frequency.setTargetAtTime(fire * 0.5, t, 0.03);
    var thr = car.throttle || 0;
    this.engLP.frequency.setTargetAtTime(400 + thr * 2400 + rpm * 0.25, t, 0.04);
    this.engGain.gain.setTargetAtTime(active ? 0.16 + thr * 0.16 : 0.05, t, 0.05);
    var spd = car.speed();
    this.turbo.frequency.setTargetAtTime(2200 + car.boost * 3400 + rpm * 0.2, t, 0.05);
    this.turboGain.gain.setTargetAtTime(active ? car.boost * thr * 0.022 : 0, t, 0.08);
    var s = active ? slip : 0;
    this.tyreGain.gain.setTargetAtTime(s * s * 0.34, t, 0.04);
    this.tyreBP.frequency.setTargetAtTime(1100 + s * 900 + spd * 6, t, 0.05);
    this.squeal.frequency.setTargetAtTime(700 + s * 500 + spd * 3, t, 0.05);
    this.squealGain.gain.setTargetAtTime(s > 0.35 ? (s - 0.35) * 0.08 : 0, t, 0.05);
    this.windGain.gain.setTargetAtTime(active ? Math.min(0.12, spd * spd / 9000) : 0, t, 0.2);
  };

  Audio.prototype.noiseBurst = function (dur, type, freq, q, gain, flutter) {
    if (!this.on) return;
    var ctx = this.ctx, t = ctx.currentTime;
    var src = ctx.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    var f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    var g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g);
    if (flutter) {
      var am = ctx.createGain(); am.gain.value = 0.5;
      var lfo = ctx.createOscillator(); lfo.frequency.value = flutter; var lg = ctx.createGain(); lg.gain.value = 0.5;
      lfo.connect(lg); lg.connect(am.gain); lfo.start(t); lfo.stop(t + dur);
      g.connect(am); am.connect(this.master);
    } else g.connect(this.master);
    src.start(t, Math.random()); src.stop(t + dur);
  };

  Audio.prototype.blowoff = function () { this.noiseBurst(0.45, 'bandpass', 2600, 1.2, 0.22, 22); };
  Audio.prototype.pop = function () {
    if (!this.on) return;
    this.noiseBurst(0.09, 'lowpass', 900, 1, 0.5);
    var ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.08);
    g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.12);
  };
  Audio.prototype.scrape = function (impact) { this.noiseBurst(0.12 + Math.min(0.4, impact * 0.03), 'highpass', 2400, 0.8, Math.min(0.5, 0.08 + impact * 0.03)); };
  Audio.prototype.thud = function (impact) {
    if (!this.on) return;
    this.noiseBurst(0.3, 'lowpass', 300, 1, Math.min(0.9, impact * 0.06));
  };
  Audio.prototype.chime = function (notes, vol) {
    if (!this.on) return;
    var ctx = this.ctx, t = ctx.currentTime;
    notes.forEach(function (f, i) {
      var o = ctx.createOscillator(), g = ctx.createGain(), t0 = t + i * 0.07;
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
      o.connect(g); g.connect(this.master); o.start(t0); o.stop(t0 + 0.55);
    }, this);
  };

  // sound must never stop the game: any failure inside an audio call is reported once and ignored
  Object.keys(Audio.prototype).forEach(function (k) {
    var fn = Audio.prototype[k]; if (typeof fn !== 'function' || k === 'curve') return;
    Audio.prototype[k] = function () {
      try { return fn.apply(this, arguments); }
      catch (e) { if (!this._errd) { this._errd = 1; if (G.SSshowError) G.SSshowError('audio.' + k + ': ' + (e && e.message)); } }
    };
  });
  SS.Audio = Audio;
})(window);
