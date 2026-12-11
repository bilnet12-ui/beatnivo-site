/* Twin Scoop: learn by playing instead of reading a list */
(function () {
  function vis(id) { var e = document.getElementById(id); return e && !e.hidden; }
  function ready() { return !document.querySelector('.ov:not([hidden])') && vis('hud') && !document.body.classList.contains('cover'); }
  BN.ready(function () {
    BNTutor.run({ id: 'twin-scoop', ready: ready, replay: document.getElementById('helpBtn'), steps: [
      { keys: ['W', 'A', 'S', 'D'], touch: 'Left side: move', text: 'move', done: function (t) { return t.moved; } },
      { keys: ['Space'], touch: 'Tap the arrow to jump', text: 'jump', done: function (t) { return t.jumped; } },
      { text: 'Walk onto the glowing pad', highlight: '#goal', watch: 'hCash', watchText: 'goalName',
        done: function (t) { return t.text('goalName') !== t.start.text || t.num('hCash') < t.start.cash; }, max: 90 },
      { text: 'Collect tips at the tip jar', watch: 'hCash', done: function (t) { return t.num('hCash') >= t.start.cash + 10; }, max: 40 },
      { text: 'Friend nearby? Press 2P to share the screen', highlight: '#modeBtn', done: function (t) { return document.body.classList.contains('two') || t.since > 6; } }
    ] });
  });
})();
