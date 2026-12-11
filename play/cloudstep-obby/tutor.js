/* Cloudstep Obby: learn by playing instead of reading a list */
(function () {
  function vis(id) { var e = document.getElementById(id); return e && !e.hidden; }
  function ready() { return !document.querySelector('.ov:not([hidden])') && vis('hud') && !document.body.classList.contains('cover'); }
  BN.ready(function () {
    BNTutor.run({ id: 'cloudstep-obby', ready: ready, replay: document.getElementById('helpBtn'), steps: [
      { keys: ['W', 'A', 'S', 'D'], touch: 'Left side: move', text: 'move', done: function (t) { return t.moved; } },
      { keys: ['Space'], touch: 'Tap the arrow to jump', text: 'jump', done: function (t) { return t.jumped; } },
      { text: 'Drag the mouse to look around', touch: 'Right side: drag to look', done: function (t) { return t.looked; }, max: 8 },
      { text: 'Jump to the next checkpoint pad', highlight: '.pill.stage', watchText: 'hStage', done: function (t) { return t.text('hStage') !== t.start.text; }, max: 120 },
      { keys: ['R'], touch: 'Fell? The round arrow takes you back', text: 'takes you back to the checkpoint', done: function (t) { return t.pressed('KeyR'); }, max: 6 }
    ] });
  });
})();
