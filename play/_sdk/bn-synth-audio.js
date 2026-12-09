/*
 * Beatnivo: replaces a game's sound files with short synthesized sounds.
 * Used for games whose original audio files were removed because their origin or license
 * could not be verified. new Audio('.../kick.mp3').play() plays a generated tone instead;
 * background music (file names containing "bgm" or "music") stays silent.
 * Load after bn-sdk.js and before the game.
 */
(function () {
  'use strict';
  var BN = window.BN; if (!BN) return;
  var SOUNDS = {
    kick: [[220, 0.08, 'square', 0.35, 110]], drop: [[300, 0.12, 'triangle', 0.4, 140]], hit: [[160, 0.15, 'sawtooth', 0.3, 60]],
    clear: [[523, 0.09, 'triangle', 0.35], [784, 0.14, 'triangle', 0.35]], collect: [[660, 0.07, 'square', 0.25], [990, 0.1, 'square', 0.25]],
    win: [[523, 0.1, 'triangle', 0.35], [659, 0.1, 'triangle', 0.35], [784, 0.2, 'triangle', 0.35]],
    lose: [[392, 0.15, 'triangle', 0.35], [262, 0.3, 'triangle', 0.35]], click: [[880, 0.04, 'square', 0.2]]
  };
  function pick(src) {
    var n = String(src || '').toLowerCase().split('/').pop();
    if (/bgm|music|theme|loop/.test(n)) return null;
    for (var k in SOUNDS) if (n.indexOf(k) >= 0) return SOUNDS[k];
    if (/goal|score|point|coin|merge/.test(n)) return SOUNDS.collect;
    if (/over|fail|crash|dead|die/.test(n)) return SOUNDS.lose;
    return SOUNDS.click;
  }
  function FakeAudio(src) {
    this.src = src || ''; this.volume = 1; this.loop = false; this.muted = false; this.paused = true;
    this.currentTime = 0; this.duration = 1; this.preload = 'auto'; this.readyState = 4;
  }
  FakeAudio.prototype.play = function () {
    var seq = pick(this.src); this.paused = false;
    var self = this; setTimeout(function () { self.paused = true; }, 200);
    if (seq && !this.muted && this.volume > 0) {
      var t = 0;
      seq.forEach(function (s) { setTimeout(function () { BN.audio.tone(s[0], s[1], s[2], s[3] * Math.min(1, self.volume * 1.5 || 1), s[4]); }, t * 1000); t += s[1] * 0.9; });
    }
    return Promise.resolve();
  };
  FakeAudio.prototype.pause = function () { this.paused = true; };
  FakeAudio.prototype.load = function () {};
  FakeAudio.prototype.cloneNode = function () { var a = new FakeAudio(this.src); a.volume = this.volume; return a; };
  FakeAudio.prototype.addEventListener = function (type, fn) {
    var self = this;
    if (/^(canplay|canplaythrough|loadeddata|loadedmetadata)$/.test(type)) setTimeout(function () { fn.call(self, { type: type, target: self }); }, 0);
  };
  FakeAudio.prototype.removeEventListener = function () {};
  FakeAudio.prototype.canPlayType = function () { return 'probably'; };
  window.Audio = FakeAudio;
})();
