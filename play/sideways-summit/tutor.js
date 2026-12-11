/* Sideways Summit: learn by driving instead of reading a list */
(function () {
  function vis(id) { var e = document.getElementById(id); return e && !e.hidden; }
  function ready() { return BN.params.get('autoplay') !== '1' && !vis('menu') && !vis('helpOv') && !vis('pauseOv') && !vis('count'); }
  BN.ready(function () {
    BNTutor.run({ id: 'sideways-summit', ready: ready, replay: document.getElementById('helpBtn'), steps: [
      { keys: ['W'], touch: 'Hold Gas on the right', text: 'hold to accelerate', done: function (t) { return t.pressed('KeyW') || t.pressed('ArrowUp') || t.since > 8; } },
      { keys: ['A', 'D'], touch: 'Slide the steering pad', text: 'steer into the corner', done: function (t) { return t.pressed('KeyA') || t.pressed('KeyD') || t.pressed('ArrowLeft') || t.pressed('ArrowRight') || t.since > 10; } },
      { keys: ['Space'], touch: 'Tap E-brake while turning', text: 'tap the handbrake mid-corner', done: function (t) { return t.pressed('Space') || t.since > 12; } },
      { text: 'Straighten out to bank the drift', done: function (t) { return t.num('hTotal') > 0 || t.since > 25; }, max: 30 },
      { keys: ['R'], touch: 'The round arrow resets the car', text: 'reset the car', done: function (t) { return t.pressed('KeyR'); }, max: 6 }
    ] });
  });
})();
