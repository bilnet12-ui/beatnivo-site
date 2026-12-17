/* Beacon Hold: learn by playing */
(function () {
  function vis(id) { var e = document.getElementById(id); return e && !e.classList.contains('hidden'); }
  function ready() { return window.BHT && BHT.phase === 'dusk' && !vis('title') && !vis('help') && !vis('pause'); }
  BN.ready(function () {
    BNTutor.run({ id: 'beacon-hold', ready: ready, replay: document.getElementById('bHelp'), steps: [
      { keys: ['W', 'A', 'S', 'D'], touch: 'Drag on your side of the screen', text: 'walk around', done: function (t) { return t.moved || t.since > 8; } },
      { keys: ['E'], touch: 'Tap a tile next to the beacon', text: 'build where your square points', done: function () { return BHT.built >= 1; }, max: 25 },
      { keys: ['Q'], touch: 'Tap a building', text: 'switch building, or walk into one to upgrade it', done: function (t) { return t.pressed('KeyQ') || t.pressed('KeyK') || BHT.menuOpen || t.since > 10; } },
      { keys: ['Space'], touch: 'Tap START NIGHT', text: 'start the night when you are ready', done: function () { return BHT.phase !== 'dusk'; }, max: 60 }
    ] });
  });
})();
